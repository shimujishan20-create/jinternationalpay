import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import dotenv from 'dotenv';
import express from 'express';
import {
  createApiEngine,
  initDatabaseSchema,
  type DbRow,
  type SqlAdapter,
  type SqlValue,
} from './src/backend/appCore.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// ---- SQLite Database Initialization ----
const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const dbPath = path.join(dataDir, 'earningpay.db');
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

const sqlAdapter: SqlAdapter = {
  exec: (sql: string) => {
    db.exec(sql);
  },
  get: <T = DbRow>(sql: string, ...params: SqlValue[]): T | undefined => {
    return db.prepare(sql).get(...params) as T | undefined;
  },
  all: <T = DbRow>(sql: string, ...params: SqlValue[]): T[] => {
    return db.prepare(sql).all(...params) as T[];
  },
  run: (sql: string, ...params: SqlValue[]) => {
    db.prepare(sql).run(...params);
  },
  transaction: <T>(fn: () => T): T => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },
};

initDatabaseSchema(sqlAdapter);

function legacyVerifyScrypt(password: string, expectedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  const bufA = Buffer.from(derived, 'utf8');
  const bufB = Buffer.from(expectedHash, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

const handleApi = createApiEngine(sqlAdapter, {
  isProd: IS_PROD,
  sessionSecret: process.env.SESSION_SECRET,
  adminUsername: process.env.ADMIN_USERNAME,
  adminPassword: process.env.ADMIN_PASSWORD,
  resendApiKey: process.env.RESEND_API_KEY,
  resendFrom: process.env.RESEND_FROM,
  corsOrigins: process.env.CORS_ORIGIN,
  legacyVerifyPassword: legacyVerifyScrypt,
});

// ---- Express Application ----
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));

app.use('/api', async (req, res) => {
  const headers: Record<string, string | undefined> = {};
  for (const [key, val] of Object.entries(req.headers)) {
    if (typeof val === 'string') {
      headers[key.toLowerCase()] = val;
    } else if (Array.isArray(val)) {
      headers[key.toLowerCase()] = val.join(', ');
    }
  }
  const forwarded = headers['x-forwarded-for'];
  const ip = forwarded ? forwarded.split(',')[0].trim() : req.socket.remoteAddress || 'unknown';
  const reqPath = req.originalUrl.split('?')[0];

  const out = await handleApi({
    method: req.method,
    path: reqPath,
    headers,
    body: req.body,
    ip,
  });

  for (const [k, v] of Object.entries(out.headers)) {
    if (k.toLowerCase() === 'set-cookie' && Array.isArray(v)) {
      for (const cookie of v) {
        res.append('Set-Cookie', cookie);
      }
    } else if (!Array.isArray(v)) {
      res.setHeader(k, v);
    }
  }

  if (out.status === 204) {
    res.status(204).end();
    return;
  }
  res.status(out.status).json(out.body);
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
