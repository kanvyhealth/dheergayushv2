import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type DoctorPresenceDocument = HydratedDocument<DoctorPresence>;

/**
 * What the server remembers about a doctor's connection.
 *
 * **`status` here is not the answer to "is this doctor available".** That is computed
 * per request by `resolvePresence` and never stored (docs/data-model.md). This field is
 * the last value the sweeper broadcast, kept only so the sweeper can tell whether the
 * effective status has *changed* and therefore whether an event is worth emitting.
 * Reading it as the truth is the denormalisation that sank v1.
 *
 * `activeSocketIds` is a list rather than a flag because a doctor with the dashboard
 * open on a laptop and the app open on a phone has two sockets, and closing one must
 * not mark them offline.
 */
@Schema({ timestamps: true, collection: 'doctorPresence' })
export class DoctorPresence {
  @Prop({ type: Types.ObjectId, ref: 'DoctorProfile', required: true, unique: true, index: true })
  doctorId!: Types.ObjectId;

  /** The last broadcast effective status. A cache for change detection, not the truth. */
  @Prop({
    type: String,
    required: true,
    enum: ['available', 'busy', 'offline'],
    default: 'offline',
  })
  status!: 'available' | 'busy' | 'offline';

  @Prop({
    type: String,
    enum: ['available', 'busy', 'offline', null],
    default: null,
  })
  manualOverride!: 'available' | 'busy' | 'offline' | null;

  @Prop({ type: Date, default: null, index: true })
  lastHeartbeatAt!: Date | null;

  @Prop({ type: [String], default: [] })
  activeSocketIds!: string[];
}

export const DoctorPresenceSchema = SchemaFactory.createForClass(DoctorPresence);
