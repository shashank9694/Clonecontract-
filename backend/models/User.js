const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  address: { type: String, required: true, unique: true, lowercase: true },
  nonce: { type: String, required: true },
  username: String,
  email: String,
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  plan: { type: String, enum: ['free', 'pro', 'enterprise'], default: 'free' },
  deploymentsCount: { type: Number, default: 0 },
  lastLogin: Date
}, { timestamps: true });

userSchema.pre('save', function(next) {
  if (!this.nonce) this.nonce = Math.floor(Math.random() * 1000000).toString();
  next();
});

userSchema.methods.generateNonce = function() {
  this.nonce = Math.floor(Math.random() * 1000000).toString();
  return this.nonce;
};

module.exports = mongoose.model('User', userSchema);
