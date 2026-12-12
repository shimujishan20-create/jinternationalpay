import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Globe,
  Headphones,
  Loader2,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { getT } from '../i18n';
import type { AuthScreenMode, Language } from '../types';
import { AmbientBackdrop2D, HeroPattern2D } from './AmbientBackdrop2D';
import {
  GlobeOnboardingIllustration,
  MuktaEmblem,
  ShieldOnboardingIllustration,
  WalletOnboardingIllustration,
} from './Illustrations';
import { PWAInstallButton } from './PWAInstallButton';

interface OnboardingAuthProps {
  mode: AuthScreenMode;
  onModeChange: (mode: AuthScreenMode) => void;
  lang: Language;
  onToggleLang: () => void;
  onEmailRegister: (email: string, password: string, referralCode: string) => Promise<void>;
  onEmailLogin: (email: string, password: string) => Promise<void>;
  onRequestPasswordReset: (email: string) => Promise<{ ok: boolean; previewCode?: string }>;
  onConfirmPasswordReset: (email: string, code: string, newPassword: string) => Promise<boolean>;
  pendingEmail: string;
  previewOtpCode: string | null;
  onVerifyEmailCode: (code: string) => Promise<void>;
  onResendVerification: () => Promise<boolean>;
  onCancelVerification: () => Promise<void>;
  showVerifySuccess: boolean;
  onConfirmVerifySuccess: () => void;
  isSubmitting: boolean;
  authError: string | null;
  authNotice: string | null;
  onClearMessages: () => void;
  onOpenGuestHelp: () => void;
  onShowToast?: (message: string) => void;
  initialReferralCode?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function checkPasswordRules(value: string) {
  return {
    length: value.length >= 8 && value.length <= 32,
    upper: /[A-Z]/.test(value),
    lower: /[a-z]/.test(value),
    number: /[0-9]/.test(value),
  };
}

function maskEmailAddress(raw: string): string {
  const trimmed = raw.trim();
  const at = trimmed.indexOf('@');
  if (at <= 0) return trimmed;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at);
  if (local.length <= 2) return `${local[0] ?? '*'}***${domain}`;
  const visible = local.slice(0, 2);
  const maskedCount = Math.min(Math.max(local.length - 2, 5), 11);
  return `${visible}${'*'.repeat(maskedCount)}${domain}`;
}

export function OnboardingAuth({
  mode,
  onModeChange,
  lang,
  onToggleLang,
  onEmailRegister,
  onEmailLogin,
  onRequestPasswordReset,
  onConfirmPasswordReset,
  pendingEmail,
  previewOtpCode,
  onVerifyEmailCode,
  onResendVerification,
  onCancelVerification,
  showVerifySuccess,
  onConfirmVerifySuccess,
  isSubmitting,
  authError,
  authNotice,
  onClearMessages,
  onOpenGuestHelp,
  onShowToast,
  initialReferralCode = '',
}: OnboardingAuthProps) {
  const t = getT(lang);
  const bn = lang === 'bn';
  const [slideIndex, setSlideIndex] = useState(0);

  const [email, setEmail] = useState('');
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Inline password reset sub-flow inside login screen
  const [resetOpen, setResetOpen] = useState(false);
  const [resetStep, setResetStep] = useState<'email' | 'code'>('email');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetPreviewCode, setResetPreviewCode] = useState<string | null>(null);

  const touchStartX = useRef<number | null>(null);

  // Countdown tick for email verification resend link
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  useEffect(() => {
    if (mode === 'verify_email') {
      setVerifyCode('');
      setLocalError(null);
      setResendCooldown((prev) => (prev > 0 ? prev : 60));
    } else {
      setResetOpen(false);
      setResetStep('email');
      setResetCode('');
      setResetNewPass('');
      setResetPreviewCode(null);
    }
  }, [mode]);

  const slides = [
    {
      key: 'wallet',
      title: t.slide1Title,
      desc: t.slide1Desc,
      art: <WalletOnboardingIllustration />,
    },
    {
      key: 'shield',
      title: t.slide2Title,
      desc: t.slide2Desc,
      art: <ShieldOnboardingIllustration />,
    },
    {
      key: 'globe',
      title: t.slide3Title,
      desc: t.slide3Desc,
      art: <GlobeOnboardingIllustration />,
    },
  ];

  const currentSlide = slides[slideIndex];
  const pwRules = checkPasswordRules(password);
  const isPasswordStrong = pwRules.length && pwRules.upper && pwRules.lower && pwRules.number;
  const resetPwRules = checkPasswordRules(resetNewPass);
  const isResetPwStrong =
    resetPwRules.length && resetPwRules.upper && resetPwRules.lower && resetPwRules.number;
  const trimmedEmail = email.trim().toLowerCase();
  const isRegisterReady =
    EMAIL_PATTERN.test(trimmedEmail) && isPasswordStrong && confirmPassword === password;
  const isLoginReady = EMAIL_PATTERN.test(trimmedEmail) && password.length >= 6;
  const isVerifyReady = verifyCode.length === 6;
  const maskedPendingEmail = maskEmailAddress(pendingEmail);

  const switchMode = (next: AuthScreenMode) => {
    setLocalError(null);
    setResetOpen(false);
    setResetStep('email');
    setResetPreviewCode(null);
    onClearMessages();
    setShowPassword(false);
    setShowConfirmPassword(false);
    onModeChange(next);
  };

  const handleNext = () => {
    if (slideIndex < slides.length - 1) {
      setSlideIndex((prev) => prev + 1);
    } else {
      switchMode('register');
    }
  };

  const handleRegisterSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearMessages();

    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setLocalError(t.invalidEmailError);
      return;
    }
    if (!isPasswordStrong) {
      setLocalError(t.weakPasswordError);
      return;
    }
    if (password !== confirmPassword) {
      setLocalError(t.pwMismatchError);
      return;
    }

    void onEmailRegister(trimmedEmail, password, referralCode);
  };

  const handleLoginSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearMessages();

    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setLocalError(t.invalidEmailError);
      return;
    }
    if (!password) {
      setLocalError(t.enterPasswordError);
      return;
    }

    void onEmailLogin(trimmedEmail, password);
  };

  const handleSendResetCode = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearMessages();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setLocalError(t.invalidEmailError);
      return;
    }
    const res = await onRequestPasswordReset(trimmedEmail);
    if (res.ok) {
      setResetPreviewCode(res.previewCode ?? null);
      setResetStep('code');
    }
  };

  const handleConfirmResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearMessages();
    if (resetCode.length !== 6) {
      setLocalError(t.verificationNotYet);
      return;
    }
    if (!isResetPwStrong) {
      setLocalError(t.weakPasswordError);
      return;
    }
    const ok = await onConfirmPasswordReset(trimmedEmail, resetCode, resetNewPass);
    if (ok) {
      setResetOpen(false);
      setResetStep('email');
      setResetCode('');
      setResetNewPass('');
      setResetPreviewCode(null);
      setPassword('');
    }
  };

  const handleVerifySubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearMessages();
    if (verifyCode.length !== 6) {
      setLocalError(t.verificationNotYet);
      return;
    }
    void onVerifyEmailCode(verifyCode);
  };

  const handleResendClick = async () => {
    if (resendCooldown > 0 || isSubmitting) return;
    setLocalError(null);
    const ok = await onResendVerification();
    if (ok) {
      setResendCooldown(60);
    }
  };

  const visibleError = localError || authError;

  return (
    <div className="relative min-h-dvh w-full lg:grid lg:grid-cols-12 overflow-x-clip">
      <AmbientBackdrop2D />

      {/* Desktop Showcase Panel */}
      <aside className="hidden lg:flex lg:col-span-6 xl:col-span-7 mukta-hero-gradient text-white p-12 xl:p-16 flex-col justify-between relative overflow-hidden z-10">
        <HeroPattern2D dense />

        <div className="flex items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <MuktaEmblem size={48} shape="rounded" animated className="shadow-lg" />
            <span className="font-display text-xl xl:text-2xl font-extrabold tracking-tight whitespace-nowrap">
              {t.brand}
            </span>
          </div>
          <span className="text-xs font-semibold text-emerald-100/80 whitespace-nowrap">
            {bn ? 'ওয়েবসাইট · PWA মোবাইল অ্যাপ' : 'Website · PWA Mobile App'}
          </span>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-xl relative z-10"
        >
          <h1 className="font-display text-4xl xl:text-5xl font-extrabold leading-[1.12] tracking-tight text-balance">
            {t.heroHeadline}
          </h1>
          <p className="mt-5 text-base xl:text-lg text-emerald-50/88 leading-relaxed max-w-md">
            {t.heroSub}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <PWAInstallButton
              lang={lang}
              variant="hero_light"
              brandName={t.brand}
              onInstalledToast={onShowToast}
            />
            {mode !== 'register' && mode !== 'verify_email' && (
              <motion.button
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => switchMode('register')}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl bg-white/14 hover:bg-white/22 border border-white/25 px-5 py-2.5 text-sm font-bold text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>{t.register}</span>
                <ChevronRight className="h-4 w-4" />
              </motion.button>
            )}
          </div>

          <div className="mt-10 grid grid-cols-3 gap-6 border-t border-white/15 pt-8">
            <motion.div whileHover={{ y: -2 }}>
              <p className="font-display text-2xl font-extrabold tabular-nums text-[#FDE08D]">
                5.50 USD
              </p>
              <p className="mt-1 text-xs text-emerald-100/80">{t.welcomeBonusTitle}</p>
            </motion.div>
            <motion.div whileHover={{ y: -2 }}>
              <p className="font-display text-2xl font-extrabold tabular-nums text-white">
                3.0%–9.2%
              </p>
              <p className="mt-1 text-xs text-emerald-100/80">{t.rewardRateLabel}</p>
            </motion.div>
            <motion.div whileHover={{ y: -2 }}>
              <p className="font-display text-2xl font-extrabold tabular-nums text-white">6+</p>
              <p className="mt-1 text-xs text-emerald-100/80">{t.selectMethod}</p>
            </motion.div>
          </div>
        </motion.div>

        <div className="flex items-center gap-2 text-xs text-emerald-100/78 relative z-10">
          <ShieldCheck className="h-4 w-4 text-[#FDE08D]" />
          <span>
            {t.brand} · {t.version}
          </span>
        </div>
      </aside>

      {/* Mobile / Right Column Canvas */}
      <main className="relative z-10 lg:col-span-6 xl:col-span-5 flex flex-col min-h-dvh bg-white/95 backdrop-blur-xl lg:border-l lg:border-white/80 lg:shadow-2xl">
        {/* Top utility bar: < back on left; v1.0, BN globe, headset on right */}
        <header className="flex items-center justify-between px-4 sm:px-6 pt-4 pb-2 min-h-[56px] pt-safe">
          <div className="flex items-center gap-2">
            {mode !== 'onboarding' ? (
              <button
                type="button"
                onClick={() => {
                  if (resetOpen) {
                    setResetOpen(false);
                    setResetStep('email');
                    setLocalError(null);
                    onClearMessages();
                  } else if (mode === 'verify_email') {
                    void onCancelVerification();
                  } else {
                    switchMode('onboarding');
                  }
                }}
                aria-label="Back"
                className="flex h-10 w-10 -ml-2 items-center justify-center rounded-xl text-[#10231D] hover:bg-[#F1F5F3] transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-6 w-6 stroke-[2.2]" />
              </button>
            ) : (
              <div className="lg:hidden">
                <PWAInstallButton
                  lang={lang}
                  variant="compact"
                  brandName={t.brand}
                  onInstalledToast={onShowToast}
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="inline-flex h-[32px] items-center rounded-lg bg-[#EFF4F2] px-2.5 text-[11px] font-bold text-[#4B645C] tabular-nums">
              {t.version}
            </span>
            <button
              type="button"
              onClick={onToggleLang}
              className="flex h-[32px] items-center gap-1.5 rounded-lg bg-[#EFF4F2] px-2.5 text-xs font-bold text-[#10231D] hover:bg-[#E2ECE8] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5 text-[#0B6B53]" />
              <span>{t.langCode}</span>
            </button>
            <button
              type="button"
              onClick={onOpenGuestHelp}
              aria-label={t.liveSupport}
              className="flex h-[32px] w-[32px] items-center justify-center rounded-lg bg-[#EFF4F2] text-[#10231D] hover:bg-[#E2ECE8] transition-colors cursor-pointer"
            >
              <Headphones className="h-4 w-4 text-[#10231D]" />
            </button>
          </div>
        </header>

        {/* Onboarding Slides */}
        {mode === 'onboarding' && (
          <div
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null) return;
              const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
              const delta = endX - touchStartX.current;
              touchStartX.current = null;
              if (delta < -48 && slideIndex < slides.length - 1) {
                setSlideIndex((prev) => prev + 1);
              } else if (delta > 48 && slideIndex > 0) {
                setSlideIndex((prev) => prev - 1);
              }
            }}
            className="flex-1 flex flex-col justify-end px-6 pb-8 pt-10 max-w-md w-full mx-auto"
          >
            <div className="my-auto pt-12 pb-6 flex flex-col items-center text-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentSlide.key}
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full"
                >
                  <div className="mb-8">{currentSlide.art}</div>
                  <h2 className="text-[26px] font-bold text-[#10231D] tracking-tight text-balance">
                    {currentSlide.title}
                  </h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#5A6E67] max-w-xs mx-auto">
                    {currentSlide.desc}
                  </p>
                </motion.div>
              </AnimatePresence>

              <div className="mt-8 flex items-center justify-center gap-2" role="tablist">
                {slides.map((s, idx) => (
                  <button
                    key={s.key}
                    type="button"
                    role="tab"
                    aria-selected={idx === slideIndex}
                    aria-label={s.title}
                    onClick={() => setSlideIndex(idx)}
                    className={`h-2 rounded-full transition-all duration-200 cursor-pointer ${
                      idx === slideIndex
                        ? 'w-7 bg-[#0B6B53]'
                        : 'w-2 bg-[#D3E3DC] hover:bg-[#B2CFC3]'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="pt-4 pb-safe">
              {slideIndex < 2 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="w-full min-h-[52px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] active:scale-[0.99] text-white font-semibold text-base flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <span>{t.next}</span>
                  <ChevronRight className="h-5 w-5" />
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="min-h-[52px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] active:scale-[0.99] text-white font-semibold text-base transition-all cursor-pointer whitespace-nowrap"
                  >
                    {t.register}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="min-h-[52px] rounded-xl bg-[#ECF3F0] hover:bg-[#DFECE6] active:scale-[0.99] text-[#10231D] font-semibold text-base transition-all cursor-pointer whitespace-nowrap"
                  >
                    {t.login}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Register Screen — exact match to reference screenshot (no Google login) */}
        {mode === 'register' && (
          <motion.div
            key="register"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="flex-1 flex flex-col px-6 pb-6 pt-3 max-w-md w-full mx-auto"
          >
            <h2 className="text-[28px] font-extrabold text-[#10231D] tracking-tight">
              {t.registerTitle}
            </h2>

            <form onSubmit={handleRegisterSubmit} noValidate className="mt-7 space-y-4">
              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-[13px] font-semibold text-[#1F352E] mb-1.5"
                >
                  {t.emailFieldLabel}
                </label>
                <input
                  id="reg-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  maxLength={160}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder={t.emailPlaceholder}
                  className="w-full min-h-[52px] rounded-xl bg-[#F3F5F4] px-4 text-[15px] text-[#10231D] placeholder:text-[#9AA9A3] border border-transparent focus:border-[#0B6B53] focus:bg-white focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-referral"
                  className="flex items-baseline gap-1.5 text-[13px] font-semibold text-[#1F352E] mb-1.5 flex-wrap"
                >
                  <span>{t.referralLabel}</span>
                  <span className="text-[11px] font-semibold text-[#0B6B53]">
                    {t.referralOptionalHint}
                  </span>
                </label>
                <input
                  id="reg-referral"
                  type="text"
                  autoComplete="off"
                  maxLength={20}
                  value={referralCode}
                  onChange={(e) =>
                    setReferralCode(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))
                  }
                  placeholder={t.referralPlaceholder}
                  className="w-full min-h-[52px] rounded-xl bg-[#F3F5F4] px-4 text-[15px] text-[#10231D] placeholder:text-[#9AA9A3] border border-transparent focus:border-[#0B6B53] focus:bg-white focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-password"
                  className="block text-[13px] font-semibold text-[#1F352E] mb-1.5"
                >
                  {t.newPasswordLabel}
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    maxLength={32}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder={t.passwordPlaceholder}
                    className="w-full min-h-[52px] rounded-xl bg-[#F3F5F4] pl-4 pr-12 text-[15px] text-[#10231D] placeholder:text-[#9AA9A3] border border-transparent focus:border-[#0B6B53] focus:bg-white focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? t.hidePassword : t.showPassword}
                    className="absolute right-1 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg text-[#5A6E67] hover:text-[#10231D] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-[18px] w-[18px]" />
                    ) : (
                      <Eye className="h-[18px] w-[18px]" />
                    )}
                  </button>
                </div>

                {password.length > 0 && (
                  <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                    {[
                      { ok: pwRules.length, label: t.pwRuleLength },
                      { ok: pwRules.upper, label: t.pwRuleUpper },
                      { ok: pwRules.lower, label: t.pwRuleLower },
                      { ok: pwRules.number, label: t.pwRuleNumber },
                    ].map((rule) => (
                      <span
                        key={rule.label}
                        className={`inline-flex items-center gap-1 font-medium ${
                          rule.ok ? 'text-[#0B6B53]' : 'text-[#7C8F88]'
                        }`}
                      >
                        <Check className={`h-3 w-3 ${rule.ok ? 'opacity-100' : 'opacity-30'}`} />
                        <span>{rule.label}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-confirm-password"
                  className="block text-[13px] font-semibold text-[#1F352E] mb-1.5"
                >
                  {t.confirmPasswordLabel}
                </label>
                <div className="relative">
                  <input
                    id="reg-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    maxLength={32}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder={t.confirmPasswordPlaceholder}
                    className="w-full min-h-[52px] rounded-xl bg-[#F3F5F4] pl-4 pr-12 text-[15px] text-[#10231D] placeholder:text-[#9AA9A3] border border-transparent focus:border-[#0B6B53] focus:bg-white focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? t.hidePassword : t.showPassword}
                    className="absolute right-1 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg text-[#5A6E67] hover:text-[#10231D] cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-[18px] w-[18px]" />
                    ) : (
                      <Eye className="h-[18px] w-[18px]" />
                    )}
                  </button>
                </div>
              </div>

              {visibleError && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#991B1B] leading-relaxed"
                >
                  {visibleError}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className={`mt-2 w-full min-h-[52px] rounded-xl font-bold text-base text-white flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer disabled:opacity-65 ${
                  isRegisterReady
                    ? 'bg-[#0B6B53] hover:bg-[#085743] shadow-[0_6px_16px_rgba(11,107,83,0.18)]'
                    : 'bg-[#9DCAC0] hover:bg-[#8ABFB3]'
                }`}
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{isSubmitting ? t.registering : t.registerSubmitBtn}</span>
              </button>

              <p className="pt-1 text-xs leading-relaxed text-[#A62B2B] font-medium">
                {t.passwordRuleNotice}
              </p>
            </form>

            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="min-h-[44px] px-5 text-sm font-bold text-[#10231D] hover:text-[#0B6B53] transition-colors cursor-pointer"
              >
                {t.login}
              </button>
            </div>

            <footer className="mt-auto pt-8 pb-safe text-center text-[11px] font-medium text-[#8B9E97]">
              {t.brand} · {t.version}
            </footer>
          </motion.div>
        )}

        {/* Login Screen — matching Register design, with password toggle + forgot link directly above Login button */}
        {mode === 'login' && !resetOpen && (
          <motion.div
            key="login"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="flex-1 flex flex-col px-6 pb-6 pt-3 max-w-md w-full mx-auto"
          >
            <h2 className="text-[28px] font-extrabold text-[#10231D] tracking-tight">
              {t.loginTitle}
            </h2>

            <form onSubmit={handleLoginSubmit} noValidate className="mt-7 space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-[13px] font-semibold text-[#1F352E] mb-1.5"
                >
                  {t.emailFieldLabel}
                </label>
                <input
                  id="login-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  maxLength={160}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder={t.emailPlaceholder}
                  className="w-full min-h-[52px] rounded-xl bg-[#F3F5F4] px-4 text-[15px] text-[#10231D] placeholder:text-[#9AA9A3] border border-transparent focus:border-[#0B6B53] focus:bg-white focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-[13px] font-semibold text-[#1F352E] mb-1.5"
                >
                  {t.passwordLabel}
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    maxLength={64}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder={t.passwordPlaceholder}
                    className="w-full min-h-[52px] rounded-xl bg-[#F3F5F4] pl-4 pr-12 text-[15px] text-[#10231D] placeholder:text-[#9AA9A3] border border-transparent focus:border-[#0B6B53] focus:bg-white focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? t.hidePassword : t.showPassword}
                    className="absolute right-1 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg text-[#5A6E67] hover:text-[#10231D] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-[18px] w-[18px]" />
                    ) : (
                      <Eye className="h-[18px] w-[18px]" />
                    )}
                  </button>
                </div>
              </div>

              {/* Balanced two-label utility row directly above Login button */}
              <div className="flex items-center justify-between pt-0.5 text-[13px]">
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#1F352E] hover:text-[#0B6B53] transition-colors cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5 text-[#0B6B53]" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 text-[#5A6E67]" />
                  )}
                  <span>{showPassword ? t.hidePassword : t.showPassword}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLocalError(null);
                    onClearMessages();
                    setResetStep('email');
                    setResetCode('');
                    setResetNewPass('');
                    setResetPreviewCode(null);
                    setResetOpen(true);
                  }}
                  disabled={isSubmitting}
                  className="font-semibold text-[#0B6B53] hover:underline cursor-pointer disabled:opacity-50"
                >
                  {t.forgotPassword}
                </button>
              </div>

              {visibleError && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#991B1B] leading-relaxed"
                >
                  {visibleError}
                </div>
              )}

              {authNotice && (
                <div
                  role="status"
                  className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 text-xs font-medium text-[#065F46] leading-relaxed"
                >
                  {authNotice}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className={`w-full min-h-[52px] rounded-xl font-bold text-base text-white flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer disabled:opacity-65 ${
                  isLoginReady
                    ? 'bg-[#0B6B53] hover:bg-[#085743] shadow-[0_6px_16px_rgba(11,107,83,0.18)]'
                    : 'bg-[#9DCAC0] hover:bg-[#8ABFB3]'
                }`}
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{isSubmitting ? t.signingIn : t.loginSubmitBtn}</span>
              </button>
            </form>

            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="min-h-[44px] px-5 text-sm font-bold text-[#10231D] hover:text-[#0B6B53] transition-colors cursor-pointer"
              >
                {t.register}
              </button>
            </div>

            <footer className="mt-auto pt-8 pb-safe text-center text-[11px] font-medium text-[#8B9E97]">
              {t.brand} · {t.version}
            </footer>
          </motion.div>
        )}

        {/* Inline 6-Digit Password Reset Flow */}
        {mode === 'login' && resetOpen && (
          <motion.div
            key="reset_password"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="flex-1 flex flex-col px-6 pb-6 pt-3 max-w-md w-full mx-auto"
          >
            <h2 className="text-[26px] font-extrabold text-[#10231D] tracking-tight">
              {bn ? 'পাসওয়ার্ড রিসেট' : 'Reset Password'}
            </h2>

            {resetStep === 'email' ? (
              <form onSubmit={(e) => void handleSendResetCode(e)} noValidate className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="reset-email"
                    className="block text-[13px] font-semibold text-[#1F352E] mb-1.5"
                  >
                    {t.emailFieldLabel}
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    inputMode="email"
                    maxLength={160}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder={t.emailPlaceholder}
                    className="w-full min-h-[52px] rounded-xl bg-[#F3F5F4] px-4 text-[15px] text-[#10231D] placeholder:text-[#9AA9A3] border border-transparent focus:border-[#0B6B53] focus:bg-white focus:outline-none transition-colors"
                  />
                </div>

                {visibleError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
                  >
                    {visibleError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[52px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] text-white font-bold text-base flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-65"
                >
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{bn ? 'রিসেট কোড পাঠান' : 'Send Reset Code'}</span>
                </button>
              </form>
            ) : (
              <form
                onSubmit={(e) => void handleConfirmResetSubmit(e)}
                noValidate
                className="mt-6 space-y-4"
              >
                <div className="flex items-center gap-3 rounded-2xl bg-[#EBF5F1] border border-[#D4EAE1] px-4 py-3">
                  <Mail className="h-5 w-5 text-[#0B6B53] shrink-0" />
                  <p className="text-xs font-semibold text-[#10231D] truncate">
                    {maskEmailAddress(trimmedEmail)}
                  </p>
                </div>

                {resetPreviewCode && (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2.5 text-xs text-[#92400E]">
                    <span>
                      {bn ? 'প্রিভিউ কোড: ' : 'Preview code: '}
                      <strong className="font-mono tracking-widest">{resetPreviewCode}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setResetCode(resetPreviewCode)}
                      className="font-bold underline cursor-pointer"
                    >
                      {bn ? 'বসান' : 'Fill'}
                    </button>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="reset-code"
                    className="block text-[13px] font-semibold text-[#1F352E] mb-1.5"
                  >
                    {t.verifyCodeLabel}
                  </label>
                  <input
                    id="reset-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder={t.verifyCodePlaceholder}
                    className="w-full min-h-[52px] rounded-xl bg-white border border-[#D5E1DC] px-4 text-center text-lg font-extrabold tracking-[0.35em] tabular-nums text-[#10231D] focus:border-[#0B6B53] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reset-new-pass"
                    className="block text-[13px] font-semibold text-[#1F352E] mb-1.5"
                  >
                    {t.newPasswordLabel}
                  </label>
                  <input
                    id="reset-new-pass"
                    type={showPassword ? 'text' : 'password'}
                    maxLength={32}
                    value={resetNewPass}
                    onChange={(e) => setResetNewPass(e.target.value)}
                    placeholder={t.passwordPlaceholder}
                    className="w-full min-h-[52px] rounded-xl bg-[#F3F5F4] px-4 text-[15px] text-[#10231D] border border-transparent focus:border-[#0B6B53] focus:bg-white focus:outline-none"
                  />
                </div>

                {visibleError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
                  >
                    {visibleError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[52px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] text-white font-bold text-base flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-65"
                >
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{bn ? 'নতুন পাসওয়ার্ড সংরক্ষণ' : 'Save New Password'}</span>
                </button>
              </form>
            )}
          </motion.div>
        )}

        {/* Verify Email 6-Digit OTP Screen — exact match to reference screenshots */}
        {mode === 'verify_email' && (
          <motion.div
            key="verify_email"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="flex-1 flex flex-col px-6 pb-6 pt-3 max-w-md w-full mx-auto"
          >
            <h2 className="text-[28px] font-extrabold text-[#10231D] tracking-tight">
              {t.verifyEmailTitle}
            </h2>

            <div className="mt-5 flex items-center gap-3.5 rounded-2xl bg-[#EBF5F1] border border-[#D4EAE1] px-4 py-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#0B6B53] shadow-2xs">
                <Mail className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#46635A] leading-snug">
                  {t.verifyEmailBannerLabel}
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-[#10231D] truncate">
                  {maskedPendingEmail}
                </p>
              </div>
            </div>

            {/* Shown when live email delivery is unavailable or unconfigured */}
            {previewOtpCode && (
              <div className="mt-3.5 flex items-center justify-between gap-2 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2.5 text-xs text-[#92400E]">
                <span>
                  {bn ? 'তাৎক্ষণিক যাচাই কোড: ' : 'Instant verification code: '}
                  <strong className="font-mono text-sm tracking-[0.2em]">{previewOtpCode}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setVerifyCode(previewOtpCode);
                    setLocalError(null);
                    onClearMessages();
                  }}
                  className="rounded-lg bg-[#FEF3C7] hover:bg-[#FDE68A] px-2.5 py-1 text-[11px] font-bold text-[#78350F] cursor-pointer shrink-0"
                >
                  {bn ? 'কোড বসান' : 'Auto-fill'}
                </button>
              </div>
            )}

            <form onSubmit={handleVerifySubmit} noValidate className="mt-6 space-y-3.5">
              <div>
                <label
                  htmlFor="verify-code-input"
                  className="block text-[13px] font-semibold text-[#1F352E] mb-1.5"
                >
                  {t.verifyCodeLabel}
                </label>
                <input
                  id="verify-code-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={verifyCode}
                  onChange={(e) => {
                    setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (localError) setLocalError(null);
                  }}
                  placeholder={t.verifyCodePlaceholder}
                  className="w-full min-h-[54px] rounded-xl bg-white px-4 text-center border border-[#D5E1DC] text-[22px] font-extrabold tracking-[0.42em] tabular-nums text-[#10231D] placeholder:text-[#7D918A] placeholder:text-lg placeholder:tracking-[0.35em] focus:border-[#0B6B53] focus:outline-none transition-colors"
                />
                <p className="mt-2 text-[11px] leading-relaxed text-[#5E746C]">
                  {t.verifyEmailHelper}
                </p>
              </div>

              {visibleError && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#991B1B] leading-relaxed"
                >
                  {visibleError}
                </div>
              )}

              {authNotice && (
                <div
                  role="status"
                  className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 text-xs font-medium text-[#065F46] leading-relaxed"
                >
                  {authNotice}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className={`mt-1 w-full min-h-[52px] rounded-xl font-bold text-base text-white flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer disabled:opacity-65 ${
                  isVerifyReady
                    ? 'bg-[#0B6B53] hover:bg-[#085743] shadow-[0_6px_16px_rgba(11,107,83,0.18)]'
                    : 'bg-[#9DCAC0] hover:bg-[#8ABFB3]'
                }`}
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{isSubmitting ? t.checkingVerification : t.verifySubmitBtn}</span>
              </button>
            </form>

            <div className="mt-5 text-center">
              {resendCooldown > 0 ? (
                <p className="text-xs font-semibold text-[#647B73] tabular-nums">
                  {t.resendCountdownPrefix} {resendCooldown} {t.resendCountdownSuffix}
                </p>
              ) : (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleResendClick()}
                  className="min-h-[40px] px-4 text-xs font-bold text-[#0B6B53] hover:underline cursor-pointer disabled:opacity-50"
                >
                  {t.resendNowBtn}
                </button>
              )}
            </div>

            <div className="mt-1 text-center">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void onCancelVerification()}
                className="min-h-[40px] px-4 text-xs font-semibold text-[#5A6E67] hover:text-[#10231D] hover:underline cursor-pointer"
              >
                {t.useDifferentEmail}
              </button>
            </div>

            <footer className="mt-auto pt-8 pb-safe text-center text-[11px] font-medium text-[#8B9E97]">
              {t.brand} · {t.version}
            </footer>
          </motion.div>
        )}
      </main>

      {/* Centered Email Verified Success Popup Modal matching screenshot 1 */}
      <AnimatePresence>
        {showVerifySuccess && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="verify-success-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-6"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-[330px] rounded-2xl bg-white px-6 py-7 text-center shadow-2xl"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#E5F6EE] text-[#0B6B53]">
                <CheckCircle2 className="h-7 w-7 stroke-[2.2]" />
              </div>

              <h3
                id="verify-success-title"
                className="mt-4 text-[18px] font-extrabold text-[#10231D] tracking-tight"
              >
                {t.verifySuccessTitle}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#5A6E67]">
                {t.verifySuccessDesc}
              </p>

              <button
                type="button"
                onClick={onConfirmVerifySuccess}
                className="mt-6 w-full min-h-[46px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] active:scale-[0.99] text-white font-bold text-sm transition-all cursor-pointer"
              >
                {t.verifySuccessOkBtn}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
