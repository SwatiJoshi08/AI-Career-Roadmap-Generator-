import mongoose, { Schema, Types } from 'mongoose';
import { IBaseDocument, baseSchemaDefinition, applyBaseSchemaSetup } from './baseSchema';

export interface IPlacementShare extends IBaseDocument {
  reportId: Types.ObjectId;
  ownerId: Types.ObjectId;
  tenantId: string;
  token: string;
  sharedWithEmail?: string;
  expiresAt: Date;
  revokedAt?: Date;
}

const placementShareSchema = new Schema<IPlacementShare>(
  {
    ...baseSchemaDefinition,
    reportId: { type: Schema.Types.ObjectId, ref: 'PlacementReport', required: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tenantId: { type: String, default: 'default', index: true },
    token: { type: String, required: true, unique: true },
    sharedWithEmail: { type: String },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
  },
  { timestamps: true }
);

applyBaseSchemaSetup(placementShareSchema);

export const PlacementShare = mongoose.model<IPlacementShare>('PlacementShare', placementShareSchema);
