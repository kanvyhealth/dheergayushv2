import { Controller, Get, Module, Param, Post, Query } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { createReviewRequestSchema } from '@dheergayush/contracts/schemas';
import type { CreateReviewRequest, Review, ReviewList } from '@dheergayush/contracts';

import { ZodBody } from '../../common/zod.decorators';
import { CurrentUser, Public } from '../auth/auth.decorators';
import { ConsultationsModule } from '../consultations/consultations.module';
import type { Actor } from '../consultations/consultations.service';
import { DoctorsModule } from '../doctors/doctors.module';
import { UsersModule } from '../users/users.module';
import { Review as ReviewEntity, ReviewSchema } from './review.schema';
import { ReviewsService } from './reviews.service';

@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Post('consultations/:consultationId/review')
  create(
    @Param('consultationId') consultationId: string,
    @CurrentUser() user: { _id: Types.ObjectId; role: 'patient' | 'doctor' | 'admin' },
    @ZodBody(createReviewRequestSchema) body: CreateReviewRequest,
  ): Promise<Review> {
    const actor: Actor = { userId: user._id, role: user.role };
    return this.reviews.create(consultationId, actor, body);
  }

  /**
   * Public. A patient choosing a Vaidya is not signed in yet, and the reviews are one
   * of the two things they choose on.
   */
  @Public()
  @Get('doctors/:doctorId/reviews')
  listForDoctor(
    @Param('doctorId') doctorId: string,
    @Query() query: Record<string, string | undefined>,
  ): Promise<ReviewList> {
    return this.reviews.listForDoctor(doctorId, {
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
    });
  }
}

@Module({
  imports: [
    MongooseModule.forFeature([{ name: ReviewEntity.name, schema: ReviewSchema }]),
    ConsultationsModule,
    // One way only. Reviews write the doctor's rating through `DoctorsService`;
    // nothing in the doctors module reads back. See the note in
    // `DoctorsService.publicDetail` for what that cost and why it is the right way
    // round.
    DoctorsModule,
    UsersModule,
  ],
  controllers: [ReviewsController],
  providers: [ReviewsService],
  // Exported for the admin module's moderation queue and for `DoctorsService.publicDetail`.
  exports: [ReviewsService],
})
export class ReviewsModule {}
