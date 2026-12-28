import mongoose from 'mongoose';

export const institutionModelOptions = { timestamps: true, autoCreate: false, autoIndex: false };
export const reference = (ref, options = {}) => ({ type: mongoose.Schema.Types.ObjectId, ref, required: true, ...options });
export const optionalReference = (ref) => reference(ref, { required: false, default: null });
export const version = { type: Number, required: true, default: 1, min: 1, validate: Number.isSafeInteger };
export const coordination = { type: Number, default: 0, min: 0, select: false, validate: Number.isSafeInteger };
export const generation = { type: Number, required: true, default: 0, min: 0, validate: Number.isSafeInteger };
export const nullableDate = { type: Date, default: null };
