import { Injectable, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Font, renderToBuffer } from '@react-pdf/renderer';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { PinoLogger } from 'nestjs-pino';

import type { Env } from '../../config/env.schema';
import { UploadsService } from '../uploads/uploads.service';
import { PrescriptionDocument } from './prescription-document';
import type { PrescriptionDocument as PrescriptionRecord } from './prescription.schema';

/**
 * Renders a prescription to PDF and stores it.
 *
 * The fonts are registered **once, at boot, from disk**. Registering from a URL — which
 * `@react-pdf/renderer` also allows — would put a third-party CDN in the path of
 * issuing a clinical document, so a Google Fonts outage or a locked-down egress policy
 * would stop a Vaidya prescribing. See `assets/fonts/README.md` for why these
 * particular files.
 *
 * The stored object is **private, like every other file here.** A prescription PDF is
 * health data; `GET /prescriptions/{id}/pdf` mints a two-minute signed URL after
 * checking the caller.
 */
@Injectable()
export class PrescriptionPdfService implements OnModuleInit {
  constructor(
    private readonly uploads: UploadsService,
    private readonly config: ConfigService<Env, true>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PrescriptionPdfService.name);
  }

  onModuleInit(): void {
    const dir = fontDirectory();

    if (!dir) {
      // Loud, because the failure is otherwise a prescription that renders in a
      // fallback face and looks subtly wrong on paper — the one place nobody is
      // watching. `nest-cli.json` copies `assets/` into `dist/`; if that stops
      // working, this is what says so.
      this.logger.error(
        'prescription fonts not found — PDFs will render in a fallback face. ' +
          'Check the `assets` entry in nest-cli.json.',
      );
      return;
    }

    Font.register({
      family: 'Fraunces',
      fonts: [
        { src: join(dir, 'Fraunces72pt-Regular.ttf'), fontWeight: 400 },
        { src: join(dir, 'Fraunces72pt-SemiBold.ttf'), fontWeight: 600 },
      ],
    });

    Font.register({
      family: 'Inter',
      fonts: [
        { src: join(dir, 'Inter-Regular.ttf'), fontWeight: 400 },
        { src: join(dir, 'Inter-SemiBold.ttf'), fontWeight: 600 },
      ],
    });

    /*
      Hyphenation off.

      @react-pdf hyphenates by default using an English dictionary. A medicine name —
      "Ashwagandharishta", "Triphala Guggulu" — broken across a line with a hyphen is a
      different word to somebody reading it at a pharmacy counter, and Sanskrit
      transliterations are exactly what an English hyphenation dictionary gets wrong.
    */
    Font.registerHyphenationCallback((word) => [word]);
  }

  /**
   * Renders and uploads, returning the object key.
   *
   * The key is derived from the prescription id, so a re-render overwrites rather than
   * accumulating. A prescription is immutable, so the only reason to re-render is a
   * previous failure — and in that case the old object is either absent or wrong.
   */
  async renderAndStore(
    prescription: PrescriptionRecord,
    patient: { name: string; age: number | null; gender: string | null },
  ): Promise<string> {
    const buffer = await renderToBuffer(
      PrescriptionDocument({
        prescriptionId: prescription._id.toString(),
        issuedAt: prescription.snapshot.issuedAt,
        doctor: {
          name: prescription.snapshot.doctorName,
          qualifications: prescription.snapshot.qualifications,
          registrationNumber: prescription.snapshot.registrationNumber,
        },
        patient,
        medicines: prescription.medicines.map((medicine) => ({
          name: medicine.name,
          form: medicine.form,
          dosage: medicine.dosage,
          anupana: medicine.anupana,
          timing: medicine.timing,
          durationDays: medicine.durationDays,
          instructions: medicine.instructions,
        })),
        advice: prescription.advice,
        dietAdvice: prescription.dietAdvice,
        followUpAfterDays: prescription.followUpAfterDays,
        supersedesId: prescription.supersedesId?.toString() ?? null,
      }),
    );

    const objectKey = `prescriptions/${prescription.patientId.toString()}/${prescription._id.toString()}.pdf`;

    // A direct PUT rather than a presigned one: the bytes are already here, and a
    // signed URL exists so that a *client* can upload without credentials.
    await this.uploads.putObject(objectKey, buffer, 'application/pdf');

    this.logger.info(
      { prescriptionId: prescription._id.toString(), bytes: buffer.length },
      'prescription PDF rendered',
    );

    return objectKey;
  }
}

/**
 * Where the fonts are, in `pnpm dev` and in a built `dist/` alike.
 *
 * `__dirname` is `src/modules/clinical` under ts-node and `dist/modules/clinical` after
 * a build, and `nest-cli.json` copies `assets/` to `dist/assets`. Both are checked
 * rather than assumed, because the built layout is the one nobody runs locally.
 */
function fontDirectory(): string | null {
  const candidates = [
    join(__dirname, '..', '..', '..', 'assets', 'fonts'),
    join(__dirname, '..', '..', 'assets', 'fonts'),
    join(process.cwd(), 'assets', 'fonts'),
    join(process.cwd(), 'apps', 'api', 'assets', 'fonts'),
  ];

  return candidates.find((path) => existsSync(join(path, 'Inter-Regular.ttf'))) ?? null;
}
