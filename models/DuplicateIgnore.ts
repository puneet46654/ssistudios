import mongoose, { Schema, type Model } from 'mongoose';

/**
 * Groups of same-name, same-hospital certificates a team member reviewed and marked
 * "Not a duplicate" (e.g. one person holding both a Training and a Proctorship certificate).
 * `signature` is the sorted record ids, so the group is flagged again if another record joins it.
 */
export interface IDuplicateIgnore {
  signature: string;
  key: string;
  by?: string;
  createdAt?: Date;
}

const DuplicateIgnoreSchema = new Schema<IDuplicateIgnore>(
  {
    signature: { type: String, required: true, unique: true },
    key: { type: String, required: true },
    by: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

const DuplicateIgnore: Model<IDuplicateIgnore> =
  (mongoose.models.DuplicateIgnore as Model<IDuplicateIgnore>) ||
  mongoose.model<IDuplicateIgnore>('DuplicateIgnore', DuplicateIgnoreSchema, 'duplicate_ignores');

export default DuplicateIgnore;
