import mongoose from 'mongoose';

const refreshSessionSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  tokenId: { type: String, required: true, unique: true },
  tokenHash: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true, expires: 0 },
  revokedAt: { type: Date, default: null },
}, { timestamps: true, collection: 'refreshSessions', autoCreate: false, autoIndex: false });

export const RefreshSession = mongoose.model('RefreshSession', refreshSessionSchema);
