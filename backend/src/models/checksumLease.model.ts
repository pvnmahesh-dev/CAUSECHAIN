import { Schema, model, Document, Model } from 'mongoose';

export type ChecksumOperationType =
  | 'upload'
  | 'deletion'
  | 'quarantine'
  | 'purge'
  | 'reconciliation';

export interface IChecksumLease extends Document {
  checksum_sha256: string;
  owner_id: string;
  expires_at: Date;
  fencing_token: number;
  operation_type: ChecksumOperationType;
  acquired_at: Date;
  released_at?: Date;
  created_at: Date;
  updated_at: Date;
}

const ChecksumLeaseSchema = new Schema<IChecksumLease>(
  {
    checksum_sha256: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    owner_id: {
      type: String,
      required: true,
      trim: true,
    },
    expires_at: {
      type: Date,
      required: true,
      index: true,
    },
    fencing_token: {
      type: Number,
      default: 1,
      min: 1,
    },
    operation_type: {
      type: String,
      required: true,
      enum: ['upload', 'deletion', 'quarantine', 'purge', 'reconciliation'],
      default: 'reconciliation',
    },
    acquired_at: {
      type: Date,
      default: Date.now,
    },
    released_at: {
      type: Date,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    collection: 'checksum_leases',
  }
);

// Secondary index for query and cleanup
ChecksumLeaseSchema.index({ owner_id: 1, expires_at: 1 });

export const ChecksumLeaseModel: Model<IChecksumLease> =
  model<IChecksumLease>('ChecksumLease', ChecksumLeaseSchema);

export default ChecksumLeaseModel;
