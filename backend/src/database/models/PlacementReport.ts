import mongoose, { Schema, Types } from 'mongoose';
import { IBaseDocument, baseSchemaDefinition, applyBaseSchemaSetup } from './baseSchema';

export interface IPlacementReport extends IBaseDocument {
  ownerId: Types.ObjectId;
  tenantId: string;
  format: 'csv' | 'json';
  status: 'queued' | 'processing' | 'completed' | 'failed';
  filtersSnapshot: Record<string, any>;
  columns: string[];
  anonymized: boolean;
  rowCount: number;
  idempotencyKey?: string;
  content?: string;
}

const placementReportSchema = new Schema<IPlacementReport>(
  {
    ...baseSchemaDefinition,
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tenantId: { type: String, default: 'default', index: true },
    format: { type: String, enum: ['csv', 'json'], default: 'csv' },
    status: {
      type: String,
      enum: ['queued', 'processing', 'completed', 'failed'],
      default: 'completed',
    },
    filtersSnapshot: { type: Schema.Types.Mixed, default: {} },
    columns: [{ type: String }],
    anonymized: { type: Boolean, default: false },
    rowCount: { type: Number, default: 0 },
    idempotencyKey: { type: String, index: true },
    content: { type: String },
  },
  { timestamps: true }
);

placementReportSchema.index({ ownerId: 1, idempotencyKey: 1 }, { unique: true, sparse: true });
applyBaseSchemaSetup(placementReportSchema);

export const PlacementReport = mongoose.model<IPlacementReport>('PlacementReport', placementReportSchema);
