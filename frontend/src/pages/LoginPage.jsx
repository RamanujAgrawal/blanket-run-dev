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
  confirmForgotPassword,
  forgotPassword,
  getToken,
  signIn,
} from "../lib/auth";

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pendingNewPassword, setPendingNewPassword] = useState(null);
  const [forgotStep, setForgotStep] = useState(null); // null | "request" | "confirm"
  const [resetDestination, setResetDestination] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState(null);
  const [infoNotice, setInfoNotice] = useState(null);

  useEffect(() => {
    if (getToken()) {
      navigate("/dashboard", { replace: true });
    }
  }, [navigate]);

  function openForgotPassword() {
    setError(null);
    setInfoNotice(null);
    setResetCode("");
    setResetPassword("");
    setForgotStep("request");
  }

  function exitForgotPassword() {
    setForgotStep(null);
    setResetCode("");
    setResetPassword("");
    setError(null);
    setInfoNotice(null);
  }

  async function handleSendResetCode(e) {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);
    setSubmitting(true);
    try {
      const res = await forgotPassword(email);
      setResetDestination(res.destination);
      setForgotStep("confirm");
      setInfoNotice(`6-digit reset code sent to ${res.destination}.`);
    } catch (err) {
      setError(err?.message || "Could not send password reset code.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendResetCode() {
    setError(null);
    setInfoNotice(null);
    setResending(true);
    try {
      const res = await forgotPassword(email);
      setResetDestination(res.destination);
      setInfoNotice(`A new 6-digit reset code was sent to ${res.destination}.`);
    } catch (err) {
      setError(err?.message || "Could not resend password reset code.");
    } finally {
      setResending(false);
    }
  }

  async function handleConfirmReset(e) {
    e.preventDefault();
    setError(null);
    const cleanedCode = resetCode.trim();
    if (!/^\d{6}$/.test(cleanedCode)) {
      setError("Enter the 6-digit verification code sent to your email.");
      return;
    }
    if (!resetPassword || resetPassword.length < 8) {
      setError("Please enter a new permanent password of at least 8 characters.");
      return;
    }
    setSubmitting(true);
    try {
      await confirmForgotPassword(email, cleanedCode, resetPassword);
      setForgotStep(null);
      setResetCode("");
      setResetPassword("");
      setPassword("");
      setInfoNotice("Password reset successful. Sign in with your new password.");
    } catch (err) {
      setError(err?.message || "Invalid verification code or password policy error.");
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
            Sign in with your Amazon Cognito volunteer coordinator email and
            password to reserve hub stock, monitor IN_TRANSIT runs, and split
            surplus deliveries.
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

          <AnimatePresence mode="wait">
            {forgotStep === "request" ? (
              <motion.form
                key="forgot-step1"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                onSubmit={handleSendResetCode}
                className="mt-6 space-y-4"
              >
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                    <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                    Password Recovery
                  </div>
                  <h2 className="mt-2 text-xl font-bold text-[#0F172A]">
                    Reset Your Password
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Enter your coordinator email to receive a 6-digit password reset code.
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
                    htmlFor="forgot-email"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Email Address
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="coordinator@blanketrun.org"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-slate-900 via-blue-900 to-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_2px_0_0_#0f172a] transition-all hover:from-slate-800 hover:to-blue-800 active:scale-[0.98] disabled:opacity-50"
                  >
                    <Mail className="h-4 w-4" />
                    {submitting ? "Sending Reset Code..." : "Send Reset Code"}
                  </button>
                  <button
                    type="button"
                    onClick={exitForgotPassword}
                    className="text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    ← Back to Sign In
                  </button>
                </div>
              </motion.form>
            ) : forgotStep === "confirm" ? (
              <motion.form
                key="forgot-step2"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                onSubmit={handleConfirmReset}
                className="mt-6 space-y-4"
              >
                <div>
                  <h2 className="text-xl font-bold text-[#0F172A]">
                    Verify Code &amp; Set Password
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Enter the 6-digit code sent to{" "}
                    <strong className="text-slate-700">{resetDestination || email}</strong>{" "}
                    and choose a new permanent password.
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
                    htmlFor="reset-code"
                    className="block text-xs font-medium text-slate-600"
                  >
                    6-Digit Verification Code
                  </label>
                  <input
                    id="reset-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    autoFocus
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="000000"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-center font-mono text-lg font-semibold tracking-[0.4em] tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reset-new-password"
                    className="block text-xs font-medium text-slate-600"
                  >
                    New Permanent Password
                  </label>
                  <input
                    id="reset-new-password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={resetPassword}
                    onChange={(e) => setResetPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || resetCode.length < 6}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-slate-900 via-blue-900 to-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_2px_0_0_#0f172a] transition-all hover:from-slate-800 hover:to-blue-800 active:scale-[0.98] disabled:opacity-50"
                >
                  {submitting ? "Resetting Password..." : "Reset Password"}
                  <ArrowRight className="h-4 w-4" />
                </button>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    disabled={resending}
                    onClick={handleResendResetCode}
                    className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-800 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
                    {resending ? "Resending..." : "Resend Code"}
                  </button>
                  <button
                    type="button"
                    onClick={exitForgotPassword}
                    className="font-medium text-slate-500 hover:text-slate-800"
                  >
                    ← Back to Sign In
                  </button>
                </div>
              </motion.form>
            ) : pendingNewPassword ? (
              <motion.form
                key="new-password-form"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                onSubmit={handleNewPasswordSubmit}
                className="mt-6 space-y-4"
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
            ) : (
              <motion.form
                key="password-form"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                onSubmit={handlePasswordSubmit}
                className="mt-6 space-y-4"
              >
                <div>
                  <h2 className="text-xl font-bold text-[#0F172A]">
                    Sign in to Dispatch Dashboard
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Volunteer coordinators only. Enter your Cognito email and password.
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
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-medium text-slate-600"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={openForgotPassword}
                      className="text-xs font-medium text-blue-700 hover:text-blue-800"
                    >
                      Forgot password?
                    </button>
                  </div>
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
