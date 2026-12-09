import mongoose from 'mongoose';

export const roles = ['student', 'coordinator', 'admin'];

const userSchema = new mongoose.Schema({
  fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: roles, default: 'student', required: true },
  college: { type: String, trim: true, minlength: 2, maxlength: 250 },
  department: { type: String, trim: true, minlength: 2, maxlength: 80 },
  graduationYear: { type: Number, min: 1900, max: 2100, validate: Number.isInteger },
  isActive: { type: Boolean, default: true, required: true },
  lastLoginAt: { type: Date, default: null },
}, { timestamps: true, autoCreate: false, autoIndex: false });

export const User = mongoose.model('User', userSchema);

export function publicUser(user) {
  const { fullName, email, role, college, department, graduationYear } = user;
  return { id: String(user._id), fullName, email, role, college, department, graduationYear };
}
