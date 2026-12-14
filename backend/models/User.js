const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  googleId: { type: String, sparse: true, unique: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  name: { type: String, required: true, trim: true },
  avatar: { type: String, default: '' },
  role: { 
    type: String, 
    enum: ['Inspector', 'Officer', 'Admin', 'Manufacturer', 'Viewer', 'INSPECTOR', 'ADMIN', 'OFFICER', 'VIEWER'], 
    default: 'Inspector' 
  },
  designation: { type: String, default: 'Compliance Officer', trim: true },
  organization: { type: String, default: 'Legal Metrology Dept', trim: true },
  phone: { type: String, default: '', trim: true },
  officerId: { type: String, default: '', trim: true },
  department: { type: String, default: '', trim: true },
  idDocumentUrl: { type: String, default: '' },
  extractedIdData: {
    name: { type: String, default: '' },
    officerId: { type: String, default: '' },
    department: { type: String, default: '' },
    designation: { type: String, default: '' },
    rawText: { type: String, default: '' }
  },
  aiVerificationResult: {
    status: {
      type: String,
      enum: ['MATCH', 'MISMATCH', 'REVIEW REQUIRED', 'NOT_SUBMITTED'],
      default: 'NOT_SUBMITTED'
    },
    mismatches: { type: [String], default: [] },
    matchScore: { type: Number, default: 0 },
    nameMatch: { type: Boolean, default: false },
    officerIdMatch: { type: Boolean, default: false },
    departmentMatch: { type: Boolean, default: false },
    designationMatch: { type: Boolean, default: false },
    explanation: { type: String, default: '' },
    evaluatedAt: { type: Date }
  },
  verificationStatus: {
    type: String,
    enum: ['PENDING', 'VERIFIED', 'REJECTED'],
    default: 'PENDING'
  },
  accountStatus: {
    type: String,
    enum: ['PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED'],
    default: 'PENDING'
  },
  adminNotes: { type: String, default: '' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
  profileCompleted: { type: Boolean, default: false },
  passwordHash: { type: String }, // Optional for Google OAuth accounts
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('User', userSchema);
