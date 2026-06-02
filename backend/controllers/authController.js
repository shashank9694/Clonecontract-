const jwt = require('jsonwebtoken');
const { ethers } = require('ethers');
const User = require('../models/User');
const { AppError } = require('../middleware/errorHandler');

exports.getNonce = async (req, res, next) => {
  try {
    const { address } = req.params;
    if (!ethers.isAddress(address)) throw new AppError('Invalid address', 400);

    let user = await User.findOne({ address: address.toLowerCase() });
    if (!user) {
      user = new User({ address: address.toLowerCase(), nonce: Math.floor(Math.random() * 1000000).toString() });
      await user.save();
    }

    res.json({ success: true, nonce: user.nonce, message: `Sign this message to authenticate: ${user.nonce}` });
  } catch (err) {
    next(err);
  }
};

exports.verifySignature = async (req, res, next) => {
  try {
    const { address, signature } = req.body;
    if (!ethers.isAddress(address)) throw new AppError('Invalid address', 400);

    const user = await User.findOne({ address: address.toLowerCase() });
    if (!user) throw new AppError('User not found', 404);

    const message = `Sign this message to authenticate: ${user.nonce}`;
    const recoveredAddress = ethers.verifyMessage(message, signature);

    if (recoveredAddress.toLowerCase() !== address.toLowerCase()) {
      throw new AppError('Invalid signature', 401);
    }

    // Rotate nonce
    user.nonce = Math.floor(Math.random() * 1000000).toString();
    user.lastLogin = new Date();
    await user.save();

    const token = jwt.sign(
      { address: user.address, role: user.role, plan: user.plan },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({ success: true, token, user: { address: user.address, role: user.role, plan: user.plan } });
  } catch (err) {
    next(err);
  }
};

exports.getProfile = async (req, res, next) => {
  try {
    const user = await User.findOne({ address: req.user.address }).lean();
    if (!user) throw new AppError('User not found', 404);
    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
};
