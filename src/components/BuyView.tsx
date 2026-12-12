import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, ClipboardList, Clock, Copy } from 'lucide-react';
import { motion } from 'motion/react';
import { ORDER_RANGES, USDT_OFFERS } from '../data/catalog';
import { getT } from '../i18n';
import { ApiError } from '../services/apiClient';
import {
  DEFAULT_PAYMENT_METHODS_CONFIG,
  DEFAULT_PLATFORM_CONFIG,
  formatCountdown,
  formatUsd,
  roundMoney,
  VALIDATION_LIMITS,
  type Language,
  type OrderCategory,
  type PaymentProvider,
  type PlatformConfig,
  type UsdtOffer,
  type UsdtOrder,
  type UserProfile,
} from '../types';
import { ChannelMiniIcon, ExchangeBadge } from './Illustrations';

interface BuyViewProps {
  lang: Language;
  usdtRate: number;
  profile: UserProfile;
  platformConfig: PlatformConfig;
  offers: UsdtOffer[];
  unpaidOrder: UsdtOrder | null;
  openOrderCount: number;
  nowMs: number;
  onSelectOffer: (offer: UsdtOffer) => void;
  onResumeUnpaidOrder: (order: UsdtOrder) => void;
  onOpenAllOrders: () => void;
  onCopyText: (value: string) => void;
  onSubmitDeposit: (
    amount: number,
    method: PaymentProvider,
    senderAccount: string,
    reference: string
  ) => Promise<void>;
  onShowToast?: (message: string) => void;
}

function formatBdtValue(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0.00';
  return roundMoney(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function BuyView({
  lang,
  usdtRate,
  profile,
  platformConfig,
  offers,
  unpaidOrder,
  openOrderCount,
  nowMs,
  onSelectOffer,
  onResumeUnpaidOrder,
  onOpenAllOrders,
  onCopyText,
  onSubmitDeposit,
  onShowToast,
}: BuyViewProps) {
  const t = getT(lang);
  const bn = lang === 'bn';
  const [category, setCategory] = useState<OrderCategory>('usdt_task');

  const [selectedRange, setSelectedRange] = useState<string>('all');

  const sourceOffers = offers.length > 0 ? offers : USDT_OFFERS;
  const taskOffers = useMemo(
    () =>
      sourceOffers
        .filter(
          (o) =>
            o.category === 'usdt_task' &&
            (selectedRange === 'all' || o.rangeKey === selectedRange)
        )
        .sort((a, b) => a.amount - b.amount),
    [sourceOffers, selectedRange]
  );

  // Deposit/Recharge state inside the Buy -> USDT tab
  const depositChannels = useMemo(() => {
    const src =
      platformConfig.paymentMethodsConfig.length > 0
        ? platformConfig.paymentMethodsConfig
        : DEFAULT_PAYMENT_METHODS_CONFIG;
    const enabled = src.filter((c) => c.enabled);
    const depOnly = enabled.filter((c) => c.allowDeposit);
    return depOnly.length > 0 ? depOnly : enabled;
  }, [platformConfig.paymentMethodsConfig]);

  const [depProvider, setDepProvider] = useState<PaymentProvider>(
    () => depositChannels[0]?.name ?? 'bKash'
  );
  const [depAmount, setDepAmount] = useState('10');
  const [depSender, setDepSender] = useState('');
  const [depRef, setDepRef] = useState('');
  const [depErr, setDepErr] = useState('');
  const [depSuccess, setDepSuccess] = useState(false);
  const [depBusy, setDepBusy] = useState(false);

  useEffect(() => {
    if (depositChannels.length === 0) return;
    if (!depositChannels.some((c) => c.name === depProvider)) {
      const next = depositChannels[0];
      setDepProvider(next.name);
      const minCh = Math.max(platformConfig.minDeposit, next.minAmount || 1);
      setDepAmount(String(Math.max(10, Math.ceil(minCh))));
    }
  }, [depositChannels, depProvider, platformConfig.minDeposit]);

  const activeDepCh =
    depositChannels.find((c) => c.name === depProvider) ??
    depositChannels[0] ??
    DEFAULT_PAYMENT_METHODS_CONFIG[0];
  const depAddr = activeDepCh?.accountAddress || platformConfig.channels[depProvider] || '';
  const channelMin = Math.max(platformConfig.minDeposit, activeDepCh?.minAmount || 1);
  const parsedDep = Math.max(0, Number(depAmount) || 0);
  const bonusRate = Math.max(
    0,
    Number(platformConfig.defaultBonusRate) || Number(profile.usdtBonusRate) || 0
  );
  const bonusPreview = bonusRate > 0 ? roundMoney((parsedDep * bonusRate) / 100) : 0;
  const totalReceive = roundMoney(parsedDep + bonusPreview);

  const configuredRate = Math.max(
    0,
    Number(usdtRate) || Number(platformConfig.usdtRate) || Number(profile.usdtRate) || 0
  );
  const effectiveCalcRate = configuredRate > 0 ? configuredRate : DEFAULT_PLATFORM_CONFIG.usdtRate;
  const depositBdt = roundMoney(parsedDep * effectiveCalcRate);
  const totalReceiveBdt = roundMoney(totalReceive * effectiveCalcRate);

  const basePresets = [10, 25, 50, 100, 300, 500];
  const quickAmounts =
    channelMin > basePresets[0]
      ? [
          Math.ceil(channelMin),
          Math.ceil(channelMin * 2),
          Math.ceil(channelMin * 5),
          Math.ceil(channelMin * 10),
          Math.ceil(channelMin * 20),
          Math.ceil(channelMin * 50),
        ]
      : basePresets;

  const remainingMs = unpaidOrder?.expiresAt ? unpaidOrder.expiresAt.toMillis() - nowMs : 0;

  const handleRechargeSubmit = async () => {
    if (profile.accountStatus === 'suspended') {
      const msg = bn
        ? 'আপনার একাউন্ট সাময়িকভাবে স্থগিত করা হয়েছে।'
        : 'Your account is temporarily suspended.';
      setDepErr(msg);
      onShowToast?.(msg);
      return;
    }
    const num = Number(depAmount);
    if (!Number.isFinite(num) || num < channelMin || num > VALIDATION_LIMITS.maxAmount) {
      setDepErr(`${t.invalidAmountMin} ${formatUsd(channelMin)} USD`);
      return;
    }
    if (depSender.trim().length < VALIDATION_LIMITS.senderAccountMin) {
      setDepErr(t.enterSenderAccount);
      return;
    }
    if (depRef.trim().length < 4) {
      setDepErr(t.enterTxHash);
      return;
    }
    setDepErr('');
    setDepSuccess(false);
    setDepBusy(true);
    try {
      await onSubmitDeposit(num, depProvider, depSender.trim(), depRef.trim());
      setDepSender('');
      setDepRef('');
      setDepSuccess(true);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'ACCOUNT_SUSPENDED') {
          setDepErr(
            bn
              ? 'আপনার একাউন্ট সাময়িকভাবে স্থগিত করা হয়েছে।'
              : 'Your account is temporarily suspended.'
          );
        } else if (err.code === 'INVALID_AMOUNT') {
          setDepErr(`${t.invalidAmountMin} ${formatUsd(channelMin)} USD`);
        } else if (err.code === 'TOO_MANY_REQUESTS') {
          setDepErr(t.authErrorTooManyRequests);
        } else {
          setDepErr(
            err.message && err.message !== err.code
              ? err.message
              : bn
              ? 'অনুরোধটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।'
              : 'Request could not be completed. Please try again.'
          );
        }
      } else {
        setDepErr(bn ? 'নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।' : 'Network error. Please try again.');
      }
    } finally {
      setDepBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Frosted Emerald Panel */}
      <section className="iep-mint-tray rounded-[24px] p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] sm:text-xl font-extrabold text-[#0B221D]">
              {t.buyHeaderTitle}
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-[#4B645C]">{t.buyHeaderSub}</p>
          </div>

          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={onOpenAllOrders}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/95 px-3.5 py-2 text-xs font-bold text-[#0B221D] hover:bg-white shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardList className="h-4 w-4 text-[#064C3F]" />
            <span>
              {t.allOrders}
              {openOrderCount > 0 ? ` (${openOrderCount})` : ''}
            </span>
          </motion.button>
        </div>

        {/* 2-tab animated sliding switcher: USDT Task | USDT */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-white/90 p-1.5 shadow-inner">
          {(
            [
              { key: 'usdt_task', label: t.tabUsdtTask },
              { key: 'usdt', label: t.tabUsdt },
            ] as const
          ).map((item) => {
            const active = category === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setCategory(item.key)}
                className={`relative min-h-[44px] rounded-xl text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'text-white' : 'text-[#233E36] hover:text-[#064C3F]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="buyCategoryPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#064C3F] to-[#0E836A] shadow-sm"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Unpaid Order Resume Strip */}
      {unpaidOrder && category === 'usdt_task' && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#FFF6DF]/95 border border-[#F0D38A] px-4 py-3 shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <Clock className="h-4 w-4 shrink-0 text-[#A36204]" />
            <p className="text-xs sm:text-sm font-bold text-[#523302] truncate tabular-nums">
              {formatUsd(unpaidOrder.amount)} USDT · {t.timeRemaining} {formatCountdown(remainingMs)}
            </p>
          </div>
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => onResumeUnpaidOrder(unpaidOrder)}
            className="min-h-[36px] rounded-xl bg-[#064C3F] px-3.5 text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.resumePayment}
          </motion.button>
        </div>
      )}

      {/* TAB 1: USDT TASK OFFER CARDS */}
      {category === 'usdt_task' && (
        <div className="space-y-3.5">
          {/* Range Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedRange('all')}
              className={`min-h-[38px] px-4 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                selectedRange === 'all'
                  ? 'bg-[#064C3F] text-white shadow-xs'
                  : 'bg-white/90 text-[#233E36] hover:bg-white border border-[#DCEAE4]'
              }`}
            >
              {bn ? 'সকল রেঞ্জ' : 'All Ranges'}
            </button>
            {ORDER_RANGES.map((r) => {
              const active = selectedRange === r.key;
              return (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setSelectedRange(r.key)}
                  className={`min-h-[38px] px-4 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#064C3F] text-white shadow-xs'
                      : 'bg-white/90 text-[#233E36] hover:bg-white border border-[#DCEAE4]'
                  }`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>

          {taskOffers.length === 0 ? (
            <div className="iep-glass-card rounded-[24px] p-10 text-center text-sm text-[#4B645C]">
              {bn
                ? 'এই রেঞ্জে বর্তমানে কোনো সক্রিয় প্যাকেজ নেই।'
                : 'No active packages in this range right now.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {taskOffers.map((offer, idx) => (
              <motion.article
                key={`usdt_task-${offer.id}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(idx * 0.04, 0.2), ease: [0.16, 1, 0.3, 1] }}
                whileHover={{ y: -3 }}
                className="iep-glass-card rounded-[22px] p-4 sm:p-5 flex flex-col justify-between gap-4 transition-shadow hover:shadow-[0_16px_34px_-18px_rgba(4,46,38,0.34)]"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ExchangeBadge provider={offer.provider} />
                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-extrabold text-[#0B221D] tabular-nums">
                        {formatUsd(offer.amount)} USDT
                      </h3>
                      <p className="text-xs text-[#546E66] truncate">{offer.verifiedMerchant}</p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-[#4B645C] tabular-nums whitespace-nowrap shrink-0">
                    {configuredRate > 0
                      ? `≈ ${Math.round(offer.amount * configuredRate).toLocaleString()} BDT`
                      : `${offer.settlementMins} ${t.minutes}`}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-[#E4EFEA] pt-3.5">
                  <div className="flex items-center gap-5 sm:gap-7">
                    <div>
                      <p className="font-display text-sm sm:text-base font-extrabold text-[#0C7C64] tabular-nums">
                        +{formatUsd(offer.profit)} USDT
                      </p>
                      <p className="text-[11px] text-[#546E66] mt-0.5">{t.profitLabel}</p>
                    </div>

                    <div>
                      <p className="font-display text-sm sm:text-base font-extrabold text-[#0B221D] tabular-nums">
                        {formatUsd(offer.rewardRate)}%
                      </p>
                      <p className="text-[11px] text-[#546E66] mt-0.5">{t.rewardRateLabel}</p>
                    </div>
                  </div>

                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={() => onSelectOffer(offer)}
                    className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#064C3F] to-[#0D7D65] hover:from-[#043B31] hover:to-[#0A6A55] px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-[0_8px_18px_-10px_rgba(6,76,63,0.65)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.takeBuyOrder}
                  </motion.button>
                </div>
              </motion.article>
            ))}
          </div>
        )}
      </div>
      )}

      {/* TAB 2: USDT RECHARGE / DEPOSIT CALCULATOR VIEW */}
      {category === 'usdt' && (
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="iep-glass-card rounded-[24px] p-4 sm:p-5 space-y-4"
        >
          {/* Network / Channel Selection Grid */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-xs sm:text-sm font-extrabold text-[#10231D]">{t.rechargeNetwork}</p>
              <p className="text-[11px] text-[#647972]">{t.selectNetworkSub}</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {depositChannels.map((ch) => {
                const selected = depProvider === ch.name;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setDepProvider(ch.name);
                      setDepErr('');
                      setDepSuccess(false);
                    }}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl px-2.5 py-3 text-center transition-all cursor-pointer ${
                      selected
                        ? 'border-2 border-[#0B6B53] bg-[#E8F6F0] text-[#0B6B53] shadow-xs'
                        : 'border border-[#DCEAE4] bg-white text-[#1F352E] hover:bg-[#F5FAF7]'
                    }`}
                  >
                    <ChannelMiniIcon name={ch.name} />
                    <span className="text-xs font-bold leading-tight truncate max-w-full">
                      {ch.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Receiver Address Strip */}
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#ECF5F1] border border-[#D4E7DE] p-3.5">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#5A6E67]">
                {depProvider} · Min {formatUsd(channelMin)} USD
              </p>
              <p className="text-sm font-extrabold text-[#10231D] break-all tabular-nums mt-0.5">
                {depAddr}
              </p>
              {activeDepCh?.instruction && (
                <p className="text-[11px] text-[#5A6E67] mt-1">{activeDepCh.instruction}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onCopyText(depAddr)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#0B6B53] shadow-xs cursor-pointer"
              aria-label="Copy channel"
            >
              <Copy className="h-4 w-4" />
            </button>
          </div>

          {/* 3x2 Amount Presets */}
          <div>
            <p className="text-xs sm:text-sm font-extrabold text-[#10231D] mb-2">
              {t.selectAmountTitle}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {quickAmounts.map((preset) => {
                const active = Math.abs(parsedDep - preset) < 0.001;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setDepAmount(String(preset));
                      setDepErr('');
                      setDepSuccess(false);
                    }}
                    className={`min-h-[44px] rounded-xl font-display text-sm font-extrabold tabular-nums transition-all cursor-pointer ${
                      active
                        ? 'border-2 border-[#0B6B53] bg-[#E8F6F0] text-[#0B6B53]'
                        : 'border border-[#DCEAE4] bg-white text-[#1F352E] hover:bg-[#F5FAF7]'
                    }`}
                  >
                    ${preset}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Amount Input Card */}
          <div className="rounded-2xl border border-[#CBE4D8] bg-[#EFF8F4] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <label htmlFor="buy-usdt-dep-amount" className="font-extrabold text-[#10231D]">
                {t.enterCustomAmountTitle}
              </label>
              <span className="text-[11px] font-semibold text-[#5A6E67] tabular-nums">
                {t.limitLabel} {formatUsd(channelMin)} – {VALIDATION_LIMITS.maxAmount} USD
              </span>
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-[#DCEEE6] bg-white px-3.5 py-2.5 focus-within:ring-2 focus-within:ring-[#0B6B53]/30">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#CBE0D7] font-display text-xs font-extrabold text-[#385249]">
                USD
              </span>
              <input
                id="buy-usdt-dep-amount"
                type="number"
                min={channelMin}
                max={VALIDATION_LIMITS.maxAmount}
                step="0.5"
                value={depAmount}
                onChange={(e) => {
                  setDepAmount(e.target.value);
                  setDepErr('');
                  setDepSuccess(false);
                }}
                className="w-full min-w-0 bg-transparent font-display text-xl font-extrabold text-[#10231D] tabular-nums focus:outline-none"
              />
              <span className="text-sm font-bold text-[#647972] shrink-0">USD</span>
            </div>
          </div>

          {/* 3-Column Deposit + Bonus = Total Strip & Bangla (BDT) Calculation */}
          <div className="rounded-2xl border border-[#CBE4D8] bg-[#EFF8F4] p-3.5 space-y-2.5">
            <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center text-center gap-1">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-[#5A6E67] truncate">
                  {t.depositAmountLabel}
                </p>
                <p className="mt-0.5 font-display text-xs sm:text-sm font-extrabold text-[#10231D] tabular-nums">
                  {formatUsd(parsedDep)} USD
                </p>
              </div>
              <span className="text-sm font-extrabold text-[#5A6E67]">+</span>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-[#5A6E67] truncate">
                  {t.bonusRateLabel} {formatUsd(bonusRate)}%
                </p>
                <p className="mt-0.5 font-display text-xs sm:text-sm font-extrabold text-[#0B6B53] tabular-nums">
                  {formatUsd(bonusPreview)}
                </p>
              </div>
              <span className="text-sm font-extrabold text-[#5A6E67]">=</span>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-[#5A6E67] truncate">
                  {t.totalReceiveLabel}
                </p>
                <p className="mt-0.5 font-display text-xs sm:text-sm font-extrabold text-[#0B6B53] tabular-nums">
                  {formatUsd(totalReceive)} USD
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#DCEEE6] bg-white px-3.5 py-2.5 space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-[#415750]">{t.approxRateLabel}</p>
                  <p className="text-[10px] text-[#647972] tabular-nums">
                    1 USD = {formatUsd(effectiveCalcRate)} BDT
                    {configuredRate <= 0 ? ` (${t.standardRateNote})` : ''}
                  </p>
                </div>
                <span className="font-display text-sm sm:text-base font-extrabold text-[#0B6B53] tabular-nums shrink-0">
                  ৳ {formatBdtValue(depositBdt)} BDT
                </span>
              </div>
              {bonusPreview > 0 && (
                <div className="flex items-center justify-between gap-2 border-t border-[#EEF5F1] pt-1 text-[11px]">
                  <span className="text-[#5A6E67]">{t.withBonusTotalLabel}</span>
                  <span className="font-display font-bold text-[#10231D] tabular-nums">
                    ৳ {formatBdtValue(totalReceiveBdt)} BDT
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Sender Account & Transaction Proof */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="buy-usdt-dep-sender"
                className="block text-xs font-semibold text-[#415750] mb-1.5"
              >
                {t.senderNumberLabel}
              </label>
              <input
                id="buy-usdt-dep-sender"
                type="text"
                maxLength={VALIDATION_LIMITS.senderAccountMax}
                value={depSender}
                onChange={(e) => {
                  setDepSender(e.target.value);
                  setDepErr('');
                  setDepSuccess(false);
                }}
                placeholder={t.senderNumberPlaceholder}
                className="w-full min-h-[46px] rounded-xl bg-[#F3F7F5] px-4 text-sm text-[#10231D] placeholder:text-[#869A93] focus:outline-none focus:ring-2 focus:ring-[#0B6B53]/30"
              />
            </div>

            <div>
              <label
                htmlFor="buy-usdt-dep-ref"
                className="block text-xs font-semibold text-[#415750] mb-1.5"
              >
                {t.referenceLabel}
              </label>
              <input
                id="buy-usdt-dep-ref"
                type="text"
                maxLength={VALIDATION_LIMITS.referenceMax}
                value={depRef}
                onChange={(e) => {
                  setDepRef(e.target.value);
                  setDepErr('');
                  setDepSuccess(false);
                }}
                placeholder={t.referencePlaceholder}
                className="w-full min-h-[46px] rounded-xl bg-[#F3F7F5] px-4 text-sm text-[#10231D] placeholder:text-[#869A93] focus:outline-none focus:ring-2 focus:ring-[#0B6B53]/30"
              />
            </div>
          </div>

          {depErr && (
            <p className="flex items-center gap-1.5 rounded-xl bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B42318]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{depErr}</span>
            </p>
          )}

          {depSuccess && (
            <p className="flex items-center gap-1.5 rounded-xl bg-[#E8F6F0] px-3 py-2.5 text-xs font-semibold text-[#0B6B53]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{t.depositSuccessBanner}</span>
            </p>
          )}

          <p className="text-[11px] text-[#5A6E67] leading-relaxed">{t.depositPendingNote}</p>

          <button
            type="button"
            disabled={depBusy}
            onClick={() => void handleRechargeSubmit()}
            className="w-full min-h-[50px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
          >
            {t.submitDeposit}
          </button>
        </motion.section>
      )}
    </div>
  );
}
