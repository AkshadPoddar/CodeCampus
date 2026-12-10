import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  value: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
}, { autoCreate: false, autoIndex: false });

export const Counter = mongoose.model('Counter', counterSchema);
