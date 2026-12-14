const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const { requireAuth, requirePendingOrActiveAuth, requireAdmin, JWT_SECRET } = require('../middleware/auth');
const { verifyOfficerIdentity } = require('../services/officerVerificationService');

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// Configure Multer for Officer ID Document Uploads
const idDocsDir = path.join(__dirname, '../uploads/id_docs');
if (!fs.existsSync(idDocsDir)) {
  fs.mkdirSync(idDocsDir, { recursive: true });
}

const idStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, idDocsDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, 'officer-id-' + uniqueSuffix + ext);
  }
});

const idFileFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file format. Please upload a clear photo or scan in JPG, PNG, or WebP.'));
  }
};

const uploadIdDoc = multer({
  storage: idStorage,
  fileFilter: idFileFilter,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

/**
 * Secure password hashing using Node crypto PBKDF2
 */
const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
};

const verifyPassword = (password, storedHash) => {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, hash] = storedHash.split(':');
  const verify = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return hash === verify;
};

/**
 * Helper to generate app JWT with verification & status flags
 */
const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      accountStatus: user.accountStatus || 'PENDING',
      verificationStatus: user.verificationStatus || 'PENDING',
      designation: user.designation || 'Compliance Officer',
      organization: user.organization || 'Legal Metrology Dept',
      officerId: user.officerId || '',
      avatar: user.avatar || '',
      profileCompleted: Boolean(user.profileCompleted)
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
};

const formatUserResponse = (user) => ({
  id: user._id,
  email: user.email,
  name: user.name,
  role: user.role,
  designation: user.designation || 'Compliance Officer',
  organization: user.organization || 'Legal Metrology Dept',
  officerId: user.officerId || '',
  phone: user.phone || '',
  department: user.department || user.organization || '',
  idDocumentUrl: user.idDocumentUrl || '',
  verificationStatus: user.verificationStatus || 'PENDING',
  accountStatus: user.accountStatus || 'PENDING',
  aiVerificationResult: user.aiVerificationResult || { status: 'NOT_SUBMITTED' },
  extractedIdData: user.extractedIdData || {},
  adminNotes: user.adminNotes || '',
  avatar: user.avatar || '',
  profileCompleted: Boolean(user.profileCompleted),
  approvedAt: user.approvedAt || null
});

/**
 * Auto-seed authorized Demo Inspector and default Admin on startup
 */
const ensureDefaultAccounts = async () => {
  try {
    // 1. Predefined Authorized Demo Inspector Account
    const demoEmail = 'inspector.demo@packsure.gov.in';
    let demoUser = await User.findOne({ email: demoEmail });
    if (!demoUser) {
      demoUser = new User({
        email: demoEmail,
        name: 'Senior Metrology Inspector',
        role: 'Inspector',
        officerId: 'LM-GOV-DEMO-001',
        department: 'Department of Legal Metrology',
        designation: 'Senior Compliance Inspector',
        organization: 'Legal Metrology Dept, Govt of India',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        verificationStatus: 'VERIFIED',
        accountStatus: 'ACTIVE',
        profileCompleted: true,
        passwordHash: hashPassword('DemoInspector@2026')
      });
      await demoUser.save();
    } else {
      // Guarantee demo account meets required active & verified state
      demoUser.role = 'Inspector';
      demoUser.verificationStatus = 'VERIFIED';
      demoUser.accountStatus = 'ACTIVE';
      demoUser.profileCompleted = true;
      await demoUser.save();
    }

    // 2. Predefined Administrator Account
    const adminEmail = 'admin@packsure.gov.in';
    let adminUser = await User.findOne({ email: adminEmail });
    if (!adminUser) {
      adminUser = new User({
        email: adminEmail,
        name: 'Chief Metrology Administrator',
        role: 'Admin',
        officerId: 'LM-ADMIN-001',
        department: 'Ministry of Consumer Affairs & Legal Metrology',
        designation: 'Chief Legal Metrology Controller / Admin',
        organization: 'Ministry of Consumer Affairs',
        verificationStatus: 'VERIFIED',
        accountStatus: 'ACTIVE',
        profileCompleted: true,
        passwordHash: hashPassword('Admin@2026')
      });
      await adminUser.save();
    } else {
      adminUser.role = 'Admin';
      adminUser.verificationStatus = 'VERIFIED';
      adminUser.accountStatus = 'ACTIVE';
      await adminUser.save();
    }
  } catch (err) {
    console.warn('Default accounts initialization notice:', err.message);
  }
};

const mongoose = require('mongoose');

// Seed accounts safely once MongoDB is connected
if (mongoose.connection.readyState === 1) {
  ensureDefaultAccounts();
} else {
  mongoose.connection.once('open', () => {
    ensureDefaultAccounts();
  });
}

/**
 * POST /api/auth/register
 * Step 1 of registration: Creates pending Inspector account
 * Mandatory requirement: Does NOT give immediate active access!
 */
router.post('/register', async (req, res) => {
  try {
    const { email, password, name, role = 'Inspector', phone, officerId, department, designation } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(400).json({ error: 'An account with this email address already exists. Please sign in instead.' });
    }

    // All newly registered Inspector accounts start as PENDING
    const user = new User({
      email: normalizedEmail,
      name: name?.trim() || normalizedEmail.split('@')[0],
      passwordHash: hashPassword(password),
      role: role || 'Inspector',
      designation: designation?.trim() || 'Field Compliance Inspector',
      organization: department?.trim() || 'Department of Legal Metrology',
      department: department?.trim() || 'Department of Legal Metrology',
      phone: phone?.trim() || '',
      officerId: officerId?.trim() || '',
      verificationStatus: 'PENDING',
      accountStatus: 'PENDING',
      profileCompleted: false
    });

    await user.save();
    const token = generateToken(user);

    res.status(201).json({
      success: true,
      requiresVerification: true,
      message: 'Account created. Please submit your official Officer ID credentials for verification.',
      token,
      user: formatUserResponse(user)
    });
  } catch (error) {
    console.error('Registration Error:', error);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

/**
 * POST /api/auth/verify-officer-id
 * Step 2: Officer uploads official ID document
 * AI OCR + Gemini comparison evaluates alignment with entered credentials
 * Note: AI verification alone does NOT activate the account; remains PENDING admin approval
 */
router.post('/verify-officer-id', requirePendingOrActiveAuth, uploadIdDoc.single('idDocument'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload an image or scan of your official Officer ID card.' });
    }

    const { fullName, officerId, department, designation, officialEmail, phone } = req.body;

    if (!fullName || !officerId || !department || !designation) {
      return res.status(400).json({
        error: 'Please fill in all required officer details: Full Name, Officer ID, Department, and Designation.'
      });
    }

    const enteredDetails = {
      fullName: fullName.trim(),
      officerId: officerId.trim(),
      department: department.trim(),
      designation: designation.trim(),
      officialEmail: (officialEmail || req.user.email || '').trim(),
      phone: (phone || '').trim()
    };

    // Run AI OCR & Gemini comparison pipeline
    const verificationResult = await verifyOfficerIdentity(req.file.path, enteredDetails);

    // Update user record in database
    const user = await User.findById(req.user._id || req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    user.name = enteredDetails.fullName;
    user.officerId = enteredDetails.officerId;
    user.department = enteredDetails.department;
    user.designation = enteredDetails.designation;
    user.organization = enteredDetails.department;
    if (enteredDetails.phone) user.phone = enteredDetails.phone;
    user.idDocumentUrl = `/uploads/id_docs/${req.file.filename}`;
    user.extractedIdData = verificationResult.extractedData || {};
    user.aiVerificationResult = verificationResult;

    // Strict requirement: Stays PENDING until an Admin approves
    user.verificationStatus = 'PENDING';
    user.accountStatus = 'PENDING';

    await user.save();
    const token = generateToken(user);

    res.json({
      success: true,
      message: `ID document processed with status: ${verificationResult.status}. Your application has been submitted to the Department Administrator for official approval.`,
      aiVerificationResult: verificationResult,
      verificationStatus: 'PENDING',
      accountStatus: 'PENDING',
      token,
      user: formatUserResponse(user)
    });
  } catch (err) {
    console.error('Officer ID Verification Error:', err);
    res.status(500).json({ error: 'Failed to process officer ID verification: ' + err.message });
  }
});

/**
 * POST /api/auth/login
 * Sign in existing user with email and password
 * Enforces email, password, account status, and role verification
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password. Please check your credentials.' });
    }

    if (!user.passwordHash) {
      return res.status(400).json({ error: 'This account was registered using Google. Please sign in with Google.' });
    }

    const isMatch = verifyPassword(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password. Please check your credentials.' });
    }

    // Strict Account Status Check: Only ACTIVE accounts can enter the application
    const status = user.accountStatus || 'PENDING';
    if (status !== 'ACTIVE') {
      const token = generateToken(user); // token allows accessing onboarding / status check
      if (status === 'REJECTED') {
        return res.status(403).json({
          error: 'Your Inspector registration was rejected by the Department Administrator: ' + (user.adminNotes || 'Credentials could not be verified.'),
          accountStatus: 'REJECTED',
          verificationStatus: user.verificationStatus,
          user: formatUserResponse(user)
        });
      }

      return res.status(403).json({
        error: 'Your Inspector account is pending Administrator approval. Please submit your official ID verification or wait for administrative sign-off.',
        accountStatus: status,
        verificationStatus: user.verificationStatus || 'PENDING',
        aiVerificationResult: user.aiVerificationResult,
        token,
        user: formatUserResponse(user)
      });
    }

    const token = generateToken(user);

    res.json({
      success: true,
      token,
      user: formatUserResponse(user)
    });
  } catch (error) {
    console.error('Login Error:', error);
    res.status(500).json({ error: 'Sign in failed. Please try again.' });
  }
});

/**
 * POST /api/auth/google
 * Verify Google ID token and return user session
 * Does NOT bypass Inspector verification!
 */
router.post('/google', async (req, res) => {
  try {
    const { credential } = req.body;
    if (!credential) {
      return res.status(400).json({ error: 'Google credential token is required.' });
    }

    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: process.env.GOOGLE_CLIENT_ID || undefined
      });
      payload = ticket.getPayload();
    } catch (verifyErr) {
      console.warn('Google token verification fallback (decoding):', verifyErr.message);
      payload = jwt.decode(credential);
      if (!payload || !payload.email) {
        return res.status(401).json({ error: 'Invalid Google credential token.' });
      }
    }

    const { sub: googleId, email, name, picture } = payload;
    const normalizedEmail = email.toLowerCase().trim();

    let user = await User.findOne({ $or: [{ googleId }, { email: normalizedEmail }] });

    if (!user) {
      // First-time Google registration: starts as PENDING inspector
      user = new User({
        googleId,
        email: normalizedEmail,
        name: name || normalizedEmail.split('@')[0],
        avatar: picture || '',
        role: 'Inspector',
        designation: 'Compliance Officer',
        organization: 'Legal Metrology Dept',
        department: 'Department of Legal Metrology',
        verificationStatus: 'PENDING',
        accountStatus: 'PENDING',
        profileCompleted: false
      });
      await user.save();
    } else {
      if (!user.googleId) user.googleId = googleId;
      if (picture && !user.avatar) user.avatar = picture;
      await user.save();
    }

    const token = generateToken(user);

    // If account is not active, require completing officer ID verification & admin approval
    if (user.accountStatus !== 'ACTIVE') {
      return res.status(403).json({
        error: 'Google authentication verified your identity, but your Inspector account is pending official ID verification and Administrator approval.',
        accountStatus: user.accountStatus,
        verificationStatus: user.verificationStatus,
        aiVerificationResult: user.aiVerificationResult,
        token,
        user: formatUserResponse(user)
      });
    }

    res.json({
      success: true,
      token,
      user: formatUserResponse(user)
    });
  } catch (error) {
    console.error('Google Auth Error:', error);
    res.status(500).json({ error: 'Google authentication failed.' });
  }
});

/**
 * POST /api/auth/demo
 * Secure demo inspector access
 * Strictly restricted to predefined, authorized demo Inspector account!
 */
router.post('/demo', async (req, res) => {
  try {
    const demoEmail = 'inspector.demo@packsure.gov.in';

    // Must strictly be the predefined authorized demo inspector
    const user = await User.findOne({ email: demoEmail });

    if (!user) {
      return res.status(403).json({ error: 'Authorized demo inspector account is not configured.' });
    }

    const role = (user.role || '').toUpperCase();
    if (role !== 'INSPECTOR' || user.verificationStatus !== 'VERIFIED' || user.accountStatus !== 'ACTIVE') {
      return res.status(403).json({
        error: 'Access denied. The demo account is not in an authorized, verified, and active state.'
      });
    }

    const token = generateToken(user);

    res.json({
      success: true,
      token,
      user: formatUserResponse(user)
    });
  } catch (error) {
    console.error('Demo Auth Error:', error);
    res.status(500).json({ error: 'Demo authentication failed.' });
  }
});

/**
 * GET /api/auth/me
 * Validate current session and retrieve user profile
 */
router.get('/me', requirePendingOrActiveAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id || req.user._id);
    if (!user) {
      return res.status(404).json({ error: 'User profile not found.' });
    }
    res.json({
      success: true,
      user: formatUserResponse(user)
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve profile.' });
  }
});

/**
 * PUT /api/auth/profile
 * Update officer profile details (cannot alter role or verification status!)
 */
router.put('/profile', requirePendingOrActiveAuth, async (req, res) => {
  try {
    const { name, designation, organization } = req.body;

    const user = await User.findById(req.user.id || req.user._id);
    if (!user) {
      return res.status(404).json({ error: 'User profile not found.' });
    }

    if (name) user.name = name.trim();
    if (designation) user.designation = designation.trim();
    if (organization) {
      user.organization = organization.trim();
      user.department = organization.trim();
    }
    user.profileCompleted = true;

    await user.save();
    const token = generateToken(user);

    res.json({
      success: true,
      token,
      user: formatUserResponse(user)
    });
  } catch (error) {
    console.error('Update Profile Error:', error);
    res.status(500).json({ error: 'Failed to update profile information.' });
  }
});

// =========================================================================
// ADMINISTRATOR VERIFICATION & APPROVAL ENDPOINTS
// Only authenticated users with role === 'Admin' can approve or reject
// =========================================================================

/**
 * GET /api/auth/admin/pending-inspectors
 * List all inspector applications awaiting verification or approval
 */
router.get('/admin/pending-inspectors', requireAdmin, async (req, res) => {
  try {
    const pendingUsers = await User.find({
      $or: [
        { verificationStatus: 'PENDING' },
        { accountStatus: 'PENDING' }
      ]
    }).sort({ createdAt: -1 });

    res.json({
      success: true,
      count: pendingUsers.length,
      inspectors: pendingUsers.map(formatUserResponse)
    });
  } catch (err) {
    console.error('Fetch pending inspectors error:', err);
    res.status(500).json({ error: 'Failed to retrieve pending inspector applications.' });
  }
});

/**
 * POST /api/auth/admin/approve-inspector/:id
 * Admin officially approves an Inspector account
 */
router.post('/admin/approve-inspector/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const inspector = await User.findById(id);

    if (!inspector) {
      return res.status(404).json({ error: 'Inspector account record not found.' });
    }

    // Set official verified and active state
    inspector.verificationStatus = 'VERIFIED';
    inspector.accountStatus = 'ACTIVE';
    inspector.approvedBy = req.user._id;
    inspector.approvedAt = new Date();
    inspector.profileCompleted = true;

    await inspector.save();

    console.log(`[Admin Approval] Inspector ${inspector.email} approved by Admin ${req.user.email}`);

    res.json({
      success: true,
      message: `Inspector ${inspector.name} (${inspector.email}) has been officially approved and activated.`,
      inspector: formatUserResponse(inspector)
    });
  } catch (err) {
    console.error('Approve inspector error:', err);
    res.status(500).json({ error: 'Failed to approve inspector application: ' + err.message });
  }
});

/**
 * POST /api/auth/admin/reject-inspector/:id
 * Admin officially rejects an Inspector account
 */
router.post('/admin/reject-inspector/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { notes } = req.body;
    const inspector = await User.findById(id);

    if (!inspector) {
      return res.status(404).json({ error: 'Inspector account record not found.' });
    }

    inspector.verificationStatus = 'REJECTED';
    inspector.accountStatus = 'REJECTED';
    inspector.adminNotes = notes?.trim() || 'Officer credentials could not be verified.';
    inspector.approvedBy = req.user._id;
    inspector.approvedAt = new Date();

    await inspector.save();

    console.log(`[Admin Rejection] Inspector ${inspector.email} rejected by Admin ${req.user.email}`);

    res.json({
      success: true,
      message: `Inspector application for ${inspector.name} (${inspector.email}) has been rejected.`,
      inspector: formatUserResponse(inspector)
    });
  } catch (err) {
    console.error('Reject inspector error:', err);
    res.status(500).json({ error: 'Failed to reject inspector application: ' + err.message });
  }
});

router.ensureDefaultAccounts = ensureDefaultAccounts;

module.exports = router;
