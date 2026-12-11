import mongoose, { Schema, Types } from 'mongoose';
import { IBaseDocument, baseSchemaDefinition, applyBaseSchemaSetup } from './baseSchema';

export interface IMentorNote extends IBaseDocument {
  mentorId: Types.ObjectId;
  studentId: Types.ObjectId;
  note: string;
}

const mentorNoteSchema = new Schema<IMentorNote>(
  {
    ...baseSchemaDefinition,
    mentorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: String, required: true },
  },
  { timestamps: true }
);

mentorNoteSchema.index({ mentorId: 1, studentId: 1 });
applyBaseSchemaSetup(mentorNoteSchema);

export const MentorNote = mongoose.model<IMentorNote>('MentorNote', mentorNoteSchema);
