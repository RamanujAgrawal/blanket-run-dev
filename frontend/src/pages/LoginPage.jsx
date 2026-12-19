import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Truck,
} from "lucide-react";
import {
  completeNewPassword,
  confirmEmailOtp,
  getToken,
  initiateEmailOtp,
  signIn,
} from "../lib/auth";

const AUTH_MODES = [
  { id: "otp", label: "Sign in with Email OTP" },
  { id: "password", label: "Sign in with Password" },
];

export function LoginPage() {
  const navigate = useNavigate();
  const [authMode, setAuthMode] = useState("otp");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpChallenge, setOtpChallenge] = useState(null);
  const [newPassword, setNewPassword] = useState("");
  const [pendingNewPassword, setPendingNewPassword] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState(null);
  const [infoNotice, setInfoNotice] = useState(null);

  useEffect(() => {
    if (getToken()) {
      navigate("/dashboard", { replace: true });
    }
  }, [navigate]);

  function handleModeChange(mode) {
    setAuthMode(mode);
    setError(null);
    setInfoNotice(null);
    setOtpChallenge(null);
    setOtpCode("");
    setPendingNewPassword(null);
    setNewPassword("");
  }

  async function handleSendOtp(e) {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);
    setSubmitting(true);
    try {
      const result = await initiateEmailOtp(email);
      if (result.status === "SUCCESS") {
        navigate("/dashboard", { replace: true });
      } else if (result.status === "EMAIL_OTP") {
        setOtpChallenge(result);
        setOtpCode("");
        setInfoNotice(`6-digit code sent to ${result.destination}.`);
      }
    } catch (err) {
      setError(err?.message || "Could not send one-time code.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendOtp() {
    setError(null);
    setInfoNotice(null);
    setResending(true);
    try {
      const result = await initiateEmailOtp(email);
      if (result.status === "EMAIL_OTP") {
        setOtpChallenge(result);
        setInfoNotice(`A new 6-digit code was sent to ${result.destination}.`);
      }
    } catch (err) {
      setError(err?.message || "Could not resend one-time code.");
    } finally {
      setResending(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);
    const cleaned = otpCode.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setError("Enter the 6-digit verification code sent to your email.");
      return;
    }
    setSubmitting(true);
    try {
      const result = await confirmEmailOtp(
        otpChallenge.session,
        otpChallenge.username,
        cleaned
      );
      if (result.status === "SUCCESS") {
        navigate("/dashboard", { replace: true });
      } else if (result.status === "EMAIL_OTP") {
        setOtpChallenge(result);
        setError("Code did not match. Please try again or request a new code.");
      }
    } catch (err) {
      setError(err?.message || "Invalid or expired verification code.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePasswordSubmit(e) {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);
    setSubmitting(true);
    try {
      const result = await signIn(email, password);
      if (result.status === "SUCCESS") {
        navigate("/dashboard", { replace: true });
      } else if (result.status === "NEW_PASSWORD_REQUIRED") {
        setPendingNewPassword(result);
        setPassword("");
      }
    } catch (err) {
      setError(err?.message || "Invalid email or password.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleNewPasswordSubmit(e) {
    e.preventDefault();
    setError(null);
    if (!newPassword || newPassword.length < 8) {
      setError("Please enter a permanent password of at least 8 characters.");
      return;
    }
    setSubmitting(true);
    try {
      const result = await completeNewPassword(pendingNewPassword, newPassword);
      if (result.status === "SUCCESS") {
        navigate("/dashboard", { replace: true });
      }
    } catch (err) {
      setError(err?.message || "Could not update password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen grid-cols-1 bg-slate-50 lg:grid-cols-2">
      {/* Left Midnight Navy Panel */}
      <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#0F172A] via-slate-900 to-blue-950 p-8 text-white sm:p-12">
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)",
            backgroundSize: "36px 36px",
          }}
        />

        <Link to="/" className="relative z-10 inline-flex w-fit items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-lg shadow-amber-500/30 ring-1 ring-amber-400/30">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-base font-semibold tracking-tight text-white">
              Blanket Run
            </span>
            <span className="block text-xs text-slate-300">
              Winter Relief Dispatch
            </span>
          </div>
        </Link>

        <div className="relative z-10 my-10 max-w-md space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Volunteer Coordinator Access
          </span>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Dispatch Operations &amp; Live Inventory Control
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Sign in with a one-time email passcode or your Amazon Cognito password
            to reserve hub stock, monitor IN_TRANSIT runs, and split surplus
            deliveries.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>Community intake remains public at /intake</span>
          <Link to="/intake" className="font-semibold text-amber-300 hover:text-amber-200">
            Open Intake Portal →
          </Link>
        </div>
      </div>

      {/* Right Login Card */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">
              <Lock className="h-3.5 w-3.5 text-slate-500" />
              Admin Sign-In
            </span>
            <Link
              to="/"
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              ← Back to Home
            </Link>
          </div>

          {!pendingNewPassword && (
            <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
              {AUTH_MODES.map((mode) => {
                const isActive = authMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => handleModeChange(mode.id)}
                    className={`relative rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                      isActive
                        ? "text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="loginMethodPill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-[#0F172A] shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{mode.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <AnimatePresence mode="wait">
            {pendingNewPassword ? (
              <motion.form
                key="new-password-form"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                onSubmit={handleNewPasswordSubmit}
                className="mt-5 space-y-4"
              >
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                    <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                    First-Time Password Setup
                  </div>
                  <h2 className="mt-2 text-xl font-bold text-[#0F172A]">
                    Set New Permanent Password
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Your temporary Cognito password must be replaced before entering the
                    dispatch dashboard.
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="new-permanent-password"
                    className="block text-xs font-medium text-slate-600"
                  >
                    New Permanent Password
                  </label>
                  <input
                    id="new-permanent-password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-slate-900 via-blue-900 to-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_2px_0_0_#0f172a] transition-all hover:from-slate-800 hover:to-blue-800 active:scale-[0.98] disabled:opacity-50"
                  >
                    {submitting ? "Updating Password..." : "Save Password & Continue"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingNewPassword(null);
                      setNewPassword("");
                      setError(null);
                    }}
                    className="text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    ← Use a different account
                  </button>
                </div>
              </motion.form>
            ) : authMode === "otp" && !otpChallenge ? (
              <motion.form
                key="otp-step1"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                onSubmit={handleSendOtp}
                className="mt-5 space-y-4"
              >
                <div>
                  <h2 className="text-xl font-bold text-[#0F172A]">
                    Email One-Time Passcode
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Enter your coordinator email to receive a 6-digit verification code.
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="otp-email"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Email Address
                  </label>
                  <input
                    id="otp-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="coordinator@blanketrun.org"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-slate-900 via-blue-900 to-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_2px_0_0_#0f172a] transition-all hover:from-slate-800 hover:to-blue-800 active:scale-[0.98] disabled:opacity-50"
                >
                  <Mail className="h-4 w-4" />
                  {submitting ? "Sending Code..." : "Send One-Time Code"}
                </button>
              </motion.form>
            ) : authMode === "otp" && otpChallenge ? (
              <motion.form
                key="otp-step2"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                onSubmit={handleVerifyOtp}
                className="mt-5 space-y-4"
              >
                <div>
                  <h2 className="text-xl font-bold text-[#0F172A]">
                    Enter 6-Digit Code
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Check <strong className="text-slate-700">{otpChallenge.destination}</strong>{" "}
                    for your one-time sign-in code.
                  </p>
                </div>

                {infoNotice && (
                  <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{infoNotice}</span>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="otp-code"
                    className="block text-xs font-medium text-slate-600"
                  >
                    One-Time Passcode
                  </label>
                  <input
                    id="otp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    autoFocus
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="000000"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-center font-mono text-lg font-semibold tracking-[0.4em] tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || otpCode.length < 6}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-slate-900 via-blue-900 to-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_2px_0_0_#0f172a] transition-all hover:from-slate-800 hover:to-blue-800 active:scale-[0.98] disabled:opacity-50"
                >
                  {submitting ? "Verifying..." : "Verify & Sign In"}
                  <ArrowRight className="h-4 w-4" />
                </button>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    disabled={resending}
                    onClick={handleResendOtp}
                    className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-800 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
                    {resending ? "Resending..." : "Resend Code"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpChallenge(null);
                      setOtpCode("");
                      setError(null);
                      setInfoNotice(null);
                    }}
                    className="font-medium text-slate-500 hover:text-slate-800"
                  >
                    Change email
                  </button>
                </div>
              </motion.form>
            ) : (
              <motion.form
                key="password-form"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                onSubmit={handlePasswordSubmit}
                className="mt-5 space-y-4"
              >
                <div>
                  <h2 className="text-xl font-bold text-[#0F172A]">
                    Sign in with Password
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Volunteer coordinators only. Enter your Cognito email and password.
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="coordinator@blanketrun.org"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-slate-900 via-blue-900 to-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_2px_0_0_#0f172a] transition-all hover:from-slate-800 hover:to-blue-800 active:scale-[0.98] disabled:opacity-50"
                >
                  {submitting ? "Signing In..." : "Sign In to Dashboard"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
