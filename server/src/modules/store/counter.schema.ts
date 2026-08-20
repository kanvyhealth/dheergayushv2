import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type CounterDocument = HydratedDocument<Counter>;

/**
 * A monotonic sequence, for human-quotable order numbers.
 *
 * `DG-2026-000123` has to be short enough to read out over a bad phone line, so it
 * cannot be the Mongo id. That means a counter, and a counter means the classic race:
 * two checkouts reading `122` and both writing `123`.
 *
 * `findOneAndUpdate` with `$inc` and `upsert` is atomic in MongoDB and returns the new
 * value, so the increment and the read are one operation. Counting existing orders
 * instead — `countDocuments() + 1` — is the version that looks obviously correct and
 * silently issues duplicate numbers under load.
 *
 * Keyed by year (`orders:2026`), so the sequence restarts each January and the number
 * stays short for longer.
 */
@Schema({ collection: 'counters', versionKey: false })
export class Counter {
  @Prop({ type: String, required: true, unique: true })
  key!: string;

  @Prop({ type: Number, required: true, default: 0 })
  seq!: number;
}

export const CounterSchema = SchemaFactory.createForClass(Counter);
