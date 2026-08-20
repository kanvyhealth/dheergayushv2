import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import type {
  CreateReviewRequest,
  ModerateReviewRequest,
  Review as ReviewDto,
  ReviewList,
  ReviewStatus,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { AuditService } from '../audit/audit.module';
import { ConsultationsService, type Actor } from '../consultations/consultations.service';
import { DoctorsService } from '../doctors/doctors.service';
import { UsersService } from '../users/users.service';
import { Review, type ReviewDocument } from './review.schema';

/**
 * Reviews and their moderation (phase 10, task 6).
 *
 * Two rules shape everything here:
 *
 * 1. **A review is written against a completed consultation, by the patient who had
 *    it.** Not against a doctor. That is what makes the reviews real — there is a paid,
 *    completed appointment behind every one, and no way to write one without having had
 *    it.
 * 2. **Nothing counts towards a rating until a human approves it.** The rating is
 *    recomputed from the approved set on every moderation, never incremented — see
 *    `recomputeRating`.
 */
@Injectable()
export class ReviewsService {
  constructor(
    @InjectModel(Review.name) private readonly reviews: Model<Review>,
    private readonly consultations: ConsultationsService,
    private readonly doctors: DoctorsService,
    private readonly users: UsersService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ReviewsService.name);
  }

  /**
   * The patient's submission.
   *
   * Authorisation is delegated to `ConsultationsService.get`, which answers 404 to
   * anybody who is not a party. That is the single definition of "party to a
   * consultation" in this codebase and it is not re-implemented here.
   */
  async create(
    consultationId: string,
    actor: Actor,
    input: CreateReviewRequest,
  ): Promise<ReviewDto> {
    const consultation = await this.consultations.get(consultationId, actor);

    if (actor.role !== 'patient' || consultation.patientId !== actor.userId.toString()) {
      // A doctor is a party to the consultation and so passes the check above. They
      // may not review themselves.
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Only the patient who had the consultation can review it.',
        403,
      );
    }

    if (consultation.status !== 'completed') {
      throw new AppException(
        ErrorCode.CONFLICT,
        'You can review a consultation once it has been completed.',
        409,
      );
    }

    try {
      const created = await this.reviews.create({
        consultationId: new Types.ObjectId(consultationId),
        doctorId: new Types.ObjectId(consultation.doctorId),
        patientId: actor.userId,
        rating: input.rating,
        text: input.text?.trim() || null,
        status: 'pending',
      });

      await this.audit.record({
        actorId: actor.userId,
        actorRole: 'patient',
        action: 'review.submitted',
        entityType: 'review',
        entityId: created._id,
        // The rating is a number and safe; the text is free prose about a named doctor
        // and about the patient's own health, and belongs in neither an audit row nor
        // a log line.
        after: { rating: created.rating, status: 'pending', hasText: Boolean(created.text) },
      });

      return this.toDto(created);
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'You have already reviewed this consultation.',
          409,
        );
      }

      throw error;
    }
  }

  /**
   * The public listing for one doctor. Approved only.
   *
   * Patient names come from the users service, and a review whose author has since been
   * erased simply shows no name — the DPDP erasure detaches the person from the record
   * rather than deleting the record, and this is one of the places that shows.
   */
  async listForDoctor(
    doctorId: string,
    options: { page?: number; limit?: number } = {},
  ): Promise<ReviewList> {
    if (!Types.ObjectId.isValid(doctorId)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such practitioner.', 404);
    }

    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(50, Math.max(1, options.limit ?? 10));
    const filter = { doctorId: new Types.ObjectId(doctorId), status: 'approved' as const };

    const [total, rows] = await Promise.all([
      this.reviews.countDocuments(filter),
      this.reviews
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    return {
      data: await this.withNames(rows),
      meta: { page, limit, total },
    };
  }

  /** The most recent approved reviews, for the doctor profile page. */
  async recentForDoctor(doctorId: Types.ObjectId, limit = 5): Promise<ReviewDto[]> {
    const rows = await this.reviews
      .find({ doctorId, status: 'approved' })
      .sort({ createdAt: -1 })
      .limit(limit);

    return this.withNames(rows);
  }

  // ── moderation ───────────────────────────────────────────────────────────

  async listForModeration(options: {
    page?: number;
    limit?: number;
    status?: ReviewStatus;
  }): Promise<ReviewList> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(50, Math.max(1, options.limit ?? 20));
    const filter = options.status ? { status: options.status } : {};

    const [total, rows] = await Promise.all([
      this.reviews.countDocuments(filter),
      this.reviews
        .find(filter)
        // Oldest first: a moderation queue worked newest-first leaves the oldest
        // review waiting forever, which is the one the patient is wondering about.
        .sort({ createdAt: 1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    return { data: await this.withNames(rows), meta: { page, limit, total } };
  }

  async moderate(
    reviewId: string,
    admin: Types.ObjectId,
    input: ModerateReviewRequest,
  ): Promise<ReviewDto> {
    if (!Types.ObjectId.isValid(reviewId)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such review.', 404);
    }

    if (input.status === 'pending') {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        'A review can be approved or rejected, not returned to pending.',
        400,
      );
    }

    const review = await this.reviews.findById(reviewId);
    if (!review) throw new AppException(ErrorCode.NOT_FOUND, 'No such review.', 404);

    const before = review.status;

    review.status = input.status;
    review.moderatedBy = admin;
    review.moderatedAt = new Date();
    review.moderationNote = input.note?.trim() || null;
    await review.save();

    // Unconditionally, not only on approval. Un-approving a review that was live has to
    // take its stars back out of the average, and that is the same recompute.
    const rating = await this.recomputeRating(review.doctorId);

    await this.audit.record({
      actorId: admin,
      actorRole: 'admin',
      action: `review.${input.status}`,
      entityType: 'review',
      entityId: review._id,
      before: { status: before },
      after: { status: review.status, doctorRating: rating },
    });

    return this.toDto(review);
  }

  /**
   * Recomputes a doctor's rating from the approved reviews.
   *
   * **An aggregation over the whole approved set, not an incremental update.** The
   * incremental version — add the new stars, bump the count — is faster and wrong in
   * three situations that all occur: a review approved and later rejected, a review
   * whose rating is corrected, and any moderation that ran twice. A running average
   * that has drifted cannot be detected, only recomputed; so recompute always, and the
   * drift never exists.
   *
   * The cost is one aggregation per moderation, which happens a few times a day.
   */
  private async recomputeRating(
    doctorId: Types.ObjectId,
  ): Promise<{ average: number; count: number }> {
    const [result] = await this.reviews.aggregate<{ average: number; count: number }>([
      { $match: { doctorId, status: 'approved' } },
      { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);

    const rating = result
      ? // One decimal place. Storing the raw float would put 4.333333333333333 in the
        // document and every client would round it differently.
        { average: Math.round(result.average * 10) / 10, count: result.count }
      : // No approved reviews left. Zero, not the previous value — a doctor whose only
        // review was withdrawn is un-reviewed again.
        { average: 0, count: 0 };

    await this.doctors.setRating(doctorId, rating);

    return rating;
  }

  // ── mapping ──────────────────────────────────────────────────────────────

  private async withNames(rows: ReviewDocument[]): Promise<ReviewDto[]> {
    if (rows.length === 0) return [];

    const names = await this.users.namesFor(rows.map((row) => row.patientId));

    return rows.map((row) => this.toDto(row, names.get(row.patientId.toString())));
  }

  private toDto(review: ReviewDocument, patientName?: string): ReviewDto {
    return {
      id: review._id.toString(),
      doctorId: review.doctorId.toString(),
      patientId: review.patientId.toString(),
      // Absent rather than empty when the author has been erased. The UI already has a
      // string for that case — the doctor page has shown "A patient" since phase 4.
      ...(patientName && patientName !== 'Erased account' ? { patientName } : {}),
      consultationId: review.consultationId.toString(),
      rating: review.rating,
      ...(review.text ? { text: review.text } : {}),
      status: review.status,
      createdAt: (review as ReviewDocument & { createdAt: Date }).createdAt.toISOString(),
    };
  }
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}
