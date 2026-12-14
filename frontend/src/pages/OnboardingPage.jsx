import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { 
  ShieldCheck, 
  UserCheck, 
  Building2, 
  Briefcase, 
  Mail, 
  User, 
  Phone, 
  KeyRound, 
  UploadCloud, 
  FileText, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Clock, 
  RefreshCw, 
  ArrowRight, 
  Loader2, 
  AlertCircle,
  LogOut,
  Eye
} from 'lucide-react';
import { getImageUrl } from '../lib/utils';

export default function OnboardingPage() {
  const { 
    user, 
    updateProfile, 
    verifyOfficerId, 
    refreshUserProfile, 
    logout, 
    isUserActive, 
    isProfileComplete 
  } = useAuth();
  
  const navigate = useNavigate();

  // Form Fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [officerId, setOfficerId] = useState('');
  const [department, setDepartment] = useState('Department of Legal Metrology, Telangana');
  const [designation, setDesignation] = useState('Senior Compliance Inspector');
  const [role, setRole] = useState('Inspector');

  // File Upload State
  const [idFile, setIdFile] = useState(null);
  const [idPreviewUrl, setIdPreviewUrl] = useState('');

  // Status & AI Verification State
  const [loading, setLoading] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [verificationResult, setVerificationResult] = useState(null);
  const [isPendingApproval, setIsPendingApproval] = useState(false);

  // Sync with current user session
  useEffect(() => {
    if (user) {
      if (user.name) setFullName(user.name);
      if (user.email) setEmail(user.email);
      if (user.phone) setPhone(user.phone);
      if (user.officerId) setOfficerId(user.officerId);
      if (user.department || user.organization) setDepartment(user.department || user.organization);
      if (user.designation) setDesignation(user.designation);
      if (user.role) setRole(user.role);

      // Check if already submitted ID and awaiting approval
      if (user.accountStatus === 'PENDING' && (user.idDocumentUrl || (user.aiVerificationResult && user.aiVerificationResult.status !== 'NOT_SUBMITTED'))) {
        setIsPendingApproval(true);
        if (user.aiVerificationResult) {
          setVerificationResult(user.aiVerificationResult);
        }
      }
    }

    // If already ACTIVE and profile is complete, redirect to dashboard
    if (isUserActive && isProfileComplete) {
      navigate('/', { replace: true });
    }
  }, [user, isUserActive, isProfileComplete, navigate]);

  // Handle ID card file selection
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setIdFile(file);
      const url = URL.createObjectURL(file);
      setIdPreviewUrl(url);
    }
  };

  // Form submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');

    if (!fullName.trim()) {
      setError('Please provide your Full Name as it appears on your official credentials.');
      return;
    }

    // Inspector Role Verification Requirements
    if (role === 'Inspector') {
      if (!phone.trim()) {
        setError('Please provide your official contact Phone Number.');
        return;
      }
      if (!officerId.trim()) {
        setError('Please enter your official Government Officer ID / Badge Number.');
        return;
      }
      if (!department.trim()) {
        setError('Please specify your Department or Enforcement Jurisdiction.');
        return;
      }
      if (!designation.trim()) {
        setError('Please enter your official Designation / Rank.');
        return;
      }
      if (!idFile) {
        setError('Please upload a clear photograph or scan of your official Government ID card.');
        return;
      }

      setLoading(true);

      const formData = new FormData();
      formData.append('fullName', fullName.trim());
      formData.append('officerId', officerId.trim());
      formData.append('phone', phone.trim());
      formData.append('department', department.trim());
      formData.append('designation', designation.trim());
      formData.append('officialEmail', email.trim() || user?.email || '');
      formData.append('idDocument', idFile);

      const res = await verifyOfficerId(formData);
      setLoading(false);

      if (res.success) {
        setVerificationResult(res.aiVerificationResult);
        setIsPendingApproval(true);
      } else {
        setError(res.error || 'Failed to submit officer verification credentials');
      }
    } else {
      // Non-Inspector roles (e.g. Viewer, Manufacturer)
      setLoading(true);
      const res = await updateProfile({
        name: fullName.trim(),
        designation: designation.trim(),
        organization: department.trim(),
        role: role
      });
      setLoading(false);

      if (res.success) {
        navigate('/', { replace: true });
      } else {
        setError(res.error || 'Failed to save profile information');
      }
    }
  };

  // Check admin approval status
  const handleCheckStatus = async () => {
    setCheckingStatus(true);
    setStatusMsg('');
    setError('');
    const refreshed = await refreshUserProfile();
    setCheckingStatus(false);

    if (refreshed) {
      if (refreshed.accountStatus === 'ACTIVE') {
        navigate('/', { replace: true });
      } else if (refreshed.accountStatus === 'REJECTED') {
        setError('Your application was rejected by the Administrator: ' + (refreshed.adminNotes || 'Credentials could not be verified.'));
      } else {
        setStatusMsg('Status checked: Your application is currently awaiting Department Administrator approval.');
      }
    } else {
      setError('Could not verify status. Please check your internet connection.');
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-slate-50 via-white to-slate-100 dark:from-zinc-950 dark:via-zinc-900 dark:to-zinc-950 p-4 sm:p-6 relative overflow-hidden">
      {/* Decorative Glows */}
      <div className="absolute -top-40 -right-40 w-96 h-96 bg-primary/15 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-purple-500/10 rounded-full blur-[140px] pointer-events-none" />

      <div className="w-full max-w-2xl relative z-10">
        <div className="bg-white/95 dark:bg-card/95 backdrop-blur-2xl border border-border/80 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">

          {/* ========================================================================= */}
          {/* VIEW A: PENDING APPROVAL & AI VERIFICATION DISPLAY */}
          {/* ========================================================================= */}
          {isPendingApproval ? (
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center shadow-lg shadow-amber-500/10">
                  <Clock className="w-7 h-7 animate-pulse" />
                </div>
                <h1 className="text-2xl font-black tracking-tight text-foreground">
                  Inspector Application Under Review
                </h1>
                <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
                  Your identity credentials and official ID card have been scanned and evaluated by AI. Access requires statutory authorization by a Department Administrator.
                </p>
              </div>

              {error && (
                <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-medium flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {statusMsg && (
                <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-700 dark:text-blue-300 text-xs font-medium flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{statusMsg}</span>
                </div>
              )}

              {/* AI Verification Analysis Card */}
              {verificationResult && (
                <div className="p-5 rounded-2xl bg-card border border-border/80 shadow-sm space-y-3.5">
                  <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-primary" />
                      AI Credential Analysis
                    </span>
                    <span className={`text-[10px] font-black px-2.5 py-1 rounded-full border uppercase tracking-wider flex items-center gap-1 ${
                      verificationResult.status === 'MATCH'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                        : verificationResult.status === 'MISMATCH'
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                    }`}>
                      {verificationResult.status === 'MATCH' && <CheckCircle2 className="w-3.5 h-3.5" />}
                      {verificationResult.status === 'MISMATCH' && <XCircle className="w-3.5 h-3.5" />}
                      {verificationResult.status === 'REVIEW REQUIRED' && <AlertTriangle className="w-3.5 h-3.5" />}
                      {verificationResult.status}
                    </span>
                  </div>

                  <p className="text-xs text-foreground/90 leading-relaxed">
                    {verificationResult.explanation || 'AI analyzed official ID card text via OCR and cross-checked against registered officer credentials.'}
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
                    <div className="p-2.5 rounded-xl bg-black/5 dark:bg-white/5 space-y-0.5">
                      <div className="text-muted-foreground text-[10px] uppercase font-semibold">Name Check</div>
                      <div className={verificationResult.nameMatch ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                        {verificationResult.nameMatch ? '✓ Verified' : '✗ Mismatch'}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-black/5 dark:bg-white/5 space-y-0.5">
                      <div className="text-muted-foreground text-[10px] uppercase font-semibold">Govt ID Match</div>
                      <div className={verificationResult.officerIdMatch ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                        {verificationResult.officerIdMatch ? '✓ Verified' : '✗ Mismatch'}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-black/5 dark:bg-white/5 space-y-0.5">
                      <div className="text-muted-foreground text-[10px] uppercase font-semibold">Department</div>
                      <div className={verificationResult.departmentMatch ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
                        {verificationResult.departmentMatch ? '✓ Verified' : '⚠ Review'}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-black/5 dark:bg-white/5 space-y-0.5">
                      <div className="text-muted-foreground text-[10px] uppercase font-semibold">Designation</div>
                      <div className={verificationResult.designationMatch ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
                        {verificationResult.designationMatch ? '✓ Verified' : '⚠ Review'}
                      </div>
                    </div>
                  </div>

                  {verificationResult.mismatches && verificationResult.mismatches.length > 0 && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-[11px] space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" /> Discrepancies Noted for Administrator:
                      </div>
                      <ul className="list-disc list-inside space-y-0.5 pl-1">
                        {verificationResult.mismatches.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Submitted Details Summary Box */}
              <div className="p-4 rounded-2xl bg-black/5 dark:bg-white/5 border border-border/60 text-xs space-y-2.5">
                <div className="font-bold text-foreground text-xs uppercase tracking-wider border-b border-border/40 pb-1.5">
                  Submitted Officer Information
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-muted-foreground">
                  <div>Officer Name: <span className="font-semibold text-foreground">{fullName || user?.name}</span></div>
                  <div>Govt ID Number: <span className="font-mono font-bold text-primary">{officerId || user?.officerId || 'Pending'}</span></div>
                  <div>Phone Number: <span className="font-semibold text-foreground">{phone || user?.phone || 'Not recorded'}</span></div>
                  <div>Email: <span className="font-semibold text-foreground">{email || user?.email}</span></div>
                  <div>Department: <span className="font-semibold text-foreground">{department || user?.department}</span></div>
                  <div>Designation: <span className="font-semibold text-foreground">{designation || user?.designation}</span></div>
                </div>

                {(idPreviewUrl || user?.idDocumentUrl) && (
                  <div className="pt-2 border-t border-border/40 flex items-center gap-3">
                    <span className="text-muted-foreground text-[11px]">Uploaded ID Card:</span>
                    <a
                      href={idPreviewUrl || getImageUrl(user?.idDocumentUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline font-bold text-[11px] inline-flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" /> View Submitted Document
                    </a>
                  </div>
                )}
              </div>

              {/* Statutory Enforcement Notice */}
              <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-700 dark:text-blue-300 text-xs leading-relaxed flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
                <div>
                  <strong>Statutory Notice:</strong> Under Legal Metrology regulations, self-registration does not grant inspection authority. Your credentials must be activated by the Department Administrator (<span className="font-mono">admin@packsure.gov.in</span>).
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCheckStatus}
                  disabled={checkingStatus}
                  className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-primary text-primary-foreground font-semibold text-xs hover:bg-primary/90 transition-all shadow-md shadow-primary/20 flex items-center justify-center gap-2"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
                  <span>{checkingStatus ? 'Checking Status...' : 'Check Approval Status'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsPendingApproval(false);
                  }}
                  className="w-full sm:w-auto py-3 px-4 rounded-xl border border-border text-foreground hover:bg-black/5 dark:hover:bg-white/5 text-xs font-semibold transition-all"
                >
                  Re-submit Verification
                </button>

                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/login', { replace: true });
                  }}
                  className="w-full sm:w-auto py-3 px-4 rounded-xl text-destructive hover:bg-destructive/10 text-xs font-semibold transition-all flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            /* ========================================================================= */
            /* VIEW B: VERIFICATION & PROFILE SETUP FORM */
            /* ========================================================================= */
            <>
              {/* Header */}
              <div className="text-center space-y-2">
                <div className="inline-flex p-3 rounded-2xl bg-primary/10 text-primary mb-1">
                  <UserCheck className="w-8 h-8 text-primary" />
                </div>
                <h1 className="text-2xl font-black tracking-tight text-foreground">
                  Officer Profile & Verification Setup
                </h1>
                <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
                  Please provide your official credentials, contact phone number, and government ID card to authorize your inspection terminal.
                </p>
              </div>

              {error && (
                <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                
                {/* Role / Access Permission Level Selection */}
                <div className="space-y-1.5 p-4 rounded-2xl bg-black/5 dark:bg-white/5 border border-border/60">
                  <label className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-primary" />
                      Access Permission Level / Role
                    </span>
                    {role === 'Inspector' && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 border border-amber-500/30 uppercase tracking-wider">
                        Official ID Required
                      </span>
                    )}
                  </label>
                  <select
                    value={role}
                    onChange={(e) => {
                      setRole(e.target.value);
                      setError('');
                    }}
                    className="w-full px-4 py-3 border border-border rounded-xl bg-background focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm font-semibold"
                  >
                    <option value="Inspector">Inspector (Field Inspection & Statutory Audits)</option>
                    <option value="Officer">Enforcement Officer (Rules Enforcement & Citations)</option>
                    <option value="Admin">Department Admin (Full Access & Rule Controls)</option>
                    <option value="Manufacturer">Manufacturer / Compliance Auditor</option>
                    <option value="Viewer">Viewer (Public / Read-Only Access)</option>
                  </select>
                  <p className="text-[11px] text-muted-foreground pt-1">
                    {role === 'Inspector' 
                      ? 'Inspectors must verify their identity by uploading an official government ID card and providing badge & phone details.'
                      : 'Standard non-enforcement account level.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Full Name */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-primary" />
                      Full Name (As on ID Card)
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Saikiran Busa"
                      className="w-full px-4 py-2.5 border border-border rounded-xl bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm font-medium"
                    />
                  </div>

                  {/* Official Email */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-primary" />
                      Official Email Address
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={Boolean(user?.email)}
                      placeholder="officer@department.gov.in"
                      className="w-full px-4 py-2.5 border border-border/60 rounded-xl bg-black/5 dark:bg-white/5 text-muted-foreground text-sm font-medium"
                    />
                  </div>

                  {/* Inspector-Specific Verification Details: Phone & Govt ID */}
                  {role === 'Inspector' && (
                    <>
                      {/* Phone Number */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-primary" />
                          Official Phone Number *
                        </label>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="e.g. +91 98765 43210"
                          className="w-full px-4 py-2.5 border border-border rounded-xl bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm font-medium"
                        />
                      </div>

                      {/* Official Govt ID Card / Badge Number */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                          <KeyRound className="w-3.5 h-3.5 text-primary" />
                          Govt ID / Badge Number *
                        </label>
                        <input
                          type="text"
                          required
                          value={officerId}
                          onChange={(e) => setOfficerId(e.target.value)}
                          placeholder="e.g. LM-TS-2026-0814"
                          className="w-full px-4 py-2.5 border border-border rounded-xl bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm font-mono font-medium"
                        />
                      </div>
                    </>
                  )}

                  {/* Department */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-primary" />
                      Department / Organization *
                    </label>
                    <input
                      type="text"
                      required
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="e.g. Legal Metrology Dept"
                      className="w-full px-4 py-2.5 border border-border rounded-xl bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm font-medium"
                    />
                  </div>

                  {/* Designation */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 text-primary" />
                      Official Designation / Rank *
                    </label>
                    <input
                      type="text"
                      required
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      placeholder="e.g. Senior Compliance Inspector"
                      className="w-full px-4 py-2.5 border border-border rounded-xl bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm font-medium"
                    />
                  </div>
                </div>

                {/* Inspector-Specific: Official Photo ID Upload */}
                {role === 'Inspector' && (
                  <div className="space-y-2 pt-1">
                    <label className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <UploadCloud className="w-4 h-4 text-primary" />
                        Official Government ID Card / Photo ID Upload *
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        JPG, PNG, WebP (Max 10MB)
                      </span>
                    </label>

                    <div className="border-2 border-dashed border-border hover:border-primary/50 rounded-2xl p-4 sm:p-6 text-center transition-colors bg-black/5 dark:bg-white/5">
                      {idPreviewUrl ? (
                        <div className="space-y-3">
                          <img 
                            src={idPreviewUrl} 
                            alt="Uploaded Officer ID Preview" 
                            className="max-h-48 mx-auto object-contain rounded-xl shadow-lg ring-1 ring-border/50"
                          />
                          <div className="text-xs font-semibold text-foreground flex items-center justify-center gap-2">
                            <FileText className="w-4 h-4 text-primary" />
                            <span>{idFile?.name}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => { setIdFile(null); setIdPreviewUrl(''); }}
                            className="text-xs text-destructive hover:underline font-medium"
                          >
                            Remove / Select Different ID Card
                          </button>
                        </div>
                      ) : (
                        <label className="cursor-pointer block space-y-2 py-4">
                          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary mx-auto flex items-center justify-center">
                            <UploadCloud className="w-6 h-6" />
                          </div>
                          <div>
                            <span className="text-xs font-bold text-primary block">Click or drag photo ID card to upload</span>
                            <span className="text-[11px] text-muted-foreground block mt-0.5">
                              Upload a clear photograph or scanned copy of your departmental ID card
                            </span>
                          </div>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,application/pdf"
                            onChange={handleFileChange}
                            className="hidden"
                            required={role === 'Inspector'}
                          />
                        </label>
                      )}
                    </div>

                    <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 pt-0.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                      Gemini Vision & OCR will automatically inspect your card to verify Name, Officer ID, and Department.
                    </p>
                  </div>
                )}

                {/* Submit Action */}
                <div className="pt-3">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 px-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-semibold text-sm transition-all duration-200 shadow-lg shadow-primary/25 flex items-center justify-center gap-2 group"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{role === 'Inspector' ? 'Analyzing Credentials with OCR & Gemini...' : 'Saving Credentials...'}</span>
                      </>
                    ) : (
                      <>
                        <span>{role === 'Inspector' ? 'Submit for Official Verification & Review' : 'Complete Profile & Open Dashboard'}</span>
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </>
          )}

        </div>
      </div>
    </div>
  );
}
