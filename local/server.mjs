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
const { handler, publicSitemapUrls, seoMetaForRequest, resolveBootStoreForRequest } = await import(backendUrl);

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

const escHtml = value =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const escXml = value =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const renderBootPrepaintHtml = bootStore => {
  if (!bootStore) return '';
  if (!bootStore.live || !bootStore.initialData?.business) {
    return '<style>html,body{margin:0;background:#f8f5ed;}</style><div style="min-height:100vh;background:#f8f5ed"></div>';
  }
  const biz = bootStore.initialData.business;
  const site = biz.site && typeof biz.site === 'object' ? biz.site : {};
  const products = Array.isArray(bootStore.initialData.products)
    ? bootStore.initialData.products
    : [];
  const rawHero =
    site.heroImage || (products.find(p => p && p.image) || {}).image || '';
  const heroUrl =
    typeof rawHero === 'string' && /^https?:\/\//i.test(rawHero) ? rawHero : '';
  const brandName = escHtml(biz.name || 'Store');
  const tagline = escHtml(biz.tagline || site.headline || '');
  const accentRaw = String(site.accent || '').trim();
  const accent = /^#[0-9a-f]{3,8}$/i.test(accentRaw) ? accentRaw : '#0c604d';
  const aboutText = escHtml(String(site.about || biz.description || '').trim());
  const catalogItems = products
    .slice(0, 24)
    .map(p => {
      const pName = escHtml(p?.name || '');
      const pDesc = escHtml(String(p?.description || '').trim());
      return pName ? `<li><b>${pName}</b>${pDesc ? ` — ${pDesc}` : ''}</li>` : '';
    })
    .filter(Boolean)
    .join('');
  return [
    `<style>html,body{margin:0;background:#0d0f12;}`,
    `.amf-boot-cover{position:relative;min-height:100vh;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#0d0f12;color:#fff;padding:24px;box-sizing:border-box;font-family:'DM Sans',system-ui,-apple-system,sans-serif;text-align:center;}`,
    `.amf-boot-cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.34;}`,
    `.amf-boot-shade{position:absolute;inset:0;background:radial-gradient(circle at 50% 45%,rgba(13,15,18,.28),rgba(13,15,18,.82));}`,
    `.amf-boot-inner{position:relative;z-index:1;max-width:600px;display:grid;gap:16px;justify-items:center;}`,
    `.amf-boot-brand{margin:0;font-family:'Playfair Display',Georgia,serif;font-size:clamp(32px,7vw,62px);font-weight:700;line-height:1.05;letter-spacing:-.02em;color:#fff;}`,
    `.amf-boot-tag{margin:0;max-width:480px;color:rgba(255,255,255,.88);font-size:17px;line-height:1.6;}`,
    `.amf-boot-cta{display:inline-flex;align-items:center;gap:8px;margin-top:6px;padding:15px 30px;border-radius:999px;background:${escHtml(accent)};color:#fff;font-size:13px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;}`,
    `</style>`,
    `<section class="amf-boot-cover" aria-label="Welcome to ${brandName}">`,
    heroUrl ? `<img src="${escHtml(heroUrl)}" alt="${brandName}" decoding="async" />` : '',
    `<div class="amf-boot-shade"></div>`,
    `<div class="amf-boot-inner">`,
    `<h1 class="amf-boot-brand">${brandName}</h1>`,
    tagline ? `<p class="amf-boot-tag">${tagline}</p>` : '',
    `<span class="amf-boot-cta">ENTER STORE &rarr;</span>`,
    `</div></section>`,
    aboutText || catalogItems
      ? `<noscript><section style="max-width:800px;margin:24px auto;padding:20px;font-family:sans-serif;">${aboutText ? `<p>${aboutText}</p>` : ''}${catalogItems ? `<ul>${catalogItems}</ul>` : ''}</section></noscript>`
      : '',
  ].join('');
};

const applySeoToHtml = (html, meta) => {
  if (!meta) return html;
  const siteName = escHtml(meta.siteName || 'AMF for Business');
  const title = escHtml(meta.title);
  const desc = escHtml(meta.description);
  const canonical = escHtml(meta.canonical);
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${desc}" />`
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${canonical}" />`
    )
    .replace(
      /<meta\s+property="og:site_name"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:site_name" content="${siteName}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${title}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${desc}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${canonical}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${title}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${desc}" />`
    );
  if (meta.jsonLd) {
    const safeLd = JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c');
    out = out.replace(
      /<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
      () => `<script type="application/ld+json">${safeLd}</script>`
    );
  }
  if (meta.image) {
    const imgTag = `<meta property="og:image" content="${escHtml(meta.image)}" />\n    <meta name="twitter:image" content="${escHtml(meta.image)}" />`;
    out = out.replace('</head>', `    ${imgTag}\n  </head>`);
  }
  return out;
};

const tryServeStatic = async (req, res, url) => {
  const pathname = url.pathname;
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

  let html = await fsp.readFile(DIST_INDEX, 'utf8');
  const reqSlug = url.searchParams.get('store') || '';
  const reqHost = url.searchParams.get('domain') || url.hostname || '';
  const [meta, bootStore] = await Promise.all([
    typeof seoMetaForRequest === 'function'
      ? seoMetaForRequest({
          slug: reqSlug,
          host: reqHost,
          origin: url.origin,
        }).catch(() => null)
      : Promise.resolve(null),
    typeof resolveBootStoreForRequest === 'function'
      ? resolveBootStoreForRequest({
          slug: reqSlug,
          host: reqHost,
        }).catch(() => null)
      : Promise.resolve(null),
  ]);
  if (meta) html = applySeoToHtml(html, meta);
  if (bootStore) {
    const safeBootJson = JSON.stringify(bootStore).replace(/</g, '\\u003c');
    html = html.replace(
      /<\/head>/i,
      `    <script>window.__AMF_BOOT_STORE__=${safeBootJson};</script>\n  </head>`
    );
    const bootPrepaint = renderBootPrepaintHtml(bootStore);
    if (bootPrepaint) {
      html = html.replace(
        /<div\s+id=["']root["']\s*><\/div>/i,
        () => `<div id="root">${bootPrepaint}</div>`
      );
    }
  }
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
    const proto =
      String(req.headers['x-forwarded-proto'] || 'http')
        .split(',')[0]
        .trim() || 'http';
    const hostHeader =
      String(
        req.headers['x-amf-host'] ||
          req.headers['x-forwarded-host'] ||
          req.headers.host ||
          '127.0.0.1'
      )
        .split(',')[0]
        .trim() || '127.0.0.1';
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

    const requestOrigin =
      url.hostname === 'localhost' || url.hostname === '127.0.0.1'
        ? String(process.env.SITE_URL || url.origin).replace(/\/+$/, '')
        : url.origin.replace(/\/+$/, '');

    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/robots.txt') {
      const robotsTxt = [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        `Sitemap: ${requestOrigin}/sitemap.xml`,
        '',
      ].join('\n');
      res.writeHead(200, {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'public, max-age=3600',
      });
      if (req.method === 'HEAD') return res.end();
      return res.end(robotsTxt);
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/sitemap.xml') {
      const entries =
        typeof publicSitemapUrls === 'function'
          ? await publicSitemapUrls(requestOrigin)
          : [{ loc: `${requestOrigin}/`, changefreq: 'daily', priority: '1.0' }];
      const xml =
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        entries
          .map(
            item =>
              `  <url>\n    <loc>${escXml(item.loc)}</loc>${item.lastmod ? `\n    <lastmod>${escXml(item.lastmod)}</lastmod>` : ''}\n    <changefreq>${escXml(item.changefreq)}</changefreq>\n    <priority>${escXml(item.priority)}</priority>\n  </url>`
          )
          .join('\n') +
        '\n</urlset>\n';
      res.writeHead(200, {
        'content-type': 'application/xml; charset=utf-8',
        'cache-control': 'public, max-age=1800',
      });
      if (req.method === 'HEAD') return res.end();
      return res.end(xml);
    }

    if (!url.pathname.startsWith('/api/')) {
      const served = await tryServeStatic(req, res, url);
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
