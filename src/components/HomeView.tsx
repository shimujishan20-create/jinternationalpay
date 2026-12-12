import { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Clock,
  CreditCard,
  Megaphone,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { getT } from '../i18n';
import {
  formatCountdown,
  formatUsd,
  getTodayIsoDate,
  isSafeImageUrl,
  type HeroSlideAction,
  type Language,
  type PlatformConfig,
  type UsdtOrder,
  type UserProfile,
} from '../types';
import { HeroPattern2D } from './AmbientBackdrop2D';
import { MuktaEmblem, TetherBadge } from './Illustrations';

interface HomeViewProps {
  profile: UserProfile;
  platformConfig: PlatformConfig;
  lang: Language;
  unpaidOrder: UsdtOrder | null;
  pendingReviewCount: number;
  nowMs: number;
  onGoBuy: () => void;
  onResumeUnpaidOrder: (order: UsdtOrder) => void;
  onOpenRewards: () => void;
  onOpenTeam: () => void;
  onOpenWallet: () => void;
  onOpenGuide: (topic: 'buy' | 'withdraw') => void;
  onOpenDeposit: () => void;
  onOpenWithdraw: () => void;
}

const sectionReveal = (delay = 0) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.28, delay, ease: [0.16, 1, 0.3, 1] as const },
});

export function HomeView({
  profile,
  platformConfig,
  lang,
  unpaidOrder,
  pendingReviewCount,
  nowMs,
  onGoBuy,
  onResumeUnpaidOrder,
  onOpenRewards,
  onOpenTeam,
  onOpenWallet,
  onOpenGuide,
  onOpenDeposit,
  onOpenWithdraw,
}: HomeViewProps) {
  const t = getT(lang);
  const [bannerIndex, setBannerIndex] = useState(0);

  const isToday = profile.todayDate === getTodayIsoDate();
  const todayDeposit = isToday ? profile.todayDeposit : 0;
  const todayDepositCount = isToday ? profile.todayDepositCount : 0;
  const todayWithdraw = isToday ? profile.todayWithdraw : 0;
  const todayWithdrawCount = isToday ? profile.todayWithdrawCount : 0;
  const todayIncome = isToday ? profile.todayIncome : 0;

  const effectiveRate = platformConfig.usdtRate > 0 ? platformConfig.usdtRate : profile.usdtRate;
  const effectiveBonus =
    profile.usdtBonusRate > 0 ? profile.usdtBonusRate : platformConfig.defaultBonusRate;

  const resolveAction = (action: HeroSlideAction) => {
    if (action === 'rewards') return onOpenRewards;
    if (action === 'team') return onOpenTeam;
    if (action === 'deposit') return onOpenDeposit;
    return onGoBuy;
  };

  const defaultBanners = [
    {
      key: 'income',
      headline: t.heroHeadline,
      sub: t.heroSub,
      cta: t.heroCta,
      imageUrl: '',
      onClick: onGoBuy,
    },
    {
      key: 'bonus',
      headline: t.heroSlide2Headline,
      sub:
        lang === 'bn'
          ? `প্রতিদিন চেক-ইন করে ফ্রি ${formatUsd(platformConfig.dailyCheckInBonus)} USD বোনাস সরাসরি আপনার ওয়ালেটে নিন।`
          : `Check in once a day to credit a free ${formatUsd(platformConfig.dailyCheckInBonus)} USD bonus straight to your wallet.`,
      cta: t.heroSlide2Cta,
      imageUrl: '',
      onClick: onOpenRewards,
    },
    {
      key: 'team',
      headline: t.heroSlide3Headline,
      sub: t.heroSlide3Sub,
      cta: t.heroSlide3Cta,
      imageUrl: '',
      onClick: onOpenTeam,
    },
  ];

  const banners =
    platformConfig.heroSlides.length > 0
      ? platformConfig.heroSlides.map((s) => ({
          key: s.id,
          headline: s.headline.trim() || t.heroHeadline,
          sub: s.sub,
          cta: s.cta.trim() || t.heroCta,
          imageUrl: isSafeImageUrl(s.imageUrl) ? s.imageUrl.trim() : '',
          onClick: resolveAction(s.action),
        }))
      : defaultBanners;

  const safeIndex = banners.length > 0 ? bannerIndex % banners.length : 0;

  useEffect(() => {
    if (bannerIndex >= banners.length && banners.length > 0) {
      setBannerIndex(0);
    }
  }, [bannerIndex, banners.length]);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = window.setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % banners.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  const currentBanner = banners[safeIndex];
  const remainingMs = unpaidOrder?.expiresAt ? unpaidOrder.expiresAt.toMillis() - nowMs : 0;
  const brandName = platformConfig.siteName || t.brand;

  return (
    <div className="space-y-5 lg:grid lg:grid-cols-12 lg:gap-6 lg:space-y-0">
      <div className="space-y-5 lg:col-span-8">
        {/* Optional Admin Announcement Strip */}
        {platformConfig.announcementEnabled && platformConfig.announcementText.trim() && (
          <motion.div
            {...sectionReveal(0)}
            className="iep-glass-card flex items-start gap-2.5 rounded-2xl px-4 py-3 text-xs sm:text-sm font-medium text-[#063E32]"
          >
            <Megaphone className="h-4 w-4 shrink-0 text-[#0B6B53] mt-0.5" />
            <p className="leading-relaxed">{platformConfig.announcementText}</p>
          </motion.div>
        )}

        {/* Hero Emerald Banner with live 2D waves & floating emblem */}
        <motion.section
          {...sectionReveal(0.02)}
          className="mukta-hero-gradient relative overflow-hidden rounded-[26px] p-5 sm:p-8 text-white shadow-[0_20px_48px_-22px_rgba(3,38,32,0.72)] border border-white/15"
        >
          <HeroPattern2D dense />

          {currentBanner.imageUrl && (
            <>
              <img
                src={currentBanner.imageUrl}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
              />
              <div
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#032620]/94 via-[#064A3D]/78 to-[#032620]/58"
                aria-hidden="true"
              />
            </>
          )}

          <div className="flex items-center justify-between gap-4 relative z-10">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 mb-3">
                <span className="font-display text-[11px] sm:text-xs font-bold tracking-[0.06em] text-[#FDE08D] truncate">
                  {brandName}
                </span>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={currentBanner.key}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                >
                  <h2 className="font-display text-[22px] sm:text-[32px] font-extrabold leading-[1.14] tracking-tight text-balance">
                    {currentBanner.headline}
                  </h2>
                  {currentBanner.sub && (
                    <p className="mt-2.5 text-xs sm:text-sm text-emerald-50/88 leading-relaxed max-w-md">
                      {currentBanner.sub}
                    </p>
                  )}
                  <motion.button
                    type="button"
                    whileHover={{ y: -1.5, scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={currentBanner.onClick}
                    className="mt-5 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#F4C553] hover:bg-[#F8D272] px-5 py-2 text-xs sm:text-sm font-extrabold text-[#04241E] shadow-[0_10px_24px_-10px_rgba(244,197,83,0.65)] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>{currentBanner.cta}</span>
                    <ChevronRight className="h-4 w-4 stroke-[2.5]" />
                  </motion.button>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="shrink-0 iep-soft-bob">
              <MuktaEmblem
                size={96}
                shape="rounded"
                logoText={platformConfig.logoText}
                logoUrl={platformConfig.logoUrl}
                animated
                className="w-[80px] h-[80px] sm:w-[116px] sm:h-[116px] drop-shadow-[0_14px_26px_rgba(0,0,0,0.38)]"
              />
            </div>
          </div>

          {banners.length > 1 && (
            <div className="mt-5 flex items-center justify-center gap-2 relative z-10">
              {banners.map((b, idx) => (
                <button
                  key={b.key}
                  type="button"
                  aria-label={b.headline}
                  onClick={() => setBannerIndex(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    idx === safeIndex ? 'w-7 bg-[#F4C553]' : 'w-2 bg-white/35 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
          )}
        </motion.section>

        {/* Live Unpaid Buy Order Alert */}
        {unpaidOrder && (
          <motion.button
            {...sectionReveal(0.06)}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.99 }}
            type="button"
            onClick={() => onResumeUnpaidOrder(unpaidOrder)}
            className="w-full flex items-center justify-between gap-3 rounded-2xl bg-[#FFF6DF]/95 backdrop-blur-md border border-[#F0D38A] px-4 py-3.5 text-left hover:bg-[#FEEEC8] transition-colors cursor-pointer shadow-xs"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E59A1A]/18 text-[#A36204]">
                <Clock className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#523302] truncate">
                  {t.unpaidOrderBanner}
                </p>
                <p className="text-xs text-[#7D4F06] tabular-nums">
                  {formatUsd(unpaidOrder.amount)} USDT · {formatCountdown(remainingMs)}
                </p>
              </div>
            </div>
            <span className="inline-flex min-h-[36px] items-center rounded-xl bg-[#064C3F] px-3.5 text-xs font-bold text-white whitespace-nowrap shrink-0">
              {t.resumePayment}
            </span>
          </motion.button>
        )}

        {/* Submitted Pending Verification Alert */}
        {pendingReviewCount > 0 && !unpaidOrder && (
          <motion.button
            {...sectionReveal(0.06)}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.99 }}
            type="button"
            onClick={onOpenWallet}
            className="iep-glass-card w-full flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left hover:bg-white transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#0B6B53]" />
              <p className="text-xs sm:text-sm font-semibold text-[#0B221D] truncate tabular-nums">
                {pendingReviewCount} {t.pendingReviewBanner}
              </p>
            </div>
            <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[#064C3F] whitespace-nowrap shrink-0">
              {t.viewAll}
              <ChevronRight className="h-4 w-4" />
            </span>
          </motion.button>
        )}

        {/* Today's Transactions Section — আজকের লেনদেন */}
        <motion.section {...sectionReveal(0.09)}>
          <h3 className="text-[16px] font-extrabold text-[#0B221D] mb-3 px-0.5">
            {t.todayTransactions}
          </h3>
          <div className="iep-mint-tray rounded-[24px] p-3.5 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <motion.div
                whileHover={{ y: -2 }}
                transition={{ duration: 0.16 }}
                className="rounded-2xl bg-white/95 p-4 shadow-[0_6px_18px_-14px_rgba(4,46,38,0.28)]"
              >
                <p className="text-xs font-medium text-[#4B645C]">{t.todayDeposit}</p>
                <p className="mt-1.5 font-display text-lg sm:text-2xl font-extrabold text-[#0B221D] tabular-nums">
                  {formatUsd(todayDeposit)}{' '}
                  <span className="text-xs font-semibold text-[#4B645C]">USD</span>
                </p>
                <p className="mt-1 text-[11px] text-[#5B756D] tabular-nums">
                  {t.totalOrdersCount} {todayDepositCount}
                </p>
              </motion.div>

              <motion.div
                whileHover={{ y: -2 }}
                transition={{ duration: 0.16 }}
                className="rounded-2xl bg-white/95 p-4 shadow-[0_6px_18px_-14px_rgba(4,46,38,0.28)]"
              >
                <p className="text-xs font-medium text-[#4B645C]">{t.todayWithdraw}</p>
                <p className="mt-1.5 font-display text-lg sm:text-2xl font-extrabold text-[#0B221D] tabular-nums">
                  {formatUsd(todayWithdraw)}{' '}
                  <span className="text-xs font-semibold text-[#4B645C]">USD</span>
                </p>
                <p className="mt-1 text-[11px] text-[#5B756D] tabular-nums">
                  {t.withdrawOrdersCount} {todayWithdrawCount}
                </p>
              </motion.div>
            </div>

            <motion.div
              whileHover={{ y: -1.5 }}
              transition={{ duration: 0.16 }}
              className="flex items-center justify-between rounded-2xl bg-white/95 px-4 py-3.5 shadow-[0_6px_18px_-14px_rgba(4,46,38,0.25)]"
            >
              <div className="flex items-center gap-3 text-sm font-bold text-[#0B221D]">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E3F2EC] text-[#064C3F]">
                  <Wallet className="h-4 w-4" />
                </span>
                <span>{t.todayIncome}</span>
              </div>
              <span className="font-display text-base sm:text-lg font-extrabold text-[#064C3F] tabular-nums">
                {formatUsd(todayIncome)} USD
              </span>
            </motion.div>
          </div>
        </motion.section>

        {/* Rates & Rewards Section — রেট ও পুরস্কার */}
        <motion.section {...sectionReveal(0.14)}>
          <h3 className="text-[16px] font-extrabold text-[#0B221D] mb-3 px-0.5">
            {t.ratesAndRewards}
          </h3>
          <div className="iep-mint-tray rounded-[24px] p-3.5">
            <div className="grid grid-cols-2 gap-3">
              <motion.div
                whileHover={{ y: -2 }}
                transition={{ duration: 0.16 }}
                className="rounded-2xl bg-white/95 p-4 shadow-[0_6px_18px_-14px_rgba(4,46,38,0.28)]"
              >
                <p className="text-xs font-medium text-[#4B645C]">{t.usdtRate}</p>
                <p className="mt-1.5 text-base sm:text-lg font-extrabold text-[#0B221D] tabular-nums">
                  {effectiveRate > 0 ? `${formatUsd(effectiveRate)} BDT` : t.notSet}
                </p>
              </motion.div>

              <motion.button
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.16 }}
                type="button"
                onClick={onGoBuy}
                className="rounded-2xl bg-white/95 p-4 text-left hover:bg-white shadow-[0_6px_18px_-14px_rgba(4,46,38,0.28)] transition-colors cursor-pointer"
              >
                <p className="text-xs font-medium text-[#4B645C]">{t.usdtBonus}</p>
                <p className="mt-1.5 font-display text-base sm:text-lg font-extrabold text-[#0B6B53] tabular-nums">
                  {formatUsd(effectiveBonus)}%
                </p>
              </motion.button>
            </div>
          </div>
        </motion.section>
      </div>

      {/* Right Rail */}
      <div className="space-y-5 lg:col-span-4">
        <motion.div
          {...sectionReveal(0.08)}
          className="hidden lg:block relative overflow-hidden rounded-[26px] mukta-wallet-gradient p-6 text-white shadow-[0_20px_44px_-22px_rgba(5,53,44,0.72)] border border-white/15"
        >
          <HeroPattern2D />
          <div className="relative z-10">
            <p className="text-xs font-medium text-emerald-100/85">{t.availableBalance}</p>
            <p className="mt-2 font-display text-3xl font-extrabold tabular-nums tracking-tight">
              {formatUsd(profile.balance)}{' '}
              <span className="text-sm font-semibold text-emerald-100">USD</span>
            </p>
            {effectiveRate > 0 && (
              <p className="mt-1 text-xs text-emerald-100/80 tabular-nums">
                ≈ {formatUsd(profile.balance * effectiveRate)} BDT
              </p>
            )}
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <motion.button
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={onOpenDeposit}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white text-[#064C3F] text-sm font-extrabold hover:bg-emerald-50 transition-colors cursor-pointer shadow-xs"
              >
                <ArrowDownLeft className="h-4 w-4" />
                <span>{t.deposit}</span>
              </motion.button>
              <motion.button
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={onOpenWithdraw}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white/15 border border-white/20 text-white text-sm font-bold hover:bg-white/25 transition-colors cursor-pointer"
              >
                <ArrowUpRight className="h-4 w-4" />
                <span>{t.withdraw}</span>
              </motion.button>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/15 pt-4 text-xs">
              <div>
                <p className="text-emerald-100/72">{t.totalDepositLabel}</p>
                <p className="mt-0.5 font-display font-bold tabular-nums">${formatUsd(profile.totalDeposit)}</p>
              </div>
              <div>
                <p className="text-emerald-100/72">{t.totalWithdrawLabel}</p>
                <p className="mt-0.5 font-display font-bold tabular-nums">${formatUsd(profile.totalWithdraw)}</p>
              </div>
              <div>
                <p className="text-emerald-100/72">{t.totalIncomeLabel}</p>
                <p className="mt-0.5 font-display font-bold tabular-nums text-[#FDE08D]">
                  ${formatUsd(profile.totalIncome)}
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Guide Section — নির্দেশিকা */}
        <motion.section {...sectionReveal(0.16)}>
          <h3 className="text-[16px] font-extrabold text-[#0B221D] mb-3 px-0.5">
            {t.guideSection}
          </h3>
          <div className="iep-glass-card rounded-[24px] divide-y divide-[#E4EFEA] overflow-hidden">
            <motion.button
              whileHover={{ x: 2 }}
              whileTap={{ scale: 0.99 }}
              type="button"
              onClick={() => onOpenGuide('buy')}
              className="w-full flex items-center justify-between gap-3 p-4 text-left hover:bg-white/90 transition-colors min-h-[70px] cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <TetherBadge size={42} />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0B221D] truncate">{t.guideBuyTitle}</p>
                  <p className="text-xs text-[#4B645C] truncate mt-0.5">{t.guideBuySub}</p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#6F877F]" />
            </motion.button>

            <motion.button
              whileHover={{ x: 2 }}
              whileTap={{ scale: 0.99 }}
              type="button"
              onClick={() => onOpenGuide('withdraw')}
              className="w-full flex items-center justify-between gap-3 p-4 text-left hover:bg-white/90 transition-colors min-h-[70px] cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-[#E1F1EB] text-[#064C3F]">
                  <CreditCard className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0B221D] truncate">{t.guideWithdrawTitle}</p>
                  <p className="text-xs text-[#4B645C] truncate mt-0.5">{t.guideWithdrawSub}</p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#6F877F]" />
            </motion.button>
          </div>
        </motion.section>
      </div>
    </div>
  );
}
