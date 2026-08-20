'use server';

import { createHash } from 'node:crypto';

import { type ActionResult } from '@/lib/action-result';
import { anonymousApi } from '@/lib/session';

/** Profile photos from the public practitioner application form. */
const DOCTOR_PHOTO_CLOUDINARY_FOLDER = 'dheergayush/doctor-photos';

/** Verification papers from the public practitioner application form. */
const DOCTOR_DOCUMENT_CLOUDINARY_FOLDER = 'dheergayush/doctor-documents';

const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const DOCUMENT_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

/**
 * Uploads a practitioner-application file.
 *
 * Prefers Cloudinary folders `dheergayush/doctor-photos` and
 * `dheergayush/doctor-documents`. Falls back to a signed MinIO/R2 PUT under
 * `doctor-applications/photos|documents/…` when Cloudinary is not configured.
 *
 * Unauthenticated on purpose: the applicant has no account yet.
 */
export async function uploadDoctorApplicationFileAction(
  formData: FormData,
): Promise<ActionResult<{ objectKey: string; folder: string }>> {
  const kind = formData.get('kind');
  const file = formData.get('file');

  if (kind !== 'photo' && kind !== 'document') {
    return { ok: false, code: 'VALIDATION_FAILED', message: 'Unknown upload kind.' };
  }

  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, code: 'VALIDATION_FAILED', message: 'Choose a file to upload.' };
  }

  const allowed = kind === 'photo' ? PHOTO_TYPES : DOCUMENT_TYPES;
  const maxBytes = kind === 'photo' ? PHOTO_MAX_BYTES : DOCUMENT_MAX_BYTES;
  const folder = kind === 'photo' ? DOCTOR_PHOTO_CLOUDINARY_FOLDER : DOCTOR_DOCUMENT_CLOUDINARY_FOLDER;

  if (!allowed.has(file.type)) {
    return {
      ok: false,
      code: 'VALIDATION_FAILED',
      message:
        kind === 'photo'
          ? 'Use a JPEG, PNG or WebP image.'
          : 'Use a PDF, JPEG or PNG document.',
    };
  }

  if (file.size > maxBytes) {
    return {
      ok: false,
      code: 'VALIDATION_FAILED',
      message: `Keep the file under ${Math.floor(maxBytes / (1024 * 1024))} MB.`,
    };
  }

  const cloudinary = await uploadToCloudinary(file, kind, folder);
  if (cloudinary.ok) return cloudinary;
  if (cloudinary.code !== 'DEPENDENCY_UNAVAILABLE') return cloudinary;

  return uploadToObjectStorage(file, kind, folder);
}

async function uploadToCloudinary(
  file: File,
  kind: 'photo' | 'document',
  folder: string,
): Promise<ActionResult<{ objectKey: string; folder: string }>> {
  const cloudName = process.env['CLOUDINARY_CLOUD_NAME']?.trim();
  const apiKey = process.env['CLOUDINARY_API_KEY']?.trim();
  const apiSecret = process.env['CLOUDINARY_API_SECRET']?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    return {
      ok: false,
      code: 'DEPENDENCY_UNAVAILABLE',
      message: 'Cloudinary is not configured.',
    };
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const resourceType = kind === 'document' && file.type === 'application/pdf' ? 'raw' : 'image';
  const toSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = createHash('sha1').update(toSign).digest('hex');

  const body = new FormData();
  body.set('file', file);
  body.set('api_key', apiKey);
  body.set('timestamp', String(timestamp));
  body.set('signature', signature);
  body.set('folder', folder);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
    { method: 'POST', body },
  );

  if (!response.ok) {
    return {
      ok: false,
      code: 'DEPENDENCY_UNAVAILABLE',
      message: 'Cloudinary refused the upload. Check the credentials and try again.',
    };
  }

  const uploaded = (await response.json()) as { secure_url?: string; public_id?: string };
  if (!uploaded.secure_url || !uploaded.public_id) {
    return { ok: false, code: 'DEPENDENCY_UNAVAILABLE', message: 'Cloudinary did not return a file URL.' };
  }

  return { ok: true, data: { objectKey: uploaded.secure_url, folder } };
}

async function uploadToObjectStorage(
  file: File,
  kind: 'photo' | 'document',
  folder: string,
): Promise<ActionResult<{ objectKey: string; folder: string }>> {
  try {
    const purpose = kind === 'photo' ? 'doctor_application_photo' : 'doctor_application_document';
    const signed = await anonymousApi().signApplicationUpload({
      body: {
        purpose,
        fileName: file.name,
        contentType: file.type || (kind === 'photo' ? 'image/jpeg' : 'application/pdf'),
        sizeBytes: file.size,
      },
    });

    const put = await fetch(signed.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file,
    });

    if (!put.ok) {
      return {
        ok: false,
        code: 'DEPENDENCY_UNAVAILABLE',
        message: 'Storage refused the upload.',
      };
    }

    return { ok: true, data: { objectKey: signed.objectKey, folder } };
  } catch {
    return {
      ok: false,
      code: 'DEPENDENCY_UNAVAILABLE',
      message:
        'Set Cloudinary credentials in .env, or configure file storage (MinIO/R2), then try again.',
    };
  }
}
