import { USDT_OFFERS } from '../data/catalog.ts';
import {
  ADMIN_EMAIL,
  DEFAULT_PLATFORM_CONFIG,
  deriveRangeKey,
  getTodayIsoDate,
  isSafeHttpsUrl,
  isSafeImageUrl,
  maskEmail,
  normalizePlatformConfig,
  roundMoney,
  type PlatformConfig,
} from '../types.ts';

export type SqlValue = string | number | null;
export type DbRow = Record<string, unknown>;

export interface SqlAdapter {
  exec(sql: string): void;
  get<T = DbRow>(sql: string, ...params: SqlValue[]): T | undefined;
  all<T = DbRow>(sql: string, ...params: SqlValue[]): T[];
  run(sql: string, ...params: SqlValue[]): void;
  transaction<T>(fn: () => T): T;
}

export interface BackendEnv {
  isProd: boolean;
  sessionSecret?: string;
  adminUsername?: string;
  adminPassword?: string;
  resendApiKey?: string;
  resendFrom?: string;
  corsOrigins?: string;
  legacyVerifyPassword?: (password: string, expectedHash: string, salt: string) => boolean;
}

export interface ApiIncomingRequest {
  method: string;
  path: string;
  headers: Record<string, string | undefined>;
  body: unknown;
  ip: string;
}

export interface ApiOutgoingResponse {
  status: number;
  headers: Record<string, string | string[]>;
  body: unknown;
}

const USER_COOKIE_NAME = 'iep_session';
const ADMIN_COOKIE_NAME = 'iep_admin_session';
const USER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ADMIN_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,40}$/;

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS app_secrets (
    id TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    short_code TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0,
    is_admin INTEGER NOT NULL DEFAULT 0,
    admin_added_by TEXT NOT NULL DEFAULT '',
    admin_added_at INTEGER,
    display_name TEXT NOT NULL,
    account_status TEXT NOT NULL DEFAULT 'active',
    balance REAL NOT NULL DEFAULT 0,
    total_deposit REAL NOT NULL DEFAULT 0,
    total_withdraw REAL NOT NULL DEFAULT 0,
    total_income REAL NOT NULL DEFAULT 0,
    today_date TEXT NOT NULL DEFAULT '',
    today_deposit REAL NOT NULL DEFAULT 0,
    today_deposit_count INTEGER NOT NULL DEFAULT 0,
    today_withdraw REAL NOT NULL DEFAULT 0,
    today_withdraw_count INTEGER NOT NULL DEFAULT 0,
    today_income REAL NOT NULL DEFAULT 0,
    usdt_rate REAL NOT NULL DEFAULT 0,
    usdt_bonus_rate REAL NOT NULL DEFAULT 0,
    referral_code TEXT NOT NULL UNIQUE,
    referred_by TEXT NOT NULL DEFAULT '',
    language TEXT NOT NULL DEFAULT 'bn',
    welcome_bonus_claimed INTEGER NOT NULL DEFAULT 0,
    daily_checkin_date TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS email_otps (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    purpose TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_email_otps_lookup ON email_otps (email, purpose, created_at)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    scope TEXT NOT NULL,
    user_id TEXT NOT NULL,
    actor_label TEXT NOT NULL DEFAULT '',
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admin_vault (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS platform_config (
    id TEXT PRIMARY KEY,
    config_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS packages (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    range_key TEXT NOT NULL,
    provider TEXT NOT NULL,
    amount REAL NOT NULL,
    profit REAL NOT NULL,
    reward_rate REAL NOT NULL,
    settlement_mins INTEGER NOT NULL,
    verified_merchant TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    amount REAL NOT NULL,
    bonus_amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    method TEXT NOT NULL,
    sender_account TEXT NOT NULL DEFAULT '',
    reference TEXT NOT NULL DEFAULT '',
    order_id TEXT NOT NULL DEFAULT '',
    reward_rate REAL NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users (uid) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tx_user ON transactions (user_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    category TEXT NOT NULL,
    range_key TEXT NOT NULL,
    provider TEXT NOT NULL,
    network TEXT NOT NULL,
    receiver_address TEXT NOT NULL,
    amount REAL NOT NULL,
    profit REAL NOT NULL,
    reward_rate REAL NOT NULL,
    status TEXT NOT NULL,
    tx_id TEXT NOT NULL,
    tx_hash TEXT NOT NULL DEFAULT '',
    sender_account TEXT NOT NULL DEFAULT '',
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users (uid) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_orders_user ON orders (user_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS payment_methods (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    label TEXT NOT NULL,
    account_number TEXT NOT NULL,
    account_holder TEXT NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users (uid) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS support_messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    sender TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users (uid) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS pending_reviews (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    user_short_code TEXT NOT NULL,
    user_email_masked TEXT NOT NULL,
    kind TEXT NOT NULL,
    tx_id TEXT NOT NULL,
    order_id TEXT NOT NULL DEFAULT '',
    amount REAL NOT NULL,
    bonus_amount REAL NOT NULL DEFAULT 0,
    reward_rate REAL NOT NULL DEFAULT 0,
    method TEXT NOT NULL,
    sender_account TEXT NOT NULL DEFAULT '',
    reference TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    target_user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'info',
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS rewards (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'promo',
    reward_amount REAL NOT NULL DEFAULT 0,
    bonus_percent REAL NOT NULL DEFAULT 0,
    min_deposit_required REAL NOT NULL DEFAULT 0,
    min_orders_required INTEGER NOT NULL DEFAULT 0,
    min_referrals_required INTEGER NOT NULL DEFAULT 0,
    frequency TEXT NOT NULL DEFAULT 'once',
    badge_text TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS reward_claims (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    reward_id TEXT NOT NULL,
    claimed_date TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users (uid) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_reward_claims_user ON reward_claims (user_id, reward_id, claimed_date)`,
];

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function randomBytes(length: number): Uint8Array {
  const buf = new Uint8Array(length);
  globalThis.crypto.getRandomValues(buf);
  return buf;
}

function randomInt(minInclusive: number, maxExclusive: number): number {
  const span = maxExclusive - minInclusive;
  const maxValid = Math.floor(0xffffffff / span) * span;
  const buf = new Uint32Array(1);
  while (true) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0] < maxValid) {
      return minInclusive + (buf[0] % span);
    }
  }
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

async function hashPasswordAsync(password: string, saltHex?: string): Promise<{ hash: string; salt: string }> {
  const saltBytes = saltHex ? hexToBytes(saltHex) : randomBytes(16);
  const saltOut = saltHex || bytesToHex(saltBytes);
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    key,
    256
  );
  return { hash: `pbkdf2$${bytesToHex(new Uint8Array(derived))}`, salt: saltOut };
}

async function verifyPasswordAsync(
  password: string,
  expectedHash: string,
  salt: string,
  legacyVerify?: (pw: string, hash: string, salt: string) => boolean
): Promise<boolean> {
  if (expectedHash.startsWith('pbkdf2$')) {
    const { hash } = await hashPasswordAsync(password, salt);
    return timingSafeEqualStr(hash, expectedHash);
  }
  if (legacyVerify) {
    return legacyVerify(password, expectedHash, salt);
  }
  return false;
}

async function sha256Hex(raw: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return bytesToHex(new Uint8Array(digest));
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await globalThis.crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return bytesToHex(new Uint8Array(sig));
}

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${bytesToHex(randomBytes(7))}`;
}

function generateShortCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += alphabet[randomInt(0, alphabet.length)];
  }
  return out;
}

function validateStrongPassword(pw: string): boolean {
  return typeof pw === 'string' && pw.length >= 6 && pw.length <= 64;
}

function parseCookies(headers: Record<string, string | undefined>): Record<string, string> {
  const header = headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

function buildSetCookieHeader(
  name: string,
  token: string,
  maxAgeSec: number,
  secureCrossSite = true
): string {
  if (!secureCrossSite) {
    return [
      `${name}=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
      `Max-Age=${maxAgeSec}`,
      'SameSite=Lax',
    ].join('; ');
  }
  return [
    `${name}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
    'SameSite=None',
    'Secure',
    'Partitioned',
  ].join('; ');
}

function readBearerToken(headers: Record<string, string | undefined>, headerName = 'authorization'): string | null {
  const value = headers[headerName];
  if (typeof value !== 'string') return null;
  if (headerName === 'authorization') {
    const match = /^Bearer\s+(.+)$/i.exec(value.trim());
    return match ? match[1].trim() : null;
  }
  return value.trim() || null;
}

function getUserToken(headers: Record<string, string | undefined>): string | null {
  return readBearerToken(headers, 'authorization') || parseCookies(headers)[USER_COOKIE_NAME] || null;
}

function getAdminToken(headers: Record<string, string | undefined>): string | null {
  return readBearerToken(headers, 'x-admin-token') || parseCookies(headers)[ADMIN_COOKIE_NAME] || null;
}

function mapUserRow(row: DbRow) {
  const today = getTodayIsoDate();
  const isSameDay = row.today_date === today;
  return {
    uid: String(row.uid),
    shortCode: String(row.short_code),
    email: String(row.email),
    displayName: String(row.display_name),
    emailVerified: Boolean(row.email_verified),
    accountStatus: row.account_status === 'suspended' ? 'suspended' : 'active',
    balance: roundMoney(Number(row.balance || 0)),
    totalDeposit: roundMoney(Number(row.total_deposit || 0)),
    totalWithdraw: roundMoney(Number(row.total_withdraw || 0)),
    totalIncome: roundMoney(Number(row.total_income || 0)),
    todayDate: today,
    todayDeposit: isSameDay ? roundMoney(Number(row.today_deposit || 0)) : 0,
    todayDepositCount: isSameDay ? Number(row.today_deposit_count || 0) : 0,
    todayWithdraw: isSameDay ? roundMoney(Number(row.today_withdraw || 0)) : 0,
    todayWithdrawCount: isSameDay ? Number(row.today_withdraw_count || 0) : 0,
    todayIncome: isSameDay ? roundMoney(Number(row.today_income || 0)) : 0,
    usdtRate: Number(row.usdt_rate || 0),
    usdtBonusRate: Number(row.usdt_bonus_rate || 0),
    referralCode: String(row.referral_code),
    referredBy: String(row.referred_by || ''),
    language: row.language === 'en' ? 'en' : 'bn',
    welcomeBonusClaimed: Boolean(row.welcome_bonus_claimed),
    dailyCheckInDate: String(row.daily_checkin_date || ''),
    createdAtMs: Number(row.created_at),
    updatedAtMs: Number(row.updated_at),
  };
}

function mapPackageRow(row: DbRow) {
  return {
    id: String(row.id),
    category: String(row.category),
    rangeKey: String(row.range_key),
    provider: String(row.provider),
    amount: Number(row.amount),
    profit: Number(row.profit),
    rewardRate: Number(row.reward_rate),
    settlementMins: Number(row.settlement_mins),
    verifiedMerchant: String(row.verified_merchant),
    enabled: Boolean(row.enabled),
    sortOrder: Number(row.sort_order),
    updatedAtMs: Number(row.updated_at),
  };
}

function mapTxRow(row: DbRow) {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    type: String(row.type),
    title: String(row.title),
    amount: Number(row.amount),
    bonusAmount: Number(row.bonus_amount),
    status: String(row.status),
    method: String(row.method),
    senderAccount: String(row.sender_account || ''),
    reference: String(row.reference || ''),
    orderId: String(row.order_id || ''),
    rewardRate: Number(row.reward_rate || 0),
    createdAtMs: Number(row.created_at),
    updatedAtMs: Number(row.updated_at),
  };
}

function mapOrderRow(row: DbRow) {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    category: String(row.category),
    rangeKey: String(row.range_key),
    provider: String(row.provider),
    network: String(row.network),
    receiverAddress: String(row.receiver_address),
    amount: Number(row.amount),
    profit: Number(row.profit),
    rewardRate: Number(row.reward_rate),
    status: String(row.status),
    txId: String(row.tx_id),
    txHash: String(row.tx_hash || ''),
    senderAccount: String(row.sender_account || ''),
    expiresAtMs: Number(row.expires_at),
    createdAtMs: Number(row.created_at),
    updatedAtMs: Number(row.updated_at),
  };
}

function mapMethodRow(row: DbRow) {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    provider: String(row.provider),
    label: String(row.label),
    accountNumber: String(row.account_number),
    accountHolder: String(row.account_holder),
    isDefault: Boolean(row.is_default),
    createdAtMs: Number(row.created_at),
    updatedAtMs: Number(row.updated_at),
  };
}

function mapSupportRow(row: DbRow) {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    sender: row.sender === 'support' ? 'support' : 'user',
    text: String(row.text),
    createdAtMs: Number(row.created_at),
  };
}

function mapReviewRow(row: DbRow) {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    userShortCode: String(row.user_short_code),
    userEmailMasked: String(row.user_email_masked),
    kind: String(row.kind),
    txId: String(row.tx_id),
    orderId: String(row.order_id || ''),
    amount: Number(row.amount),
    bonusAmount: Number(row.bonus_amount || 0),
    rewardRate: Number(row.reward_rate || 0),
    method: String(row.method),
    senderAccount: String(row.sender_account || ''),
    reference: String(row.reference),
    status: String(row.status),
    adminNote: String(row.admin_note || ''),
    createdAtMs: Number(row.created_at),
    updatedAtMs: Number(row.updated_at),
  };
}

function mapNotifRow(row: DbRow) {
  return {
    id: String(row.id),
    targetUserId: String(row.target_user_id),
    title: String(row.title),
    body: String(row.body),
    kind: String(row.kind),
    createdAtMs: Number(row.created_at),
  };
}

function mapRewardRow(row: DbRow) {
  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description || ''),
    category: String(row.category || 'promo'),
    rewardAmount: roundMoney(Number(row.reward_amount || 0)),
    bonusPercent: roundMoney(Number(row.bonus_percent || 0)),
    minDepositRequired: roundMoney(Number(row.min_deposit_required || 0)),
    minOrdersRequired: Math.max(0, Math.round(Number(row.min_orders_required || 0))),
    minReferralsRequired: Math.max(0, Math.round(Number(row.min_referrals_required || 0))),
    frequency: row.frequency === 'daily' ? 'daily' : row.frequency === 'unlimited' ? 'unlimited' : 'once',
    badgeText: String(row.badge_text || ''),
    enabled: Boolean(row.enabled),
    sortOrder: Number(row.sort_order || 0),
    createdAtMs: Number(row.created_at),
    updatedAtMs: Number(row.updated_at),
  };
}

function sanitizeConfigInput(raw: Partial<PlatformConfig>): PlatformConfig {
  const normalized = normalizePlatformConfig(raw);
  const clampNum = (v: unknown, min: number, max: number, fallback: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  return {
    ...normalized,
    siteName:
      String(normalized.siteName || 'International Earning Pay').trim().slice(0, 80) ||
      'International Earning Pay',
    logoText: String(normalized.logoText || 'IEP').trim().slice(0, 4).toUpperCase() || 'IEP',
    logoUrl: isSafeImageUrl(normalized.logoUrl) ? normalized.logoUrl.trim() : '',
    announcementEnabled: Boolean(normalized.announcementEnabled),
    announcementText: String(normalized.announcementText || '').trim().slice(0, 300),
    maintenanceMode: Boolean(normalized.maintenanceMode),
    maintenanceMessage: String(normalized.maintenanceMessage || '').trim().slice(0, 300),
    supportUrl: isSafeHttpsUrl(normalized.supportUrl) ? normalized.supportUrl.trim() : '',
    usdtRate: clampNum(normalized.usdtRate, 0, 10000, 0),
    defaultBonusRate: clampNum(normalized.defaultBonusRate, 0, 100, 0),
    minDeposit: clampNum(normalized.minDeposit, 1, 10000, 1),
    minWithdraw: clampNum(normalized.minWithdraw, 1, 10000, 5),
    orderExpiryMinutes: Math.round(clampNum(normalized.orderExpiryMinutes, 5, 120, 15)),
    welcomeBonus: roundMoney(clampNum(normalized.welcomeBonus, 0, 1000, 5.5)),
    dailyCheckInBonus: roundMoney(clampNum(normalized.dailyCheckInBonus, 0, 100, 0.25)),
    referralEnabled: Boolean(normalized.referralEnabled),
    referralOfferText: String(normalized.referralOfferText || '').trim().slice(0, 120),
    referralLevels: (normalized.referralLevels || []).slice(0, 10).map((lvl, idx) => ({
      level: idx + 1,
      label: String(lvl.label || `Level ${idx + 1}`).trim().slice(0, 40),
      percent: roundMoney(clampNum(lvl.percent, 0, 50, 0)),
    })),
    heroSlides: (normalized.heroSlides || []).slice(0, 8).map((s, idx) => ({
      id:
        String(s.id || `slide_${idx + 1}`)
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 40) || `slide_${idx + 1}`,
      headline: String(s.headline || '').trim().slice(0, 80),
      sub: String(s.sub || '').trim().slice(0, 220),
      cta: String(s.cta || '').trim().slice(0, 40),
      action: s.action === 'rewards' || s.action === 'team' || s.action === 'deposit' ? s.action : 'buy',
      imageUrl: isSafeImageUrl(s.imageUrl) ? s.imageUrl.trim() : '',
    })),
    paymentMethodsConfig: (normalized.paymentMethodsConfig || [])
      .slice(0, 30)
      .map((m, idx) => ({
        id:
          String(m.id || `ch_${idx + 1}`)
            .replace(/[^a-zA-Z0-9_-]/g, '')
            .slice(0, 40) || `ch_${idx + 1}`,
        name: String(m.name || '').trim().slice(0, 60),
        accountAddress: String(m.accountAddress || '').trim().slice(0, 160),
        instruction: String(m.instruction || '').trim().slice(0, 240),
        allowDeposit: Boolean(m.allowDeposit),
        allowWithdraw: Boolean(m.allowWithdraw),
        allowBuy: Boolean(m.allowBuy),
        minAmount: roundMoney(clampNum(m.minAmount, 0.5, 10000, 1)),
        feePercent: roundMoney(clampNum(m.feePercent, 0, 50, 0)),
        enabled: Boolean(m.enabled),
      }))
      .filter((m) => m.name.length > 0),
    channels: Object.fromEntries(
      (normalized.paymentMethodsConfig || [])
        .filter((m) => m.name && m.name.trim().length > 0)
        .slice(0, 30)
        .map((m) => [
          String(m.name).trim().slice(0, 60),
          String(m.accountAddress || '').trim().slice(0, 160),
        ])
    ),
    updatedAt: null,
  };
}

export function initDatabaseSchema(db: SqlAdapter): void {
  for (const stmt of SCHEMA_STATEMENTS) {
    db.exec(stmt);
  }
  try {
    db.exec('ALTER TABLE rewards ADD COLUMN min_referrals_required INTEGER NOT NULL DEFAULT 0');
  } catch {
    // Column already exists
  }
  const now = Date.now();
  const cfgRow = db.get<{ id: string }>('SELECT id FROM platform_config WHERE id = ?', 'main');
  if (!cfgRow) {
    db.run(
      'INSERT INTO platform_config (id, config_json, updated_at) VALUES (?, ?, ?)',
      'main',
      JSON.stringify(DEFAULT_PLATFORM_CONFIG),
      now
    );
  }
  const pkgCount = db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM packages');
  if (!pkgCount || Number(pkgCount.cnt) === 0) {
    for (let idx = 0; idx < USDT_OFFERS.length; idx++) {
      const offer = USDT_OFFERS[idx];
      db.run(
        `INSERT INTO packages (
          id, category, range_key, provider, amount, profit, reward_rate,
          settlement_mins, verified_merchant, enabled, sort_order, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        offer.id,
        offer.category,
        offer.rangeKey,
        offer.provider,
        offer.amount,
        offer.profit,
        offer.rewardRate,
        offer.settlementMins,
        offer.verifiedMerchant,
        idx + 1,
        now
      );
    }
  }
  const rewardCount = db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM rewards');
  if (!rewardCount || Number(rewardCount.cnt) === 0) {
    const defaultRewards = [
      {
        id: 'rwd_task_complete',
        title: 'টাস্ক কমপ্লিট বোনাস',
        description: 'সফলভাবে টাস্ক সম্পন্ন করে সরাসরি আপনার একাউন্টে অতিরিক্ত নগদ রিওয়ার্ড ক্লেইম করুন।',
        category: 'task_complete',
        rewardAmount: 2.0,
        bonusPercent: 0,
        minDepositRequired: 0,
        minOrdersRequired: 3,
        minReferralsRequired: 0,
        frequency: 'daily',
        badgeText: 'টাস্ক বোনাস',
        enabled: 1,
        sortOrder: 1,
      },
      {
        id: 'rwd_refer_complete',
        title: 'রেফার কমপ্লিট বোনাস (মিনিমাম ৮টি টাস্ক)',
        description: 'টিম সদস্যদের রেফার করুন এবং কমপক্ষে ৮টি টাস্ক সম্পন্ন করে এক্সক্লুসিভ রিওয়ার্ড লুফে নিন।',
        category: 'refer_complete',
        rewardAmount: 5.0,
        bonusPercent: 0,
        minDepositRequired: 0,
        minOrdersRequired: 8,
        minReferralsRequired: 1,
        frequency: 'once',
        badgeText: '৮টি টাস্ক আবশ্যক',
        enabled: 1,
        sortOrder: 2,
      },
      {
        id: 'rwd_deposit_bonus',
        title: 'ডিপোজিট বোনাস',
        description: 'যেকোনো অনুমোদিত ডিপোজিট বা জমার বিপরীতে অতিরিক্ত ব্যালেন্স বোনাস পেয়ে যান।',
        category: 'deposit_bonus',
        rewardAmount: 3.0,
        bonusPercent: 5,
        minDepositRequired: 10,
        minOrdersRequired: 0,
        minReferralsRequired: 0,
        frequency: 'once',
        badgeText: 'জমা বোনাস',
        enabled: 1,
        sortOrder: 3,
      },
    ];
    for (const r of defaultRewards) {
      db.run(
        `INSERT INTO rewards (
          id, title, description, category, reward_amount, bonus_percent,
          min_deposit_required, min_orders_required, min_referrals_required, frequency, badge_text,
          enabled, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        r.id,
        r.title,
        r.description,
        r.category,
        r.rewardAmount,
        r.bonusPercent,
        r.minDepositRequired,
        r.minOrdersRequired,
        r.minReferralsRequired,
        r.frequency,
        r.badgeText,
        r.enabled,
        r.sortOrder,
        now,
        now
      );
    }
  }
}

export function createApiEngine(db: SqlAdapter, env: BackendEnv) {
  const rateBuckets = new Map<string, { count: number; resetAt: number }>();

  function getOrCreateSessionSecret(): string {
    if (env.sessionSecret && env.sessionSecret.trim().length >= 16) {
      return env.sessionSecret.trim();
    }
    const existing = db.get<{ value: string }>('SELECT value FROM app_secrets WHERE id = ?', 'session_secret');
    if (existing?.value) {
      return existing.value;
    }
    const generated = bytesToHex(randomBytes(32));
    db.run('INSERT OR IGNORE INTO app_secrets (id, value) VALUES (?, ?)', 'session_secret', generated);
    const saved = db.get<{ value: string }>('SELECT value FROM app_secrets WHERE id = ?', 'session_secret');
    return saved?.value || generated;
  }

  const SESSION_SECRET = getOrCreateSessionSecret();

  function isEnvAdminConfigured(): boolean {
    return Boolean(env.adminPassword && env.adminPassword.trim().length >= 6);
  }

  function getEnvAdminUsername(): string {
    return (env.adminUsername || 'admin').trim();
  }

  function checkRateLimit(key: string, maxRequests: number, windowMs: number): number {
    const now = Date.now();
    const entry = rateBuckets.get(key);
    if (!entry || now >= entry.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return 0;
    }
    if (entry.count >= maxRequests) {
      return Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    }
    entry.count += 1;
    return 0;
  }

  function readPlatformConfig(): PlatformConfig & { updatedAtMs: number | null } {
    const row = db.get<{ config_json: string; updated_at: number }>(
      'SELECT config_json, updated_at FROM platform_config WHERE id = ?',
      'main'
    );
    if (!row) {
      return { ...DEFAULT_PLATFORM_CONFIG, updatedAt: null, updatedAtMs: null };
    }
    try {
      const parsed = JSON.parse(row.config_json) as Partial<PlatformConfig>;
      return { ...normalizePlatformConfig(parsed), updatedAt: null, updatedAtMs: row.updated_at };
    } catch {
      return { ...DEFAULT_PLATFORM_CONFIG, updatedAt: null, updatedAtMs: row.updated_at };
    }
  }

  async function hashOtp(email: string, purpose: string, code: string): Promise<string> {
    return hmacSha256Hex(SESSION_SECRET, `${email.toLowerCase()}:${purpose}:${code}`);
  }

  async function dispatchOtpEmail(
    email: string,
    code: string,
    purpose: 'verify' | 'reset',
    siteName: string
  ): Promise<{ mode: 'email' | 'preview'; previewCode?: string }> {
    const apiKey = env.resendApiKey?.trim();
    const from = env.resendFrom?.trim() || `${siteName} <onboarding@resend.dev>`;

    if (apiKey) {
      const subject =
        purpose === 'verify'
          ? `${siteName} — Email Verification Code: ${code}`
          : `${siteName} — Password Reset Code: ${code}`;
      const label =
        purpose === 'verify'
          ? 'Use the 6-digit verification code below to verify your email address:'
          : 'Use the 6-digit reset code below to set a new password:';
      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from,
            to: [email],
            subject,
            text: `${label}\n\n${code}\n\nThis code expires in 10 minutes.`,
          }),
        });
        if (resp.ok) {
          return { mode: 'email' };
        }
      } catch {
        // Fall through to graceful fallback handling below
      }
      if (purpose === 'verify' || !env.isProd) {
        return { mode: 'preview', previewCode: code };
      }
      throw new Error('EMAIL_DELIVERY_FAILED');
    }

    if (purpose === 'verify' || !env.isProd) {
      return { mode: 'preview', previewCode: code };
    }

    throw new Error('EMAIL_PROVIDER_NOT_CONFIGURED');
  }

  async function issueEmailOtp(
    email: string,
    purpose: 'verify' | 'reset'
  ): Promise<{ mode: 'email' | 'preview'; previewCode?: string }> {
    const code = String(randomInt(100000, 1000000));
    const now = Date.now();
    const cfg = readPlatformConfig();
    const otpHash = await hashOtp(email, purpose, code);
    db.run('DELETE FROM email_otps WHERE email = ? AND purpose = ?', email, purpose);
    db.run(
      'INSERT INTO email_otps (id, email, purpose, code_hash, attempts, expires_at, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)',
      newId('otp'),
      email,
      purpose,
      otpHash,
      now + OTP_TTL_MS,
      now
    );
    return dispatchOtpEmail(email, code, purpose, cfg.siteName);
  }

  async function verifyEmailOtp(
    email: string,
    purpose: 'verify' | 'reset',
    code: string
  ): Promise<'ok' | 'invalid' | 'expired' | 'locked'> {
    const row = db.get<{ id: string; code_hash: string; attempts: number; expires_at: number }>(
      'SELECT id, code_hash, attempts, expires_at FROM email_otps WHERE email = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1',
      email,
      purpose
    );
    if (!row) return 'invalid';
    if (Number(row.expires_at) <= Date.now()) {
      db.run('DELETE FROM email_otps WHERE id = ?', row.id);
      return 'expired';
    }
    if (Number(row.attempts) >= 5) return 'locked';
    const expected = await hashOtp(email, purpose, code);
    if (!timingSafeEqualStr(String(row.code_hash), expected)) {
      db.run('UPDATE email_otps SET attempts = attempts + 1 WHERE id = ?', row.id);
      return 'invalid';
    }
    db.run('DELETE FROM email_otps WHERE id = ?', row.id);
    return 'ok';
  }

  async function createSession(scope: 'user' | 'admin', userId: string, actorLabel: string): Promise<string> {
    const raw = bytesToBase64Url(randomBytes(32));
    const ttl = scope === 'admin' ? ADMIN_SESSION_TTL_MS : USER_SESSION_TTL_MS;
    const now = Date.now();
    const tokenHash = await sha256Hex(raw);
    db.run(
      'INSERT INTO sessions (token_hash, scope, user_id, actor_label, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      tokenHash,
      scope,
      userId,
      actorLabel,
      now + ttl,
      now
    );
    return raw;
  }

  async function lookupSession(
    rawToken: string | null,
    scope: 'user' | 'admin'
  ): Promise<{ tokenHash: string; userId: string; actorLabel: string } | null> {
    if (!rawToken) return null;
    const tokenHash = await sha256Hex(rawToken);
    const row = db.get<{
      token_hash: string;
      scope: string;
      user_id: string;
      actor_label: string;
      expires_at: number;
    }>(
      'SELECT token_hash, scope, user_id, actor_label, expires_at FROM sessions WHERE token_hash = ?',
      tokenHash
    );
    if (!row || row.scope !== scope) return null;
    if (Number(row.expires_at) <= Date.now()) {
      db.run('DELETE FROM sessions WHERE token_hash = ?', tokenHash);
      return null;
    }
    return { tokenHash: String(row.token_hash), userId: String(row.user_id), actorLabel: String(row.actor_label) };
  }

  const allowedCorsOrigins = new Set(
    String(env.corsOrigins || '')
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter((o) => /^https?:\/\//i.test(o))
  );

  function buildHeaders(reqHeaders: Record<string, string | undefined>, setCookies: string[] = []) {
    const headers: Record<string, string | string[]> = {
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Content-Type': 'application/json; charset=utf-8',
    };
    const origin = (reqHeaders.origin || '').replace(/\/+$/, '');
    if (origin && allowedCorsOrigins.has(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Vary'] = 'Origin';
      headers['Access-Control-Allow-Credentials'] = 'true';
      headers['Access-Control-Allow-Methods'] = 'GET,POST,PUT,PATCH,DELETE,OPTIONS';
      headers['Access-Control-Allow-Headers'] =
        'Content-Type, Authorization, X-Admin-Token, X-Requested-With';
    }
    if (setCookies.length > 0) {
      const isHttps =
        env.isProd ||
        String(reqHeaders['x-forwarded-proto'] || '').toLowerCase().includes('https') ||
        String(reqHeaders.origin || '').toLowerCase().startsWith('https://');
      headers['set-cookie'] = isHttps
        ? setCookies
        : setCookies.map((c) =>
            c
              .replace(/;\s*SameSite=None/gi, '; SameSite=Lax')
              .replace(/;\s*Secure/gi, '')
              .replace(/;\s*Partitioned/gi, '')
          );
    }
    return headers;
  }

  function json(
    reqHeaders: Record<string, string | undefined>,
    status: number,
    body: unknown,
    setCookies: string[] = []
  ): ApiOutgoingResponse {
    return { status, headers: buildHeaders(reqHeaders, setCookies), body };
  }

  function passesCsrfGuard(req: ApiIncomingRequest): boolean {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return true;
    if (req.headers.authorization || req.headers['x-admin-token']) return true;
    if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const origin = req.headers.origin;
    if (origin && host) {
      try {
        if (new URL(origin).host === host) return true;
      } catch {
        // ignore invalid origin
      }
    }
    return false;
  }

  async function requireUser(req: ApiIncomingRequest): Promise<DbRow | ApiOutgoingResponse> {
    const session = await lookupSession(getUserToken(req.headers), 'user');
    if (!session) {
      return json(req.headers, 401, { code: 'UNAUTHORIZED', message: 'Please log in first.' });
    }
    const row = db.get<DbRow>('SELECT * FROM users WHERE uid = ?', session.userId);
    if (!row) {
      return json(req.headers, 401, { code: 'UNAUTHORIZED', message: 'Session expired.' });
    }
    return row;
  }

  async function requireVerifiedUser(req: ApiIncomingRequest): Promise<DbRow | ApiOutgoingResponse> {
    const res = await requireUser(req);
    if ('status' in res && 'body' in res && !('uid' in res)) {
      return res as ApiOutgoingResponse;
    }
    const user = res as DbRow;
    if (!user.email_verified) {
      return json(req.headers, 403, { code: 'EMAIL_NOT_VERIFIED', message: 'Please verify your email first.' });
    }
    return user;
  }

  async function requireAdmin(
    req: ApiIncomingRequest
  ): Promise<{ userId: string; actorLabel: string } | ApiOutgoingResponse> {
    const session = await lookupSession(getAdminToken(req.headers), 'admin');
    if (!session) {
      return json(req.headers, 401, { code: 'ADMIN_UNAUTHORIZED', message: 'Admin authentication required.' });
    }
    return { userId: session.userId, actorLabel: session.actorLabel };
  }

  return async function handleApiRequest(req: ApiIncomingRequest): Promise<ApiOutgoingResponse> {
    const method = req.method.toUpperCase();
    const path = req.path.replace(/\/+$/, '') || '/';
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

    if (method === 'OPTIONS') {
      return { status: 204, headers: buildHeaders(req.headers), body: null };
    }

    if (!passesCsrfGuard(req)) {
      return json(req.headers, 403, { code: 'CSRF_BLOCKED', message: 'Forbidden request origin.' });
    }

    // ---- Public Config ----
    if (method === 'GET' && path === '/api/public/config') {
      const cfg = readPlatformConfig();
      return json(req.headers, 200, {
        siteName: cfg.siteName,
        logoText: cfg.logoText,
        logoUrl: cfg.logoUrl,
        maintenanceMode: cfg.maintenanceMode,
        maintenanceMessage: cfg.maintenanceMessage,
        supportUrl: cfg.supportUrl,
        welcomeBonus: cfg.welcomeBonus,
        dailyCheckInBonus: cfg.dailyCheckInBonus,
      });
    }

    // ---- User Auth ----
    if (method === 'GET' && path === '/api/auth/me') {
      const session = await lookupSession(getUserToken(req.headers), 'user');
      if (!session) return json(req.headers, 200, { user: null });
      const row = db.get<DbRow>('SELECT * FROM users WHERE uid = ?', session.userId);
      if (!row) return json(req.headers, 200, { user: null });
      return json(req.headers, 200, {
        user: {
          uid: String(row.uid),
          email: String(row.email),
          emailVerified: Boolean(row.email_verified),
          isAdmin: Boolean(row.is_admin || row.email === ADMIN_EMAIL),
        },
      });
    }

    if (method === 'POST' && path === '/api/auth/register') {
      try {
        const waitSec = checkRateLimit(`reg:${req.ip}`, 15, 60_000);
        if (waitSec > 0) return json(req.headers, 429, { code: 'TOO_MANY_REQUESTS', retryAfterSec: waitSec });

        const email = String(body.email || '').trim().toLowerCase().slice(0, 160);
        const password = String(body.password || '');
        const rawRef = String(body.referralCode || '')
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 20);
        const lang = body.lang === 'en' ? 'en' : 'bn';

        if (!EMAIL_PATTERN.test(email)) return json(req.headers, 400, { code: 'INVALID_EMAIL' });
        if (!validateStrongPassword(password)) return json(req.headers, 400, { code: 'WEAK_PASSWORD' });

        const existing = db.get<DbRow>('SELECT * FROM users WHERE email = ?', email);
        if (existing) {
          if (Boolean(existing.email_verified)) {
            return json(req.headers, 409, { code: 'EMAIL_IN_USE' });
          }
          const samePassword = await verifyPasswordAsync(
            password,
            String(existing.password_hash),
            String(existing.password_salt),
            env.legacyVerifyPassword
          );
          if (!samePassword) {
            return json(req.headers, 409, { code: 'EMAIL_IN_USE' });
          }
          const existingUid = String(existing.uid);
          db.run('UPDATE users SET language = ?, updated_at = ? WHERE uid = ?', lang, Date.now(), existingUid);
          const delivery = await issueEmailOtp(email, 'verify');
          const token = await createSession('user', existingUid, email);
          const cookie = buildSetCookieHeader(USER_COOKIE_NAME, token, Math.floor(USER_SESSION_TTL_MS / 1000));
          return json(
            req.headers,
            200,
            {
              token,
              user: {
                uid: existingUid,
                email,
                emailVerified: false,
                isAdmin: Boolean(existing.is_admin || email === ADMIN_EMAIL.toLowerCase()),
              },
              deliveryMode: delivery.mode,
              ...(delivery.previewCode ? { previewCode: delivery.previewCode } : {}),
            },
            [cookie]
          );
        }

        let validRef = '';
        if (rawRef.length >= 4) {
          const refOwner = db.get<{ referral_code: string }>(
            'SELECT referral_code FROM users WHERE referral_code = ?',
            rawRef
          );
          if (refOwner) validRef = String(refOwner.referral_code);
        }

        let shortCode = generateShortCode();
        while (db.get('SELECT uid FROM users WHERE short_code = ? OR referral_code = ?', shortCode, shortCode)) {
          shortCode = generateShortCode();
        }

        const uid = newId('usr');
        const now = Date.now();
        const today = getTodayIsoDate();
        const displayName = email.split('@')[0].slice(0, 40) || 'Member';
        const { hash, salt } = await hashPasswordAsync(password);
        const isOwnerEmail = email === ADMIN_EMAIL.toLowerCase() ? 1 : 0;

        db.run(
          `INSERT INTO users (
            uid, short_code, email, password_hash, password_salt,
            email_verified, is_admin, display_name, account_status,
            balance, total_deposit, total_withdraw, total_income,
            today_date, today_deposit, today_deposit_count, today_withdraw, today_withdraw_count, today_income,
            usdt_rate, usdt_bonus_rate, referral_code, referred_by,
            language, welcome_bonus_claimed, daily_checkin_date, created_at, updated_at
          ) VALUES (
            ?, ?, ?, ?, ?,
            0, ?, ?, 'active',
            0, 0, 0, 0,
            ?, 0, 0, 0, 0, 0,
            0, 0, ?, ?,
            ?, 0, '', ?, ?
          )`,
          uid,
          shortCode,
          email,
          hash,
          salt,
          isOwnerEmail,
          displayName,
          today,
          shortCode,
          validRef,
          lang,
          now,
          now
        );

        const delivery = await issueEmailOtp(email, 'verify');
        const token = await createSession('user', uid, email);
        const cookie = buildSetCookieHeader(USER_COOKIE_NAME, token, Math.floor(USER_SESSION_TTL_MS / 1000));

        return json(
          req.headers,
          201,
          {
            token,
            user: { uid, email, emailVerified: false, isAdmin: Boolean(isOwnerEmail) },
            deliveryMode: delivery.mode,
            ...(delivery.previewCode ? { previewCode: delivery.previewCode } : {}),
          },
          [cookie]
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'EMAIL_PROVIDER_NOT_CONFIGURED' || msg === 'EMAIL_DELIVERY_FAILED') {
          return json(req.headers, 503, { code: 'EMAIL_SERVICE_UNAVAILABLE' });
        }
        return json(req.headers, 500, { code: 'SERVER_ERROR' });
      }
    }

    if (method === 'POST' && path === '/api/auth/login') {
      try {
        const waitSec = checkRateLimit(`login:${req.ip}`, 20, 60_000);
        if (waitSec > 0) return json(req.headers, 429, { code: 'TOO_MANY_REQUESTS', retryAfterSec: waitSec });

        const email = String(body.email || '').trim().toLowerCase().slice(0, 160);
        const password = String(body.password || '');
        if (!EMAIL_PATTERN.test(email) || !password) {
          return json(req.headers, 400, { code: 'INVALID_CREDENTIALS' });
        }

        const row = db.get<DbRow>('SELECT * FROM users WHERE email = ?', email);
        if (
          !row ||
          !(await verifyPasswordAsync(
            password,
            String(row.password_hash),
            String(row.password_salt),
            env.legacyVerifyPassword
          ))
        ) {
          return json(req.headers, 401, { code: 'INVALID_CREDENTIALS' });
        }

        const uid = String(row.uid);
        const verified = Boolean(row.email_verified);
        const token = await createSession('user', uid, email);
        const cookie = buildSetCookieHeader(USER_COOKIE_NAME, token, Math.floor(USER_SESSION_TTL_MS / 1000));

        let delivery: { mode: 'email' | 'preview'; previewCode?: string } | null = null;
        if (!verified) {
          delivery = await issueEmailOtp(email, 'verify');
        }

        return json(
          req.headers,
          200,
          {
            token,
            user: {
              uid,
              email,
              emailVerified: verified,
              isAdmin: Boolean(row.is_admin || email === ADMIN_EMAIL.toLowerCase()),
            },
            ...(delivery ? { deliveryMode: delivery.mode } : {}),
            ...(delivery?.previewCode ? { previewCode: delivery.previewCode } : {}),
          },
          [cookie]
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'EMAIL_PROVIDER_NOT_CONFIGURED' || msg === 'EMAIL_DELIVERY_FAILED') {
          return json(req.headers, 503, { code: 'EMAIL_SERVICE_UNAVAILABLE' });
        }
        return json(req.headers, 500, { code: 'SERVER_ERROR' });
      }
    }

    if (method === 'POST' && path === '/api/auth/verify-email') {
      const auth = await requireUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const user = auth as DbRow;
      const email = String(user.email);
      const code = String(body.code || '').replace(/\D/g, '').slice(0, 6);

      if (user.email_verified) {
        return json(req.headers, 200, {
          verified: true,
          user: {
            uid: String(user.uid),
            email,
            emailVerified: true,
            isAdmin: Boolean(user.is_admin || email === ADMIN_EMAIL.toLowerCase()),
          },
        });
      }
      if (code.length !== 6) return json(req.headers, 400, { code: 'INVALID_OTP' });

      const check = await verifyEmailOtp(email, 'verify', code);
      if (check === 'locked') return json(req.headers, 429, { code: 'TOO_MANY_REQUESTS' });
      if (check !== 'ok') {
        return json(req.headers, 400, { code: check === 'expired' ? 'OTP_EXPIRED' : 'INVALID_OTP' });
      }

      db.transaction(() => {
        const fresh = db.get<DbRow>('SELECT * FROM users WHERE uid = ?', String(user.uid))!;
        const now = Date.now();
        const cfg = readPlatformConfig();
        const welcomeBonus = !fresh.welcome_bonus_claimed ? roundMoney(Math.max(0, cfg.welcomeBonus)) : 0;
        const nextBalance = roundMoney(Number(fresh.balance || 0) + welcomeBonus);

        db.run(
          `UPDATE users SET email_verified = 1, welcome_bonus_claimed = 1, balance = ?, updated_at = ? WHERE uid = ?`,
          nextBalance,
          now,
          String(user.uid)
        );
        if (welcomeBonus > 0) {
          db.run(
            `INSERT INTO transactions (
              id, user_id, type, title, amount, bonus_amount, status,
              method, sender_account, reference, order_id, reward_rate, created_at, updated_at
            ) VALUES (?, ?, 'bonus', ?, ?, 0, 'completed', 'System', '', 'WELCOME', '', 0, ?, ?)`,
            newId('tx'),
            String(user.uid),
            fresh.language === 'en' ? 'Welcome Bonus' : 'ওয়েলকাম বোনাস',
            welcomeBonus,
            now,
            now
          );
        }
      });

      return json(req.headers, 200, {
        verified: true,
        user: {
          uid: String(user.uid),
          email,
          emailVerified: true,
          isAdmin: Boolean(user.is_admin || email === ADMIN_EMAIL.toLowerCase()),
        },
      });
    }

    if (method === 'POST' && path === '/api/auth/resend-code') {
      try {
        const auth = await requireUser(req);
        if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
        const user = auth as DbRow;
        const email = String(user.email);
        const waitSec = checkRateLimit(`resend:${email}`, 5, 60_000);
        if (waitSec > 0) return json(req.headers, 429, { code: 'TOO_MANY_REQUESTS', retryAfterSec: waitSec });
        const delivery = await issueEmailOtp(email, 'verify');
        return json(req.headers, 200, {
          ok: true,
          deliveryMode: delivery.mode,
          ...(delivery.previewCode ? { previewCode: delivery.previewCode } : {}),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'EMAIL_PROVIDER_NOT_CONFIGURED' || msg === 'EMAIL_DELIVERY_FAILED') {
          return json(req.headers, 503, { code: 'EMAIL_SERVICE_UNAVAILABLE' });
        }
        return json(req.headers, 500, { code: 'SERVER_ERROR' });
      }
    }

    if (method === 'POST' && path === '/api/auth/forgot-password') {
      try {
        const waitSec = checkRateLimit(`forgot:${req.ip}`, 8, 60_000);
        if (waitSec > 0) return json(req.headers, 429, { code: 'TOO_MANY_REQUESTS', retryAfterSec: waitSec });
        const email = String(body.email || '').trim().toLowerCase().slice(0, 160);
        if (!EMAIL_PATTERN.test(email)) return json(req.headers, 400, { code: 'INVALID_EMAIL' });
        const row = db.get<{ uid: string }>('SELECT uid FROM users WHERE email = ?', email);
        if (!row) return json(req.headers, 200, { ok: true, deliveryMode: 'email' });
        const delivery = await issueEmailOtp(email, 'reset');
        return json(req.headers, 200, {
          ok: true,
          deliveryMode: delivery.mode,
          ...(delivery.previewCode ? { previewCode: delivery.previewCode } : {}),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'EMAIL_PROVIDER_NOT_CONFIGURED' || msg === 'EMAIL_DELIVERY_FAILED') {
          return json(req.headers, 503, { code: 'EMAIL_SERVICE_UNAVAILABLE' });
        }
        return json(req.headers, 500, { code: 'SERVER_ERROR' });
      }
    }

    if (method === 'POST' && path === '/api/auth/reset-password') {
      const email = String(body.email || '').trim().toLowerCase().slice(0, 160);
      const code = String(body.code || '').replace(/\D/g, '').slice(0, 6);
      const newPassword = String(body.newPassword || '');
      if (!EMAIL_PATTERN.test(email) || code.length !== 6) return json(req.headers, 400, { code: 'INVALID_OTP' });
      if (!validateStrongPassword(newPassword)) return json(req.headers, 400, { code: 'WEAK_PASSWORD' });
      const row = db.get<{ uid: string }>('SELECT uid FROM users WHERE email = ?', email);
      if (!row) return json(req.headers, 400, { code: 'INVALID_OTP' });

      const check = await verifyEmailOtp(email, 'reset', code);
      if (check === 'locked') return json(req.headers, 429, { code: 'TOO_MANY_REQUESTS' });
      if (check !== 'ok') {
        return json(req.headers, 400, { code: check === 'expired' ? 'OTP_EXPIRED' : 'INVALID_OTP' });
      }

      const { hash, salt } = await hashPasswordAsync(newPassword);
      const now = Date.now();
      db.transaction(() => {
        db.run('UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE uid = ?', hash, salt, now, String(row.uid));
        db.run('DELETE FROM sessions WHERE user_id = ? AND scope = ?', String(row.uid), 'user');
      });
      return json(req.headers, 200, { ok: true });
    }

    if (method === 'POST' && path === '/api/auth/logout') {
      const token = getUserToken(req.headers);
      if (token) {
        db.run('DELETE FROM sessions WHERE token_hash = ?', await sha256Hex(token));
      }
      return json(req.headers, 200, { ok: true }, [buildSetCookieHeader(USER_COOKIE_NAME, '', 0)]);
    }

    // ---- User Wallet Bootstrap & Mutations ----
    if (method === 'GET' && path === '/api/bootstrap') {
      const auth = await requireVerifiedUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const user = auth as DbRow;
      const uid = String(user.uid);
      const profile = mapUserRow(user);
      const platformConfig = readPlatformConfig();
      const packages = db.all('SELECT * FROM packages ORDER BY sort_order ASC, amount ASC LIMIT 100').map(mapPackageRow);
      const transactions = db
        .all('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 80', uid)
        .map(mapTxRow);
      const orders = db.all('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 80', uid).map(mapOrderRow);
      const paymentMethods = db
        .all('SELECT * FROM payment_methods WHERE user_id = ? ORDER BY is_default DESC, created_at DESC LIMIT 30', uid)
        .map(mapMethodRow);
      const supportMessages = db
        .all('SELECT * FROM support_messages WHERE user_id = ? ORDER BY created_at ASC LIMIT 80', uid)
        .map(mapSupportRow);
      const notifications = db
        .all(
          "SELECT * FROM notifications WHERE target_user_id = 'ALL' OR target_user_id = ? ORDER BY created_at DESC LIMIT 40",
          uid
        )
        .map(mapNotifRow);
      const teamRow = db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM users WHERE referred_by = ?', profile.referralCode);
      const teamUserRows = db.all(
        'SELECT uid, short_code, email, display_name, total_deposit, total_income, created_at FROM users WHERE referred_by = ? ORDER BY created_at DESC LIMIT 100',
        profile.referralCode
      );
      const lvl1Percent = platformConfig.referralLevels[0]?.percent ?? 5;
      const teamMembers = teamUserRows.map((u: any) => {
        const dep = Number(u.total_deposit || 0);
        const commRow = db.get<{ sum_comm: number }>(
          "SELECT SUM(amount) as sum_comm FROM transactions WHERE user_id = ? AND type = 'bonus' AND method = 'Referral' AND sender_account = ?",
          uid,
          String(u.short_code)
        );
        const recordedComm = Number(commRow?.sum_comm || 0);
        const calculatedComm = roundMoney((dep * lvl1Percent) / 100);
        const commissionEarned = recordedComm > 0 ? roundMoney(recordedComm) : calculatedComm;
        return {
          uid: String(u.uid),
          shortCode: String(u.short_code),
          emailMasked: maskEmail(String(u.email)),
          displayName: String(u.display_name),
          totalDeposit: dep,
          totalIncome: Number(u.total_income || 0),
          commissionEarned,
          createdAtMs: Number(u.created_at),
        };
      });
      const rewards = db
        .all('SELECT * FROM rewards WHERE enabled = 1 ORDER BY sort_order ASC, created_at DESC LIMIT 60')
        .map(mapRewardRow);
      const claimRows = db.all<{ reward_id: string; claim_count: number; last_claimed_date: string }>(
        'SELECT reward_id, COUNT(*) as claim_count, MAX(claimed_date) as last_claimed_date FROM reward_claims WHERE user_id = ? GROUP BY reward_id',
        uid
      );
      const rewardClaims: Record<string, { claimCount: number; lastClaimedDate: string }> = {};
      for (const r of claimRows) {
        rewardClaims[String(r.reward_id)] = {
          claimCount: Number(r.claim_count || 0),
          lastClaimedDate: String(r.last_claimed_date || ''),
        };
      }
      const completedOrderRow = db.get<{ cnt: number }>(
        "SELECT COUNT(*) as cnt FROM orders WHERE user_id = ? AND status = 'completed'",
        uid
      );

      return json(req.headers, 200, {
        profile,
        platformConfig,
        packages,
        transactions,
        orders,
        paymentMethods,
        supportMessages,
        notifications,
        rewards,
        rewardClaims,
        completedOrderCount: Number(completedOrderRow?.cnt || 0),
        teamCount: Number(teamRow?.cnt || 0),
        teamMembers,
      });
    }

    if (method === 'PATCH' && path === '/api/user/preferences') {
      const auth = await requireVerifiedUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const uid = String((auth as DbRow).uid);
      const now = Date.now();
      if (body.language === 'bn' || body.language === 'en') {
        db.run('UPDATE users SET language = ?, updated_at = ? WHERE uid = ?', body.language, now, uid);
      }
      if (typeof body.displayName === 'string') {
        const clean = body.displayName.trim().slice(0, 80);
        if (clean.length >= 1) {
          db.run('UPDATE users SET display_name = ?, updated_at = ? WHERE uid = ?', clean, now, uid);
        }
      }
      const updated = db.get<DbRow>('SELECT * FROM users WHERE uid = ?', uid)!;
      return json(req.headers, 200, { profile: mapUserRow(updated) });
    }

    if (method === 'POST' && path === '/api/user/daily-checkin') {
      const auth = await requireVerifiedUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const user = auth as DbRow;
      if (user.account_status === 'suspended') {
        return json(req.headers, 403, { code: 'ACCOUNT_SUSPENDED', message: 'Your account is suspended.' });
      }
      const uid = String(user.uid);
      const lang = body.lang === 'en' ? 'en' : 'bn';
      const today = getTodayIsoDate();
      const cfg = readPlatformConfig();
      const bonus = roundMoney(Math.max(0.01, Math.min(100, cfg.dailyCheckInBonus || 0.25)));

      try {
        db.transaction(() => {
          const fresh = db.get<DbRow>('SELECT * FROM users WHERE uid = ?', uid)!;
          if (fresh.daily_checkin_date === today) throw new Error('ALREADY_CLAIMED');
          const now = Date.now();
          const sameDay = fresh.today_date === today;
          db.run(
            `UPDATE users SET balance = ?, total_income = ?, today_date = ?, today_income = ?,
              today_deposit = ?, today_deposit_count = ?, today_withdraw = ?, today_withdraw_count = ?,
              daily_checkin_date = ?, updated_at = ? WHERE uid = ?`,
            roundMoney(Number(fresh.balance || 0) + bonus),
            roundMoney(Number(fresh.total_income || 0) + bonus),
            today,
            roundMoney((sameDay ? Number(fresh.today_income || 0) : 0) + bonus),
            sameDay ? Number(fresh.today_deposit || 0) : 0,
            sameDay ? Number(fresh.today_deposit_count || 0) : 0,
            sameDay ? Number(fresh.today_withdraw || 0) : 0,
            sameDay ? Number(fresh.today_withdraw_count || 0) : 0,
            today,
            now,
            uid
          );
          db.run(
            `INSERT INTO transactions (
              id, user_id, type, title, amount, bonus_amount, status,
              method, sender_account, reference, order_id, reward_rate, created_at, updated_at
            ) VALUES (?, ?, 'bonus', ?, ?, 0, 'completed', 'Daily Check-In', '', ?, '', 0, ?, ?)`,
            newId('tx'),
            uid,
            lang === 'en' ? 'Daily Check-In Bonus' : 'দৈনিক চেক-ইন বোনাস',
            bonus,
            `CHK-${today}`,
            now,
            now
          );
        });
        return json(req.headers, 200, { ok: true, bonus });
      } catch (err) {
        if (err instanceof Error && err.message === 'ALREADY_CLAIMED') {
          return json(req.headers, 409, { code: 'ALREADY_CLAIMED' });
        }
        return json(req.headers, 500, { code: 'SERVER_ERROR' });
      }
    }

    if (method === 'POST' && path === '/api/deposits') {
      const auth = await requireVerifiedUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const user = auth as DbRow;
      if (user.account_status === 'suspended') {
        return json(req.headers, 403, { code: 'ACCOUNT_SUSPENDED', message: 'Your account is suspended.' });
      }
      const uid = String(user.uid);
      const cfg = readPlatformConfig();
      const amount = roundMoney(Number(body.amount));
      const payMethod = String(body.method || '').trim().slice(0, 60);
      const senderAccount = String(body.senderAccount || '').trim().slice(0, 100);
      const reference = String(body.reference || '').trim().slice(0, 120);
      const lang = body.lang === 'en' ? 'en' : 'bn';

      if (!Number.isFinite(amount) || amount < cfg.minDeposit || amount > 100000) {
        return json(req.headers, 400, { code: 'INVALID_AMOUNT' });
      }
      if (!payMethod || reference.length < 4) {
        return json(req.headers, 400, { code: 'INVALID_INPUT' });
      }

      const txId = newId('tx');
      const revId = newId('rev');
      const now = Date.now();
      const today = getTodayIsoDate();
      const rewardRate = roundMoney(Math.max(0, Math.min(100, Number(cfg.defaultBonusRate) || 0)));
      const bonusAmount = rewardRate > 0 ? roundMoney((amount * rewardRate) / 100) : 0;

      db.transaction(() => {
        const fresh = db.get<DbRow>('SELECT * FROM users WHERE uid = ?', uid)!;
        const sameDay = fresh.today_date === today;
        db.run(
          `INSERT INTO transactions (
            id, user_id, type, title, amount, bonus_amount, status,
            method, sender_account, reference, order_id, reward_rate, created_at, updated_at
          ) VALUES (?, ?, 'deposit', ?, ?, ?, 'pending', ?, ?, ?, '', ?, ?, ?)`,
          txId,
          uid,
          lang === 'en' ? 'Deposit' : 'জমা',
          amount,
          bonusAmount,
          payMethod,
          senderAccount,
          reference,
          rewardRate,
          now,
          now
        );
        db.run(
          `INSERT INTO pending_reviews (
            id, user_id, user_short_code, user_email_masked, kind, tx_id, order_id,
            amount, bonus_amount, reward_rate, method, sender_account, reference,
            status, admin_note, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'deposit', ?, '', ?, ?, ?, ?, ?, ?, 'pending', '', ?, ?)`,
          revId,
          uid,
          String(fresh.short_code),
          maskEmail(String(fresh.email)),
          txId,
          amount,
          bonusAmount,
          rewardRate,
          payMethod,
          senderAccount,
          reference,
          now,
          now
        );
        db.run(
          `UPDATE users SET today_date = ?, today_deposit = ?, today_deposit_count = ?,
            today_withdraw = ?, today_withdraw_count = ?, today_income = ?, updated_at = ? WHERE uid = ?`,
          today,
          sameDay ? Number(fresh.today_deposit || 0) : 0,
          (sameDay ? Number(fresh.today_deposit_count || 0) : 0) + 1,
          sameDay ? Number(fresh.today_withdraw || 0) : 0,
          sameDay ? Number(fresh.today_withdraw_count || 0) : 0,
          sameDay ? Number(fresh.today_income || 0) : 0,
          now,
          uid
        );
      });
      return json(req.headers, 201, { ok: true, txId, bonusAmount, rewardRate });
    }

    const depositCancelMatch = /^\/api\/deposits\/([^/]+)\/cancel$/.exec(path);
    if (method === 'POST' && depositCancelMatch) {
      const auth = await requireVerifiedUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const uid = String((auth as DbRow).uid);
      const txId = decodeURIComponent(depositCancelMatch[1]);
      const now = Date.now();
      const tx = db.get<DbRow>(
        "SELECT * FROM transactions WHERE id = ? AND user_id = ? AND type = 'deposit' AND status = 'pending'",
        txId,
        uid
      );
      if (!tx) return json(req.headers, 404, { code: 'NOT_FOUND' });
      db.transaction(() => {
        db.run("UPDATE transactions SET status = 'cancelled', updated_at = ? WHERE id = ?", now, txId);
        db.run(
          "UPDATE pending_reviews SET status = 'cancelled', updated_at = ? WHERE tx_id = ? AND user_id = ? AND status = 'pending'",
          now,
          txId,
          uid
        );
      });
      return json(req.headers, 200, { ok: true });
    }

    if (method === 'POST' && path === '/api/withdrawals') {
      const auth = await requireVerifiedUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const user = auth as DbRow;
      if (user.account_status === 'suspended') {
        return json(req.headers, 403, { code: 'ACCOUNT_SUSPENDED', message: 'Your account is suspended.' });
      }
      const uid = String(user.uid);
      const cfg = readPlatformConfig();
      const amount = roundMoney(Number(body.amount));
      const payMethod = String(body.method || '').trim().slice(0, 60);
      const destination = String(body.destination || '').trim().slice(0, 120);
      const lang = body.lang === 'en' ? 'en' : 'bn';

      if (!Number.isFinite(amount) || amount < cfg.minWithdraw || amount > 100000) {
        return json(req.headers, 400, { code: 'INVALID_AMOUNT' });
      }
      if (!payMethod || destination.length < 4) {
        return json(req.headers, 400, { code: 'INVALID_INPUT' });
      }

      try {
        const txId = newId('tx');
        const revId = newId('rev');
        const now = Date.now();
        const today = getTodayIsoDate();

        db.transaction(() => {
          const fresh = db.get<DbRow>('SELECT * FROM users WHERE uid = ?', uid)!;
          const balance = roundMoney(Number(fresh.balance || 0));
          if (balance < amount) throw new Error('INSUFFICIENT_BALANCE');
          const sameDay = fresh.today_date === today;

          db.run(
            `UPDATE users SET balance = ?, total_withdraw = ?, today_date = ?, today_deposit = ?, today_deposit_count = ?,
              today_withdraw = ?, today_withdraw_count = ?, today_income = ?, updated_at = ? WHERE uid = ?`,
            roundMoney(balance - amount),
            roundMoney(Number(fresh.total_withdraw || 0) + amount),
            today,
            sameDay ? Number(fresh.today_deposit || 0) : 0,
            sameDay ? Number(fresh.today_deposit_count || 0) : 0,
            roundMoney((sameDay ? Number(fresh.today_withdraw || 0) : 0) + amount),
            (sameDay ? Number(fresh.today_withdraw_count || 0) : 0) + 1,
            sameDay ? Number(fresh.today_income || 0) : 0,
            now,
            uid
          );
          db.run(
            `INSERT INTO transactions (
              id, user_id, type, title, amount, bonus_amount, status,
              method, sender_account, reference, order_id, reward_rate, created_at, updated_at
            ) VALUES (?, ?, 'withdraw', ?, ?, 0, 'pending', ?, ?, ?, '', 0, ?, ?)`,
            txId,
            uid,
            lang === 'en' ? 'Withdraw' : 'উত্তোলন',
            amount,
            payMethod,
            destination,
            destination,
            now,
            now
          );
          db.run(
            `INSERT INTO pending_reviews (
              id, user_id, user_short_code, user_email_masked, kind, tx_id, order_id,
              amount, bonus_amount, reward_rate, method, sender_account, reference,
              status, admin_note, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'withdraw', ?, '', ?, 0, 0, ?, ?, ?, 'pending', '', ?, ?)`,
            revId,
            uid,
            String(fresh.short_code),
            maskEmail(String(fresh.email)),
            txId,
            amount,
            payMethod,
            destination,
            destination,
            now,
            now
          );
        });
        return json(req.headers, 201, { ok: true, txId });
      } catch (err) {
        if (err instanceof Error && err.message === 'INSUFFICIENT_BALANCE') {
          return json(req.headers, 400, { code: 'INSUFFICIENT_BALANCE' });
        }
        return json(req.headers, 500, { code: 'SERVER_ERROR' });
      }
    }

    const withdrawCancelMatch = /^\/api\/withdrawals\/([^/]+)\/cancel$/.exec(path);
    if (method === 'POST' && withdrawCancelMatch) {
      const auth = await requireVerifiedUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const uid = String((auth as DbRow).uid);
      const txId = decodeURIComponent(withdrawCancelMatch[1]);
      const now = Date.now();
      const today = getTodayIsoDate();

      try {
        db.transaction(() => {
          const tx = db.get<DbRow>(
            "SELECT * FROM transactions WHERE id = ? AND user_id = ? AND type = 'withdraw' AND status = 'pending'",
            txId,
            uid
          );
          if (!tx) throw new Error('NOT_FOUND');
          const amount = roundMoney(Number(tx.amount));
          const fresh = db.get<DbRow>('SELECT * FROM users WHERE uid = ?', uid)!;
          const sameDay = fresh.today_date === today;

          db.run("UPDATE transactions SET status = 'cancelled', updated_at = ? WHERE id = ?", now, txId);
          db.run(
            "UPDATE pending_reviews SET status = 'cancelled', updated_at = ? WHERE tx_id = ? AND user_id = ? AND status = 'pending'",
            now,
            txId,
            uid
          );
          db.run(
            'UPDATE users SET balance = ?, total_withdraw = ?, today_withdraw = ?, updated_at = ? WHERE uid = ?',
            roundMoney(Number(fresh.balance || 0) + amount),
            roundMoney(Math.max(0, Number(fresh.total_withdraw || 0) - amount)),
            sameDay ? roundMoney(Math.max(0, Number(fresh.today_withdraw || 0) - amount)) : 0,
            now,
            uid
          );
        });
        return json(req.headers, 200, { ok: true });
      } catch (err) {
        if (err instanceof Error && err.message === 'NOT_FOUND') {
          return json(req.headers, 404, { code: 'NOT_FOUND' });
        }
        return json(req.headers, 500, { code: 'SERVER_ERROR' });
      }
    }

    if (method === 'POST' && path === '/api/orders') {
      const auth = await requireVerifiedUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const user = auth as DbRow;
      if (user.account_status === 'suspended') {
        return json(req.headers, 403, { code: 'ACCOUNT_SUSPENDED', message: 'Your account is suspended.' });
      }
      const uid = String(user.uid);
      const offerId = String(body.offerId || '');
      const network = String(body.network || '').trim().slice(0, 60);
      const lang = body.lang === 'en' ? 'en' : 'bn';

      const existingOpen = db.get("SELECT id FROM orders WHERE user_id = ? AND status = 'awaiting_payment' LIMIT 1", uid);
      if (existingOpen) return json(req.headers, 409, { code: 'OPEN_ORDER_EXISTS' });

      const pkgRow = db.get<DbRow>('SELECT * FROM packages WHERE id = ? AND enabled = 1', offerId);
      const offer = pkgRow ? mapPackageRow(pkgRow) : USDT_OFFERS.find((o) => o.id === offerId);
      if (!offer) return json(req.headers, 404, { code: 'OFFER_NOT_FOUND' });

      const cfg = readPlatformConfig();
      const receiverAddress = String(cfg.channels[network] || '').trim() || 'Contact Support';
      const orderId = newId('ord');
      const txId = newId('tx');
      const now = Date.now();
      const expiresAt = now + Math.max(5, cfg.orderExpiryMinutes || 15) * 60_000;

      db.transaction(() => {
        db.run(
          `INSERT INTO transactions (
            id, user_id, type, title, amount, bonus_amount, status,
            method, sender_account, reference, order_id, reward_rate, created_at, updated_at
          ) VALUES (?, ?, 'buy_usd', ?, ?, ?, 'awaiting_payment', ?, '', '', ?, ?, ?, ?)`,
          txId,
          uid,
          lang === 'en' ? 'Buy USD' : 'USD কেনা',
          offer.amount,
          offer.profit,
          network || offer.provider,
          orderId,
          offer.rewardRate,
          now,
          now
        );
        db.run(
          `INSERT INTO orders (
            id, user_id, category, range_key, provider, network, receiver_address,
            amount, profit, reward_rate, status, tx_id, tx_hash, sender_account,
            expires_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'awaiting_payment', ?, '', '', ?, ?, ?)`,
          orderId,
          uid,
          offer.category,
          offer.rangeKey,
          offer.provider,
          network || 'Binance Pay',
          receiverAddress,
          offer.amount,
          offer.profit,
          offer.rewardRate,
          txId,
          expiresAt,
          now,
          now
        );
      });
      const created = db.get<DbRow>('SELECT * FROM orders WHERE id = ?', orderId)!;
      return json(req.headers, 201, { order: mapOrderRow(created) });
    }

    const orderProofMatch = /^\/api\/orders\/([^/]+)\/proof$/.exec(path);
    if (method === 'POST' && orderProofMatch) {
      const auth = await requireVerifiedUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const user = auth as DbRow;
      if (user.account_status === 'suspended') {
        return json(req.headers, 403, { code: 'ACCOUNT_SUSPENDED', message: 'Your account is suspended.' });
      }
      const uid = String(user.uid);
      const orderId = decodeURIComponent(orderProofMatch[1]);
      const network = String(body.network || '').trim().slice(0, 60);
      const senderAccount = String(body.senderAccount || '').trim().slice(0, 100);
      const txHash = String(body.txHash || '').trim().slice(0, 120);
      if (senderAccount.length < 3 || txHash.length < 6) {
        return json(req.headers, 400, { code: 'INVALID_INPUT' });
      }

      const order = db.get<DbRow>(
        "SELECT * FROM orders WHERE id = ? AND user_id = ? AND status = 'awaiting_payment'",
        orderId,
        uid
      );
      if (!order) return json(req.headers, 404, { code: 'NOT_FOUND' });

      const cfg = readPlatformConfig();
      const chosenNet = network || String(order.network);
      const receiverAddress = String(cfg.channels[chosenNet] || order.receiver_address || '');
      const now = Date.now();

      db.transaction(() => {
        db.run(
          `UPDATE orders SET status = 'submitted', network = ?, receiver_address = ?, tx_hash = ?, sender_account = ?, updated_at = ? WHERE id = ?`,
          chosenNet,
          receiverAddress,
          txHash,
          senderAccount,
          now,
          orderId
        );
        db.run(
          `UPDATE transactions SET status = 'pending', method = ?, sender_account = ?, reference = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
          chosenNet,
          senderAccount,
          txHash,
          now,
          String(order.tx_id),
          uid
        );
        db.run(
          `INSERT INTO pending_reviews (
            id, user_id, user_short_code, user_email_masked, kind, tx_id, order_id,
            amount, bonus_amount, reward_rate, method, sender_account, reference,
            status, admin_note, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'buy_usd', ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', ?, ?)`,
          newId('rev'),
          uid,
          String(user.short_code),
          maskEmail(String(user.email)),
          String(order.tx_id),
          orderId,
          Number(order.amount),
          Number(order.profit),
          Number(order.reward_rate),
          chosenNet,
          senderAccount,
          txHash,
          now,
          now
        );
      });
      return json(req.headers, 200, { ok: true });
    }

    const orderCancelMatch = /^\/api\/orders\/([^/]+)\/cancel$/.exec(path);
    if (method === 'POST' && orderCancelMatch) {
      const auth = await requireVerifiedUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const uid = String((auth as DbRow).uid);
      const orderId = decodeURIComponent(orderCancelMatch[1]);
      const order = db.get<DbRow>(
        "SELECT * FROM orders WHERE id = ? AND user_id = ? AND status = 'awaiting_payment'",
        orderId,
        uid
      );
      if (!order) return json(req.headers, 404, { code: 'NOT_FOUND' });
      const now = Date.now();
      db.transaction(() => {
        db.run("UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ?", now, orderId);
        db.run(
          "UPDATE transactions SET status = 'cancelled', updated_at = ? WHERE id = ? AND user_id = ?",
          now,
          String(order.tx_id),
          uid
        );
      });
      return json(req.headers, 200, { ok: true });
    }

    if (method === 'POST' && path === '/api/payment-methods') {
      const auth = await requireVerifiedUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const uid = String((auth as DbRow).uid);
      const provider = String(body.provider || '').trim().slice(0, 60);
      const label = String(body.label || '').trim().slice(0, 60);
      const accountNumber = String(body.accountNumber || '').trim().slice(0, 100);
      const accountHolder = String(body.accountHolder || '').trim().slice(0, 80);
      if (!provider || !label || accountNumber.length < 4 || !accountHolder) {
        return json(req.headers, 400, { code: 'INVALID_INPUT' });
      }
      const existing = db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM payment_methods WHERE user_id = ?', uid);
      const now = Date.now();
      const id = newId('pm');
      db.run(
        `INSERT INTO payment_methods (
          id, user_id, provider, label, account_number, account_holder, is_default, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        uid,
        provider,
        label,
        accountNumber,
        accountHolder,
        Number(existing?.cnt || 0) === 0 ? 1 : 0,
        now,
        now
      );
      return json(req.headers, 201, { ok: true, id });
    }

    const pmDefaultMatch = /^\/api\/payment-methods\/([^/]+)\/default$/.exec(path);
    if (method === 'PATCH' && pmDefaultMatch) {
      const auth = await requireVerifiedUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const uid = String((auth as DbRow).uid);
      const id = decodeURIComponent(pmDefaultMatch[1]);
      const now = Date.now();
      db.transaction(() => {
        db.run('UPDATE payment_methods SET is_default = 0, updated_at = ? WHERE user_id = ?', now, uid);
        db.run('UPDATE payment_methods SET is_default = 1, updated_at = ? WHERE id = ? AND user_id = ?', now, id, uid);
      });
      return json(req.headers, 200, { ok: true });
    }

    const pmDeleteMatch = /^\/api\/payment-methods\/([^/]+)$/.exec(path);
    if (method === 'DELETE' && pmDeleteMatch) {
      const auth = await requireVerifiedUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const uid = String((auth as DbRow).uid);
      const id = decodeURIComponent(pmDeleteMatch[1]);
      db.run('DELETE FROM payment_methods WHERE id = ? AND user_id = ?', id, uid);
      return json(req.headers, 200, { ok: true });
    }

    if (method === 'POST' && path === '/api/support') {
      const auth = await requireVerifiedUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const uid = String((auth as DbRow).uid);
      const text = String(body.text || '').trim().slice(0, 600);
      const autoReply = String(body.autoReply || '').trim().slice(0, 600);
      if (!text) return json(req.headers, 400, { code: 'INVALID_INPUT' });
      const now = Date.now();
      db.transaction(() => {
        db.run("INSERT INTO support_messages (id, user_id, sender, text, created_at) VALUES (?, ?, 'user', ?, ?)", newId('msg'), uid, text, now);
        if (autoReply) {
          db.run("INSERT INTO support_messages (id, user_id, sender, text, created_at) VALUES (?, ?, 'support', ?, ?)", newId('msg'), uid, autoReply, now + 200);
        }
      });
      return json(req.headers, 201, { ok: true });
    }

    const rewardClaimMatch = /^\/api\/rewards\/([^/]+)\/claim$/.exec(path);
    if (method === 'POST' && rewardClaimMatch) {
      const auth = await requireVerifiedUser(req);
      if ('status' in auth && 'body' in auth && !('uid' in auth)) return auth as ApiOutgoingResponse;
      const user = auth as DbRow;
      if (user.account_status === 'suspended') {
        return json(req.headers, 403, { code: 'ACCOUNT_SUSPENDED', message: 'Your account is suspended.' });
      }
      const uid = String(user.uid);
      const rewardId = decodeURIComponent(rewardClaimMatch[1]);
      const lang = body.lang === 'en' ? 'en' : 'bn';
      const today = getTodayIsoDate();

      try {
        let creditedAmount = 0;
        db.transaction(() => {
          const reward = db.get<DbRow>('SELECT * FROM rewards WHERE id = ? AND enabled = 1', rewardId);
          if (!reward) throw new Error('NOT_FOUND');

          const fresh = db.get<DbRow>('SELECT * FROM users WHERE uid = ?', uid)!;
          const totalDeposit = roundMoney(Number(fresh.total_deposit || 0));
          const minDep = roundMoney(Number(reward.min_deposit_required || 0));
          const minOrd = Math.max(0, Math.round(Number(reward.min_orders_required || 0)));
          const minRef = Math.max(0, Math.round(Number(reward.min_referrals_required || 0)));

          if (totalDeposit < minDep) throw new Error('DEPOSIT_REQUIREMENT_NOT_MET');

          const completedRow = db.get<{ cnt: number }>(
            "SELECT COUNT(*) as cnt FROM orders WHERE user_id = ? AND status = 'completed'",
            uid
          );
          const completedOrders = Number(completedRow?.cnt || 0);
          if (completedOrders < minOrd) throw new Error('ORDER_REQUIREMENT_NOT_MET');

          if (minRef > 0) {
            const teamRow = db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM users WHERE referred_by = ?', String(fresh.referral_code || ''));
            const teamCount = Number(teamRow?.cnt || 0);
            if (teamCount < minRef) throw new Error('REFERRAL_REQUIREMENT_NOT_MET');
          }

          const freq = String(reward.frequency || 'once');
          const totalClaimsRow = db.get<{ cnt: number }>(
            'SELECT COUNT(*) as cnt FROM reward_claims WHERE user_id = ? AND reward_id = ?',
            uid,
            rewardId
          );
          const totalClaims = Number(totalClaimsRow?.cnt || 0);

          if (freq === 'once') {
            if (totalClaims > 0) throw new Error('ALREADY_CLAIMED');
          } else if (freq === 'daily') {
            const todayRow = db.get<{ cnt: number }>(
              'SELECT COUNT(*) as cnt FROM reward_claims WHERE user_id = ? AND reward_id = ? AND claimed_date = ?',
              uid,
              rewardId,
              today
            );
            if (Number(todayRow?.cnt || 0) > 0) throw new Error('ALREADY_CLAIMED');
          } else {
            if (minOrd > 0) {
              const allowedClaims = Math.floor(completedOrders / minOrd);
              if (totalClaims >= allowedClaims) throw new Error('ALREADY_CLAIMED');
            } else {
              const todayRow = db.get<{ cnt: number }>(
                'SELECT COUNT(*) as cnt FROM reward_claims WHERE user_id = ? AND reward_id = ? AND claimed_date = ?',
                uid,
                rewardId,
                today
              );
              if (Number(todayRow?.cnt || 0) > 0) throw new Error('ALREADY_CLAIMED');
            }
          }

          creditedAmount = roundMoney(Math.max(0, Number(reward.reward_amount || 0)));
          if (creditedAmount <= 0) throw new Error('NO_FIXED_REWARD');

          const now = Date.now();
          const sameDay = fresh.today_date === today;
          db.run(
            `UPDATE users SET balance = ?, total_income = ?, today_date = ?, today_income = ?,
              today_deposit = ?, today_deposit_count = ?, today_withdraw = ?, today_withdraw_count = ?,
              updated_at = ? WHERE uid = ?`,
            roundMoney(Number(fresh.balance || 0) + creditedAmount),
            roundMoney(Number(fresh.total_income || 0) + creditedAmount),
            today,
            roundMoney((sameDay ? Number(fresh.today_income || 0) : 0) + creditedAmount),
            sameDay ? Number(fresh.today_deposit || 0) : 0,
            sameDay ? Number(fresh.today_deposit_count || 0) : 0,
            sameDay ? Number(fresh.today_withdraw || 0) : 0,
            sameDay ? Number(fresh.today_withdraw_count || 0) : 0,
            now,
            uid
          );

          db.run(
            'INSERT INTO reward_claims (id, user_id, reward_id, claimed_date, amount, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            newId('rcl'),
            uid,
            rewardId,
            today,
            creditedAmount,
            now
          );

          db.run(
            `INSERT INTO transactions (
              id, user_id, type, title, amount, bonus_amount, status,
              method, sender_account, reference, order_id, reward_rate, created_at, updated_at
            ) VALUES (?, ?, 'bonus', ?, ?, 0, 'completed', ?, '', ?, '', ?, ?, ?)`,
            newId('tx'),
            uid,
            String(reward.title || (lang === 'en' ? 'Reward Bonus' : 'পুরস্কার বোনাস')).slice(0, 80),
            creditedAmount,
            'Reward',
            `RWD-${rewardId.slice(-6).toUpperCase()}`,
            roundMoney(Number(reward.bonus_percent || 0)),
            now,
            now
          );
        });
        return json(req.headers, 200, { ok: true, amount: creditedAmount });
      } catch (err) {
        if (err instanceof Error) {
          if (err.message === 'NOT_FOUND') return json(req.headers, 404, { code: 'NOT_FOUND' });
          if (err.message === 'ALREADY_CLAIMED') return json(req.headers, 409, { code: 'ALREADY_CLAIMED' });
          if (
            err.message === 'DEPOSIT_REQUIREMENT_NOT_MET' ||
            err.message === 'ORDER_REQUIREMENT_NOT_MET' ||
            err.message === 'NO_FIXED_REWARD'
          ) {
            return json(req.headers, 400, { code: err.message });
          }
        }
        return json(req.headers, 500, { code: 'SERVER_ERROR' });
      }
    }

    // ---- Admin Authentication Routes (/admin) ----
    if (method === 'GET' && path === '/api/admin/auth/status') {
      const envManaged = isEnvAdminConfigured();
      const vaultRow = db.get<{ username: string; updated_by: string; updated_at: number }>(
        'SELECT username, updated_by, updated_at FROM admin_vault WHERE id = ?',
        'vault'
      );
      const session = await lookupSession(getAdminToken(req.headers), 'admin');
      const needsSetup = !envManaged && !vaultRow;
      return json(req.headers, 200, {
        needsSetup,
        authenticated: Boolean(session),
        envManaged,
        actorLabel: session?.actorLabel || '',
        vault: session
          ? envManaged
            ? { username: getEnvAdminUsername(), updatedBy: 'Environment Secret', updatedAtMs: null, envManaged: true }
            : vaultRow
            ? {
                username: String(vaultRow.username),
                updatedBy: String(vaultRow.updated_by),
                updatedAtMs: Number(vaultRow.updated_at),
                envManaged: false,
              }
            : null
          : null,
      });
    }

    if (method === 'POST' && path === '/api/admin/auth/setup') {
      if (isEnvAdminConfigured()) return json(req.headers, 409, { code: 'ALREADY_CONFIGURED' });
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      if (!USERNAME_PATTERN.test(username) || password.length < 6 || password.length > 64) {
        return json(req.headers, 400, { code: 'INVALID_INPUT' });
      }
      try {
        const now = Date.now();
        const { hash, salt } = await hashPasswordAsync(password);
        db.transaction(() => {
          const existing = db.get('SELECT id FROM admin_vault WHERE id = ?', 'vault');
          if (existing) throw new Error('ALREADY_CONFIGURED');
          db.run(
            'INSERT INTO admin_vault (id, username, password_hash, password_salt, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
            'vault',
            username,
            hash,
            salt,
            username,
            now
          );
        });
        const token = await createSession('admin', 'vault_owner', username);
        const cookie = buildSetCookieHeader(ADMIN_COOKIE_NAME, token, Math.floor(ADMIN_SESSION_TTL_MS / 1000));
        return json(req.headers, 201, { ok: true, token, username }, [cookie]);
      } catch (err) {
        if (err instanceof Error && err.message === 'ALREADY_CONFIGURED') {
          return json(req.headers, 409, { code: 'ALREADY_CONFIGURED' });
        }
        return json(req.headers, 500, { code: 'SERVER_ERROR' });
      }
    }

    if (method === 'POST' && path === '/api/admin/auth/login') {
      const waitSec = checkRateLimit(`admin_login:${req.ip}`, 5, 30_000);
      if (waitSec > 0) return json(req.headers, 429, { code: 'TOO_MANY_REQUESTS', retryAfterSec: waitSec });
      const identifier = String(body.username || '').trim();
      const password = String(body.password || '');
      if (!identifier || !password) return json(req.headers, 401, { code: 'INVALID_CREDENTIALS' });

      if (isEnvAdminConfigured()) {
        const envUser = getEnvAdminUsername().toLowerCase();
        const envPass = env.adminPassword!.trim();
        if (timingSafeEqualStr(identifier.toLowerCase(), envUser) && timingSafeEqualStr(password, envPass)) {
          rateBuckets.delete(`admin_login:${req.ip}`);
          const token = await createSession('admin', 'vault_owner', getEnvAdminUsername());
          const cookie = buildSetCookieHeader(ADMIN_COOKIE_NAME, token, Math.floor(ADMIN_SESSION_TTL_MS / 1000));
          return json(req.headers, 200, { ok: true, token, username: getEnvAdminUsername() }, [cookie]);
        }
      } else {
        const vault = db.get<DbRow>('SELECT * FROM admin_vault WHERE id = ?', 'vault');
        if (
          vault &&
          timingSafeEqualStr(identifier.toLowerCase(), String(vault.username).toLowerCase()) &&
          (await verifyPasswordAsync(
            password,
            String(vault.password_hash),
            String(vault.password_salt),
            env.legacyVerifyPassword
          ))
        ) {
          rateBuckets.delete(`admin_login:${req.ip}`);
          const token = await createSession('admin', 'vault_owner', String(vault.username));
          const cookie = buildSetCookieHeader(ADMIN_COOKIE_NAME, token, Math.floor(ADMIN_SESSION_TTL_MS / 1000));
          return json(req.headers, 200, { ok: true, token, username: String(vault.username) }, [cookie]);
        }
      }

      if (EMAIL_PATTERN.test(identifier.toLowerCase())) {
        const userRow = db.get<DbRow>(
          'SELECT * FROM users WHERE email = ? AND is_admin = 1 AND email_verified = 1',
          identifier.toLowerCase()
        );
        if (
          userRow &&
          (await verifyPasswordAsync(
            password,
            String(userRow.password_hash),
            String(userRow.password_salt),
            env.legacyVerifyPassword
          ))
        ) {
          rateBuckets.delete(`admin_login:${req.ip}`);
          const token = await createSession('admin', String(userRow.uid), String(userRow.email));
          const cookie = buildSetCookieHeader(ADMIN_COOKIE_NAME, token, Math.floor(ADMIN_SESSION_TTL_MS / 1000));
          return json(req.headers, 200, { ok: true, token, username: String(userRow.email) }, [cookie]);
        }
      }

      return json(req.headers, 401, { code: 'INVALID_CREDENTIALS' });
    }

    if (method === 'POST' && path === '/api/admin/auth/logout') {
      const token = getAdminToken(req.headers);
      if (token) {
        db.run('DELETE FROM sessions WHERE token_hash = ?', await sha256Hex(token));
      }
      return json(req.headers, 200, { ok: true }, [buildSetCookieHeader(ADMIN_COOKIE_NAME, '', 0)]);
    }

    if (method === 'POST' && path === '/api/admin/auth/change-credentials') {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      if (isEnvAdminConfigured()) return json(req.headers, 409, { code: 'ENV_MANAGED' });
      const currentPassword = String(body.currentPassword || '');
      const newUsername = String(body.newUsername || '').trim();
      const newPassword = String(body.newPassword || '');
      if (!USERNAME_PATTERN.test(newUsername) || newPassword.length < 6 || newPassword.length > 64) {
        return json(req.headers, 400, { code: 'INVALID_INPUT' });
      }
      const vault = db.get<DbRow>('SELECT * FROM admin_vault WHERE id = ?', 'vault');
      if (
        vault &&
        !(await verifyPasswordAsync(
          currentPassword,
          String(vault.password_hash),
          String(vault.password_salt),
          env.legacyVerifyPassword
        ))
      ) {
        return json(req.headers, 401, { code: 'INVALID_CURRENT_PASSWORD' });
      }

      const { hash, salt } = await hashPasswordAsync(newPassword);
      const now = Date.now();
      const actor = adminAuth.actorLabel || newUsername;
      db.run(
        `INSERT INTO admin_vault (id, username, password_hash, password_salt, updated_by, updated_at)
         VALUES ('vault', ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           username = excluded.username,
           password_hash = excluded.password_hash,
           password_salt = excluded.password_salt,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`,
        newUsername,
        hash,
        salt,
        actor,
        now
      );
      return json(req.headers, 200, { ok: true, username: newUsername });
    }

    // ---- Admin Management Routes ----
    if (method === 'GET' && path === '/api/admin/bootstrap') {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      const config = readPlatformConfig();
      const reviews = db.all('SELECT * FROM pending_reviews ORDER BY created_at DESC LIMIT 120').map(mapReviewRow);
      const users = db.all('SELECT * FROM users ORDER BY created_at DESC LIMIT 200').map(mapUserRow);
      const packages = db.all('SELECT * FROM packages ORDER BY sort_order ASC, amount ASC LIMIT 120').map(mapPackageRow);
      const rewards = db.all('SELECT * FROM rewards ORDER BY sort_order ASC, created_at DESC LIMIT 80').map(mapRewardRow);
      const notifications = db.all('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 80').map(mapNotifRow);
      const adminMembers = db
        .all('SELECT uid, email, display_name, admin_added_by, admin_added_at, created_at FROM users WHERE is_admin = 1')
        .map((r) => ({
          uid: String(r.uid),
          email: String(r.email),
          displayName: String(r.display_name),
          addedBy: String(r.admin_added_by || 'System'),
          createdAtMs: Number(r.admin_added_at || r.created_at),
        }));
      const envManaged = isEnvAdminConfigured();
      const vaultRow = db.get<{ username: string; updated_by: string; updated_at: number }>(
        'SELECT username, updated_by, updated_at FROM admin_vault WHERE id = ?',
        'vault'
      );
      return json(req.headers, 200, {
        currentUid: adminAuth.userId,
        adminEmail: adminAuth.actorLabel,
        adminVault: envManaged
          ? { username: getEnvAdminUsername(), updatedBy: 'Environment Secret', updatedAtMs: null, envManaged: true }
          : vaultRow
          ? {
              username: String(vaultRow.username),
              updatedBy: String(vaultRow.updated_by),
              updatedAtMs: Number(vaultRow.updated_at),
              envManaged: false,
            }
          : null,
        adminMembers,
        reviews,
        users,
        packages,
        rewards,
        notifications,
        config,
      });
    }

    const resolveMatch = /^\/api\/admin\/reviews\/([^/]+)\/resolve$/.exec(path);
    if (method === 'POST' && resolveMatch) {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      const reviewId = decodeURIComponent(resolveMatch[1]);
      const decision = body.decision === 'approved' ? 'approved' : body.decision === 'rejected' ? 'rejected' : null;
      const adminNote = String(body.adminNote || '').trim().slice(0, 200);
      if (!decision) return json(req.headers, 400, { code: 'INVALID_DECISION' });

      try {
        db.transaction(() => {
          const review = db.get<DbRow>("SELECT * FROM pending_reviews WHERE id = ? AND status = 'pending'", reviewId);
          if (!review) throw new Error('NOT_FOUND');
          const now = Date.now();
          const today = getTodayIsoDate();
          const targetUid = String(review.user_id);
          const user = db.get<DbRow>('SELECT * FROM users WHERE uid = ?', targetUid);
          if (!user) throw new Error('USER_NOT_FOUND');

          const txStatus = decision === 'approved' ? 'completed' : 'cancelled';
          const amount = roundMoney(Number(review.amount));
          const bonus = roundMoney(Number(review.bonus_amount || 0));
          const kind = String(review.kind);
          const sameDay = user.today_date === today;

          db.run('UPDATE pending_reviews SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?', decision, adminNote, now, reviewId);
          db.run('UPDATE transactions SET status = ?, updated_at = ? WHERE id = ?', txStatus, now, String(review.tx_id));
          if (kind === 'buy_usd' && review.order_id) {
            db.run('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?', txStatus, now, String(review.order_id));
          }

          if (decision === 'approved') {
            if (kind === 'deposit') {
              const depositTotalCredit = roundMoney(amount + Math.max(0, bonus));
              const depositBonus = roundMoney(Math.max(0, bonus));
              db.run(
                'UPDATE users SET balance = ?, total_deposit = ?, total_income = ?, today_date = ?, today_deposit = ?, today_income = ?, updated_at = ? WHERE uid = ?',
                roundMoney(Number(user.balance || 0) + depositTotalCredit),
                roundMoney(Number(user.total_deposit || 0) + amount),
                roundMoney(Number(user.total_income || 0) + depositBonus),
                today,
                roundMoney((sameDay ? Number(user.today_deposit || 0) : 0) + amount),
                roundMoney((sameDay ? Number(user.today_income || 0) : 0) + depositBonus),
                now,
                targetUid
              );
            } else if (kind === 'buy_usd') {
              const totalCredit = roundMoney(amount + bonus);
              db.run(
                'UPDATE users SET balance = ?, total_income = ?, today_date = ?, today_income = ?, updated_at = ? WHERE uid = ?',
                roundMoney(Number(user.balance || 0) + totalCredit),
                roundMoney(Number(user.total_income || 0) + bonus),
                today,
                roundMoney((sameDay ? Number(user.today_income || 0) : 0) + bonus),
                now,
                targetUid
              );
            }

            const cfg = readPlatformConfig();
            if (cfg.referralEnabled && (kind === 'deposit' || kind === 'buy_usd') && cfg.referralLevels.length > 0) {
              let currentRefCode = String(user.referred_by || '');
              const visited = new Set<string>([targetUid]);
              for (const lvl of cfg.referralLevels) {
                if (!currentRefCode || lvl.percent <= 0) break;
                const upline = db.get<DbRow>('SELECT * FROM users WHERE referral_code = ?', currentRefCode);
                if (!upline || visited.has(String(upline.uid))) break;
                visited.add(String(upline.uid));
                const commission = roundMoney((amount * lvl.percent) / 100);
                if (commission >= 0.01) {
                  const upSameDay = upline.today_date === today;
                  db.run(
                    'UPDATE users SET balance = ?, total_income = ?, today_date = ?, today_income = ?, updated_at = ? WHERE uid = ?',
                    roundMoney(Number(upline.balance || 0) + commission),
                    roundMoney(Number(upline.total_income || 0) + commission),
                    today,
                    roundMoney((upSameDay ? Number(upline.today_income || 0) : 0) + commission),
                    now,
                    String(upline.uid)
                  );
                  db.run(
                    `INSERT INTO transactions (
                      id, user_id, type, title, amount, bonus_amount, status,
                      method, sender_account, reference, order_id, reward_rate, created_at, updated_at
                    ) VALUES (?, ?, 'bonus', ?, ?, 0, 'completed', ?, ?, ?, '', ?, ?, ?)`,
                    newId('tx'),
                    String(upline.uid),
                    `রেফার কমিশন (${lvl.label})`,
                    commission,
                    'Referral',
                    String(user.short_code),
                    `REF-L${lvl.level}-${reviewId.slice(-6)}`,
                    lvl.percent,
                    now,
                    now
                  );
                }
                currentRefCode = String(upline.referred_by || '');
              }
            }
          } else if (kind === 'withdraw') {
            db.run(
              'UPDATE users SET balance = ?, total_withdraw = ?, today_withdraw = ?, updated_at = ? WHERE uid = ?',
              roundMoney(Number(user.balance || 0) + amount),
              roundMoney(Math.max(0, Number(user.total_withdraw || 0) - amount)),
              sameDay ? roundMoney(Math.max(0, Number(user.today_withdraw || 0) - amount)) : 0,
              now,
              targetUid
            );
          }
        });
        return json(req.headers, 200, { ok: true });
      } catch (err) {
        if (err instanceof Error && (err.message === 'NOT_FOUND' || err.message === 'USER_NOT_FOUND')) {
          return json(req.headers, 404, { code: err.message });
        }
        return json(req.headers, 500, { code: 'SERVER_ERROR' });
      }
    }

    const adjustBalanceMatch = /^\/api\/admin\/users\/([^/]+)\/balance$/.exec(path);
    if (method === 'POST' && adjustBalanceMatch) {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      const targetUid = decodeURIComponent(adjustBalanceMatch[1]);
      const direction = body.direction === 'debit' ? 'debit' : 'credit';
      const amount = roundMoney(Number(body.amount));
      const reason =
        String(body.reason || '').trim().slice(0, 80) || (direction === 'credit' ? 'Admin Bonus' : 'Admin Adjustment');
      if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
        return json(req.headers, 400, { code: 'INVALID_AMOUNT' });
      }
      try {
        db.transaction(() => {
          const user = db.get<DbRow>('SELECT * FROM users WHERE uid = ?', targetUid);
          if (!user) throw new Error('NOT_FOUND');
          const now = Date.now();
          const current = roundMoney(Number(user.balance || 0));
          const next = direction === 'credit' ? roundMoney(current + amount) : roundMoney(Math.max(0, current - amount));
          db.run('UPDATE users SET balance = ?, updated_at = ? WHERE uid = ?', next, now, targetUid);
          db.run(
            `INSERT INTO transactions (
              id, user_id, type, title, amount, bonus_amount, status,
              method, sender_account, reference, order_id, reward_rate, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, 0, 'completed', 'Admin', ?, ?, '', 0, ?, ?)`,
            newId('tx'),
            targetUid,
            direction === 'credit' ? 'bonus' : 'withdraw',
            reason,
            amount,
            adminAuth.actorLabel,
            `ADM-${Date.now().toString(36).toUpperCase()}`,
            now,
            now
          );
        });
        return json(req.headers, 200, { ok: true });
      } catch (err) {
        if (err instanceof Error && err.message === 'NOT_FOUND') {
          return json(req.headers, 404, { code: 'NOT_FOUND' });
        }
        return json(req.headers, 500, { code: 'SERVER_ERROR' });
      }
    }

    const userStatusMatch = /^\/api\/admin\/users\/([^/]+)\/status$/.exec(path);
    if (method === 'PATCH' && userStatusMatch) {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      const targetUid = decodeURIComponent(userStatusMatch[1]);
      const status = body.status === 'suspended' ? 'suspended' : 'active';
      db.run('UPDATE users SET account_status = ?, updated_at = ? WHERE uid = ?', status, Date.now(), targetUid);
      return json(req.headers, 200, { ok: true });
    }

    const adminVerifyEmailMatch = /^\/api\/admin\/users\/([^/]+)\/verify-email$/.exec(path);
    if (method === 'POST' && adminVerifyEmailMatch) {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      const targetUid = decodeURIComponent(adminVerifyEmailMatch[1]);
      try {
        db.transaction(() => {
          const fresh = db.get<DbRow>('SELECT * FROM users WHERE uid = ?', targetUid);
          if (!fresh) throw new Error('NOT_FOUND');
          if (fresh.email_verified) return;
          const now = Date.now();
          const cfg = readPlatformConfig();
          const welcomeBonus = !fresh.welcome_bonus_claimed ? roundMoney(Math.max(0, cfg.welcomeBonus)) : 0;
          const nextBalance = roundMoney(Number(fresh.balance || 0) + welcomeBonus);
          db.run(
            'UPDATE users SET email_verified = 1, welcome_bonus_claimed = 1, balance = ?, updated_at = ? WHERE uid = ?',
            nextBalance,
            now,
            targetUid
          );
          db.run('DELETE FROM email_otps WHERE email = ? AND purpose = ?', String(fresh.email), 'verify');
          if (welcomeBonus > 0) {
            db.run(
              `INSERT INTO transactions (
                id, user_id, type, title, amount, bonus_amount, status,
                method, sender_account, reference, order_id, reward_rate, created_at, updated_at
              ) VALUES (?, ?, 'bonus', ?, ?, 0, 'completed', 'System', '', 'WELCOME', '', 0, ?, ?)`,
              newId('tx'),
              targetUid,
              fresh.language === 'en' ? 'Welcome Bonus' : 'ওয়েলকাম বোনাস',
              welcomeBonus,
              now,
              now
            );
          }
        });
        return json(req.headers, 200, { ok: true });
      } catch (err) {
        if (err instanceof Error && err.message === 'NOT_FOUND') {
          return json(req.headers, 404, { code: 'NOT_FOUND' });
        }
        return json(req.headers, 500, { code: 'SERVER_ERROR' });
      }
    }

    if (method === 'POST' && path === '/api/admin/packages') {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      const id =
        String(body.id || newId('pkg'))
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 60) || newId('pkg');
      const category = body.category === 'usdt' ? 'usdt' : 'usdt_task';
      const provider = body.provider === 'OKX' || body.provider === 'Bybit' ? body.provider : 'Binance';
      const amount = roundMoney(Number(body.amount));
      const profit = roundMoney(Math.max(0, Number.isFinite(Number(body.profit)) ? Number(body.profit) : 0));
      const rewardRate = roundMoney(
        Math.max(0, Number.isFinite(Number(body.rewardRate)) ? Number(body.rewardRate) : 0)
      );
      const settlementMins = Math.max(1, Math.min(1440, Math.round(Number(body.settlementMins) || 15)));
      const verifiedMerchant = String(body.verifiedMerchant || 'Verified Merchant').trim().slice(0, 60) || 'Verified Merchant';
      const enabled = body.enabled === false ? 0 : 1;
      const sortOrder = Math.max(0, Math.min(10000, Math.round(Number(body.sortOrder) || 0)));

      if (!Number.isFinite(amount) || amount <= 0 || amount > 100000 || !Number.isFinite(profit) || profit < 0) {
        return json(req.headers, 400, { code: 'INVALID_AMOUNT' });
      }
      const rangeKey = deriveRangeKey(amount);
      const now = Date.now();
      db.run(
        `INSERT INTO packages (
          id, category, range_key, provider, amount, profit, reward_rate,
          settlement_mins, verified_merchant, enabled, sort_order, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          category = excluded.category,
          range_key = excluded.range_key,
          provider = excluded.provider,
          amount = excluded.amount,
          profit = excluded.profit,
          reward_rate = excluded.reward_rate,
          settlement_mins = excluded.settlement_mins,
          verified_merchant = excluded.verified_merchant,
          enabled = excluded.enabled,
          sort_order = excluded.sort_order,
          updated_at = excluded.updated_at`,
        id,
        category,
        rangeKey,
        provider,
        amount,
        profit,
        rewardRate,
        settlementMins,
        verifiedMerchant,
        enabled,
        sortOrder,
        now
      );
      return json(req.headers, 200, { ok: true, id });
    }

    const pkgDeleteMatch = /^\/api\/admin\/packages\/([^/]+)$/.exec(path);
    if (method === 'DELETE' && pkgDeleteMatch) {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      db.run('DELETE FROM packages WHERE id = ?', decodeURIComponent(pkgDeleteMatch[1]));
      return json(req.headers, 200, { ok: true });
    }

    if (method === 'POST' && path === '/api/admin/packages/seed') {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      const now = Date.now();
      db.transaction(() => {
        for (let idx = 0; idx < USDT_OFFERS.length; idx++) {
          const offer = USDT_OFFERS[idx];
          db.run(
            `INSERT OR IGNORE INTO packages (
              id, category, range_key, provider, amount, profit, reward_rate,
              settlement_mins, verified_merchant, enabled, sort_order, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
            offer.id,
            offer.category,
            offer.rangeKey,
            offer.provider,
            offer.amount,
            offer.profit,
            offer.rewardRate,
            offer.settlementMins,
            offer.verifiedMerchant,
            idx + 1,
            now
          );
        }
      });
      return json(req.headers, 200, { ok: true });
    }

    if (method === 'POST' && path === '/api/admin/rewards') {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      const id =
        String(body.id || newId('rwd'))
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 60) || newId('rwd');
      const title = String(body.title || '').trim().slice(0, 80);
      const description = String(body.description || '').trim().slice(0, 260);
      const category =
        body.category === 'task_complete' ||
        body.category === 'refer_complete' ||
        body.category === 'deposit_bonus' ||
        body.category === 'package_bonus' ||
        body.category === 'milestone'
          ? body.category
          : 'promo';
      const rewardAmount = roundMoney(
        Math.max(0, Math.min(100000, Number.isFinite(Number(body.rewardAmount)) ? Number(body.rewardAmount) : 0))
      );
      const bonusPercent = roundMoney(
        Math.max(0, Math.min(500, Number.isFinite(Number(body.bonusPercent)) ? Number(body.bonusPercent) : 0))
      );
      const minDepositRequired = roundMoney(
        Math.max(
          0,
          Math.min(100000, Number.isFinite(Number(body.minDepositRequired)) ? Number(body.minDepositRequired) : 0)
        )
      );
      const minOrdersRequired = Math.max(
        0,
        Math.min(10000, Math.round(Number.isFinite(Number(body.minOrdersRequired)) ? Number(body.minOrdersRequired) : 0))
      );
      const minReferralsRequired = Math.max(
        0,
        Math.min(10000, Math.round(Number.isFinite(Number(body.minReferralsRequired)) ? Number(body.minReferralsRequired) : 0))
      );
      const frequency =
        body.frequency === 'daily' || body.frequency === 'unlimited' ? body.frequency : 'once';
      const badgeText = String(body.badgeText || '').trim().slice(0, 32);
      const enabled = body.enabled === false ? 0 : 1;
      const sortOrder = Math.max(0, Math.min(10000, Math.round(Number(body.sortOrder) || 0)));

      if (!title) {
        return json(req.headers, 400, { code: 'INVALID_INPUT' });
      }
      if (rewardAmount <= 0 && bonusPercent <= 0) {
        return json(req.headers, 400, { code: 'INVALID_AMOUNT' });
      }

      const now = Date.now();
      db.run(
        `INSERT INTO rewards (
          id, title, description, category, reward_amount, bonus_percent,
          min_deposit_required, min_orders_required, min_referrals_required, frequency, badge_text,
          enabled, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          description = excluded.description,
          category = excluded.category,
          reward_amount = excluded.reward_amount,
          bonus_percent = excluded.bonus_percent,
          min_deposit_required = excluded.min_deposit_required,
          min_orders_required = excluded.min_orders_required,
          min_referrals_required = excluded.min_referrals_required,
          frequency = excluded.frequency,
          badge_text = excluded.badge_text,
          enabled = excluded.enabled,
          sort_order = excluded.sort_order,
          updated_at = excluded.updated_at`,
        id,
        title,
        description,
        category,
        rewardAmount,
        bonusPercent,
        minDepositRequired,
        minOrdersRequired,
        minReferralsRequired,
        frequency,
        badgeText,
        enabled,
        sortOrder,
        now,
        now
      );
      return json(req.headers, 200, { ok: true, id });
    }

    const rewardDeleteMatch = /^\/api\/admin\/rewards\/([^/]+)$/.exec(path);
    if (method === 'DELETE' && rewardDeleteMatch) {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      const rewardId = decodeURIComponent(rewardDeleteMatch[1]);
      db.transaction(() => {
        db.run('DELETE FROM rewards WHERE id = ?', rewardId);
        db.run('DELETE FROM reward_claims WHERE reward_id = ?', rewardId);
      });
      return json(req.headers, 200, { ok: true });
    }

    if (method === 'PUT' && path === '/api/admin/config') {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      const sanitized = sanitizeConfigInput(body as Partial<PlatformConfig>);
      const now = Date.now();
      db.run(
        `INSERT INTO platform_config (id, config_json, updated_at)
         VALUES ('main', ?, ?)
         ON CONFLICT(id) DO UPDATE SET config_json = excluded.config_json, updated_at = excluded.updated_at`,
        JSON.stringify(sanitized),
        now
      );
      return json(req.headers, 200, { ok: true, config: { ...sanitized, updatedAtMs: now } });
    }

    if (method === 'POST' && path === '/api/admin/notifications') {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      const targetUserId = String(body.targetUserId || 'ALL').trim().slice(0, 128) || 'ALL';
      const title = String(body.title || '').trim().slice(0, 100);
      const notifBody = String(body.body || '').trim().slice(0, 500);
      const kind = body.kind === 'bonus' || body.kind === 'order' || body.kind === 'warning' ? body.kind : 'info';
      if (!title || !notifBody) return json(req.headers, 400, { code: 'INVALID_INPUT' });
      const id = newId('ntf');
      db.run(
        'INSERT INTO notifications (id, target_user_id, title, body, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        id,
        targetUserId,
        title,
        notifBody,
        kind,
        Date.now()
      );
      return json(req.headers, 201, { ok: true, id });
    }

    const notifDeleteMatch = /^\/api\/admin\/notifications\/([^/]+)$/.exec(path);
    if (method === 'DELETE' && notifDeleteMatch) {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      db.run('DELETE FROM notifications WHERE id = ?', decodeURIComponent(notifDeleteMatch[1]));
      return json(req.headers, 200, { ok: true });
    }

    if (method === 'POST' && path === '/api/admin/members') {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      const targetUid = String(body.uid || '').trim();
      const user = db.get('SELECT uid FROM users WHERE uid = ?', targetUid);
      if (!user) return json(req.headers, 404, { code: 'NOT_FOUND' });
      db.run(
        'UPDATE users SET is_admin = 1, admin_added_by = ?, admin_added_at = ? WHERE uid = ?',
        adminAuth.actorLabel || 'Admin',
        Date.now(),
        targetUid
      );
      return json(req.headers, 200, { ok: true });
    }

    const memberDeleteMatch = /^\/api\/admin\/members\/([^/]+)$/.exec(path);
    if (method === 'DELETE' && memberDeleteMatch) {
      const adminAuth = await requireAdmin(req);
      if ('status' in adminAuth) return adminAuth;
      const targetUid = decodeURIComponent(memberDeleteMatch[1]).trim();
      if (targetUid === adminAuth.userId) return json(req.headers, 400, { code: 'CANNOT_REMOVE_SELF' });
      const user = db.get<{ email: string }>('SELECT email FROM users WHERE uid = ?', targetUid);
      if (user && String(user.email).toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
        return json(req.headers, 403, { code: 'PROTECTED_OWNER' });
      }
      db.transaction(() => {
        db.run("UPDATE users SET is_admin = 0, admin_added_by = '', admin_added_at = NULL WHERE uid = ?", targetUid);
        db.run("DELETE FROM sessions WHERE user_id = ? AND scope = 'admin'", targetUid);
      });
      return json(req.headers, 200, { ok: true });
    }

    return json(req.headers, 404, { code: 'API_NOT_FOUND' });
  };
}
