import { createHmac } from 'node:crypto';

export type WhoGoHostConfig = {
  apiUrl: string;
  email: string;
  apiKey: string;
  nameservers: string[];
  sandbox: boolean;
  dnsCname?: string;
  dnsIp?: string;
};

export type DomainTldPrice = {
  tld: string;
  priceNgn: number;
  renewNgn: number;
  popular?: boolean;
};

export type DomainContact = {
  firstname: string;
  lastname: string;
  fullname?: string;
  companyname?: string;
  email: string;
  address1: string;
  city: string;
  state: string;
  zipcode?: string;
  country: string;
  phonenumber: string;
};

export type DomainLookupResult = {
  domain: string;
  tld: string;
  available: boolean;
  statusText: string;
  source: 'whogohost' | 'local';
};

export const DEFAULT_WHOGOHOST_API_URL =
  'https://www.whogohost.com/host/modules/addons/DomainsReseller/api/index.php';

export const DEFAULT_WHOGOHOST_NS = ['ns1.whogohost.com', 'ns2.whogohost.com'];

export const ALLOWED_MERCHANT_TLDS = ['.com.ng', '.name.ng'] as const;

export const DEFAULT_DOMAIN_TLDS: DomainTldPrice[] = [
  { tld: '.com.ng', priceNgn: 6500, renewNgn: 6500, popular: true },
  { tld: '.name.ng', priceNgn: 2500, renewNgn: 2500, popular: true },
];

export function isAllowedMerchantDomain(input: unknown): boolean {
  const clean = normalizeDomainName(input);
  if (!isValidCustomDomain(clean)) return false;
  return ALLOWED_MERCHANT_TLDS.some(tld => clean.endsWith(tld));
}

export function formatUtcHourStamp(date = new Date()): string {
  const yy = String(date.getUTCFullYear()).slice(-2);
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  return `${yy}-${mm}-${dd} ${hh}`;
}

/**
 * Matches WhoGoHost / Go54 DomainsReseller PHP formula:
 * base64_encode(hash_hmac("sha256", "<api-key>", "<email>:" . gmdate("y-m-d H")))
 */
export function whogohostToken(email: string, apiKey: string, date = new Date()): string {
  const key = `${email.trim()}:${formatUtcHourStamp(date)}`;
  const hex = createHmac('sha256', key).update(apiKey.trim()).digest('hex');
  return Buffer.from(hex, 'utf8').toString('base64');
}

function appendFormValue(params: URLSearchParams, prefix: string, value: unknown) {
  if (value === undefined || value === null) return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      appendFormValue(params, `${prefix}[${index}]`, item);
    });
    return;
  }
  if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      appendFormValue(params, `${prefix}[${k}]`, v);
    }
    return;
  }
  if (typeof value === 'boolean') {
    params.append(prefix, value ? '1' : '0');
    return;
  }
  params.append(prefix, String(value));
}

export function encodeForm(payload: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(payload)) {
    appendFormValue(params, k, v);
  }
  return params.toString();
}

export function normalizeDomainName(input: unknown): string {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split('?')[0]
    .split(':')[0]
    .replace(/^www\./i, '');
}

export function isValidCustomDomain(domain: string): boolean {
  if (!domain || domain.length > 120) return false;
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i.test(domain);
}

export async function whogohostRequest(
  config: WhoGoHostConfig,
  endpointPath: string,
  method: 'GET' | 'POST' = 'POST',
  payload?: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: Record<string, any>; rawText: string; error?: string }> {
  const baseUrl = (config.apiUrl || DEFAULT_WHOGOHOST_API_URL).replace(/\/+$/, '');
  const cleanPath = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
  const url = `${baseUrl}${cleanPath}`;
  const headers: Record<string, string> = {
    username: config.email.trim(),
    token: whogohostToken(config.email, config.apiKey),
    Accept: 'application/json',
  };

  let body: string | undefined;
  let fullUrl = url;
  if (method === 'POST') {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = payload ? encodeForm(payload) : '';
  } else if (payload && Object.keys(payload).length) {
    fullUrl += (url.includes('?') ? '&' : '?') + encodeForm(payload);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16000);
  try {
    const res = await fetch(fullUrl, {
      method,
      headers,
      body,
      signal: controller.signal,
    });
    const rawText = await res.text();
    let parsed: Record<string, any> = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { raw: rawText };
    }
    const apiFailed =
      !res.ok ||
      parsed.result === 'error' ||
      parsed.status === 'error' ||
      Boolean(parsed.error && !parsed.result && !Array.isArray(parsed));
    const msg =
      typeof parsed.message === 'string'
        ? parsed.message
        : typeof parsed.error === 'string'
          ? parsed.error
          : !res.ok
            ? `WhoGoHost HTTP ${res.status}`
            : undefined;
    return {
      ok: !apiFailed,
      status: res.status,
      data: parsed,
      rawText,
      error: apiFailed ? msg || 'WhoGoHost API request failed.' : undefined,
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      data: {},
      rawText: '',
      error:
        err?.name === 'AbortError'
          ? 'WhoGoHost API request timed out.'
          : String(err?.message || 'Could not reach WhoGoHost Reseller API.'),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupDomains(
  config: WhoGoHostConfig,
  sld: string,
  tlds: string[]
): Promise<{ ok: boolean; results: DomainLookupResult[]; error?: string }> {
  const res = await whogohostRequest(config, '/domains/lookup', 'POST', {
    searchTerm: sld,
    punnyCodeSearchTerm: sld,
    tldsToInclude: tlds,
    isIdnDomain: false,
    premiumEnabled: false,
  });
  if (!res.ok) {
    return { ok: false, results: [], error: res.error };
  }

  const map = new Map<string, DomainLookupResult>();
  const recordEntry = (domainName: string, entry: Record<string, any>) => {
    const norm = normalizeDomainName(domainName || entry.domainName || entry.domain);
    if (!norm || !norm.includes('.')) return;
    const statusRaw = String(entry.status || entry.availability || '').toLowerCase();
    const isAvail =
      typeof entry.isAvailable === 'boolean'
        ? entry.isAvailable
        : typeof entry.available === 'boolean'
          ? entry.available
          : statusRaw === 'available' || statusRaw === '0' || statusRaw === 'true';
    const tld = '.' + norm.split('.').slice(1).join('.');
    map.set(norm, {
      domain: norm,
      tld,
      available: isAvail,
      statusText: isAvail ? 'Available' : 'Taken',
      source: 'whogohost',
    });
  };

  const candidates = Array.isArray(res.data)
    ? res.data
    : Array.isArray(res.data?.result)
      ? res.data.result
      : Array.isArray(res.data?.domains)
        ? res.data.domains
        : null;

  if (candidates) {
    for (const item of candidates) {
      if (item && typeof item === 'object') {
        recordEntry(String(item.domainName || item.domain || item.name || ''), item);
      }
    }
  } else if (res.data && typeof res.data === 'object') {
    const bag =
      res.data.result && typeof res.data.result === 'object'
        ? res.data.result
        : res.data.domains && typeof res.data.domains === 'object'
          ? res.data.domains
          : res.data;
    for (const [k, v] of Object.entries(bag)) {
      if (k.includes('.') && v && typeof v === 'object') {
        recordEntry(k, v as Record<string, any>);
      }
    }
  }

  return { ok: true, results: Array.from(map.values()) };
}

export async function registerDomain(
  config: WhoGoHostConfig,
  params: {
    domain: string;
    years?: number;
    contact: DomainContact;
    nameservers?: string[];
  }
): Promise<{
  ok: boolean;
  orderId?: string;
  domain: string;
  nameservers: string[];
  error?: string;
  raw?: Record<string, any>;
}> {
  const nsList = (params.nameservers && params.nameservers.length >= 2
    ? params.nameservers
    : config.nameservers.length >= 2
      ? config.nameservers
      : DEFAULT_WHOGOHOST_NS
  ).slice(0, 5);

  const nameservers: Record<string, string> = {};
  nsList.forEach((ns, i) => {
    nameservers[`ns${i + 1}`] = ns.trim();
  });

  const c: DomainContact = {
    ...params.contact,
    fullname:
      params.contact.fullname ||
      `${params.contact.firstname} ${params.contact.lastname}`.trim(),
    country: params.contact.country || 'NG',
    zipcode: params.contact.zipcode || '100001',
  };

  const payload = {
    domain: normalizeDomainName(params.domain),
    regperiod: Math.max(1, Math.min(10, Number(params.years || 1))),
    nameservers,
    contacts: {
      registrant: c,
      admin: c,
      tech: c,
      billing: c,
    },
  };

  const res = await whogohostRequest(config, '/order/domains/register', 'POST', payload);
  if (!res.ok) {
    return {
      ok: false,
      domain: payload.domain,
      nameservers: nsList,
      error: res.error || 'WhoGoHost could not register this domain.',
      raw: res.data,
    };
  }

  return {
    ok: true,
    orderId: String(
      res.data?.orderid ||
        res.data?.order_id ||
        res.data?.domainid ||
        res.data?.id ||
        `WGH-${Date.now()}`
    ),
    domain: payload.domain,
    nameservers: nsList,
    raw: res.data,
  };
}

export async function renewDomain(
  config: WhoGoHostConfig,
  domain: string,
  years = 1
): Promise<{ ok: boolean; error?: string; raw?: Record<string, any> }> {
  const res = await whogohostRequest(config, '/order/domains/renew', 'POST', {
    domain: normalizeDomainName(domain),
    regperiod: Math.max(1, Math.min(10, Number(years || 1))),
  });
  return { ok: res.ok, error: res.error, raw: res.data };
}

export async function getNameservers(
  config: WhoGoHostConfig,
  domain: string
): Promise<{ ok: boolean; nameservers: string[]; error?: string }> {
  const clean = normalizeDomainName(domain);
  const res = await whogohostRequest(
    config,
    `/domains/${encodeURIComponent(clean)}/nameservers`,
    'GET'
  );
  if (!res.ok) return { ok: false, nameservers: [], error: res.error };
  const ns: string[] = [];
  for (let i = 1; i <= 5; i++) {
    const val = res.data?.[`ns${i}`] || res.data?.[`nameserver${i}`];
    if (val) ns.push(String(val));
  }
  return { ok: true, nameservers: ns };
}

export async function updateNameservers(
  config: WhoGoHostConfig,
  domain: string,
  nameservers: string[]
): Promise<{ ok: boolean; error?: string }> {
  const clean = normalizeDomainName(domain);
  const body: Record<string, string> = {};
  nameservers.slice(0, 5).forEach((ns, i) => {
    body[`nameserver${i + 1}`] = ns.trim();
  });
  const res = await whogohostRequest(
    config,
    `/domains/${encodeURIComponent(clean)}/nameservers`,
    'POST',
    body
  );
  return { ok: res.ok, error: res.error };
}

export async function getDomainInfo(
  config: WhoGoHostConfig,
  domain: string
): Promise<{ ok: boolean; domain: string; nameservers: string[]; error?: string }> {
  const clean = normalizeDomainName(domain);
  const res = await whogohostRequest(
    config,
    `/domains/${encodeURIComponent(clean)}/information`,
    'GET'
  );
  if (!res.ok) return { ok: false, domain: clean, nameservers: [], error: res.error };
  const nsObj =
    res.data?.nameservers && typeof res.data.nameservers === 'object'
      ? (res.data.nameservers as Record<string, unknown>)
      : res.data || {};
  const nameservers: string[] = [];
  for (let i = 1; i <= 5; i++) {
    const val = nsObj[`ns${i}`] || nsObj[`nameserver${i}`];
    if (val) nameservers.push(String(val).trim());
  }
  return {
    ok: true,
    domain: String(res.data?.domain || clean),
    nameservers,
  };
}

export async function saveDomainDnsRecords(
  config: WhoGoHostConfig,
  domain: string
): Promise<{ ok: boolean; unsupported?: boolean; error?: string }> {
  const clean = normalizeDomainName(domain);
  const cnameTarget = (config.dnsCname || 'amf-tkdq.onrender.com')
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const aIp = String(config.dnsIp || '').trim();
  const dnsrecords: Array<{ hostname: string; type: string; address: string; priority?: string }> = [];
  if (aIp) {
    dnsrecords.push({ hostname: '@', type: 'A', address: aIp });
  }
  if (cnameTarget) {
    dnsrecords.push({ hostname: 'www', type: 'CNAME', address: cnameTarget });
    if (!aIp) {
      dnsrecords.push({ hostname: '@', type: 'CNAME', address: cnameTarget });
    }
  }
  if (!dnsrecords.length) {
    return { ok: false, error: 'No DNS target IP or CNAME configured.' };
  }
  const res = await whogohostRequest(
    config,
    `/domains/${encodeURIComponent(clean)}/dns`,
    'POST',
    { dnsrecords }
  );
  if (!res.ok) {
    const unsupported = /not supported/i.test(String(res.error || ''));
    return { ok: false, unsupported, error: res.error };
  }
  return { ok: true };
}

export async function testWhoGoHostConnection(config: WhoGoHostConfig) {
  if (!config.email || !config.apiKey) {
    return {
      ok: false,
      error: 'WhoGoHost Reseller email and API key are required.',
    };
  }
  const check = await lookupDomains(config, 'amftestcheck', ['.com']);
  return {
    ok: check.ok,
    error: check.error,
    checkedCount: check.results.length,
  };
}

export type CloudflareProvisionResult = {
  ok: boolean;
  skipped?: boolean;
  zoneId?: string;
  nameservers: string[];
  workerAttached?: boolean;
  error?: string;
};

async function cfRequest(
  apiToken: string,
  path: string,
  method = 'GET',
  body?: Record<string, unknown>
): Promise<{ ok: boolean; status: number; result?: any; error?: string }> {
  try {
    const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${apiToken.trim()}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json().catch(() => null)) as Record<string, any> | null;
    const ok = Boolean(res.ok && json?.success !== false);
    const errMsg =
      (Array.isArray(json?.errors) && json.errors[0]?.message) ||
      json?.message ||
      (!ok ? `Cloudflare HTTP ${res.status}` : '');
    return { ok, status: res.status, result: json?.result, error: errMsg || undefined };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      error: String(err?.message || 'Could not reach Cloudflare API.'),
    };
  }
}

export const DEFAULT_CLOUDFLARE_WORKER_NAME = 'amf-domain-proxy';

export function buildProxyWorkerSource(originHost = 'amf-tkdq.onrender.com'): string {
  const safeHost = String(originHost || 'amf-tkdq.onrender.com')
    .trim()
    .replace(/^https?:\/\//i, '')
    .split('/')[0] || 'amf-tkdq.onrender.com';
  return `export default {
  async fetch(request) {
    const url = new URL(request.url);
    const origHost = url.hostname;
    url.hostname = ${JSON.stringify(safeHost)};
    const headers = new Headers(request.headers);
    headers.set('x-amf-host', origHost);
    return fetch(new Request(url.toString(), {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
      redirect: 'manual',
    }));
  }
};
`;
}

export async function ensureCloudflareWorker(params: {
  apiToken: string;
  accountId: string;
  workerName?: string;
  originHost?: string;
}): Promise<{ ok: boolean; workerName: string; error?: string }> {
  const apiToken = String(params.apiToken || '').trim();
  const accountId = String(params.accountId || '').trim();
  const workerName =
    String(params.workerName || DEFAULT_CLOUDFLARE_WORKER_NAME).trim() ||
    DEFAULT_CLOUDFLARE_WORKER_NAME;
  if (!apiToken || !accountId) {
    return { ok: false, workerName, error: 'Missing CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID.' };
  }
  const source = buildProxyWorkerSource(params.originHost || 'amf-tkdq.onrender.com');
  const form = new FormData();
  form.append(
    'metadata',
    new Blob(
      [
        JSON.stringify({
          main_module: 'worker.js',
          compatibility_date: '2024-09-23',
        }),
      ],
      { type: 'application/json' }
    ),
    'metadata.json'
  );
  form.append(
    'worker.js',
    new Blob([source], { type: 'application/javascript+module' }),
    'worker.js'
  );

  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/workers/scripts/${encodeURIComponent(workerName)}`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${apiToken}`,
        },
        body: form,
      }
    );
    const json = (await res.json().catch(() => null)) as Record<string, any> | null;
    const ok = Boolean(res.ok && json?.success !== false);
    const errMsg =
      (Array.isArray(json?.errors) && json.errors[0]?.message) ||
      json?.message ||
      (!ok ? `Cloudflare Worker upload HTTP ${res.status}` : '');
    return { ok, workerName, error: errMsg || undefined };
  } catch (err: any) {
    return {
      ok: false,
      workerName,
      error: String(err?.message || 'Could not upload Worker script to Cloudflare.'),
    };
  }
}

export async function provisionCloudflareZone(params: {
  apiToken: string;
  accountId: string;
  workerName?: string;
  originHost?: string;
  domain: string;
}): Promise<CloudflareProvisionResult> {
  const apiToken = String(params.apiToken || '').trim();
  const accountId = String(params.accountId || '').trim();
  const workerName =
    String(params.workerName || DEFAULT_CLOUDFLARE_WORKER_NAME).trim() ||
    DEFAULT_CLOUDFLARE_WORKER_NAME;
  const domain = normalizeDomainName(params.domain);
  if (!apiToken || !accountId || !domain) {
    return { ok: false, skipped: true, nameservers: [] };
  }

  // Ensure the reverse-proxy Worker script exists in the Cloudflare account
  await ensureCloudflareWorker({
    apiToken,
    accountId,
    workerName,
    originHost: params.originHost,
  }).catch(() => null);

  let zone: any = null;
  const existing = await cfRequest(
    apiToken,
    `/zones?name=${encodeURIComponent(domain)}&account.id=${encodeURIComponent(accountId)}`,
    'GET'
  );
  if (existing.ok && Array.isArray(existing.result) && existing.result.length) {
    zone = existing.result[0];
  } else {
    const created = await cfRequest(apiToken, '/zones', 'POST', {
      name: domain,
      account: { id: accountId },
      jump_start: false,
      type: 'full',
    });
    if (!created.ok || !created.result?.id) {
      return {
        ok: false,
        nameservers: [],
        error: created.error || 'Could not add domain zone to Cloudflare.',
      };
    }
    zone = created.result;
  }

  const zoneId = String(zone.id);
  const nameservers = Array.isArray(zone.name_servers)
    ? zone.name_servers.map(String).filter(Boolean)
    : [];

  // Ensure proxied A records pointing to 192.0.2.1 for @ and www so Cloudflare Worker handles traffic
  const recordsRes = await cfRequest(
    apiToken,
    `/zones/${encodeURIComponent(zoneId)}/dns_records?per_page=100`,
    'GET'
  );
  const existingRecords = Array.isArray(recordsRes.result) ? recordsRes.result : [];
  const wantedHosts = [domain, `www.${domain}`];
  for (const hostName of wantedHosts) {
    let hasValid = false;
    for (const rec of existingRecords) {
      if (String(rec.name || '').toLowerCase() !== hostName) continue;
      if (!['A', 'AAAA', 'CNAME'].includes(String(rec.type || ''))) continue;
      if (rec.type === 'A' && rec.content === '192.0.2.1' && rec.proxied === true) {
        hasValid = true;
      } else if (rec.id) {
        await cfRequest(
          apiToken,
          `/zones/${encodeURIComponent(zoneId)}/dns_records/${encodeURIComponent(String(rec.id))}`,
          'DELETE'
        ).catch(() => null);
      }
    }
    if (!hasValid) {
      await cfRequest(
        apiToken,
        `/zones/${encodeURIComponent(zoneId)}/dns_records`,
        'POST',
        {
          type: 'A',
          name: hostName,
          content: '192.0.2.1',
          ttl: 1,
          proxied: true,
        }
      );
    }
  }

  // Set SSL/TLS encryption mode to Full so Cloudflare connects over HTTPS to Render
  await cfRequest(apiToken, `/zones/${encodeURIComponent(zoneId)}/settings/ssl`, 'PATCH', {
    value: 'full',
  }).catch(() => null);

  let workerAttached = false;
  if (workerName) {
    const routesRes = await cfRequest(
      apiToken,
      `/zones/${encodeURIComponent(zoneId)}/workers/routes`,
      'GET'
    );
    const existingRoutes = Array.isArray(routesRes.result) ? routesRes.result : [];
    let okCount = 0;
    for (const pattern of [`${domain}/*`, `www.${domain}/*`]) {
      const match = existingRoutes.find((r: any) => String(r.pattern) === pattern);
      if (match && String(match.script) === workerName) {
        okCount++;
        continue;
      }
      if (match?.id) {
        const putRes = await cfRequest(
          apiToken,
          `/zones/${encodeURIComponent(zoneId)}/workers/routes/${encodeURIComponent(String(match.id))}`,
          'PUT',
          { pattern, script: workerName }
        );
        if (putRes.ok) okCount++;
      } else {
        const postRes = await cfRequest(
          apiToken,
          `/zones/${encodeURIComponent(zoneId)}/workers/routes`,
          'POST',
          { pattern, script: workerName }
        );
        if (postRes.ok) okCount++;
      }
    }
    workerAttached = okCount === 2;
  }

  // Best-effort activation check
  await cfRequest(
    apiToken,
    `/zones/${encodeURIComponent(zoneId)}/activation_check`,
    'PUT'
  ).catch(() => null);

  return {
    ok: true,
    zoneId,
    nameservers,
    workerAttached,
  };
}
