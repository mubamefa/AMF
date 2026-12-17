import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, '.local-data');
const SQLITE_FILE = path.join(DATA_DIR, 'amf.db');
const LEGACY_JSON_FILE = path.join(DATA_DIR, 'db.json');
const STORAGE_DIR = path.join(DATA_DIR, 'storage');

// Load .env if present (when running outside local/server.mjs, e.g. standalone scripts)
const envFile = path.join(ROOT_DIR, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

const DATABASE_URL = String(process.env.DATABASE_URL || '').trim();
export const storageBackendMode = DATABASE_URL ? 'postgres' : 'sqlite';

let pgPoolPromise = null;
const getPgPool = async () => {
  if (!pgPoolPromise) {
    pgPoolPromise = (async () => {
      const { default: pg } = await import('pg');
      const { Pool } = pg;
      const isLocalDb =
        DATABASE_URL.includes('localhost') || DATABASE_URL.includes('127.0.0.1');
      const ssl =
        process.env.PGSSLMODE === 'disable' || isLocalDb
          ? false
          : { rejectUnauthorized: false };
      const pool = new Pool({
        connectionString: DATABASE_URL,
        ssl,
        max: Number(process.env.PG_POOL_MAX || 10),
        idleTimeoutMillis: 30000,
      });
      await pool.query(`
        CREATE TABLE IF NOT EXISTS kv_records (
          tbl TEXT NOT NULL,
          id TEXT NOT NULL,
          ord BIGSERIAL NOT NULL,
          data TEXT NOT NULL,
          PRIMARY KEY (tbl, id)
        );
        CREATE INDEX IF NOT EXISTS idx_kv_tbl_ord ON kv_records (tbl, ord);
        CREATE TABLE IF NOT EXISTS kv_storage (
          path TEXT PRIMARY KEY,
          content TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      return pool;
    })();
  }
  return pgPoolPromise;
};

let sqlitePromise = null;
const getSqlite = async () => {
  if (!sqlitePromise) {
    sqlitePromise = (async () => {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
      const { DatabaseSync } = await import('node:sqlite');
      const sqlite = new DatabaseSync(SQLITE_FILE);
      sqlite.exec(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS kv_records (
          tbl TEXT NOT NULL,
          id TEXT NOT NULL,
          ord INTEGER NOT NULL DEFAULT 0,
          data TEXT NOT NULL,
          PRIMARY KEY (tbl, id)
        );
        CREATE INDEX IF NOT EXISTS idx_kv_tbl_ord ON kv_records (tbl, ord);
      `);
      const countRow = sqlite.prepare('SELECT COUNT(*) AS cnt FROM kv_records').get();
      if (Number(countRow?.cnt || 0) === 0 && fs.existsSync(LEGACY_JSON_FILE)) {
        try {
          const legacy = JSON.parse(fs.readFileSync(LEGACY_JSON_FILE, 'utf8') || '{}');
          const insertStmt = sqlite.prepare(
            'INSERT OR REPLACE INTO kv_records (tbl, id, ord, data) VALUES (?, ?, ?, ?)'
          );
          let seq = 1;
          for (const [tbl, rows] of Object.entries(legacy)) {
            if (!Array.isArray(rows)) continue;
            for (const row of rows) {
              if (!row || typeof row !== 'object') continue;
              const id = String(row.id || randomUUID());
              insertStmt.run(tbl, id, seq++, JSON.stringify({ ...row, id }));
            }
          }
        } catch {
          // ignore malformed legacy file
        }
      }
      return sqlite;
    })();
  }
  return sqlitePromise;
};

const sqliteNextOrder = (sqlite, tbl) => {
  const row = sqlite
    .prepare('SELECT COALESCE(MAX(ord), 0) AS m FROM kv_records WHERE tbl = ?')
    .get(tbl);
  return Number(row?.m || 0) + 1;
};

export const db = {
  async list(table, options = {}) {
    const offset = Math.max(0, Number(options.nextToken || 0) || 0);
    const limit = Math.max(1, Number(options.limit || 50) || 50);
    if (DATABASE_URL) {
      const pool = await getPgPool();
      const { rows } = await pool.query(
        'SELECT data FROM kv_records WHERE tbl = $1 ORDER BY ord ASC, id ASC LIMIT $2 OFFSET $3',
        [String(table), limit + 1, offset]
      );
      const hasMore = rows.length > limit;
      const items = rows.slice(0, limit).map(r => JSON.parse(r.data));
      const nextToken = hasMore ? String(offset + limit) : undefined;
      return { items, nextToken };
    }
    const sqlite = await getSqlite();
    const rows = sqlite
      .prepare('SELECT data FROM kv_records WHERE tbl = ? ORDER BY ord ASC LIMIT ? OFFSET ?')
      .all(table, limit + 1, offset);
    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit).map(r => JSON.parse(r.data));
    const nextToken = hasMore ? String(offset + limit) : undefined;
    return { items, nextToken };
  },

  async get(table, ids = []) {
    if (!ids.length) return [];
    if (DATABASE_URL) {
      const pool = await getPgPool();
      const strIds = ids.map(String);
      const { rows } = await pool.query(
        'SELECT id, data FROM kv_records WHERE tbl = $1 AND id = ANY($2::text[])',
        [String(table), strIds]
      );
      const byId = new Map(rows.map(r => [String(r.id), JSON.parse(r.data)]));
      return strIds.map(id => byId.get(id));
    }
    const sqlite = await getSqlite();
    const stmt = sqlite.prepare('SELECT data FROM kv_records WHERE tbl = ? AND id = ?');
    return ids.map(id => {
      const row = stmt.get(table, String(id));
      return row ? JSON.parse(row.data) : undefined;
    });
  },

  async add(table, records = []) {
    if (!records.length) return [];
    if (DATABASE_URL) {
      const pool = await getPgPool();
      const createdIds = [];
      for (const record of records) {
        const id = randomUUID();
        await pool.query(
          'INSERT INTO kv_records (tbl, id, data) VALUES ($1, $2, $3)',
          [String(table), id, JSON.stringify({ ...record, id })]
        );
        createdIds.push(id);
      }
      return createdIds;
    }
    const sqlite = await getSqlite();
    const stmt = sqlite.prepare(
      'INSERT INTO kv_records (tbl, id, ord, data) VALUES (?, ?, ?, ?)'
    );
    let ord = sqliteNextOrder(sqlite, table);
    const createdIds = [];
    for (const record of records) {
      const id = randomUUID();
      stmt.run(table, id, ord++, JSON.stringify({ ...record, id }));
      createdIds.push(id);
    }
    return createdIds;
  },

  async update(table, items = []) {
    if (!items.length) return [];
    if (DATABASE_URL) {
      const pool = await getPgPool();
      const results = [];
      for (const item of items) {
        const res = await pool.query(
          'UPDATE kv_records SET data = $1 WHERE tbl = $2 AND id = $3',
          [JSON.stringify({ ...item.record, id: item.id }), String(table), String(item.id)]
        );
        results.push(res.rowCount > 0);
      }
      return results;
    }
    const sqlite = await getSqlite();
    const findStmt = sqlite.prepare('SELECT ord FROM kv_records WHERE tbl = ? AND id = ?');
    const updateStmt = sqlite.prepare(
      'UPDATE kv_records SET data = ? WHERE tbl = ? AND id = ?'
    );
    const results = [];
    for (const item of items) {
      const existing = findStmt.get(table, String(item.id));
      if (!existing) {
        results.push(false);
        continue;
      }
      updateStmt.run(
        JSON.stringify({ ...item.record, id: item.id }),
        table,
        String(item.id)
      );
      results.push(true);
    }
    return results;
  },

  async delete(table, ids = []) {
    if (!ids.length) return [];
    if (DATABASE_URL) {
      const pool = await getPgPool();
      const results = [];
      for (const id of ids) {
        const res = await pool.query(
          'DELETE FROM kv_records WHERE tbl = $1 AND id = $2',
          [String(table), String(id)]
        );
        results.push(res.rowCount > 0);
      }
      return results;
    }
    const sqlite = await getSqlite();
    const findStmt = sqlite.prepare('SELECT 1 FROM kv_records WHERE tbl = ? AND id = ?');
    const delStmt = sqlite.prepare('DELETE FROM kv_records WHERE tbl = ? AND id = ?');
    const results = [];
    for (const id of ids) {
      const exists = Boolean(findStmt.get(table, String(id)));
      if (exists) delStmt.run(table, String(id));
      results.push(exists);
    }
    return results;
  },
};

export const json = (data, statusCode = 200) => ({
  statusCode,
  headers: { 'content-type': 'application/json' },
  body: data,
});

export const error = (message, statusCode = 400) => ({
  statusCode,
  headers: { 'content-type': 'application/json' },
  body: { error: message },
});

const compilePattern = pattern => {
  const space = pattern.indexOf(' ');
  const method = pattern.slice(0, space).toUpperCase();
  const routePath = pattern.slice(space + 1);
  const paramNames = [];
  const regexParts = routePath.split('/').map(segment => {
    if (segment.startsWith(':')) {
      paramNames.push(segment.slice(1));
      return '([^/]+)';
    }
    return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  });
  const regex = new RegExp(`^${regexParts.join('/')}$`);
  return { method, regex, paramNames };
};

export const router = routes => {
  const compiled = Object.entries(routes).map(([pattern, handlers]) => ({
    ...compilePattern(pattern),
    handlers: Array.isArray(handlers) ? handlers : [handlers],
  }));

  return async ctx => {
    const method = String(ctx.method || 'GET').toUpperCase();
    const pathname = String(ctx.path || '/');
    for (const entry of compiled) {
      if (entry.method !== method) continue;
      const match = pathname.match(entry.regex);
      if (!match) continue;
      const params = {};
      entry.paramNames.forEach((name, idx) => {
        params[name] = decodeURIComponent(match[idx + 1] || '');
      });
      const routeCtx = { ...ctx, params };
      let out;
      for (const fn of entry.handlers) {
        out = await fn(routeCtx);
        if (out) return out;
      }
      return out || json({ ok: true });
    }
    return error(`Not found: ${method} ${pathname}`, 404);
  };
};

export const secrets = {
  async readSecret(name) {
    if (process.env[name]) return process.env[name];
    if (name === 'AMF_ADMIN_KEY') return process.env.MILE_ADMIN_KEY || '';
    if (name === 'MILE_ADMIN_KEY') return process.env.AMF_ADMIN_KEY || '';
    return '';
  },
};

export const auth = {
  async getUser() {
    return { userId: 'local-owner' };
  },
};

export const notifications = {
  async send() {
    return { ok: true };
  },
};

let etherealTransportPromise = null;
const getEtherealTransport = async () => {
  if (!etherealTransportPromise) {
    etherealTransportPromise = nodemailer
      .createTestAccount()
      .then(account =>
        nodemailer.createTransport({
          host: account.smtp.host,
          port: account.smtp.port,
          secure: account.smtp.secure,
          auth: { user: account.user, pass: account.pass },
        })
      )
      .catch(() => null);
  }
  return etherealTransportPromise;
};

export const localEmail = {
  async send({ to, subject, html, from }) {
    const sender =
      from ||
      process.env.EMAIL_FROM ||
      'AMF for Business <no-reply@amfforbusiness.ng>';
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      try {
        const smtp = nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT || 587),
          secure: Number(process.env.SMTP_PORT || 587) === 465,
          auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        });
        await smtp.sendMail({ from: sender, to, subject, html });
        return { ok: true, provider: 'smtp', previewUrl: '' };
      } catch (err) {
        return {
          ok: false,
          provider: 'smtp',
          previewUrl: '',
          error: err?.message || 'SMTP send failed',
        };
      }
    }
    if (!DATABASE_URL) {
      try {
        const transporter = await getEtherealTransport();
        if (transporter) {
          const info = await transporter.sendMail({
            from: sender,
            to,
            subject,
            html,
          });
          const previewUrl = nodemailer.getTestMessageUrl(info) || '';
          return { ok: true, provider: 'ethereal', previewUrl };
        }
      } catch {
        // fall through to local-outbox capture
      }
    }
    return { ok: true, provider: 'local-outbox', previewUrl: '' };
  },
};

export const ai = {
  async generate({ prompt = '' }) {
    if (String(prompt).includes('Shop name:')) {
      return {
        text: 'Quality goods crafted for everyday life\n---\nWelcome to our online store. Browse our latest products and place your order directly online.',
      };
    }
    return {
      text: 'Thoughtfully selected for quality, style, and everyday value. Order online for fast delivery straight to your doorstep.',
    };
  },
};

const safeStoragePath = rel => {
  const cleanRel = String(rel || '').replace(/^\/+/, '');
  const resolved = path.resolve(STORAGE_DIR, cleanRel);
  if (!resolved.startsWith(STORAGE_DIR)) {
    throw new Error('Invalid storage path');
  }
  return resolved;
};

export const storage = {
  async write(items = []) {
    const results = [];
    if (DATABASE_URL) {
      const pool = await getPgPool();
      for (const item of items) {
        const cleanRel = String(item.path || '').replace(/^\/+/, '');
        if (!cleanRel || cleanRel.includes('..')) {
          results.push(false);
          continue;
        }
        await pool.query(
          `INSERT INTO kv_storage (path, content)
           VALUES ($1, $2)
           ON CONFLICT (path) DO UPDATE SET content = EXCLUDED.content`,
          [cleanRel, String(item.content || '')]
        );
        results.push(true);
      }
      return results;
    }
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
    for (const item of items) {
      const target = safeStoragePath(item.path);
      await fsp.mkdir(path.dirname(target), { recursive: true });
      await fsp.writeFile(target, Buffer.from(String(item.content || ''), 'base64'));
      results.push(true);
    }
    return results;
  },

  async read(paths = []) {
    const results = [];
    if (DATABASE_URL) {
      const pool = await getPgPool();
      for (const p of paths) {
        const cleanRel = String(p || '').replace(/^\/+/, '');
        const { rows } = await pool.query(
          'SELECT content FROM kv_storage WHERE path = $1',
          [cleanRel]
        );
        results.push(rows[0] ? { path: p, content: rows[0].content } : undefined);
      }
      return results;
    }
    for (const p of paths) {
      try {
        const target = safeStoragePath(p);
        const buf = await fsp.readFile(target);
        results.push({ path: p, content: buf.toString('base64') });
      } catch {
        results.push(undefined);
      }
    }
    return results;
  },

  async url(paths = []) {
    return paths.map(p => ({
      path: p,
      url: `/api/_local_storage/${encodeURIComponent(p)}`,
    }));
  },
};
