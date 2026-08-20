import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import type { Types } from 'mongoose';
import type { SignUploadRequest, SignedUpload, UploadPurpose } from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import type { Role } from '../auth/auth.decorators';
import { hasR2Config, type Env } from '../../config/env.schema';

/** How long a signed PUT stays valid. Long enough for a slow upload, no longer. */
const URL_TTL_SECONDS = 300;

/**
 * How long a signed **read** stays valid.
 *
 * Much shorter than the write window. A read URL for a medical report is a bearer
 * capability for that document — it lands in a browser's network log, a referrer, and
 * whatever copies the page. Two minutes is enough to render a PDF and not much else.
 */
const READ_URL_TTL_SECONDS = 120;

export interface PurposeRule {
  prefix: string;
  contentTypes: readonly string[];
  maxSizeBytes: number;
  /**
   * Who may ask for a URL under this prefix.
   *
   * **Every purpose names its roles explicitly**, so adding one to `UploadPurpose`
   * forces the author to answer the question rather than inherit whatever the last
   * entry happened to allow. That is not hypothetical: `doctor_document`,
   * `banner_image` and `landing_media` were added to the enum in phase 12 and, with
   * no role check anywhere on this endpoint, a patient could mint a signed PUT under
   * `doctor-documents/` — bounded to their own folder by the key builder below, but
   * still a write nobody had authorised. Found by probing the running API.
   */
  roles: readonly Role[];
}

/** Everyone who is signed in. Spelled out so a new role is a deliberate addition. */
const ANY_SIGNED_IN: readonly Role[] = ['patient', 'doctor', 'admin'];

/**
 * Per-purpose allowlists.
 *
 * The signed URL is a capability: whoever holds it can write that exact object. So
 * the server decides the key and pins the content type and size — a client that asks
 * for a PDF cannot use the URL to upload an executable, and cannot aim it at another
 * patient's prefix — and now also decides *who may ask at all*.
 */
const RULES: Record<UploadPurpose, PurposeRule> = {
  medical_report: {
    prefix: 'reports',
    contentTypes: ['application/pdf', 'image/jpeg', 'image/png', 'image/heic'],
    maxSizeBytes: 20 * 1024 * 1024,
    // A patient attaches their own scans; a practitioner may attach one on their
    // behalf during a call, which phase 7 already allows.
    roles: ANY_SIGNED_IN,
  },
  prescription_scan: {
    prefix: 'prescriptions',
    contentTypes: ['application/pdf', 'image/jpeg', 'image/png'],
    maxSizeBytes: 10 * 1024 * 1024,
    roles: ANY_SIGNED_IN,
  },
  doctor_photo: {
    prefix: 'doctors',
    contentTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxSizeBytes: 5 * 1024 * 1024,
    // The practitioner's own portrait, or an admin setting one up for them.
    roles: ['doctor', 'admin'],
  },
  product_image: {
    prefix: 'products',
    contentTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxSizeBytes: 5 * 1024 * 1024,
    roles: ['admin'],
  },
  /**
   * A practitioner's verification papers — degree, council registration, identity.
   *
   * PDF and photographs of documents, which is what people actually have. 10 MB
   * matches `prescription_scan`: large enough for a scanned certificate, small enough
   * that a mistaken video upload is refused rather than stored.
   *
   * Never served publicly. Only `GET /admin/doctors/{id}` returns links to these, and
   * only as signed URLs minted for that request.
   */
  doctor_document: {
    prefix: 'doctor-documents',
    contentTypes: ['application/pdf', 'image/jpeg', 'image/png'],
    maxSizeBytes: 10 * 1024 * 1024,
    // The practitioner submitting their own papers, or an admin attaching them
    // while creating the account.
    roles: ['doctor', 'admin'],
  },
  /** Promotional banner artwork for the landing page. Admin-uploaded. */
  banner_image: {
    prefix: 'banner',
    contentTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxSizeBytes: 5 * 1024 * 1024,
    roles: ['admin'],
  },
  /** Configurable landing-page media — the hero, the section images. */
  landing_media: {
    prefix: 'landing',
    contentTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxSizeBytes: 8 * 1024 * 1024,
    roles: ['admin'],
  },
  /**
   * Profile photo attached to a public practitioner application (before an account
   * exists). Guest folder under `doctor-applications/photos/{guestId}/…`.
   */
  doctor_application_photo: {
    prefix: 'doctor-applications/photos',
    contentTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxSizeBytes: 5 * 1024 * 1024,
    // Authenticated reuse after signup; the public path is `signApplication`.
    roles: ['doctor', 'admin'],
  },
  /** Verification papers on a public practitioner application. */
  doctor_application_document: {
    prefix: 'doctor-applications/documents',
    contentTypes: ['application/pdf', 'image/jpeg', 'image/png'],
    maxSizeBytes: 10 * 1024 * 1024,
    roles: ['doctor', 'admin'],
  },
};

/**
 * The role list for each purpose, exposed so a test can walk the generated enum and
 * fail when a new purpose arrives without an owner. Derived from `RULES` rather than
 * restated, so the two cannot drift.
 */
export const PURPOSE_ROLES: Record<UploadPurpose, readonly Role[]> = Object.fromEntries(
  Object.entries(RULES).map(([purpose, rule]) => [purpose, rule.roles]),
) as Record<UploadPurpose, readonly Role[]>;

@Injectable()
export class UploadsService {
  private client?: S3Client;

  constructor(private readonly config: ConfigService<Env, true>) {}

  /**
   * The S3 client, pointed at R2 or at whatever `R2_ENDPOINT` names.
   *
   * The override exists so local development and CI run against **MinIO**, which is a
   * real S3 server rather than a stand-in. R2 *is* the S3 API; the only thing that
   * differs between them is this URL. That is what lets phase 7's access-control rule
   * — a doctor may read only reports attached to a consultation they are a party to —
   * be verified against real signed URLs that really expire, with no Cloudflare
   * account. Production refuses to boot pointed at a local endpoint.
   */
  private s3(): S3Client {
    if (this.client) return this.client;

    const endpoint = this.config.get('R2_ENDPOINT', { infer: true });
    const accountId = this.config.get('R2_ACCOUNT_ID', { infer: true });
    const accessKeyId = this.config.get('R2_ACCESS_KEY_ID', { infer: true });
    const secretAccessKey = this.config.get('R2_SECRET_ACCESS_KEY', { infer: true });

    this.client = new S3Client({
      // R2 is S3-compatible but single-region; `auto` is what Cloudflare expects.
      region: 'auto',
      endpoint: endpoint ?? `https://${accountId}.r2.cloudflarestorage.com`,
      // Virtual-host addressing puts the bucket in the hostname, and
      // `dheergayush-dev.localhost` does not resolve. R2 accepts path-style too, so
      // this is one code path rather than two.
      forcePathStyle: true,
      credentials: { accessKeyId: accessKeyId!, secretAccessKey: secretAccessKey! },
    });

    return this.client;
  }

  private bucket(): string {
    return this.config.get('R2_BUCKET', { infer: true }) as string;
  }

  /**
   * A short-lived signed URL to **read** one object.
   *
   * Every read of a medical report goes through one of these, minted per request after
   * the caller has been checked. The alternative — a public bucket, or a long-lived URL
   * stored on the record — would make the access rule decorative: a URL that outlives
   * the check is a capability anybody who saw it once keeps forever.
   */
  async signedReadUrl(objectKey: string, ttlSeconds = READ_URL_TTL_SECONDS): Promise<string> {
    if (!this.isConfigured()) {
      throw new AppException(
        ErrorCode.DEPENDENCY_UNAVAILABLE,
        'File storage is not configured on this environment.',
        503,
      );
    }

    return getSignedUrl(
      this.s3(),
      new GetObjectCommand({ Bucket: this.bucket(), Key: objectKey }),
      { expiresIn: ttlSeconds },
    );
  }

  /**
   * A readable URL for a stored reference, whatever kind it is.
   *
   * Almost everything we store is an object key in our own private bucket and needs
   * signing. Some references are already absolute URLs — seeded catalogue images and
   * demo assets that live somewhere else — and signing those would produce a URL for an
   * object that does not exist in our bucket.
   *
   * `products.service.ts` grew a private copy of this rule first. It lives here now, so
   * there is one answer to "is this a key or a URL" rather than one per module, and the
   * next caller (a doctor's photo, a verification document, a banner) inherits it.
   *
   * Never throws: a reference that cannot be resolved returns `null` and the caller
   * renders without it. One unreadable image should not 500 a listing.
   */
  async resolveUrl(reference: string | null | undefined, ttlSeconds?: number): Promise<string | null> {
    if (!reference) return null;
    if (reference.startsWith('http://') || reference.startsWith('https://')) return reference;

    return this.signedReadUrl(reference, ttlSeconds).catch(() => null);
  }

  /**
   * Reads an object back, up to `maxBytes`.
   *
   * Used to sniff a file's real type from its own first bytes rather than trusting the
   * extension or the `Content-Type` the uploader claimed (phase 7, task 2). Both of
   * those are attacker-controlled: the signed PUT pins what was *declared*, and nothing
   * so far has looked at what actually arrived.
   */
  async readObjectHead(objectKey: string, maxBytes: number): Promise<Buffer> {
    const response = await this.s3().send(
      new GetObjectCommand({
        Bucket: this.bucket(),
        Key: objectKey,
        // A ranged read: a 20 MB report must not be pulled into memory to look at its
        // first few bytes.
        Range: `bytes=0-${maxBytes - 1}`,
      }),
    );

    const chunks: Buffer[] = [];
    for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
      chunks.push(Buffer.from(chunk));
    }

    return Buffer.concat(chunks);
  }

  /**
   * Writes an object the server itself produced.
   *
   * A direct PUT rather than a presigned one. Presigning exists so a *client* can
   * upload without holding credentials; the prescription PDF is rendered here and the
   * bytes are already in this process, so a round trip through a signed URL would add
   * a network hop and a second failure mode for nothing.
   */
  async putObject(objectKey: string, body: Buffer, contentType: string): Promise<void> {
    await this.s3().send(
      new PutObjectCommand({
        Bucket: this.bucket(),
        Key: objectKey,
        Body: body,
        ContentType: contentType,
        ContentLength: body.length,
      }),
    );
  }

  /** Size and declared type, without reading the body. */
  async statObject(objectKey: string): Promise<{ sizeBytes: number; contentType: string }> {
    const head = await this.s3().send(
      new HeadObjectCommand({ Bucket: this.bucket(), Key: objectKey }),
    );

    return {
      sizeBytes: head.ContentLength ?? 0,
      contentType: head.ContentType ?? 'application/octet-stream',
    };
  }

  /** The allowlist for a purpose, so callers validate against one definition. */
  ruleFor(purpose: UploadPurpose): PurposeRule {
    return RULES[purpose]!;
  }

  /** True when the key sits under the prefix this purpose owns and this user's folder. */
  ownsKey(userId: Types.ObjectId, purpose: UploadPurpose, objectKey: string): boolean {
    return objectKey.startsWith(`${RULES[purpose]!.prefix}/${userId.toString()}/`);
  }

  async sign(
    userId: Types.ObjectId,
    role: Role,
    request: SignUploadRequest,
  ): Promise<SignedUpload> {
    if (!this.isConfigured()) {
      // Uploads are one endpoint. The API boots without R2 so the rest of the
      // platform is usable; this is the honest answer when it is asked for anyway.
      throw new AppException(
        ErrorCode.DEPENDENCY_UNAVAILABLE,
        'File uploads are not configured on this environment.',
        503,
      );
    }

    // `!` because `noUncheckedIndexedAccess` widens even an exhaustive Record lookup;
    // `purpose` is a generated enum, so every key is present by construction.
    const rule = RULES[request.purpose]!;

    /*
      Who is asking, before what they are asking for.

      403 rather than 422: the purpose is a perfectly valid value, the caller simply
      is not entitled to it. The message does not enumerate who is, because a patient
      probing this endpoint should not learn the shape of the admin surface.
    */
    if (!rule.roles.includes(role)) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'You cannot upload files for that purpose.',
        403,
      );
    }

    if (!rule.contentTypes.includes(request.contentType)) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        `Unsupported file type for this upload. Allowed: ${rule.contentTypes.join(', ')}.`,
        422,
      );
    }

    if (request.sizeBytes > rule.maxSizeBytes) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        `File is too large. The limit is ${Math.floor(rule.maxSizeBytes / 1024 / 1024)} MB.`,
        422,
      );
    }

    // The key is built here, never taken from the client. `randomUUID` rather than
    // the supplied name so two patients uploading `report.pdf` cannot collide, and
    // so a crafted name cannot traverse out of the prefix.
    const extension = safeExtension(request.fileName);
    const objectKey = `${rule.prefix}/${userId.toString()}/${randomUUID()}${extension}`;

    const uploadUrl = await getSignedUrl(
      this.s3(),
      new PutObjectCommand({
        Bucket: this.config.get('R2_BUCKET', { infer: true }),
        Key: objectKey,
        ContentType: request.contentType,
        // Pins the length as well as the type: without it the signature would
        // authorise an upload of any size.
        ContentLength: request.sizeBytes,
      }),
      { expiresIn: URL_TTL_SECONDS },
    );

    return {
      uploadUrl,
      objectKey,
      expiresAt: new Date(Date.now() + URL_TTL_SECONDS * 1000).toISOString(),
      maxSizeBytes: rule.maxSizeBytes,
    };
  }

  /**
   * Unauthenticated upload for the practitioner application form.
   *
   * Only the two `doctor_application_*` purposes. The guest id is minted here so a
   * caller cannot aim the signed URL at another prefix.
   */
  async signApplication(request: {
    purpose: 'doctor_application_photo' | 'doctor_application_document';
    fileName: string;
    contentType: string;
    sizeBytes: number;
  }): Promise<SignedUpload> {
    if (!this.isConfigured()) {
      throw new AppException(
        ErrorCode.DEPENDENCY_UNAVAILABLE,
        'File uploads are not configured on this environment.',
        503,
      );
    }

    const rule = RULES[request.purpose]!;

    if (!rule.contentTypes.includes(request.contentType)) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        `Unsupported file type for this upload. Allowed: ${rule.contentTypes.join(', ')}.`,
        422,
      );
    }

    if (request.sizeBytes > rule.maxSizeBytes) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        `File is too large. The limit is ${Math.floor(rule.maxSizeBytes / 1024 / 1024)} MB.`,
        422,
      );
    }

    const guestId = randomUUID();
    const extension = safeExtension(request.fileName);
    const objectKey = `${rule.prefix}/${guestId}/${randomUUID()}${extension}`;

    const uploadUrl = await getSignedUrl(
      this.s3(),
      new PutObjectCommand({
        Bucket: this.config.get('R2_BUCKET', { infer: true }),
        Key: objectKey,
        ContentType: request.contentType,
        ContentLength: request.sizeBytes,
      }),
      { expiresIn: URL_TTL_SECONDS },
    );

    return {
      uploadUrl,
      objectKey,
      expiresAt: new Date(Date.now() + URL_TTL_SECONDS * 1000).toISOString(),
      maxSizeBytes: rule.maxSizeBytes,
    };
  }

  /**
   * Can storage be reached at all?
   *
   * The object is assembled by hand rather than passed whole, so **every field
   * `hasR2Config` reads must be listed here**. Adding `R2_ENDPOINT` to the predicate
   * and forgetting it here made a fully-configured local stack answer
   * `503 DEPENDENCY_UNAVAILABLE` to every upload, with nothing in the logs to say why.
   */
  isConfigured(): boolean {
    return hasR2Config({
      R2_ENDPOINT: this.config.get('R2_ENDPOINT', { infer: true }),
      R2_ACCOUNT_ID: this.config.get('R2_ACCOUNT_ID', { infer: true }),
      R2_ACCESS_KEY_ID: this.config.get('R2_ACCESS_KEY_ID', { infer: true }),
      R2_SECRET_ACCESS_KEY: this.config.get('R2_SECRET_ACCESS_KEY', { infer: true }),
      R2_BUCKET: this.config.get('R2_BUCKET', { infer: true }),
    } as Env);
  }
}

/**
 * Keeps a known-good extension and drops everything else, including any path
 * separators a crafted `fileName` might carry.
 */
function safeExtension(fileName: string): string {
  const extension = extname(fileName).toLowerCase();
  return /^\.[a-z0-9]{1,5}$/.test(extension) ? extension : '';
}
