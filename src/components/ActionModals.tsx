import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Bell,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  Send,
  ShoppingBag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FAQ_ITEMS, QUICK_SUPPORT_TOPICS } from '../data/catalog';
import { getT } from '../i18n';
import {
  DEFAULT_PAYMENT_METHODS_CONFIG,
  formatCountdown,
  formatTimestamp,
  formatUsd,
  getTodayIsoDate,
  isSafeHttpsUrl,
  VALIDATION_LIMITS,
  type AppNotification,
  type BuyNetwork,
  type Language,
  type PaymentMethod,
  type PaymentProvider,
  type PlatformConfig,
  type SupportMessage,
  type UsdtOffer,
  type UsdtOrder,
  type UserProfile,
  type WalletTransaction,
} from '../types';
import { ExchangeBadge } from './Illustrations';

export type ActiveSheet =
  | null
  | { type: 'deposit' }
  | { type: 'withdraw' }
  | { type: 'confirm_order'; offer: UsdtOffer }
  | { type: 'order_payment'; order: UsdtOrder }
  | { type: 'tx_detail'; tx: WalletTransaction }
  | { type: 'orders' }
  | { type: 'payment_methods' }
  | { type: 'notifications' }
  | { type: 'support' }
  | { type: 'faq' }
  | { type: 'rewards' }
  | { type: 'team' }
  | { type: 'settings' }
  | { type: 'guide'; topic: 'buy' | 'withdraw' }
  | { type: 'quick_hub' }
  | { type: 'guest_help' };

type OrderFilter = 'all' | 'awaiting_payment' | 'submitted' | 'completed' | 'cancelled';

interface SheetShellProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  closeLabel: string;
  children: ReactNode;
}

function SheetShell({ open, title, subtitle, onClose, closeLabel, children }: SheetShellProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#0A1F18]/50 backdrop-blur-xs"
          />
          <motion.div
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 28 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden"
          >
            <div className="sm:hidden pt-2.5 flex justify-center">
              <div className="h-1.5 w-10 rounded-full bg-[#D3E3DC]" />
            </div>
            <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-[#EEF4F1]">
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-[#10231D] truncate">{title}</h3>
                {subtitle && <p className="mt-0.5 text-xs text-[#5A6E67]">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="flex h-10 w-10 -mr-1.5 -mt-1 shrink-0 items-center justify-center rounded-xl text-[#5A6E67] hover:bg-[#F1F7F4] hover:text-[#10231D] transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 pb-safe">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

interface ActionModalsProps {
  sheet: ActiveSheet;
  onClose: () => void;
  lang: Language;
  profile: UserProfile | null;
  platformConfig: PlatformConfig;
  notifications: AppNotification[];
  orders: UsdtOrder[];
  paymentMethods: PaymentMethod[];
  supportMessages: SupportMessage[];
  teamCount: number;
  nowMs: number;
  onCopyText: (value: string) => void;
  onSubmitDeposit: (
    amount: number,
    method: PaymentProvider,
    senderAccount: string,
    reference: string
  ) => Promise<void>;
  onCancelPendingTx: (tx: WalletTransaction) => Promise<void>;
  onSubmitWithdraw: (amount: number, method: PaymentProvider, destination: string) => Promise<void>;
  onCreateBuyOrder: (offer: UsdtOffer, network: BuyNetwork) => Promise<void>;
  onSubmitOrderProof: (
    order: UsdtOrder,
    network: BuyNetwork,
    senderAccount: string,
    txHash: string
  ) => Promise<void>;
  onCancelUnpaidOrder: (order: UsdtOrder) => Promise<void>;
  onAddPaymentMethod: (input: {
    provider: PaymentProvider;
    label: string;
    accountNumber: string;
    accountHolder: string;
    isDefault: boolean;
  }) => Promise<void>;
  onSetDefaultMethod: (id: string) => Promise<void>;
  onDeleteMethod: (id: string) => Promise<void>;
  onSendSupport: (text: string) => Promise<void>;
  onClaimDaily: () => Promise<void>;
  onSaveDisplayName: (displayName: string) => Promise<void>;
  onOpenSheet: (next: ActiveSheet) => void;
  onGoBuy: () => void;
}

export function ActionModals({
  sheet,
  onClose,
  lang,
  profile,
  platformConfig,
  notifications,
  orders,
  paymentMethods,
  supportMessages,
  teamCount,
  nowMs,
  onCopyText,
  onSubmitDeposit,
  onCancelPendingTx,
  onSubmitWithdraw,
  onCreateBuyOrder,
  onSubmitOrderProof,
  onCancelUnpaidOrder,
  onAddPaymentMethod,
  onSetDefaultMethod,
  onDeleteMethod,
  onSendSupport,
  onClaimDaily,
  onSaveDisplayName,
  onOpenSheet,
  onGoBuy,
}: ActionModalsProps) {
  const t = getT(lang);

  const allEnabledChannels = useMemo(() => {
    const src =
      platformConfig.paymentMethodsConfig.length > 0
        ? platformConfig.paymentMethodsConfig
        : DEFAULT_PAYMENT_METHODS_CONFIG;
    return src.filter((c) => c.enabled);
  }, [platformConfig.paymentMethodsConfig]);

  const depositChannels = useMemo(() => {
    const list = allEnabledChannels.filter((c) => c.allowDeposit);
    return list.length > 0 ? list : allEnabledChannels;
  }, [allEnabledChannels]);

  const withdrawChannels = useMemo(() => {
    const list = allEnabledChannels.filter((c) => c.allowWithdraw);
    return list.length > 0 ? list : allEnabledChannels;
  }, [allEnabledChannels]);

  const buyChannels = useMemo(() => {
    const list = allEnabledChannels.filter((c) => c.allowBuy);
    return list.length > 0 ? list : depositChannels;
  }, [allEnabledChannels, depositChannels]);

  const getChannelInfo = (name: string) =>
    allEnabledChannels.find((c) => c.name === name) ??
    platformConfig.paymentMethodsConfig.find((c) => c.name === name) ??
    DEFAULT_PAYMENT_METHODS_CONFIG[0];

  // Deposit state
  const [depProvider, setDepProvider] = useState<PaymentProvider>('bKash');
  const [depAmount, setDepAmount] = useState('10');
  const [depSender, setDepSender] = useState('');
  const [depRef, setDepRef] = useState('');
  const [depErr, setDepErr] = useState('');

  // Withdraw state
  const [wdProvider, setWdProvider] = useState<PaymentProvider>('bKash');
  const [wdAmount, setWdAmount] = useState('');
  const [wdDest, setWdDest] = useState('');
  const [wdErr, setWdErr] = useState('');

  // Buy Order Step 1 & Step 2 state
  const [buyNetwork, setBuyNetwork] = useState<BuyNetwork>('Binance Pay');
  const [proofSender, setProofSender] = useState('');
  const [proofTxHash, setProofTxHash] = useState('');
  const [proofErr, setProofErr] = useState('');

  // Order history filter
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all');

  // Payment method state
  const [pmProvider, setPmProvider] = useState<PaymentProvider>('bKash');
  const [pmLabel, setPmLabel] = useState('');
  const [pmNumber, setPmNumber] = useState('');
  const [pmHolder, setPmHolder] = useState('');
  const [pmErr, setPmErr] = useState('');

  // Support state
  const [supportDraft, setSupportDraft] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Settings state
  const [editName, setEditName] = useState('');

  // FAQ accordion
  const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);

  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!sheet) return;
    setDepErr('');
    setWdErr('');
    setPmErr('');
    setProofErr('');
    setBusy(false);

    if (sheet.type === 'withdraw') {
      const def = paymentMethods.find((m) => m.isDefault) ?? paymentMethods[0];
      if (def && withdrawChannels.some((c) => c.name === def.provider)) {
        setWdProvider(def.provider);
        setWdDest(def.accountNumber);
      } else if (withdrawChannels[0]) {
        setWdProvider(withdrawChannels[0].name);
        setWdDest(def?.accountNumber ?? '');
      }
      setWdAmount('');
    }
    if (sheet.type === 'deposit') {
      if (depositChannels[0] && !depositChannels.some((c) => c.name === depProvider)) {
        setDepProvider(depositChannels[0].name);
      }
      setDepSender('');
      setDepRef('');
    }
    if (sheet.type === 'payment_methods') {
      if (withdrawChannels[0] && !withdrawChannels.some((c) => c.name === pmProvider)) {
        setPmProvider(withdrawChannels[0].name);
      }
    }
    if (sheet.type === 'order_payment') {
      const fallbackNet = buyChannels[0]?.name ?? 'Binance Pay';
      setBuyNetwork(sheet.order.network || fallbackNet);
      setProofSender('');
      setProofTxHash('');
    }
    if (sheet.type === 'confirm_order') {
      setBuyNetwork(buyChannels[0]?.name ?? 'Binance Pay');
    }
    if (sheet.type === 'settings' && profile) {
      setEditName(profile.displayName);
    }
  }, [sheet, paymentMethods, profile, depositChannels, withdrawChannels, buyChannels, depProvider, pmProvider]);

  useEffect(() => {
    if (sheet?.type === 'support') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [sheet, supportMessages.length]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'all') return orders;
    return orders.filter((o) => o.status === orderFilter);
  }, [orders, orderFilter]);

  const getHeaderMeta = (): { title: string; subtitle?: string } => {
    if (!sheet) return { title: '' };
    switch (sheet.type) {
      case 'deposit':
        return { title: t.depositTitle, subtitle: t.depositSubtitle };
      case 'withdraw':
        return {
          title: t.withdrawTitle,
          subtitle: `${t.withdrawSubtitle} ${formatUsd(platformConfig.minWithdraw)} USD`,
        };
      case 'confirm_order':
        return { title: t.confirmTakeOrderTitle, subtitle: sheet.offer.verifiedMerchant };
      case 'order_payment':
        return { title: t.orderStepTitle, subtitle: t.orderStepSub };
      case 'tx_detail':
        return { title: t.txDetailTitle };
      case 'orders':
        return { title: t.orderHistory };
      case 'payment_methods':
        return { title: t.addPaymentMethod };
      case 'notifications':
        return { title: lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications' };
      case 'support':
        return { title: t.liveSupport };
      case 'faq':
      case 'guest_help':
        return { title: t.faq };
      case 'rewards':
        return { title: t.newRewards };
      case 'team':
        return { title: t.myTeamTitle };
      case 'settings':
        return { title: t.accountSecurity };
      case 'guide':
        return { title: sheet.topic === 'buy' ? t.guideBuyTitle : t.guideWithdrawTitle };
      case 'quick_hub':
        return { title: t.quickHubTitle, subtitle: t.quickHubSub };
    }
  };

  const meta = getHeaderMeta();

  const handleDepositSubmit = async () => {
    const num = Number(depAmount);
    if (!Number.isFinite(num) || num < platformConfig.minDeposit || num > VALIDATION_LIMITS.maxAmount) {
      setDepErr(`${t.invalidAmountMin} ${formatUsd(platformConfig.minDeposit)} USD`);
      return;
    }
    if (depSender.trim().length < VALIDATION_LIMITS.senderAccountMin) {
      setDepErr(t.enterSenderAccount);
      return;
    }
    if (depRef.trim().length < VALIDATION_LIMITS.referenceMin) {
      setDepErr(t.enterTxHash);
      return;
    }
    setBusy(true);
    try {
      await onSubmitDeposit(num, depProvider, depSender, depRef);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleWithdrawSubmit = async () => {
    if (!profile) return;
    const num = Number(wdAmount);
    if (!Number.isFinite(num) || num < platformConfig.minWithdraw || num > VALIDATION_LIMITS.maxAmount) {
      setWdErr(`${t.invalidAmountMin} ${formatUsd(platformConfig.minWithdraw)} USD`);
      return;
    }
    if (num > profile.balance) {
      setWdErr(t.insufficientBalance);
      return;
    }
    if (wdDest.trim().length < VALIDATION_LIMITS.accountNumberMin) {
      setWdErr(t.enterDestination);
      return;
    }
    setBusy(true);
    try {
      await onSubmitWithdraw(num, wdProvider, wdDest);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleProofSubmit = async (order: UsdtOrder, expired: boolean) => {
    if (expired) {
      setProofErr(t.orderExpired);
      return;
    }
    if (proofSender.trim().length < VALIDATION_LIMITS.senderAccountMin) {
      setProofErr(t.enterSenderAccount);
      return;
    }
    if (proofTxHash.trim().length < VALIDATION_LIMITS.referenceMin) {
      setProofErr(t.enterTxHash);
      return;
    }
    setBusy(true);
    try {
      await onSubmitOrderProof(order, buyNetwork, proofSender, proofTxHash);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleSavePaymentMethod = async () => {
    if (
      !pmLabel.trim() ||
      !pmHolder.trim() ||
      pmNumber.trim().length < VALIDATION_LIMITS.accountNumberMin
    ) {
      setPmErr(t.enterDestination);
      return;
    }
    setBusy(true);
    try {
      await onAddPaymentMethod({
        provider: pmProvider,
        label: pmLabel,
        accountNumber: pmNumber,
        accountHolder: pmHolder,
        isDefault: paymentMethods.length === 0,
      });
      setPmLabel('');
      setPmNumber('');
      setPmHolder('');
      setPmErr('');
    } finally {
      setBusy(false);
    }
  };

  const handleSupportSubmit = async (customText?: string) => {
    const text = (customText ?? supportDraft).trim();
    if (!text || busy) return;
    if (!customText) setSupportDraft('');
    setBusy(true);
    try {
      await onSendSupport(text);
    } finally {
      setBusy(false);
    }
  };

  const todayIso = getTodayIsoDate();
  const alreadyClaimedDaily = profile?.dailyCheckInDate === todayIso;
  const faqList = FAQ_ITEMS[lang];

  const getOrderStatusText = (status: UsdtOrder['status']) => {
    if (status === 'awaiting_payment') return t.statusAwaiting;
    if (status === 'submitted' || status === 'active') return t.statusSubmitted;
    if (status === 'cancelled') return t.statusCancelled;
    return t.statusCompleted;
  };

  const getOrderStatusColor = (status: UsdtOrder['status']) => {
    if (status === 'completed') return 'text-[#0B6B53]';
    if (status === 'cancelled') return 'text-[#B42318]';
    return 'text-[#B56E08]';
  };

  return (
    <SheetShell
      open={sheet !== null}
      title={meta.title}
      subtitle={meta.subtitle}
      onClose={onClose}
      closeLabel={t.close}
    >
      {/* STEP 1: REVIEW BUY ORDER BEFORE CREATING */}
      {sheet?.type === 'confirm_order' && (
        <div className="space-y-4">
          {/* 3-step progress indicator */}
          <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] font-bold">
            <div className="rounded-lg bg-[#0B6B53] text-white py-1.5">{t.step1Label}</div>
            <div className="rounded-lg bg-[#ECF5F1] text-[#5A6E67] py-1.5">{t.step2Label}</div>
            <div className="rounded-lg bg-[#ECF5F1] text-[#5A6E67] py-1.5">{t.step3Label}</div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl bg-[#ECF5F1] p-4">
            <ExchangeBadge provider={sheet.offer.provider} />
            <div>
              <p className="font-display text-xl font-extrabold text-[#10231D] tabular-nums">
                {formatUsd(sheet.offer.amount)} USDT
              </p>
              <p className="text-xs text-[#5A6E67]">
                {sheet.offer.category === 'usdt_task' ? t.tabUsdtTask : t.tabUsdt} ·{' '}
                {formatUsd(sheet.offer.rewardRate)}%
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#415750] mb-2">{t.selectNetwork}</p>
            <div className="flex flex-wrap gap-2">
              {buyChannels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setBuyNetwork(ch.name)}
                  className={`min-h-[40px] rounded-xl px-3 text-xs font-bold transition-colors cursor-pointer ${
                    buyNetwork === ch.name
                      ? 'bg-[#0B6B53] text-white'
                      : 'bg-[#F3F8F6] text-[#10231D] hover:bg-[#E2EFE9]'
                  }`}
                >
                  {ch.name}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#EFF5F2] rounded-2xl border border-[#E5EFEA] px-4 text-sm">
            <div className="flex items-center justify-between py-3">
              <span className="text-[#5A6E67]">{t.orderAmount}</span>
              <span className="font-display font-bold tabular-nums">
                {formatUsd(sheet.offer.amount)} USDT
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-[#5A6E67]">{t.expectedProfit}</span>
              <span className="font-display font-bold text-[#0F8C6C] tabular-nums">
                +{formatUsd(sheet.offer.profit)} USD
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-[#5A6E67]">{t.totalReturn}</span>
              <span className="font-display font-extrabold text-[#10231D] tabular-nums">
                {formatUsd(sheet.offer.amount + sheet.offer.profit)} USD
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-[#5A6E67]">{t.estTime}</span>
              <span className="font-semibold tabular-nums">
                {platformConfig.orderExpiryMinutes} {t.minutes}
              </span>
            </div>
          </div>

          <p className="text-xs text-[#5A6E67] leading-relaxed">{t.confirmTakeOrderDesc}</p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] rounded-xl bg-[#ECF3F0] text-sm font-bold text-[#10231D] cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onCreateBuyOrder(sheet.offer, buyNetwork);
                } finally {
                  setBusy(false);
                }
              }}
              className="sm:col-span-2 min-h-[48px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-60 text-sm font-bold text-white cursor-pointer"
            >
              {t.createOrderBtn}
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: ACTIVE ORDER PAYMENT CHECKOUT & TXID PROOF SUBMISSION */}
      {sheet?.type === 'order_payment' && (() => {
        const order = orders.find((o) => o.id === sheet.order.id) ?? sheet.order;
        const remainingMs = order.expiresAt ? order.expiresAt.toMillis() - nowMs : 15 * 60 * 1000;
        const isExpired = order.expiresAt ? remainingMs <= 0 : false;
        const activeBuyCh = getChannelInfo(buyNetwork);
        const receiverAddr =
          activeBuyCh?.accountAddress ||
          platformConfig.channels[buyNetwork] ||
          order.receiverAddress ||
          '';

        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] font-bold">
              <div className="rounded-lg bg-[#DFF1E9] text-[#0B6B53] py-1.5">{t.step1Label}</div>
              <div className="rounded-lg bg-[#0B6B53] text-white py-1.5">{t.step2Label}</div>
              <div className="rounded-lg bg-[#ECF5F1] text-[#5A6E67] py-1.5">{t.step3Label}</div>
            </div>

            <div
              className={`flex items-center justify-between rounded-2xl px-4 py-3 ${
                isExpired ? 'bg-[#FEF2F2] text-[#B42318]' : 'bg-[#FFF8EB] text-[#7A4B06]'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold">
                <Clock className="h-4 w-4 shrink-0" />
                <span>{isExpired ? t.orderExpired : t.timeRemaining}</span>
              </div>
              <span className="font-display text-lg font-extrabold tabular-nums">
                {formatCountdown(remainingMs)}
              </span>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#415750] mb-1.5">{t.selectNetwork}</p>
              <div className="flex flex-wrap gap-2">
                {buyChannels.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setBuyNetwork(ch.name)}
                    className={`min-h-[38px] rounded-xl px-3 text-xs font-bold cursor-pointer ${
                      buyNetwork === ch.name
                        ? 'bg-[#0B6B53] text-white'
                        : 'bg-[#F3F8F6] text-[#10231D]'
                    }`}
                  >
                    {ch.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#ECF5F1] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-[#5A6E67]">{t.sendExactAmount}</p>
                  <p className="font-display text-xl font-extrabold text-[#10231D] tabular-nums">
                    {formatUsd(order.amount)} USDT
                  </p>
                  <p className="text-[11px] font-semibold text-[#0F8C6C] tabular-nums">
                    {t.expectedProfit}: +{formatUsd(order.profit)} USD ({formatUsd(order.rewardRate)}%)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onCopyText(formatUsd(order.amount))}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#0B6B53] cursor-pointer"
                  aria-label="Copy amount"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>

              <div className="border-t border-[#D8EAE2] pt-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-[#5A6E67]">
                    {buyNetwork} · {t.receiverAddressLabel}
                  </p>
                  <p className="text-sm font-bold text-[#10231D] break-all tabular-nums">
                    {receiverAddr}
                  </p>
                  {activeBuyCh?.instruction && (
                    <p className="text-[11px] text-[#5A6E67] mt-0.5">{activeBuyCh.instruction}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onCopyText(receiverAddr)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#0B6B53] cursor-pointer"
                  aria-label="Copy address"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="proof-sender" className="block text-xs font-semibold text-[#415750] mb-1">
                  {t.senderAccountLabel}
                </label>
                <input
                  id="proof-sender"
                  type="text"
                  maxLength={VALIDATION_LIMITS.senderAccountMax}
                  value={proofSender}
                  onChange={(e) => {
                    setProofSender(e.target.value);
                    setProofErr('');
                  }}
                  placeholder={t.senderAccountPlaceholder}
                  className="w-full min-h-[46px] rounded-xl bg-[#F3F7F5] px-4 text-sm text-[#10231D] placeholder:text-[#869A93] focus:outline-none focus:ring-2 focus:ring-[#0B6B53]/30"
                />
              </div>

              <div>
                <label htmlFor="proof-txhash" className="block text-xs font-semibold text-[#415750] mb-1">
                  {t.txHashLabel}
                </label>
                <input
                  id="proof-txhash"
                  type="text"
                  maxLength={VALIDATION_LIMITS.referenceMax}
                  value={proofTxHash}
                  onChange={(e) => {
                    setProofTxHash(e.target.value);
                    setProofErr('');
                  }}
                  placeholder={t.txHashPlaceholder}
                  className="w-full min-h-[46px] rounded-xl bg-[#F3F7F5] px-4 text-sm text-[#10231D] placeholder:text-[#869A93] focus:outline-none focus:ring-2 focus:ring-[#0B6B53]/30"
                />
              </div>
            </div>

            {proofErr && <p className="text-xs font-semibold text-[#B42318]">{proofErr}</p>}

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={busy || isExpired}
                onClick={() => void handleProofSubmit(order, isExpired)}
                className="w-full min-h-[50px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-50 text-sm font-bold text-white cursor-pointer"
              >
                {t.submitPaymentProof}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onCancelUnpaidOrder(order);
                    onClose();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-bold text-[#B42318] cursor-pointer"
              >
                {t.cancelOrderBtn}
              </button>
            </div>
          </div>
        );
      })()}

      {/* TRANSACTION RECEIPT / DETAIL */}
      {sheet?.type === 'tx_detail' && (() => {
        const tx = sheet.tx;
        const canCancel = tx.status === 'pending' && (tx.type === 'deposit' || tx.type === 'withdraw');
        return (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#ECF5F1] p-5 text-center">
              <p className="text-xs font-semibold text-[#5A6E67]">{tx.title}</p>
              <p
                className={`mt-1 font-display text-3xl font-extrabold tabular-nums ${
                  tx.type === 'withdraw' ? 'text-[#B56E08]' : 'text-[#0B6B53]'
                }`}
              >
                {tx.type === 'withdraw' ? '-' : '+'}
                {formatUsd(tx.amount)} USD
              </p>
              {tx.bonusAmount > 0 && (
                <p className="mt-1 text-xs font-bold text-[#0F8C6C] tabular-nums">
                  +{formatUsd(tx.bonusAmount)} {t.bonusWord}
                </p>
              )}
            </div>

            <div className="divide-y divide-[#EFF5F2] rounded-2xl border border-[#E5EFEA] px-4 text-xs sm:text-sm">
              <div className="flex items-center justify-between py-3">
                <span className="text-[#5A6E67]">{t.statusLabel}</span>
                <span className="font-bold text-[#10231D]">
                  {tx.status === 'completed'
                    ? t.statusCompleted
                    : tx.status === 'cancelled'
                    ? t.statusCancelled
                    : tx.status === 'awaiting_payment'
                    ? t.statusAwaiting
                    : t.statusSubmitted}
                </span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-[#5A6E67]">{t.selectMethod}</span>
                <span className="font-semibold text-[#10231D]">{tx.method}</span>
              </div>
              {tx.senderAccount && (
                <div className="flex items-center justify-between gap-3 py-3">
                  <span className="text-[#5A6E67] shrink-0">{t.senderNumberLabel}</span>
                  <span className="font-semibold text-[#10231D] truncate tabular-nums">
                    {tx.senderAccount}
                  </span>
                </div>
              )}
              {tx.reference && (
                <div className="flex items-center justify-between gap-3 py-3">
                  <span className="text-[#5A6E67] shrink-0">{t.txIdLabel}</span>
                  <button
                    type="button"
                    onClick={() => onCopyText(tx.reference)}
                    className="inline-flex items-center gap-1 font-bold text-[#0B6B53] truncate tabular-nums cursor-pointer"
                  >
                    <span className="truncate">{tx.reference}</span>
                    <Copy className="h-3.5 w-3.5 shrink-0" />
                  </button>
                </div>
              )}
              <div className="flex items-center justify-between py-3">
                <span className="text-[#5A6E67]">{t.dateLabel}</span>
                <span className="font-medium text-[#10231D] tabular-nums">
                  {formatTimestamp(tx.createdAt, lang)}
                </span>
              </div>
            </div>

            {tx.status === 'pending' && (
              <p className="rounded-xl bg-[#FFF8EB] px-3.5 py-2.5 text-xs text-[#7A4B06] leading-relaxed">
                {t.underReviewNote}
              </p>
            )}

            {canCancel && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onCancelPendingTx(tx);
                    onClose();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full min-h-[46px] rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-sm font-bold text-[#B42318] cursor-pointer"
              >
                {t.cancelAction}
              </button>
            )}
          </div>
        );
      })()}

      {/* DEPOSIT */}
      {sheet?.type === 'deposit' && (() => {
        const activeDepCh = getChannelInfo(depProvider);
        const depAddr = activeDepCh?.accountAddress || platformConfig.channels[depProvider] || '';
        return (
        <div className="space-y-4">
          <div>
            <p className="text-xs font-semibold text-[#415750] mb-2">{t.selectMethod}</p>
            <div className="flex flex-wrap gap-2">
              {depositChannels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setDepProvider(ch.name)}
                  className={`min-h-[38px] rounded-xl px-3 text-xs font-bold transition-colors cursor-pointer ${
                    depProvider === ch.name
                      ? 'bg-[#0B6B53] text-white'
                      : 'bg-[#ECF5F1] text-[#10231D] hover:bg-[#DCECE5]'
                  }`}
                >
                  {ch.name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#ECF5F1] p-3.5">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#5A6E67]">
                {depProvider}
                {activeDepCh && activeDepCh.minAmount > 0
                  ? ` · Min $${formatUsd(Math.max(platformConfig.minDeposit, activeDepCh.minAmount))}`
                  : ''}
              </p>
              <p className="text-sm font-bold text-[#10231D] break-all tabular-nums">
                {depAddr}
              </p>
              {activeDepCh?.instruction && (
                <p className="text-[11px] text-[#5A6E67] mt-0.5">{activeDepCh.instruction}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onCopyText(depAddr)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#0B6B53] cursor-pointer"
              aria-label="Copy channel"
            >
              <Copy className="h-4 w-4" />
            </button>
          </div>

          <div>
            <label htmlFor="dep-amount" className="block text-xs font-semibold text-[#415750] mb-1.5">
              {t.amountUsd}
            </label>
            <input
              id="dep-amount"
              type="number"
              min={platformConfig.minDeposit}
              max={VALIDATION_LIMITS.maxAmount}
              step="0.5"
              value={depAmount}
              onChange={(e) => {
                setDepAmount(e.target.value);
                setDepErr('');
              }}
              className="w-full min-h-[48px] rounded-xl bg-[#F3F7F5] px-4 font-display text-base font-bold text-[#10231D] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0B6B53]/30"
            />
            <div className="mt-2 flex items-center gap-2">
              {['10', '25', '50', '100'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDepAmount(preset)}
                  className="flex-1 min-h-[36px] rounded-lg bg-[#F3F8F6] hover:bg-[#E2EFE9] text-xs font-bold text-[#10231D] tabular-nums cursor-pointer"
                >
                  ${preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="dep-sender" className="block text-xs font-semibold text-[#415750] mb-1.5">
              {t.senderNumberLabel}
            </label>
            <input
              id="dep-sender"
              type="text"
              maxLength={VALIDATION_LIMITS.senderAccountMax}
              value={depSender}
              onChange={(e) => {
                setDepSender(e.target.value);
                setDepErr('');
              }}
              placeholder={t.senderNumberPlaceholder}
              className="w-full min-h-[46px] rounded-xl bg-[#F3F7F5] px-4 text-sm text-[#10231D] placeholder:text-[#869A93] focus:outline-none focus:ring-2 focus:ring-[#0B6B53]/30"
            />
          </div>

          <div>
            <label htmlFor="dep-ref" className="block text-xs font-semibold text-[#415750] mb-1.5">
              {t.referenceLabel}
            </label>
            <input
              id="dep-ref"
              type="text"
              maxLength={VALIDATION_LIMITS.referenceMax}
              value={depRef}
              onChange={(e) => {
                setDepRef(e.target.value);
                setDepErr('');
              }}
              placeholder={t.referencePlaceholder}
              className="w-full min-h-[46px] rounded-xl bg-[#F3F7F5] px-4 text-sm text-[#10231D] placeholder:text-[#869A93] focus:outline-none focus:ring-2 focus:ring-[#0B6B53]/30"
            />
          </div>

          {depErr && <p className="text-xs font-semibold text-[#B42318]">{depErr}</p>}

          <p className="text-xs text-[#5A6E67] leading-relaxed">{t.depositPendingNote}</p>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDepositSubmit()}
            className="w-full min-h-[50px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
          >
            {t.submitDeposit}
          </button>
        </div>
        );
      })()}

      {/* WITHDRAW */}
      {sheet?.type === 'withdraw' && profile && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl bg-[#ECF5F1] px-4 py-3">
            <span className="text-xs font-medium text-[#5A6E67]">{t.availableBalance}</span>
            <span className="font-display text-base font-extrabold text-[#0B6B53] tabular-nums">
              {formatUsd(profile.balance)} USD
            </span>
          </div>

          {paymentMethods.length > 0 ? (
            <div>
              <p className="text-xs font-semibold text-[#415750] mb-1.5">{t.savedMethods}</p>
              <div className="space-y-1.5">
                {paymentMethods.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setWdProvider(m.provider);
                      setWdDest(m.accountNumber);
                    }}
                    className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                      wdDest === m.accountNumber && wdProvider === m.provider
                        ? 'bg-[#DFF1E9] text-[#0B6B53] font-bold'
                        : 'bg-[#F5F9F7] text-[#10231D] hover:bg-[#ECF5F1]'
                    }`}
                  >
                    <span className="truncate">
                      {m.provider} · {m.label}
                    </span>
                    <span className="tabular-nums shrink-0 ml-2">{m.accountNumber}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#5A6E67]">{t.withdrawNoMethodNote}</p>
          )}

          <div>
            <p className="text-xs font-semibold text-[#415750] mb-2">{t.selectMethod}</p>
            <div className="flex flex-wrap gap-2">
              {withdrawChannels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setWdProvider(ch.name)}
                  className={`min-h-[38px] rounded-xl px-3 text-xs font-bold cursor-pointer ${
                    wdProvider === ch.name
                      ? 'bg-[#0B6B53] text-white'
                      : 'bg-[#ECF5F1] text-[#10231D]'
                  }`}
                >
                  {ch.name}
                </button>
              ))}
            </div>
            {(() => {
              const wdCh = getChannelInfo(wdProvider);
              if (!wdCh || (!wdCh.feePercent && !wdCh.instruction)) return null;
              return (
                <p className="mt-2 text-[11px] text-[#5A6E67]">
                  {wdCh.feePercent > 0
                    ? `${lang === 'bn' ? 'ফি' : 'Fee'}: ${wdCh.feePercent}% · `
                    : ''}
                  {wdCh.instruction}
                </p>
              );
            })()}
          </div>

          <div>
            <label htmlFor="wd-amount" className="block text-xs font-semibold text-[#415750] mb-1.5">
              {t.amountUsd}
            </label>
            <input
              id="wd-amount"
              type="number"
              min={platformConfig.minWithdraw}
              max={profile.balance}
              step="0.5"
              value={wdAmount}
              onChange={(e) => {
                setWdAmount(e.target.value);
                setWdErr('');
              }}
              placeholder={formatUsd(profile.balance)}
              className="w-full min-h-[48px] rounded-xl bg-[#F3F7F5] px-4 font-display text-base font-bold text-[#10231D] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0B6B53]/30"
            />
          </div>

          <div>
            <label htmlFor="wd-dest" className="block text-xs font-semibold text-[#415750] mb-1.5">
              {t.accountDestLabel}
            </label>
            <input
              id="wd-dest"
              type="text"
              maxLength={VALIDATION_LIMITS.referenceMax}
              value={wdDest}
              onChange={(e) => {
                setWdDest(e.target.value);
                setWdErr('');
              }}
              placeholder={t.accountDestPlaceholder}
              className="w-full min-h-[46px] rounded-xl bg-[#F3F7F5] px-4 text-sm text-[#10231D] placeholder:text-[#869A93] focus:outline-none focus:ring-2 focus:ring-[#0B6B53]/30"
            />
          </div>

          {wdErr && <p className="text-xs font-semibold text-[#B42318]">{wdErr}</p>}

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleWithdrawSubmit()}
            className="w-full min-h-[50px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
          >
            {t.submitWithdraw}
          </button>
        </div>
      )}

      {/* ALL ORDERS / ORDER HISTORY */}
      {sheet?.type === 'orders' && (
        <div className="space-y-3.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {(
              [
                ['all', t.filterAll],
                ['awaiting_payment', t.statusAwaiting],
                ['submitted', t.statusSubmitted],
                ['completed', t.statusCompleted],
                ['cancelled', t.statusCancelled],
              ] as [OrderFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setOrderFilter(key)}
                className={`min-h-[34px] shrink-0 rounded-lg px-3 text-xs font-bold whitespace-nowrap cursor-pointer ${
                  orderFilter === key
                    ? 'bg-[#0B6B53] text-white'
                    : 'bg-[#F3F8F6] text-[#415750]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredOrders.length === 0 ? (
            <div className="py-10 text-center space-y-4">
              <p className="text-sm text-[#5A6E67]">{t.noOrders}</p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoBuy();
                }}
                className="min-h-[44px] rounded-xl bg-[#0B6B53] px-5 text-sm font-bold text-white cursor-pointer"
              >
                {t.navBuy}
              </button>
            </div>
          ) : (
            filteredOrders.map((order) => {
              const isUnpaid = order.status === 'awaiting_payment';
              const remainingMs = order.expiresAt ? order.expiresAt.toMillis() - nowMs : 0;
              return (
                <div key={order.id} className="rounded-2xl bg-[#F5F9F7] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ExchangeBadge provider={order.provider} />
                      <div className="min-w-0">
                        <p className="font-display text-base font-bold text-[#10231D] tabular-nums">
                          {formatUsd(order.amount)} USDT
                        </p>
                        <p className="text-[11px] text-[#5A6E67] tabular-nums truncate">
                          {order.network ?? order.provider} · {formatTimestamp(order.createdAt, lang)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-display text-sm font-bold text-[#0F8C6C] tabular-nums">
                        +{formatUsd(order.profit)} USD
                      </p>
                      <p className={`text-[11px] font-bold ${getOrderStatusColor(order.status)}`}>
                        {getOrderStatusText(order.status)}
                      </p>
                    </div>
                  </div>

                  {order.txHash && (
                    <p className="text-[11px] text-[#5A6E67] tabular-nums truncate">
                      {t.txIdLabel}: <span className="font-semibold text-[#10231D]">{order.txHash}</span>
                    </p>
                  )}

                  {isUnpaid && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E3EEE9]">
                      <span className="text-xs font-bold text-[#8A5807] tabular-nums">
                        {t.timeRemaining}: {formatCountdown(remainingMs)}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await onCancelUnpaidOrder(order);
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="min-h-[34px] rounded-lg bg-[#FEF2F2] px-3 text-xs font-bold text-[#B42318] cursor-pointer"
                        >
                          {t.cancel}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenSheet({ type: 'order_payment', order })}
                          className="min-h-[34px] rounded-lg bg-[#0B6B53] px-3 text-xs font-bold text-white cursor-pointer"
                        >
                          {t.resumePayment}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* PAYMENT METHODS */}
      {sheet?.type === 'payment_methods' && (
        <div className="space-y-5">
          <div className="space-y-2.5">
            <p className="text-xs font-bold text-[#415750]">{t.savedMethods}</p>
            {paymentMethods.length === 0 ? (
              <p className="rounded-xl bg-[#F5F9F7] px-4 py-4 text-xs text-[#647972]">
                {t.noSavedMethods}
              </p>
            ) : (
              paymentMethods.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-[#ECF5F1] p-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#10231D] truncate">
                      {m.provider} · {m.label}
                    </p>
                    <p className="text-xs text-[#415750] tabular-nums truncate">
                      {m.accountNumber} · {m.accountHolder}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {m.isDefault ? (
                      <span className="text-[11px] font-bold text-[#0B6B53] px-1.5">
                        {t.defaultTag}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void onSetDefaultMethod(m.id)}
                        className="min-h-[34px] rounded-lg bg-white px-2.5 text-[11px] font-semibold text-[#10231D] cursor-pointer"
                      >
                        {t.setDefault}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void onDeleteMethod(m.id)}
                      aria-label="Delete"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-[#B42318] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3 border-t border-[#EEF4F1] pt-4">
            <p className="text-xs font-bold text-[#415750]">{t.addNewMethod}</p>
            <div className="flex flex-wrap gap-1.5">
              {withdrawChannels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setPmProvider(ch.name)}
                  className={`min-h-[36px] rounded-xl px-3 text-xs font-bold cursor-pointer ${
                    pmProvider === ch.name
                      ? 'bg-[#0B6B53] text-white'
                      : 'bg-[#F3F8F6] text-[#10231D]'
                  }`}
                >
                  {ch.name}
                </button>
              ))}
            </div>
            <input
              type="text"
              maxLength={VALIDATION_LIMITS.labelMax}
              value={pmLabel}
              onChange={(e) => setPmLabel(e.target.value)}
              placeholder={t.methodLabelPlaceholder}
              className="w-full min-h-[46px] rounded-xl bg-[#F3F7F5] px-4 text-sm text-[#10231D] placeholder:text-[#869A93] focus:outline-none focus:ring-2 focus:ring-[#0B6B53]/30"
            />
            <input
              type="text"
              maxLength={VALIDATION_LIMITS.accountNumberMax}
              value={pmNumber}
              onChange={(e) => setPmNumber(e.target.value)}
              placeholder={t.accountDestPlaceholder}
              className="w-full min-h-[46px] rounded-xl bg-[#F3F7F5] px-4 text-sm text-[#10231D] placeholder:text-[#869A93] focus:outline-none focus:ring-2 focus:ring-[#0B6B53]/30"
            />
            <input
              type="text"
              maxLength={VALIDATION_LIMITS.accountHolderMax}
              value={pmHolder}
              onChange={(e) => setPmHolder(e.target.value)}
              placeholder={t.accountHolderPlaceholder}
              className="w-full min-h-[46px] rounded-xl bg-[#F3F7F5] px-4 text-sm text-[#10231D] placeholder:text-[#869A93] focus:outline-none focus:ring-2 focus:ring-[#0B6B53]/30"
            />
            {pmErr && <p className="text-xs font-semibold text-[#B42318]">{pmErr}</p>}
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSavePaymentMethod()}
              className="w-full min-h-[48px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-60 text-sm font-bold text-white cursor-pointer"
            >
              {t.saveMethod}
            </button>
          </div>
        </div>
      )}

      {/* LIVE SUPPORT */}
      {sheet?.type === 'support' && (
        <div className="flex flex-col h-[58dvh] sm:h-[430px]">
          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            {isSafeHttpsUrl(platformConfig.supportUrl) && (
              <a
                href={platformConfig.supportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl bg-[#0B6B53] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#085743]"
              >
                <span>
                  {lang === 'bn'
                    ? 'অফিশিয়াল সাপোর্ট চ্যানেলে যোগাযোগ করুন'
                    : 'Contact Official Support Channel'}
                </span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            )}
            <div className="max-w-[88%] rounded-2xl rounded-tl-md bg-[#ECF5F1] px-4 py-3 text-xs sm:text-sm text-[#10231D] leading-relaxed">
              {t.supportWelcome}
            </div>
            {supportMessages.length === 0 && (
              <div className="flex flex-wrap gap-1.5">
                {QUICK_SUPPORT_TOPICS[lang].map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => void handleSupportSubmit(topic)}
                    className="rounded-xl border border-[#D4E6DE] bg-white hover:bg-[#ECF5F1] px-3 py-1.5 text-xs font-medium text-[#0B6B53] cursor-pointer"
                  >
                    {topic}
                  </button>
                ))}
              </div>
            )}
            {supportMessages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed ${
                      isUser
                        ? 'rounded-tr-md bg-[#0B6B53] text-white'
                        : 'rounded-tl-md bg-[#ECF5F1] text-[#10231D]'
                    }`}
                  >
                    <p>{msg.text}</p>
                    <p
                      className={`mt-1 text-[10px] tabular-nums ${
                        isUser ? 'text-emerald-100/75' : 'text-[#647972]'
                      }`}
                    >
                      {formatTimestamp(msg.createdAt, lang)}
                    </p>
                  </div>
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSupportSubmit();
            }}
            className="mt-3 flex items-center gap-2 border-t border-[#EEF4F1] pt-3"
          >
            <input
              type="text"
              maxLength={VALIDATION_LIMITS.supportTextMax}
              value={supportDraft}
              onChange={(e) => setSupportDraft(e.target.value)}
              placeholder={t.supportPlaceholder}
              className="flex-1 min-h-[46px] rounded-xl bg-[#F3F7F5] px-4 text-sm text-[#10231D] placeholder:text-[#869A93] focus:outline-none focus:ring-2 focus:ring-[#0B6B53]/30"
            />
            <button
              type="submit"
              disabled={busy || !supportDraft.trim()}
              aria-label={t.send}
              className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-50 text-white cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* FAQ */}
      {(sheet?.type === 'faq' || sheet?.type === 'guest_help') && (
        <div className="divide-y divide-[#EEF4F1]">
          {faqList.map((item, idx) => {
            const expanded = openFaqIdx === idx;
            return (
              <div key={item.q} className="py-3">
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(expanded ? -1 : idx)}
                  className="w-full flex items-center justify-between gap-3 text-left min-h-[44px] cursor-pointer"
                >
                  <span className="text-sm font-bold text-[#10231D]">{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#5A6E67] transition-transform ${
                      expanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {expanded && (
                  <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-[#5A6E67] pr-6">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* REWARDS */}
      {sheet?.type === 'rewards' && profile && (
        <div className="space-y-3.5">
          <div className="rounded-2xl bg-[#ECF5F1] p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-[#10231D]">{t.dailyCheckInTitle}</h4>
                <p className="mt-0.5 text-xs text-[#5A6E67]">{t.dailyCheckInDesc}</p>
              </div>
              <span className="font-display text-sm font-extrabold text-[#0B6B53] tabular-nums shrink-0">
                +0.25 USD
              </span>
            </div>
            <button
              type="button"
              disabled={alreadyClaimedDaily || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onClaimDaily();
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full min-h-[46px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:bg-[#C6DDD3] disabled:text-[#3D5E52] text-sm font-bold text-white cursor-pointer"
            >
              {alreadyClaimedDaily ? t.claimedToday : t.claimNow}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-white border border-[#E5EFEA] p-4">
            <div>
              <h4 className="text-sm font-bold text-[#10231D]">{t.welcomeBonusTitle}</h4>
              <p className="mt-0.5 text-xs text-[#5A6E67]">{t.welcomeBonusDesc}</p>
            </div>
            <span className="text-xs font-bold text-[#0B6B53] whitespace-nowrap shrink-0">
              {t.claimed}
            </span>
          </div>
        </div>
      )}

      {/* MYTEAM */}
      {sheet?.type === 'team' && profile && (
        <div className="space-y-4">
          <div className="mukta-wallet-gradient rounded-2xl p-5 text-white text-center">
            <p className="text-xs text-emerald-100/85">{t.yourInviteCode}</p>
            <p className="mt-1.5 font-display text-3xl font-extrabold tracking-[0.14em] tabular-nums">
              {profile.referralCode}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onCopyText(profile.referralCode)}
                className="min-h-[42px] rounded-xl bg-white text-[#0B6B53] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{t.copyCode}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onCopyText(`${window.location.origin}/?ref=${profile.referralCode}`)
                }
                className="min-h-[42px] rounded-xl bg-white/15 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-white/25 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{t.copyLink}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[#ECF5F1] p-4">
              <p className="text-xs text-[#5A6E67]">{t.invitedMembers}</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-[#10231D] tabular-nums">
                {teamCount}
              </p>
            </div>
            <div className="rounded-2xl bg-[#ECF5F1] p-4">
              <p className="text-xs text-[#5A6E67]">{t.referredByLabel}</p>
              <p className="mt-1 font-display text-lg font-bold text-[#10231D] truncate">
                {profile.referredBy || t.none}
              </p>
            </div>
          </div>

          {platformConfig.referralEnabled && platformConfig.referralLevels.length > 0 && (
            <div className="rounded-2xl border border-[#E3EEE9] divide-y divide-[#EEF4F1] overflow-hidden">
              <div className="bg-[#F5F9F7] px-4 py-2.5 text-xs font-bold text-[#10231D]">
                {lang === 'bn' ? 'রেফারেল কমিশন লেভেল' : 'Referral Commission Levels'}
              </div>
              {platformConfig.referralLevels.map((lvl) => (
                <div
                  key={lvl.level}
                  className="flex items-center justify-between px-4 py-2.5 text-xs"
                >
                  <span className="font-semibold text-[#415750]">{lvl.label}</span>
                  <span className="font-display font-extrabold text-[#0B6B53] tabular-nums">
                    {lvl.percent}%
                  </span>
                </div>
              ))}
            </div>
          )}

          <p className="text-xs text-[#5A6E67] leading-relaxed">{t.teamBonusInfo}</p>
        </div>
      )}

      {/* ACCOUNT SECURITY & DISPLAY NAME */}
      {sheet?.type === 'settings' && profile && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#ECF5F1] p-4 space-y-2.5 text-xs sm:text-sm">
            <div className="flex items-center gap-2 font-bold text-[#0B6B53]">
              <CheckCircle2 className="h-4 w-4" />
              <span>{t.verifiedAccount}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#5A6E67]">{t.emailLabel}</span>
              <span className="font-semibold text-[#10231D] truncate">{profile.email}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#5A6E67]">{t.shortIdLabel}</span>
              <button
                type="button"
                onClick={() => onCopyText(profile.shortCode)}
                className="inline-flex items-center gap-1 font-display font-bold text-[#0B6B53] tabular-nums cursor-pointer"
              >
                <span>{profile.shortCode}</span>
                <Copy className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="set-name" className="block text-xs font-semibold text-[#415750] mb-1.5">
              {t.displayNameLabel}
            </label>
            <input
              id="set-name"
              type="text"
              maxLength={VALIDATION_LIMITS.displayNameMax}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full min-h-[48px] rounded-xl bg-[#F3F7F5] px-4 text-sm text-[#10231D] focus:outline-none focus:ring-2 focus:ring-[#0B6B53]/30"
            />
          </div>
          <button
            type="button"
            disabled={busy || !editName.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                await onSaveDisplayName(editName.trim());
                onClose();
              } finally {
                setBusy(false);
              }
            }}
            className="w-full min-h-[48px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-60 text-sm font-bold text-white cursor-pointer"
          >
            {t.saveChanges}
          </button>
        </div>
      )}

      {/* NOTIFICATIONS */}
      {sheet?.type === 'notifications' && (
        <div className="space-y-3">
          {notifications.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Bell className="h-8 w-8 text-[#9BB2A9] mx-auto" />
              <p className="text-sm text-[#5A6E67]">
                {lang === 'bn' ? 'এখনো কোনো নোটিফিকেশন নেই।' : 'No notifications yet.'}
              </p>
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-2xl p-4 border space-y-1 ${
                  n.kind === 'bonus'
                    ? 'bg-[#ECFDF5] border-[#A7F3D0]'
                    : n.kind === 'warning'
                    ? 'bg-[#FEF2F2] border-[#FECACA]'
                    : 'bg-[#F5F9F7] border-[#E3EEE9]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-[#10231D]">{n.title}</p>
                  <span className="text-[10px] font-semibold text-[#647972] shrink-0 tabular-nums">
                    {n.targetUserId === 'ALL'
                      ? lang === 'bn'
                        ? 'নোটিশ'
                        : 'Notice'
                      : lang === 'bn'
                      ? 'ব্যক্তিগত'
                      : 'Personal'}
                  </span>
                </div>
                <p className="text-xs text-[#344A43] leading-relaxed">{n.body}</p>
                <p className="text-[10px] text-[#72877F] pt-0.5 tabular-nums">
                  {formatTimestamp(n.createdAt, lang)}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {/* GUIDE */}
      {sheet?.type === 'guide' && (
        <div className="space-y-3.5">
          {(sheet.topic === 'buy'
            ? lang === 'bn'
              ? [
                  '১. নিচের "কিনুন" ট্যাবে গিয়ে USDT Task অথবা USDT বিভাগ এবং পরিমাণ রেঞ্জ (1-9, 10-49...) বেছে নিন।',
                  '২. পছন্দের কার্ডে "ক্রয় অর্ডার নিন" ট্যাপ করুন এবং পেমেন্ট নেটওয়ার্ক (Binance Pay / TRC20 / BEP20) দেখে অর্ডার তৈরি করুন।',
                  '৩. ১৫ মিনিটের মধ্যে প্রদত্ত ঠিকানায় সঠিক পরিমাণ USDT পাঠিয়ে আপনার প্রেরক UID ও TxID/Order ID জমা দিন।',
                  '৪. অ্যাডমিন পেমেন্ট যাচাই করে অনুমোদন দিলেই মূল USD ও মুনাফা আপনার ওয়ালেটে যুক্ত হয়ে যাবে।',
                ]
              : [
                  '1. Open the Buy tab, choose USDT Task or USDT, and select your preferred amount range.',
                  '2. Tap Take Buy Order, pick a network (Binance Pay / TRC20 / BEP20), and create the order.',
                  '3. Send the exact USDT amount within 15 minutes and submit your sender UID and TxID/Order ID.',
                  '4. Once verified and approved by an admin, both the principal USD and reward profit are credited.',
                ]
            : lang === 'bn'
            ? [
                '১. "আমার > অ্যাড পেমেন্ট মাধ্যম" থেকে আপনার bKash, Nagad, Rocket, Binance Pay বা USDT ঠিকানা যুক্ত করুন।',
                '২. ওয়ালেট থেকে "উত্তোলন" বাটনে ট্যাপ করুন (সর্বনিম্ন ' + formatUsd(platformConfig.minWithdraw) + ' USD)।',
                '৩. অনুরোধ পাঠালে অ্যাডমিন যাচাই করে আপনার মাধ্যমে পাঠিয়ে দেবেন। যাচাইয়ের আগে চাইলে বাতিল করে ব্যালেন্স ফেরত নিতে পারবেন।',
              ]
            : [
                '1. Save your bKash, Nagad, Rocket, Binance Pay, or USDT wallet address under Me > Add Payment Method.',
                `2. Tap Withdraw from Wallet or Me (minimum ${formatUsd(platformConfig.minWithdraw)} USD).`,
                '3. Once submitted, an admin verifies and processes your payout. You may cancel pending withdrawals for a refund.',
              ]
          ).map((step) => (
            <p key={step} className="rounded-xl bg-[#F5F9F7] p-3.5 text-sm leading-relaxed text-[#1F352E]">
              {step}
            </p>
          ))}
          <button
            type="button"
            onClick={() => {
              if (sheet.topic === 'buy') {
                onClose();
                onGoBuy();
              } else {
                onOpenSheet({ type: 'payment_methods' });
              }
            }}
            className="w-full min-h-[48px] rounded-xl bg-[#0B6B53] text-sm font-bold text-white cursor-pointer"
          >
            {sheet.topic === 'buy' ? t.navBuy : t.addPaymentMethod}
          </button>
        </div>
      )}

      {/* CENTER FLOATING QUICK HUB */}
      {sheet?.type === 'quick_hub' && (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onGoBuy();
            }}
            className="flex flex-col items-start gap-2.5 rounded-2xl bg-[#ECF5F1] hover:bg-[#DFEFE8] p-4 text-left cursor-pointer"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B6B53] text-white">
              <ShoppingBag className="h-5 w-5" />
            </span>
            <span className="text-sm font-bold text-[#10231D]">{t.tabUsdtTask}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSheet({ type: 'rewards' })}
            className="flex flex-col items-start gap-2.5 rounded-2xl bg-[#ECF5F1] hover:bg-[#DFEFE8] p-4 text-left cursor-pointer"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E59A1A] text-white">
              <Award className="h-5 w-5" />
            </span>
            <span className="text-sm font-bold text-[#10231D]">{t.newRewards}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSheet({ type: 'deposit' })}
            className="flex flex-col items-start gap-2.5 rounded-2xl bg-[#ECF5F1] hover:bg-[#DFEFE8] p-4 text-left cursor-pointer"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F8C6C] text-white">
              <ArrowDown className="h-5 w-5" />
            </span>
            <span className="text-sm font-bold text-[#10231D]">{t.deposit}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSheet({ type: 'team' })}
            className="flex flex-col items-start gap-2.5 rounded-2xl bg-[#ECF5F1] hover:bg-[#DFEFE8] p-4 text-left cursor-pointer"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1F352E] text-[#FDE08D]">
              <Users className="h-5 w-5" />
            </span>
            <span className="text-sm font-bold text-[#10231D]">{t.myTeam}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSheet({ type: 'withdraw' })}
            className="col-span-2 flex items-center justify-center gap-2 rounded-2xl bg-white border border-[#DCEAE4] hover:bg-[#F7FBF9] min-h-[48px] text-sm font-bold text-[#10231D] cursor-pointer"
          >
            <ArrowUp className="h-4 w-4 text-[#E59A1A]" />
            <span>{t.withdraw}</span>
          </button>
        </div>
      )}
    </SheetShell>
  );
}
