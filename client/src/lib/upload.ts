'use client';

import type { SignedUpload } from '@dheergayush/client-ts';

/**
 * The browser's half of an upload.
 *
 * Three steps, and the middle one is the point: **the bytes go straight from the
 * browser to object storage and never pass through our API.** Routing a 20 MB scan
 * through a Node process to write it back out again spends the one resource the API is
 * short of, and it would put a request timeout between a patient and their report.
 *
 *   1. `signUploadAction` — a server action, because the access token lives in an
 *      httpOnly cookie. The server picks the object key and pins the content type and
 *      length into the signature.
 *   2. This `PUT` — direct to storage, with exactly the headers the signature covers.
 *      Change either and storage rejects it, which is the guarantee doing its job.
 *   3. A register action — turns the stored object into a record, after the server has
 *      read the bytes back and checked what they actually are.
 *
 * Step 3 is separate from step 2 on purpose. Storage cannot tell us "an upload
 * finished"; only the client knows, and the client is not trusted — so the server
 * re-reads the object rather than believing the report.
 */

export class UploadError extends Error {
  constructor(
    message: string,
    readonly kind: 'sign' | 'transfer' | 'register',
  ) {
    super(message);
    this.name = 'UploadError';
  }
}

/**
 * Sends the bytes to the URL the server signed.
 *
 * `Content-Type` and `Content-Length` must match what was signed exactly. The browser
 * sets `Content-Length` itself from the body, so only the type is passed here — setting
 * it by hand is ignored, and a mismatch would look like a storage permissions problem.
 */
export async function transferToStorage(signed: SignedUpload, file: File): Promise<void> {
  let response: Response;

  try {
    response = await fetch(signed.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type },
      body: file,
    });
  } catch (error) {
    throw new UploadError(
      error instanceof Error ? error.message : 'the upload could not be sent',
      'transfer',
    );
  }

  if (!response.ok) {
    throw new UploadError(`storage refused the upload (${response.status})`, 'transfer');
  }
}

/** What the file picker accepts. Kept in step with the server's own allowlist. */
export const REPORT_ACCEPT = 'application/pdf,image/jpeg,image/png,image/heic';

/** Client-side guard only. The server sniffs the bytes; this is for a faster message. */
export const REPORT_MAX_BYTES = 20 * 1024 * 1024;
