import { type FormEvent, useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { motion } from 'motion/react';
import type { AdminVaultRecord, Language } from '../types';
import { HeroPattern2D } from './AmbientBackdrop2D';
import { MuktaEmblem } from './Illustrations';

interface AdminAccessGateProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  brandName: string;
  logoText: string;
  logoUrl: string;
  adminEmail: string;
  vault: AdminVaultRecord | null;
  vaultLoaded: boolean;
  onSetupVault: (username: string, password: string) => Promise<void>;
  onVerifyVault: (username: string, password: string) => Promise<boolean>;
  onUnlocked: () => void;
}

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,40}$/;

export function AdminAccessGate({
  open,
  onClose,
  lang,
  brandName,
  logoText,
  logoUrl,
  adminEmail,
  vault,
  vaultLoaded,
  onSetupVault,
  onVerifyVault,
  onUnlocked,
}: AdminAccessGateProps) {
  const bn = lang === 'bn';
  const isFirstRun = vaultLoaded && vault === null;

  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntilMs, setLockedUntilMs] = useState(0);
  const [cooldownSec, setCooldownSec] = useState(0);

  useEffect(() => {
    if (!open) return;
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirm(false);
    setError(null);
    if (vault) {
      setUsername('');
    } else {
      setUsername('admin');
    }
  }, [open, vault]);

  useEffect(() => {
    if (!lockedUntilMs) {
      setCooldownSec(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((lockedUntilMs - Date.now()) / 1000));
      setCooldownSec(left);
      if (left === 0) setLockedUntilMs(0);
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [lockedUntilMs]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || cooldownSec > 0 || !vaultLoaded) return;
    setError(null);

    const cleanUser = username.trim();

    if (isFirstRun) {
      if (!USERNAME_PATTERN.test(cleanUser)) {
        setError(
          bn
            ? 'ইউজারনেম ৩–৪০ অক্ষরের হতে হবে (ইংরেজি অক্ষর, সংখ্যা, ডট, আন্ডারস্কোর বা হাইফেন)।'
            : 'Username must be 3–40 characters (letters, numbers, dot, underscore, or hyphen).'
        );
        return;
      }
      if (password.length < 8 || password.length > 64) {
        setError(
          bn
            ? 'নিরাপদ পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।'
            : 'Password must be at least 8 characters long.'
        );
        return;
      }
      if (password !== confirmPassword) {
        setError(bn ? 'দুটি পাসওয়ার্ড এক নয়।' : 'Passwords do not match.');
        return;
      }

      setSubmitting(true);
      try {
        await onSetupVault(cleanUser, password);
        setPassword('');
        setConfirmPassword('');
        onUnlocked();
      } catch {
        setError(
          bn
            ? 'অ্যাডমিন অ্যাক্সেস সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not save admin credentials. Please try again.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!cleanUser || !password) {
      setError(
        bn ? 'ইউজারনেম এবং পাসওয়ার্ড দিন।' : 'Please enter both username and password.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const ok = await onVerifyVault(cleanUser, password);
      if (ok) {
        setFailedAttempts(0);
        setPassword('');
        onUnlocked();
      } else {
        const nextFails = failedAttempts + 1;
        setFailedAttempts(nextFails);
        if (nextFails >= 5) {
          setLockedUntilMs(Date.now() + 30000);
          setFailedAttempts(0);
          setError(
            bn
              ? 'অনেকবার ভুল চেষ্টা করা হয়েছে। ৩০ সেকেন্ড পর আবার চেষ্টা করুন।'
              : 'Too many failed attempts. Please wait 30 seconds before trying again.'
          );
        } else {
          setError(
            bn
              ? 'ইউজারনেম অথবা পাসওয়ার্ড সঠিক নয়।'
              : 'Incorrect admin username or password.'
          );
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={bn ? 'অ্যাডমিন অ্যাক্সেস' : 'Admin Access'}
      className="fixed inset-0 z-[55] flex items-center justify-center bg-[#031F1A]/75 backdrop-blur-md p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md overflow-hidden rounded-3xl bg-[#F7FBF9] border border-white/80 shadow-2xl"
      >
        <div className="mukta-hero-gradient relative px-6 py-6 text-white overflow-hidden">
          <HeroPattern2D />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="relative z-10 flex items-center gap-3.5">
            <MuktaEmblem
              size={50}
              shape="rounded"
              logoText={logoText}
              logoUrl={logoUrl}
              animated
              className="shrink-0 shadow-lg"
            />
            <div className="min-w-0 pr-8">
              <p className="text-[11px] font-bold text-[#FDE08D] tracking-wide truncate">
                {brandName}
              </p>
              <h2 className="text-lg font-extrabold leading-tight">
                {!vaultLoaded
                  ? bn
                    ? 'যাচাই করা হচ্ছে...'
                    : 'Loading Vault...'
                  : isFirstRun
                  ? bn
                    ? 'প্রথমবার অ্যাডমিন সেটআপ'
                    : 'First-Time Admin Setup'
                  : bn
                  ? 'অ্যাডমিন প্যানেল লগইন'
                  : 'Admin Panel Login'}
              </h2>
            </div>
          </div>
        </div>

        <div className="p-6">
          {!vaultLoaded ? (
            <div className="py-10 text-center text-sm font-semibold text-[#4B645C]">
              {bn ? 'নিরাপত্তা সেটিংস লোড হচ্ছে...' : 'Loading security configuration...'}
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
              {isFirstRun ? (
                <div className="rounded-2xl bg-[#E5F4EE] border border-[#C2E4D7] px-4 py-3 text-xs font-medium text-[#064538] leading-relaxed">
                  {bn
                    ? 'প্রথমবার অ্যাডমিন প্যানেল চালু করতে আপনার নিজের ইউজারনেম ও কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড সেট করুন। পরে যেকোনো সময় অ্যাডমিন প্যানেলের "অ্যাক্সেস ও পাসওয়ার্ড" ট্যাব থেকে এটি পরিবর্তন করতে পারবেন।'
                    : 'Create your own admin username and password (min 8 characters) to lock and protect the panel. You can change them anytime inside the Access tab.'}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-medium text-[#4B645C]">
                  <ShieldCheck className="h-4 w-4 text-[#064C3F] shrink-0" />
                  <span className="truncate">{adminEmail}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-vault-user"
                  className="block text-xs font-bold text-[#143029] mb-1.5"
                >
                  {bn ? 'অ্যাডমিন ইউজারনেম' : 'Admin Username'}
                </label>
                <input
                  id="admin-vault-user"
                  type="text"
                  autoComplete="username"
                  maxLength={40}
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={bn ? 'যেমন: admin' : 'e.g. admin'}
                  className="w-full min-h-[48px] rounded-xl bg-white border border-[#D4E6DF] px-4 text-sm font-semibold text-[#0B221D] focus:border-[#064C3F] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-vault-pass"
                  className="block text-xs font-bold text-[#143029] mb-1.5"
                >
                  {isFirstRun
                    ? bn
                      ? 'নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)'
                      : 'New Password (min 8 chars)'
                    : bn
                    ? 'পাসওয়ার্ড'
                    : 'Password'}
                </label>
                <div className="relative">
                  <input
                    id="admin-vault-pass"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isFirstRun ? 'new-password' : 'current-password'}
                    maxLength={64}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="••••••••"
                    className="w-full min-h-[48px] rounded-xl bg-white border border-[#D4E6DF] pl-4 pr-12 text-sm font-semibold text-[#0B221D] focus:border-[#064C3F] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-lg text-[#4B645C] hover:text-[#0B221D] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {isFirstRun && (
                <div>
                  <label
                    htmlFor="admin-vault-confirm"
                    className="block text-xs font-bold text-[#143029] mb-1.5"
                  >
                    {bn ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}
                  </label>
                  <div className="relative">
                    <input
                      id="admin-vault-confirm"
                      type={showConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      maxLength={64}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="••••••••"
                      className="w-full min-h-[48px] rounded-xl bg-white border border-[#D4E6DF] pl-4 pr-12 text-sm font-semibold text-[#0B221D] focus:border-[#064C3F] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((prev) => !prev)}
                      aria-label={showConfirm ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-lg text-[#4B645C] hover:text-[#0B221D] cursor-pointer"
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || cooldownSec > 0}
                className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#053E34] to-[#0E7E66] hover:from-[#042E27] hover:to-[#0A6955] disabled:opacity-60 text-sm font-extrabold text-white flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
              >
                {isFirstRun ? <KeyRound className="h-4 w-4 text-[#FDE08D]" /> : <Lock className="h-4 w-4 text-[#FDE08D]" />}
                <span>
                  {cooldownSec > 0
                    ? bn
                      ? `${cooldownSec} সেকেন্ড অপেক্ষা করুন`
                      : `Wait ${cooldownSec}s`
                    : submitting
                    ? bn
                      ? 'প্রক্রিয়াকরণ হচ্ছে...'
                      : 'Please wait...'
                    : isFirstRun
                    ? bn
                      ? 'সেটআপ করুন ও প্রবেশ করুন'
                      : 'Save & Open Admin Panel'
                    : bn
                    ? 'আনলক করুন'
                    : 'Unlock Admin Panel'}
                </span>
              </button>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
