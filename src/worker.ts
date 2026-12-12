import { DurableObject } from 'cloudflare:workers';
import {
  createApiEngine,
  initDatabaseSchema,
  type DbRow,
  type SqlAdapter,
  type SqlValue,
} from './backend/appCore.ts';

export interface Env {
  ASSETS: Fetcher;
  EARNINGPAY_DB: DurableObjectNamespace;
  ENVIRONMENT?: string;
  SESSION_SECRET?: string;
  ADMIN_USERNAME?: string;
  ADMIN_PASSWORD?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  CORS_ORIGIN?: string;
}

export class EarningPayDatabase extends DurableObject<Env> {
  private readonly adapter: SqlAdapter;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql = this.ctx.storage.sql;
    this.adapter = {
      exec: (query: string) => {
        sql.exec(query);
      },
      get: <T = DbRow>(query: string, ...params: SqlValue[]): T | undefined => {
        const rows = sql.exec(query, ...params).toArray();
        return rows[0] as T | undefined;
      },
      all: <T = DbRow>(query: string, ...params: SqlValue[]): T[] => {
        return sql.exec(query, ...params).toArray() as T[];
      },
      run: (query: string, ...params: SqlValue[]) => {
        sql.exec(query, ...params);
      },
      transaction: <T>(fn: () => T): T => {
        return this.ctx.storage.transactionSync(fn);
      },
    };

    this.ctx.blockConcurrencyWhile(async () => {
      initDatabaseSchema(this.adapter);
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const hostname = url.hostname.toLowerCase();
    const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1';
    const isProd = this.env.ENVIRONMENT === 'production' || !isLocalhost;

    const handleApi = createApiEngine(this.adapter, {
      isProd,
      sessionSecret: this.env.SESSION_SECRET,
      adminUsername: this.env.ADMIN_USERNAME,
      adminPassword: this.env.ADMIN_PASSWORD,
      resendApiKey: this.env.RESEND_API_KEY,
      resendFrom: this.env.RESEND_FROM,
      corsOrigins: this.env.CORS_ORIGIN,
    });

    const headers: Record<string, string | undefined> = {};
    request.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });

    let parsedBody: unknown = undefined;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase())) {
      const contentType = headers['content-type'] || '';
      if (contentType.includes('application/json')) {
        const text = await request.text();
        if (text.length > 512 * 1024) {
          return new Response(JSON.stringify({ code: 'PAYLOAD_TOO_LARGE' }), {
            status: 413,
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
          });
        }
        if (text.trim().length > 0) {
          try {
            parsedBody = JSON.parse(text);
          } catch {
            return new Response(JSON.stringify({ code: 'INVALID_JSON' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
            });
          }
        }
      }
    }

    const ip =
      headers['cf-connecting-ip'] ||
      (headers['x-forwarded-for'] ? headers['x-forwarded-for'].split(',')[0].trim() : '') ||
      'unknown';

    const out = await handleApi({
      method: request.method,
      path: url.pathname,
      headers,
      body: parsedBody,
      ip,
    });

    const responseHeaders = new Headers();
    for (const [k, v] of Object.entries(out.headers)) {
      if (Array.isArray(v)) {
        for (const item of v) {
          responseHeaders.append(k, item);
        }
      } else {
        responseHeaders.set(k, v);
      }
    }

    return new Response(out.status === 204 ? null : JSON.stringify(out.body), {
      status: out.status,
      headers: responseHeaders,
    });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const id = env.EARNINGPAY_DB.idFromName('main');
      const stub = env.EARNINGPAY_DB.get(id);
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
