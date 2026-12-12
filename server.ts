import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { USDT_OFFERS } from './src/data/catalog.ts';
import {
  ADMIN_EMAIL,
  DEFAULT_PLATFORM_CONFIG,
  deriveRangeKey,
  getTodayIsoDate,
  isSafeHttpsUrl,
  maskEmail,
  normalizePlatformConfig,
  roundMoney,
  type PlatformConfig,
} from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const USER_COOKIE_NAME = 'iep_session';
const ADMIN_COOKIE_NAME = 'iep_admin_session';
const USER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ADMIN_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,40}$/;

// ---- SQLite Database Initialization ----
const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const dbPath = path.join(dataDir, 'earningpay.db');
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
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
  );

  CREATE TABLE IF NOT EXISTS email_otps (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    purpose TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_email_otps_lookup ON email_otps (email, purpose, created_at);

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    scope TEXT NOT NULL,
    user_id TEXT NOT NULL,
    actor_label TEXT NOT NULL DEFAULT '',
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_vault (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS platform_config (
    id TEXT PRIMARY KEY,
    config_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS packages (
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
  );

  CREATE TABLE IF NOT EXISTS transactions (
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
  );

  CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions (user_id, created_at);

  CREATE TABLE IF NOT EXISTS orders (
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
  );

  CREATE INDEX IF NOT EXISTS idx_orders_user ON orders (user_id, created_at);

  CREATE TABLE IF NOT EXISTS payment_methods (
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
  );

  CREATE TABLE IF NOT EXISTS support_messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    sender TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users (uid) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS pending_reviews (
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
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    target_user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'info',
    created_at INTEGER NOT NULL
  );
`);

// ---- Seed initial platform config & default packages if empty ----
function seedDefaults(): void {
  const now = Date.now();
  const cfgRow = db.prepare('SELECT id FROM platform_config WHERE id = ?').get('main');
  if (!cfgRow) {
    db.prepare('INSERT INTO platform_config (id, config_json, updated_at) VALUES (?, ?, ?)').run(
      'main',
      JSON.stringify(DEFAULT_PLATFORM_CONFIG),
      now
    );
  }
  const pkgCount = db.prepare('SELECT COUNT(*) as cnt FROM packages').get() as { cnt: number };
  if (pkgCount.cnt === 0) {
    const insertPkg = db.prepare(`
      INSERT INTO packages (
        id, category, range_key, provider, amount, profit, reward_rate,
        settlement_mins, verified_merchant, enabled, sort_order, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    USDT_OFFERS.forEach((offer, idx) => {
      insertPkg.run(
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
    });
  }
}
seedDefaults();

// ---- Security & Crypto Helpers ----
function hashPassword(password: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyPassword(password: string, expectedHash: string, salt: string): boolean {
  const { hash } = hashPassword(password, salt);
  return timingSafeEqualStr(hash, expectedHash);
}

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function hashOtp(email: string, purpose: string, code: string): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${email.toLowerCase()}:${purpose}:${code}`)
    .digest('hex');
}

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(7).toString('hex')}`;
}

function generateShortCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return out;
}

function isEnvAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length >= 8);
}

function getEnvAdminUsername(): string {
  return (process.env.ADMIN_USERNAME || 'admin').trim();
}

function validateStrongPassword(pw: string): boolean {
  return (
    typeof pw === 'string' &&
    pw.length >= 8 &&
    pw.length <= 32 &&
    /[A-Z]/.test(pw) &&
    /[a-z]/.test(pw) &&
    /[0-9]/.test(pw)
  );
}

// ---- Simple In-Memory Sliding-Window Rate Limiter ----
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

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

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

// ---- Cookie & Session Helpers ----
function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function setSessionCookie(res: Response, name: string, token: string, maxAgeSec: number): void {
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
    'SameSite=None',
    'Secure',
    'Partitioned',
  ];
  res.append('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: Response, name: string): void {
  const parts = [
    `${name}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    'SameSite=None',
    'Secure',
    'Partitioned',
  ];
  res.append('Set-Cookie', parts.join('; '));
}

function createSession(scope: 'user' | 'admin', userId: string, actorLabel: string): string {
  const raw = crypto.randomBytes(32).toString('base64url');
  const ttl = scope === 'admin' ? ADMIN_SESSION_TTL_MS : USER_SESSION_TTL_MS;
  const now = Date.now();
  db.prepare(
    'INSERT INTO sessions (token_hash, scope, user_id, actor_label, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(hashToken(raw), scope, userId, actorLabel, now + ttl, now);
  return raw;
}

function readBearerToken(req: Request, headerName = 'authorization'): string | null {
  const value = req.headers[headerName];
  if (typeof value !== 'string') return null;
  if (headerName === 'authorization') {
    const match = /^Bearer\s+(.+)$/i.exec(value.trim());
    return match ? match[1].trim() : null;
  }
  return value.trim() || null;
}

function lookupSession(
  rawToken: string | null,
  scope: 'user' | 'admin'
): { tokenHash: string; userId: string; actorLabel: string } | null {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      'SELECT token_hash, scope, user_id, actor_label, expires_at FROM sessions WHERE token_hash = ?'
    )
    .get(tokenHash) as
    | { token_hash: string; scope: string; user_id: string; actor_label: string; expires_at: number }
    | undefined;
  if (!row || row.scope !== scope) return null;
  if (row.expires_at <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return { tokenHash: row.token_hash, userId: row.user_id, actorLabel: row.actor_label };
}

function getUserToken(req: Request): string | null {
  return readBearerToken(req, 'authorization') || parseCookies(req)[USER_COOKIE_NAME] || null;
}

function getAdminToken(req: Request): string | null {
  return readBearerToken(req, 'x-admin-token') || parseCookies(req)[ADMIN_COOKIE_NAME] || null;
}

// ---- Transaction Wrapper ----
function runInTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// ---- Optional Real Email OTP Delivery via Resend HTTPS API ----
async function dispatchOtpEmail(
  email: string,
  code: string,
  purpose: 'verify' | 'reset',
  siteName: string
): Promise<{ mode: 'email' | 'preview'; previewCode?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM?.trim() || `${siteName} <onboarding@resend.dev>`;

  if (apiKey) {
    const subject =
      purpose === 'verify'
        ? `${siteName} — Email Verification Code: ${code}`
        : `${siteName} — Password Reset Code: ${code}`;
    const label =
      purpose === 'verify'
        ? 'Use the 6-digit verification code below to verify your email address:'
        : 'Use the 6-digit reset code below to set a new password:';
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
    if (!resp.ok) {
      throw new Error('EMAIL_DELIVERY_FAILED');
    }
    return { mode: 'email' };
  }

  if (!IS_PROD) {
    return { mode: 'preview', previewCode: code };
  }

  throw new Error('EMAIL_PROVIDER_NOT_CONFIGURED');
}

async function issueEmailOtp(
  email: string,
  purpose: 'verify' | 'reset'
): Promise<{ mode: 'email' | 'preview'; previewCode?: string }> {
  const code = String(crypto.randomInt(100000, 1000000));
  const now = Date.now();
  const cfg = readPlatformConfig();
  db.prepare('DELETE FROM email_otps WHERE email = ? AND purpose = ?').run(email, purpose);
  db.prepare(
    'INSERT INTO email_otps (id, email, purpose, code_hash, attempts, expires_at, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)'
  ).run(newId('otp'), email, purpose, hashOtp(email, purpose, code), now + OTP_TTL_MS, now);

  return dispatchOtpEmail(email, code, purpose, cfg.siteName);
}

function verifyEmailOtp(email: string, purpose: 'verify' | 'reset', code: string): 'ok' | 'invalid' | 'expired' | 'locked' {
  const row = db
    .prepare(
      'SELECT id, code_hash, attempts, expires_at FROM email_otps WHERE email = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1'
    )
    .get(email, purpose) as
    | { id: string; code_hash: string; attempts: number; expires_at: number }
    | undefined;
  if (!row) return 'invalid';
  if (row.expires_at <= Date.now()) {
    db.prepare('DELETE FROM email_otps WHERE id = ?').run(row.id);
    return 'expired';
  }
  if (row.attempts >= 5) return 'locked';
  const expected = hashOtp(email, purpose, code);
  if (!timingSafeEqualStr(row.code_hash, expected)) {
    db.prepare('UPDATE email_otps SET attempts = attempts + 1 WHERE id = ?').run(row.id);
    return 'invalid';
  }
  db.prepare('DELETE FROM email_otps WHERE id = ?').run(row.id);
  return 'ok';
}

// ---- DB Row Mappers ----
type DbRow = Record<string, unknown>;

function readPlatformConfig(): PlatformConfig & { updatedAtMs: number | null } {
  const row = db
    .prepare('SELECT config_json, updated_at FROM platform_config WHERE id = ?')
    .get('main') as { config_json: string; updated_at: number } | undefined;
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

function mapUserRow(row: DbRow) {
  const today = getTodayIsoDate();
  const isSameDay = row.today_date === today;
  return {
    uid: String(row.uid),
    shortCode: String(row.short_code),
    email: String(row.email),
    displayName: String(row.display_name),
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

function sanitizeConfigInput(raw: Partial<PlatformConfig>): PlatformConfig {
  const normalized = normalizePlatformConfig(raw);
  const clampNum = (v: unknown, min: number, max: number, fallback: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  return {
    ...normalized,
    siteName: String(normalized.siteName || 'International Earning Pay').trim().slice(0, 80) || 'International Earning Pay',
    logoText: String(normalized.logoText || 'IEP').trim().slice(0, 4).toUpperCase() || 'IEP',
    logoUrl: isSafeHttpsUrl(normalized.logoUrl) ? normalized.logoUrl.trim() : '',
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
    referralLevels: (normalized.referralLevels || []).slice(0, 10).map((lvl, idx) => ({
      level: idx + 1,
      label: String(lvl.label || `Level ${idx + 1}`).trim().slice(0, 40),
      percent: roundMoney(clampNum(lvl.percent, 0, 50, 0)),
    })),
    heroSlides: (normalized.heroSlides || []).slice(0, 8).map((s, idx) => ({
      id: String(s.id || `slide_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || `slide_${idx + 1}`,
      headline: String(s.headline || '').trim().slice(0, 80),
      sub: String(s.sub || '').trim().slice(0, 220),
      cta: String(s.cta || '').trim().slice(0, 40),
      action:
        s.action === 'rewards' || s.action === 'team' || s.action === 'deposit' ? s.action : 'buy',
      imageUrl: isSafeHttpsUrl(s.imageUrl) ? s.imageUrl.trim() : '',
    })),
    paymentMethodsConfig: (normalized.paymentMethodsConfig || []).slice(0, 30).map((m, idx) => ({
      id: String(m.id || `ch_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || `ch_${idx + 1}`,
      name: String(m.name || '').trim().slice(0, 60),
      accountAddress: String(m.accountAddress || '').trim().slice(0, 160),
      instruction: String(m.instruction || '').trim().slice(0, 240),
      allowDeposit: Boolean(m.allowDeposit),
      allowWithdraw: Boolean(m.allowWithdraw),
      allowBuy: Boolean(m.allowBuy),
      minAmount: roundMoney(clampNum(m.minAmount, 1, 10000, 1)),
      feePercent: roundMoney(clampNum(m.feePercent, 0, 50, 0)),
      enabled: Boolean(m.enabled),
    })).filter((m) => m.name.length > 0),
    channels: Object.fromEntries(
      (normalized.paymentMethodsConfig || [])
        .filter((m) => m.name && m.name.trim().length > 0)
        .slice(0, 30)
        .map((m) => [String(m.name).trim().slice(0, 60), String(m.accountAddress || '').trim().slice(0, 160)])
    ),
    updatedAt: null,
  };
}

// ---- Express Application ----
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));

// Security headers (no X-Frame-Options so AI Studio iframe preview works seamlessly)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// CSRF protection on mutating API calls
function csrfGuard(req: Request, res: Response, next: NextFunction): void {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    next();
    return;
  }
  if (req.headers.authorization || req.headers['x-admin-token']) {
    next();
    return;
  }
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    next();
    return;
  }
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const origin = req.headers.origin;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }
  res.status(403).json({ code: 'CSRF_BLOCKED', message: 'Forbidden request origin.' });
}
app.use('/api', csrfGuard);

interface AuthedRequest extends Request {
  authUser?: DbRow;
  authAdmin?: { userId: string; actorLabel: string };
}

function requireUser(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = lookupSession(getUserToken(req), 'user');
  if (!session) {
    res.status(401).json({ code: 'UNAUTHORIZED', message: 'Please log in first.' });
    return;
  }
  const row = db.prepare('SELECT * FROM users WHERE uid = ?').get(session.userId) as DbRow | undefined;
  if (!row) {
    res.status(401).json({ code: 'UNAUTHORIZED', message: 'Session expired.' });
    return;
  }
  req.authUser = row;
  next();
}

function requireVerifiedUser(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireUser(req, res, () => {
    if (!req.authUser || !req.authUser.email_verified) {
      res.status(403).json({ code: 'EMAIL_NOT_VERIFIED', message: 'Please verify your email first.' });
      return;
    }
    next();
  });
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = lookupSession(getAdminToken(req), 'admin');
  if (!session) {
    res.status(401).json({ code: 'ADMIN_UNAUTHORIZED', message: 'Admin authentication required.' });
    return;
  }
  req.authAdmin = { userId: session.userId, actorLabel: session.actorLabel };
  next();
}

function ensureActiveAccount(user: DbRow, res: Response): boolean {
  if (user.account_status === 'suspended') {
    res.status(403).json({ code: 'ACCOUNT_SUSPENDED', message: 'Your account is suspended.' });
    return false;
  }
  return true;
}

// ---- Public Config ----
app.get('/api/public/config', (_req, res) => {
  const cfg = readPlatformConfig();
  res.json({
    siteName: cfg.siteName,
    logoText: cfg.logoText,
    logoUrl: cfg.logoUrl,
    maintenanceMode: cfg.maintenanceMode,
    maintenanceMessage: cfg.maintenanceMessage,
    supportUrl: cfg.supportUrl,
    welcomeBonus: cfg.welcomeBonus,
    dailyCheckInBonus: cfg.dailyCheckInBonus,
  });
});

// ---- User Authentication Routes ----
app.get('/api/auth/me', (req, res) => {
  const session = lookupSession(getUserToken(req), 'user');
  if (!session) {
    res.json({ user: null });
    return;
  }
  const row = db.prepare('SELECT * FROM users WHERE uid = ?').get(session.userId) as DbRow | undefined;
  if (!row) {
    res.json({ user: null });
    return;
  }
  res.json({
    user: {
      uid: String(row.uid),
      email: String(row.email),
      emailVerified: Boolean(row.email_verified),
      isAdmin: Boolean(row.is_admin || row.email === ADMIN_EMAIL),
    },
  });
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const ip = getClientIp(req);
    const waitSec = checkRateLimit(`reg:${ip}`, 15, 60_000);
    if (waitSec > 0) {
      res.status(429).json({ code: 'TOO_MANY_REQUESTS', retryAfterSec: waitSec });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 160);
    const password = String(req.body?.password || '');
    const rawRef = String(req.body?.referralCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 20);
    const lang = req.body?.lang === 'en' ? 'en' : 'bn';

    if (!EMAIL_PATTERN.test(email)) {
      res.status(400).json({ code: 'INVALID_EMAIL' });
      return;
    }
    if (!validateStrongPassword(password)) {
      res.status(400).json({ code: 'WEAK_PASSWORD' });
      return;
    }

    const existing = db.prepare('SELECT uid, email_verified FROM users WHERE email = ?').get(email) as
      | { uid: string; email_verified: number }
      | undefined;
    if (existing) {
      res.status(409).json({ code: 'EMAIL_IN_USE' });
      return;
    }

    let validRef = '';
    if (rawRef.length >= 4) {
      const refOwner = db
        .prepare('SELECT referral_code FROM users WHERE referral_code = ?')
        .get(rawRef) as { referral_code: string } | undefined;
      if (refOwner) {
        validRef = refOwner.referral_code;
      }
    }

    let shortCode = generateShortCode();
    while (db.prepare('SELECT uid FROM users WHERE short_code = ? OR referral_code = ?').get(shortCode, shortCode)) {
      shortCode = generateShortCode();
    }

    const uid = newId('usr');
    const now = Date.now();
    const today = getTodayIsoDate();
    const displayName = email.split('@')[0].slice(0, 40) || 'Member';
    const { hash, salt } = hashPassword(password);
    const isOwnerEmail = email === ADMIN_EMAIL.toLowerCase() ? 1 : 0;

    db.prepare(`
      INSERT INTO users (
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
      )
    `).run(uid, shortCode, email, hash, salt, isOwnerEmail, displayName, today, shortCode, validRef, lang, now, now);

    const delivery = await issueEmailOtp(email, 'verify');
    const token = createSession('user', uid, email);
    setSessionCookie(res, USER_COOKIE_NAME, token, Math.floor(USER_SESSION_TTL_MS / 1000));

    res.status(201).json({
      token,
      user: { uid, email, emailVerified: false, isAdmin: Boolean(isOwnerEmail) },
      deliveryMode: delivery.mode,
      ...(delivery.previewCode ? { previewCode: delivery.previewCode } : {}),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'EMAIL_PROVIDER_NOT_CONFIGURED' || msg === 'EMAIL_DELIVERY_FAILED') {
      res.status(503).json({ code: 'EMAIL_SERVICE_UNAVAILABLE' });
      return;
    }
    res.status(500).json({ code: 'SERVER_ERROR' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const ip = getClientIp(req);
    const waitSec = checkRateLimit(`login:${ip}`, 20, 60_000);
    if (waitSec > 0) {
      res.status(429).json({ code: 'TOO_MANY_REQUESTS', retryAfterSec: waitSec });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 160);
    const password = String(req.body?.password || '');

    if (!EMAIL_PATTERN.test(email) || !password) {
      res.status(400).json({ code: 'INVALID_CREDENTIALS' });
      return;
    }

    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as DbRow | undefined;
    if (!row || !verifyPassword(password, String(row.password_hash), String(row.password_salt))) {
      res.status(401).json({ code: 'INVALID_CREDENTIALS' });
      return;
    }

    const uid = String(row.uid);
    const verified = Boolean(row.email_verified);
    const token = createSession('user', uid, email);
    setSessionCookie(res, USER_COOKIE_NAME, token, Math.floor(USER_SESSION_TTL_MS / 1000));

    let delivery: { mode: 'email' | 'preview'; previewCode?: string } | null = null;
    if (!verified) {
      delivery = await issueEmailOtp(email, 'verify');
    }

    res.json({
      token,
      user: {
        uid,
        email,
        emailVerified: verified,
        isAdmin: Boolean(row.is_admin || email === ADMIN_EMAIL.toLowerCase()),
      },
      ...(delivery ? { deliveryMode: delivery.mode } : {}),
      ...(delivery?.previewCode ? { previewCode: delivery.previewCode } : {}),
    });
  } catch {
    res.status(500).json({ code: 'SERVER_ERROR' });
  }
});

app.post('/api/auth/verify-email', requireUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const email = String(user.email);
  const code = String(req.body?.code || '').replace(/\D/g, '').slice(0, 6);

  if (user.email_verified) {
    res.json({
      verified: true,
      user: {
        uid: String(user.uid),
        email,
        emailVerified: true,
        isAdmin: Boolean(user.is_admin || email === ADMIN_EMAIL.toLowerCase()),
      },
    });
    return;
  }

  if (code.length !== 6) {
    res.status(400).json({ code: 'INVALID_OTP' });
    return;
  }

  const check = verifyEmailOtp(email, 'verify', code);
  if (check === 'locked') {
    res.status(429).json({ code: 'TOO_MANY_REQUESTS' });
    return;
  }
  if (check !== 'ok') {
    res.status(400).json({ code: check === 'expired' ? 'OTP_EXPIRED' : 'INVALID_OTP' });
    return;
  }

  runInTransaction(() => {
    const fresh = db.prepare('SELECT * FROM users WHERE uid = ?').get(String(user.uid)) as DbRow;
    const now = Date.now();
    const cfg = readPlatformConfig();
    const welcomeBonus = !fresh.welcome_bonus_claimed ? roundMoney(Math.max(0, cfg.welcomeBonus)) : 0;
    const nextBalance = roundMoney(Number(fresh.balance || 0) + welcomeBonus);

    db.prepare(`
      UPDATE users
      SET email_verified = 1,
          welcome_bonus_claimed = 1,
          balance = ?,
          updated_at = ?
      WHERE uid = ?
    `).run(nextBalance, now, String(user.uid));

    if (welcomeBonus > 0) {
      db.prepare(`
        INSERT INTO transactions (
          id, user_id, type, title, amount, bonus_amount, status,
          method, sender_account, reference, order_id, reward_rate, created_at, updated_at
        ) VALUES (?, ?, 'bonus', ?, ?, 0, 'completed', 'System', '', 'WELCOME', '', 0, ?, ?)
      `).run(
        newId('tx'),
        String(user.uid),
        fresh.language === 'en' ? 'Welcome Bonus' : 'ওয়েলকাম বোনাস',
        welcomeBonus,
        now,
        now
      );
    }
  });

  res.json({
    verified: true,
    user: {
      uid: String(user.uid),
      email,
      emailVerified: true,
      isAdmin: Boolean(user.is_admin || email === ADMIN_EMAIL.toLowerCase()),
    },
  });
});

app.post('/api/auth/resend-code', requireUser, async (req: AuthedRequest, res) => {
  try {
    const user = req.authUser!;
    const email = String(user.email);
    const waitSec = checkRateLimit(`resend:${email}`, 5, 60_000);
    if (waitSec > 0) {
      res.status(429).json({ code: 'TOO_MANY_REQUESTS', retryAfterSec: waitSec });
      return;
    }
    const delivery = await issueEmailOtp(email, 'verify');
    res.json({
      ok: true,
      deliveryMode: delivery.mode,
      ...(delivery.previewCode ? { previewCode: delivery.previewCode } : {}),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'EMAIL_PROVIDER_NOT_CONFIGURED' || msg === 'EMAIL_DELIVERY_FAILED') {
      res.status(503).json({ code: 'EMAIL_SERVICE_UNAVAILABLE' });
      return;
    }
    res.status(500).json({ code: 'SERVER_ERROR' });
  }
});

app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const ip = getClientIp(req);
    const waitSec = checkRateLimit(`forgot:${ip}`, 8, 60_000);
    if (waitSec > 0) {
      res.status(429).json({ code: 'TOO_MANY_REQUESTS', retryAfterSec: waitSec });
      return;
    }
    const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 160);
    if (!EMAIL_PATTERN.test(email)) {
      res.status(400).json({ code: 'INVALID_EMAIL' });
      return;
    }
    const row = db.prepare('SELECT uid FROM users WHERE email = ?').get(email) as { uid: string } | undefined;
    if (!row) {
      // Do not leak account existence in production
      res.json({ ok: true, deliveryMode: 'email' });
      return;
    }
    const delivery = await issueEmailOtp(email, 'reset');
    res.json({
      ok: true,
      deliveryMode: delivery.mode,
      ...(delivery.previewCode ? { previewCode: delivery.previewCode } : {}),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'EMAIL_PROVIDER_NOT_CONFIGURED' || msg === 'EMAIL_DELIVERY_FAILED') {
      res.status(503).json({ code: 'EMAIL_SERVICE_UNAVAILABLE' });
      return;
    }
    res.status(500).json({ code: 'SERVER_ERROR' });
  }
});

app.post('/api/auth/reset-password', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 160);
  const code = String(req.body?.code || '').replace(/\D/g, '').slice(0, 6);
  const newPassword = String(req.body?.newPassword || '');

  if (!EMAIL_PATTERN.test(email) || code.length !== 6) {
    res.status(400).json({ code: 'INVALID_OTP' });
    return;
  }
  if (!validateStrongPassword(newPassword)) {
    res.status(400).json({ code: 'WEAK_PASSWORD' });
    return;
  }
  const row = db.prepare('SELECT uid FROM users WHERE email = ?').get(email) as { uid: string } | undefined;
  if (!row) {
    res.status(400).json({ code: 'INVALID_OTP' });
    return;
  }
  const check = verifyEmailOtp(email, 'reset', code);
  if (check === 'locked') {
    res.status(429).json({ code: 'TOO_MANY_REQUESTS' });
    return;
  }
  if (check !== 'ok') {
    res.status(400).json({ code: check === 'expired' ? 'OTP_EXPIRED' : 'INVALID_OTP' });
    return;
  }

  const { hash, salt } = hashPassword(newPassword);
  const now = Date.now();
  runInTransaction(() => {
    db.prepare('UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE uid = ?').run(
      hash,
      salt,
      now,
      row.uid
    );
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND scope = ?').run(row.uid, 'user');
  });
  res.json({ ok: true });
});

app.post('/api/auth/logout', (req, res) => {
  const token = getUserToken(req);
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }
  clearSessionCookie(res, USER_COOKIE_NAME);
  res.json({ ok: true });
});

// ---- User Wallet Bootstrap & Mutations ----
app.get('/api/bootstrap', requireVerifiedUser, (req: AuthedRequest, res) => {
  const uid = String(req.authUser!.uid);
  const profile = mapUserRow(req.authUser!);
  const platformConfig = readPlatformConfig();
  const packages = (
    db.prepare('SELECT * FROM packages ORDER BY sort_order ASC, amount ASC LIMIT 100').all() as DbRow[]
  ).map(mapPackageRow);
  const transactions = (
    db
      .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 80')
      .all(uid) as DbRow[]
  ).map(mapTxRow);
  const orders = (
    db
      .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 80')
      .all(uid) as DbRow[]
  ).map(mapOrderRow);
  const paymentMethods = (
    db
      .prepare('SELECT * FROM payment_methods WHERE user_id = ? ORDER BY is_default DESC, created_at DESC LIMIT 30')
      .all(uid) as DbRow[]
  ).map(mapMethodRow);
  const supportMessages = (
    db
      .prepare('SELECT * FROM support_messages WHERE user_id = ? ORDER BY created_at ASC LIMIT 80')
      .all(uid) as DbRow[]
  ).map(mapSupportRow);
  const notifications = (
    db
      .prepare(
        "SELECT * FROM notifications WHERE target_user_id = 'ALL' OR target_user_id = ? ORDER BY created_at DESC LIMIT 40"
      )
      .all(uid) as DbRow[]
  ).map(mapNotifRow);
  const teamRow = db
    .prepare('SELECT COUNT(*) as cnt FROM users WHERE referred_by = ?')
    .get(profile.referralCode) as { cnt: number };

  res.json({
    profile,
    platformConfig,
    packages,
    transactions,
    orders,
    paymentMethods,
    supportMessages,
    notifications,
    teamCount: Number(teamRow.cnt || 0),
  });
});

app.patch('/api/user/preferences', requireVerifiedUser, (req: AuthedRequest, res) => {
  const uid = String(req.authUser!.uid);
  const nextLang = req.body?.language;
  const nextName = req.body?.displayName;
  const now = Date.now();

  if (nextLang === 'bn' || nextLang === 'en') {
    db.prepare('UPDATE users SET language = ?, updated_at = ? WHERE uid = ?').run(nextLang, now, uid);
  }
  if (typeof nextName === 'string') {
    const clean = nextName.trim().slice(0, 80);
    if (clean.length >= 1) {
      db.prepare('UPDATE users SET display_name = ?, updated_at = ? WHERE uid = ?').run(clean, now, uid);
    }
  }
  const updated = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as DbRow;
  res.json({ profile: mapUserRow(updated) });
});

app.post('/api/user/daily-checkin', requireVerifiedUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (!ensureActiveAccount(user, res)) return;
  const uid = String(user.uid);
  const lang = req.body?.lang === 'en' ? 'en' : 'bn';
  const today = getTodayIsoDate();
  const cfg = readPlatformConfig();
  const bonus = roundMoney(Math.max(0.01, Math.min(100, cfg.dailyCheckInBonus || 0.25)));

  try {
    runInTransaction(() => {
      const fresh = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as DbRow;
      if (fresh.daily_checkin_date === today) {
        throw new Error('ALREADY_CLAIMED');
      }
      const now = Date.now();
      const sameDay = fresh.today_date === today;
      const nextBalance = roundMoney(Number(fresh.balance || 0) + bonus);
      const nextTotalIncome = roundMoney(Number(fresh.total_income || 0) + bonus);
      const nextTodayIncome = roundMoney((sameDay ? Number(fresh.today_income || 0) : 0) + bonus);

      db.prepare(`
        UPDATE users
        SET balance = ?, total_income = ?, today_date = ?, today_income = ?,
            today_deposit = ?, today_deposit_count = ?, today_withdraw = ?, today_withdraw_count = ?,
            daily_checkin_date = ?, updated_at = ?
        WHERE uid = ?
      `).run(
        nextBalance,
        nextTotalIncome,
        today,
        nextTodayIncome,
        sameDay ? Number(fresh.today_deposit || 0) : 0,
        sameDay ? Number(fresh.today_deposit_count || 0) : 0,
        sameDay ? Number(fresh.today_withdraw || 0) : 0,
        sameDay ? Number(fresh.today_withdraw_count || 0) : 0,
        today,
        now,
        uid
      );

      db.prepare(`
        INSERT INTO transactions (
          id, user_id, type, title, amount, bonus_amount, status,
          method, sender_account, reference, order_id, reward_rate, created_at, updated_at
        ) VALUES (?, ?, 'bonus', ?, ?, 0, 'completed', 'Daily Check-In', '', ?, '', 0, ?, ?)
      `).run(
        newId('tx'),
        uid,
        lang === 'en' ? 'Daily Check-In Bonus' : 'দৈনিক চেক-ইন বোনাস',
        bonus,
        `CHK-${today}`,
        now,
        now
      );
    });
    res.json({ ok: true, bonus });
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_CLAIMED') {
      res.status(409).json({ code: 'ALREADY_CLAIMED' });
      return;
    }
    res.status(500).json({ code: 'SERVER_ERROR' });
  }
});

app.post('/api/deposits', requireVerifiedUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (!ensureActiveAccount(user, res)) return;
  const uid = String(user.uid);
  const cfg = readPlatformConfig();
  const amount = roundMoney(Number(req.body?.amount));
  const method = String(req.body?.method || '').trim().slice(0, 60);
  const senderAccount = String(req.body?.senderAccount || '').trim().slice(0, 100);
  const reference = String(req.body?.reference || '').trim().slice(0, 120);
  const lang = req.body?.lang === 'en' ? 'en' : 'bn';

  if (!Number.isFinite(amount) || amount < cfg.minDeposit || amount > 100000) {
    res.status(400).json({ code: 'INVALID_AMOUNT' });
    return;
  }
  if (!method || reference.length < 4) {
    res.status(400).json({ code: 'INVALID_INPUT' });
    return;
  }

  const txId = newId('tx');
  const revId = newId('rev');
  const now = Date.now();
  const today = getTodayIsoDate();

  runInTransaction(() => {
    const fresh = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as DbRow;
    const sameDay = fresh.today_date === today;
    db.prepare(`
      INSERT INTO transactions (
        id, user_id, type, title, amount, bonus_amount, status,
        method, sender_account, reference, order_id, reward_rate, created_at, updated_at
      ) VALUES (?, ?, 'deposit', ?, ?, 0, 'pending', ?, ?, ?, '', 0, ?, ?)
    `).run(txId, uid, lang === 'en' ? 'Deposit' : 'জমা', amount, method, senderAccount, reference, now, now);

    db.prepare(`
      INSERT INTO pending_reviews (
        id, user_id, user_short_code, user_email_masked, kind, tx_id, order_id,
        amount, bonus_amount, reward_rate, method, sender_account, reference,
        status, admin_note, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'deposit', ?, '', ?, 0, 0, ?, ?, ?, 'pending', '', ?, ?)
    `).run(
      revId,
      uid,
      String(fresh.short_code),
      maskEmail(String(fresh.email)),
      txId,
      amount,
      method,
      senderAccount,
      reference,
      now,
      now
    );

    db.prepare(`
      UPDATE users
      SET today_date = ?,
          today_deposit = ?,
          today_deposit_count = ?,
          today_withdraw = ?,
          today_withdraw_count = ?,
          today_income = ?,
          updated_at = ?
      WHERE uid = ?
    `).run(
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

  res.status(201).json({ ok: true, txId });
});

app.post('/api/deposits/:txId/cancel', requireVerifiedUser, (req: AuthedRequest, res) => {
  const uid = String(req.authUser!.uid);
  const txId = String(req.params.txId || '');
  const now = Date.now();

  const tx = db
    .prepare("SELECT * FROM transactions WHERE id = ? AND user_id = ? AND type = 'deposit' AND status = 'pending'")
    .get(txId, uid) as DbRow | undefined;
  if (!tx) {
    res.status(404).json({ code: 'NOT_FOUND' });
    return;
  }
  runInTransaction(() => {
    db.prepare("UPDATE transactions SET status = 'cancelled', updated_at = ? WHERE id = ?").run(now, txId);
    db.prepare("UPDATE pending_reviews SET status = 'cancelled', updated_at = ? WHERE tx_id = ? AND user_id = ? AND status = 'pending'").run(
      now,
      txId,
      uid
    );
  });
  res.json({ ok: true });
});

app.post('/api/withdrawals', requireVerifiedUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (!ensureActiveAccount(user, res)) return;
  const uid = String(user.uid);
  const cfg = readPlatformConfig();
  const amount = roundMoney(Number(req.body?.amount));
  const method = String(req.body?.method || '').trim().slice(0, 60);
  const destination = String(req.body?.destination || '').trim().slice(0, 120);
  const lang = req.body?.lang === 'en' ? 'en' : 'bn';

  if (!Number.isFinite(amount) || amount < cfg.minWithdraw || amount > 100000) {
    res.status(400).json({ code: 'INVALID_AMOUNT' });
    return;
  }
  if (!method || destination.length < 4) {
    res.status(400).json({ code: 'INVALID_INPUT' });
    return;
  }

  try {
    const txId = newId('tx');
    const revId = newId('rev');
    const now = Date.now();
    const today = getTodayIsoDate();

    runInTransaction(() => {
      const fresh = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as DbRow;
      const balance = roundMoney(Number(fresh.balance || 0));
      if (balance < amount) {
        throw new Error('INSUFFICIENT_BALANCE');
      }
      const sameDay = fresh.today_date === today;

      db.prepare(`
        UPDATE users
        SET balance = ?, total_withdraw = ?,
            today_date = ?, today_deposit = ?, today_deposit_count = ?,
            today_withdraw = ?, today_withdraw_count = ?, today_income = ?,
            updated_at = ?
        WHERE uid = ?
      `).run(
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

      db.prepare(`
        INSERT INTO transactions (
          id, user_id, type, title, amount, bonus_amount, status,
          method, sender_account, reference, order_id, reward_rate, created_at, updated_at
        ) VALUES (?, ?, 'withdraw', ?, ?, 0, 'pending', ?, ?, ?, '', 0, ?, ?)
      `).run(txId, uid, lang === 'en' ? 'Withdraw' : 'উত্তোলন', amount, method, destination, destination, now, now);

      db.prepare(`
        INSERT INTO pending_reviews (
          id, user_id, user_short_code, user_email_masked, kind, tx_id, order_id,
          amount, bonus_amount, reward_rate, method, sender_account, reference,
          status, admin_note, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'withdraw', ?, '', ?, 0, 0, ?, ?, ?, 'pending', '', ?, ?)
      `).run(
        revId,
        uid,
        String(fresh.short_code),
        maskEmail(String(fresh.email)),
        txId,
        amount,
        method,
        destination,
        destination,
        now,
        now
      );
    });
    res.status(201).json({ ok: true, txId });
  } catch (err) {
    if (err instanceof Error && err.message === 'INSUFFICIENT_BALANCE') {
      res.status(400).json({ code: 'INSUFFICIENT_BALANCE' });
      return;
    }
    res.status(500).json({ code: 'SERVER_ERROR' });
  }
});

app.post('/api/withdrawals/:txId/cancel', requireVerifiedUser, (req: AuthedRequest, res) => {
  const uid = String(req.authUser!.uid);
  const txId = String(req.params.txId || '');
  const now = Date.now();
  const today = getTodayIsoDate();

  try {
    runInTransaction(() => {
      const tx = db
        .prepare("SELECT * FROM transactions WHERE id = ? AND user_id = ? AND type = 'withdraw' AND status = 'pending'")
        .get(txId, uid) as DbRow | undefined;
      if (!tx) throw new Error('NOT_FOUND');

      const amount = roundMoney(Number(tx.amount));
      const fresh = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as DbRow;
      const sameDay = fresh.today_date === today;

      db.prepare("UPDATE transactions SET status = 'cancelled', updated_at = ? WHERE id = ?").run(now, txId);
      db.prepare("UPDATE pending_reviews SET status = 'cancelled', updated_at = ? WHERE tx_id = ? AND user_id = ? AND status = 'pending'").run(
        now,
        txId,
        uid
      );
      db.prepare(`
        UPDATE users
        SET balance = ?, total_withdraw = ?, today_withdraw = ?, updated_at = ?
        WHERE uid = ?
      `).run(
        roundMoney(Number(fresh.balance || 0) + amount),
        roundMoney(Math.max(0, Number(fresh.total_withdraw || 0) - amount)),
        sameDay ? roundMoney(Math.max(0, Number(fresh.today_withdraw || 0) - amount)) : 0,
        now,
        uid
      );
    });
    res.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.message === 'NOT_FOUND') {
      res.status(404).json({ code: 'NOT_FOUND' });
      return;
    }
    res.status(500).json({ code: 'SERVER_ERROR' });
  }
});

app.post('/api/orders', requireVerifiedUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (!ensureActiveAccount(user, res)) return;
  const uid = String(user.uid);
  const offerId = String(req.body?.offerId || '');
  const network = String(req.body?.network || '').trim().slice(0, 60);
  const lang = req.body?.lang === 'en' ? 'en' : 'bn';

  const existingOpen = db
    .prepare("SELECT id FROM orders WHERE user_id = ? AND status = 'awaiting_payment' LIMIT 1")
    .get(uid);
  if (existingOpen) {
    res.status(409).json({ code: 'OPEN_ORDER_EXISTS' });
    return;
  }

  const pkgRow = db.prepare('SELECT * FROM packages WHERE id = ? AND enabled = 1').get(offerId) as
    | DbRow
    | undefined;
  const offer = pkgRow
    ? mapPackageRow(pkgRow)
    : USDT_OFFERS.find((o) => o.id === offerId);
  if (!offer) {
    res.status(404).json({ code: 'OFFER_NOT_FOUND' });
    return;
  }

  const cfg = readPlatformConfig();
  const receiverAddress = String(cfg.channels[network] || '').trim() || 'Contact Support';
  const orderId = newId('ord');
  const txId = newId('tx');
  const now = Date.now();
  const expiresAt = now + Math.max(5, cfg.orderExpiryMinutes || 15) * 60_000;

  runInTransaction(() => {
    db.prepare(`
      INSERT INTO transactions (
        id, user_id, type, title, amount, bonus_amount, status,
        method, sender_account, reference, order_id, reward_rate, created_at, updated_at
      ) VALUES (?, ?, 'buy_usd', ?, ?, ?, 'awaiting_payment', ?, '', '', ?, ?, ?, ?)
    `).run(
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

    db.prepare(`
      INSERT INTO orders (
        id, user_id, category, range_key, provider, network, receiver_address,
        amount, profit, reward_rate, status, tx_id, tx_hash, sender_account,
        expires_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'awaiting_payment', ?, '', '', ?, ?, ?)
    `).run(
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

  const created = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as DbRow;
  res.status(201).json({ order: mapOrderRow(created) });
});

app.post('/api/orders/:orderId/proof', requireVerifiedUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (!ensureActiveAccount(user, res)) return;
  const uid = String(user.uid);
  const orderId = String(req.params.orderId || '');
  const network = String(req.body?.network || '').trim().slice(0, 60);
  const senderAccount = String(req.body?.senderAccount || '').trim().slice(0, 100);
  const txHash = String(req.body?.txHash || '').trim().slice(0, 120);

  if (senderAccount.length < 3 || txHash.length < 6) {
    res.status(400).json({ code: 'INVALID_INPUT' });
    return;
  }

  const order = db
    .prepare("SELECT * FROM orders WHERE id = ? AND user_id = ? AND status = 'awaiting_payment'")
    .get(orderId, uid) as DbRow | undefined;
  if (!order) {
    res.status(404).json({ code: 'NOT_FOUND' });
    return;
  }

  const cfg = readPlatformConfig();
  const chosenNet = network || String(order.network);
  const receiverAddress = String(cfg.channels[chosenNet] || order.receiver_address || '');
  const now = Date.now();

  runInTransaction(() => {
    db.prepare(`
      UPDATE orders
      SET status = 'submitted', network = ?, receiver_address = ?, tx_hash = ?, sender_account = ?, updated_at = ?
      WHERE id = ?
    `).run(chosenNet, receiverAddress, txHash, senderAccount, now, orderId);

    db.prepare(`
      UPDATE transactions
      SET status = 'pending', method = ?, sender_account = ?, reference = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(chosenNet, senderAccount, txHash, now, String(order.tx_id), uid);

    db.prepare(`
      INSERT INTO pending_reviews (
        id, user_id, user_short_code, user_email_masked, kind, tx_id, order_id,
        amount, bonus_amount, reward_rate, method, sender_account, reference,
        status, admin_note, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'buy_usd', ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', ?, ?)
    `).run(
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

  res.json({ ok: true });
});

app.post('/api/orders/:orderId/cancel', requireVerifiedUser, (req: AuthedRequest, res) => {
  const uid = String(req.authUser!.uid);
  const orderId = String(req.params.orderId || '');
  const order = db
    .prepare("SELECT * FROM orders WHERE id = ? AND user_id = ? AND status = 'awaiting_payment'")
    .get(orderId, uid) as DbRow | undefined;
  if (!order) {
    res.status(404).json({ code: 'NOT_FOUND' });
    return;
  }
  const now = Date.now();
  runInTransaction(() => {
    db.prepare("UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ?").run(now, orderId);
    db.prepare("UPDATE transactions SET status = 'cancelled', updated_at = ? WHERE id = ? AND user_id = ?").run(
      now,
      String(order.tx_id),
      uid
    );
  });
  res.json({ ok: true });
});

app.post('/api/payment-methods', requireVerifiedUser, (req: AuthedRequest, res) => {
  const uid = String(req.authUser!.uid);
  const provider = String(req.body?.provider || '').trim().slice(0, 60);
  const label = String(req.body?.label || '').trim().slice(0, 60);
  const accountNumber = String(req.body?.accountNumber || '').trim().slice(0, 100);
  const accountHolder = String(req.body?.accountHolder || '').trim().slice(0, 80);

  if (!provider || !label || accountNumber.length < 4 || !accountHolder) {
    res.status(400).json({ code: 'INVALID_INPUT' });
    return;
  }

  const existingCnt = (
    db.prepare('SELECT COUNT(*) as cnt FROM payment_methods WHERE user_id = ?').get(uid) as { cnt: number }
  ).cnt;
  const now = Date.now();
  const id = newId('pm');
  db.prepare(`
    INSERT INTO payment_methods (
      id, user_id, provider, label, account_number, account_holder, is_default, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, uid, provider, label, accountNumber, accountHolder, existingCnt === 0 ? 1 : 0, now, now);
  res.status(201).json({ ok: true, id });
});

app.patch('/api/payment-methods/:id/default', requireVerifiedUser, (req: AuthedRequest, res) => {
  const uid = String(req.authUser!.uid);
  const id = String(req.params.id || '');
  const now = Date.now();
  runInTransaction(() => {
    db.prepare('UPDATE payment_methods SET is_default = 0, updated_at = ? WHERE user_id = ?').run(now, uid);
    db.prepare('UPDATE payment_methods SET is_default = 1, updated_at = ? WHERE id = ? AND user_id = ?').run(
      now,
      id,
      uid
    );
  });
  res.json({ ok: true });
});

app.delete('/api/payment-methods/:id', requireVerifiedUser, (req: AuthedRequest, res) => {
  const uid = String(req.authUser!.uid);
  const id = String(req.params.id || '');
  db.prepare('DELETE FROM payment_methods WHERE id = ? AND user_id = ?').run(id, uid);
  res.json({ ok: true });
});

app.post('/api/support', requireVerifiedUser, (req: AuthedRequest, res) => {
  const uid = String(req.authUser!.uid);
  const text = String(req.body?.text || '').trim().slice(0, 600);
  const autoReply = String(req.body?.autoReply || '').trim().slice(0, 600);
  if (!text) {
    res.status(400).json({ code: 'INVALID_INPUT' });
    return;
  }
  const now = Date.now();
  runInTransaction(() => {
    db.prepare(
      "INSERT INTO support_messages (id, user_id, sender, text, created_at) VALUES (?, ?, 'user', ?, ?)"
    ).run(newId('msg'), uid, text, now);
    if (autoReply) {
      db.prepare(
        "INSERT INTO support_messages (id, user_id, sender, text, created_at) VALUES (?, ?, 'support', ?, ?)"
      ).run(newId('msg'), uid, autoReply, now + 200);
    }
  });
  res.status(201).json({ ok: true });
});

// ---- Admin Authentication Routes (/admin) ----
app.get('/api/admin/auth/status', (req, res) => {
  const envManaged = isEnvAdminConfigured();
  const vaultRow = db
    .prepare('SELECT username, updated_by, updated_at FROM admin_vault WHERE id = ?')
    .get('vault') as { username: string; updated_by: string; updated_at: number } | undefined;
  const session = lookupSession(getAdminToken(req), 'admin');
  const needsSetup = !envManaged && !vaultRow;

  res.json({
    needsSetup,
    authenticated: Boolean(session),
    envManaged,
    actorLabel: session?.actorLabel || '',
    vault: session
      ? envManaged
        ? { username: getEnvAdminUsername(), updatedBy: 'Environment Secret', updatedAtMs: null, envManaged: true }
        : vaultRow
        ? { username: vaultRow.username, updatedBy: vaultRow.updated_by, updatedAtMs: vaultRow.updated_at, envManaged: false }
        : null
      : null,
  });
});

app.post('/api/admin/auth/setup', (req, res) => {
  if (isEnvAdminConfigured()) {
    res.status(409).json({ code: 'ALREADY_CONFIGURED' });
    return;
  }
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  if (!USERNAME_PATTERN.test(username) || password.length < 8 || password.length > 64) {
    res.status(400).json({ code: 'INVALID_INPUT' });
    return;
  }

  try {
    const now = Date.now();
    const { hash, salt } = hashPassword(password);
    runInTransaction(() => {
      const existing = db.prepare('SELECT id FROM admin_vault WHERE id = ?').get('vault');
      if (existing) {
        throw new Error('ALREADY_CONFIGURED');
      }
      db.prepare(
        'INSERT INTO admin_vault (id, username, password_hash, password_salt, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run('vault', username, hash, salt, username, now);
    });

    const token = createSession('admin', 'vault_owner', username);
    setSessionCookie(res, ADMIN_COOKIE_NAME, token, Math.floor(ADMIN_SESSION_TTL_MS / 1000));
    res.status(201).json({ ok: true, token, username });
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_CONFIGURED') {
      res.status(409).json({ code: 'ALREADY_CONFIGURED' });
      return;
    }
    res.status(500).json({ code: 'SERVER_ERROR' });
  }
});

app.post('/api/admin/auth/login', (req, res) => {
  const ip = getClientIp(req);
  const waitSec = checkRateLimit(`admin_login:${ip}`, 5, 30_000);
  if (waitSec > 0) {
    res.status(429).json({ code: 'TOO_MANY_REQUESTS', retryAfterSec: waitSec });
    return;
  }

  const identifier = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  if (!identifier || !password) {
    res.status(401).json({ code: 'INVALID_CREDENTIALS' });
    return;
  }

  // 1. Environment-configured admin credentials always take precedence
  if (isEnvAdminConfigured()) {
    const envUser = getEnvAdminUsername().toLowerCase();
    const envPass = process.env.ADMIN_PASSWORD!.trim();
    if (timingSafeEqualStr(identifier.toLowerCase(), envUser) && timingSafeEqualStr(password, envPass)) {
      rateBuckets.delete(`admin_login:${ip}`);
      const token = createSession('admin', 'vault_owner', getEnvAdminUsername());
      setSessionCookie(res, ADMIN_COOKIE_NAME, token, Math.floor(ADMIN_SESSION_TTL_MS / 1000));
      res.json({ ok: true, token, username: getEnvAdminUsername() });
      return;
    }
  } else {
    // 2. Claimed DB admin vault credentials
    const vault = db.prepare('SELECT * FROM admin_vault WHERE id = ?').get('vault') as DbRow | undefined;
    if (
      vault &&
      timingSafeEqualStr(identifier.toLowerCase(), String(vault.username).toLowerCase()) &&
      verifyPassword(password, String(vault.password_hash), String(vault.password_salt))
    ) {
      rateBuckets.delete(`admin_login:${ip}`);
      const token = createSession('admin', 'vault_owner', String(vault.username));
      setSessionCookie(res, ADMIN_COOKIE_NAME, token, Math.floor(ADMIN_SESSION_TTL_MS / 1000));
      res.json({ ok: true, token, username: String(vault.username) });
      return;
    }
  }

  // 3. Co-admins granted access inside Admin Panel can also sign in with their email & password
  if (EMAIL_PATTERN.test(identifier.toLowerCase())) {
    const userRow = db
      .prepare('SELECT * FROM users WHERE email = ? AND is_admin = 1 AND email_verified = 1')
      .get(identifier.toLowerCase()) as DbRow | undefined;
    if (userRow && verifyPassword(password, String(userRow.password_hash), String(userRow.password_salt))) {
      rateBuckets.delete(`admin_login:${ip}`);
      const token = createSession('admin', String(userRow.uid), String(userRow.email));
      setSessionCookie(res, ADMIN_COOKIE_NAME, token, Math.floor(ADMIN_SESSION_TTL_MS / 1000));
      res.json({ ok: true, token, username: String(userRow.email) });
      return;
    }
  }

  res.status(401).json({ code: 'INVALID_CREDENTIALS' });
});

app.post('/api/admin/auth/logout', (req, res) => {
  const token = getAdminToken(req);
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }
  clearSessionCookie(res, ADMIN_COOKIE_NAME);
  res.json({ ok: true });
});

app.post('/api/admin/auth/change-credentials', requireAdmin, (req: AuthedRequest, res) => {
  if (isEnvAdminConfigured()) {
    res.status(409).json({ code: 'ENV_MANAGED' });
    return;
  }
  const currentPassword = String(req.body?.currentPassword || '');
  const newUsername = String(req.body?.newUsername || '').trim();
  const newPassword = String(req.body?.newPassword || '');

  if (!USERNAME_PATTERN.test(newUsername) || newPassword.length < 8 || newPassword.length > 64) {
    res.status(400).json({ code: 'INVALID_INPUT' });
    return;
  }

  const vault = db.prepare('SELECT * FROM admin_vault WHERE id = ?').get('vault') as DbRow | undefined;
  if (vault && !verifyPassword(currentPassword, String(vault.password_hash), String(vault.password_salt))) {
    res.status(401).json({ code: 'INVALID_CURRENT_PASSWORD' });
    return;
  }

  const { hash, salt } = hashPassword(newPassword);
  const now = Date.now();
  const actor = req.authAdmin!.actorLabel || newUsername;
  db.prepare(`
    INSERT INTO admin_vault (id, username, password_hash, password_salt, updated_by, updated_at)
    VALUES ('vault', ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      username = excluded.username,
      password_hash = excluded.password_hash,
      password_salt = excluded.password_salt,
      updated_by = excluded.updated_by,
      updated_at = excluded.updated_at
  `).run(newUsername, hash, salt, actor, now);

  res.json({ ok: true, username: newUsername });
});

// ---- Admin Management Routes ----
app.get('/api/admin/bootstrap', requireAdmin, (req: AuthedRequest, res) => {
  const config = readPlatformConfig();
  const reviews = (
    db.prepare('SELECT * FROM pending_reviews ORDER BY created_at DESC LIMIT 120').all() as DbRow[]
  ).map(mapReviewRow);
  const users = (
    db.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 200').all() as DbRow[]
  ).map(mapUserRow);
  const packages = (
    db.prepare('SELECT * FROM packages ORDER BY sort_order ASC, amount ASC LIMIT 120').all() as DbRow[]
  ).map(mapPackageRow);
  const notifications = (
    db.prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 80').all() as DbRow[]
  ).map(mapNotifRow);
  const adminMembers = (
    db
      .prepare('SELECT uid, email, display_name, admin_added_by, admin_added_at, created_at FROM users WHERE is_admin = 1')
      .all() as DbRow[]
  ).map((r) => ({
    uid: String(r.uid),
    email: String(r.email),
    displayName: String(r.display_name),
    addedBy: String(r.admin_added_by || 'System'),
    createdAtMs: Number(r.admin_added_at || r.created_at),
  }));

  const envManaged = isEnvAdminConfigured();
  const vaultRow = db
    .prepare('SELECT username, updated_by, updated_at FROM admin_vault WHERE id = ?')
    .get('vault') as { username: string; updated_by: string; updated_at: number } | undefined;

  res.json({
    currentUid: req.authAdmin!.userId,
    adminEmail: req.authAdmin!.actorLabel,
    adminVault: envManaged
      ? { username: getEnvAdminUsername(), updatedBy: 'Environment Secret', updatedAtMs: null, envManaged: true }
      : vaultRow
      ? { username: vaultRow.username, updatedBy: vaultRow.updated_by, updatedAtMs: vaultRow.updated_at, envManaged: false }
      : null,
    adminMembers,
    reviews,
    users,
    packages,
    notifications,
    config,
  });
});

app.post('/api/admin/reviews/:id/resolve', requireAdmin, (req: AuthedRequest, res) => {
  const reviewId = String(req.params.id || '');
  const decision = req.body?.decision === 'approved' ? 'approved' : req.body?.decision === 'rejected' ? 'rejected' : null;
  const adminNote = String(req.body?.adminNote || '').trim().slice(0, 200);
  if (!decision) {
    res.status(400).json({ code: 'INVALID_DECISION' });
    return;
  }

  try {
    runInTransaction(() => {
      const review = db
        .prepare("SELECT * FROM pending_reviews WHERE id = ? AND status = 'pending'")
        .get(reviewId) as DbRow | undefined;
      if (!review) throw new Error('NOT_FOUND');

      const now = Date.now();
      const today = getTodayIsoDate();
      const targetUid = String(review.user_id);
      const user = db.prepare('SELECT * FROM users WHERE uid = ?').get(targetUid) as DbRow | undefined;
      if (!user) throw new Error('USER_NOT_FOUND');

      const txStatus = decision === 'approved' ? 'completed' : 'cancelled';
      const amount = roundMoney(Number(review.amount));
      const bonus = roundMoney(Number(review.bonus_amount || 0));
      const kind = String(review.kind);
      const sameDay = user.today_date === today;

      db.prepare('UPDATE pending_reviews SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?').run(
        decision,
        adminNote,
        now,
        reviewId
      );
      db.prepare('UPDATE transactions SET status = ?, updated_at = ? WHERE id = ?').run(
        txStatus,
        now,
        String(review.tx_id)
      );
      if (kind === 'buy_usd' && review.order_id) {
        db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').run(
          txStatus,
          now,
          String(review.order_id)
        );
      }

      if (decision === 'approved') {
        if (kind === 'deposit') {
          db.prepare(`
            UPDATE users
            SET balance = ?, total_deposit = ?, today_date = ?, today_deposit = ?, updated_at = ?
            WHERE uid = ?
          `).run(
            roundMoney(Number(user.balance || 0) + amount),
            roundMoney(Number(user.total_deposit || 0) + amount),
            today,
            roundMoney((sameDay ? Number(user.today_deposit || 0) : 0) + amount),
            now,
            targetUid
          );
        } else if (kind === 'buy_usd') {
          const totalCredit = roundMoney(amount + bonus);
          db.prepare(`
            UPDATE users
            SET balance = ?, total_income = ?, today_date = ?, today_income = ?, updated_at = ?
            WHERE uid = ?
          `).run(
            roundMoney(Number(user.balance || 0) + totalCredit),
            roundMoney(Number(user.total_income || 0) + bonus),
            today,
            roundMoney((sameDay ? Number(user.today_income || 0) : 0) + bonus),
            now,
            targetUid
          );
        }

        // Multi-level referral commission on approved deposit or buy_usd
        const cfg = readPlatformConfig();
        if (cfg.referralEnabled && (kind === 'deposit' || kind === 'buy_usd') && cfg.referralLevels.length > 0) {
          let currentRefCode = String(user.referred_by || '');
          const visited = new Set<string>([targetUid]);
          for (const lvl of cfg.referralLevels) {
            if (!currentRefCode || lvl.percent <= 0) break;
            const upline = db
              .prepare('SELECT * FROM users WHERE referral_code = ?')
              .get(currentRefCode) as DbRow | undefined;
            if (!upline || visited.has(String(upline.uid))) break;
            visited.add(String(upline.uid));
            const commission = roundMoney((amount * lvl.percent) / 100);
            if (commission >= 0.01) {
              const upSameDay = upline.today_date === today;
              db.prepare(`
                UPDATE users
                SET balance = ?, total_income = ?, today_date = ?, today_income = ?, updated_at = ?
                WHERE uid = ?
              `).run(
                roundMoney(Number(upline.balance || 0) + commission),
                roundMoney(Number(upline.total_income || 0) + commission),
                today,
                roundMoney((upSameDay ? Number(upline.today_income || 0) : 0) + commission),
                now,
                String(upline.uid)
              );
              db.prepare(`
                INSERT INTO transactions (
                  id, user_id, type, title, amount, bonus_amount, status,
                  method, sender_account, reference, order_id, reward_rate, created_at, updated_at
                ) VALUES (?, ?, 'bonus', ?, ?, 0, 'completed', ?, ?, ?, '', ?, ?, ?)
              `).run(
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
        // Refund withheld withdrawal amount on reject
        db.prepare(`
          UPDATE users
          SET balance = ?, total_withdraw = ?, today_withdraw = ?, updated_at = ?
          WHERE uid = ?
        `).run(
          roundMoney(Number(user.balance || 0) + amount),
          roundMoney(Math.max(0, Number(user.total_withdraw || 0) - amount)),
          sameDay ? roundMoney(Math.max(0, Number(user.today_withdraw || 0) - amount)) : 0,
          now,
          targetUid
        );
      }
    });
    res.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && (err.message === 'NOT_FOUND' || err.message === 'USER_NOT_FOUND')) {
      res.status(404).json({ code: err.message });
      return;
    }
    res.status(500).json({ code: 'SERVER_ERROR' });
  }
});

app.post('/api/admin/users/:uid/balance', requireAdmin, (req: AuthedRequest, res) => {
  const targetUid = String(req.params.uid || '');
  const direction = req.body?.direction === 'debit' ? 'debit' : 'credit';
  const amount = roundMoney(Number(req.body?.amount));
  const reason = String(req.body?.reason || '').trim().slice(0, 80) || (direction === 'credit' ? 'Admin Bonus' : 'Admin Adjustment');

  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
    res.status(400).json({ code: 'INVALID_AMOUNT' });
    return;
  }

  try {
    runInTransaction(() => {
      const user = db.prepare('SELECT * FROM users WHERE uid = ?').get(targetUid) as DbRow | undefined;
      if (!user) throw new Error('NOT_FOUND');
      const now = Date.now();
      const current = roundMoney(Number(user.balance || 0));
      const next = direction === 'credit' ? roundMoney(current + amount) : roundMoney(Math.max(0, current - amount));
      db.prepare('UPDATE users SET balance = ?, updated_at = ? WHERE uid = ?').run(next, now, targetUid);
      db.prepare(`
        INSERT INTO transactions (
          id, user_id, type, title, amount, bonus_amount, status,
          method, sender_account, reference, order_id, reward_rate, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 0, 'completed', 'Admin', ?, ?, '', 0, ?, ?)
      `).run(
        newId('tx'),
        targetUid,
        direction === 'credit' ? 'bonus' : 'withdraw',
        reason,
        amount,
        req.authAdmin!.actorLabel,
        `ADM-${Date.now().toString(36).toUpperCase()}`,
        now,
        now
      );
    });
    res.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === 'NOT_FOUND') {
      res.status(404).json({ code: 'NOT_FOUND' });
      return;
    }
    res.status(500).json({ code: 'SERVER_ERROR' });
  }
});

app.patch('/api/admin/users/:uid/status', requireAdmin, (req, res) => {
  const targetUid = String(req.params.uid || '');
  const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
  db.prepare('UPDATE users SET account_status = ?, updated_at = ? WHERE uid = ?').run(
    status,
    Date.now(),
    targetUid
  );
  res.json({ ok: true });
});

app.post('/api/admin/packages', requireAdmin, (req, res) => {
  const id = String(req.body?.id || newId('pkg')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60) || newId('pkg');
  const category = req.body?.category === 'usdt' ? 'usdt' : 'usdt_task';
  const provider = req.body?.provider === 'OKX' || req.body?.provider === 'Bybit' ? req.body.provider : 'Binance';
  const amount = roundMoney(Number(req.body?.amount));
  const profit = roundMoney(Number(req.body?.profit));
  const rewardRate = roundMoney(Number(req.body?.rewardRate));
  const settlementMins = Math.max(1, Math.min(1440, Math.round(Number(req.body?.settlementMins) || 15)));
  const verifiedMerchant = String(req.body?.verifiedMerchant || 'Verified Merchant').trim().slice(0, 60);
  const enabled = req.body?.enabled === false ? 0 : 1;
  const sortOrder = Math.max(0, Math.min(10000, Math.round(Number(req.body?.sortOrder) || 0)));

  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000 || !Number.isFinite(profit) || profit < 0) {
    res.status(400).json({ code: 'INVALID_INPUT' });
    return;
  }

  const rangeKey = deriveRangeKey(amount);
  const now = Date.now();
  db.prepare(`
    INSERT INTO packages (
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
      updated_at = excluded.updated_at
  `).run(id, category, rangeKey, provider, amount, profit, rewardRate, settlementMins, verifiedMerchant, enabled, sortOrder, now);
  res.json({ ok: true, id });
});

app.delete('/api/admin/packages/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM packages WHERE id = ?').run(String(req.params.id || ''));
  res.json({ ok: true });
});

app.post('/api/admin/packages/seed', requireAdmin, (_req, res) => {
  const now = Date.now();
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO packages (
      id, category, range_key, provider, amount, profit, reward_rate,
      settlement_mins, verified_merchant, enabled, sort_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);
  runInTransaction(() => {
    USDT_OFFERS.forEach((offer, idx) => {
      stmt.run(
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
    });
  });
  res.json({ ok: true });
});

app.put('/api/admin/config', requireAdmin, (req, res) => {
  const sanitized = sanitizeConfigInput(req.body || {});
  const now = Date.now();
  db.prepare(`
    INSERT INTO platform_config (id, config_json, updated_at)
    VALUES ('main', ?, ?)
    ON CONFLICT(id) DO UPDATE SET config_json = excluded.config_json, updated_at = excluded.updated_at
  `).run(JSON.stringify(sanitized), now);
  res.json({ ok: true, config: { ...sanitized, updatedAtMs: now } });
});

app.post('/api/admin/notifications', requireAdmin, (req, res) => {
  const targetUserId = String(req.body?.targetUserId || 'ALL').trim().slice(0, 128) || 'ALL';
  const title = String(req.body?.title || '').trim().slice(0, 100);
  const body = String(req.body?.body || '').trim().slice(0, 500);
  const kind =
    req.body?.kind === 'bonus' || req.body?.kind === 'order' || req.body?.kind === 'warning'
      ? req.body.kind
      : 'info';
  if (!title || !body) {
    res.status(400).json({ code: 'INVALID_INPUT' });
    return;
  }
  const id = newId('ntf');
  db.prepare(
    'INSERT INTO notifications (id, target_user_id, title, body, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, targetUserId, title, body, kind, Date.now());
  res.status(201).json({ ok: true, id });
});

app.delete('/api/admin/notifications/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM notifications WHERE id = ?').run(String(req.params.id || ''));
  res.json({ ok: true });
});

app.post('/api/admin/members', requireAdmin, (req: AuthedRequest, res) => {
  const targetUid = String(req.body?.uid || '').trim();
  const user = db.prepare('SELECT uid FROM users WHERE uid = ?').get(targetUid);
  if (!user) {
    res.status(404).json({ code: 'NOT_FOUND' });
    return;
  }
  db.prepare('UPDATE users SET is_admin = 1, admin_added_by = ?, admin_added_at = ? WHERE uid = ?').run(
    req.authAdmin!.actorLabel || 'Admin',
    Date.now(),
    targetUid
  );
  res.json({ ok: true });
});

app.delete('/api/admin/members/:uid', requireAdmin, (req: AuthedRequest, res) => {
  const targetUid = String(req.params.uid || '').trim();
  if (targetUid === req.authAdmin!.userId) {
    res.status(400).json({ code: 'CANNOT_REMOVE_SELF' });
    return;
  }
  const user = db.prepare('SELECT email FROM users WHERE uid = ?').get(targetUid) as { email: string } | undefined;
  if (user && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
    res.status(403).json({ code: 'PROTECTED_OWNER' });
    return;
  }
  runInTransaction(() => {
    db.prepare("UPDATE users SET is_admin = 0, admin_added_by = '', admin_added_at = NULL WHERE uid = ?").run(targetUid);
    db.prepare("DELETE FROM sessions WHERE user_id = ? AND scope = 'admin'").run(targetUid);
  });
  res.json({ ok: true });
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ code: 'API_NOT_FOUND' });
});

// ---- Frontend Hosting (Vite dev middleware in dev, dist/ static SPA fallback in prod) ----
async function startServer(): Promise<void> {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
