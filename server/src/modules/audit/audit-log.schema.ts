import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type AuditLogDocument = HydratedDocument<AuditLog>;

/**
 * Append-only (docs/data-model.md).
 *
 * There is deliberately **no update or delete path in the codebase** — `AuditService`
 * exposes `record()` and nothing else, and no other module imports this model. A log
 * that can be edited answers a different question from one that cannot, and the question
 * this one exists to answer is "what actually happened to this patient's money".
 *
 * `before`/`after` hold the changed fields only, never whole documents: a consultation
 * carries symptoms and a user carries a phone number, and neither belongs in a
 * collection support staff read (CLAUDE.md rule 8).
 */
@Schema({ timestamps: true, collection: 'auditLogs' })
export class AuditLog {
  /** null means the system acted — a sweeper, a webhook, a scheduled job. */
  @Prop({ type: Types.ObjectId, ref: 'User', default: null, index: true })
  actorId!: Types.ObjectId | null;

  @Prop({ type: String, required: true, default: 'system' })
  actorRole!: string;

  /** Dotted and stable: `consultation.accepted`, `refund.initiated`, `fee.approved`. */
  @Prop({ type: String, required: true, index: true })
  action!: string;

  @Prop({ type: String, required: true })
  entityType!: string;

  @Prop({ type: Types.ObjectId, required: true, index: true })
  entityId!: Types.ObjectId;

  @Prop({ type: Object, default: null })
  before!: Record<string, unknown> | null;

  @Prop({ type: Object, default: null })
  after!: Record<string, unknown> | null;

  @Prop({ type: String, default: null })
  ip!: string | null;

  @Prop({ type: String, default: null })
  userAgent!: string | null;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);

AuditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
