import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Globe,
  Headphones,
  MailCheck,
  RefreshCw,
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
  onForgotPassword: (email: string) => Promise<boolean>;
  onGoogleAuth: (referralCode: string) => Promise<void>;
  pendingEmail: string;
  onCheckEmailVerified: () => Promise<void>;
  onResendVerification: () => Promise<boolean>;
  onCancelVerification: () => Promise<void>;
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

export function OnboardingAuth({
  mode,
  onModeChange,
  lang,
  onToggleLang,
  onEmailRegister,
  onEmailLogin,
  onForgotPassword,
  onGoogleAuth,
  pendingEmail,
  onCheckEmailVerified,
  onResendVerification,
  onCancelVerification,
  isSubmitting,
  authError,
  authNotice,
  onClearMessages,
  onOpenGuestHelp,
  onShowToast,
  initialReferralCode = '',
}: OnboardingAuthProps) {
  const t = getT(lang);
  const [slideIndex, setSlideIndex] = useState(0);

  const [email, setEmail] = useState('');
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  // Start a brief initial cooldown right when landing on verify_email after registration
  useEffect(() => {
    if (mode === 'verify_email') {
      setResendCooldown((prev) => (prev > 0 ? prev : 45));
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
  const trimmedEmail = email.trim().toLowerCase();
  const isRegisterReady =
    EMAIL_PATTERN.test(trimmedEmail) && isPasswordStrong && confirmPassword === password;
  const isLoginReady = EMAIL_PATTERN.test(trimmedEmail) && password.length > 0;

  const switchMode = (next: AuthScreenMode) => {
    setLocalError(null);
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

  const handleForgotClick = () => {
    setLocalError(null);
    onClearMessages();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setLocalError(t.invalidEmailError);
      return;
    }
    void onForgotPassword(trimmedEmail);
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
            {lang === 'bn' ? 'ওয়েবসাইট · PWA মোবাইল অ্যাপ' : 'Website · PWA Mobile App'}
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
            {mode !== 'register' && (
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
              <p className="font-display text-2xl font-extrabold tabular-nums text-[#FDE08D]">5.50 USD</p>
              <p className="mt-1 text-xs text-emerald-100/80">{t.welcomeBonusTitle}</p>
            </motion.div>
            <motion.div whileHover={{ y: -2 }}>
              <p className="font-display text-2xl font-extrabold tabular-nums text-white">3.0%–9.2%</p>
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
      <main className="relative z-10 lg:col-span-6 xl:col-span-5 flex flex-col min-h-dvh bg-white/78 backdrop-blur-xl lg:border-l lg:border-white/70 lg:shadow-2xl">
        {/* Top utility bar with mobile PWA Download trigger */}
        <header className="flex items-center justify-between px-4 sm:px-5 pt-5 pb-2 min-h-[58px] pt-safe">
          <div className="flex items-center gap-2">
            {mode !== 'onboarding' ? (
              <button
                type="button"
                onClick={() => {
                  if (mode === 'verify_email') {
                    void onCancelVerification();
                  } else {
                    switchMode('onboarding');
                  }
                }}
                aria-label="Back"
                className="flex h-11 w-11 -ml-2 items-center justify-center rounded-xl text-[#0B221D] hover:bg-white/80 transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-6 w-6" />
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

          <div className="flex items-center gap-1.5 sm:gap-2">
            {mode !== 'onboarding' && (
              <div className="lg:hidden">
                <PWAInstallButton
                  lang={lang}
                  variant="header_icon"
                  brandName={t.brand}
                  onInstalledToast={onShowToast}
                />
              </div>
            )}
            <span className="hidden sm:inline-block rounded-lg bg-white/80 px-2.5 py-1 text-xs font-semibold text-[#4B645C] tabular-nums">
              {t.version}
            </span>
            <button
              type="button"
              onClick={onToggleLang}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white/85 px-3 py-1.5 text-xs font-bold text-[#0B221D] hover:bg-white shadow-2xs transition-colors whitespace-nowrap cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5 text-[#064C3F]" />
              <span>{t.langCode}</span>
            </button>
            <button
              type="button"
              onClick={onOpenGuestHelp}
              aria-label={t.liveSupport}
              className="flex h-[38px] w-[38px] items-center justify-center rounded-xl bg-white/85 text-[#0B221D] hover:bg-white shadow-2xs transition-colors cursor-pointer"
            >
              <Headphones className="h-4 w-4 text-[#0B221D]" />
            </button>
          </div>
        </header>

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

        {mode === 'register' && (
          <motion.div
            key="register"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="flex-1 flex flex-col px-6 pb-10 pt-2 max-w-md w-full mx-auto"
          >
            <h2 className="text-[28px] font-extrabold text-[#10231D] tracking-tight">
              {t.registerTitle}
            </h2>

            <form onSubmit={handleRegisterSubmit} noValidate className="mt-6 space-y-4">
              {/* 1. Email */}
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
                  className="w-full min-h-[52px] rounded-xl bg-[#F3F5F4] px-4 text-[15px] text-[#10231D] placeholder:text-[#94A59F] border border-transparent focus:border-[#0B6B53] focus:bg-white focus:outline-none transition-colors"
                />
              </div>

              {/* 2. Referral Code (Optional) */}
              <div>
                <label
                  htmlFor="reg-referral"
                  className="flex items-baseline gap-1.5 text-[13px] font-semibold text-[#1F352E] mb-1.5 flex-wrap"
                >
                  <span>{t.referralLabel}</span>
                  <span className="text-[11px] font-medium text-[#0B6B53]">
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
                  className="w-full min-h-[52px] rounded-xl bg-[#F3F5F4] px-4 text-[15px] text-[#10231D] placeholder:text-[#94A59F] border border-transparent focus:border-[#0B6B53] focus:bg-white focus:outline-none transition-colors"
                />
              </div>

              {/* 3. New Password */}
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
                    className="w-full min-h-[52px] rounded-xl bg-[#F3F5F4] pl-4 pr-12 text-[15px] text-[#10231D] placeholder:text-[#94A59F] border border-transparent focus:border-[#0B6B53] focus:bg-white focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? t.hidePassword : t.showPassword}
                    className="absolute right-1 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg text-[#5A6E67] hover:text-[#10231D] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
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

              {/* 4. Confirm Password */}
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
                    className="w-full min-h-[52px] rounded-xl bg-[#F3F5F4] pl-4 pr-12 text-[15px] text-[#10231D] placeholder:text-[#94A59F] border border-transparent focus:border-[#0B6B53] focus:bg-white focus:outline-none transition-colors"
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

              {/* Primary Register Button matching reference screenshot */}
              <button
                type="submit"
                disabled={isSubmitting}
                className={`mt-2 w-full min-h-[52px] rounded-xl font-bold text-base text-white transition-all active:scale-[0.99] cursor-pointer disabled:opacity-65 ${
                  isRegisterReady
                    ? 'bg-[#0B6B53] hover:bg-[#085743] shadow-[0_6px_16px_rgba(11,107,83,0.18)]'
                    : 'bg-[#94C6B9] hover:bg-[#7FB7A8]'
                }`}
              >
                {isSubmitting ? t.registering : t.registerSubmitBtn}
              </button>

              {/* Red/burgundy password requirement notice matching screenshot */}
              <p className="pt-1 text-xs leading-relaxed text-[#A62B2B]">
                {t.passwordRuleNotice}
              </p>
            </form>

            {/* Centered Login link matching screenshot */}
            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="min-h-[44px] px-4 text-sm font-bold text-[#10231D] underline underline-offset-4 decoration-[#10231D]/40 hover:text-[#0B6B53] hover:decoration-[#0B6B53] transition-colors cursor-pointer"
              >
                {t.login}
              </button>
            </div>

            {/* Secondary Google option */}
            <div className="mt-5 pt-4 border-t border-[#EDF3F0]">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setLocalError(null);
                  onClearMessages();
                  void onGoogleAuth(referralCode);
                }}
                className="w-full min-h-[48px] rounded-xl bg-white border border-[#DCE7E2] hover:bg-[#F5F9F7] active:scale-[0.99] disabled:opacity-60 text-[#10231D] font-semibold text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer"
              >
                <GoogleIcon />
                <span>{t.googleContinueBtn}</span>
              </button>
            </div>
          </motion.div>
        )}

        {mode === 'login' && (
          <motion.div
            key="login"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="flex-1 flex flex-col px-6 pb-10 pt-2 max-w-md w-full mx-auto"
          >
            <h2 className="text-[28px] font-extrabold text-[#10231D] tracking-tight">
              {t.loginTitle}
            </h2>
            <p className="mt-1 text-sm text-[#5A6E67]">{t.loginSubtitle}</p>

            <form onSubmit={handleLoginSubmit} noValidate className="mt-6 space-y-4">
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
                  className="w-full min-h-[52px] rounded-xl bg-[#F3F5F4] px-4 text-[15px] text-[#10231D] placeholder:text-[#94A59F] border border-transparent focus:border-[#0B6B53] focus:bg-white focus:outline-none transition-colors"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="login-password"
                    className="text-[13px] font-semibold text-[#1F352E]"
                  >
                    {t.passwordLabel}
                  </label>
                  <button
                    type="button"
                    onClick={handleForgotClick}
                    disabled={isSubmitting}
                    className="text-xs font-semibold text-[#0B6B53] hover:underline cursor-pointer"
                  >
                    {t.forgotPassword}
                  </button>
                </div>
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
                    className="w-full min-h-[52px] rounded-xl bg-[#F3F5F4] pl-4 pr-12 text-[15px] text-[#10231D] placeholder:text-[#94A59F] border border-transparent focus:border-[#0B6B53] focus:bg-white focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? t.hidePassword : t.showPassword}
                    className="absolute right-1 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg text-[#5A6E67] hover:text-[#10231D] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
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
                className={`mt-2 w-full min-h-[52px] rounded-xl font-bold text-base text-white transition-all active:scale-[0.99] cursor-pointer disabled:opacity-65 ${
                  isLoginReady
                    ? 'bg-[#0B6B53] hover:bg-[#085743] shadow-[0_6px_16px_rgba(11,107,83,0.18)]'
                    : 'bg-[#94C6B9] hover:bg-[#7FB7A8]'
                }`}
              >
                {isSubmitting ? t.signingIn : t.loginSubmitBtn}
              </button>
            </form>

            <div className="mt-5 text-center">
              <span className="text-sm text-[#5A6E67]">{t.noAccount} </span>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="min-h-[44px] px-1 text-sm font-bold text-[#0B6B53] hover:underline cursor-pointer"
              >
                {t.register}
              </button>
            </div>

            <div className="mt-5 pt-4 border-t border-[#EDF3F0]">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setLocalError(null);
                  onClearMessages();
                  void onGoogleAuth(referralCode);
                }}
                className="w-full min-h-[48px] rounded-xl bg-white border border-[#DCE7E2] hover:bg-[#F5F9F7] active:scale-[0.99] disabled:opacity-60 text-[#10231D] font-semibold text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer"
              >
                <GoogleIcon />
                <span>{t.googleContinueBtn}</span>
              </button>
            </div>
          </motion.div>
        )}

        {mode === 'verify_email' && (
          <motion.div
            key="verify_email"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="flex-1 flex flex-col justify-center px-6 pb-12 pt-4 max-w-md w-full mx-auto text-center"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E8F5EF] text-[#0B6B53]">
              <MailCheck className="h-8 w-8" />
            </div>

            <h2 className="mt-5 text-[24px] font-extrabold text-[#10231D] tracking-tight">
              {t.verifyEmailTitle}
            </h2>
            <p className="mt-2 text-sm text-[#5A6E67]">{t.verifyEmailSubtitle}</p>
            <p className="mt-1.5 rounded-xl bg-[#F3F7F5] px-4 py-2.5 text-sm font-bold text-[#0B6B53] break-all">
              {pendingEmail}
            </p>
            <p className="mt-3.5 text-xs leading-relaxed text-[#415750]">
              {t.verifyEmailSteps}
            </p>

            {visibleError && (
              <div
                role="alert"
                className="mt-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#991B1B] text-left leading-relaxed"
              >
                {visibleError}
              </div>
            )}

            {authNotice && (
              <div
                role="status"
                className="mt-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 text-xs font-medium text-[#065F46] text-left leading-relaxed"
              >
                {authNotice}
              </div>
            )}

            <div className="mt-6 space-y-3">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void onCheckEmailVerified()}
                className="w-full min-h-[52px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-60 active:scale-[0.99] text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${isSubmitting ? 'animate-spin' : ''}`} />
                <span>{isSubmitting ? t.checkingVerification : t.verifyCheckBtn}</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting || resendCooldown > 0}
                onClick={() => void handleResendClick()}
                className="w-full min-h-[48px] rounded-xl bg-[#ECF3F0] hover:bg-[#DFECE6] disabled:opacity-60 text-[#10231D] font-semibold text-sm tabular-nums transition-colors cursor-pointer"
              >
                {resendCooldown > 0
                  ? `${resendCooldown} ${t.resendWaitSuffix}`
                  : t.resendVerificationBtn}
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void onCancelVerification()}
                className="min-h-[44px] px-4 text-xs font-semibold text-[#5A6E67] hover:text-[#10231D] hover:underline cursor-pointer"
              >
                {t.useDifferentEmail}
              </button>
            </div>

            <p className="mt-5 text-[11px] leading-relaxed text-[#72867F]">
              {t.checkInboxTip}
            </p>
          </motion.div>
        )}
      </main>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.29v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.29a12 12 0 0 0 0 10.78l3.99-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l3.99 3.1c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}
