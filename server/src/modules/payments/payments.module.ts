import { Module } from '@nestjs/common';

import { ConsultationsModule } from '../consultations/consultations.module';
import { StoreModule } from '../store/store.module';
import { PaymentsController } from './payments.controller';
import { PaymentsCoreModule } from './payments-core.module';
import { PaymentsService } from './payments.service';

@Module({
  // `StoreModule` for the same reason as `ConsultationsModule`: a captured payment
  // confirms an order and takes its stock, in the webhook's own transaction. The store
  // imports `PaymentsCoreModule`, not this one, so there is no cycle.
  imports: [PaymentsCoreModule, ConsultationsModule, StoreModule],
  controllers: [PaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
