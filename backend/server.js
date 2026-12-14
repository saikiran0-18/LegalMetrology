require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./routes/auth');
const scanRoutes = require('./routes/scan');
const historyRoutes = require('./routes/history');
const rulesRoutes = require('./routes/rules');

const app = express();
const PORT = process.env.PORT || 5000;

// Trust first proxy (required on Render/cloud hosts so express-rate-limit reads client IP from X-Forwarded-For)
app.set('trust proxy', 1);

// Security: Helmet HTTP headers (configured to allow serving uploaded images cross-origin)
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// Security: General API Rate Limiter
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300, // Limit each IP to 300 requests per 15 mins
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP, please try again after 15 minutes.' }
});
app.use('/api', generalLimiter);

// Security: Stricter Scan Rate Limiter to prevent Gemini API quota abuse
const scanLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30, // 30 scans per 15 minutes per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Scan rate limit reached (30 scans per 15m). Please wait a few minutes before scanning again.' }
});
app.use('/api/scan', scanLimiter);

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
const evidenceDir = path.join(uploadsDir, 'evidence');
if (!fs.existsSync(evidenceDir)) {
  fs.mkdirSync(evidenceDir, { recursive: true });
}

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Clean leading double slashes in requests (e.g. //uploads -> /uploads)
app.use((req, res, next) => {
  if (req.url.startsWith('//')) {
    req.url = req.url.replace(/^\/+/, '/');
  }
  next();
});

// Serve uploaded images with cross-origin headers
app.use('/uploads', (req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Cross-Origin-Resource-Policy', 'cross-origin');
  next();
}, express.static(uploadsDir));

// Fallback image handler for /uploads requests that were not found on disk
app.get('/uploads/:filename', (req, res) => {
  const reqFilename = path.basename(req.params.filename);

  // 1. Check inside evidence subfolder
  const evidenceFile = path.join(uploadsDir, 'evidence', reqFilename);
  if (fs.existsSync(evidenceFile)) {
    return res.sendFile(evidenceFile);
  }

  // 2. Check for default-product.png
  const defaultFile = path.join(uploadsDir, 'default-product.png');
  if (fs.existsSync(defaultFile)) {
    return res.sendFile(defaultFile);
  }

  // 3. Look for any existing image in uploads directory
  try {
    const allUploads = fs.readdirSync(uploadsDir).filter(f => /\.(png|jpg|jpeg|webp)$/i.test(f));
    if (allUploads.length > 0) {
      return res.sendFile(path.join(uploadsDir, allUploads[0]));
    }
  } catch (err) {}

  res.status(404).json({ error: 'Image not found' });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/scan', scanRoutes);
app.use('/api/history', historyRoutes);
app.use('/api/rules', rulesRoutes);

// MongoDB connection
const { seedRules } = require('./scripts/seedRules');

mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/packsure')
  .then(async () => {
    console.log('Connected to MongoDB');
    // Ensure Central & State rules are seeded
    try {
      await seedRules();
      if (authRoutes.ensureDefaultAccounts) {
        await authRoutes.ensureDefaultAccounts();
      }
    } catch (seedErr) {
      console.warn('Initial seeding skipped or failed:', seedErr.message);
    }

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB', err);
  });
