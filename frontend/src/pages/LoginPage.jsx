import { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { 
  ShieldCheck, 
  Scan, 
  ArrowRight, 
  Lock, 
  KeyRound, 
  AlertCircle, 
  Loader2, 
  User, 
  Mail, 
  UserPlus, 
  LogIn, 
  Building2, 
  Briefcase, 
  FileText, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  UploadCloud, 
  RefreshCw, 
  Check, 
  X,
  Eye,
  Phone,
  Clock
} from 'lucide-react';
import { API_URL, getImageUrl } from '../lib/utils';

export default function LoginPage() {
  const { 
    loginWithGoogle, 
    loginWithDemo, 
    register, 
    login, 
    verifyOfficerId,
    fetchPendingInspectors,
    approveInspector,
    rejectInspector,
    refreshUserProfile,
    isAuthenticated, 
    isUserActive,
    isAdmin,
    user
  } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();
  const googleBtnRef = useRef(null);

  // Modes: 'login' | 'register' | 'verify_id' | 'pending_approval' | 'admin_portal'
  const [mode, setMode] = useState('login');
  
  // Login / Register Form State
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState('Inspector');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [loading, setLoading] = useState(false);

  // Officer ID Verification Form State (Requirement #2 & #3)
  const [verificationFullName, setVerificationFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [officerId, setOfficerId] = useState('');
  const [department, setDepartment] = useState('Department of Legal Metrology');
  const [designation, setDesignation] = useState('Senior Compliance Inspector');
  const [officialEmail, setOfficialEmail] = useState('');
  const [idFile, setIdFile] = useState(null);
  const [idPreviewUrl, setIdPreviewUrl] = useState('');
  const [verificationResult, setVerificationResult] = useState(null);

  // Admin Approval State (Requirement #5)
  const [pendingInspectors, setPendingInspectors] = useState([]);
  const [loadingAdmin, setLoadingAdmin] = useState(false);
  const [adminActionMsg, setAdminActionMsg] = useState('');

  const redirectPath = location.state?.from?.pathname || '/';

  // If already authenticated and active, redirect to existing dashboard
  useEffect(() => {
    if (isAuthenticated && isUserActive) {
      navigate(redirectPath, { replace: true });
    }
  }, [isAuthenticated, isUserActive, navigate, redirectPath]);

  // Sync verification form with user session if available
  useEffect(() => {
    if (user) {
      if (user.name) setVerificationFullName(user.name);
      if (user.email) setOfficialEmail(user.email);
      if (user.phone) setPhone(user.phone);
      if (user.department) setDepartment(user.department);
      if (user.designation) setDesignation(user.designation);
      if (user.officerId) setOfficerId(user.officerId);
      if (user.aiVerificationResult && user.aiVerificationResult.status !== 'NOT_SUBMITTED') {
        setVerificationResult(user.aiVerificationResult);
      }
    }
  }, [user]);

  // Load pending inspectors if in admin mode
  const loadAdminPending = async () => {
    setLoadingAdmin(true);
    const res = await fetchPendingInspectors();
    setLoadingAdmin(false);
    if (res.success) {
      setPendingInspectors(res.inspectors);
    }
  };

  useEffect(() => {
    if (mode === 'admin_portal') {
      loadAdminPending();
    }
  }, [mode]);

  // Initialize Google Identity Services
  useEffect(() => {
    const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

    if (window.google && googleClientId && googleBtnRef.current && (mode === 'login' || mode === 'register')) {
      try {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: async (response) => {
            if (response.credential) {
              setLoading(true);
              setError('');
              const res = await loginWithGoogle(response.credential);
              setLoading(false);
              if (res.success) {
                navigate(redirectPath, { replace: true });
              } else if (res.pending) {
                // If Google user is pending, send to officer ID verification
                setVerificationFullName(res.user?.name || '');
                setOfficialEmail(res.user?.email || '');
                if (res.user?.aiVerificationResult && res.user.aiVerificationResult.status !== 'NOT_SUBMITTED') {
                  setVerificationResult(res.user.aiVerificationResult);
                  setMode('pending_approval');
                } else {
                  setMode('verify_id');
                }
              } else {
                setError(res.error || 'Google authentication failed');
              }
            }
          }
        });

        window.google.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'outline',
          size: 'large',
          width: 320,
          text: mode === 'register' ? 'signup_with' : 'signin_with',
          shape: 'pill'
        });
      } catch (err) {
        console.warn('Could not initialize Google Identity Services:', err);
      }
    }
  }, [loginWithGoogle, mode, navigate, redirectPath]);

  // Handle Login & Register Form Submit
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    if (!email.trim() || !password) {
      setError('Please fill in all required credentials.');
      return;
    }

    setLoading(true);

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        setLoading(false);
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        setLoading(false);
        return;
      }

      if (role === 'Inspector') {
        if (!phone.trim()) {
          setError('Please provide your official contact Phone Number.');
          setLoading(false);
          return;
        }
        if (!officerId.trim()) {
          setError('Please provide your official Govt Officer ID / Badge Number.');
          setLoading(false);
          return;
        }
        if (!idFile) {
          setError('Please upload a clear photograph or scan of your official Government ID card.');
          setLoading(false);
          return;
        }
      }

      const res = await register(email.trim(), password, name.trim(), role, {
        phone: phone.trim(),
        officerId: officerId.trim(),
        department: department.trim(),
        designation: designation.trim()
      });

      if (!res.success) {
        setLoading(false);
        setError(res.error || 'Registration failed');
        return;
      }

      // If registered as Inspector with ID document uploaded, immediately submit verification!
      if (role === 'Inspector' && idFile) {
        const formData = new FormData();
        formData.append('fullName', name.trim());
        formData.append('officerId', officerId.trim());
        formData.append('phone', phone.trim());
        formData.append('department', department.trim());
        formData.append('designation', designation.trim());
        formData.append('officialEmail', email.trim());
        formData.append('idDocument', idFile);

        const verifyRes = await verifyOfficerId(formData);
        setLoading(false);

        if (verifyRes.success) {
          setVerificationResult(verifyRes.aiVerificationResult);
          setMode('pending_approval');
        } else {
          setVerificationFullName(name.trim());
          setOfficialEmail(email.trim());
          setMode('verify_id');
          setError(verifyRes.error || 'Account registered, but ID verification encountered an issue. Please re-upload your ID card.');
        }
      } else if (role === 'Inspector') {
        setLoading(false);
        setVerificationFullName(name.trim());
        setOfficialEmail(email.trim());
        setMode('verify_id');
      } else {
        setLoading(false);
        navigate(redirectPath, { replace: true });
      }
    } else {
      // Normal Login
      const res = await login(email.trim(), password);
      setLoading(false);
      if (res.success) {
        navigate(redirectPath, { replace: true });
      } else if (res.pending) {
        // Requirement #1 & #4: Account is pending officer verification or administrator approval
        setVerificationFullName(res.user?.name || '');
        setOfficialEmail(res.user?.email || email.trim());
        if (res.user?.phone) setPhone(res.user.phone);
        if (res.user?.aiVerificationResult && res.user.aiVerificationResult.status !== 'NOT_SUBMITTED') {
          setVerificationResult(res.user.aiVerificationResult);
          setMode('pending_approval');
        } else {
          setMode('verify_id');
        }
      } else {
        setError(res.error || 'Login failed');
      }
    }
  };

  // Handle Officer ID File Selection
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setIdFile(file);
      const url = URL.createObjectURL(file);
      setIdPreviewUrl(url);
    }
  };

  // Handle Officer ID Verification Submission (Requirement #3)
  const handleVerifyOfficerIdSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!idFile) {
      setError('Please upload a clear photograph or scan of your official Officer ID card.');
      return;
    }
    if (!verificationFullName.trim() || !officerId.trim() || !department.trim() || !designation.trim()) {
      setError('Please fill in all officer credentials.');
      return;
    }
    if (!phone.trim()) {
      setError('Please provide your official contact Phone Number.');
      return;
    }

    setLoading(true);

    const formData = new FormData();
    formData.append('fullName', verificationFullName.trim());
    formData.append('officerId', officerId.trim());
    formData.append('phone', phone.trim());
    formData.append('department', department.trim());
    formData.append('designation', designation.trim());
    formData.append('officialEmail', officialEmail.trim());
    formData.append('idDocument', idFile);

    const res = await verifyOfficerId(formData);
    setLoading(false);

    if (res.success) {
      setVerificationResult(res.aiVerificationResult);
      setMode('pending_approval');
    } else {
      setError(res.error || 'Failed to submit officer ID verification');
    }
  };

  // Handle Instant Inspector Access (Requirement #7: Strictly uses authorized demo account)
  const handleDemoLogin = async () => {
    setLoading(true);
    setError('');
    const res = await loginWithDemo('Inspector');
    setLoading(false);
    if (res.success) {
      navigate(redirectPath, { replace: true });
    } else {
      setError(res.error || 'Failed to login via demo account');
    }
  };

  // Admin Actions: Approve or Reject Inspector
  const handleAdminApprove = async (inspectorId) => {
    const res = await approveInspector(inspectorId);
    if (res.success) {
      setAdminActionMsg(res.message);
      loadAdminPending();
    } else {
      setError(res.error);
    }
  };

  const handleAdminReject = async (inspectorId) => {
    const reason = window.prompt('Please provide a reason for rejecting this officer credential:', 'Credentials could not be verified against departmental records.');
    if (reason === null) return;
    const res = await rejectInspector(inspectorId, reason);
    if (res.success) {
      setAdminActionMsg(res.message);
      loadAdminPending();
    } else {
      setError(res.error);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-slate-50 via-white to-slate-100 dark:from-zinc-950 dark:via-zinc-900 dark:to-zinc-950 p-6 relative overflow-hidden">
      {/* Background Decorative Gradients */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-primary/15 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-emerald-500/10 rounded-full blur-[140px] pointer-events-none" />

      <div className={`w-full ${mode === 'admin_portal' ? 'max-w-4xl' : 'max-w-md'} relative z-10 transition-all duration-300`}>
        {/* Brand Card */}
        <div className="bg-white/85 dark:bg-card/90 backdrop-blur-2xl border border-border/80 rounded-3xl p-8 shadow-2xl space-y-6">
          
          {/* Header */}
          <div className="text-center space-y-2">
            <div className="inline-flex p-3 rounded-2xl bg-gradient-to-br from-primary to-purple-600 text-white shadow-xl shadow-primary/25 mb-1">
              <Scan className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-black tracking-tight text-foreground flex items-center justify-center gap-1.5">
              PackSure <span className="text-primary font-medium">AI</span>
            </h1>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Legal Metrology Enforcement Portal
            </p>
          </div>

          {/* Mode Switcher Tabs (Only in login/register) */}
          {(mode === 'login' || mode === 'register') && (
            <div className="flex p-1 bg-black/5 dark:bg-white/5 rounded-2xl border border-border/50">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); setSuccessMessage(''); }}
                className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                  mode === 'login'
                    ? 'bg-white dark:bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setError(''); setSuccessMessage(''); }}
                className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                  mode === 'register'
                    ? 'bg-white dark:bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Create Account</span>
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-medium flex items-start gap-2.5 animate-in fade-in duration-200">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-medium flex items-start gap-2.5 animate-in fade-in duration-200">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW 1: SIGN IN & CREATE ACCOUNT (Requirement #1 & #2) */}
          {/* ========================================================================= */}
          {(mode === 'login' || mode === 'register') && (
            <>
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <User className="w-3 h-3 text-primary" />
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Inspector Officer Name"
                      className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Mail className="w-3 h-3 text-primary" />
                    Official Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="officer@department.gov.in"
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                  />
                </div>

                {mode === 'register' && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Briefcase className="w-3 h-3 text-primary" />
                      Requested Role
                    </label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm font-medium"
                    >
                      <option value="Inspector">Inspector (Requires Official ID Verification & Admin Approval)</option>
                      <option value="Viewer">Viewer (Public / Read-Only Access)</option>
                    </select>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Note: Inspector access requires uploading your official government ID card for verification.
                    </p>
                  </div>
                )}

                {mode === 'register' && role === 'Inspector' && (
                  <div className="space-y-3 p-3.5 rounded-2xl bg-black/5 dark:bg-white/5 border border-border/60">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Inspector Verification Details
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <Phone className="w-3 h-3 text-primary" />
                        Official Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="e.g. +91 98765 43210"
                        className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm font-medium"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <KeyRound className="w-3 h-3 text-primary" />
                        Govt ID Card / Badge Number *
                      </label>
                      <input
                        type="text"
                        required
                        value={officerId}
                        onChange={(e) => setOfficerId(e.target.value)}
                        placeholder="e.g. LM-TS-2026-8814"
                        className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm font-mono"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                          <Building2 className="w-3 h-3 text-primary" /> Department
                        </label>
                        <input
                          type="text"
                          required
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          placeholder="e.g. Legal Metrology Dept"
                          className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-background/50 text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                          <Briefcase className="w-3 h-3 text-primary" /> Designation
                        </label>
                        <input
                          type="text"
                          required
                          value={designation}
                          onChange={(e) => setDesignation(e.target.value)}
                          placeholder="e.g. Senior Inspector"
                          className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-background/50 text-sm"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <UploadCloud className="w-3.5 h-3.5 text-primary" /> Official Photo ID / Govt ID Card Upload *
                        </span>
                        <span className="text-[10px] text-muted-foreground">JPG, PNG (Max 10MB)</span>
                      </label>
                      <div className="border-2 border-dashed border-border rounded-xl p-3 text-center hover:border-primary/50 transition-colors bg-background/50">
                        {idPreviewUrl ? (
                          <div className="space-y-2">
                            <img 
                              src={idPreviewUrl} 
                              alt="Uploaded ID Card Preview" 
                              className="max-h-32 mx-auto object-contain rounded-lg shadow-md ring-1 ring-border/50"
                            />
                            <p className="text-[11px] text-muted-foreground font-medium">{idFile?.name}</p>
                            <button
                              type="button"
                              onClick={() => { setIdFile(null); setIdPreviewUrl(''); }}
                              className="text-xs text-destructive hover:underline"
                            >
                              Change File
                            </button>
                          </div>
                        ) : (
                          <label className="cursor-pointer block space-y-1 py-2">
                            <FileText className="w-6 h-6 text-muted-foreground mx-auto" />
                            <span className="text-xs font-bold text-primary block">Upload Official Govt ID Card</span>
                            <span className="text-[10px] text-muted-foreground block">AI will verify ID number & department via OCR</span>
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
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-primary" />
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                  />
                </div>

                {mode === 'register' && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Lock className="w-3 h-3 text-primary" />
                      Confirm Password
                    </label>
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-semibold text-sm transition-all duration-200 shadow-md shadow-primary/20 flex items-center justify-center gap-2 group mt-2"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Authenticating...</span>
                    </>
                  ) : (
                    <>
                      <span>{mode === 'register' ? 'Register & Verify Identity' : 'Sign In to Portal'}</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </>
                  )}
                </button>
              </form>

              {/* Social / Google Divider */}
              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-border"></div>
                <span className="flex-shrink mx-3 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                  Or Authenticate With
                </span>
                <div className="flex-grow border-t border-border"></div>
              </div>

              {/* Google Sign-In (Requirement #6) */}
              <div className="flex flex-col items-center justify-center">
                <div ref={googleBtnRef} className="w-full flex justify-center" />

                {(!import.meta.env.VITE_GOOGLE_CLIENT_ID || !window.google) && (
                  <button
                    type="button"
                    onClick={handleDemoLogin}
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl border border-border hover:bg-black/5 dark:hover:bg-white/5 font-medium text-xs text-foreground transition-all duration-200 shadow-sm"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                    <span>Continue with Google</span>
                  </button>
                )}
              </div>

              {/* Instant Inspector Access (Requirement #7: strictly uses authorized demo account) */}
              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl border border-primary/30 bg-primary/5 hover:bg-primary/10 text-primary font-semibold text-xs transition-all flex items-center justify-center gap-2"
                title="Log in with predefined authorized demo inspector (inspector.demo@packsure.gov.in)"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Instant Inspector Access (Demo Mode)</span>
              </button>
            </>
          )}

          {/* ========================================================================= */}
          {/* VIEW 2: OFFICIAL ID VERIFICATION (Requirement #2 & #3) */}
          {/* ========================================================================= */}
          {mode === 'verify_id' && (
            <div className="space-y-5 animate-in fade-in duration-300">
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/50 text-amber-900 dark:text-amber-200 text-xs leading-relaxed space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-sm">
                  <ShieldCheck className="w-4 h-4 text-amber-600" />
                  Official Inspector ID Verification Required
                </div>
                <p>
                  In accordance with statutory enforcement protocols, please provide your official credentials and upload your Legal Metrology identification card.
                </p>
              </div>

              <form onSubmit={handleVerifyOfficerIdSubmit} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <User className="w-3 h-3 text-primary" /> Full Name (As printed on ID)
                  </label>
                  <input
                    type="text"
                    required
                    value={verificationFullName}
                    onChange={(e) => setVerificationFullName(e.target.value)}
                    placeholder="e.g. Officer Full Name"
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-background/50 text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Phone className="w-3 h-3 text-primary" /> Contact Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. +91 98765 43210"
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-background/50 text-sm font-medium"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <KeyRound className="w-3 h-3 text-primary" /> Official Officer ID / Badge Number
                  </label>
                  <input
                    type="text"
                    required
                    value={officerId}
                    onChange={(e) => setOfficerId(e.target.value)}
                    placeholder="e.g. LM-IND-2026-8814"
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-background/50 text-sm font-mono"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Building2 className="w-3 h-3 text-primary" /> Department
                    </label>
                    <input
                      type="text"
                      required
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="e.g. Legal Metrology Dept"
                      className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-background/50 text-sm"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Briefcase className="w-3 h-3 text-primary" /> Designation
                    </label>
                    <input
                      type="text"
                      required
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      placeholder="e.g. Senior Inspector"
                      className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-background/50 text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Mail className="w-3 h-3 text-primary" /> Official Government Email
                  </label>
                  <input
                    type="email"
                    required
                    value={officialEmail}
                    onChange={(e) => setOfficialEmail(e.target.value)}
                    placeholder="officer@department.gov.in"
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-background/50 text-sm"
                  />
                </div>

                {/* ID Document Upload */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <UploadCloud className="w-3.5 h-3.5 text-primary" /> Official Photo ID / Credential Upload
                  </label>
                  <div className="border-2 border-dashed border-border rounded-2xl p-4 text-center hover:border-primary/50 transition-colors bg-black/5 dark:bg-white/5">
                    {idPreviewUrl ? (
                      <div className="space-y-2">
                        <img 
                          src={idPreviewUrl} 
                          alt="Uploaded ID Card Preview" 
                          className="max-h-40 mx-auto object-contain rounded-lg shadow-md ring-1 ring-border/50"
                        />
                        <p className="text-[11px] text-muted-foreground font-medium">{idFile?.name}</p>
                        <button
                          type="button"
                          onClick={() => { setIdFile(null); setIdPreviewUrl(''); }}
                          className="text-xs text-destructive hover:underline"
                        >
                          Change File
                        </button>
                      </div>
                    ) : (
                      <label className="cursor-pointer block space-y-1">
                        <FileText className="w-8 h-8 text-muted-foreground mx-auto mb-1" />
                        <span className="text-xs font-bold text-primary block">Click to select photo or scan</span>
                        <span className="text-[10px] text-muted-foreground block">Supports JPG, PNG, WebP (Max 10MB)</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          onChange={handleFileChange}
                          className="hidden"
                          required
                        />
                      </label>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="px-4 py-3 rounded-xl border border-border text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 py-3 px-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-semibold text-sm transition-all shadow-md flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Analyzing with OCR & Gemini...</span>
                      </>
                    ) : (
                      <>
                        <span>Submit for Verification</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW 3: PENDING APPROVAL SCREEN (Requirement #4) */}
          {/* ========================================================================= */}
          {mode === 'pending_approval' && (
            <div className="space-y-5 animate-in fade-in duration-300">
              <div className="text-center space-y-2">
                <div className="w-12 h-12 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
                  <Clock className="w-6 h-6 animate-pulse" />
                </div>
                <h2 className="text-lg font-black text-foreground">
                  Inspector Application Pending
                </h2>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Your identity credential has been parsed by AI and submitted to the Department Administrator for official approval.
                </p>
              </div>

              {/* AI Verification Analysis Card (Requirement #3) */}
              {verificationResult && (
                <div className="p-4 rounded-2xl bg-card border border-border shadow-sm space-y-3">
                  <div className="flex items-center justify-between border-b border-border/50 pb-2">
                    <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                      AI Credential Analysis
                    </span>
                    <span className={`text-[10px] font-black px-2.5 py-1 rounded-full border uppercase tracking-wider flex items-center gap-1 ${
                      verificationResult.status === 'MATCH'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                        : verificationResult.status === 'MISMATCH'
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                    }`}>
                      {verificationResult.status === 'MATCH' && <CheckCircle2 className="w-3 h-3" />}
                      {verificationResult.status === 'MISMATCH' && <XCircle className="w-3 h-3" />}
                      {verificationResult.status === 'REVIEW REQUIRED' && <AlertTriangle className="w-3 h-3" />}
                      {verificationResult.status}
                    </span>
                  </div>

                  <p className="text-xs text-foreground/90 leading-relaxed">
                    {verificationResult.explanation || 'AI compared official card transcription against submitted officer details.'}
                  </p>

                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                    <div className="p-2 rounded-lg bg-black/5 dark:bg-white/5 flex items-center justify-between">
                      <span className="text-muted-foreground">Name Check:</span>
                      <span className={verificationResult.nameMatch ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                        {verificationResult.nameMatch ? '✓ Verified' : '✗ Mismatch'}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-black/5 dark:bg-white/5 flex items-center justify-between">
                      <span className="text-muted-foreground">Officer ID:</span>
                      <span className={verificationResult.officerIdMatch ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                        {verificationResult.officerIdMatch ? '✓ Verified' : '✗ Mismatch'}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-black/5 dark:bg-white/5 flex items-center justify-between">
                      <span className="text-muted-foreground">Department:</span>
                      <span className={verificationResult.departmentMatch ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                        {verificationResult.departmentMatch ? '✓ Verified' : '✗ Review'}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-black/5 dark:bg-white/5 flex items-center justify-between">
                      <span className="text-muted-foreground">Designation:</span>
                      <span className={verificationResult.designationMatch ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                        {verificationResult.designationMatch ? '✓ Verified' : '✗ Review'}
                      </span>
                    </div>
                  </div>

                  {verificationResult.mismatches && verificationResult.mismatches.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-[11px] space-y-1">
                      <div className="font-bold">Detected Discrepancies:</div>
                      <ul className="list-disc list-inside space-y-0.5">
                        {verificationResult.mismatches.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Requirement #3 Crucial Note */}
              <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-700 dark:text-blue-300 text-xs leading-relaxed flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <strong>Administrative Policy:</strong> Gemini / OCR verification alone does not grant Inspector authority. Only an authorized Department Administrator can approve and activate your inspection account.
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    setLoading(true);
                    const refreshed = await refreshUserProfile();
                    setLoading(false);
                    if (refreshed && refreshed.accountStatus === 'ACTIVE') {
                      navigate(redirectPath, { replace: true });
                    } else {
                      setSuccessMessage('Status checked: Account is currently awaiting administrator review.');
                    }
                  }}
                  disabled={loading}
                  className="flex-1 py-3 px-4 rounded-xl border border-border hover:bg-black/5 dark:hover:bg-white/5 text-foreground font-semibold text-xs transition-all flex items-center justify-center gap-2"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Check Approval Status</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="px-4 py-3 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-all"
                >
                  Back to Sign In
                </button>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW 4: ADMIN VERIFICATION & APPROVAL PORTAL (Requirement #5) */}
          {/* ========================================================================= */}
          {mode === 'admin_portal' && (
            <div className="space-y-5 animate-in fade-in duration-300">
              <div className="flex items-center justify-between border-b border-border/50 pb-3">
                <div>
                  <h2 className="text-base font-black text-foreground flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-primary" />
                    Administrator Inspector Approval Portal
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Review submitted Officer IDs, inspect OCR & Gemini comparison results, and grant or reject active Inspector access.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="px-3 py-1.5 rounded-lg border border-border text-xs font-semibold hover:bg-black/5"
                >
                  Close Admin Portal
                </button>
              </div>

              {adminActionMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                  ✓ {adminActionMsg}
                </div>
              )}

              {loadingAdmin ? (
                <div className="py-12 text-center text-muted-foreground text-xs flex flex-col items-center gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-primary" />
                  <span>Loading pending inspector verifications...</span>
                </div>
              ) : pendingInspectors.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground text-xs space-y-1">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                  <div className="font-bold text-sm text-foreground">No Pending Inspector Verifications</div>
                  <p>All registered officer credentials have been reviewed and adjudicated.</p>
                </div>
              ) : (
                <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1">
                  {pendingInspectors.map((insp) => (
                    <div key={insp.id} className="p-4 rounded-2xl bg-black/5 dark:bg-white/5 border border-border/70 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-foreground">{insp.name}</div>
                          <div className="text-xs text-muted-foreground">{insp.email} &bull; ID: <span className="font-mono font-bold text-foreground">{insp.officerId || 'Not submitted'}</span></div>
                          <div className="text-xs text-muted-foreground">{insp.designation || 'Inspector'} &bull; {insp.department || 'Department of Legal Metrology'}</div>
                        </div>

                        {/* AI Status Badge */}
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-black px-2.5 py-1 rounded-full border uppercase tracking-wider ${
                            insp.aiVerificationResult?.status === 'MATCH'
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              : insp.aiVerificationResult?.status === 'MISMATCH'
                              ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/30'
                              : 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/30'
                          }`}>
                            AI Check: {insp.aiVerificationResult?.status || 'PENDING'}
                          </span>
                        </div>
                      </div>

                      {/* Document Preview & OCR Result */}
                      {insp.idDocumentUrl && (
                        <div className="flex flex-col sm:flex-row gap-3 p-3 rounded-xl bg-background border border-border/50">
                          <img
                            src={getImageUrl(insp.idDocumentUrl)}
                            alt="Officer ID Credential"
                            className="w-32 h-24 object-cover rounded-lg border shadow-xs shrink-0"
                            onError={(e) => { e.target.style.display = 'none'; }}
                          />
                          <div className="text-xs text-muted-foreground space-y-1">
                            <div className="font-bold text-foreground">AI Assessment Summary:</div>
                            <p>{insp.aiVerificationResult?.explanation || 'Uploaded ID submitted for verification.'}</p>
                            <div className="flex flex-wrap gap-2 text-[10px] font-medium pt-1">
                              <span className={insp.aiVerificationResult?.nameMatch ? 'text-emerald-600' : 'text-rose-600'}>
                                Name: {insp.aiVerificationResult?.nameMatch ? 'Match' : 'Mismatch'}
                              </span>
                              <span>&bull;</span>
                              <span className={insp.aiVerificationResult?.officerIdMatch ? 'text-emerald-600' : 'text-rose-600'}>
                                ID: {insp.aiVerificationResult?.officerIdMatch ? 'Match' : 'Mismatch'}
                              </span>
                              <span>&bull;</span>
                              <span className={insp.aiVerificationResult?.departmentMatch ? 'text-emerald-600' : 'text-amber-600'}>
                                Dept: {insp.aiVerificationResult?.departmentMatch ? 'Match' : 'Review'}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Approval Actions */}
                      <div className="flex items-center justify-end gap-2 pt-1 border-t border-border/40">
                        <button
                          type="button"
                          onClick={() => handleAdminReject(insp.id)}
                          className="px-3 py-1.5 rounded-lg border border-destructive/30 hover:bg-destructive/10 text-destructive text-xs font-bold transition-all"
                        >
                          Reject Application
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAdminApprove(insp.id)}
                          className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve & Activate Officer</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Footer Security & Admin Portal Switcher */}
          <div className="pt-3 border-t border-border/70 flex flex-col sm:flex-row items-center justify-between gap-2 text-muted-foreground text-xs">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>End-to-End Encrypted & Audited System</span>
            </div>

            {/* Administrator Portal Switcher (Requirement #5) */}
            <button
              type="button"
              onClick={() => {
                setError('');
                setAdminActionMsg('');
                if (mode === 'admin_portal') {
                  setMode('login');
                } else {
                  setMode('admin_portal');
                }
              }}
              className="text-[11px] font-bold text-primary hover:underline flex items-center gap-1"
            >
              <span>{mode === 'admin_portal' ? 'Back to Sign In' : 'Admin Approval Portal'}</span>
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}
