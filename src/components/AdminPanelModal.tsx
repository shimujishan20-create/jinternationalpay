import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Check,
  ClipboardCheck,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Lock,
  Package,
  Palette,
  Pencil,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { ORDER_RANGES, USDT_OFFERS } from '../data/catalog';
import {
  ADMIN_EMAIL,
  createEntityId,
  deriveRangeKey,
  formatTimestamp,
  formatUsd,
  roundMoney,
  type AccountStatus,
  type AdminMemberRecord,
  type AdminVaultRecord,
  type AppNotification,
  type HeroSlideAction,
  type HeroSlideConfig,
  type Language,
  type NotificationKind,
  type OrderCategory,
  type OrderRangeKey,
  type PaymentChannelConfig,
  type PendingReview,
  type PlatformConfig,
  type PlatformPackage,
  type ReferralLevelConfig,
  type UserProfile,
} from '../types';
import { MuktaEmblem } from './Illustrations';

type AdminTab =
  | 'reviews'
  | 'users'
  | 'packages'
  | 'payments'
  | 'referrals'
  | 'branding'
  | 'notifications'
  | 'access';

interface AdminPanelModalProps {
  open: boolean;
  onClose: () => void;
  onLockPanel: () => void;
  lang: Language;
  currentUid: string;
  adminEmail: string;
  adminVault: AdminVaultRecord | null;
  adminMembers: AdminMemberRecord[];
  reviews: PendingReview[];
  users: UserProfile[];
  packages: PlatformPackage[];
  notifications: AppNotification[];
  config: PlatformConfig;
  onCopyText: (val: string) => void;
  onResolveReview: (
    review: PendingReview,
    decision: 'approved' | 'rejected',
    adminNote: string
  ) => Promise<void>;
  onAdjustUserBalance: (
    target: UserProfile,
    direction: 'credit' | 'debit',
    amount: number,
    reason: string
  ) => Promise<void>;
  onSetUserStatus: (uid: string, status: AccountStatus) => Promise<void>;
  onVerifyUserEmail: (uid: string) => Promise<void>;
  onSavePackage: (pkg: Omit<PlatformPackage, 'updatedAt'>) => Promise<void>;
  onDeletePackage: (pkgId: string) => Promise<void>;
  onSeedDefaultPackages: () => Promise<void>;
  onSaveConfig: (next: Omit<PlatformConfig, 'updatedAt'>) => Promise<void>;
  onSendNotification: (input: {
    targetUserId: string;
    title: string;
    body: string;
    kind: NotificationKind;
  }) => Promise<void>;
  onDeleteNotification: (notifId: string) => Promise<void>;
  onUpdateVaultCredentials: (
    currentPassword: string,
    newUsername: string,
    newPassword: string
  ) => Promise<boolean>;
  onGrantAdminAccess: (target: UserProfile) => Promise<void>;
  onRevokeAdminAccess: (uid: string) => Promise<void>;
}

function emptyPackageDraft(nextSort: number): Omit<PlatformPackage, 'updatedAt'> {
  return {
    id: '',
    category: 'usdt_task',
    rangeKey: '1-9',
    provider: 'Binance',
    amount: 10,
    profit: 0.5,
    rewardRate: 5,
    settlementMins: 15,
    verifiedMerchant: 'Binance',
    enabled: true,
    sortOrder: nextSort,
  };
}

function emptyChannelDraft(): PaymentChannelConfig {
  return {
    id: createEntityId('ch'),
    name: '',
    accountAddress: '',
    instruction: '',
    allowDeposit: true,
    allowWithdraw: true,
    allowBuy: false,
    minAmount: 1,
    feePercent: 0,
    enabled: true,
  };
}

export function AdminPanelModal({
  open,
  onClose,
  onLockPanel,
  lang,
  currentUid,
  adminEmail,
  adminVault,
  adminMembers,
  reviews,
  users,
  packages,
  notifications,
  config,
  onCopyText,
  onResolveReview,
  onAdjustUserBalance,
  onSetUserStatus,
  onVerifyUserEmail,
  onSavePackage,
  onDeletePackage,
  onSeedDefaultPackages,
  onSaveConfig,
  onSendNotification,
  onDeleteNotification,
  onUpdateVaultCredentials,
  onGrantAdminAccess,
  onRevokeAdminAccess,
}: AdminPanelModalProps) {
  const bn = lang === 'bn';
  const [tab, setTab] = useState<AdminTab>('reviews');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Reviews state
  const [reviewFilter, setReviewFilter] = useState<'pending' | 'all'>('pending');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  // Users state
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [adjustUid, setAdjustUid] = useState<string | null>(null);
  const [adjustDir, setAdjustDir] = useState<'credit' | 'debit'>('credit');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustReason, setAdjustReason] = useState('');

  // Packages state
  const [pkgCategoryFilter, setPkgCategoryFilter] = useState<'all' | OrderCategory>('all');
  const [editingPkg, setEditingPkg] = useState<Omit<PlatformPackage, 'updatedAt'> | null>(null);

  // Unified config draft
  const [draft, setDraft] = useState<Omit<PlatformConfig, 'updatedAt'>>(() => {
    const { updatedAt: _u, ...rest } = config;
    return rest;
  });
  const [newChannel, setNewChannel] = useState<PaymentChannelConfig | null>(null);
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);

  // Notifications state
  const [notifTarget, setNotifTarget] = useState<string>('ALL');
  const [notifKind, setNotifKind] = useState<NotificationKind>('info');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');

  // Access & Password state
  const [vaultUserInput, setVaultUserInput] = useState(adminVault?.username ?? 'admin');
  const [currentPassInput, setCurrentPassInput] = useState('');
  const [newPassInput, setNewPassInput] = useState('');
  const [confirmPassInput, setConfirmPassInput] = useState('');
  const [showVaultPass, setShowVaultPass] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [accessSuccess, setAccessSuccess] = useState<string | null>(null);
  const [selectedNewAdminUid, setSelectedNewAdminUid] = useState('');

  useEffect(() => {
    if (adminVault?.username) {
      setVaultUserInput(adminVault.username);
    }
  }, [adminVault?.username]);

  useEffect(() => {
    const { updatedAt: _u, ...rest } = config;
    setDraft(rest);
  }, [config]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const pendingReviews = useMemo(
    () => reviews.filter((r) => r.status === 'pending'),
    [reviews]
  );

  const visibleReviews = reviewFilter === 'pending' ? pendingReviews : reviews;

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      const st = u.accountStatus ?? 'active';
      if (userFilter !== 'all' && st !== userFilter) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.shortCode.toLowerCase().includes(q) ||
        u.referralCode.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userFilter]);

  const totalUserBalance = useMemo(
    () => users.reduce((sum, u) => sum + (Number.isFinite(u.balance) ? u.balance : 0), 0),
    [users]
  );

  const visiblePackages = useMemo(() => {
    const sorted = [...packages].sort((a, b) => a.sortOrder - b.sortOrder || a.amount - b.amount);
    if (pkgCategoryFilter === 'all') return sorted;
    return sorted.filter((p) => p.category === pkgCategoryFilter);
  }, [packages, pkgCategoryFilter]);

  const userMapByCode = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of users) map.set(u.uid, u);
    return map;
  }, [users]);

  if (!open) return null;

  const navItems: { key: AdminTab; label: string; icon: typeof ClipboardCheck; badge?: number }[] = [
    {
      key: 'reviews',
      label: bn ? 'রিভিউ' : 'Reviews',
      icon: ClipboardCheck,
      badge: pendingReviews.length || undefined,
    },
    { key: 'users', label: bn ? 'ইউজার' : 'Users', icon: Users, badge: users.length || undefined },
    { key: 'packages', label: bn ? 'প্যাকেজ' : 'Packages', icon: Package },
    { key: 'payments', label: bn ? 'পেমেন্ট মাধ্যম' : 'Payments', icon: CreditCard },
    { key: 'referrals', label: bn ? 'রেফার লেভেল' : 'Referrals', icon: Layers },
    { key: 'branding', label: bn ? 'ব্র্যান্ড ও স্লাইডার' : 'Brand & Slider', icon: Palette },
    { key: 'notifications', label: bn ? 'নোটিফিকেশন' : 'Notifications', icon: Bell },
    { key: 'access', label: bn ? 'অ্যাক্সেস ও পাসওয়ার্ড' : 'Access & Password', icon: KeyRound },
  ];

  const handleSaveDraft = async (nextDraft?: Omit<PlatformConfig, 'updatedAt'>) => {
    setBusyKey('save_config');
    try {
      await onSaveConfig(nextDraft ?? draft);
    } finally {
      setBusyKey(null);
    }
  };

  const generateReferralPreset = (count: number) => {
    const presets: Record<number, number[]> = {
      3: [5, 2, 1],
      5: [6, 3, 2, 1, 0.5],
      7: [8, 4, 2.5, 1.5, 1, 0.5, 0.5],
    };
    const rates = presets[count] ?? Array.from({ length: count }, (_, i) => Math.max(0.5, 5 - i));
    const levels: ReferralLevelConfig[] = rates.map((percent, idx) => ({
      level: idx + 1,
      label: `Level ${idx + 1}`,
      percent,
    }));
    setDraft((prev) => ({ ...prev, referralEnabled: true, referralLevels: levels }));
  };

  const moveSlide = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= draft.heroSlides.length) return;
    setDraft((prev) => {
      const next = [...prev.heroSlides];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...prev, heroSlides: next };
    });
  };

  const addSlide = () => {
    if (draft.heroSlides.length >= 6) return;
    const nextSlide: HeroSlideConfig = {
      id: createEntityId('slide'),
      headline: bn ? 'নতুন অফার ব্যানার' : 'NEW PROMO BANNER',
      sub: bn
        ? 'আজকের বিশেষ প্যাকেজ অর্ডার সম্পন্ন করে অতিরিক্ত বোনাস নিন।'
        : 'Complete today’s curated USDT order for extra rewards.',
      cta: bn ? 'বিস্তারিত দেখুন' : 'Explore Now',
      action: 'buy',
      imageUrl: '',
    };
    setDraft((prev) => ({ ...prev, heroSlides: [...prev.heroSlides, nextSlide] }));
  };

  const seedDefaultSlides = () => {
    setDraft((prev) => ({
      ...prev,
      heroSlides: [
        {
          id: 'slide_1',
          headline: 'SMART AUTOMATIC INCOME',
          sub: 'সহজেই অর্ডার সম্পন্ন করুন, প্রতিদিন নিশ্চিত পুরস্কার ও বোনাস জিতে নিন।',
          cta: 'বিস্তারিত দেখুন',
          action: 'buy',
          imageUrl: '',
        },
        {
          id: 'slide_2',
          headline: 'DAILY BONUS REWARD',
          sub: 'প্রতিদিন চেক-ইন করে ফ্রি ০.২৫ USD বোনাস সরাসরি আপনার ওয়ালেটে নিন।',
          cta: 'বোনাস নিন',
          action: 'rewards',
          imageUrl: '',
        },
        {
          id: 'slide_3',
          headline: 'INVITE & GROW TEAM',
          sub: 'আপনার রেফারেল কোড বন্ধুদের সাথে শেয়ার করে নিজস্ব MyTeam গড়ে তুলুন।',
          cta: 'টিম দেখুন',
          action: 'team',
          imageUrl: '',
        },
      ],
    }));
  };

  const totalRefPercent = roundMoney(
    draft.referralLevels.reduce((sum, l) => sum + (Number(l.percent) || 0), 0)
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Admin Control Panel"
      className="fixed inset-0 z-50 bg-[#F4F8F6] text-[#10231D] flex flex-col lg:flex-row overflow-hidden"
    >
      {/* Desktop Dark Emerald Admin Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#0D221B] text-white p-5 justify-between">
        <div>
          <div className="flex items-center gap-3 pb-4 border-b border-white/10">
            <MuktaEmblem
              size={38}
              shape="rounded"
              logoText={draft.logoText}
              logoUrl={draft.logoUrl}
              className="shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#FDE08D] uppercase tracking-wider">
                {bn ? 'অ্যাডমিন প্যানেল' : 'Admin Studio'}
              </p>
              <p className="text-[11px] text-emerald-100/75 truncate">{draft.siteName}</p>
            </div>
          </div>

          <nav className="mt-5 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`w-full flex items-center justify-between rounded-xl px-3.5 min-h-[44px] text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0F8C6C] text-white'
                      : 'text-emerald-100/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span className="font-display text-xs font-bold text-[#FDE08D] tabular-nums ml-2">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-white/10 space-y-3">
          <div className="flex items-center gap-2 text-[11px] text-emerald-100/70">
            <ShieldCheck className="h-4 w-4 text-[#FDE08D] shrink-0" />
            <span className="truncate">{adminEmail}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onLockPanel}
              className="min-h-[40px] rounded-xl bg-[#F4C553]/18 hover:bg-[#F4C553]/28 border border-[#F4C553]/35 text-xs font-bold text-[#FDE08D] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{bn ? 'লক' : 'Lock'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              {bn ? 'ফিরে যান' : 'Exit'}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="shrink-0 bg-white border-b border-[#E3EEE9] px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="h-5 w-5 text-[#0B6B53] shrink-0 lg:hidden" />
            <h2 className="text-base sm:text-lg font-extrabold text-[#10231D] truncate">
              {navItems.find((i) => i.key === tab)?.label}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onLockPanel}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#FFF6DF] hover:bg-[#FEECC1] px-3 text-xs font-bold text-[#6E4403] cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{bn ? 'লক করুন' : 'Lock'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ECF5F1] hover:bg-[#DFECE6] px-3 text-xs font-bold text-[#10231D] cursor-pointer"
            >
              <X className="h-4 w-4" />
              <span className="hidden sm:inline">{bn ? 'বন্ধ করুন' : 'Close'}</span>
            </button>
          </div>
        </header>

        {/* Mobile Horizontal Tab Strip */}
        <div className="lg:hidden shrink-0 bg-white border-b border-[#E3EEE9] px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 min-h-[38px] text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  active ? 'bg-[#0B6B53] text-white' : 'bg-[#F3F8F6] text-[#415750]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="font-display text-[11px] tabular-nums opacity-90">
                    ({item.badge})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Workspace */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-safe">
          <div className="max-w-5xl mx-auto space-y-5">
            {/* KPI Summary Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-white p-4 border border-[#E7F0EC]">
                <p className="text-[11px] font-semibold text-[#5A6E67]">
                  {bn ? 'মোট ইউজার' : 'Total Users'}
                </p>
                <p className="mt-1 font-display text-2xl font-extrabold text-[#10231D] tabular-nums">
                  {users.length}
                </p>
              </div>
              <div className="rounded-2xl bg-white p-4 border border-[#E7F0EC]">
                <p className="text-[11px] font-semibold text-[#5A6E67]">
                  {bn ? 'অপেক্ষমান রিভিউ' : 'Pending Reviews'}
                </p>
                <p className="mt-1 font-display text-2xl font-extrabold text-[#B87409] tabular-nums">
                  {pendingReviews.length}
                </p>
              </div>
              <div className="rounded-2xl bg-white p-4 border border-[#E7F0EC]">
                <p className="text-[11px] font-semibold text-[#5A6E67]">
                  {bn ? 'মোট ইউজার ব্যালেন্স' : 'Total Balances'}
                </p>
                <p className="mt-1 font-display text-xl sm:text-2xl font-extrabold text-[#0B6B53] tabular-nums">
                  ${formatUsd(totalUserBalance)}
                </p>
              </div>
              <div className="rounded-2xl bg-white p-4 border border-[#E7F0EC]">
                <p className="text-[11px] font-semibold text-[#5A6E67]">
                  {bn ? 'সক্রিয় প্যাকেজ' : 'Active Packages'}
                </p>
                <p className="mt-1 font-display text-2xl font-extrabold text-[#10231D] tabular-nums">
                  {packages.length > 0
                    ? packages.filter((p) => p.enabled).length
                    : USDT_OFFERS.length}
                </p>
              </div>
            </div>

            {/* ================= 1. REVIEWS ================= */}
            {tab === 'reviews' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  {(['pending', 'all'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setReviewFilter(f)}
                      className={`min-h-[38px] rounded-xl px-4 text-xs font-bold cursor-pointer ${
                        reviewFilter === f
                          ? 'bg-[#0B6B53] text-white'
                          : 'bg-white text-[#415750] border border-[#E3EEE9]'
                      }`}
                    >
                      {f === 'pending'
                        ? `${bn ? 'অপেক্ষমান' : 'Pending'} (${pendingReviews.length})`
                        : `${bn ? 'সব ইতিহাস' : 'All'} (${reviews.length})`}
                    </button>
                  ))}
                </div>

                {visibleReviews.length === 0 ? (
                  <div className="rounded-2xl bg-white p-10 text-center text-sm text-[#5A6E67]">
                    {bn ? 'কোনো অনুরোধ পাওয়া যায়নি।' : 'No review requests found.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {visibleReviews.map((item) => {
                      const isBusy = busyKey === item.id;
                      const u = userMapByCode.get(item.userId);
                      const kindText =
                        item.kind === 'buy_usd'
                          ? bn
                            ? 'USD কেনা'
                            : 'Buy USD'
                          : item.kind === 'deposit'
                          ? bn
                            ? 'জমা'
                            : 'Deposit'
                          : bn
                          ? 'উত্তোলন'
                          : 'Withdraw';
                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl bg-white border border-[#E3EEE9] p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#10231D]">
                                {kindText} · {item.method}
                              </p>
                              <p className="text-[11px] text-[#5A6E67] truncate tabular-nums">
                                {item.userShortCode} · {u?.email ?? item.userEmailMasked}
                              </p>
                              <p className="text-[11px] text-[#7A8F88] tabular-nums">
                                {formatTimestamp(item.createdAt, lang)}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-display text-base font-extrabold text-[#0B6B53] tabular-nums">
                                {formatUsd(item.amount)} USD
                              </p>
                              {item.bonusAmount > 0 && (
                                <p className="text-[11px] font-semibold text-[#0F8C6C] tabular-nums">
                                  +{formatUsd(item.bonusAmount)} {bn ? 'বোনাস' : 'bonus'}
                                </p>
                              )}
                              <p
                                className={`text-[11px] font-bold mt-0.5 ${
                                  item.status === 'pending'
                                    ? 'text-[#B87409]'
                                    : item.status === 'approved'
                                    ? 'text-[#0B6B53]'
                                    : 'text-[#B42318]'
                                }`}
                              >
                                {item.status}
                              </p>
                            </div>
                          </div>

                          <div className="rounded-xl bg-[#F5F9F7] px-3 py-2 text-xs space-y-1">
                            {item.senderAccount && (
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[#5A6E67]">
                                  {bn ? 'প্রেরক:' : 'Sender:'}
                                </span>
                                <span className="font-semibold text-[#10231D] truncate tabular-nums">
                                  {item.senderAccount}
                                </span>
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[#5A6E67] shrink-0">
                                {bn ? 'TxID / ঠিকানা:' : 'TxID / Dest:'}
                              </span>
                              <button
                                type="button"
                                onClick={() => onCopyText(item.reference)}
                                className="inline-flex items-center gap-1 font-bold text-[#0B6B53] truncate tabular-nums cursor-pointer"
                              >
                                <span className="truncate">{item.reference}</span>
                                <Copy className="h-3 w-3 shrink-0" />
                              </button>
                            </div>
                            {item.status === 'pending' &&
                              u?.referredBy &&
                              (item.kind === 'deposit' || item.kind === 'buy_usd') &&
                              draft.referralEnabled &&
                              draft.referralLevels.length > 0 && (
                                <p className="text-[11px] font-semibold text-[#0F8C6C] pt-0.5">
                                  {bn
                                    ? `অনুমোদনে রেফার কোড ${u.referredBy}-এ কমিশন (${draft.referralLevels.length} লেভেল পর্যন্ত) স্বয়ংক্রিয়ভাবে যুক্ত হবে।`
                                    : `Auto referral commission (up to ${draft.referralLevels.length} levels) applies for referrer ${u.referredBy}.`}
                                </p>
                              )}
                          </div>

                          {item.status === 'pending' ? (
                            <div className="space-y-2">
                              <input
                                type="text"
                                maxLength={200}
                                value={reviewNotes[item.id] ?? ''}
                                onChange={(e) =>
                                  setReviewNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                                }
                                placeholder={bn ? 'অ্যাডমিন নোট (ঐচ্ছিক)...' : 'Admin note (optional)...'}
                                className="w-full min-h-[38px] rounded-xl bg-[#F3F7F5] px-3 text-xs text-[#10231D] focus:outline-none focus:ring-2 focus:ring-[#0B6B53]/30"
                              />
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setBusyKey(item.id);
                                    try {
                                      await onResolveReview(
                                        item,
                                        'rejected',
                                        reviewNotes[item.id] ?? ''
                                      );
                                    } finally {
                                      setBusyKey(null);
                                    }
                                  }}
                                  className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-bold text-[#B42318] disabled:opacity-50 cursor-pointer"
                                >
                                  <X className="h-3.5 w-3.5" />
                                  <span>{bn ? 'রিজেক্ট' : 'Reject'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setBusyKey(item.id);
                                    try {
                                      await onResolveReview(
                                        item,
                                        'approved',
                                        reviewNotes[item.id] ?? ''
                                      );
                                    } finally {
                                      setBusyKey(null);
                                    }
                                  }}
                                  className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-[#0B6B53] hover:bg-[#085743] text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>{bn ? 'অনুমোদন' : 'Approve'}</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            item.adminNote && (
                              <p className="text-[11px] text-[#5A6E67]">Note: {item.adminNote}</p>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ================= 2. ALL USERS ================= */}
            {tab === 'users' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="h-4 w-4 text-[#6B8078] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder={
                        bn
                          ? 'ইমেইল, নাম, আইডি বা রেফার কোড খুঁজুন...'
                          : 'Search email, name, ID, or referral code...'
                      }
                      className="w-full min-h-[44px] rounded-xl bg-white border border-[#E3EEE9] pl-10 pr-4 text-sm focus:outline-none focus:border-[#0B6B53]"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(['all', 'active', 'suspended'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setUserFilter(st)}
                        className={`min-h-[44px] rounded-xl px-3.5 text-xs font-bold cursor-pointer ${
                          userFilter === st
                            ? 'bg-[#0B6B53] text-white'
                            : 'bg-white text-[#415750] border border-[#E3EEE9]'
                        }`}
                      >
                        {st === 'all'
                          ? bn
                            ? 'সব'
                            : 'All'
                          : st === 'active'
                          ? bn
                            ? 'সক্রিয়'
                            : 'Active'
                          : bn
                          ? 'সাসপেন্ড'
                          : 'Suspended'}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredUsers.length === 0 ? (
                  <div className="rounded-2xl bg-white p-10 text-center text-sm text-[#5A6E67]">
                    {bn ? 'কোনো ইউজার পাওয়া যায়নি।' : 'No users match your filter.'}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredUsers.map((u) => {
                      const suspended = u.accountStatus === 'suspended';
                      const expanded = adjustUid === u.uid;
                      return (
                        <div
                          key={u.uid}
                          className="rounded-2xl bg-white border border-[#E3EEE9] p-4 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-sm font-bold text-[#10231D] truncate">
                                  {u.displayName}
                                </p>
                                <span className="font-display text-[11px] font-bold text-[#0B6B53] tabular-nums">
                                  {u.shortCode}
                                </span>
                                {u.emailVerified === false ? (
                                  <span className="text-[11px] font-bold text-[#B45309]">
                                    • {bn ? 'ইমেইল অপেক্ষমান' : 'Unverified'}
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-semibold text-[#0B6B53]">
                                    • {bn ? 'ভেরিফাইড' : 'Verified'}
                                  </span>
                                )}
                                {suspended && (
                                  <span className="text-[11px] font-bold text-[#B42318]">
                                    • {bn ? 'সাসপেন্ডেড' : 'Suspended'}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#5A6E67] break-all">{u.email}</p>
                              <p className="mt-1 text-[11px] text-[#748A82] tabular-nums">
                                {bn ? 'জমা' : 'Dep'}: ${formatUsd(u.totalDeposit)} ·{' '}
                                {bn ? 'উত্তোলন' : 'Wd'}: ${formatUsd(u.totalWithdraw)} ·{' '}
                                {bn ? 'আয়' : 'Inc'}: ${formatUsd(u.totalIncome)}
                                {u.referredBy ? ` · Ref: ${u.referredBy}` : ''}
                              </p>
                            </div>

                            <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2 shrink-0">
                              <p className="font-display text-lg font-extrabold text-[#0B6B53] tabular-nums">
                                ${formatUsd(u.balance)}
                              </p>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {u.emailVerified === false && (
                                  <button
                                    type="button"
                                    disabled={busyKey === `ver_${u.uid}`}
                                    onClick={async () => {
                                      setBusyKey(`ver_${u.uid}`);
                                      try {
                                        await onVerifyUserEmail(u.uid);
                                      } finally {
                                        setBusyKey(null);
                                      }
                                    }}
                                    className="min-h-[34px] rounded-lg bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FDE68A] px-2.5 text-[11px] font-bold text-[#92400E] cursor-pointer disabled:opacity-50"
                                  >
                                    {bn ? 'ইমেইল ভেরিফাই' : 'Verify Email'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAdjustUid(expanded ? null : u.uid);
                                    setAdjustAmount('');
                                    setAdjustReason('');
                                  }}
                                  className="min-h-[34px] rounded-lg bg-[#ECF5F1] hover:bg-[#DFECE6] px-2.5 text-[11px] font-bold text-[#0B6B53] cursor-pointer"
                                >
                                  {bn ? 'ব্যালেন্স এডিট' : 'Balance'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setNotifTarget(u.uid);
                                    setTab('notifications');
                                  }}
                                  aria-label="Notify user"
                                  className="flex h-[34px] w-[34px] items-center justify-center rounded-lg bg-[#F3F8F6] hover:bg-[#E4EFEA] text-[#10231D] cursor-pointer"
                                >
                                  <Bell className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busyKey === `st_${u.uid}`}
                                  onClick={async () => {
                                    setBusyKey(`st_${u.uid}`);
                                    try {
                                      await onSetUserStatus(
                                        u.uid,
                                        suspended ? 'active' : 'suspended'
                                      );
                                    } finally {
                                      setBusyKey(null);
                                    }
                                  }}
                                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold cursor-pointer ${
                                    suspended
                                      ? 'bg-[#ECFDF5] text-[#065F46]'
                                      : 'bg-[#FEF2F2] text-[#B42318]'
                                  }`}
                                >
                                  {suspended ? (
                                    <>
                                      <UserCheck className="h-3.5 w-3.5" />
                                      <span>{bn ? 'সক্রিয়' : 'Unban'}</span>
                                    </>
                                  ) : (
                                    <>
                                      <UserX className="h-3.5 w-3.5" />
                                      <span>{bn ? 'ব্লক' : 'Suspend'}</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>

                          {expanded && (
                            <div className="rounded-xl bg-[#F5F9F7] p-3.5 space-y-2.5 border border-[#E2ECE8]">
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => setAdjustDir('credit')}
                                  className={`min-h-[36px] rounded-lg text-xs font-bold cursor-pointer ${
                                    adjustDir === 'credit'
                                      ? 'bg-[#0B6B53] text-white'
                                      : 'bg-white text-[#415750]'
                                  }`}
                                >
                                  + {bn ? 'টাকা যোগ করুন' : 'Credit Balance'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setAdjustDir('debit')}
                                  className={`min-h-[36px] rounded-lg text-xs font-bold cursor-pointer ${
                                    adjustDir === 'debit'
                                      ? 'bg-[#B42318] text-white'
                                      : 'bg-white text-[#415750]'
                                  }`}
                                >
                                  − {bn ? 'টাকা কাটুন' : 'Debit Balance'}
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <input
                                  type="number"
                                  min={0.01}
                                  step="0.01"
                                  value={adjustAmount}
                                  onChange={(e) => setAdjustAmount(e.target.value)}
                                  placeholder={bn ? 'পরিমাণ (USD)' : 'Amount (USD)'}
                                  className="min-h-[40px] rounded-lg bg-white px-3 text-xs font-bold tabular-nums border border-[#DCE7E2]"
                                />
                                <input
                                  type="text"
                                  maxLength={80}
                                  value={adjustReason}
                                  onChange={(e) => setAdjustReason(e.target.value)}
                                  placeholder={bn ? 'কারণ (ঐচ্ছিক)' : 'Reason (optional)'}
                                  className="min-h-[40px] rounded-lg bg-white px-3 text-xs border border-[#DCE7E2] sm:col-span-2"
                                />
                              </div>
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setAdjustUid(null)}
                                  className="min-h-[36px] rounded-lg px-3 text-xs font-semibold text-[#5A6E67] cursor-pointer"
                                >
                                  {bn ? 'বাতিল' : 'Cancel'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyKey === `adj_${u.uid}` || Number(adjustAmount) <= 0}
                                  onClick={async () => {
                                    setBusyKey(`adj_${u.uid}`);
                                    try {
                                      await onAdjustUserBalance(
                                        u,
                                        adjustDir,
                                        Number(adjustAmount),
                                        adjustReason
                                      );
                                      setAdjustUid(null);
                                    } finally {
                                      setBusyKey(null);
                                    }
                                  }}
                                  className="min-h-[36px] rounded-lg bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-50 px-4 text-xs font-bold text-white cursor-pointer"
                                >
                                  {bn ? 'আপডেট করুন' : 'Apply'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ================= 3. PACKAGES / PLANS ================= */}
            {tab === 'packages' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1.5">
                    {(['all', 'usdt_task', 'usdt'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setPkgCategoryFilter(cat)}
                        className={`min-h-[38px] rounded-xl px-3.5 text-xs font-bold cursor-pointer ${
                          pkgCategoryFilter === cat
                            ? 'bg-[#0B6B53] text-white'
                            : 'bg-white text-[#415750] border border-[#E3EEE9]'
                        }`}
                      >
                        {cat === 'all'
                          ? bn
                            ? 'সব'
                            : 'All'
                          : cat === 'usdt_task'
                          ? 'USDT Task'
                          : 'USDT'}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    {packages.length === 0 && (
                      <button
                        type="button"
                        disabled={busyKey === 'seed_pkgs'}
                        onClick={async () => {
                          setBusyKey('seed_pkgs');
                          try {
                            await onSeedDefaultPackages();
                          } finally {
                            setBusyKey(null);
                          }
                        }}
                        className="min-h-[40px] rounded-xl bg-[#ECF5F1] hover:bg-[#DFECE6] px-3.5 text-xs font-bold text-[#0B6B53] cursor-pointer"
                      >
                        {bn ? 'ডিফল্ট প্যাকেজ লোড করুন' : 'Load Default Packages'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingPkg(emptyPackageDraft(packages.length + 1))}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0B6B53] hover:bg-[#085743] px-4 text-xs font-bold text-white cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{bn ? 'নতুন প্যাকেজ' : 'Add Package'}</span>
                    </button>
                  </div>
                </div>

                {editingPkg && (
                  <div className="rounded-2xl bg-white border-2 border-[#0B6B53] p-4 sm:p-5 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-extrabold text-[#10231D]">
                        {editingPkg.id
                          ? bn
                            ? 'প্যাকেজ সম্পাদনা'
                            : 'Edit Package'
                          : bn
                          ? 'নতুন প্যাকেজ তৈরি'
                          : 'Create Package'}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setEditingPkg(null)}
                        className="text-xs font-semibold text-[#5A6E67] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-[#415750] mb-1">
                          {bn ? 'বিভাগ' : 'Category'}
                        </label>
                        <select
                          value={editingPkg.category}
                          onChange={(e) =>
                            setEditingPkg({
                              ...editingPkg,
                              category: e.target.value as OrderCategory,
                            })
                          }
                          className="w-full min-h-[42px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-semibold"
                        >
                          <option value="usdt_task">USDT Task</option>
                          <option value="usdt">USDT</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#415750] mb-1">
                          {bn ? 'প্রোভাইডার' : 'Provider'}
                        </label>
                        <select
                          value={editingPkg.provider}
                          onChange={(e) =>
                            setEditingPkg({
                              ...editingPkg,
                              provider: e.target.value as 'Binance' | 'OKX' | 'Bybit',
                              verifiedMerchant: e.target.value,
                            })
                          }
                          className="w-full min-h-[42px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-semibold"
                        >
                          <option value="Binance">Binance</option>
                          <option value="OKX">OKX</option>
                          <option value="Bybit">Bybit</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#415750] mb-1">
                          {bn ? 'পরিমাণ (USDT)' : 'Amount (USDT)'}
                        </label>
                        <input
                          type="number"
                          min={0.5}
                          step="0.5"
                          value={editingPkg.amount}
                          onChange={(e) => {
                            const amount = Number(e.target.value) || 0;
                            const profit = roundMoney((amount * editingPkg.rewardRate) / 100);
                            setEditingPkg({
                              ...editingPkg,
                              amount,
                              profit,
                              rangeKey: deriveRangeKey(amount),
                            });
                          }}
                          className="w-full min-h-[42px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#415750] mb-1">
                          {bn ? 'রেঞ্জ' : 'Range'}
                        </label>
                        <select
                          value={editingPkg.rangeKey}
                          onChange={(e) =>
                            setEditingPkg({
                              ...editingPkg,
                              rangeKey: e.target.value as OrderRangeKey,
                            })
                          }
                          className="w-full min-h-[42px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-semibold"
                        >
                          {ORDER_RANGES.map((r) => (
                            <option key={r.key} value={r.key}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#415750] mb-1">
                          {bn ? 'মুনাফার হার (%)' : 'Reward Rate (%)'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={200}
                          step="0.01"
                          value={editingPkg.rewardRate}
                          onChange={(e) => {
                            const rewardRate = Number(e.target.value) || 0;
                            setEditingPkg({
                              ...editingPkg,
                              rewardRate,
                              profit: roundMoney((editingPkg.amount * rewardRate) / 100),
                            });
                          }}
                          className="w-full min-h-[42px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#415750] mb-1">
                          {bn ? 'মুনাফা (USDT)' : 'Profit (USDT)'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={editingPkg.profit}
                          onChange={(e) => {
                            const profit = Number(e.target.value) || 0;
                            const rewardRate =
                              editingPkg.amount > 0
                                ? roundMoney((profit / editingPkg.amount) * 100)
                                : 0;
                            setEditingPkg({ ...editingPkg, profit, rewardRate });
                          }}
                          className="w-full min-h-[42px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#415750] mb-1">
                          {bn ? 'সময় (মিনিট)' : 'Time (mins)'}
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={editingPkg.settlementMins}
                          onChange={(e) =>
                            setEditingPkg({
                              ...editingPkg,
                              settlementMins: Math.max(1, Number(e.target.value) || 15),
                            })
                          }
                          className="w-full min-h-[42px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#415750] mb-1">
                          {bn ? 'ক্রম (Order)' : 'Sort Order'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={editingPkg.sortOrder}
                          onChange={(e) =>
                            setEditingPkg({
                              ...editingPkg,
                              sortOrder: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full min-h-[42px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-bold tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <input
                        type="text"
                        maxLength={60}
                        value={editingPkg.verifiedMerchant}
                        onChange={(e) =>
                          setEditingPkg({ ...editingPkg, verifiedMerchant: e.target.value })
                        }
                        placeholder={bn ? 'মার্চেন্ট / প্ল্যানের নাম' : 'Merchant / Plan label'}
                        className="flex-1 min-h-[42px] rounded-xl bg-[#F3F7F5] px-3.5 text-xs font-medium"
                      />
                      <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingPkg.enabled}
                          onChange={(e) =>
                            setEditingPkg({ ...editingPkg, enabled: e.target.checked })
                          }
                          className="h-4 w-4 accent-[#0B6B53]"
                        />
                        <span>{bn ? 'সক্রিয়' : 'Enabled'}</span>
                      </label>
                      <button
                        type="button"
                        disabled={busyKey === 'save_pkg' || editingPkg.amount <= 0}
                        onClick={async () => {
                          setBusyKey('save_pkg');
                          try {
                            await onSavePackage(editingPkg);
                            setEditingPkg(null);
                          } finally {
                            setBusyKey(null);
                          }
                        }}
                        className="min-h-[42px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] px-5 text-xs font-bold text-white cursor-pointer"
                      >
                        {bn ? 'সংরক্ষণ করুন' : 'Save Package'}
                      </button>
                    </div>
                  </div>
                )}

                {packages.length === 0 ? (
                  <div className="rounded-2xl bg-white p-8 text-center space-y-2 border border-[#E3EEE9]">
                    <p className="text-sm font-bold text-[#10231D]">
                      {bn
                        ? 'বর্তমানে বিল্ট-ইন ডিফল্ট প্যাকেজ দেখানো হচ্ছে।'
                        : 'Built-in default packages are currently displayed.'}
                    </p>
                    <p className="text-xs text-[#5A6E67]">
                      {bn
                        ? 'যেকোনো প্যাকেজ এডিট বা মুছতে উপরের "ডিফল্ট প্যাকেজ লোড করুন" বা "+ নতুন প্যাকেজ" চাপুন।'
                        : 'Click "Load Default Packages" or "Add Package" above to customize live packages.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {visiblePackages.map((pkg) => (
                      <div
                        key={pkg.id}
                        className={`rounded-2xl bg-white border p-4 flex items-center justify-between gap-3 ${
                          pkg.enabled ? 'border-[#E3EEE9]' : 'border-[#E5E7EB] opacity-60'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-display text-base font-extrabold text-[#10231D] tabular-nums">
                            {formatUsd(pkg.amount)} USDT{' '}
                            <span className="text-xs font-bold text-[#0F8C6C]">
                              +{formatUsd(pkg.profit)} ({formatUsd(pkg.rewardRate)}%)
                            </span>
                          </p>
                          <p className="text-[11px] text-[#5A6E67] truncate">
                            {pkg.category === 'usdt_task' ? 'USDT Task' : 'USDT'} · {pkg.rangeKey} ·{' '}
                            {pkg.verifiedMerchant}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              void onSavePackage({ ...pkg, enabled: !pkg.enabled })
                            }
                            className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-bold cursor-pointer ${
                              pkg.enabled
                                ? 'bg-[#ECF5F1] text-[#0B6B53]'
                                : 'bg-[#F3F4F6] text-[#6B7280]'
                            }`}
                          >
                            {pkg.enabled ? (bn ? 'চালু' : 'On') : bn ? 'বন্ধ' : 'Off'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPkg(pkg)}
                            aria-label="Edit"
                            className="flex h-[34px] w-[34px] items-center justify-center rounded-lg bg-[#F3F8F6] text-[#10231D] cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `del_${pkg.id}`}
                            onClick={async () => {
                              setBusyKey(`del_${pkg.id}`);
                              try {
                                await onDeletePackage(pkg.id);
                              } finally {
                                setBusyKey(null);
                              }
                            }}
                            aria-label="Delete"
                            className="flex h-[34px] w-[34px] items-center justify-center rounded-lg bg-[#FEF2F2] text-[#B42318] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ================= 4. MANUAL PAYMENT METHODS & RATES ================= */}
            {tab === 'payments' && (
              <div className="space-y-5">
                {/* Global Rates & Limits */}
                <section className="rounded-2xl bg-white border border-[#E3EEE9] p-4 sm:p-5 space-y-3.5">
                  <h3 className="text-sm font-extrabold text-[#10231D]">
                    {bn ? 'গ্লোবাল রেট ও সীমা' : 'Global Rates & Limits'}
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-[#415750] mb-1">
                        {bn ? 'USDT রেট (BDT)' : 'USDT Rate'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={10000}
                        step="0.1"
                        value={draft.usdtRate || ''}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, usdtRate: Number(e.target.value) || 0 }))
                        }
                        placeholder="0"
                        className="w-full min-h-[42px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#415750] mb-1">
                        {bn ? 'বোনাস হার (%)' : 'Bonus Rate (%)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        value={draft.defaultBonusRate || ''}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            defaultBonusRate: Number(e.target.value) || 0,
                          }))
                        }
                        placeholder="0.00"
                        className="w-full min-h-[42px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#415750] mb-1">
                        {bn ? 'সর্বনিম্ন জমা ($)' : 'Min Deposit ($)'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={draft.minDeposit}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            minDeposit: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="w-full min-h-[42px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#415750] mb-1">
                        {bn ? 'সর্বনিম্ন উত্তোলন ($)' : 'Min Withdraw ($)'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={draft.minWithdraw}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            minWithdraw: Math.max(1, Number(e.target.value) || 5),
                          }))
                        }
                        className="w-full min-h-[42px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#415750] mb-1">
                        {bn ? 'অর্ডার সময় (মি.)' : 'Order Timer (m)'}
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={120}
                        value={draft.orderExpiryMinutes}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            orderExpiryMinutes: Math.max(5, Number(e.target.value) || 15),
                          }))
                        }
                        className="w-full min-h-[42px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-bold tabular-nums"
                      />
                    </div>
                  </div>
                </section>

                {/* Manual Deposit / Withdraw / Buy Channels */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#10231D]">
                        {bn
                          ? 'ম্যানুয়াল জমা, উত্তোলন ও পেমেন্ট মাধ্যম'
                          : 'Manual Deposit, Withdraw & Buy Methods'}
                      </h3>
                      <p className="text-xs text-[#5A6E67]">
                        {bn
                          ? 'bKash, Nagad, Binance Pay, USDT TRC20 বা যেকোনো নতুন মাধ্যম যোগ ও কাস্টমাইজ করুন।'
                          : 'Add, customize, enable, or disable any deposit, withdraw, or buy channel.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNewChannel(emptyChannelDraft())}
                      className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#0B6B53] hover:bg-[#085743] px-3.5 text-xs font-bold text-white cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{bn ? 'নতুন মাধ্যম' : 'Add Method'}</span>
                    </button>
                  </div>

                  {newChannel && (
                    <div className="rounded-2xl bg-white border-2 border-[#0B6B53] p-4 space-y-3">
                      <p className="text-xs font-extrabold text-[#0B6B53]">
                        {bn ? 'নতুন পেমেন্ট মাধ্যম যোগ করুন' : 'New Payment Method'}
                      </p>
                      <ChannelEditorFields
                        channel={newChannel}
                        bn={bn}
                        onChange={setNewChannel}
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setNewChannel(null)}
                          className="min-h-[38px] rounded-xl px-3.5 text-xs font-semibold text-[#5A6E67] cursor-pointer"
                        >
                          {bn ? 'বাতিল' : 'Cancel'}
                        </button>
                        <button
                          type="button"
                          disabled={!newChannel.name.trim()}
                          onClick={() => {
                            const updated: Omit<PlatformConfig, 'updatedAt'> = {
                              ...draft,
                              paymentMethodsConfig: [
                                ...draft.paymentMethodsConfig,
                                { ...newChannel, name: newChannel.name.trim() },
                              ],
                            };
                            setDraft(updated);
                            setNewChannel(null);
                            void handleSaveDraft(updated);
                          }}
                          className="min-h-[38px] rounded-xl bg-[#0B6B53] disabled:opacity-50 px-4 text-xs font-bold text-white cursor-pointer"
                        >
                          {bn ? 'যোগ ও সংরক্ষণ করুন' : 'Add & Save'}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {draft.paymentMethodsConfig.map((ch, idx) => {
                      const isEditing = editingChannelId === ch.id;
                      return (
                        <div
                          key={ch.id}
                          className={`rounded-2xl bg-white border p-4 space-y-3 ${
                            ch.enabled ? 'border-[#E3EEE9]' : 'border-[#E5E7EB] opacity-65'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-sm font-extrabold text-[#10231D]">{ch.name}</p>
                              <p className="text-xs font-semibold text-[#0B6B53] break-all tabular-nums">
                                {ch.accountAddress || (bn ? 'ঠিকানা সেট নেই' : 'No address set')}
                              </p>
                              <p className="mt-1 text-[11px] text-[#5A6E67]">
                                {ch.allowDeposit ? (bn ? '✓ জমা  ' : '✓ Deposit  ') : ''}
                                {ch.allowWithdraw ? (bn ? '✓ উত্তোলন  ' : '✓ Withdraw  ') : ''}
                                {ch.allowBuy ? (bn ? '✓ USD কেনা  ' : '✓ Buy USDT  ') : ''}
                                · Min ${formatUsd(ch.minAmount)}
                                {ch.feePercent > 0 ? ` · Fee ${ch.feePercent}%` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  const nextList = draft.paymentMethodsConfig.map((m, i) =>
                                    i === idx ? { ...m, enabled: !m.enabled } : m
                                  );
                                  setDraft((p) => ({ ...p, paymentMethodsConfig: nextList }));
                                }}
                                className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-bold cursor-pointer ${
                                  ch.enabled
                                    ? 'bg-[#ECF5F1] text-[#0B6B53]'
                                    : 'bg-[#F3F4F6] text-[#6B7280]'
                                }`}
                              >
                                {ch.enabled ? (bn ? 'চালু' : 'On') : bn ? 'বন্ধ' : 'Off'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingChannelId(isEditing ? null : ch.id)}
                                aria-label="Edit method"
                                className="flex h-[34px] w-[34px] items-center justify-center rounded-lg bg-[#F3F8F6] text-[#10231D] cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={draft.paymentMethodsConfig.length <= 1}
                                onClick={() => {
                                  const nextList = draft.paymentMethodsConfig.filter(
                                    (_, i) => i !== idx
                                  );
                                  setDraft((p) => ({ ...p, paymentMethodsConfig: nextList }));
                                }}
                                aria-label="Delete method"
                                className="flex h-[34px] w-[34px] items-center justify-center rounded-lg bg-[#FEF2F2] text-[#B42318] disabled:opacity-35 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {isEditing && (
                            <div className="border-t border-[#EEF4F1] pt-3">
                              <ChannelEditorFields
                                channel={ch}
                                bn={bn}
                                onChange={(updatedCh) => {
                                  const nextList = draft.paymentMethodsConfig.map((m, i) =>
                                    i === idx ? updatedCh : m
                                  );
                                  setDraft((p) => ({ ...p, paymentMethodsConfig: nextList }));
                                }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>

                <button
                  type="button"
                  disabled={busyKey === 'save_config'}
                  onClick={() => void handleSaveDraft()}
                  className="w-full min-h-[48px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-60 text-sm font-bold text-white cursor-pointer"
                >
                  {busyKey === 'save_config'
                    ? bn
                      ? 'সংরক্ষণ হচ্ছে...'
                      : 'Saving...'
                    : bn
                    ? 'সব রেট ও পেমেন্ট মাধ্যম সংরক্ষণ করুন'
                    : 'Save All Rates & Payment Methods'}
                </button>
              </div>
            )}

            {/* ================= 5. REFERRAL COMMISSION LEVELS ================= */}
            {tab === 'referrals' && (
              <div className="rounded-2xl bg-white border border-[#E3EEE9] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#10231D]">
                      {bn
                        ? 'রেফারেল কমিশন লেভেল জেনারেটর'
                        : 'Referral Commission Level Generator'}
                    </h3>
                    <p className="text-xs text-[#5A6E67] mt-0.5">
                      {bn
                        ? 'কোনো ইউজারের জমা বা USD অর্ডার অনুমোদন হলে নিচের লেভেল অনুযায়ী আপলাইনে কমিশন স্বয়ংক্রিয়ভাবে যুক্ত হবে।'
                        : 'Commissions auto-credit up the referral chain whenever a deposit or USD order is approved.'}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.referralEnabled}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, referralEnabled: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#0B6B53]"
                    />
                    <span>{draft.referralEnabled ? (bn ? 'চালু' : 'Enabled') : bn ? 'বন্ধ' : 'Off'}</span>
                  </label>
                </div>

                {/* Quick Preset Generator */}
                <div className="flex flex-wrap items-center gap-2 border-y border-[#EEF4F1] py-3">
                  <span className="text-xs font-semibold text-[#5A6E67]">
                    {bn ? 'দ্রুত জেনারেট:' : 'Quick generate:'}
                  </span>
                  {[3, 5, 7].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => generateReferralPreset(cnt)}
                      className="min-h-[34px] rounded-lg bg-[#ECF5F1] hover:bg-[#DFECE6] px-3 text-xs font-bold text-[#0B6B53] cursor-pointer"
                    >
                      {cnt} {bn ? 'লেভেল' : 'Levels'}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={draft.referralLevels.length >= 10}
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        referralLevels: [
                          ...p.referralLevels,
                          {
                            level: p.referralLevels.length + 1,
                            label: `Level ${p.referralLevels.length + 1}`,
                            percent: 1,
                          },
                        ],
                      }))
                    }
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#0B6B53] disabled:opacity-40 px-3 text-xs font-bold text-white cursor-pointer ml-auto"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{bn ? 'লেভেল যোগ' : 'Add Level'}</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {draft.referralLevels.map((lvl, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2.5 rounded-xl bg-[#F5F9F7] p-3"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0B6B53] text-xs font-extrabold text-white tabular-nums">
                        L{idx + 1}
                      </span>
                      <input
                        type="text"
                        maxLength={40}
                        value={lvl.label}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            referralLevels: p.referralLevels.map((item, i) =>
                              i === idx ? { ...item, label: e.target.value } : item
                            ),
                          }))
                        }
                        className="flex-1 min-h-[40px] rounded-lg bg-white px-3 text-xs font-semibold border border-[#DCE7E2]"
                      />
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="number"
                          min={0}
                          max={50}
                          step="0.1"
                          value={lvl.percent}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              referralLevels: p.referralLevels.map((item, i) =>
                                i === idx
                                  ? { ...item, percent: Math.max(0, Number(e.target.value) || 0) }
                                  : item
                              ),
                            }))
                          }
                          className="w-20 min-h-[40px] rounded-lg bg-white px-2.5 text-xs font-bold text-right tabular-nums border border-[#DCE7E2]"
                        />
                        <span className="text-xs font-bold text-[#415750]">%</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            referralLevels: p.referralLevels
                              .filter((_, i) => i !== idx)
                              .map((item, newIdx) => ({ ...item, level: newIdx + 1 })),
                          }))
                        }
                        aria-label="Remove level"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#B42318] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between rounded-xl bg-[#ECF5F1] px-4 py-3 text-xs font-bold text-[#0B6B53]">
                  <span>{bn ? 'মোট কমিশন পেআউট হার' : 'Total Commission Payout'}</span>
                  <span className="font-display text-sm tabular-nums">{totalRefPercent}%</span>
                </div>

                <button
                  type="button"
                  disabled={busyKey === 'save_config'}
                  onClick={() => void handleSaveDraft()}
                  className="w-full min-h-[48px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-60 text-sm font-bold text-white cursor-pointer"
                >
                  {bn ? 'রেফারেল সেটিংস সংরক্ষণ করুন' : 'Save Referral Settings'}
                </button>
              </div>
            )}

            {/* ================= 6. BRANDING, LOGO, ANNOUNCEMENT & SLIDER ================= */}
            {tab === 'branding' && (
              <div className="space-y-5">
                <section className="rounded-2xl bg-white border border-[#E3EEE9] p-4 sm:p-5 space-y-4">
                  <div className="flex items-center gap-3.5 rounded-xl bg-[#0B6B53] p-4 text-white">
                    <MuktaEmblem
                      size={50}
                      shape="rounded"
                      logoText={draft.logoText}
                      logoUrl={draft.logoUrl}
                      className="shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] text-emerald-100/80">
                        {bn ? 'লাইভ প্রিভিউ' : 'Live Brand Preview'}
                      </p>
                      <p className="font-display text-lg font-extrabold truncate">
                        {draft.siteName || 'International Earning Pay'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-[#415750] mb-1">
                        {bn ? 'সাইটের নাম' : 'Site Name'}
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={draft.siteName}
                        onChange={(e) => setDraft((p) => ({ ...p, siteName: e.target.value }))}
                        className="w-full min-h-[44px] rounded-xl bg-[#F3F7F5] px-3.5 text-sm font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#415750] mb-1">
                        {bn ? 'লোগো অক্ষর (১-৪)' : 'Logo Monogram (1-4)'}
                      </label>
                      <input
                        type="text"
                        maxLength={4}
                        value={draft.logoText}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, logoText: e.target.value.toUpperCase() }))
                        }
                        className="w-full min-h-[44px] rounded-xl bg-[#F3F7F5] px-3.5 text-sm font-extrabold uppercase tracking-wider"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-[#415750] mb-1">
                        {bn ? 'লোগো ইমেজ লিংক (https:// ঐচ্ছিক)' : 'Logo Image URL (https:// optional)'}
                      </label>
                      <input
                        type="url"
                        maxLength={500}
                        value={draft.logoUrl}
                        onChange={(e) => setDraft((p) => ({ ...p, logoUrl: e.target.value }))}
                        placeholder="https://example.com/logo.png"
                        className="w-full min-h-[44px] rounded-xl bg-[#F3F7F5] px-3.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#415750] mb-1">
                        {bn
                          ? 'টেলিগ্রাম / হোয়াটসঅ্যাপ সাপোর্ট লিংক (https://)'
                          : 'External Support Link (https://)'}
                      </label>
                      <input
                        type="url"
                        maxLength={500}
                        value={draft.supportUrl}
                        onChange={(e) => setDraft((p) => ({ ...p, supportUrl: e.target.value }))}
                        placeholder="https://t.me/your_support"
                        className="w-full min-h-[44px] rounded-xl bg-[#F3F7F5] px-3.5 text-xs"
                      />
                    </div>
                  </div>

                  {/* Announcement strip */}
                  <div className="border-t border-[#EEF4F1] pt-3.5 space-y-2">
                    <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.announcementEnabled}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, announcementEnabled: e.target.checked }))
                        }
                        className="h-4 w-4 accent-[#0B6B53]"
                      />
                      <span>{bn ? 'হোম পেজে নোটিশ / অ্যানাউন্সমেন্ট ব্যানার দেখান' : 'Show Home Announcement Banner'}</span>
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={draft.announcementText}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, announcementText: e.target.value }))
                      }
                      placeholder={
                        bn
                          ? 'যেমন: সকাল ১০টা থেকে রাত ১২টা পর্যন্ত দ্রুত পেমেন্ট যাচাই করা হয়।'
                          : 'e.g. Fast verification runs daily from 10 AM to midnight.'
                      }
                      className="w-full min-h-[42px] rounded-xl bg-[#F3F7F5] px-3.5 text-xs"
                    />
                  </div>

                  {/* Maintenance mode */}
                  <div className="border-t border-[#EEF4F1] pt-3.5 space-y-2">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-[#991B1B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.maintenanceMode}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, maintenanceMode: e.target.checked }))
                        }
                        className="h-4 w-4 accent-[#B42318]"
                      />
                      <span>
                        {bn
                          ? 'মেইনটেন্যান্স মোড (অ্যাডমিন ছাড়া অন্য ইউজাররা প্রবেশ করতে পারবে না)'
                          : 'Maintenance Mode (blocks non-admin access)'}
                      </span>
                    </label>
                    {draft.maintenanceMode && (
                      <input
                        type="text"
                        maxLength={300}
                        value={draft.maintenanceMessage}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, maintenanceMessage: e.target.value }))
                        }
                        placeholder={
                          bn
                            ? 'সার্ভার আপডেট চলছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
                            : 'System update in progress. Please check back shortly.'
                        }
                        className="w-full min-h-[42px] rounded-xl bg-[#FEF2F2] px-3.5 text-xs"
                      />
                    )}
                  </div>
                </section>

                {/* Hero Slider Editor */}
                <section className="rounded-2xl bg-white border border-[#E3EEE9] p-4 sm:p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-[#10231D]">
                      {bn ? 'হোম স্লাইডার / ব্যানার ম্যানেজার' : 'Home Slider Manager'} (
                      {draft.heroSlides.length}/6)
                    </h3>
                    <div className="flex items-center gap-2">
                      {draft.heroSlides.length === 0 && (
                        <button
                          type="button"
                          onClick={seedDefaultSlides}
                          className="min-h-[36px] rounded-xl bg-[#ECF5F1] px-3 text-xs font-bold text-[#0B6B53] cursor-pointer"
                        >
                          {bn ? 'ডিফল্ট স্লাইড লোড' : 'Load Defaults'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={draft.heroSlides.length >= 6}
                        onClick={addSlide}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#0B6B53] disabled:opacity-40 px-3 text-xs font-bold text-white cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{bn ? 'নতুন স্লাইড' : 'Add Slide'}</span>
                      </button>
                    </div>
                  </div>

                  {draft.heroSlides.length === 0 ? (
                    <p className="text-xs text-[#5A6E67] py-4 text-center">
                      {bn
                        ? 'বর্তমানে ডিফল্ট স্লাইডার চালু আছে। কাস্টমাইজ করতে "ডিফল্ট স্লাইড লোড" বা "+ নতুন স্লাইড" চাপুন।'
                        : 'Default slides are active. Click "Load Defaults" or "Add Slide" to customize.'}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {draft.heroSlides.map((slide, idx) => (
                        <div
                          key={slide.id}
                          className="rounded-xl bg-[#F5F9F7] border border-[#E2ECE8] p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold text-[#0B6B53]">
                              {bn ? `স্লাইড #${idx + 1}` : `Slide #${idx + 1}`}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveSlide(idx, -1)}
                                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#10231D] disabled:opacity-35 cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === draft.heroSlides.length - 1}
                                onClick={() => moveSlide(idx, 1)}
                                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#10231D] disabled:opacity-35 cursor-pointer"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft((p) => ({
                                    ...p,
                                    heroSlides: p.heroSlides.filter((_, i) => i !== idx),
                                  }))
                                }
                                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#B42318] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              maxLength={80}
                              value={slide.headline}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  heroSlides: p.heroSlides.map((s, i) =>
                                    i === idx ? { ...s, headline: e.target.value } : s
                                  ),
                                }))
                              }
                              placeholder={bn ? 'শিরোনাম' : 'Headline'}
                              className="min-h-[40px] rounded-lg bg-white px-3 text-xs font-bold border border-[#DCE7E2]"
                            />
                            <input
                              type="text"
                              maxLength={40}
                              value={slide.cta}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  heroSlides: p.heroSlides.map((s, i) =>
                                    i === idx ? { ...s, cta: e.target.value } : s
                                  ),
                                }))
                              }
                              placeholder={bn ? 'বাটন টেক্সট' : 'Button text'}
                              className="min-h-[40px] rounded-lg bg-white px-3 text-xs border border-[#DCE7E2]"
                            />
                            <input
                              type="text"
                              maxLength={200}
                              value={slide.sub}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  heroSlides: p.heroSlides.map((s, i) =>
                                    i === idx ? { ...s, sub: e.target.value } : s
                                  ),
                                }))
                              }
                              placeholder={bn ? 'বিবরণ' : 'Subtitle'}
                              className="min-h-[40px] rounded-lg bg-white px-3 text-xs border border-[#DCE7E2] sm:col-span-2"
                            />
                            <select
                              value={slide.action}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  heroSlides: p.heroSlides.map((s, i) =>
                                    i === idx
                                      ? { ...s, action: e.target.value as HeroSlideAction }
                                      : s
                                  ),
                                }))
                              }
                              className="min-h-[40px] rounded-lg bg-white px-3 text-xs font-semibold border border-[#DCE7E2]"
                            >
                              <option value="buy">{bn ? 'লক্ষ্য: কিনুন ট্যাব' : 'Target: Buy'}</option>
                              <option value="deposit">
                                {bn ? 'লক্ষ্য: জমা পপআপ' : 'Target: Deposit'}
                              </option>
                              <option value="rewards">
                                {bn ? 'লক্ষ্য: পুরস্কার' : 'Target: Rewards'}
                              </option>
                              <option value="team">{bn ? 'লক্ষ্য: MyTeam' : 'Target: Team'}</option>
                            </select>
                            <input
                              type="url"
                              maxLength={500}
                              value={slide.imageUrl}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  heroSlides: p.heroSlides.map((s, i) =>
                                    i === idx ? { ...s, imageUrl: e.target.value } : s
                                  ),
                                }))
                              }
                              placeholder={
                                bn ? 'ব্যানার ছবি URL (https:// ঐচ্ছিক)' : 'Image URL (https://)'
                              }
                              className="min-h-[40px] rounded-lg bg-white px-3 text-xs border border-[#DCE7E2]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <button
                  type="button"
                  disabled={busyKey === 'save_config'}
                  onClick={() => void handleSaveDraft()}
                  className="w-full min-h-[48px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-60 text-sm font-bold text-white cursor-pointer"
                >
                  {bn ? 'ব্র্যান্ডিং ও স্লাইডার সংরক্ষণ করুন' : 'Save Branding & Slider'}
                </button>
              </div>
            )}

            {/* ================= 7. NOTIFICATIONS ================= */}
            {tab === 'notifications' && (
              <div className="space-y-5">
                <section className="rounded-2xl bg-white border border-[#E3EEE9] p-4 sm:p-5 space-y-3.5">
                  <h3 className="text-sm font-extrabold text-[#10231D]">
                    {bn ? 'নতুন নোটিফিকেশন পাঠান' : 'Send Notification'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-[#415750] mb-1">
                        {bn ? 'প্রাপক' : 'Recipient'}
                      </label>
                      <select
                        value={notifTarget}
                        onChange={(e) => setNotifTarget(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-semibold"
                      >
                        <option value="ALL">
                          {bn ? 'সকল ইউজার (Broadcast)' : 'All Users (Broadcast)'}
                        </option>
                        {users.map((u) => (
                          <option key={u.uid} value={u.uid}>
                            {u.shortCode} · {u.email}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#415750] mb-1">
                        {bn ? 'ধরন' : 'Type'}
                      </label>
                      <select
                        value={notifKind}
                        onChange={(e) => setNotifKind(e.target.value as NotificationKind)}
                        className="w-full min-h-[44px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-semibold"
                      >
                        <option value="info">{bn ? 'সাধারণ তথ্য' : 'Info'}</option>
                        <option value="bonus">{bn ? 'বোনাস / অফার' : 'Bonus / Offer'}</option>
                        <option value="order">{bn ? 'অর্ডার আপডেট' : 'Order Update'}</option>
                        <option value="warning">{bn ? 'সতর্কতা' : 'Warning'}</option>
                      </select>
                    </div>
                  </div>
                  <input
                    type="text"
                    maxLength={100}
                    value={notifTitle}
                    onChange={(e) => setNotifTitle(e.target.value)}
                    placeholder={bn ? 'শিরোনাম লিখুন...' : 'Notification title...'}
                    className="w-full min-h-[44px] rounded-xl bg-[#F3F7F5] px-3.5 text-sm font-semibold"
                  />
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={notifBody}
                    onChange={(e) => setNotifBody(e.target.value)}
                    placeholder={bn ? 'বিস্তারিত বার্তা লিখুন...' : 'Notification message...'}
                    className="w-full rounded-xl bg-[#F3F7F5] p-3.5 text-xs sm:text-sm resize-none"
                  />
                  <button
                    type="button"
                    disabled={
                      busyKey === 'send_ntf' || !notifTitle.trim() || !notifBody.trim()
                    }
                    onClick={async () => {
                      setBusyKey('send_ntf');
                      try {
                        await onSendNotification({
                          targetUserId: notifTarget,
                          title: notifTitle,
                          body: notifBody,
                          kind: notifKind,
                        });
                        setNotifTitle('');
                        setNotifBody('');
                      } finally {
                        setBusyKey(null);
                      }
                    }}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-50 text-sm font-bold text-white cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    <span>{bn ? 'নোটিফিকেশন পাঠান' : 'Send Notification'}</span>
                  </button>
                </section>

                <div className="space-y-2.5">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-2xl bg-white border border-[#E3EEE9] p-4 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#10231D]">{n.title}</p>
                        <p className="mt-0.5 text-xs text-[#415750] leading-relaxed">{n.body}</p>
                        <p className="mt-1.5 text-[11px] text-[#748A82] tabular-nums">
                          {n.targetUserId === 'ALL'
                            ? bn
                              ? 'সকল ইউজার'
                              : 'All users'
                            : userMapByCode.get(n.targetUserId)?.email ?? n.targetUserId}{' '}
                          · {formatTimestamp(n.createdAt, lang)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onDeleteNotification(n.id)}
                        aria-label="Delete notification"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#B42318] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'access' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Change Admin Username & Password */}
                <div className="rounded-2xl bg-white border border-[#E3EEE9] p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-extrabold text-[#10231D]">
                        {bn ? 'ইউজারনেম ও পাসওয়ার্ড পরিবর্তন' : 'Change Username & Password'}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#5A6E67]">
                        {adminVault
                          ? bn
                            ? `বর্তমান ইউজারনেম: ${adminVault.username}`
                            : `Current username: ${adminVault.username}`
                          : bn
                          ? 'এখনো কোনো অ্যাডমিন পাসওয়ার্ড সেট করা হয়নি।'
                          : 'No admin panel password set yet.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onCopyText(
                          typeof window !== 'undefined' ? `${window.location.origin}/admin` : '/admin'
                        )
                      }
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#ECF5F1] hover:bg-[#DCECE5] px-3 text-xs font-bold text-[#0B6B53] whitespace-nowrap cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{bn ? 'অ্যাডমিন লিংক' : 'Admin URL'}</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-[#1F352E] mb-1">
                        {bn ? 'নতুন ইউজারনেম' : 'New Username'}
                      </label>
                      <input
                        type="text"
                        maxLength={40}
                        value={vaultUserInput}
                        onChange={(e) => {
                          setVaultUserInput(e.target.value);
                          setAccessError(null);
                          setAccessSuccess(null);
                        }}
                        placeholder="admin"
                        className="w-full min-h-[44px] rounded-xl bg-[#F3F7F5] px-3.5 text-sm font-semibold text-[#10231D] focus:bg-white focus:outline-none border border-transparent focus:border-[#0B6B53]"
                      />
                    </div>

                    {adminVault && (
                      <div>
                        <label className="block text-xs font-bold text-[#1F352E] mb-1">
                          {bn ? 'বর্তমান পাসওয়ার্ড' : 'Current Password'}
                        </label>
                        <input
                          type={showVaultPass ? 'text' : 'password'}
                          maxLength={64}
                          value={currentPassInput}
                          onChange={(e) => {
                            setCurrentPassInput(e.target.value);
                            setAccessError(null);
                            setAccessSuccess(null);
                          }}
                          placeholder="••••••••"
                          className="w-full min-h-[44px] rounded-xl bg-[#F3F7F5] px-3.5 text-sm font-semibold text-[#10231D] focus:bg-white focus:outline-none border border-transparent focus:border-[#0B6B53]"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-bold text-[#1F352E] mb-1">
                        {bn ? 'নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)' : 'New Password (min 8 chars)'}
                      </label>
                      <input
                        type={showVaultPass ? 'text' : 'password'}
                        maxLength={64}
                        value={newPassInput}
                        onChange={(e) => {
                          setNewPassInput(e.target.value);
                          setAccessError(null);
                          setAccessSuccess(null);
                        }}
                        placeholder="••••••••"
                        className="w-full min-h-[44px] rounded-xl bg-[#F3F7F5] px-3.5 text-sm font-semibold text-[#10231D] focus:bg-white focus:outline-none border border-transparent focus:border-[#0B6B53]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#1F352E] mb-1">
                        {bn ? 'নতুন পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm New Password'}
                      </label>
                      <input
                        type={showVaultPass ? 'text' : 'password'}
                        maxLength={64}
                        value={confirmPassInput}
                        onChange={(e) => {
                          setConfirmPassInput(e.target.value);
                          setAccessError(null);
                          setAccessSuccess(null);
                        }}
                        placeholder="••••••••"
                        className="w-full min-h-[44px] rounded-xl bg-[#F3F7F5] px-3.5 text-sm font-semibold text-[#10231D] focus:bg-white focus:outline-none border border-transparent focus:border-[#0B6B53]"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowVaultPass((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#415750] hover:text-[#10231D] cursor-pointer"
                    >
                      {showVaultPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>
                        {showVaultPass
                          ? bn
                            ? 'পাসওয়ার্ড লুকান'
                            : 'Hide passwords'
                          : bn
                          ? 'পাসওয়ার্ড দেখান'
                          : 'Show passwords'}
                      </span>
                    </button>

                    {accessError && (
                      <p role="alert" className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs font-semibold text-[#991B1B]">
                        {accessError}
                      </p>
                    )}

                    {accessSuccess && (
                      <p role="status" className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-2 text-xs font-semibold text-[#065F46]">
                        {accessSuccess}
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={busyKey === 'update_vault'}
                      onClick={async () => {
                        setAccessError(null);
                        setAccessSuccess(null);
                        const cleanUser = vaultUserInput.trim();
                        if (!/^[a-zA-Z0-9._-]{3,40}$/.test(cleanUser)) {
                          setAccessError(
                            bn
                              ? 'ইউজারনেম ৩–৪০ অক্ষরের হতে হবে (অক্ষর, সংখ্যা, ., _, -)।'
                              : 'Username must be 3–40 characters (letters, numbers, ., _, -).'
                          );
                          return;
                        }
                        if (newPassInput.length < 8 || newPassInput.length > 64) {
                          setAccessError(
                            bn
                              ? 'নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।'
                              : 'New password must be at least 8 characters.'
                          );
                          return;
                        }
                        if (newPassInput !== confirmPassInput) {
                          setAccessError(bn ? 'নতুন পাসওয়ার্ড দুটি এক নয়।' : 'New passwords do not match.');
                          return;
                        }
                        setBusyKey('update_vault');
                        try {
                          const ok = await onUpdateVaultCredentials(currentPassInput, cleanUser, newPassInput);
                          if (!ok) {
                            setAccessError(
                              bn ? 'বর্তমান পাসওয়ার্ড সঠিক নয়।' : 'Current password is incorrect.'
                            );
                          } else {
                            setCurrentPassInput('');
                            setNewPassInput('');
                            setConfirmPassInput('');
                            setAccessSuccess(
                              bn
                                ? 'অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড সফলভাবে আপডেট হয়েছে।'
                                : 'Admin username and password updated successfully.'
                            );
                          }
                        } finally {
                          setBusyKey(null);
                        }
                      }}
                      className="w-full min-h-[44px] rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-60 text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <KeyRound className="h-4 w-4 text-[#FDE08D]" />
                      <span>
                        {busyKey === 'update_vault'
                          ? bn
                            ? 'সংরক্ষণ হচ্ছে...'
                            : 'Saving...'
                          : bn
                          ? 'পাসওয়ার্ড ও ইউজারনেম আপডেট করুন'
                          : 'Update Credentials'}
                      </span>
                    </button>

                    {adminVault?.updatedAt && (
                      <p className="text-[11px] text-[#647972]">
                        {bn ? 'সর্বশেষ আপডেট:' : 'Last updated:'} {formatTimestamp(adminVault.updatedAt, lang)} · {adminVault.updatedBy}
                      </p>
                    )}
                  </div>
                </div>

                {/* Co-Admin Access Management */}
                <div className="rounded-2xl bg-white border border-[#E3EEE9] p-5 space-y-4">
                  <div>
                    <h3 className="text-base font-extrabold text-[#10231D]">
                      {bn ? 'অ্যাডমিন অ্যাক্সেস ম্যানেজমেন্ট' : 'Admin Access Team'}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#5A6E67]">
                      {bn
                        ? 'রেজিস্টার্ড ইউজারদের মধ্য থেকে নতুন অ্যাডমিন যুক্ত করুন বা অ্যাক্সেস সরিয়ে নিন।'
                        : 'Grant or revoke admin panel access for registered users.'}
                    </p>
                  </div>

                  {/* Grant co-admin */}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={selectedNewAdminUid}
                      onChange={(e) => setSelectedNewAdminUid(e.target.value)}
                      className="flex-1 min-h-[44px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-semibold text-[#10231D]"
                    >
                      <option value="">
                        {bn ? 'ইউজার নির্বাচন করুন...' : 'Select a registered user...'}
                      </option>
                      {users
                        .filter(
                          (u) =>
                            u.email !== ADMIN_EMAIL &&
                            !adminMembers.some((m) => m.uid === u.uid)
                        )
                        .map((u) => (
                          <option key={u.uid} value={u.uid}>
                            {u.email} ({u.shortCode})
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={!selectedNewAdminUid || busyKey === 'grant_admin'}
                      onClick={async () => {
                        const target = users.find((u) => u.uid === selectedNewAdminUid);
                        if (!target) return;
                        setBusyKey('grant_admin');
                        try {
                          await onGrantAdminAccess(target);
                          setSelectedNewAdminUid('');
                        } finally {
                          setBusyKey(null);
                        }
                      }}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#0B6B53] hover:bg-[#085743] disabled:opacity-50 px-4 text-xs font-bold text-white whitespace-nowrap cursor-pointer"
                    >
                      <UserPlus className="h-4 w-4" />
                      <span>{bn ? 'অ্যাডমিন দিন' : 'Grant Admin'}</span>
                    </button>
                  </div>

                  {/* Active admins list */}
                  <div className="divide-y divide-[#EFF5F2] rounded-2xl border border-[#E6F0EC] overflow-hidden">
                    <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#F7FBF9]">
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#10231D] truncate">{ADMIN_EMAIL}</p>
                        <p className="text-[11px] font-semibold text-[#0B6B53]">
                          {bn ? 'মূল ওনার (স্থায়ী অ্যাক্সেস)' : 'Primary Owner (protected)'}
                        </p>
                      </div>
                      <ShieldCheck className="h-4 w-4 text-[#0B6B53] shrink-0" />
                    </div>

                    {adminMembers
                      .filter((m) => m.email !== ADMIN_EMAIL)
                      .map((member) => {
                        const isSelf = member.uid === currentUid;
                        return (
                          <div key={member.uid} className="flex items-center justify-between gap-3 px-4 py-3">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#10231D] truncate">{member.email}</p>
                              <p className="text-[11px] text-[#647972] truncate">
                                {member.displayName} · {bn ? 'যোগ করেছেন:' : 'Added by:'} {member.addedBy}
                              </p>
                            </div>
                            {!isSelf && (
                              <button
                                type="button"
                                disabled={busyKey === `revoke_${member.uid}`}
                                onClick={async () => {
                                  setBusyKey(`revoke_${member.uid}`);
                                  try {
                                    await onRevokeAdminAccess(member.uid);
                                  } finally {
                                    setBusyKey(null);
                                  }
                                }}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] px-2.5 text-xs font-bold text-[#B42318] shrink-0 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>{bn ? 'সরান' : 'Remove'}</span>
                              </button>
                            )}
                          </div>
                        );
                      })}

                    {adminMembers.filter((m) => m.email !== ADMIN_EMAIL).length === 0 && (
                      <p className="px-4 py-4 text-xs text-[#647972]">
                        {bn
                          ? 'এখনো কোনো অতিরিক্ত অ্যাডমিন যুক্ত করা হয়নি।'
                          : 'No additional co-admins added yet.'}
                      </p>
                    )}
                  </div>

                  <p className="text-[11px] text-[#647972] leading-relaxed">
                    {bn
                      ? 'যেকোনো সময় প্যানেল তালাবদ্ধ করতে উপরের "লক করুন" বাটন চাপুন। ব্রাউজার রিফ্রেশ বা লগআউট করলেও অ্যাডমিন প্যানেল স্বয়ংক্রিয়ভাবে আবার লক হয়ে যাবে।'
                      : 'Click "Lock" at any time to re-lock the admin vault. It also locks automatically on refresh or sign-out.'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ChannelEditorFields({
  channel,
  bn,
  onChange,
}: {
  channel: PaymentChannelConfig;
  bn: boolean;
  onChange: (next: PaymentChannelConfig) => void;
}) {
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-[#415750] mb-1">
            {bn ? 'মাধ্যমের নাম' : 'Method Name'}
          </label>
          <input
            type="text"
            maxLength={60}
            value={channel.name}
            onChange={(e) => onChange({ ...channel, name: e.target.value })}
            placeholder="e.g. bKash, Nagad, Upay, USDT TRC20"
            className="w-full min-h-[40px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-semibold"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-[#415750] mb-1">
            {bn ? 'রিসিভিং নম্বর / ওয়ালেট / Pay ID' : 'Receiving Address / Pay ID'}
          </label>
          <input
            type="text"
            maxLength={140}
            value={channel.accountAddress}
            onChange={(e) => onChange({ ...channel, accountAddress: e.target.value })}
            placeholder="017... / T... / 0x... / Pay ID"
            className="w-full min-h-[40px] rounded-xl bg-[#F3F7F5] px-3 text-xs tabular-nums"
          />
        </div>
      </div>

      <input
        type="text"
        maxLength={240}
        value={channel.instruction}
        onChange={(e) => onChange({ ...channel, instruction: e.target.value })}
        placeholder={
          bn
            ? 'নির্দেশনা (যেমন: Personal Send Money করে TrxID দিন)'
            : 'Instruction shown to users'
        }
        className="w-full min-h-[40px] rounded-xl bg-[#F3F7F5] px-3 text-xs"
      />

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-[#415750] mb-1">
            {bn ? 'সর্বনিম্ন পরিমাণ (USD)' : 'Min Amount (USD)'}
          </label>
          <input
            type="number"
            min={0.5}
            step="0.5"
            value={channel.minAmount}
            onChange={(e) =>
              onChange({ ...channel, minAmount: Math.max(0.5, Number(e.target.value) || 1) })
            }
            className="w-full min-h-[38px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-bold tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-[#415750] mb-1">
            {bn ? 'উত্তোলন ফি (%)' : 'Withdraw Fee (%)'}
          </label>
          <input
            type="number"
            min={0}
            max={50}
            step="0.1"
            value={channel.feePercent}
            onChange={(e) =>
              onChange({ ...channel, feePercent: Math.max(0, Number(e.target.value) || 0) })
            }
            className="w-full min-h-[38px] rounded-xl bg-[#F3F7F5] px-3 text-xs font-bold tabular-nums"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold text-[#1F352E]">
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={channel.allowDeposit}
            onChange={(e) => onChange({ ...channel, allowDeposit: e.target.checked })}
            className="h-4 w-4 accent-[#0B6B53]"
          />
          <span>{bn ? 'জমা (Deposit)' : 'Deposit'}</span>
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={channel.allowWithdraw}
            onChange={(e) => onChange({ ...channel, allowWithdraw: e.target.checked })}
            className="h-4 w-4 accent-[#0B6B53]"
          />
          <span>{bn ? 'উত্তোলন (Withdraw)' : 'Withdraw'}</span>
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={channel.allowBuy}
            onChange={(e) => onChange({ ...channel, allowBuy: e.target.checked })}
            className="h-4 w-4 accent-[#0B6B53]"
          />
          <span>{bn ? 'USD কেনা নেটওয়ার্ক' : 'Buy USDT Network'}</span>
        </label>
      </div>
    </div>
  );
}
