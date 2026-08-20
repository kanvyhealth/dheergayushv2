import { describe, expect, it } from 'vitest';
import { uploadPurposeSchema } from '@dheergayush/contracts/schemas';
import type { UploadPurpose } from '@dheergayush/contracts';

import { PURPOSE_ROLES } from './uploads.service';

/**
 * Who may ask for a signed upload URL.
 *
 * `POST /uploads/sign` has no `@Roles` decorator — it cannot have one, because the
 * answer depends on the `purpose` in the body rather than on the route. That made it
 * the one authorisation decision on the platform with nowhere obvious to look, and it
 * was wrong: phase 12 added `doctor_document`, `banner_image` and `landing_media` to
 * `UploadPurpose`, and a patient could mint a signed PUT under `doctor-documents/`.
 * The key builder confined it to their own folder, so nothing leaked — but nobody had
 * authorised the write.
 *
 * The first test is the one that matters long-term: it walks the **generated enum**,
 * so the next purpose added to `openapi.yaml` fails here until somebody decides who
 * owns it. A default would have hidden exactly the bug this is here to prevent.
 */
describe('upload purposes name their roles', () => {
  const purposes = uploadPurposeSchema.options as readonly UploadPurpose[];

  it('covers every purpose in the contract', () => {
    expect(purposes.length).toBeGreaterThan(0);

    const missing = purposes.filter((purpose) => !PURPOSE_ROLES[purpose]);
    expect(missing, `these purposes have no role list: ${missing.join(', ')}`).toEqual([]);
  });

  it('never leaves a purpose open to everyone by omission', () => {
    for (const purpose of purposes) {
      const roles = PURPOSE_ROLES[purpose];

      expect(roles, `${purpose} has no roles`).toBeTruthy();
      expect(roles.length, `${purpose} allows nobody, which cannot be intended`).toBeGreaterThan(0);
    }
  });

  it('keeps practitioner papers and site artwork away from patients', () => {
    // The three phase-12 additions, named individually. A future edit that widens one
    // of these should have to delete a line that says why it is narrow.
    expect(PURPOSE_ROLES['doctor_document']).not.toContain('patient');
    expect(PURPOSE_ROLES['doctor_application_photo']).not.toContain('patient');
    expect(PURPOSE_ROLES['doctor_application_document']).not.toContain('patient');
    expect(PURPOSE_ROLES['banner_image']).toEqual(['admin']);
    expect(PURPOSE_ROLES['landing_media']).toEqual(['admin']);
    expect(PURPOSE_ROLES['product_image']).toEqual(['admin']);
  });

  it('still lets a patient attach their own clinical files', () => {
    // The other half of the rule. Locking this down would break report upload, which
    // is a patient-authored action phase 7 depends on.
    expect(PURPOSE_ROLES['medical_report']).toContain('patient');
    expect(PURPOSE_ROLES['prescription_scan']).toContain('patient');
  });
});
