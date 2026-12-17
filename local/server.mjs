import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// Load .env if present (process environment variables take precedence)
const envPath = path.join(rootDir, '.env');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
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

const sdkUrl = pathToFileURL(path.join(__dirname, 'appdeploy-sdk.mjs')).href;
const { localEmail, storage, storageBackendMode } = await import(sdkUrl);
globalThis.__AMF_LOCAL_EMAIL__ = localEmail;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@appdeploy/sdk') {
      return { shortCircuit: true, url: sdkUrl };
    }
    return nextResolve(specifier, context);
  },
});

const backendUrl = pathToFileURL(path.resolve(rootDir, 'backend', 'index.ts')).href;
const { handler } = await import(backendUrl);

const PORT = Number(
  process.env.PORT || process.env.AMF_API_PORT || process.env.MILE_API_PORT || 3001
);
const HOST = process.env.HOST || '0.0.0.0';
const DIST_DIR = path.resolve(rootDir, 'dist');
const DIST_INDEX = path.join(DIST_DIR, 'index.html');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const mimeFor = filePath =>
  MIME_TYPES[path.extname(String(filePath || '')).toLowerCase()] ||
  'application/octet-stream';

const readBody = req =>
  new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      if (!chunks.length) return resolve(undefined);
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve(raw);
      }
    });
    req.on('error', reject);
  });

const tryServeStatic = async (req, res, pathname) => {
  if (!fs.existsSync(DIST_INDEX)) return false;
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;

  const cleanRel = pathname.replace(/^\/+/, '');
  if (cleanRel) {
    const candidate = path.resolve(DIST_DIR, cleanRel);
    if (candidate.startsWith(DIST_DIR)) {
      try {
        const stat = await fsp.stat(candidate);
        if (stat.isFile()) {
          const isHashedAsset = cleanRel.startsWith('assets/');
          res.writeHead(200, {
            'content-type': mimeFor(candidate),
            'cache-control': isHashedAsset
              ? 'public, max-age=31536000, immutable'
              : 'no-cache',
          });
          if (req.method === 'HEAD') return res.end(), true;
          const buf = await fsp.readFile(candidate);
          res.end(buf);
          return true;
        }
      } catch {
        // fall through to SPA index.html for client-side routes
      }
    }
  }

  // Do not fall back to index.html for missing file extensions in /assets
  if (pathname.startsWith('/assets/')) return false;

  const html = await fsp.readFile(DIST_INDEX);
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-cache',
  });
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  res.end(html);
  return true;
};

const server = http.createServer(async (req, res) => {
  try {
    const proto = req.headers['x-forwarded-proto'] || 'http';
    const hostHeader = req.headers['x-forwarded-host'] || req.headers.host || '127.0.0.1';
    const url = new URL(req.url || '/', `${proto}://${hostHeader}`);

    if (
      (req.method === 'GET' || req.method === 'HEAD') &&
      (url.pathname === '/api/health' ||
        url.pathname === '/api/ping' ||
        url.pathname === '/healthz')
    ) {
      res.writeHead(200, {
        'content-type': 'application/json',
        'cache-control': 'no-store, no-cache, must-revalidate',
      });
      if (req.method === 'HEAD') return res.end();
      return res.end(
        JSON.stringify({
          ok: true,
          db: storageBackendMode,
          ts: new Date().toISOString(),
        })
      );
    }

    if (req.method === 'GET' && url.pathname.startsWith('/api/_local_storage/')) {
      const rel = decodeURIComponent(url.pathname.slice('/api/_local_storage/'.length));
      if (!rel || rel.includes('..')) {
        res.writeHead(403);
        return res.end('Forbidden');
      }
      const [file] = await storage.read([rel]);
      if (!file?.content) {
        res.writeHead(404);
        return res.end('Not found');
      }
      const bytes = Buffer.from(String(file.content), 'base64');
      res.writeHead(200, {
        'content-type': mimeFor(rel),
        'cache-control': 'public, max-age=31536000, immutable',
      });
      return res.end(bytes);
    }

    if (!url.pathname.startsWith('/api/')) {
      const served = await tryServeStatic(req, res, url.pathname);
      if (served) return;
    }

    const body =
      req.method === 'GET' || req.method === 'HEAD'
        ? undefined
        : await readBody(req);
    const query = Object.fromEntries(url.searchParams.entries());
    const headers = {};
    for (const [k, v] of Object.entries(req.headers)) {
      headers[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : v || '';
    }

    const result = await handler({
      method: req.method || 'GET',
      path: url.pathname,
      query,
      body,
      params: {},
      event: { headers, queryStringParameters: query },
    });

    const statusCode = result?.statusCode || 200;
    const outHeaders = {
      'content-type': 'application/json',
      ...(result?.headers || {}),
    };
    const payload =
      result?.body === undefined
        ? ''
        : typeof result.body === 'string'
          ? result.body
          : JSON.stringify(result.body);
    res.writeHead(statusCode, outHeaders);
    res.end(payload);
  } catch (err) {
    console.error('LOCAL_API_ERROR', err);
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: err?.message || 'Internal server error' }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(
    `AMF for Business listening on http://${HOST}:${PORT} (db=${storageBackendMode}, static=${fs.existsSync(DIST_INDEX)})`
  );
});
