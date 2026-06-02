require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');

const contractRoutes = require('./routes/contractRoutes');
const authRoutes     = require('./routes/authRoutes');
const compileRoutes  = require('./routes/compileRoutes');
const verifyRoutes   = require('./routes/verifyRoutes');
const { errorHandler } = require('./middleware/errorHandler');
const logger = require('./utils/logger');

const app = express();

// ethers.js v6 returns BigInt for uint256 — JSON.stringify can't handle it natively.
// This global replacer converts every BigInt to a decimal string before sending.
app.set('json replacer', (key, value) =>
  typeof value === 'bigint' ? value.toString() : value
);

app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173', credentials: true }));
app.use(morgan('combined'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: 'Too many requests, please try again later.' }
});
app.use('/api/', globalLimiter);

app.use('/api/auth',      authRoutes);
app.use('/api/contracts', contractRoutes);
app.use('/api/compile',   compileRoutes);
app.use('/api/verify',    verifyRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

app.use(errorHandler);

mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/clonecontract')
  .then(() => {
    logger.info('MongoDB connected');
    const PORT = process.env.PORT || 5000;
    app.listen(PORT, () => logger.info(`Server running on port ${PORT}`));
  })
  .catch(err => {
    logger.error('MongoDB connection failed:', err);
    process.exit(1);
  });

module.exports = app;
