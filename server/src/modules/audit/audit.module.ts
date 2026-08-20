import { Global, Injectable, Module } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { MongooseModule } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';

import { AuditLog, AuditLogSchema } from './audit-log.schema';

export interface AuditEntry {
  actorId?: Types.ObjectId | null;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId: Types.ObjectId;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * The only way anything is written to `auditLogs`.
 *
 * `record()` and nothing else — no update, no delete, no query. A log that can be edited
 * answers a different question from one that cannot, and this one exists to answer "what
 * actually happened to this patient's money". Phase 10 adds a read path for the admin
 * screen; it will not add a write path.
 */
@Injectable()
export class AuditService {
  constructor(
    @InjectModel(AuditLog.name) private readonly logs: Model<AuditLog>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AuditService.name);
  }

  /**
   * Appends one entry.
   *
   * Pass the transaction's `session` when the entry describes something that happened
   * inside one — an audit row that survives a rolled-back transfer is a record of
   * something that did not happen, which is worse than no record.
   *
   * A failure to write the log **does not** fail the operation being logged. That is a
   * deliberate trade and it points the way it does because the alternative is worse: a
   * consultation that cannot be accepted because the audit collection is full is an
   * outage, whereas a missing audit row is a gap that the error log records.
   */
  async record(entry: AuditEntry, session?: ClientSession): Promise<void> {
    try {
      await this.logs.create(
        [
          {
            actorId: entry.actorId ?? null,
            actorRole: entry.actorRole ?? 'system',
            action: entry.action,
            entityType: entry.entityType,
            entityId: entry.entityId,
            before: entry.before ?? null,
            after: entry.after ?? null,
            ip: entry.ip ?? null,
            userAgent: entry.userAgent ?? null,
          },
        ],
        session ? { session } : {},
      );
    } catch (error) {
      this.logger.error(
        { err: error, action: entry.action, entityType: entry.entityType },
        'failed to write an audit entry',
      );
    }
  }
}

@Global()
@Module({
  imports: [MongooseModule.forFeature([{ name: AuditLog.name, schema: AuditLogSchema }])],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
