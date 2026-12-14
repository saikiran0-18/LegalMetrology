const jwt = require('jsonwebtoken');
const User = require('../models/User');

const JWT_SECRET = process.env.JWT_SECRET || 'packsure-super-secure-metrology-secret-key-2026';

/**
 * Middleware to verify JWT token in Authorization header
 * Strict: Only ACTIVE accounts are authorized to enter the application
 */
const requireAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required. Missing or invalid Bearer token.' });
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      return res.status(401).json({ error: 'Authentication token missing.' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    
    let user = null;
    if (decoded.id) {
      user = await User.findById(decoded.id).select('-passwordHash');
    }

    if (!user) {
      return res.status(401).json({ error: 'User account not found.' });
    }

    // Strict account status enforcement: Only ACTIVE accounts can access protected inspection resources
    const status = user.accountStatus || 'PENDING';
    if (status !== 'ACTIVE') {
      return res.status(403).json({ 
        error: 'Access denied. Account is pending official officer verification or administrator approval.',
        accountStatus: status,
        verificationStatus: user.verificationStatus || 'PENDING'
      });
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired. Please log in again.' });
    }
    return res.status(401).json({ error: 'Invalid authentication token.' });
  }
};

/**
 * Middleware for onboarding/verification endpoints where user may still be PENDING
 */
const requirePendingOrActiveAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required. Missing or invalid Bearer token.' });
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      return res.status(401).json({ error: 'Authentication token missing.' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    let user = null;
    if (decoded.id) {
      user = await User.findById(decoded.id).select('-passwordHash');
    }

    if (!user) {
      return res.status(401).json({ error: 'User account not found.' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
};

/**
 * Admin Middleware: Requires ACTIVE account and Admin role
 */
const requireAdmin = async (req, res, next) => {
  try {
    await requireAuth(req, res, () => {
      const role = (req.user?.role || '').toUpperCase();
      if (role !== 'ADMIN') {
        return res.status(403).json({ error: 'Administrator privileges required to perform this operation.' });
      }
      next();
    });
  } catch (err) {
    return res.status(403).json({ error: 'Admin authorization failed.' });
  }
};

module.exports = {
  requireAuth,
  requirePendingOrActiveAuth,
  requireAdmin,
  JWT_SECRET
};
