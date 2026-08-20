import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { Franchise, FranchiseSchema } from './franchise.schema';
import { FranchisesController } from './franchises.controller';
import { FranchisesService } from './franchises.service';

/**
 * Franchise management.
 *
 * Self-contained by design: it imports nothing and exports nothing. A franchise in this
 * phase owns no doctors, no revenue, no orders and no logins, so there is no edge
 * between this module and any other — and the empty import list is the clearest
 * statement that the boundary is deliberate rather than unfinished.
 *
 * `AuditService` is reached through the global `AuditModule`, like everywhere else.
 */
@Module({
  imports: [MongooseModule.forFeature([{ name: Franchise.name, schema: FranchiseSchema }])],
  controllers: [FranchisesController],
  providers: [FranchisesService],
})
export class FranchisesModule {}
