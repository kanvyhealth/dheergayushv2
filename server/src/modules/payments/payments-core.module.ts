import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { Payment, PaymentSchema } from './payment.schema';
import { Refund, RefundSchema } from './refund.schema';
import { RazorpayService } from './razorpay.service';
import { RefundsService } from './refunds.service';

/**
 * The gateway and refunds, with no dependency on consultations.
 *
 * Split from `PaymentsModule` to break a module cycle: the webhook handler needs
 * `ConsultationsService` (a capture moves a consultation to `ringing`), and
 * `ConsultationsService` needs `RefundsService` (a rejected consultation owes money
 * back). One of those edges has to be cut, and this is the end with no consultation
 * knowledge in it.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Payment.name, schema: PaymentSchema },
      { name: Refund.name, schema: RefundSchema },
    ]),
  ],
  providers: [RazorpayService, RefundsService],
  exports: [RazorpayService, RefundsService, MongooseModule],
})
export class PaymentsCoreModule {}
