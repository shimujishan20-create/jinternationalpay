export interface Timestamp {
  seconds: number;
  nanoseconds: number;
  toMillis: () => number;
  toDate: () => Date;
}

export function makeTimestamp(ms: number | null | undefined): Timestamp | null {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return null;
  const seconds = Math.floor(ms / 1000);
  const nanoseconds = (ms - seconds * 1000) * 1_000_000;
  return {
    seconds,
    nanoseconds,
    toMillis: () => ms,
    toDate: () => new Date(ms),
  };
}

export interface AuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
}

export type Language = 'bn' | 'en';

export type MainTab = 'home' | 'buy' | 'wallet' | 'me';

export type AuthScreenMode = 'onboarding' | 'register' | 'login' | 'verify_email';

export type TransactionType = 'deposit' | 'withdraw' | 'bonus' | 'buy_usd';

export type TransactionStatus = 'awaiting_payment' | 'pending' | 'completed' | 'cancelled';

export type OrderCategory = 'usdt_task' | 'usdt';

export type OrderRangeKey = '1-9' | '10-49' | '50-99' | '100-249' | '250-999';

export type OrderStatus = 'awaiting_payment' | 'submitted' | 'completed' | 'cancelled';

export type BuyNetwork = string;

export type PaymentProvider = string;

export type SupportSender = 'user' | 'support';

export type ReviewKind = 'deposit' | 'withdraw' | 'buy_usd';

export type ReviewStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export type AccountStatus = 'active' | 'suspended';

export type NotificationKind = 'info' | 'bonus' | 'order' | 'warning';

export type HeroSlideAction = 'buy' | 'rewards' | 'team' | 'deposit';

export type RewardCategory =
  | 'task_complete'
  | 'refer_complete'
  | 'deposit_bonus'
  | 'package_bonus'
  | 'milestone'
  | 'promo';

export type RewardFrequency = 'once' | 'daily' | 'unlimited';

export interface PlatformReward {
  id: string;
  title: string;
  description: string;
  category: RewardCategory;
  rewardAmount: number;
  bonusPercent: number;
  minDepositRequired: number;
  minOrdersRequired: number;
  minReferralsRequired?: number;
  frequency: RewardFrequency;
  badgeText: string;
  enabled: boolean;
  sortOrder: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RewardClaimSummary {
  claimCount: number;
  lastClaimedDate: string;
}

export interface PaymentChannelConfig {
  id: string;
  name: string;
  accountAddress: string;
  instruction: string;
  allowDeposit: boolean;
  allowWithdraw: boolean;
  allowBuy: boolean;
  minAmount: number;
  feePercent: number;
  enabled: boolean;
}

export interface HeroSlideConfig {
  id: string;
  headline: string;
  sub: string;
  cta: string;
  action: HeroSlideAction;
  imageUrl: string;
}

export interface ReferralLevelConfig {
  level: number;
  label: string;
  percent: number;
}

export interface PlatformConfig {
  siteName: string;
  logoText: string;
  logoUrl: string;
  announcementEnabled: boolean;
  announcementText: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  supportUrl: string;
  usdtRate: number;
  defaultBonusRate: number;
  minDeposit: number;
  minWithdraw: number;
  orderExpiryMinutes: number;
  welcomeBonus: number;
  dailyCheckInBonus: number;
  referralEnabled: boolean;
  referralOfferText: string;
  referralLevels: ReferralLevelConfig[];
  heroSlides: HeroSlideConfig[];
  paymentMethodsConfig: PaymentChannelConfig[];
  channels: Record<string, string>;
  updatedAt: Timestamp | null;
}

export interface PlatformPackage {
  id: string;
  category: OrderCategory;
  rangeKey: OrderRangeKey;
  provider: 'Binance' | 'OKX' | 'Bybit';
  amount: number;
  profit: number;
  rewardRate: number;
  settlementMins: number;
  verifiedMerchant: string;
  enabled: boolean;
  sortOrder: number;
  updatedAt?: Timestamp | null;
}

export interface AppNotification {
  id: string;
  targetUserId: string; // 'ALL' for broadcast or specific uid
  title: string;
  body: string;
  kind: NotificationKind;
  createdAt: Timestamp | null;
}

export interface TeamMember {
  uid: string;
  shortCode: string;
  emailMasked: string;
  displayName: string;
  totalDeposit: number;
  totalIncome: number;
  commissionEarned: number;
  createdAt: Timestamp | null;
}

export interface AdminVaultRecord {
  username: string;
  updatedBy: string;
  updatedAt: Timestamp | null;
  envManaged?: boolean;
}

export interface AdminMemberRecord {
  uid: string;
  email: string;
  displayName: string;
  addedBy: string;
  createdAt: Timestamp | null;
}

export interface PendingReview {
  id: string;
  userId: string;
  userShortCode: string;
  userEmailMasked: string;
  kind: ReviewKind;
  txId: string;
  orderId: string;
  amount: number;
  bonusAmount: number;
  rewardRate: number;
  method: string;
  senderAccount: string;
  reference: string;
  status: ReviewStatus;
  adminNote: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserProfile {
  uid: string;
  shortCode: string;
  email: string;
  displayName: string;
  emailVerified?: boolean;
  accountStatus?: AccountStatus;
  balance: number;
  totalDeposit: number;
  totalWithdraw: number;
  totalIncome: number;
  todayDate?: string;
  todayDeposit: number;
  todayDepositCount: number;
  todayWithdraw: number;
  todayWithdrawCount: number;
  todayIncome: number;
  usdtRate: number;
  usdtBonusRate: number;
  referralCode: string;
  referredBy: string;
  language: Language;
  welcomeBonusClaimed: boolean;
  dailyCheckInDate: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  type: TransactionType;
  title: string;
  amount: number;
  bonusAmount: number;
  status: TransactionStatus;
  method: string;
  senderAccount?: string;
  reference: string;
  orderId?: string;
  rewardRate: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UsdtOrder {
  id: string;
  userId: string;
  category: OrderCategory;
  rangeKey: OrderRangeKey;
  provider: string;
  network?: BuyNetwork;
  receiverAddress?: string;
  amount: number;
  profit: number;
  rewardRate: number;
  status: OrderStatus | 'active';
  txId: string;
  txHash?: string;
  senderAccount?: string;
  expiresAt?: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PaymentMethod {
  id: string;
  userId: string;
  provider: PaymentProvider;
  label: string;
  accountNumber: string;
  accountHolder: string;
  isDefault: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface SupportMessage {
  id: string;
  userId: string;
  sender: SupportSender;
  text: string;
  createdAt: Timestamp | null;
}

export interface UsdtOffer {
  id: string;
  category: OrderCategory;
  rangeKey: OrderRangeKey;
  provider: 'Binance' | 'OKX' | 'Bybit';
  amount: number;
  profit: number;
  rewardRate: number;
  settlementMins: number;
  verifiedMerchant: string;
}

export const ADMIN_EMAIL = 'shimujishan20@gmail.com';

export const DEFAULT_PAYMENT_METHODS_CONFIG: PaymentChannelConfig[] = [
  {
    id: 'ch_bkash',
    name: 'bKash',
    accountAddress: '01711-004829',
    instruction: 'Personal Send Money করে TrxID ও আপনার নম্বর জমা দিন।',
    allowDeposit: true,
    allowWithdraw: true,
    allowBuy: false,
    minAmount: 1,
    feePercent: 0,
    enabled: true,
  },
  {
    id: 'ch_nagad',
    name: 'Nagad',
    accountAddress: '01819-006214',
    instruction: 'Personal Send Money করে TrxID ও আপনার নম্বর জমা দিন।',
    allowDeposit: true,
    allowWithdraw: true,
    allowBuy: false,
    minAmount: 1,
    feePercent: 0,
    enabled: true,
  },
  {
    id: 'ch_rocket',
    name: 'Rocket',
    accountAddress: '01912-0083417',
    instruction: 'Rocket Send Money করে TrxID ও আপনার নম্বর দিন।',
    allowDeposit: true,
    allowWithdraw: true,
    allowBuy: false,
    minAmount: 1,
    feePercent: 0,
    enabled: true,
  },
  {
    id: 'ch_binance_pay',
    name: 'Binance Pay',
    accountAddress: '482910443',
    instruction: 'শুধুমাত্র Binance Pay ID-তে সঠিক পরিমাণ পাঠিয়ে Order ID দিন।',
    allowDeposit: true,
    allowWithdraw: true,
    allowBuy: true,
    minAmount: 1,
    feePercent: 0,
    enabled: true,
  },
  {
    id: 'ch_usdt_trc20',
    name: 'USDT TRC20',
    accountAddress: 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE',
    instruction: 'শুধুমাত্র TRON (TRC20) নেটওয়ার্ক ব্যবহার করুন এবং TxHash দিন।',
    allowDeposit: true,
    allowWithdraw: true,
    allowBuy: true,
    minAmount: 5,
    feePercent: 0,
    enabled: true,
  },
  {
    id: 'ch_usdt_bep20',
    name: 'USDT BEP20',
    accountAddress: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
    instruction: 'শুধুমাত্র BNB Smart Chain (BEP20) নেটওয়ার্ক ব্যবহার করুন।',
    allowDeposit: true,
    allowWithdraw: true,
    allowBuy: true,
    minAmount: 5,
    feePercent: 0,
    enabled: true,
  },
];

export const DEFAULT_CHANNELS: Record<string, string> = Object.fromEntries(
  DEFAULT_PAYMENT_METHODS_CONFIG.map((c) => [c.name, c.accountAddress])
);

export const DEFAULT_REFERRAL_LEVELS: ReferralLevelConfig[] = [
  { level: 1, label: 'Level 1', percent: 5 },
  { level: 2, label: 'Level 2', percent: 2 },
  { level: 3, label: 'Level 3', percent: 1 },
];

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  siteName: 'International Earning Pay',
  logoText: 'IEP',
  logoUrl: '',
  announcementEnabled: false,
  announcementText: '',
  maintenanceMode: false,
  maintenanceMessage: '',
  supportUrl: '',
  usdtRate: 120,
  defaultBonusRate: 0,
  minDeposit: 1,
  minWithdraw: 5,
  orderExpiryMinutes: 15,
  welcomeBonus: 5.5,
  dailyCheckInBonus: 0.25,
  referralEnabled: true,
  referralOfferText: '',
  referralLevels: DEFAULT_REFERRAL_LEVELS,
  heroSlides: [],
  paymentMethodsConfig: DEFAULT_PAYMENT_METHODS_CONFIG,
  channels: DEFAULT_CHANNELS,
  updatedAt: null,
};

export function normalizePlatformConfig(raw?: Partial<PlatformConfig> | null): PlatformConfig {
  const incomingMethods =
    Array.isArray(raw?.paymentMethodsConfig) && raw.paymentMethodsConfig.length > 0
      ? raw.paymentMethodsConfig
      : DEFAULT_PAYMENT_METHODS_CONFIG.map((m) => ({
          ...m,
          accountAddress: raw?.channels?.[m.name] ?? m.accountAddress,
        }));

  const syncedChannels: Record<string, string> = {
    ...(raw?.channels ?? {}),
  };
  for (const m of incomingMethods) {
    if (m.name) syncedChannels[m.name] = m.accountAddress;
  }

  return {
    ...DEFAULT_PLATFORM_CONFIG,
    ...(raw ?? {}),
    siteName: raw?.siteName?.trim() || DEFAULT_PLATFORM_CONFIG.siteName,
    logoText: (raw?.logoText?.trim() || DEFAULT_PLATFORM_CONFIG.logoText).slice(0, 4).toUpperCase(),
    logoUrl: raw?.logoUrl?.trim() ?? '',
    announcementEnabled: Boolean(raw?.announcementEnabled),
    announcementText: raw?.announcementText ?? '',
    maintenanceMode: Boolean(raw?.maintenanceMode),
    maintenanceMessage: raw?.maintenanceMessage ?? '',
    supportUrl: raw?.supportUrl?.trim() ?? '',
    welcomeBonus:
      typeof raw?.welcomeBonus === 'number' && Number.isFinite(raw.welcomeBonus)
        ? raw.welcomeBonus
        : 5.5,
    dailyCheckInBonus:
      typeof raw?.dailyCheckInBonus === 'number' && Number.isFinite(raw.dailyCheckInBonus)
        ? raw.dailyCheckInBonus
        : 0.25,
    referralEnabled: raw?.referralEnabled !== false,
    referralOfferText: String(raw?.referralOfferText ?? '').trim(),
    referralLevels: Array.isArray(raw?.referralLevels)
      ? raw.referralLevels
      : DEFAULT_REFERRAL_LEVELS,
    heroSlides: Array.isArray(raw?.heroSlides) ? raw.heroSlides : [],
    paymentMethodsConfig: incomingMethods,
    channels: syncedChannels,
  };
}

export function isSafeHttpsUrl(raw: string | undefined | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeImageUrl(raw: string | undefined | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !/[\s<>"'`\\]/.test(trimmed);
  }
  return isSafeHttpsUrl(trimmed);
}

export function deriveRangeKey(amount: number): OrderRangeKey {
  if (amount < 10) return '1-9';
  if (amount < 50) return '10-49';
  if (amount < 100) return '50-99';
  if (amount < 250) return '100-249';
  return '250-999';
}

export const VALIDATION_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  codePattern: /^[A-Z0-9]+$/,
  displayNameMax: 80,
  titleMax: 80,
  methodMax: 60,
  senderAccountMin: 3,
  senderAccountMax: 100,
  referenceMin: 6,
  referenceMax: 120,
  labelMax: 60,
  accountNumberMin: 4,
  accountNumberMax: 100,
  accountHolderMax: 80,
  referralCodeMin: 4,
  referralCodeMax: 20,
  supportTextMax: 600,
  adminNoteMax: 200,
  maxAmount: 100000,
  maxUsdtRate: 10000,
} as const;

export function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return email;
  const [local, domain] = parts;
  const visible = local.slice(0, Math.min(4, local.length));
  const tld = domain.includes('.') ? domain.slice(domain.lastIndexOf('.') + 1) : domain;
  return `${visible}****${tld}`;
}

export function formatUsd(value: number): string {
  return Number.isFinite(value) ? value.toFixed(2) : '0.00';
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatTimestamp(ts: Timestamp | null | undefined, lang: Language): string {
  if (!ts) return lang === 'bn' ? 'এইমাত্র' : 'Just now';
  const d = ts.toDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatCountdown(remainingMs: number): string {
  const clamped = Math.max(0, Math.floor(remainingMs / 1000));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createEntityId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${randomPart}`;
}
