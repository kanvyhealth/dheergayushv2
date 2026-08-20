'use server';

import { createHash } from 'node:crypto';

import { type ActionResult } from '@/lib/action-result';
import { userApi } from '@/lib/session';

/** Campaign and landing posters — same tree as medicines under `dheergayush/`. */
const BANNER_CLOUDINARY_FOLDER = 'dheergayush/banner';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Uploads public marketing artwork to Cloudinary under `dheergayush/banner`.
 *
 * Used for campaign banners and the landing "About" poster. Admin-only; the returned
 * HTTPS URL is stored as the media/image key and rendered as-is.
 */
export async function uploadBannerImageAction(
  formData: FormData,
): Promise<ActionResult<{ url: string; publicId: string }>> {
  const api = await userApi();
  if (!api) return { ok: false, code: 'UNAUTHORIZED', message: 'Sign in again.' };

  const me = await api.getCurrentUser({ init: { cache: 'no-store' } }).catch(() => null);
  if (!me || me.user.role !== 'admin') {
    return { ok: false, code: 'FORBIDDEN', message: 'Only an administrator can upload images.' };
  }

  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, code: 'VALIDATION_FAILED', message: 'Choose an image to upload.' };
  }

  if (!ALLOWED_TYPES.has(file.type)) {
    return { ok: false, code: 'VALIDATION_FAILED', message: 'Use a JPEG, PNG or WebP image.' };
  }

  if (file.size > MAX_BYTES) {
    return { ok: false, code: 'VALIDATION_FAILED', message: 'Keep the image under 5 MB.' };
  }

  const cloudName = process.env['CLOUDINARY_CLOUD_NAME']?.trim();
  const apiKey = process.env['CLOUDINARY_API_KEY']?.trim();
  const apiSecret = process.env['CLOUDINARY_API_SECRET']?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    return {
      ok: false,
      code: 'DEPENDENCY_UNAVAILABLE',
      message:
        'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in the root .env.',
    };
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = BANNER_CLOUDINARY_FOLDER;
  const toSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = createHash('sha1').update(toSign).digest('hex');

  const body = new FormData();
  body.set('file', file);
  body.set('api_key', apiKey);
  body.set('timestamp', String(timestamp));
  body.set('signature', signature);
  body.set('folder', folder);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: 'POST',
    body,
  });

  if (!response.ok) {
    return {
      ok: false,
      code: 'DEPENDENCY_UNAVAILABLE',
      message: 'Cloudinary refused the upload. Check the credentials and try again.',
    };
  }

  const uploaded = (await response.json()) as { secure_url?: string; public_id?: string };
  if (!uploaded.secure_url || !uploaded.public_id) {
    return { ok: false, code: 'DEPENDENCY_UNAVAILABLE', message: 'Cloudinary did not return an image URL.' };
  }

  return { ok: true, data: { url: uploaded.secure_url, publicId: uploaded.public_id } };
}
