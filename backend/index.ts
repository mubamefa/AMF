import {
  router,
  json,
  error,
  db as rawDb,
  secrets,
  auth,
  notifications,
  storage,
} from '@appdeploy/sdk';
import { createHash, randomUUID, randomInt } from 'node:crypto';
import {
  renderEmailShell,
  emailOtpCard,
  emailKeyValueTable,
  emailCallout,
  emailLineItemsTable,
  emailKpiStrip,
  type EmailShellOptions,
} from './emailTemplates.ts';
import {
  DEFAULT_WHOGOHOST_API_URL,
  DEFAULT_WHOGOHOST_NS,
  DEFAULT_DOMAIN_TLDS,
  ALLOWED_MERCHANT_TLDS,
  normalizeDomainName,
  isValidCustomDomain,
  isAllowedMerchantDomain,
  lookupDomains,
  registerDomain,
  renewDomain,
  getDomainInfo,
  updateNameservers,
  saveDomainDnsRecords,
  DEFAULT_CLOUDFLARE_WORKER_NAME,
  ensureCloudflareWorker,
  provisionCloudflareZone,
  testWhoGoHostConnection,
  type WhoGoHostConfig,
  type DomainTldPrice,
  type DomainContact,
} from './whogohost.ts';

type RecordData = Record<string, any>;
const hash = (value: string) =>
  createHash('sha256').update(value).digest('hex');

// Storage layout: every logical group of records lives in its own small table
// (per business, per user, per session). Lookups go straight to one table, so
// no request ever scans a large shared table.
const SEP = '~';
const PAGE = 50;
const splitId = (id: string) => {
  const at = id.lastIndexOf(SEP);
  return at > 0 ? { shard: id.slice(0, at), raw: id.slice(at + 1) } : null;
};
const keyOf = (businessId: unknown) =>
  String(businessId).split(SEP)[0].replace('b_', '');
const shardFor = (name: string, record: RecordData) => {
  if (name === 'sessions') return `s_${record.token}`;
  if (name === 'users') return `u_${record.userKey}`;
  if (name === 'businesses') return `b_${record.businessKey}`;
  return `${name}_${keyOf(record.businessId)}`;
};
const listShard = async (shard: string, max = 500) => {
  const out: RecordData[] = [];
  let next: string | undefined;
  do {
    const page = await safeList(shard, {
      limit: PAGE,
      nextToken: next,
    });
    for (const item of page.items)
      out.push({ ...item, id: shard + SEP + item.id });
    next = page.nextToken;
  } while (next && out.length < max);
  return out;
};
const safeList = async (
  shard: string,
  options: { limit?: number; nextToken?: string }
): Promise<{ items: RecordData[]; nextToken?: string }> => {
  try {
    const page = await rawDb.list<RecordData>(shard, options);
    return { items: page.items as RecordData[], nextToken: page.nextToken };
  } catch (e: any) {
    if (String(e?.message || e).includes('Quota')) throw e;
    return { items: [], nextToken: undefined };
  }
};
const getById = async (id: string): Promise<RecordData | undefined> => {
  const parts = splitId(id);
  if (!parts) return undefined;
  const [record] = await rawDb.get<RecordData>(parts.shard, [parts.raw]);
  return record ? { ...record, id } : undefined;
};
const firstOf = async (shard: string): Promise<RecordData | undefined> => {
  const page = await safeList(shard, { limit: 1 });
  const item = page.items[0];
  return item ? { ...item, id: shard + SEP + item.id } : undefined;
};
const setIndex = async (shard: string, ref: string) => {
  const found = await safeList(shard, { limit: 5 });
  if (found.items.length === 1 && (found.items[0] as RecordData).ref === ref)
    return;
  if (found.items.length)
    await rawDb.delete(
      shard,
      found.items.map(item => item.id)
    );
  await rawDb.add(shard, [{ ref }]);
};
const dropIndex = async (shard: string) => {
  const found = await safeList(shard, { limit: 5 });
  if (found.items.length)
    await rawDb.delete(
      shard,
      found.items.map(item => item.id)
    );
};
const indexesFor = (name: string, record: RecordData): Array<[string, string]> => {
  if (name === 'users')
    return [
      [
        `ue_${hash(String(record.email || '').toLowerCase())}`,
        String(record.userKey),
      ],
    ];
  if (name === 'businesses')
    return [
      [`bs_${hash(String(record.slug || ''))}`, String(record.businessKey)],
      [`bo_${hash(String(record.ownerId || ''))}`, String(record.businessKey)],
    ];
  return [];
};
const find = async (
  name: string,
  field: string,
  value: string
): Promise<RecordData | undefined> => {
  if (!value) return undefined;
  if (field === 'id') return getById(value);
  if (name === 'sessions' && field === 'token')
    return value.length === 36 ? firstOf(`s_${value}`) : undefined;
  if (name === 'users' && field === 'userKey')
    return value.length === 36 ? firstOf(`u_${value}`) : undefined;
  if (name === 'users' && field === 'email') {
    const pointer = await firstOf(`ue_${hash(value)}`);
    return pointer ? find('users', 'userKey', String(pointer.ref)) : undefined;
  }
  if (name === 'businesses' && (field === 'slug' || field === 'ownerId')) {
    const pointer = await firstOf(
      `${field === 'slug' ? 'bs' : 'bo'}_${hash(value)}`
    );
    return pointer ? firstOf(`b_${pointer.ref}`) : undefined;
  }
  return undefined;
};
const db = {
  async add(name: string, records: Array<Record<string, unknown>>) {
    const ids: Array<string | null> = records.map(() => null);
    const groups: Record<string, number[]> = {};
    records.forEach((record, index) => {
      const shard = shardFor(name, record as RecordData);
      (groups[shard] = groups[shard] || []).push(index);
    });
    for (const shard of Object.keys(groups)) {
      const saved = await rawDb.add(
        shard,
        groups[shard].map(index => records[index])
      );
      saved.forEach((raw, position) => {
        if (raw) ids[groups[shard][position]] = shard + SEP + raw;
      });
    }
    for (let index = 0; index < records.length; index++) {
      if (!ids[index]) continue;
      for (const [shard, ref] of indexesFor(name, records[index] as RecordData))
        await setIndex(shard, ref);
    }
    return ids;
  },
  async update(
    name: string,
    items: Array<{ id: string; record: Record<string, unknown> }>
  ) {
    const results: boolean[] = items.map(() => false);
    const groups: Record<string, number[]> = {};
    items.forEach((item, index) => {
      const parts = splitId(item.id);
      if (parts) (groups[parts.shard] = groups[parts.shard] || []).push(index);
    });
    for (const shard of Object.keys(groups)) {
      const batch = groups[shard].map(index => {
        const record = { ...items[index].record };
        delete record.id;
        return { id: String(splitId(items[index].id)?.raw), record };
      });
      if (name === 'businesses') {
        const [old] = await rawDb.get<RecordData>(shard, [batch[0].id]);
        const fresh = batch[0].record as RecordData;
        if (old && old.slug !== fresh.slug)
          await dropIndex(`bs_${hash(String(old.slug || ''))}`);
      }
      const oks = await rawDb.update(shard, batch);
      oks.forEach((ok, position) => {
        results[groups[shard][position]] = Boolean(ok);
      });
      if (name === 'users' || name === 'businesses') {
        for (let position = 0; position < batch.length; position++) {
          if (!oks[position]) continue;
          for (const [indexShard, ref] of indexesFor(
            name,
            batch[position].record as RecordData
          ))
            await setIndex(indexShard, ref);
        }
      }
    }
    return results;
  },
  async delete(_name: string, ids: string[]) {
    const results: boolean[] = ids.map(() => false);
    const groups: Record<string, number[]> = {};
    ids.forEach((id, index) => {
      const parts = splitId(id);
      if (parts) (groups[parts.shard] = groups[parts.shard] || []).push(index);
    });
    for (const shard of Object.keys(groups)) {
      const oks = await rawDb.delete(
        shard,
        groups[shard].map(index => String(splitId(ids[index])?.raw))
      );
      oks.forEach((ok, position) => {
        results[groups[shard][position]] = Boolean(ok);
      });
    }
    return results;
  },
};
// One-time clean-up of the old shared tables from earlier versions of MILE.
const LEGACY_TABLES = ['users', 'businesses', 'sessions', 'products', 'orders', 'delivery', 'promos', 'subscribers', 'notifications', 'payment_settings', 'subscription_payments'];
let legacyChecked = false;
const purgeLegacy = async () => {
  if (legacyChecked) return;
  try {
    const marker = await safeList('meta_legacy_purged', { limit: 1 });
    if (marker.items.length) {
      legacyChecked = true;
      return;
    }
    let leftover = false;
    for (const name of LEGACY_TABLES) {
      for (let pass = 0; pass < 2; pass++) {
        const page = await safeList(name, { limit: 3 });
        if (!page.items.length) break;
        await rawDb.delete(
          name,
          page.items.map(item => item.id)
        );
        if (pass === 1) leftover = true;
      }
    }
    if (!leftover)
      await rawDb.add('meta_legacy_purged', [{ at: new Date().toISOString() }]);
    legacyChecked = true;
  } catch {
    legacyChecked = true;
  }
};
const token = () => randomUUID();
const authToken = (ctx: any) => {
  const h = ctx.event?.headers || {};
  const raw = String(
    ctx.query?._t ||
      h['x-mile-token'] ||
      h['X-Mile-Token'] ||
      h.authorization ||
      h.Authorization ||
      ''
  ).trim();
  return raw.slice(0, 7).toLowerCase() === 'bearer ' ? raw.slice(7) : raw;
};
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const createSessionRecord = (userId: string) => ({
  sessionKey: randomUUID(),
  token: token(),
  userId,
  createdAt: nowIso(),
  expiresAt: Date.now() + SESSION_TTL_MS,
});
const activeSessionForToken = async (value: unknown) => {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const session = await find('sessions', 'token', raw);
  if (!session) return null;
  const exp = Number(session.expiresAt || 0);
  if (!exp || Date.now() > exp) {
    if (session.id) await db.delete('sessions', [String(session.id)]).catch(() => null);
    return null;
  }
  return session;
};
const sessionUser = async (ctx: any) => activeSessionForToken(authToken(ctx));
const businessFor = async (userId: string) => {
  const owned = await find('businesses', 'ownerId', userId);
  if (owned) return owned;
  const user = await userById(userId);
  return user?.businessId
    ? find('businesses', 'id', String(user.businessId))
    : undefined;
};
const sessionByToken = async (value: unknown) =>
  activeSessionForToken(value);
const userById = async (userId: string) =>
  (await find('users', 'userKey', userId)) ||
  (await find('users', 'id', userId));
const publicBusiness = (b: RecordData | undefined) =>
  b ? { ...b, ownerId: undefined } : null;
const dashboard = async (b: RecordData) => {
  const products = await rowsFor('products', b.id);
  const orders = (await rowsFor('orders', b.id)).filter(isSale);
  const sum = (rows: RecordData[]) =>
    rows.reduce((total, o) => total + Number(o.total || 0), 0);
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const monthOrders = orders.filter(
    o => new Date(o.created_at).getTime() >= monthStart.getTime()
  );
  const byDay: Record<string, number> = {};
  const byProduct: Record<string, { name: string; qty: number; revenue: number }> = {};
  const customers = new Set<string>();
  for (const o of orders) {
    const day = String(o.created_at).slice(0, 10);
    byDay[day] = (byDay[day] || 0) + Number(o.total || 0);
    customers.add(customerKey(o));
    for (const line of (o.items || []) as RecordData[]) {
      const entry =
        byProduct[line.name] ||
        (byProduct[line.name] = { name: line.name, qty: 0, revenue: 0 });
      entry.qty += Number(line.quantity || 0);
      entry.revenue += Number(line.price || 0) * Number(line.quantity || 0);
    }
  }
  const bestDay = Object.entries(byDay).sort((x, y) => y[1] - x[1])[0];
  const bestProduct =
    Object.values(byProduct).sort((x, y) => y.revenue - x.revenue)[0] || null;
  return {
    sales: { total: sum(orders), orders: orders.length },
    monthSales: { total: sum(monthOrders), orders: monthOrders.length },
    avgOrder: orders.length ? Math.round(sum(orders) / orders.length) : 0,
    bestProduct,
    bestDay: bestDay ? { day: bestDay[0], total: bestDay[1] } : null,
    lowStock: products.filter(p => Number(p.stock || 0) > 0 && Number(p.stock || 0) < 5),
    outOfStock: products.filter(p => Number(p.stock || 0) === 0).length,
    customers: customers.size,
    products: products.length,
    recentOrders: orders
      .sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)))
      .slice(0, 10),
    business: publicBusiness(b),
  };
};
const DEFAULT_PLAN_PRICES: Record<string, number> = {
  Starter: 15000,
  Business: 25000,
  Pro: 50000,
};
const TERM_FACTOR: Record<string, number> = { '3': 0.5, '6': 1, '12': 2 };
const getPlanPrices = async (): Promise<Record<string, number>> => {
  try {
    const page = await safeList('platform_config', { limit: 10 });
    const row = page.items.find(item => item.key === 'pricing');
    if (row && row.plans && typeof row.plans === 'object') {
      return {
        Starter: Number(row.plans.Starter) || DEFAULT_PLAN_PRICES.Starter,
        Business: Number(row.plans.Business) || DEFAULT_PLAN_PRICES.Business,
        Pro: Number(row.plans.Pro) || DEFAULT_PLAN_PRICES.Pro,
      };
    }
  } catch {
    // fallback to defaults
  }
  return { ...DEFAULT_PLAN_PRICES };
};
const savePlanPrices = async (plans: Record<string, number>) => {
  const page = await safeList('platform_config', { limit: 10 });
  const existing = page.items.find(item => item.key === 'pricing');
  const record = { key: 'pricing', plans, updatedAt: nowIso() };
  if (existing?.id) {
    await rawDb.update('platform_config', [{ id: String(existing.id), record }]);
  } else {
    await rawDb.add('platform_config', [record]);
  }
  return plans;
};
const termAmount = async (plan: string, months: number) => {
  const prices = await getPlanPrices();
  return Math.round((prices[plan] || 0) * (TERM_FACTOR[String(months)] || 0));
};
const paymentIsActive = (business: RecordData) =>
  Boolean(
    business.paymentStatus === 'active' &&
    business.paidUntil &&
    new Date(String(business.paidUntil).replace(' ', 'T')).getTime() >
      Date.now()
  );
const ownerBusiness = async (ctx: any) => {
  const session = await sessionUser(ctx);
  if (!session) return { issue: error('Please sign in to continue.', 401) };
  const business = await businessFor(session.userId);
  if (!business) return { issue: error('Business not found.', 404) };
  const user = await userById(session.userId);
  if (user?.role === 'staff')
    return { issue: error('Only the business owner can do this.', 403) };
  return { session, business };
};
const memberBusiness = async (ctx: any) => {
  const session = await sessionUser(ctx);
  if (!session) return { issue: error('Please sign in to continue.', 401) };
  const business = await businessFor(session.userId);
  if (!business) return { issue: error('Business not found.', 404) };
  return { session, business };
};
const NG_STATES = ['Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT Abuja', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara'];
const SERVICE_CATEGORY_RE = /service|barber|hair|salon|beauty|makeup|spa|massage|nail|lash|clean|laundry|cater|event|photo|video|consult|agency|repair|auto|tutor|educat|school|health|wellness|fitness|gym|tailor|fashion design|interior|estate|construct|travel|hotel|shortlet|logistics|cargo|dispatch|print|creative|legal|account/i;
const WEEK_DAYS_LIST = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function hhmmMinutes(hhmm: string): number {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return -1;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return -1;
  return h * 60 + min;
}

function minutesHhmm(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function normalizeAvailability(raw: unknown): Record<string, unknown> {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawDays = Array.isArray(obj.days) ? obj.days.map(d => clean(d, 10)).filter(d => WEEK_DAYS_LIST.includes(d)) : [];
  const startRaw = clean(obj.startTime, 10);
  const endRaw = clean(obj.endTime, 10);
  const startTime = hhmmMinutes(startRaw) >= 0 ? startRaw : '09:00';
  let endTime = hhmmMinutes(endRaw) >= 0 ? endRaw : '18:00';
  if (hhmmMinutes(endTime) <= hhmmMinutes(startTime)) {
    endTime = hhmmMinutes(startTime) >= 18 * 60 ? '23:00' : '18:00';
  }
  const slotNum = Number(obj.slotMinutes);
  const slotMinutes = [15, 30, 45, 60, 90, 120].includes(slotNum) ? slotNum : 60;
  const disabledSlots = Array.isArray(obj.disabledSlots)
    ? Array.from(new Set(obj.disabledSlots.map(s => clean(s, 10)).filter(s => hhmmMinutes(s) >= 0))).slice(0, 48)
    : [];
  const customSlots = Array.isArray(obj.customSlots)
    ? Array.from(new Set(obj.customSlots.map(s => clean(s, 10)).filter(s => hhmmMinutes(s) >= 0))).slice(0, 16)
    : [];
  return {
    enabled: obj.enabled !== false,
    days: rawDays.length ? rawDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    startTime,
    endTime,
    slotMinutes,
    disabledSlots,
    customSlots,
    note: clean(obj.note, 200),
    updatedAt: nowIso(),
  };
}

function normalizePreorderSettings(raw: unknown): Record<string, unknown> {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    enabled: obj.enabled !== false,
    whatsapp: clean(obj.whatsapp, 40),
    phone: clean(obj.phone, 40),
    email: clean(obj.email, 120),
    note: clean(obj.note, 300),
    updatedAt: nowIso(),
  };
}

function normalizeProductDiscount(raw: unknown): {
  enabled: boolean;
  minQty: number;
  percent: number;
} {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    enabled: Boolean(obj.enabled),
    minQty: Math.max(2, Math.min(999, Math.floor(Number(obj.minQty) || 3))),
    percent: Math.max(1, Math.min(90, Math.round(Number(obj.percent) || 10))),
  };
}

function normalizeQuantityDiscount(raw: unknown): {
  enabled: boolean;
  label: string;
  rules: Array<{ minQty: number; percent: number }>;
  updatedAt: string;
} {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rulesRaw = Array.isArray(obj.rules) ? obj.rules : [];
  const sorted = rulesRaw
    .map(r => {
      const item = r && typeof r === 'object' ? (r as Record<string, unknown>) : {};
      return {
        minQty: Math.max(2, Math.min(999, Math.floor(Number(item.minQty) || 0))),
        percent: Math.max(1, Math.min(90, Math.round(Number(item.percent) || 0))),
      };
    })
    .filter(r => r.minQty >= 2 && r.percent >= 1)
    .sort((a, b) => a.minQty - b.minQty);

  const deduped: Array<{ minQty: number; percent: number }> = [];
  for (const r of sorted) {
    const existing = deduped.find(x => x.minQty === r.minQty);
    if (existing) existing.percent = r.percent;
    else deduped.push(r);
  }
  return {
    enabled: Boolean(obj.enabled),
    label: clean(obj.label, 60) || 'Quantity Discount',
    rules: deduped.length ? deduped.slice(0, 5) : [{ minQty: 3, percent: 10 }],
    updatedAt: nowIso(),
  };
}

function evaluateQuantityDiscount(cfgRaw: unknown, totalQty: number, subtotal: number) {
  const cfg = normalizeQuantityDiscount(cfgRaw);
  if (!cfg.enabled || !cfg.rules.length || totalQty <= 0 || subtotal <= 0) {
    return { amount: 0, percent: 0, minQty: 0, label: cfg.label };
  }
  let matched: { minQty: number; percent: number } | null = null;
  for (const rule of cfg.rules) {
    if (totalQty >= rule.minQty) matched = rule;
  }
  if (!matched) return { amount: 0, percent: 0, minQty: 0, label: cfg.label };
  return {
    amount: Math.round((subtotal * matched.percent) / 100),
    percent: matched.percent,
    minQty: matched.minQty,
    label: cfg.label,
  };
}

const readExpectedAdminKey = async (): Promise<string> => {
  try {
    return (
      (await secrets.readSecret('AMF_ADMIN_KEY')) ||
      (await secrets.readSecret('MILE_ADMIN_KEY')) ||
      ''
    );
  } catch {
    return '';
  }
};

function availabilitySlotsFor(avail: Record<string, unknown>): string[] {
  const start = hhmmMinutes(String(avail.startTime || '09:00'));
  const end = hhmmMinutes(String(avail.endTime || '18:00'));
  const step = Number(avail.slotMinutes) || 60;
  const disabled = new Set(Array.isArray(avail.disabledSlots) ? avail.disabledSlots.map(String) : []);
  const slots = new Set<string>();
  if (start >= 0 && end > start && step > 0) {
    for (let t = start; t + step <= end; t += step) {
      const val = minutesHhmm(t);
      if (!disabled.has(val)) slots.add(val);
    }
  }
  if (Array.isArray(avail.customSlots)) {
    for (const s of avail.customSlots) {
      const val = String(s || '');
      if (hhmmMinutes(val) >= 0 && !disabled.has(val)) slots.add(val);
    }
  }
  return Array.from(slots).sort();
}

function dayShortFromIsoDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!m) return '';
  const dt = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return '';
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getUTCDay()] || '';
}

const ORDER_STATUSES = ['New', 'Confirmed', 'Processing', 'Ready', 'Shipped', 'Delivered', 'Cancelled'];
const orderWhatsappConfirmation = (business: RecordData, order: RecordData) => {
  const rawPhone = String(order.whatsapp || order.phone || '').trim();
  const digitsOnly = rawPhone.replace(/\D/g, '');
  const waDigits = digitsOnly.startsWith('0') ? '234' + digitsOnly.slice(1) : digitsOnly;
  const itemLines = Array.isArray(order.items) && order.items.length
    ? (order.items as RecordData[])
        .map(
          it =>
            `- ${it.name || 'Item'}${it.variant ? ` (${it.variant})` : ''} x${Number(it.quantity || 1)}: ${naira(Number(it.price || 0) * Number(it.quantity || 1))}`
        )
        .join('\n')
    : '';
  const detailLines = [
    `Hello ${order.customer_name || 'Customer'},`,
    `Your payment has been CONFIRMED at ${business.name || 'our store'}!`,
    ``,
    `Order Number: ${order.order_number}`,
    `Total Price Paid: ${naira(order.total)}`,
    ...(itemLines ? [`Items:\n${itemLines}`] : []),
    ...(Number(order.delivery_fee || 0) > 0
      ? [`Delivery (${order.state || 'Nigeria'}): ${naira(order.delivery_fee)}`]
      : []),
    ...(order.bookingDate
      ? [`Appointment: ${order.bookingDate}${order.bookingTime ? ` at ${order.bookingTime}` : ''}`]
      : []),
    ...([order.address, order.state].filter(Boolean).length
      ? [`Delivery Address: ${[order.address, order.state].filter(Boolean).join(', ')}`]
      : []),
    ``,
    `Thank you for your order — we are processing it now!`,
  ];
  const whatsappConfirmText = detailLines.join('\n');
  const whatsappConfirmUrl =
    waDigits.length >= 7
      ? `https://wa.me/${waDigits}?text=${encodeURIComponent(whatsappConfirmText)}`
      : '';
  return { customerWhatsapp: rawPhone, whatsappConfirmText, whatsappConfirmUrl };
};
const PREORDER_STATUSES = ['Pending', 'Contacted', 'Notified', 'Fulfilled', 'Cancelled'];
const TICKET_STATUSES = ['Open', 'In progress', 'Resolved', 'Closed'];

const FAQ_ENTRIES = [
  {
    id: 'getting-started',
    category: 'Getting Started',
    title: 'How do I create and launch my store on AMF?',
    keywords: ['start', 'create', 'launch', 'publish', 'signup', 'register', 'store', 'website', 'how does it work', 'begin', 'onboard'],
    answer:
      'Click "Get started" to create your merchant account, choose your business category and storefront design, add at least one product or service, set your delivery zones or service hours, choose a plan, and click Publish in your Dashboard. Once your email is verified and your plan is active, your storefront goes live immediately.',
  },
  {
    id: 'plans-pricing',
    category: 'Plans & Billing',
    title: 'What are the AMF plans and billing options?',
    keywords: ['plan', 'price', 'pricing', 'cost', 'how much', 'starter', 'business', 'pro', 'subscription', 'renew', 'trial', 'annual', 'month', '6 month'],
    answer:
      'AMF offers Starter, Business, and Pro plans with 6-month and 12-month billing cycles (Starter also includes a free trial window when you start). Upgrading unlocks additional storefront designs, and Business/Pro plans support custom domains. If you have not chosen a design before paying, you can pick and preview your design directly during checkout.',
  },
  {
    id: 'designs',
    category: 'Storefront Designs',
    title: 'Can I preview or change my storefront design?',
    keywords: ['design', 'template', 'theme', 'preview', 'demo', 'change design', 'atelier', 'layout', 'customize'],
    answer:
      'Yes! Open "Designs" from the top navigation or "Change design" inside your Dashboard to preview every category template live. Before paying for a plan, any merchant without a selected design can pick and preview a design right on the billing checkout screen.',
  },
  {
    id: 'custom-domains',
    category: 'Custom Domains',
    title: 'How do custom domains (.com.ng / .name.ng) work?',
    keywords: ['domain', 'com.ng', 'name.ng', 'whogohost', 'custom domain', 'ssl', 'dns', 'url', 'link', 'buy domain', 'search domain'],
    answer:
      'Merchants on Business and Pro plans can search for available .com.ng and .name.ng domains right inside plan checkout or Dashboard → My store → Store link. Once payment is confirmed, AMF automatically registers the domain via WhoGoHost and links it directly to your storefront.',
  },
  {
    id: 'service-availability',
    category: 'Service Bookings',
    title: 'How do merchants set available booking days and times for services?',
    keywords: ['service', 'availability', 'time', 'slot', 'hours', 'book', 'booking', 'appointment', 'schedule', 'barber', 'salon', 'spa', 'calendar'],
    answer:
      'Go to Dashboard → My store (or Customize your store) and open "Service Availability & Booking Times". You can turn bookings on, choose open days (Mon–Sun), set working hours, pick session duration (15–120 mins), block out break slots, or add custom time slots. Customers must pick an open day and available time slot at checkout.',
  },
  {
    id: 'preorders',
    category: 'Pre-orders & Stock',
    title: 'How do customers pre-order out-of-stock products?',
    keywords: ['preorder', 'pre-order', 'out of stock', 'sold out', 'restock', 'back in stock', 'whatsapp', 'stock', 'inventory'],
    answer:
      'When a product has 0 stock and pre-orders are turned on, customers see a "Pre-order" option on both product cards and the product detail page, along with the merchant\'s contact details (WhatsApp, phone, email). Merchants can turn pre-orders ON or OFF and set their pre-order contact details in Dashboard → Orders → Pre-orders or Dashboard → My store.',
  },
  {
    id: 'payments',
    category: 'Payments & Checkout',
    title: 'Which payment methods can customers use at checkout?',
    keywords: ['payment', 'paystack', 'flutterwave', 'bank transfer', 'pay on delivery', 'cod', 'card', 'ussd', 'payout', 'dispute', 'chargeback'],
    answer:
      'Stores accept Flutterwave, Paystack (cards, transfers, USSD), direct Bank Transfer, and Pay on Delivery (COD) based on your Dashboard → Payments settings. Customers see exact store totals before paying, and merchants receive instant order confirmation emails.',
  },
  {
    id: 'delivery',
    category: 'Delivery & Orders',
    title: 'How do delivery fees, states, and order tracking work?',
    keywords: ['delivery', 'shipping', 'state', 'lagos', 'abuja', 'fee', 'order', 'track', 'status', 'csv', 'export'],
    answer:
      'In Dashboard → Delivery, merchants set flat or per-state delivery fees across Nigerian states and choose whether delivery is paid at checkout or on delivery. Orders appear in Dashboard → Orders where you can update statuses (Confirmed, Processing, Shipped, Delivered) and export CSV reports.',
  },
  {
    id: 'staff-reports',
    category: 'Team, Emails & Reports',
    title: 'Can I invite staff members and get sales/revenue email reports?',
    keywords: ['staff', 'team', 'invite', 'member', 'report', 'revenue', 'weekly', 'analytics', 'email', 'login', 'security', 'password'],
    answer:
      'Yes! Business and Pro owners can invite team members (Manager, Sales, Inventory) from Dashboard → Staff, and trigger or receive automated weekly sales analyses, weekly order reports, revenue reports, best-selling product reports, low-stock alerts, and account security emails.',
  },
];

async function answerFaqQuestion(question: string) {
  const q = clean(question, 400).toLowerCase();
  const related = FAQ_ENTRIES.slice(0, 6).map(e => e.title);
  if (!q) {
    return {
      answered: false,
      title: 'How can we help?',
      category: 'Help',
      answer: 'Type any question about AMF plans, designs, domains, service availability, pre-orders, payments, or store management.',
      relatedQuestions: related,
    };
  }
  const tokens = q
    .replace(/[^a-z0-9.\s-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2);
  let best: (typeof FAQ_ENTRIES)[number] | null = null;
  let bestScore = 0;
  for (const entry of FAQ_ENTRIES) {
    let score = 0;
    for (const kw of entry.keywords) {
      if (q.includes(kw)) score += kw.includes(' ') ? 3 : 2;
    }
    const hay = `${entry.title} ${entry.answer}`.toLowerCase();
    for (const t of tokens) {
      if (hay.includes(t)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }
  if (!best || bestScore < 2) {
    return {
      answered: false,
      title: 'Need personal assistance?',
      category: 'Support',
      answer:
        "I couldn't find an exact match for that in our FAQ guide. Click \"Start a support ticket\" below to send your details directly to our support team and we will follow up by email.",
      relatedQuestions: related,
    };
  }
  let answer = best.answer;
  if (best.id === 'plans-pricing') {
    try {
      const prices = await getPlanPrices();
      answer = `${best.answer} Current monthly base pricing: Starter ${naira(prices.Starter)}/mo, Business ${naira(prices.Business)}/mo, Pro ${naira(prices.Pro)}/mo.`;
    } catch {
      // keep base copy
    }
  }
  const other = FAQ_ENTRIES.filter(e => e.id !== best!.id)
    .slice(0, 3)
    .map(e => e.title);
  return {
    answered: true,
    id: best.id,
    title: best.title,
    category: best.category,
    answer,
    relatedQuestions: other,
  };
}
const STAFF_ROLES = ['Manager', 'Sales', 'Inventory'];
const nowIso = () => new Date().toISOString();
const naira = (value: unknown) => '₦' + Number(value || 0).toLocaleString('en-NG');
const clean = (value: unknown, max = 200) => String(value ?? '').trim().slice(0, max);
const validEmail = (value: string) =>
  value.length > 4 &&
  value.indexOf('@') > 0 &&
  value.indexOf('.', value.indexOf('@')) > value.indexOf('@') + 1;
const rowsFor = async (name: string, businessId: string) =>
  listShard(`${name}_${keyOf(businessId)}`);
const isLive = (business: RecordData) =>
  Boolean(
    business.onboardingComplete &&
      business.published &&
      paymentIsActive(business) &&
      !business.adminPaused
  );
const adminOnly = async (ctx: any) => {
  const session = await sessionUser(ctx);
  if (!session) return { issue: error('Please sign in to continue.', 401) };
  const user = await userById(session.userId);
  if (!user || user.role !== 'admin')
    return { issue: error('Administrator access only.', 403) };
  return { user };
};
const isSale = (order: RecordData) =>
  order.status !== 'Pending payment' && order.status !== 'Cancelled';
const customerKey = (order: RecordData) =>
  String(order.phone || order.email || order.customer_name || '');
const newOrderNumber = () =>
  `AMF-${Date.now().toString(36).toUpperCase().slice(-5)}${randomUUID().slice(0, 3).toUpperCase()}`;
const returnBase = (value: unknown) => {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.origin + url.pathname
      : '';
  } catch {
    return '';
  }
};
const addNotification = async (businessId: string, message: string) => {
  await db.add('notifications', [
    { businessId, message, createdAt: nowIso(), readAt: null },
  ]);
};
const paymentSettingsFor = async (businessId: string) =>
  (await rowsFor('payment_settings', businessId))[0];
const flutterwave = async (
  secret: string,
  path: string,
  method = 'GET',
  payload?: RecordData
) => {
  try {
    const response = await fetch(`https://api.flutterwave.com/v3${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const output = (await response.json()) as RecordData;
    return { ok: response.ok && output.status === 'success', output };
  } catch {
    return {
      ok: false,
      output: { message: 'Could not reach Flutterwave.' } as RecordData,
    };
  }
};
const SITE = (
  process.env.SITE_URL ||
  process.env.RENDER_EXTERNAL_URL ||
  'http://localhost:5173'
).replace(/\/+$/, '');
const PLATFORM_ROOT_DOMAIN = (() => {
  const envRoot = clean(process.env.AMF_ROOT_DOMAIN, 140)
    .toLowerCase()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0];
  if (envRoot && envRoot !== 'localhost' && envRoot !== '127.0.0.1') return envRoot;
  try {
    const h = new URL(SITE).hostname.toLowerCase().replace(/^www\./, '');
    if (
      h &&
      h !== 'localhost' &&
      h !== '127.0.0.1' &&
      !h.endsWith('.onrender.com') &&
      !h.endsWith('.devtunnels.ms') &&
      !h.endsWith('appdeploy.ai')
    ) {
      return h;
    }
  } catch {
    // ignore
  }
  return 'amfforbusiness.ng';
})();
const RESERVED_SUBDOMAINS = new Set([
  'www',
  'api',
  'admin',
  'mail',
  'ftp',
  'smtp',
  'support',
]);
const subdomainSlugOf = (hostInput: unknown): string => {
  const host = normalizeDomainName(hostInput);
  if (!host || !host.endsWith(`.${PLATFORM_ROOT_DOMAIN}`)) return '';
  const sub = host.slice(0, -(`.${PLATFORM_ROOT_DOMAIN}`).length);
  if (!sub || sub.includes('.') || RESERVED_SUBDOMAINS.has(sub)) return '';
  return sub;
};
const isPlatformSubdomainReady = (): boolean => {
  try {
    const h = new URL(SITE).hostname.toLowerCase().replace(/^www\./, '');
    return h === PLATFORM_ROOT_DOMAIN || h.endsWith(`.${PLATFORM_ROOT_DOMAIN}`);
  } catch {
    return false;
  }
};
const esc = (value: unknown) =>
  String(value ?? '')
    .split('&')
    .join('&amp;')
    .split('<')
    .join('&lt;')
    .split('>')
    .join('&gt;');
const emailReady = async () => {
  try {
    if (await secrets.readSecret('EMAIL_API_KEY')) return true;
    return Boolean((globalThis as any).__AMF_LOCAL_EMAIL__);
  } catch {
    return Boolean((globalThis as any).__AMF_LOCAL_EMAIL__);
  }
};
const logOutbox = async (entry: RecordData) => {
  try {
    await rawDb.add('email_outbox', [
      { ...entry, createdAt: nowIso() },
    ]);
  } catch {
    // best effort
  }
};
const sendEmail = async (
  to: string,
  subject: string,
  html: string,
  category = 'general'
) => {
  if (!validEmail(to)) return false;
  try {
    const key = await secrets.readSecret('EMAIL_API_KEY');
    let provider = 'resend';
    let from = '';
    try {
      provider = (await secrets.readSecret('EMAIL_PROVIDER')) || 'resend';
    } catch {
      provider = 'resend';
    }
    try {
      from = await secrets.readSecret('EMAIL_FROM');
    } catch {
      from = '';
    }
    if (key && from) {
      if (provider === 'brevo') {
        const open = from.indexOf('<');
        const senderEmail =
          open >= 0 ? from.slice(open + 1, from.indexOf('>')).trim() : from.trim();
        const senderName = open >= 0 ? from.slice(0, open).trim() : 'AMF for Business';
        const response = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': key,
            'content-type': 'application/json',
            accept: 'application/json',
          },
          body: JSON.stringify({
            sender: { email: senderEmail, name: senderName || 'AMF for Business' },
            to: [{ email: to }],
            subject,
            htmlContent: html,
          }),
        });
        await logOutbox({
          to,
          subject,
          html,
          category,
          provider: 'brevo',
          previewUrl: '',
          ok: response.ok,
        });
        return response.ok;
      }
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ from, to: [to], subject, html }),
      });
      await logOutbox({
        to,
        subject,
        html,
        category,
        provider: 'resend',
        previewUrl: '',
        ok: response.ok,
      });
      return response.ok;
    }
    const localSender = (globalThis as any).__AMF_LOCAL_EMAIL__;
    if (localSender && typeof localSender.send === 'function') {
      const out = await localSender.send({ to, subject, html, from });
      await logOutbox({
        to,
        subject,
        html,
        category,
        provider: out?.provider || 'ethereal',
        previewUrl: out?.previewUrl || '',
        ok: Boolean(out?.ok),
      });
      return Boolean(out?.ok);
    }
    return false;
  } catch {
    return false;
  }
};
const emailShell = (
  title: string,
  body: string,
  extra: Omit<EmailShellOptions, 'title' | 'body' | 'siteUrl' | 'esc'> = {}
) => renderEmailShell({ title, body, siteUrl: SITE, esc, ...extra });
const mail = (
  to: string,
  subject: string,
  title: string,
  body: string,
  category = 'general',
  extra: Omit<EmailShellOptions, 'title' | 'body' | 'siteUrl' | 'esc'> = {}
) => sendEmail(to, subject, emailShell(title, body, extra), category);
const codeBox = (code: string, expiry = 'This security code expires in 15 minutes.') =>
  emailOtpCard(code, expiry, esc);
const otpShard = (email: string, purpose: string) =>
  `otp_${hash(email.toLowerCase() + ':' + purpose)}`;
const issueCode = async (email: string, purpose: string) => {
  const code = String(randomInt(100000, 1000000));
  const shard = otpShard(email, purpose);
  const old = await safeList(shard, { limit: 5 });
  if (old.items.length)
    await rawDb.delete(
      shard,
      old.items.map(item => item.id)
    );
  await rawDb.add(shard, [
    { codeHash: hash(code), expiresAt: Date.now() + 15 * 60000, tries: 0 },
  ]);
  return code;
};
const checkCode = async (email: string, purpose: string, code: string) => {
  const shard = otpShard(email, purpose);
  const page = await safeList(shard, { limit: 1 });
  const rec = page.items[0] as RecordData | undefined;
  if (!rec || Date.now() > Number(rec.expiresAt) || Number(rec.tries || 0) >= 5)
    return false;
  if (rec.codeHash !== hash(String(code).trim())) {
    await rawDb.update(shard, [
      {
        id: rec.id,
        record: {
          codeHash: rec.codeHash,
          expiresAt: rec.expiresAt,
          tries: Number(rec.tries || 0) + 1,
        },
      },
    ]);
    return false;
  }
  await rawDb.delete(shard, [rec.id]);
  return true;
};
const pushOwner = async (business: RecordData, title: string, body: string) => {
  try {
    const ids = (await rowsFor('push_links', business.id))
      .map(row => String(row.userId))
      .filter(Boolean);
    if (ids.length)
      await notifications.send({
        userIds: ids,
        notification: { title, body, url: '/' },
      });
  } catch {
    return;
  }
};
const merchantAlertEmails = async (business: RecordData) => {
  const owner = await userById(String(business.ownerId));
  const candidates = [
    String(business.orderEmail || '').trim().toLowerCase(),
    String(owner?.email || '').trim().toLowerCase(),
    String(business.email || '').trim().toLowerCase(),
  ].filter(validEmail);
  return Array.from(new Set(candidates));
};
const announceOrder = async (business: RecordData, order: RecordData) => {
  const paid = order.paymentStatus === 'paid';
  const orderItems = ((order.items || []) as RecordData[]).map(line => ({
    name: String(line.name || 'Item'),
    quantity: Number(line.quantity || 1),
    variant: line.variant ? String(line.variant) : undefined,
    lineTotal: naira(Number(line.price || 0) * Number(line.quantity || 1)),
  }));
  const receiptSummary: Array<[string, string, boolean?]> = [
    ['Subtotal', naira(order.subtotal ?? order.total)],
    ...(Number(order.discount || 0) > 0
      ? ([['Discount', `- ${naira(order.discount)}`]] as Array<[string, string, boolean?]>)
      : []),
    ...(Number(order.delivery || 0) > 0
      ? ([['Delivery', naira(order.delivery)]] as Array<[string, string, boolean?]>)
      : []),
    ['Total', naira(order.total), true],
  ];
  const orderReceiptHtml = emailLineItemsTable(
    orderItems.length
      ? orderItems
      : [{ name: `${business.name} order`, quantity: 1, lineTotal: naira(order.total) }],
    receiptSummary,
    esc
  );
  await pushOwner(
    business,
    `New order ${order.order_number}`,
    `${order.customer_name} · ${naira(order.total)}`
  );
  try {
    const alertEmails = await merchantAlertEmails(business);
    for (const merchantEmail of alertEmails) {
      await mail(
        merchantEmail,
        `New order ${order.order_number} on ${business.name}`,
        `New order #${order.order_number}`,
        `<p>Hello <b>${esc(business.name)}</b> team, you received a new customer order.</p>
        ${emailKeyValueTable(
          [
            ['Order Number', String(order.order_number)],
            ['Customer', String(order.customer_name || 'Customer')],
            ['Phone', String(order.phone || '—')],
            ...(order.email ? ([['Customer Email', String(order.email)]] as Array<[string, string]>) : []),
            ...(order.bookingDate ? ([['Appointment Date', String(order.bookingDate)]] as Array<[string, string]>) : []),
            ...(order.bookingTime ? ([['Scheduled Time', String(order.bookingTime)]] as Array<[string, string]>) : []),
            ['Delivery Address', [order.address, order.state].filter(Boolean).join(', ') || '—'],
            ['Payment Method', `${String(order.paymentMethod || 'Checkout')} (${paid ? 'Paid' : String(order.paymentStatus || 'Pending')})`],
          ],
          esc
        )}
        ${orderReceiptHtml}`,
        'customer_order',
        {
          badge: paid ? 'PAID ORDER' : 'NEW ORDER',
          badgeTone: paid ? 'emerald' : 'amber',
          subtitle: `${order.customer_name} · ${naira(order.total)}`,
          brandTitle: String(business.name || 'AMF Merchant'),
          cta: { label: 'Manage order in dashboard', url: SITE },
        }
      );
      if (paid) {
        await mail(
          merchantEmail,
          `Payment received for order ${order.order_number}`,
          `Payment received — ${naira(order.total)}`,
          `<p>Payment has been confirmed from <b>${esc(order.customer_name)}</b> for order <b>${esc(order.order_number)}</b>.</p>
          ${emailKeyValueTable(
            [
              ['Order Number', String(order.order_number)],
              ['Amount Paid', naira(order.total)],
              ['Payment Channel', String(order.paymentMethod || 'Online')],
              ['Customer', String(order.customer_name || 'Customer')],
            ],
            esc
          )}`,
          'customer_payment',
          {
            badge: 'PAYMENT CONFIRMED',
            badgeTone: 'emerald',
            brandTitle: String(business.name || 'AMF Merchant'),
            cta: { label: 'View order in dashboard', url: SITE },
          }
        );
      }
    }
    if (order.email)
      await mail(
        String(order.email),
        paid
          ? `Payment confirmed for order ${order.order_number} — ${business.name}`
          : `Order received (${order.order_number}) — ${business.name}`,
        paid ? 'Payment confirmed' : 'Thank you for your order',
        `<p>Hello <b>${esc(order.customer_name)}</b>, thank you for shopping with <b>${esc(business.name)}</b>.</p>
        ${emailKeyValueTable(
          [
            ['Order Number', String(order.order_number)],
            ['Store', String(business.name)],
            ['Payment Method', String(order.paymentMethod || 'Checkout')],
            ['Payment Status', paid ? 'Paid' : 'Pending / Pay on delivery'],
            ...(order.bookingDate ? ([['Appointment Date', String(order.bookingDate)]] as Array<[string, string]>) : []),
            ...(order.bookingTime ? ([['Scheduled Time', String(order.bookingTime)]] as Array<[string, string]>) : []),
            ['Deliver To', [order.address, order.state].filter(Boolean).join(', ') || '—'],
          ],
          esc
        )}
        ${orderReceiptHtml}
        ${emailCallout('We will send another update as soon as your order status changes.', 'slate')}`,
        paid ? 'customer_payment' : 'customer_order',
        {
          badge: paid ? 'PAID' : 'ORDER RECEIVED',
          badgeTone: paid ? 'emerald' : 'slate',
          subtitle: `Order receipt from ${business.name}`,
          brandTitle: String(business.name || 'AMF Store'),
          cta: { label: `Visit ${business.name}`, url: storeCustomerUrl(business) },
        }
      );
  } catch {
    return;
  }
};
const weeklyStats = async (business: RecordData) => {
  const since = Date.now() - 7 * 864e5;
  const orders = (await rowsFor('orders', business.id)).filter(
    o => isSale(o) && new Date(o.created_at).getTime() >= since
  );
  const people = new Set<string>();
  const products: Record<string, { qty: number; revenue: number }> = {};
  const codes: Record<string, number> = {};
  for (const o of orders) {
    people.add(customerKey(o));
    if (o.promoCode) codes[o.promoCode] = (codes[o.promoCode] || 0) + 1;
    for (const line of (o.items || []) as RecordData[]) {
      const entry = products[line.name] || (products[line.name] = { qty: 0, revenue: 0 });
      entry.qty += Number(line.quantity || 0);
      entry.revenue += Number(line.price || 0) * Number(line.quantity || 0);
    }
  }
  return {
    orders: orders.length,
    revenue: orders.reduce((t, o) => t + Number(o.total || 0), 0),
    customers: people.size,
    top: Object.entries(products).sort((x, y) => y[1].revenue - x[1].revenue).slice(0, 3),
    codes,
  };
};
const STUDIO_STYLES = [
  { key: 'clean', label: 'Clean White', color: 'FFFFFF', shadow: 'ai.soft' },
  { key: 'premium', label: 'Premium Studio', color: 'E4E0D9', shadow: 'ai.floating' },
  { key: 'ivory', label: 'Warm Ivory', color: 'F5EFE3', shadow: 'ai.soft' },
];
const STUDIO_DAILY_IMAGES = 50;
const photoroomKey = async () => {
  try {
    return await secrets.readSecret('PHOTOROOM_API_KEY');
  } catch {
    return '';
  }
};
const dataUrlParts = (value: unknown) => {
  const text = String(value || '');
  if (!text.startsWith('data:image/')) return null;
  const comma = text.indexOf(',');
  if (comma < 0) return null;
  const [mime, encoding] = text.slice(5, comma).split(';');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime) || encoding !== 'base64')
    return null;
  return { mime, base64: text.slice(comma + 1) };
};
const extOf = (mime: string) =>
  mime.includes('webp') ? 'webp' : mime.includes('png') ? 'png' : 'jpg';
const mimeOfPath = (path: string) =>
  path.endsWith('.webp') ? 'image/webp' : path.endsWith('.png') ? 'image/png' : 'image/jpeg';
const studioPathOk = (path: unknown, business: RecordData) => {
  const value = String(path || '');
  return (
    value.startsWith(`studio/${keyOf(business.id)}/`) &&
    !value.includes('..') &&
    value.length < 220
  );
};
const studioOf = (value: unknown, business: RecordData) => {
  const v = (value || {}) as RecordData;
  const originalPath = String(v.originalPath || '');
  if (!studioPathOk(originalPath, business)) return null;
  return { originalPath, choice: clean(v.choice, 20) || 'original' };
};
const studioUsage = async (business: RecordData) => {
  const day = nowIso().slice(0, 10);
  const row = (await rowsFor('studio_usage', business.id)).find(item => item.day === day);
  return { day, row, used: Number(row?.count || 0) };
};
const photoroomEdit = async (
  key: string,
  bytes: Buffer,
  mime: string,
  style: { color: string; shadow: string }
) => {
  const attempts: Array<Record<string, string>> = [
    {
      'background.color': style.color,
      'shadow.mode': style.shadow,
      padding: '0.1',
      outputSize: '1000x1000',
      'export.format': 'webp',
      'lighting.mode': 'ai.preserve-hue-and-saturation',
    },
    {
      'background.color': style.color,
      'shadow.mode': style.shadow,
      padding: '0.1',
      outputSize: '1000x1000',
      'export.format': 'webp',
    },
    {
      'background.color': style.color,
      padding: '0.1',
      outputSize: '1000x1000',
      'export.format': 'webp',
    },
    { 'background.color': style.color, padding: '0.1', outputSize: '1000x1000' },
  ];
  let lastError = 'The photo service could not process this image.';
  for (const params of attempts) {
    try {
      const form = new FormData();
      form.append('imageFile', new Blob([bytes], { type: mime }), 'product');
      for (const [name, value] of Object.entries(params)) form.append(name, value);
      const response = await fetch('https://image-api.photoroom.com/v2/edit', {
        method: 'POST',
        headers: { 'x-api-key': key },
        body: form,
      });
      if (response.ok) {
        const type = response.headers.get('content-type') || 'image/png';
        const base64 = Buffer.from(await response.arrayBuffer()).toString('base64');
        return { ok: true as const, base64, type };
      }
      const text = await response.text().catch(() => '');
      lastError = `Photo service error ${response.status}: ${text.slice(0, 140)}`;
      if ([401, 402, 403, 429].includes(response.status) || response.status >= 500) break;
    } catch (e: any) {
      lastError = `Could not reach the photo service: ${String(e?.message || e).slice(0, 100)}`;
      break;
    }
  }
  return { ok: false as const, error: lastError };
};
const paystack = async (
  secret: string,
  path: string,
  method = 'GET',
  payload?: RecordData
) => {
  try {
    const response = await fetch(`https://api.paystack.co${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const output = (await response.json()) as RecordData;
    return { ok: response.ok && output.status === true, output };
  } catch {
    return {
      ok: false,
      output: { message: 'Could not reach Paystack.' } as RecordData,
    };
  }
};
const promoFor = async (business: RecordData, code: string, subtotal = 0) => {
  const blank = { issue: '', value: 0, name: '', type: 'percent' };
  const promo = (await rowsFor('promos', business.id)).find(row => row.code === code);
  if (!promo || !promo.active) return { ...blank, issue: 'That code is not valid.' };
  if (promo.expiresAt && new Date(promo.expiresAt).getTime() < Date.now())
    return { ...blank, issue: 'That code has expired.' };
  if (promo.maxUses && Number(promo.uses || 0) >= Number(promo.maxUses))
    return { ...blank, issue: 'That code has been fully used.' };
  if (subtotal < Number(promo.minOrder || 0))
    return { ...blank, issue: `Spend at least ${naira(promo.minOrder)} to use this code.` };
  return {
    ...blank,
    value: Number(promo.value),
    name: String(promo.name || promo.code),
    type: promo.type === 'fixed' ? 'fixed' : 'percent',
  };
};
const discountOf = (promo: { value: number; type: string }, subtotal: number) =>
  promo.type === 'fixed'
    ? Math.min(Math.round(promo.value), subtotal)
    : Math.round((subtotal * promo.value) / 100);
const notifyLowStock = async (
  business: RecordData,
  lowItems: Array<{ name: string; stock: number }>
) => {
  if (!lowItems.length) return;
  try {
    const alertEmails = await merchantAlertEmails(business);
    const rows: Array<[string, string]> = lowItems.map(item => [
      item.name,
      item.stock <= 0 ? 'Out of stock (0 left)' : `${item.stock} remaining`,
    ]);
    for (const merchantEmail of alertEmails) {
      await mail(
        merchantEmail,
        `Low-stock warning on ${business.name}: ${lowItems.length} item(s)`,
        'Low-stock warning',
        `<p>The following product(s) in <b>${esc(business.name)}</b> are running low and need restocking soon.</p>
        ${emailKeyValueTable(rows, esc)}
        ${emailCallout('Update inventory quantities in Dashboard → Products to prevent overselling.', 'amber')}`,
        'low_stock_warning',
        {
          badge: 'LOW STOCK',
          badgeTone: 'amber',
          brandTitle: String(business.name || 'AMF Merchant'),
          cta: { label: 'Restock inventory', url: SITE },
        }
      );
    }
  } catch {
    // best effort
  }
};
const notifyInventoryRestock = async (
  business: RecordData,
  items: Array<{ name: string; added: number; stock: number }>
) => {
  if (!items.length) return;
  try {
    const alertEmails = await merchantAlertEmails(business);
    const rows: Array<[string, string]> = items.map(item => [
      item.name,
      `+${item.added} units (${item.stock} in stock)`,
    ]);
    for (const merchantEmail of alertEmails) {
      await mail(
        merchantEmail,
        `Inventory restocked on ${business.name}`,
        'Inventory restock confirmation',
        `<p>Stock levels have been updated in <b>${esc(business.name)}</b>.</p>
        ${emailKeyValueTable(rows, esc)}`,
        'inventory_restock',
        {
          badge: 'RESTOCKED',
          badgeTone: 'emerald',
          brandTitle: String(business.name || 'AMF Merchant'),
          cta: { label: 'Manage inventory', url: SITE },
        }
      );
    }
  } catch {
    // best effort
  }
};
const notifyBackInStockSubscribers = async (
  business: RecordData,
  product: RecordData
) => {
  if (!isLive(business)) return;
  try {
    const subs = await rowsFor('subscribers', business.id);
    const waiters = (await rowsFor('back_in_stock', business.id)).filter(
      w => String(w.productId) === String(product.id) && w.email
    );
    const preorders = (await rowsFor('preorders', business.id)).filter(
      p =>
        String(p.productId) === String(product.id) &&
        p.email &&
        p.status !== 'Fulfilled' &&
        p.status !== 'Cancelled'
    );
    const emails = Array.from(
      new Set([
        ...waiters.map(w => String(w.email).toLowerCase()),
        ...preorders.map(p => String(p.email).toLowerCase()),
        ...subs.map(s => String(s.email).toLowerCase()),
      ])
    )
      .filter(validEmail)
      .slice(0, 50);
    if (!emails.length) return;
    const baseUrl = storeCustomerUrl(business);
    const prodLink = `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}product=${encodeURIComponent(String(product.id))}`;
    for (const to of emails) {
      await mail(
        to,
        `${product.name} is back in stock at ${business.name}!`,
        'Back in stock now',
        `<p>Good news! <b>${esc(product.name)}</b> is back in stock at <b>${esc(business.name)}</b>.</p>
        ${emailKeyValueTable(
          [
            ['Product', String(product.name)],
            ['Price', naira(product.price)],
            ['Available Stock', `${Number(product.stock || 0)} unit(s)`],
          ],
          esc
        )}`,
        'back_in_stock',
        {
          badge: 'BACK IN STOCK',
          badgeTone: 'emerald',
          brandTitle: String(business.name || 'AMF Store'),
          cta: { label: `Shop ${product.name}`, url: prodLink },
        }
      );
    }
    if (waiters.length) {
      await db.delete('back_in_stock', waiters.map(w => String(w.id))).catch(() => null);
    }
    const pendingPreorders = preorders.filter(p => p.status === 'Pending');
    if (pendingPreorders.length) {
      await db
        .update(
          'preorders',
          pendingPreorders.map(p => {
            const { id: pId, ...rec } = p;
            return { id: String(pId), record: { ...rec, status: 'Notified', notifiedAt: nowIso() } };
          })
        )
        .catch(() => null);
    }
  } catch {
    // best effort
  }
};
const restock = async (business: RecordData, order: RecordData) => {
  const products = await rowsFor('products', business.id);
  const restockedItems: Array<{ name: string; added: number; stock: number }> = [];
  for (const line of (order.items || []) as RecordData[]) {
    const product = products.find(p => String(p.id) === String(line.productId));
    if (!product) continue;
    const { id, ...record } = product;
    const oldStock = Number(product.stock || 0);
    const added = Number(line.quantity || 0);
    const newStock = oldStock + added;
    await db.update('products', [
      { id, record: { ...record, stock: newStock } },
    ]);
    if (added > 0) {
      restockedItems.push({ name: String(product.name), added, stock: newStock });
      if (oldStock <= 0 && newStock > 0) {
        await notifyBackInStockSubscribers(business, { ...record, id, stock: newStock });
      }
    }
  }
  if (restockedItems.length) {
    await notifyInventoryRestock(business, restockedItems);
  }
};
const finalizeOrder = async (business: RecordData, order: RecordData) => {
  const products = await rowsFor('products', business.id);
  const low: string[] = [];
  const lowDetails: Array<{ name: string; stock: number }> = [];
  for (const line of (order.items || []) as RecordData[]) {
    const product = products.find(p => String(p.id) === String(line.productId));
    if (!product) continue;
    if (line.isPreorder) {
      await db
        .add('preorders', [
          {
            businessId: business.id,
            preorderNumber: `PRE-${String(order.order_number || '').replace(/^AMF-/, '')}`,
            orderNumber: String(order.order_number || ''),
            productId: String(product.id),
            productName: String(product.name),
            price: Number(line.price || product.price || 0),
            quantity: Number(line.quantity || 1),
            variant: String(line.variant || ''),
            name: String(order.customer_name || 'Customer'),
            whatsapp: String(order.whatsapp || order.phone || ''),
            email: String(order.email || ''),
            note: String(order.instructions || ''),
            paymentMethod: String(order.paymentMethod || ''),
            paymentStatus: String(order.paymentStatus || 'paid'),
            status: 'Pending',
            created_at: nowIso(),
          },
        ])
        .catch(() => null);
      if (order.email && validEmail(String(order.email))) {
        const waiters = await rowsFor('back_in_stock', business.id);
        const em = String(order.email).toLowerCase();
        if (!waiters.some(w => String(w.productId) === String(product.id) && String(w.email) === em)) {
          await db.add('back_in_stock', [{ businessId: business.id, productId: String(product.id), email: em, createdAt: nowIso() }]).catch(() => null);
        }
      }
      continue;
    }
    const { id, ...record } = product;
    const stock = Math.max(0, Number(product.stock || 0) - Number(line.quantity || 0));
    await db.update('products', [{ id, record: { ...record, stock } }]);
    if (stock < 5) {
      low.push(`${product.name} (${stock} left)`);
      lowDetails.push({ name: String(product.name), stock });
    }
  }
  if (order.promoCode) {
    const promo = (await rowsFor('promos', business.id)).find(row => row.code === order.promoCode);
    if (promo) {
      const { id, ...record } = promo;
      await db.update('promos', [
        { id, record: { ...record, uses: Number(promo.uses || 0) + 1 } },
      ]);
    }
  }
  await addNotification(
    business.id,
    `New order ${order.order_number} from ${order.customer_name} — ${naira(order.total)}`
  );
  for (const item of low) await addNotification(business.id, `Low stock: ${item}`);
  if (lowDetails.length) await notifyLowStock(business, lowDetails);
  if (order.email) {
    const priorOrders = (await rowsFor('orders', business.id)).filter(
      o =>
        String(o.email || '').toLowerCase() === String(order.email || '').toLowerCase() &&
        o.order_number !== order.order_number &&
        isSale(o)
    );
    if (priorOrders.length === 0) {
      await mail(
        String(order.email),
        `Welcome to ${business.name}!`,
        `Welcome to ${business.name}`,
        `<p>Hello <b>${esc(order.customer_name || 'Friend')}</b>, welcome to the <b>${esc(business.name)}</b> family! Thank you for placing your first order with us.</p>
        ${emailCallout('Save our store link so you can easily browse new arrivals, promos, and fast Nigerian delivery anytime.', 'emerald')}`,
        'customer_welcome',
        {
          badge: 'WELCOME',
          badgeTone: 'emerald',
          brandTitle: String(business.name || 'AMF Store'),
          cta: { label: `Browse ${business.name}`, url: storeCustomerUrl(business) },
        }
      ).catch(() => null);
    }
  }
  await announceOrder(business, order);
};
const deliveryList = async (business: RecordData) => {
  let rows = await rowsFor('delivery', business.id);
  if (rows.length && rows.every(row => !row.enabled && !row.touched)) {
    await db.update(
      'delivery',
      rows.map(row => {
        const { id, ...record } = row;
        return { id, record: { ...record, enabled: 1 } };
      })
    );
    rows = await rowsFor('delivery', business.id);
  }
  if (!rows.length) {
    await db.add(
      'delivery',
      NG_STATES.map(state => ({
        businessId: business.id,
        state,
        fee: state === 'Lagos' ? 2000 : 3500,
        enabled: 1,
      }))
    );
    rows = await rowsFor('delivery', business.id);
  }
  return rows
    .map(row => ({ state: String(row.state), fee: Number(row.fee || 0), enabled: row.enabled ? 1 : 0 }))
    .sort((x, y) => x.state.localeCompare(y.state));
};
const PLAN_LEVEL: Record<string, number> = { Starter: 0, Business: 1, Pro: 2 };
const planForTemplate = (id: unknown) => {
  const value = String(id || '');
  return value.endsWith('-bold')
    ? 'Pro'
    : value.endsWith('-modern')
      ? 'Business'
      : 'Starter';
};
const designCovered = (business: RecordData) =>
  (PLAN_LEVEL[String(business.plan || 'Starter')] ?? 0) >=
  PLAN_LEVEL[planForTemplate(business.template)];
const paymentMethodsFor = async (business: RecordData) => {
  const settings = await paymentSettingsFor(business.id);
  const bank =
    settings?.bankName && settings?.accountNumber && settings.bankOn !== false
      ? {
          bankName: String(settings.bankName),
          accountName: String(settings.accountName || ''),
          accountNumber: String(settings.accountNumber),
          note: String(settings.bankNote || ''),
        }
      : null;
  return {
    flutterwave: Boolean(settings?.secretKey) && settings?.flwOn !== false,
    paystack: Boolean(settings?.paystackSecret) && settings?.paystackOn !== false,
    bank,
    cod: settings ? settings.acceptCod !== false : true,
  };
};
const readiness = async (business: RecordData) => {
  const products = (await rowsFor('products', business.id)).filter(p => p.status !== 'hidden');
  const delivery = (await rowsFor('delivery', business.id)).filter(d => d.enabled);
  const settings = await paymentSettingsFor(business.id);
  return [
    { key: 'setup', label: 'Finish store setup', done: Boolean(business.onboardingComplete), required: true },
    { key: 'products', label: 'Add at least one product', done: products.length > 0, required: true },
    { key: 'delivery', label: 'Turn on delivery for at least one state', done: delivery.length > 0, required: true },
    { key: 'plan', label: 'Pay for an AMF plan', done: paymentIsActive(business), required: true },
    {
      key: 'design',
      label: `Use a design included in your plan (your design needs the ${planForTemplate(business.template)} plan)`,
      done: !paymentIsActive(business) || designCovered(business),
      required: true,
    },
    { key: 'payments', label: 'Connect Flutterwave or Paystack to take card payments (otherwise customers pay by transfer or on delivery)', done: Boolean(settings?.secretKey || settings?.paystackSecret), required: false },
  ];
};
const safeSecret = async (key: string) => {
  try {
    return (await secrets.readSecret(key)) || '';
  } catch {
    return '';
  }
};
const flutterwaveSecret = () => safeSecret('FLUTTERWAVE_SECRET_KEY');
const platformBankDetails = async () => ({
  bankName: (await safeSecret('AMF_BANK_NAME')) || 'AMF Settlement Bank',
  accountName:
    (await safeSecret('AMF_BANK_ACCOUNT_NAME')) || 'AMF for Business Ltd',
  accountNumber: (await safeSecret('AMF_BANK_ACCOUNT_NUMBER')) || '0123456789',
});
const storeCustomerUrl = (business: RecordData) => {
  if (business?.customDomain) {
    return `https://${normalizeDomainName(business.customDomain)}`;
  }
  const slug = String(business?.slug || '').trim().toLowerCase();
  if (!slug) return SITE;
  return isPlatformSubdomainReady()
    ? `https://${slug}.${PLATFORM_ROOT_DOMAIN}`
    : `${SITE}/?store=${encodeURIComponent(slug)}`;
};

const getWhoGoHostConfig = async (): Promise<WhoGoHostConfig> => {
  let stored: RecordData | undefined;
  try {
    const page = await safeList('platform_config', { limit: 20 });
    stored = page.items.find(item => item.key === 'whogohost');
  } catch {
    // ignore
  }
  const envEmail = await safeSecret('WHOGOHOST_EMAIL');
  const envKey = await safeSecret('WHOGOHOST_API_KEY');
  const envUrl = await safeSecret('WHOGOHOST_API_URL');
  const envNs1 = await safeSecret('WHOGOHOST_NS1');
  const envNs2 = await safeSecret('WHOGOHOST_NS2');
  const envSandbox = await safeSecret('WHOGOHOST_SANDBOX');
  const envCname = await safeSecret('AMF_CUSTOM_DOMAIN_CNAME');
  const envIp = await safeSecret('AMF_CUSTOM_DOMAIN_IP');

  const email = String(stored?.email || envEmail || '').trim();
  const apiKey = String(stored?.apiKey || envKey || '').trim();
  const apiUrl = String(stored?.apiUrl || envUrl || DEFAULT_WHOGOHOST_API_URL).trim();
  const ns1 = String(stored?.ns1 || envNs1 || DEFAULT_WHOGOHOST_NS[0]).trim();
  const ns2 = String(stored?.ns2 || envNs2 || DEFAULT_WHOGOHOST_NS[1]).trim();
  const nameservers = [ns1, ns2, stored?.ns3, stored?.ns4].filter(
    v => typeof v === 'string' && v.trim()
  ) as string[];
  const hasStoredSandbox = typeof stored?.sandbox === 'boolean';
  const sandbox = hasStoredSandbox
    ? Boolean(stored?.sandbox)
    : envSandbox
      ? envSandbox.toLowerCase() !== 'false'
      : !(email && apiKey);
  const dnsCname = String(
    stored?.dnsCname || envCname || (() => {
      try {
        const h = new URL(SITE).hostname;
        return h && h !== 'localhost' && h !== '127.0.0.1' ? h : 'amfforbusiness.ng';
      } catch {
        return 'amfforbusiness.ng';
      }
    })()
  ).trim();
  const dnsIp = String(stored?.dnsIp || envIp || '').trim();

  return {
    apiUrl,
    email,
    apiKey,
    nameservers: nameservers.length >= 2 ? nameservers : [...DEFAULT_WHOGOHOST_NS],
    sandbox,
    dnsCname,
    dnsIp,
  };
};

const saveWhoGoHostConfig = async (patch: RecordData) => {
  const page = await safeList('platform_config', { limit: 20 });
  const existing = page.items.find(item => item.key === 'whogohost');
  const current = await getWhoGoHostConfig();
  const nextRecord: RecordData = {
    key: 'whogohost',
    apiUrl: clean(patch.apiUrl, 240) || current.apiUrl || DEFAULT_WHOGOHOST_API_URL,
    email: clean(patch.email, 140).toLowerCase() || (patch.email === '' ? '' : current.email),
    apiKey: clean(patch.apiKey, 240) || String(existing?.apiKey || current.apiKey || ''),
    ns1: clean(patch.ns1, 120) || current.nameservers[0] || DEFAULT_WHOGOHOST_NS[0],
    ns2: clean(patch.ns2, 120) || current.nameservers[1] || DEFAULT_WHOGOHOST_NS[1],
    sandbox: typeof patch.sandbox === 'boolean' ? patch.sandbox : current.sandbox,
    dnsCname: clean(patch.dnsCname, 140) || current.dnsCname || 'amfforbusiness.ng',
    dnsIp: clean(patch.dnsIp, 60) ?? (current.dnsIp || ''),
    updatedAt: nowIso(),
  };
  if (existing?.id) {
    await rawDb.update('platform_config', [{ id: String(existing.id), record: nextRecord }]);
  } else {
    await rawDb.add('platform_config', [nextRecord]);
  }
  return getWhoGoHostConfig();
};

const getDomainTlds = async (): Promise<DomainTldPrice[]> => {
  try {
    const page = await safeList('platform_config', { limit: 20 });
    const row = page.items.find(item => item.key === 'domain_pricing');
    if (row && Array.isArray(row.tlds) && row.tlds.length) {
      const filtered = (row.tlds as RecordData[])
        .map(t => ({
          tld: String(t.tld || '').toLowerCase().startsWith('.')
            ? String(t.tld || '').toLowerCase()
            : `.${String(t.tld || '').toLowerCase()}`,
          priceNgn: Math.max(500, Math.round(Number(t.priceNgn || 0))),
          renewNgn: Math.max(500, Math.round(Number(t.renewNgn || t.priceNgn || 0))),
          popular: Boolean(t.popular),
        }))
        .filter(t => (ALLOWED_MERCHANT_TLDS as readonly string[]).includes(t.tld));
      if (filtered.length) return filtered;
    }
  } catch {
    // fallback
  }
  return DEFAULT_DOMAIN_TLDS;
};

const saveDomainTlds = async (tlds: DomainTldPrice[]) => {
  const cleanTlds = tlds.filter(t =>
    (ALLOWED_MERCHANT_TLDS as readonly string[]).includes(t.tld)
  );
  const finalTlds = cleanTlds.length ? cleanTlds : DEFAULT_DOMAIN_TLDS;
  const page = await safeList('platform_config', { limit: 20 });
  const existing = page.items.find(item => item.key === 'domain_pricing');
  const record = { key: 'domain_pricing', tlds: finalTlds, updatedAt: nowIso() };
  if (existing?.id) {
    await rawDb.update('platform_config', [{ id: String(existing.id), record }]);
  } else {
    await rawDb.add('platform_config', [record]);
  }
  return finalTlds;
};

const validateIncludedDomainChoice = async (
  rawDomain: unknown,
  businessId: string
): Promise<{ ok: true; domain: string } | { ok: false; message: string; status: number }> => {
  const domain = normalizeDomainName(rawDomain);
  if (!isAllowedMerchantDomain(domain)) {
    return {
      ok: false,
      status: 400,
      message: 'Only .com.ng and .name.ng custom domains are available for merchant stores.',
    };
  }
  if (await domainReservedLocally(domain, businessId)) {
    return {
      ok: false,
      status: 409,
      message: `${domain} is already taken or reserved on AMF. Choose another name.`,
    };
  }
  const cfg = await getWhoGoHostConfig();
  if (cfg.email && cfg.apiKey) {
    const tld = ALLOWED_MERCHANT_TLDS.find(ext => domain.endsWith(ext)) || '.com.ng';
    const sld = domain.slice(0, -tld.length);
    const lookup = await lookupDomains(cfg, sld, [tld]);
    const match = lookup.results.find(item => item.domain === domain);
    if (lookup.ok && match && !match.available) {
      return {
        ok: false,
        status: 409,
        message: `${domain} is not available for registration. Please search for another domain.`,
      };
    }
  }
  return { ok: true, domain };
};

const tldOfDomain = (domain: string, catalog: DomainTldPrice[]): DomainTldPrice | undefined => {
  const cleanDom = normalizeDomainName(domain);
  return [...catalog]
    .sort((a, b) => b.tld.length - a.tld.length)
    .find(t => cleanDom.endsWith(t.tld));
};

const listAllDomainOrders = async (max = 300): Promise<RecordData[]> => {
  const rows: RecordData[] = [];
  let next: string | undefined;
  do {
    const page = await safeList('domain_orders', { limit: PAGE, nextToken: next });
    rows.push(...page.items);
    next = page.nextToken;
  } while (next && rows.length < max);
  rows.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return rows;
};

const domainReservedLocally = async (domain: string, excludeBusinessId?: string) => {
  const cleanDom = normalizeDomainName(domain);
  const pointer = await firstOf(`dm_${hash(cleanDom)}`);
  if (pointer?.ref) {
    const ownerBiz = await firstOf(`b_${pointer.ref}`);
    if (ownerBiz && ownerBiz.id !== excludeBusinessId) return true;
  }
  const orders = await listAllDomainOrders(300);
  if (
    orders.some(
      o =>
        normalizeDomainName(o.domain) === cleanDom &&
        o.businessId !== excludeBusinessId &&
        !['rejected', 'failed', 'cancelled'].includes(String(o.status || ''))
    )
  ) {
    return true;
  }
  const reqPage = await safeList('domain_requests', { limit: 200 });
  if (
    reqPage.items.some(
      r =>
        normalizeDomainName(r.domain) === cleanDom &&
        r.businessId !== excludeBusinessId &&
        String(r.status || '') !== 'rejected'
    )
  ) {
    return true;
  }
  return false;
};

const buildDomainContact = (
  input: RecordData,
  business: RecordData,
  owner?: RecordData
): DomainContact => {
  const fullName = clean(
    input?.fullName || input?.fullname || owner?.name || business.name || 'AMF Merchant',
    120
  );
  const parts = fullName.split(/\s+/).filter(Boolean);
  const firstname = clean(input?.firstname || parts[0] || 'AMF', 60);
  const lastname = clean(input?.lastname || parts.slice(1).join(' ') || firstname, 60);
  const phone = clean(input?.phone || input?.phonenumber || business.phone || '+2348000000000', 30);
  return {
    firstname,
    lastname,
    fullname: `${firstname} ${lastname}`.trim(),
    companyname: clean(input?.companyname || business.name || 'AMF Merchant', 100),
    email: clean(input?.email || owner?.email || business.email || 'merchant@amfforbusiness.ng', 120),
    address1: clean(input?.address1 || input?.address || 'Lagos, Nigeria', 160) || 'Lagos, Nigeria',
    city: clean(input?.city || 'Lagos', 80) || 'Lagos',
    state: clean(input?.state || 'Lagos', 80) || 'Lagos',
    zipcode: clean(input?.zipcode || '100001', 20) || '100001',
    country: clean(input?.country || 'NG', 4).toUpperCase() || 'NG',
    phonenumber: phone,
  };
};

const activateCustomDomainForBusiness = async (
  business: RecordData,
  domain: string,
  meta: {
    years?: number;
    provider?: string;
    registrarOrderId?: string;
    nameservers?: string[];
  } = {}
) => {
  const cleanDom = normalizeDomainName(domain);
  const oldDom = normalizeDomainName(business.customDomain);
  if (oldDom && oldDom !== cleanDom) {
    await dropIndex(`dm_${hash(oldDom)}`);
  }
  const exp = new Date();
  exp.setFullYear(exp.getFullYear() + Math.max(1, Number(meta.years || 1)));
  const sslExp = new Date();
  sslExp.setDate(sslExp.getDate() + 90);
  const { id, ...record } = business;
  const nextRecord: RecordData = {
    ...record,
    customDomain: cleanDom,
    domainExpiresAt: exp.toISOString(),
    sslExpiresAt: sslExp.toISOString(),
    domainProvider: meta.provider || 'whogohost',
    domainOrderId: meta.registrarOrderId || business.domainOrderId || '',
    domainNameservers: meta.nameservers || business.domainNameservers || [],
  };
  await db.update('businesses', [{ id, record: nextRecord }]);
  if (cleanDom) {
    await setIndex(`dm_${hash(cleanDom)}`, String(business.businessKey));
  }
  return { ...nextRecord, id };
};

const getCloudflareConfig = async () => {
  const apiToken = await safeSecret('CLOUDFLARE_API_TOKEN');
  const accountId = await safeSecret('CLOUDFLARE_ACCOUNT_ID');
  const workerName =
    (await safeSecret('CLOUDFLARE_WORKER_NAME')) || DEFAULT_CLOUDFLARE_WORKER_NAME;
  const renderHost =
    clean(process.env.RENDER_EXTERNAL_HOSTNAME, 140) ||
    (() => {
      try {
        const u = process.env.RENDER_EXTERNAL_URL
          ? new URL(process.env.RENDER_EXTERNAL_URL).hostname
          : '';
        return u || '';
      } catch {
        return '';
      }
    })() ||
    'amf-tkdq.onrender.com';
  return { apiToken, accountId, workerName, originHost: renderHost };
};

const attachDomainToCloudflare = async (domain: string) => {
  const cf = await getCloudflareConfig();
  if (!cf.apiToken || !cf.accountId) {
    return { ok: false, skipped: true, nameservers: [] as string[] };
  }
  return provisionCloudflareZone({
    apiToken: cf.apiToken,
    accountId: cf.accountId,
    workerName: cf.workerName,
    originHost: cf.originHost,
    domain,
  });
};

const attachDomainToRender = async (domain: string): Promise<{ ok: boolean; reason?: string }> => {
  const apiKey = await safeSecret('RENDER_API_KEY');
  const serviceId = await safeSecret('RENDER_SERVICE_ID');
  if (!apiKey || !serviceId) {
    return { ok: false, reason: 'RENDER_API_KEY / RENDER_SERVICE_ID not set' };
  }
  const cleanDom = normalizeDomainName(domain);
  try {
    for (const hostName of [cleanDom, `www.${cleanDom}`]) {
      const addRes = await fetch(
        `https://api.render.com/v1/services/${encodeURIComponent(serviceId)}/custom-domains`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ name: hostName }),
        }
      );
      if (addRes.ok || addRes.status === 409) {
        const added = await addRes.json().catch(() => null);
        const domId = added?.id || hostName;
        await fetch(
          `https://api.render.com/v1/services/${encodeURIComponent(serviceId)}/custom-domains/${encodeURIComponent(String(domId))}/verify`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}` },
          }
        ).catch(() => null);
      }
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, reason: String(err?.message || 'Render API call failed') };
  }
};

const provisionPaidDomain = async (
  business: RecordData,
  order: RecordData,
  owner?: RecordData,
  options: { skipRegister?: boolean } = {}
) => {
  const cfg = await getWhoGoHostConfig();
  const domain = normalizeDomainName(order.domain);
  const years = Math.max(1, Number(order.years || 1));
  const useLiveRegistrar = Boolean(!cfg.sandbox && cfg.email && cfg.apiKey);
  let registrarOrderId = String(
    order.registrarOrderId || `SANDBOX-${randomUUID().slice(0, 8).toUpperCase()}`
  );
  let nameservers = [...cfg.nameservers];
  let registrarMode: 'live' | 'sandbox' = 'sandbox';

  if (useLiveRegistrar) {
    const existingInfo = await getDomainInfo(cfg, domain).catch(() => ({
      ok: false,
      domain,
      nameservers: [] as string[],
    }));
    if (existingInfo.ok) {
      registrarOrderId = String(
        order.registrarOrderId || `WGH-SYNC-${randomUUID().slice(0, 8).toUpperCase()}`
      );
      if (existingInfo.nameservers.length >= 2) {
        nameservers = existingInfo.nameservers;
      }
      registrarMode = 'live';
    } else if (options.skipRegister) {
      registrarOrderId = String(
        order.registrarOrderId || `WGH-MANUAL-${randomUUID().slice(0, 8).toUpperCase()}`
      );
      registrarMode = 'live';
    } else {
      const contact = buildDomainContact(order.contact || {}, business, owner);
      const reg = await registerDomain(cfg, {
        domain,
        years,
        contact,
        nameservers: cfg.nameservers,
      });
      if (!reg.ok) {
        // Re-check once in case registrar registered the domain before returning an addon/partial error
        const postInfo = await getDomainInfo(cfg, domain).catch(() => ({
          ok: false,
          domain,
          nameservers: [] as string[],
        }));
        if (postInfo.ok) {
          registrarOrderId = `WGH-SYNC-${randomUUID().slice(0, 8).toUpperCase()}`;
          if (postInfo.nameservers.length >= 2) nameservers = postInfo.nameservers;
          registrarMode = 'live';
        } else {
          const { id: oid, ...oRest } = order;
          await rawDb.update('domain_orders', [
            {
              id: String(oid),
              record: {
                ...oRest,
                status: 'paid_pending_registrar',
                registrar: 'whogohost',
                registrarError: reg.error || 'WhoGoHost registration error',
                updatedAt: nowIso(),
              },
            },
          ]);
          if (owner?.email) {
            await mail(
              String(owner.email),
              `Payment received for ${domain} — completing registration`,
              'Domain payment received',
              `<p>We confirmed your payment of <b>${naira(order.amount)}</b> for <b>${esc(domain)}</b>.</p>
              ${emailCallout('We encountered a temporary delay contacting WhoGoHost registrar. Our admin team has queued automatic retry and will notify you once DNS completes.', 'amber')}`,
              'domain_status',
              { badge: 'PROCESSING', badgeTone: 'amber' }
            );
          }
          return {
            ok: false,
            pendingRegistrar: true,
            error: reg.error || 'WhoGoHost could not register the domain right now.',
          };
        }
      } else {
        registrarOrderId = reg.orderId || registrarOrderId;
        nameservers = reg.nameservers;
        registrarMode = 'live';
      }
    }
  }

  const cfSync = await attachDomainToCloudflare(domain).catch(() => ({
    ok: false,
    skipped: true,
    nameservers: [] as string[],
    workerAttached: false,
  }));
  if (cfSync.ok && cfSync.nameservers.length >= 2) {
    const cfSet = cfSync.nameservers.map(n => n.toLowerCase()).join(',');
    const curSet = nameservers.map(n => String(n).toLowerCase()).join(',');
    if (useLiveRegistrar && cfSet !== curSet) {
      await updateNameservers(cfg, domain, cfSync.nameservers).catch(() => null);
    }
    nameservers = cfSync.nameservers;
  }

  const dnsSync =
    useLiveRegistrar && cfSync.skipped
      ? await saveDomainDnsRecords(cfg, domain).catch(() => ({ ok: false }))
      : { ok: Boolean(cfSync.ok) };
  const renderSync = cfSync.ok
    ? { ok: false }
    : await attachDomainToRender(domain).catch(() => ({ ok: false }));

  const updatedBiz = await activateCustomDomainForBusiness(business, domain, {
    years,
    provider: 'whogohost',
    registrarOrderId,
    nameservers,
  });

  const { id: oid, ...oRest } = order;
  await rawDb.update('domain_orders', [
    {
      id: String(oid),
      record: {
        ...oRest,
        status: 'active',
        registrar: 'whogohost',
        registrarMode,
        registrarOrderId,
        nameservers,
        dnsSynced: Boolean(dnsSync.ok),
        cloudflareZoneId: cfSync.zoneId || oRest.cloudflareZoneId || '',
        cloudflareSynced: Boolean(cfSync.ok),
        renderSynced: Boolean(renderSync.ok),
        registrarError: '',
        expiresAt: updatedBiz.domainExpiresAt,
        activatedAt: nowIso(),
        updatedAt: nowIso(),
      },
    },
  ]);

  if (Number(order.amount || 0) > 0) {
    await rawDb
      .add('payments_log', [
        {
          businessId: business.id,
          businessName: business.name,
          plan: `Domain: ${domain}`,
          type: 'domain_purchase',
          domain,
          months: years * 12,
          amount: Number(order.amount || 0),
          method: String(order.method || 'flutterwave'),
          txRef: String(order.txRef || ''),
          transactionId: String(order.transactionId || registrarOrderId),
          at: nowIso(),
        },
      ])
      .catch(() => null);
  }

  if (owner?.email) {
    const dnsRows: Array<[string, string]> = [
      ['Custom Domain', domain],
      ['Registrar', 'WhoGoHost Reseller'],
      ['Nameservers', nameservers.join(', ')],
      ['CNAME Target', cfg.dnsCname || 'amfforbusiness.ng'],
      ['Valid Until', new Date(String(updatedBiz.domainExpiresAt)).toLocaleDateString('en-NG')],
    ];
    await mail(
      String(owner.email),
      `Your domain ${domain} is registered and linked to ${business.name}`,
      'Custom domain registered & active',
      `<p>Your domain <b>${esc(domain)}</b> has been registered via WhoGoHost Reseller and connected to <b>${esc(business.name)}</b>.</p>
      ${emailKeyValueTable(dnsRows, esc)}
      ${emailCallout(`Customers who visit <b>https://${esc(domain)}</b> (or <b>${esc(SITE)}/?domain=${esc(domain)}</b>) go straight to your store once DNS finishes propagating.`, 'emerald')}`,
      'domain_purchased',
      {
        badge: 'DOMAIN LIVE',
        badgeTone: 'emerald',
        cta: {
          label: 'Open your store on custom domain',
          url: `${SITE}/?domain=${encodeURIComponent(domain)}`,
        },
      }
    );
  }

  return {
    ok: true,
    active: true,
    customDomain: updatedBiz.customDomain,
    domainExpiresAt: updatedBiz.domainExpiresAt,
    registrarOrderId,
    registrarMode,
    nameservers,
  };
};

const paymentSummary = async (business: RecordData) => {
  const history = (await rowsFor('subscription_payments', business.id)).sort(
    (left, right) =>
      String(right.createdAt || '').localeCompare(String(left.createdAt || ''))
  );
  return {
    plan: business.plan || 'Starter',
    paymentStatus: paymentIsActive(business) ? 'active' : 'inactive',
    subscriptionCancelled: Boolean(business.subscriptionCancelled),
    paidUntil: business.paidUntil || null,
    published: Boolean(business.published && paymentIsActive(business)),
    customDomain: business.customDomain || '',
    domainExpiresAt: business.domainExpiresAt || null,
    domainProvider: business.domainProvider || '',
    flutterwaveConfigured: Boolean(await flutterwaveSecret()),
    bank: await platformBankDetails(),
    history,
  };
};
const activateSubscription = async (
  business: RecordData,
  payment: {
    plan: string;
    months: number;
    amount: number;
    txRef: string;
    transactionId?: string;
    method?: string;
    selectedDomain?: string;
    domainContact?: RecordData;
  }
) => {
  const wasActive = paymentIsActive(business);
  const wasReactivable = Boolean(business.subscriptionCancelled || business.paymentStatus === 'expired');
  const previousPlan = String(business.plan || 'Starter');
  const currentEnd = business.paidUntil
    ? new Date(String(business.paidUntil).replace(' ', 'T'))
    : null;
  const paidUntil =
    currentEnd && currentEnd.getTime() > Date.now() ? currentEnd : new Date();
  paidUntil.setMonth(paidUntil.getMonth() + Number(payment.months || 6));
  const next = {
    ...business,
    plan: payment.plan,
    paymentStatus: 'active',
    billingMonths: Number(payment.months || 6),
    subscriptionCancelled: false,
    paidUntil: paidUntil.toISOString(),
  };
  await db.update('businesses', [{ id: business.id, record: next }]);
  await rawDb
    .add('payments_log', [
      {
        businessId: business.id,
        businessName: business.name,
        plan: payment.plan,
        amount: payment.amount,
        txRef: payment.txRef,
        method: payment.method || 'flutterwave',
        at: nowIso(),
      },
    ])
    .catch(() => null);
  let domainProvision: RecordData | null = null;
  let finalBusiness: RecordData = next;
  try {
    const owner = await userById(String(business.ownerId));
    if (
      payment.selectedDomain &&
      ['Business', 'Pro'].includes(payment.plan) &&
      isAllowedMerchantDomain(payment.selectedDomain)
    ) {
      const targetDom = normalizeDomainName(payment.selectedDomain);
      if (!(await domainReservedLocally(targetDom, business.id))) {
        const contact = buildDomainContact(payment.domainContact || {}, next, owner);
        const tld = ALLOWED_MERCHANT_TLDS.find(ext => targetDom.endsWith(ext)) || '.com.ng';
        const [domOrderId] = await rawDb.add('domain_orders', [
          {
            businessId: business.id,
            businessKey: business.businessKey,
            businessName: business.name,
            slug: business.slug,
            ownerEmail: owner?.email || contact.email,
            domain: targetDom,
            tld,
            years: 1,
            amount: 0,
            includedInPlan: payment.plan,
            currency: 'NGN',
            method: payment.method || 'flutterwave',
            txRef: payment.txRef,
            transactionId: payment.transactionId || '',
            contact,
            status: 'paid',
            registrar: 'whogohost',
            createdAt: nowIso(),
            updatedAt: nowIso(),
          },
        ]);
        const prov = await provisionPaidDomain(
          next,
          {
            id: domOrderId,
            businessId: business.id,
            businessKey: business.businessKey,
            businessName: business.name,
            slug: business.slug,
            ownerEmail: owner?.email || contact.email,
            domain: targetDom,
            tld,
            years: 1,
            amount: 0,
            includedInPlan: payment.plan,
            method: payment.method || 'flutterwave',
            txRef: payment.txRef,
            transactionId: payment.transactionId || '',
            contact,
          },
          owner
        );
        domainProvision = prov as RecordData;
        if (prov.ok && prov.customDomain) {
          finalBusiness = {
            ...next,
            customDomain: prov.customDomain,
            domainExpiresAt: prov.domainExpiresAt,
            domainProvider: 'whogohost',
            domainOrderId: prov.registrarOrderId,
          };
        }
      }
    }
    if (owner?.email) {
      const reactivated = !wasActive && wasReactivable;
      const changed = wasActive && previousPlan !== payment.plan;
      const renewed = wasActive && previousPlan === payment.plan;
      const subject = reactivated
        ? `Subscription reactivated — AMF ${payment.plan} plan`
        : changed
          ? `Plan changed to ${payment.plan} — AMF for Business`
          : renewed
            ? `Subscription renewed — AMF ${payment.plan} plan`
            : `Payment received — your AMF ${payment.plan} plan is active`;
      const heading = reactivated
        ? 'Subscription reactivated'
        : changed
          ? 'Plan upgraded / changed'
          : renewed
            ? 'Subscription renewed'
            : 'Payment received';
      const detail = reactivated
        ? `<p>Welcome back! Your <b>${esc(payment.plan)}</b> subscription on AMF for Business has been reactivated.</p>`
        : changed
          ? `<p>Your AMF for Business plan has changed from <b>${esc(previousPlan)}</b> to <b>${esc(payment.plan)}</b>.</p>`
          : renewed
            ? `<p>Your <b>${esc(payment.plan)}</b> subscription has been renewed for <b>${Number(payment.months || 6)} months</b>.</p>`
            : `<p>Thank you. Your <b>${esc(payment.plan)}</b> plan is now active.</p>`;
      const rows: Array<[string, string]> = [
        ['Store', String(business.name || 'AMF Store')],
        ['Active Plan', String(payment.plan)],
        ['Billing Duration', `${Number(payment.months || 6)} months`],
        ['Amount Paid', naira(payment.amount)],
        ['Payment Method', String(payment.method || 'Online').replace(/_/g, ' ')],
        ['Active Until', String(finalBusiness.paidUntil).slice(0, 10)],
      ];
      if (finalBusiness.customDomain) {
        rows.push(['Custom Domain', String(finalBusiness.customDomain)]);
      }
      await mail(
        String(owner.email),
        subject,
        heading,
        `${detail}
        ${emailKeyValueTable(rows, esc)}`,
        reactivated
          ? 'subscription_reactivated'
          : changed
            ? 'plan_change'
            : renewed
              ? 'subscription_renewal'
              : 'subscription_active',
        {
          badge: reactivated
            ? 'REACTIVATED'
            : changed
              ? 'PLAN UPGRADED'
              : renewed
                ? 'RENEWED'
                : 'ACTIVE PLAN',
          badgeTone: 'emerald',
          subtitle: `Your ${payment.plan} subscription receipt`,
          cta: { label: 'Open Billing & Publish Store', url: SITE },
        }
      );
    }
    await pushOwner(
      business,
      'AMF plan active',
      finalBusiness.customDomain
        ? `Your ${finalBusiness.plan} plan and ${finalBusiness.customDomain} are active.`
        : `Your ${finalBusiness.plan} plan is active.`
    );
  } catch {
    // notifications are best effort
  }
  return { ...finalBusiness, _domainProvision: domainProvision };
};

const buildPublicStorePayload = async (
  b: RecordData,
  isOwner = false
): Promise<RecordData> => {
  const [allProducts, allDelivery, payCfg, methods] = await Promise.all([
    rowsFor('products', b.id),
    rowsFor('delivery', b.id),
    paymentSettingsFor(b.id),
    paymentMethodsFor(b),
  ]);
  const products = allProducts.filter(p => p.status !== 'hidden');
  const delivery = allDelivery.filter(d => d.enabled);
  return {
    preview:
      isOwner &&
      (!b.published || !paymentIsActive(b) || Boolean(b.adminPaused)),
    owner: isOwner,
    live: isLive(b),
    designPlan: planForTemplate(b.template),
    needsUpgrade: !designCovered(b),
    business: {
      name: b.name,
      slug: b.slug,
      customDomain: b.customDomain || '',
      category: b.category || '',
      availability: b.availability || null,
      template:
        !isOwner && !designCovered(b)
          ? String(b.template || '')
              .replace('-modern', '-editorial')
              .replace('-bold', '-editorial')
          : b.template || 'fashion-clothing-editorial',
      tagline: b.tagline || '',
      description: b.description || '',
      phone: b.phone || '',
      whatsapp: b.whatsapp || '',
      telegram: b.telegram || '',
      email: b.email || '',
      quantityDiscount: b.quantityDiscount || null,
      preorder: b.preorder || null,
      site: b.site || {},
    },
    products,
    delivery: delivery.map(d => ({ state: d.state, fee: d.fee })),
    online: Boolean(
      (payCfg?.secretKey && payCfg?.flwOn !== false) ||
        (payCfg?.paystackSecret && payCfg?.paystackOn !== false)
    ),
    methods,
    deliveryAtCheckout: b.deliveryPaidAtCheckout !== false,
  };
};

const withErrors = (routes: Record<string, Array<(ctx: any) => any>>) => {
  const out: Record<string, Array<(ctx: any) => any>> = {};
  for (const key of Object.keys(routes)) {
    out[key] = routes[key].map(fn => async (ctx: any) => {
      try {
        const raw = ctx.body as RecordData | undefined;
        if (raw && typeof raw === 'object' && raw.pw64) {
          raw.password = Buffer.from(String(raw.pw64), 'base64').toString('utf8');
          delete raw.pw64;
        }
        return await fn(ctx);
      } catch (e: any) {
        console.error('MILE_ROUTE_ERROR', key, String(e?.stack || e));
        return error(
          `Server error: ${String(e?.message || e).slice(0, 300)}`,
          500
        );
      }
    });
  }
  // The frontend api client has no PATCH, so every PATCH route also answers PUT.
  for (const key of Object.keys(out))
    if (key.startsWith('PATCH ')) out['PUT ' + key.slice(6)] = out[key];
  return out;
};
export const handler = router(withErrors({
  'GET /api/_healthcheck': [
    async () => json({ ok: true, service: 'amf-api' }),
  ],
  'GET /api/maintenance/purge-legacy': [
    async () => {
      legacyChecked = false;
      await purgeLegacy();
      return json({ ok: true });
    },
  ],
  'GET /api/_selftest': [
    async ctx => {
      const steps: Array<{ step: string; ok: boolean; detail: string }> = [];
      const run = async (step: string, fn: () => Promise<string>) => {
        try {
          steps.push({ step, ok: true, detail: await fn() });
        } catch (e: any) {
          steps.push({
            step,
            ok: false,
            detail: String(e?.message || e).slice(0, 300),
          });
        }
      };
      const shard = `selftest_${randomUUID()}`;
      let rawId = '';
      const headers = ctx.event?.headers || {};
      await run(
        'token reaches the server',
        async () =>
          `x-mile-token: ${Boolean(headers['x-mile-token'])}, authorization: ${Boolean(headers.authorization)}, query: ${Boolean(ctx.query?._t)}`
      );
      await run('database add', async () => {
        const [id] = await rawDb.add(shard, [{ hello: 'world' }]);
        if (!id) throw new Error('add returned nothing');
        rawId = id;
        return 'ok';
      });
      await run(
        'database list',
        async () =>
          `${(await rawDb.list(shard, { limit: 5 })).items.length} item(s)`
      );
      await run('database get', async () => {
        const [row] = await rawDb.get(shard, [rawId]);
        return row ? 'ok' : 'not found';
      });
      await run(
        'list a table that does not exist yet',
        async () =>
          `${(await rawDb.list(`selftest_empty_${randomUUID()}`, { limit: 5 })).items.length} item(s)`
      );
      await run('database delete', async () => {
        const [ok] = await rawDb.delete(shard, [rawId]);
        return ok ? 'ok' : 'failed';
      });
      await run('session lookup', async () => {
        const s = await sessionUser(ctx);
        return s ? 'session found' : 'no session found for the token sent';
      });
      await run('business lookup', async () => {
        const s = await sessionUser(ctx);
        if (!s) return 'skipped';
        const b = await businessFor(s.userId);
        return b ? `found ${b.slug}` : 'no business for this user';
      });
      return json({ steps });
    },
  ],
  'POST /api/admin/claim': [
    async ctx => {
      const session = await sessionUser(ctx);
      if (!session) return error('Please sign in first.', 401);
      const key = clean(((ctx.body || {}) as RecordData).adminKey, 200);
      const expected = await readExpectedAdminKey();
      if (!expected)
        return error('Admin access key is not configured. Set AMF_ADMIN_KEY in your environment variables.', 503);
      if (!key || hash(key) !== hash(expected))
        return error('That admin key is not correct.', 403);
      const user = await userById(session.userId);
      if (!user) return error('Account not found.', 404);
      const { id, ...record } = user;
      const [ok] = await db.update('users', [
        { id, record: { ...record, role: 'admin' } },
      ]);
      return ok
        ? json({ role: 'admin' })
        : error('Could not save admin access.', 500);
    },
  ],
  'POST /api/admin/key-login': [
    async ({ body }) => {
      const input = (body || {}) as RecordData;
      const key = clean(input.adminKey ?? input.key, 200);
      const expected = await readExpectedAdminKey();
      if (!expected)
        return error('Admin access key is not configured. Set AMF_ADMIN_KEY in your environment variables.', 503);
      if (!key || hash(key) !== hash(expected))
        return error('Invalid admin access key.', 403);
      const adminEmail = 'admin@amfforbusiness.ng';
      let user = await find('users', 'email', adminEmail);
      if (!user) {
        const userKey = randomUUID();
        const fresh = {
          userKey,
          name: 'Platform Owner',
          email: adminEmail,
          passwordHash: hash(randomUUID()),
          role: 'admin',
          emailVerified: true,
          createdAt: new Date().toISOString(),
        };
        const [id] = await db.add('users', [fresh]);
        if (!id) return error('Could not create admin session user.', 500);
        user = { ...fresh, id };
      } else if (user.role !== 'admin') {
        const { id, ...record } = user;
        await db.update('users', [{ id, record: { ...record, role: 'admin' } }]);
        user = { ...user, role: 'admin' };
      }
      const userId = String(user.userKey || user.id);
      const business = await businessFor(userId);
      const session = createSessionRecord(userId);
      await db.add('sessions', [session]);
      return json({
        token: session.token,
        expiresAt: session.expiresAt,
        user: {
          name: user.name || 'Platform Owner',
          email: user.email,
          role: 'admin',
          emailVerified: true,
        },
        business: business ? publicBusiness(business) : null,
      });
    },
  ],
  'GET /api/pricing': [
    async () => json({ plans: await getPlanPrices(), terms: TERM_FACTOR }),
  ],
  'POST /api/public/faq': [
    async ctx => {
      const input = (ctx.body || {}) as RecordData;
      const result = await answerFaqQuestion(String(input.question || ''));
      return json(result);
    },
  ],
  'POST /api/public/support-ticket': [
    async ctx => {
      const input = (ctx.body || {}) as RecordData;
      const name = clean(input.name, 100);
      const email = clean(input.email, 120).toLowerCase();
      const whatsapp = clean(input.whatsapp || input.phone, 40);
      const subject = clean(input.subject, 160);
      const category = clean(input.category, 60) || 'General';
      const message = clean(input.message, 2000);
      const page = clean(input.page, 120);
      const storeSlug = clean(input.storeSlug, 80).toLowerCase();
      const transcript = Array.isArray(input.transcript)
        ? (input.transcript as Array<Record<string, unknown>>).slice(-12).map(m => ({
            role: clean(m?.role, 20),
            text: clean(m?.text, 400),
          }))
        : [];
      if (!name) return error('Enter your full name.', 400);
      if (!validEmail(email)) return error('Enter a valid email address.', 400);
      if (!subject || !message)
        return error('Enter a subject and describe your issue or question.', 400);

      const ticketNumber = `TKT-${randomUUID().slice(0, 8).toUpperCase()}`;
      const record: RecordData = {
        ticketNumber,
        name,
        email,
        whatsapp,
        subject,
        category,
        message,
        page,
        storeSlug,
        transcript,
        status: 'Open',
        adminReply: '',
        created_at: nowIso(),
        updatedAt: nowIso(),
      };
      const [id] = await rawDb.add('support_tickets', [record]);
      if (!id) return error('Could not submit your support ticket right now.', 500);

      const supportEmail =
        (await safeSecret('AMF_SUPPORT_EMAIL')) ||
        (await safeSecret('FROM_EMAIL')) ||
        'support@amf.ng';
      if (validEmail(supportEmail)) {
        await mail(
          supportEmail,
          `[Ticket ${ticketNumber}] ${subject}`,
          `New support ticket ${ticketNumber}`,
          `<p>A visitor or merchant submitted a support ticket via the FAQ Bot.</p>
          ${emailKeyValueTable(
            [
              ['Ticket Ref', ticketNumber],
              ['Name', name],
              ['Email', email],
              ...(whatsapp ? ([['WhatsApp / Phone', whatsapp]] as Array<[string, string]>) : []),
              ['Category', category],
              ['Page / Context', storeSlug ? `${page || 'store'} (${storeSlug})` : page || 'platform'],
              ['Subject', subject],
              ['Message', message],
            ],
            esc
          )}`,
          'support_ticket_alert',
          { badge: 'NEW SUPPORT TICKET', badgeTone: 'amber', brandTitle: 'AMF Support Desk' }
        ).catch(() => null);
      }

      if (storeSlug) {
        const b = await find('businesses', 'slug', storeSlug);
        if (b) {
          await pushOwner(b, `Customer ticket ${ticketNumber}: ${subject}`, `${name} (${email})`);
          const ownerEmails = await merchantAlertEmails(b);
          for (const oem of ownerEmails) {
            await mail(
              oem,
              `Store ticket ${ticketNumber}: ${subject} — ${b.name}`,
              `Customer support request on ${b.name}`,
              `<p>A visitor on your storefront opened support ticket <b>${esc(ticketNumber)}</b>.</p>
              ${emailKeyValueTable(
                [
                  ['Ticket Ref', ticketNumber],
                  ['Customer', name],
                  ['Email', email],
                  ...(whatsapp ? ([['WhatsApp / Phone', whatsapp]] as Array<[string, string]>) : []),
                  ['Subject', subject],
                  ['Message', message],
                ],
                esc
              )}`,
              'support_ticket_alert',
              { badge: 'CUSTOMER TICKET', badgeTone: 'indigo', brandTitle: String(b.name || 'AMF Store') }
            ).catch(() => null);
          }
        }
      }

      await mail(
        email,
        `Ticket received (${ticketNumber}): ${subject}`,
        'We received your support ticket',
        `<p>Hello <b>${esc(name)}</b>, thank you for reaching out. Your support ticket has been logged and our team will reply shortly.</p>
        ${emailKeyValueTable(
          [
            ['Ticket Number', ticketNumber],
            ['Category', category],
            ['Subject', subject],
            ['Status', 'Open'],
          ],
          esc
        )}`,
        'support_ticket_confirmation',
        {
          badge: 'TICKET OPENED',
          badgeTone: 'indigo',
          brandTitle: 'AMF Support',
          cta: { label: 'Open AMF for Business', url: SITE },
        }
      ).catch(() => null);

      return json({ id, ...record }, 201);
    },
  ],
  'GET /api/admin/overview': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const entries: RecordData[] = [];
      let next: string | undefined;
      do {
        const page = await safeList('registry', { limit: PAGE, nextToken: next });
        entries.push(...page.items);
        next = page.nextToken;
      } while (next && entries.length < 300);
      entries.sort((x, y) =>
        String(y.createdAt).localeCompare(String(x.createdAt))
      );
      const rows: RecordData[] = [];
      let totalVisits = 0;
      let totalMerchantOrders = 0;
      let totalMerchantGmv = 0;
      for (const entry of entries.slice(0, 150)) {
        const b = await getById(String(entry.businessId));
        if (!b) continue;
        const active = paymentIsActive(b);
        const orders = (await rowsFor('orders', b.id)).filter(isSale);
        const merchantRevenue = orders.reduce((t, o) => t + Number(o.total || 0), 0);
        const visitCount = Number(b.visitCount || 0);
        totalVisits += visitCount;
        totalMerchantOrders += orders.length;
        totalMerchantGmv += merchantRevenue;
        rows.push({
          id: b.id,
          name: b.name,
          slug: b.slug,
          ownerEmail: entry.ownerEmail || '',
          plan: b.plan || 'Starter',
          status: b.adminPaused
            ? 'Paused'
            : active
              ? 'Active'
              : b.paidUntil
                ? 'Expired'
                : 'Unpaid',
          paidUntil: b.paidUntil || null,
          published: Boolean(b.published),
          live: isLive(b),
          paused: Boolean(b.adminPaused),
          released: Boolean(b.released),
          customDomain: b.customDomain || '',
          visitCount,
          ordersCount: orders.length,
          merchantRevenue,
          createdAt: entry.createdAt,
        });
      }
      const payments: RecordData[] = [];
      let nextPayment: string | undefined;
      do {
        const page = await safeList('payments_log', { limit: PAGE, nextToken: nextPayment });
        payments.push(...page.items);
        nextPayment = page.nextToken;
      } while (nextPayment && payments.length < 250);
      payments.sort((x, y) => String(y.at).localeCompare(String(x.at)));
      const nowMs = Date.now();
      const soon = nowMs + 14 * 864e5;
      const thirtyDaysAgo = nowMs - 30 * 864e5;
      const revenueByMethod: Record<string, number> = { flutterwave: 0, manual_transfer: 0 };
      const revenueByPlan: Record<string, number> = { Starter: 0, Business: 0, Pro: 0 };
      let revenue30d = 0;
      const revDayMap: Record<string, number> = {};
      for (const p of payments) {
        const amt = Number(p.amount || 0);
        const m = String(p.method || 'flutterwave');
        revenueByMethod[m] = (revenueByMethod[m] || 0) + amt;
        const pl = String(p.plan || 'Starter');
        revenueByPlan[pl] = (revenueByPlan[pl] || 0) + amt;
        if (new Date(String(p.at)).getTime() >= thirtyDaysAgo) revenue30d += amt;
        const day = String(p.at).slice(0, 10);
        revDayMap[day] = (revDayMap[day] || 0) + amt;
      }
      const signupDayMap: Record<string, number> = {};
      for (const r of rows) {
        const day = String(r.createdAt || '').slice(0, 10);
        if (day) signupDayMap[day] = (signupDayMap[day] || 0) + 1;
      }
      const days14 = Array.from({ length: 14 }, (_, idx) => {
        const d = new Date(nowMs - (13 - idx) * 864e5).toISOString().slice(0, 10);
        return { day: d, signups: signupDayMap[d] || 0, revenue: revDayMap[d] || 0 };
      });
      const expiredRows = rows.filter(r => r.status === 'Expired');
      return json({
        stats: {
          businesses: rows.length,
          totalSignups: rows.length,
          activeWebsites: rows.filter(r => r.live).length,
          activePlans: rows.filter(r => r.status === 'Active').length,
          published: rows.filter(r => r.live).length,
          expiredWebsites: rows.filter(r => r.status === 'Expired' || r.released).length,
          expiredSubscriptions: expiredRows.length,
          unpaidStores: rows.filter(r => r.status === 'Unpaid').length,
          pausedStores: rows.filter(r => r.status === 'Paused').length,
          expiringSoon: rows.filter(
            r =>
              r.status === 'Active' &&
              r.paidUntil &&
              new Date(String(r.paidUntil)).getTime() < soon
          ).length,
          revenue: payments.reduce((t, p) => t + Number(p.amount || 0), 0),
          revenue30d,
          revenueByMethod,
          revenueByPlan,
          totalVisits,
          totalMerchantOrders,
          totalMerchantGmv,
        },
        plans: await getPlanPrices(),
        rows,
        expiredRows,
        payments: payments.slice(0, 60),
        analytics: {
          series14: days14,
          topStores: [...rows]
            .sort((a, b) => b.merchantRevenue - a.merchantRevenue || b.visitCount - a.visitCount)
            .slice(0, 6),
        },
      });
    },
  ],
  'PUT /api/admin/pricing': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const input = (ctx.body || {}) as RecordData;
      const starter = Math.round(Number(input.Starter));
      const business = Math.round(Number(input.Business));
      const pro = Math.round(Number(input.Pro));
      if (
        !Number.isFinite(starter) || starter < 500 ||
        !Number.isFinite(business) || business < 500 ||
        !Number.isFinite(pro) || pro < 500
      ) {
        return error('All plan prices must be at least ₦500.', 400);
      }
      const saved = await savePlanPrices({
        Starter: starter,
        Business: business,
        Pro: pro,
      });
      return json({ plans: saved });
    },
  ],
  'POST /api/admin/stores/:id/subscription': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const business = await find('businesses', 'id', ctx.params.id);
      if (!business) return error('Store not found.', 404);
      const input = (ctx.body || {}) as RecordData;
      const plan = ['Starter', 'Business', 'Pro'].includes(String(input.plan))
        ? String(input.plan)
        : String(business.plan || 'Starter');
      const action = clean(input.action, 20) || 'extend';
      if (action === 'expire') {
        const { id, ...record } = business;
        const past = new Date(Date.now() - 864e5).toISOString();
        await db.update('businesses', [
          { id, record: { ...record, plan, paymentStatus: 'expired', paidUntil: past } },
        ]);
        return json({ plan, paymentStatus: 'expired', paidUntil: past });
      }
      const months = Math.max(1, Math.min(24, Math.round(Number(input.months) || 6)));
      const prices = await getPlanPrices();
      const next = await activateSubscription(business, {
        plan,
        months,
        amount: Number(input.amount ?? Math.round((prices[plan] || 0) * (months / 6))),
        txRef: `adm-${business.id}-${Date.now()}`,
        method: 'admin_grant',
      });
      return json({
        plan: next.plan,
        paymentStatus: next.paymentStatus,
        paidUntil: next.paidUntil,
      });
    },
  ],
  'GET /api/admin/payments-status': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const secret = await flutterwaveSecret();
      let accepted = false;
      if (secret) accepted = (await flutterwave(secret, '/banks/NG')).ok;
      return json({
        configured: Boolean(secret),
        mode: !secret ? 'missing' : secret.includes('_TEST') ? 'test' : 'live',
        accepted,
        redirectUrl: `${SITE}/?subscription=return`,
        plans: await getPlanPrices(),
        bank: await platformBankDetails(),
      });
    },
  ],
  'POST /api/admin/stores/:id/pause': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const business = await find('businesses', 'id', ctx.params.id);
      if (!business) return error('Store not found.', 404);
      const input = (ctx.body || {}) as RecordData;
      const paused = Boolean(input.paused);
      const reason = clean(input.reason, 250);
      const { id, ...record } = business;
      const [ok] = await db.update('businesses', [
        { id, record: { ...record, adminPaused: paused, pauseReason: paused ? reason : '' } },
      ]);
      if (ok) {
        try {
          const owner = await userById(String(business.ownerId));
          if (owner?.email) {
            await mail(
              String(owner.email),
              paused
                ? `Account suspended — ${business.name} on AMF for Business`
                : `Account reactivated — ${business.name} on AMF for Business`,
              paused ? 'Your store has been suspended' : 'Your store has been reactivated',
              paused
                ? `<p>Your AMF for Business store <b>${esc(business.name)}</b> has been temporarily suspended by platform administration.</p>
                ${reason ? emailCallout(`<b>Reason:</b> ${esc(reason)}`, 'red') : ''}
                <p>Please contact AMF support if you need help resolving this issue.</p>`
                : `<p>Good news! Your AMF for Business store <b>${esc(business.name)}</b> has been reactivated and is open to customers again.</p>`,
              paused ? 'account_suspended' : 'account_reactivated',
              {
                badge: paused ? 'SUSPENDED' : 'REACTIVATED',
                badgeTone: paused ? 'red' : 'emerald',
                cta: paused ? undefined : { label: 'Open your AMF dashboard', url: SITE },
              }
            );
          }
        } catch {
          // best effort
        }
      }
      return ok
        ? json({ paused })
        : error('Could not update this store.', 500);
    },
  ],
  'POST /api/admin/stores/:id/approve': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const business = await find('businesses', 'id', ctx.params.id);
      if (!business) return error('Store not found.', 404);
      const { id, ...record } = business;
      const next = {
        ...record,
        adminApproved: true,
        adminPaused: false,
        pauseReason: '',
        approvedAt: nowIso(),
      };
      const [ok] = await db.update('businesses', [{ id, record: next }]);
      if (!ok) return error('Could not approve this store.', 500);
      try {
        const owner = await userById(String(business.ownerId));
        if (owner?.email) {
          await mail(
            String(owner.email),
            `Store approved — ${business.name} on AMF for Business`,
            'Your store has been approved',
            `<p>Congratulations! <b>${esc(business.name)}</b> has passed platform review and is approved on AMF for Business.</p>
            ${emailKeyValueTable(
              [
                ['Store Name', String(business.name)],
                ['Plan', String(business.plan || 'Starter')],
                ['Store Link', storeCustomerUrl(next)],
              ],
              esc
            )}`,
            'store_approved',
            {
              badge: 'APPROVED',
              badgeTone: 'emerald',
              cta: { label: 'Open your store', url: storeCustomerUrl(next) },
            }
          );
        }
      } catch {
        // best effort
      }
      return json({ approved: true });
    },
  ],
  'POST /api/admin/promotional-email': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const input = (ctx.body || {}) as RecordData;
      const subject = clean(input.subject, 160);
      const headline = clean(input.headline, 160) || subject;
      const message = clean(input.message, 2500);
      const badge = clean(input.badge, 30) || 'SPECIAL OFFER';
      const audience = clean(input.audience, 30) || 'all';
      const ctaLabel = clean(input.ctaLabel, 60);
      const ctaUrl = returnBase(input.ctaUrl) || SITE;
      if (!subject || !message) {
        return error('Enter an email subject and promotional message.', 400);
      }
      const entries: RecordData[] = [];
      let next: string | undefined;
      do {
        const page = await safeList('registry', { limit: PAGE, nextToken: next });
        entries.push(...page.items);
        next = page.nextToken;
      } while (next && entries.length < 300);

      const recipients = new Set<string>();
      for (const entry of entries) {
        const em = clean(entry.ownerEmail, 120).toLowerCase();
        if (!validEmail(em)) continue;
        if (audience === 'all') {
          recipients.add(em);
          continue;
        }
        const b = await getById(String(entry.businessId));
        if (!b) continue;
        const active = paymentIsActive(b);
        const planName = String(b.plan || 'Starter');
        if (audience === 'paid' && active) recipients.add(em);
        if (audience === 'high_plan' && active && ['Business', 'Pro'].includes(planName)) recipients.add(em);
        if (audience === 'starter_unpaid' && (!active || planName === 'Starter')) recipients.add(em);
      }
      const targets = Array.from(recipients).slice(0, 120);
      const htmlBody = message
        .split(/\r?\n\r?\n/)
        .map(p => `<p>${esc(p).replace(/\r?\n/g, '<br/>')}</p>`)
        .join('');
      let sentCount = 0;
      for (const to of targets) {
        const ok = await mail(
          to,
          subject,
          headline,
          htmlBody,
          'amf_promotional',
          {
            badge,
            badgeTone: 'emerald',
            cta: ctaLabel ? { label: ctaLabel, url: ctaUrl } : { label: 'Open AMF for Business', url: ctaUrl },
          }
        );
        if (ok) sentCount += 1;
      }
      return json({ sent: true, count: sentCount, totalMatched: targets.length });
    },
  ],
  'POST /api/admin/orders/:id/dispute': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const input = (ctx.body || {}) as RecordData;
      const reason = clean(input.reason, 250) || 'Customer initiated a card payment dispute / chargeback.';
      const status = clean(input.status, 30) || 'open';
      const order = await find('orders', 'id', ctx.params.id);
      if (!order) return error('Order not found.', 404);
      const b = await getById(String(order.businessId));
      if (!b) return error('Store not found.', 404);
      const { id, ...record } = order;
      await db.update('orders', [
        { id, record: { ...record, disputeStatus: status, disputeReason: reason, disputedAt: nowIso() } },
      ]);
      const alertEmails = await merchantAlertEmails(b);
      for (const to of alertEmails) {
        await mail(
          to,
          `Payment dispute alert — Order ${order.order_number} (${naira(order.total)})`,
          'Payment dispute / chargeback notice',
          `<p>A payment dispute update has been logged for <b>${esc(b.name)}</b>.</p>
          ${emailKeyValueTable(
            [
              ['Order Number', String(order.order_number)],
              ['Customer', String(order.customer_name || 'Customer')],
              ['Disputed Amount', naira(order.total)],
              ['Dispute Status', status.toUpperCase()],
            ],
            esc
          )}
          ${emailCallout(`<b>Details:</b> ${esc(reason)}`, 'red')}`,
          'payment_dispute',
          { badge: 'DISPUTE ALERT', badgeTone: 'red', cta: { label: 'Review order in dashboard', url: SITE } }
        );
      }
      return json({ disputed: true, status });
    },
  ],
  'GET /api/admin/emails': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const rows: RecordData[] = [];
      let next: string | undefined;
      do {
        const page = await safeList('email_outbox', { limit: PAGE, nextToken: next });
        rows.push(...page.items);
        next = page.nextToken;
      } while (next && rows.length < 150);
      rows.sort((x, y) => String(y.createdAt || '').localeCompare(String(x.createdAt || '')));
      return json({ emails: rows.slice(0, 60) });
    },
  ],
  'GET /api/admin/support-tickets': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const rows: RecordData[] = [];
      let next: string | undefined;
      do {
        const page = await safeList('support_tickets', { limit: PAGE, nextToken: next });
        rows.push(...page.items);
        next = page.nextToken;
      } while (next && rows.length < 250);
      rows.sort((x, y) => String(y.created_at || '').localeCompare(String(x.created_at || '')));
      return json({ tickets: rows });
    },
  ],
  'PATCH /api/admin/support-tickets/:id': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const [ticket] = await rawDb.get<RecordData>('support_tickets', [ctx.params.id]);
      if (!ticket) return error('Support ticket not found.', 404);
      const input = (ctx.body || {}) as RecordData;
      const status = input.status !== undefined ? clean(input.status, 30) : String(ticket.status || 'Open');
      if (!TICKET_STATUSES.includes(status))
        return error('Choose a valid ticket status.', 400);
      const adminReply = input.adminReply !== undefined ? clean(input.adminReply, 2000) : String(ticket.adminReply || '');
      const next = {
        ...ticket,
        status,
        adminReply,
        updatedAt: nowIso(),
      };
      delete (next as RecordData).id;
      const [ok] = await rawDb.update('support_tickets', [{ id: ctx.params.id, record: next }]);
      if (!ok) return error('Could not update support ticket.', 500);
      if (input.adminReply && adminReply && validEmail(String(ticket.email || ''))) {
        await mail(
          String(ticket.email),
          `Reply on ticket ${ticket.ticketNumber}: ${ticket.subject}`,
          `Update on ticket ${ticket.ticketNumber}`,
          `<p>Hello <b>${esc(ticket.name)}</b>, our support team replied to your ticket <b>${esc(ticket.ticketNumber)}</b>:</p>
          ${emailCallout(esc(adminReply), 'green')}
          ${emailKeyValueTable(
            [
              ['Ticket Number', String(ticket.ticketNumber)],
              ['Subject', String(ticket.subject)],
              ['Status', status],
            ],
            esc
          )}`,
          'support_ticket_reply',
          { badge: status.toUpperCase(), badgeTone: 'emerald', brandTitle: 'AMF Support' }
        ).catch(() => null);
      }
      return json({ id: ctx.params.id, ...next });
    },
  ],
  'GET /api/admin/manual-payments': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const rows: RecordData[] = [];
      let next: string | undefined;
      do {
        const page = await safeList('manual_plan_payments', { limit: PAGE, nextToken: next });
        rows.push(...page.items);
        next = page.nextToken;
      } while (next && rows.length < 200);
      rows.sort((x, y) => String(y.createdAt || '').localeCompare(String(x.createdAt || '')));
      return json({ payments: rows });
    },
  ],
  'POST /api/admin/manual-payments/:id/decision': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const input = (ctx.body || {}) as RecordData;
      const decision = clean(input.decision, 20);
      if (!['approve', 'reject'].includes(decision))
        return error('Choose approve or reject.', 400);
      const [reqRow] = await rawDb.get<RecordData>('manual_plan_payments', [ctx.params.id]);
      if (!reqRow) return error('Manual payment request not found.', 404);
      if (reqRow.status !== 'pending_review')
        return error('This manual payment has already been reviewed.', 400);
      const business = await getById(String(reqRow.businessId));
      if (!business) return error('Business not found.', 404);
      const reason = clean(input.reason, 250);
      const nextStatus = decision === 'approve' ? 'successful' : 'rejected';
      const { id: _drop, ...reqRest } = reqRow;
      await rawDb.update('manual_plan_payments', [
        {
          id: ctx.params.id,
          record: {
            ...reqRest,
            status: nextStatus,
            reviewedAt: nowIso(),
            reviewNote: reason,
          },
        },
      ]);
      const subRows = await rowsFor('subscription_payments', business.id);
      const subRow = subRows.find(
        row => row.id === reqRow.paymentId || row.txRef === reqRow.txRef
      );
      if (subRow) {
        await db.update('subscription_payments', [
          {
            id: subRow.id,
            record: {
              ...subRow,
              status: nextStatus,
              reviewedAt: nowIso(),
              reviewNote: reason,
              completedAt: decision === 'approve' ? nowIso() : undefined,
            },
          },
        ]);
      }
      if (decision === 'approve') {
        await activateSubscription(business, {
          plan: String(reqRow.plan),
          months: Number(reqRow.months || 6),
          amount: Number(reqRow.amount || 0),
          txRef: String(reqRow.txRef || ''),
          method: 'manual_transfer',
          selectedDomain: String(reqRow.selectedDomain || subRow?.selectedDomain || ''),
          domainContact: (reqRow.domainContact || subRow?.domainContact || {}) as RecordData,
        });
      } else if (reqRow.ownerEmail) {
        await mail(
          String(reqRow.ownerEmail),
          `Manual payment update — ${reqRow.plan} plan`,
          'Manual payment not approved',
          `<p>We could not verify your bank transfer submission for the <b>${esc(reqRow.plan)}</b> plan.</p>
          ${emailKeyValueTable(
            [
              ['Plan', String(reqRow.plan)],
              ['Amount Submitted', naira(reqRow.amount)],
              ['Reference', String(reqRow.reference || reqRow.txRef)],
            ],
            esc
          )}
          ${reason ? emailCallout(`<b>Reviewer Note:</b> ${esc(reason)}`, 'amber') : ''}
          <p>Please check your transfer receipt details and submit again from Billing &amp; Plan.</p>`,
          'subscription_rejected',
          {
            badge: 'ACTION NEEDED',
            badgeTone: 'amber',
            cta: { label: 'Return to Billing & Plan', url: SITE },
          }
        );
      }
      return json({ status: nextStatus });
    },
  ],
  'GET /api/studio/status': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      return json({
        enabled: Boolean(await photoroomKey()),
        styles: STUDIO_STYLES.map(s => ({ key: s.key, label: s.label })),
        dailyLimit: STUDIO_DAILY_IMAGES,
      });
    },
  ],
  'POST /api/studio/enhance': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const key = await photoroomKey();
      if (!key)
        return error('AI Product Studio is not switched on yet. Please try again later.', 503);
      const parts = dataUrlParts(((ctx.body || {}) as RecordData).image);
      if (!parts) return error('Choose a JPG, PNG or WebP photo.', 400);
      if (parts.base64.length > 1400000)
        return error('This photo is too large. Choose one under 1 MB.', 413);
      const usage = await studioUsage(r.business);
      if (usage.used >= STUDIO_DAILY_IMAGES)
        return error(`You have used today's ${STUDIO_DAILY_IMAGES} AI photo enhancements. Try again tomorrow.`, 429);
      const jobId = randomUUID();
      const base = `studio/${keyOf(r.business.id)}/${jobId}`;
      const originalPath = `${base}/original.${extOf(parts.mime)}`;
      const [savedOriginal] = await storage.write([
        { path: originalPath, content: parts.base64, contentType: parts.mime },
      ]);
      if (!savedOriginal) return error('Could not save your original photo.', 500);
      const bytes = Buffer.from(parts.base64, 'base64');
      const variants = await Promise.all(
        STUDIO_STYLES.map(async style => {
          const out = await photoroomEdit(key, bytes, parts.mime, style);
          if (!out.ok)
            return { key: style.key, label: style.label, path: '', error: out.error };
          const path = `${base}/${style.key}.${extOf(out.type)}`;
          const [saved] = await storage.write([
            { path, content: out.base64, contentType: out.type },
          ]);
          return saved
            ? { key: style.key, label: style.label, path, error: '' }
            : { key: style.key, label: style.label, path: '', error: 'Could not save this version.' };
        })
      );
      if (!variants.some(v => v.path))
        return error(variants[0]?.error || 'The photo service could not enhance this image.', 502);
      const wanted = [originalPath, ...variants.filter(v => v.path).map(v => v.path)];
      const links = await storage.url(wanted);
      const urlOf = (path: string) => links.find(l => l.path === path)?.url || '';
      if (usage.row)
        await db.update('studio_usage', [
          { id: usage.row.id, record: { businessId: r.business.id, day: usage.day, count: usage.used + 1 } },
        ]);
      else
        await db.add('studio_usage', [
          { businessId: r.business.id, day: usage.day, count: 1 },
        ]);
      return json({
        jobId,
        original: { path: originalPath, url: urlOf(originalPath) },
        variants: variants.map(v => ({
          key: v.key,
          label: v.label,
          path: v.path,
          url: v.path ? urlOf(v.path) : '',
          error: v.error,
        })),
      });
    },
  ],
  'POST /api/studio/apply': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const input = (ctx.body || {}) as RecordData;
      const path = String(input.path || '');
      const originalPath = String(input.originalPath || '');
      if (!studioPathOk(path, r.business) || !studioPathOk(originalPath, r.business))
        return error('That image does not belong to your store.', 403);
      const [file] = await storage.read([path]);
      if (!file || !file.content)
        return error('That image could not be found. Please make it again.', 404);
      const image = `data:${mimeOfPath(path)};base64,${file.content}`;
      if (image.length > 230000)
        return error('This version is too large to save. Choose another or use a smaller photo.', 413);
      const studio = { originalPath, choice: clean(input.choice, 20) || 'original' };
      const productId = clean(input.productId, 200);
      if (!productId) return json({ image, studio });
      const product = await find('products', 'id', productId);
      if (!product || product.businessId !== r.business.id)
        return error('Product not found.', 404);
      const { id, ...record } = product;
      const next = { ...record, image, studio };
      const [ok] = await db.update('products', [{ id, record: next }]);
      return ok
        ? json({ image, studio, product: { ...next, id } })
        : error('Could not save the photo to this product.', 500);
    },
  ],
  'POST /api/studio/restore': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const product = await find('products', 'id', clean(((ctx.body || {}) as RecordData).productId, 200));
      if (!product || product.businessId !== r.business.id)
        return error('Product not found.', 404);
      const originalPath = String(product.studio?.originalPath || '');
      if (!studioPathOk(originalPath, r.business))
        return error('This product has no saved original photo.', 404);
      const [file] = await storage.read([originalPath]);
      if (!file || !file.content)
        return error('The original photo could not be found.', 404);
      const image = `data:${mimeOfPath(originalPath)};base64,${file.content}`;
      if (image.length > 230000)
        return error('The original photo is too large to restore here.', 413);
      const studio = { originalPath, choice: 'original' };
      const { id, ...record } = product;
      const next = { ...record, image, studio };
      const [ok] = await db.update('products', [{ id, record: next }]);
      return ok
        ? json({ image, studio, product: { ...next, id } })
        : error('Could not restore the photo.', 500);
    },
  ],
  'POST /api/admin/reset-batch': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      if (clean(((ctx.body || {}) as RecordData).confirm, 20) !== 'RESET ALL')
        return error('Type RESET ALL to confirm.', 400);
      const wipeRows = async (name: string, business: RecordData) => {
        const rows = await rowsFor(name, business.id);
        if (rows.length)
          await db.delete(
            name,
            rows.map(row => row.id)
          );
      };
      const wipeBusiness = async (entry: RecordData) => {
        const b = await getById(String(entry.businessId));
        if (b) {
          for (const name of [
            'products',
            'orders',
            'delivery',
            'promos',
            'subscribers',
            'notifications',
            'payment_settings',
            'subscription_payments',
            'push_links',
            'studio_usage',
          ])
            await wipeRows(name, b);
          const links = await rowsFor('staff_links', b.id);
          for (const link of links) {
            const staff = await find('users', 'userKey', String(link.userKey));
            if (staff) await db.delete('users', [staff.id]);
          }
          if (links.length)
            await db.delete(
              'staff_links',
              links.map(link => link.id)
            );
          if (b.customDomain) {
            const shard = `dm_${hash(String(b.customDomain))}`;
            const pointer = await safeList(shard, { limit: 5 });
            if (pointer.items.length)
              await rawDb.delete(
                shard,
                pointer.items.map(item => item.id)
              );
          }
          const owner = await userById(String(b.ownerId));
          if (owner) await db.delete('users', [owner.id]);
          await db.delete('businesses', [b.id]);
        }
        await rawDb.delete('registry', [entry.id]);
      };
      const entries: RecordData[] = [];
      let next: string | undefined;
      do {
        const page = await safeList('registry', { limit: PAGE, nextToken: next });
        entries.push(...page.items);
        next = page.nextToken;
      } while (next && entries.length < 300);
      const mine = String(a.user.email || '').toLowerCase();
      const others = entries.filter(
        e => String(e.ownerEmail || '').toLowerCase() !== mine
      );
      if (others.length) {
        const batch = others.slice(0, 8);
        for (const entry of batch) {
          try {
            await wipeBusiness(entry);
          } catch (e: any) {
            console.error('MILE_RESET_ERROR', String(e?.stack || e));
          }
        }
        return json({ done: false, remaining: others.length - batch.length });
      }
      for (const entry of entries) {
        try {
          await wipeBusiness(entry);
        } catch (e: any) {
          console.error('MILE_RESET_ERROR', String(e?.stack || e));
        }
      }
      for (const tbl of ['domain_requests', 'domain_orders']) {
        let more: string | undefined;
        do {
          const page = await safeList(tbl, { limit: PAGE, nextToken: more });
          if (page.items.length)
            await rawDb.delete(
              tbl,
              page.items.map(item => item.id)
            );
          more = page.items.length ? undefined : page.nextToken;
        } while (more);
      }
      const me = await userById(String(a.user.id));
      if (me) await db.delete('users', [me.id]);
      return json({ done: true, remaining: 0 });
    },
  ],
  'PUT /api/business/slug': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const slug = clean(((ctx.body || {}) as RecordData).slug, 40).toLowerCase();
      if (
        slug.length < 3 ||
        slug.length > 35 ||
        slug.startsWith('-') ||
        slug.endsWith('-') ||
        !slug.split('').every(c => (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c === '-')
      )
        return error('Use 3 to 35 letters, numbers or hyphens.', 400);
      const found = await find('businesses', 'slug', slug);
      if (found && found.id !== r.business.id)
        return error('That store link is already in use. Choose another.', 409);
      const { id, ...record } = r.business;
      const [ok] = await db.update('businesses', [
        { id, record: { ...record, slug, released: false } },
      ]);
      return ok ? json({ slug }) : error('Could not save the store link.', 500);
    },
  ],
  'POST /api/auth/verify-email/send': [
    async ctx => {
      const session = await sessionUser(ctx);
      if (!session) return error('Please sign in first.', 401);
      const user = await userById(session.userId);
      if (!user) return error('Account not found.', 404);
      if (user.emailVerified) return json({ verified: true });
      if (!(await emailReady()))
        return error('Email is not set up yet. Please try again later.', 503);
      const code = await issueCode(String(user.email), 'verify');
      const sent = await mail(
        String(user.email),
        'Your AMF for Business verification code',
        'Verify your email address',
        `<p>Enter the 6-digit security code below in AMF for Business to confirm your email address and unlock your dashboard.</p>
        ${codeBox(code, 'This code expires in 15 minutes.')}
        ${emailCallout('Never share this verification code with anyone. If you did not create an AMF account, you can safely ignore this email.', 'slate')}`,
        'verify_email',
        { badge: 'VERIFICATION', badgeTone: 'emerald', subtitle: 'One step left to access your store dashboard' }
      );
      return sent ? json({ sent: true }) : error('We could not send the email. Please try again.', 502);
    },
  ],
  'POST /api/auth/verify-email/confirm': [
    async ctx => {
      const session = await sessionUser(ctx);
      if (!session) return error('Please sign in first.', 401);
      const user = await userById(session.userId);
      if (!user) return error('Account not found.', 404);
      const code = clean(((ctx.body || {}) as RecordData).code, 12);
      if (!(await checkCode(String(user.email), 'verify', code)))
        return error('That code is not correct or has expired.', 400);
      const { id, ...record } = user;
      await db.update('users', [{ id, record: { ...record, emailVerified: true } }]);
      return json({ verified: true });
    },
  ],
  'POST /api/auth/forgot': [
    async ctx => {
      const email = clean(((ctx.body || {}) as RecordData).email, 120).toLowerCase();
      if (!(await emailReady()))
        return error('Password reset by email is not available yet.', 503);
      const user = email ? await find('users', 'email', email) : undefined;
      if (user) {
        const code = await issueCode(email, 'reset');
        await mail(
          email,
          'Your AMF password reset code',
          'Reset your password',
          `<p>Use this one-time code to choose a new password for your AMF for Business account.</p>
          ${codeBox(code, 'Expires in 15 minutes.')}
          ${emailCallout('If you did not request a password reset, please ignore this email — your account remains secure.', 'amber')}`,
          'forgot_password',
          { badge: 'PASSWORD RESET', badgeTone: 'amber' }
        );
      }
      return json({ sent: true });
    },
  ],
  'POST /api/auth/reset': [
    async ctx => {
      const input = (ctx.body || {}) as RecordData;
      const email = clean(input.email, 120).toLowerCase();
      const password = String(input.password || '');
      if (password.length < 6)
        return error('Choose a password of at least 6 characters.', 400);
      const user = email ? await find('users', 'email', email) : undefined;
      if (!user || !(await checkCode(email, 'reset', clean(input.code, 12))))
        return error('That code is not correct or has expired.', 400);
      const { id, ...record } = user;
      await db.update('users', [{ id, record: { ...record, passwordHash: hash(password) } }]);
      await mail(
        email,
        'Your AMF password was changed',
        'Password updated',
        `<p>The password for your AMF for Business account (<b>${esc(email)}</b>) was just changed.</p>
        ${emailCallout('If you did not make this change, reset your password immediately and contact AMF support.', 'red')}`,
        'account_security_alert',
        { badge: 'SECURITY ALERT', badgeTone: 'red', cta: { label: 'Open AMF for Business', url: SITE } }
      );
      return json({ reset: true });
    },
  ],
  'POST /api/auth/change-email/request': [
    async ctx => {
      const session = await sessionUser(ctx);
      if (!session) return error('Please sign in first.', 401);
      const user = await userById(session.userId);
      if (!user) return error('Account not found.', 404);
      const input = (ctx.body || {}) as RecordData;
      const newEmail = clean(input.newEmail, 120).toLowerCase();
      const currentPassword = String(input.password || '');
      if (!validEmail(newEmail)) return error('Enter a valid new email address.', 400);
      if (newEmail === String(user.email || '').toLowerCase())
        return error('Your account already uses that email address.', 400);
      if (user.passwordHash !== hash(currentPassword))
        return error('Your current password is incorrect.', 403);
      if (await find('users', 'email', newEmail))
        return error('Another account already uses that email address.', 409);
      const code = await issueCode(newEmail, `chg_${user.userKey}`);
      await mail(
        newEmail,
        'Confirm your new AMF email address',
        'Verify your new email address',
        `<p>Enter this 6-digit confirmation code in AMF for Business to switch your account email to <b>${esc(newEmail)}</b>.</p>
        ${codeBox(code, 'This security code expires in 15 minutes.')}`,
        'email_change_verify',
        { badge: 'EMAIL CHANGE', badgeTone: 'emerald' }
      );
      if (user.email) {
        await mail(
          String(user.email),
          'Security alert: email change requested on AMF',
          'Email address change requested',
          `<p>A request was made to change your AMF for Business login email from <b>${esc(user.email)}</b> to <b>${esc(newEmail)}</b>.</p>
          ${emailCallout('If you did not initiate this request, sign in and change your password immediately.', 'amber')}`,
          'account_security_alert',
          { badge: 'SECURITY ALERT', badgeTone: 'amber' }
        );
      }
      return json({ sent: true, newEmail });
    },
  ],
  'POST /api/auth/change-email/confirm': [
    async ctx => {
      const session = await sessionUser(ctx);
      if (!session) return error('Please sign in first.', 401);
      const user = await userById(session.userId);
      if (!user) return error('Account not found.', 404);
      const input = (ctx.body || {}) as RecordData;
      const newEmail = clean(input.newEmail, 120).toLowerCase();
      const code = clean(input.code, 12);
      if (!validEmail(newEmail) || !(await checkCode(newEmail, `chg_${user.userKey}`, code)))
        return error('That verification code is invalid or has expired.', 400);
      const oldEmail = String(user.email || '').toLowerCase();
      await dropIndex(`ue_${hash(oldEmail)}`);
      const { id, ...record } = user;
      await db.update('users', [
        { id, record: { ...record, email: newEmail, emailVerified: true } },
      ]);
      const b = await businessFor(String(user.userKey || user.id));
      if (b) {
        const reg = (await safeList('registry', { limit: 200 })).items.find(
          r => String(r.businessId) === String(b.id)
        );
        if (reg?.id) {
          const { id: _rid, ...rRec } = reg;
          await rawDb.update('registry', [{ id: String(reg.id), record: { ...rRec, ownerEmail: newEmail } }]);
        }
      }
      for (const recipient of [oldEmail, newEmail].filter(validEmail)) {
        await mail(
          recipient,
          'Email address updated — AMF for Business',
          'Email address changed',
          `<p>Your AMF for Business account login email has been updated.</p>
          ${emailKeyValueTable(
            [
              ['Previous Email', oldEmail],
              ['New Email', newEmail],
              ['Updated At', new Date().toLocaleString('en-NG')],
            ],
            esc
          )}`,
          'email_changed',
          { badge: 'EMAIL UPDATED', badgeTone: 'emerald', cta: { label: 'Open dashboard', url: SITE } }
        );
      }
      return json({ updated: true, email: newEmail });
    },
  ],
  'POST /api/push/link': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const platformUser = await auth.getUser(ctx.event);
      if (!platformUser)
        return error('Sign in for phone alerts first, then try again.', 401);
      const links = await rowsFor('push_links', r.business.id);
      if (!links.some(row => row.userId === platformUser.userId))
        await db.add('push_links', [
          { businessId: r.business.id, userId: platformUser.userId },
        ]);
      await notifications.send({
        userIds: [platformUser.userId],
        notification: {
          title: 'AMF phone alerts are on',
          body: 'You will get a message here when a customer orders.',
          url: '/',
        },
      });
      return json({ linked: true });
    },
  ],
  'GET /api/domains/search': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const b = r.business;
      const rawQ = clean(ctx.query?.q || ctx.query?.name || b.slug || b.name, 100)
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .split('/')[0]
        .replace(/^www\./i, '');
      const catalog = await getDomainTlds();
      const matchedTld = tldOfDomain(rawQ, catalog);
      const rawSld = matchedTld ? rawQ.slice(0, -matchedTld.tld.length) : rawQ.split('.')[0];
      const sld = rawSld
        .split('')
        .map(c => ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') ? c : '-'))
        .join('')
        .split('-')
        .filter(Boolean)
        .join('')
        .slice(0, 45);
      if (sld.length < 2)
        return error('Enter a domain name with at least 2 characters.', 400);

      const orderedTlds = matchedTld
        ? [matchedTld, ...catalog.filter(t => t.tld !== matchedTld.tld)]
        : catalog;

      const cfg = await getWhoGoHostConfig();
      const hasResellerCreds = Boolean(cfg.email && cfg.apiKey);
      let liveMap = new Map<string, { available: boolean; statusText: string }>();
      let liveLookupError = '';

      if (hasResellerCreds) {
        const lookup = await lookupDomains(
          cfg,
          sld,
          orderedTlds.map(t => t.tld)
        );
        if (lookup.ok) {
          for (const item of lookup.results) {
            liveMap.set(item.domain, {
              available: item.available,
              statusText: item.statusText,
            });
          }
        } else {
          liveLookupError = lookup.error || 'Live WhoGoHost lookup temporarily unavailable';
        }
      }

      const myDom = normalizeDomainName(b.customDomain);
      const results = await Promise.all(
        orderedTlds.map(async t => {
          const domain = `${sld}${t.tld}`;
          const ownedByMe = Boolean(myDom && myDom === domain);
          const takenLocally = !ownedByMe && (await domainReservedLocally(domain, b.id));
          const liveItem = liveMap.get(domain);

          let available = !takenLocally && !ownedByMe;
          let statusText = ownedByMe
            ? 'Your active domain'
            : takenLocally
              ? 'Registered on AMF'
              : cfg.sandbox || !hasResellerCreds
                ? 'Available (Sandbox)'
                : 'Available';
          let source: 'whogohost' | 'local' = 'local';

          if (!takenLocally && !ownedByMe && liveItem) {
            available = liveItem.available;
            statusText = liveItem.available ? 'Available' : 'Already taken';
            source = 'whogohost';
          }

          return {
            domain,
            tld: t.tld,
            priceNgn: t.priceNgn,
            renewNgn: t.renewNgn,
            popular: Boolean(t.popular),
            available,
            ownedByMe,
            statusText,
            source,
          };
        })
      );

      return json({
        query: sld,
        exactDomain: matchedTld ? `${sld}${matchedTld.tld}` : '',
        resellerConfigured: hasResellerCreds,
        sandbox: cfg.sandbox,
        liveLookupError,
        dnsTarget: {
          cname: cfg.dnsCname || 'amfforbusiness.ng',
          ip: cfg.dnsIp || '',
          nameservers: cfg.nameservers,
        },
        flutterwaveConfigured: Boolean(await flutterwaveSecret()),
        bank: await platformBankDetails(),
        results,
      });
    },
  ],
  'GET /api/domains/suggest': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const b = r.business;
      const label = (value: string) =>
        value
          .toLowerCase()
          .split('')
          .map(c => ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') ? c : '-'))
          .join('')
          .split('-')
          .filter(Boolean)
          .join('-')
          .slice(0, 40);
      const base = label(clean(ctx.query?.name, 80) || String(b.name));
      if (base.length < 3) return error('Enter a business name with at least 3 letters.', 400);
      const variants = Array.from(
        new Set([base, base + '-store', base + '-shop', base + '-online', base + '-ng'])
      );
      const catalog = await getDomainTlds();
      const tldPrice = (tld: string) =>
        catalog.find(t => t.tld === tld)?.priceNgn || 6500;
      const out: Array<{ domain: string; available: boolean; priceNgn: number }> = [];
      for (const v of variants) {
        for (const tld of ['.com.ng', '.name.ng']) {
          const domain = v + tld;
          const taken = await domainReservedLocally(domain, b.id);
          out.push({ domain, available: !taken, priceNgn: tldPrice(tld) });
        }
      }
      return json({ suggestions: out.slice(0, 12) });
    },
  ],
  'GET /api/domains/mine': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const page = await safeList('domain_requests', { limit: PAGE });
      const mine = page.items
        .filter(row => row.businessId === r.business.id)
        .sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)));
      const orders = (await listAllDomainOrders(300)).filter(
        o => o.businessId === r.business.id
      );
      const cfg = await getWhoGoHostConfig();
      const tlds = await getDomainTlds();
      return json({
        customDomain: r.business.customDomain || '',
        domainExpiresAt: r.business.domainExpiresAt || null,
        domainProvider: r.business.domainProvider || '',
        domainOrderId: r.business.domainOrderId || '',
        domainNameservers: Array.isArray(r.business.domainNameservers) && r.business.domainNameservers.length
          ? r.business.domainNameservers
          : cfg.nameservers,
        dnsTarget: {
          cname: cfg.dnsCname || 'amfforbusiness.ng',
          ip: cfg.dnsIp || '',
          nameservers: cfg.nameservers,
        },
        resellerConfigured: Boolean(cfg.email && cfg.apiKey),
        sandbox: cfg.sandbox,
        flutterwaveConfigured: Boolean(await flutterwaveSecret()),
        bank: await platformBankDetails(),
        tlds,
        orders,
        request: mine[0] || null,
      });
    },
  ],
  'POST /api/domains/checkout': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const b = r.business;
      const input = (ctx.body || {}) as RecordData;
      const domain = normalizeDomainName(input.domain);
      if (!isAllowedMerchantDomain(domain))
        return error('Only .com.ng and .name.ng domains are available for merchant stores.', 400);

      const catalog = await getDomainTlds();
      const tldInfo = tldOfDomain(domain, catalog);
      if (!tldInfo)
        return error('That domain extension is not supported in our WhoGoHost reseller catalog.', 400);

      if (await domainReservedLocally(domain, b.id))
        return error('That domain is already registered or reserved by another store.', 409);

      const cfg = await getWhoGoHostConfig();
      if (cfg.email && cfg.apiKey) {
        const sld = domain.slice(0, -tldInfo.tld.length);
        const lookup = await lookupDomains(cfg, sld, [tldInfo.tld]);
        const match = lookup.results.find(item => item.domain === domain);
        if (lookup.ok && match && !match.available) {
          return error(`${domain} is no longer available on WhoGoHost. Choose another name.`, 409);
        }
      }

      const secret = await flutterwaveSecret();
      if (!secret)
        return error(
          'Flutterwave billing key is not configured in .env yet. Use Bank Transfer (Manual) or configure FLUTTERWAVE_SECRET_KEY.',
          503
        );

      const years = [1, 2, 3].includes(Number(input.years)) ? Number(input.years) : 1;
      const amount =
        years === 1
          ? tldInfo.priceNgn
          : tldInfo.priceNgn + (years - 1) * (tldInfo.renewNgn || tldInfo.priceNgn);
      const owner = await userById(String(b.ownerId));
      const contact = buildDomainContact((input.contact || {}) as RecordData, b, owner);
      if (!validEmail(contact.email))
        return error('Enter a valid registrant email address for domain ownership.', 400);

      const txRef = `dom-${b.id}-${Date.now()}-${randomUUID().slice(0, 6)}`;
      const [orderId] = await rawDb.add('domain_orders', [
        {
          businessId: b.id,
          businessKey: b.businessKey,
          businessName: b.name,
          slug: b.slug,
          ownerEmail: owner?.email || contact.email,
          domain,
          tld: tldInfo.tld,
          years,
          amount,
          currency: 'NGN',
          method: 'flutterwave',
          txRef,
          contact,
          status: 'pending',
          registrar: 'whogohost',
          createdAt: nowIso(),
          updatedAt: nowIso(),
        },
      ]);

      const returnUrl = returnBase(input.returnUrl) || SITE;
      try {
        const response = await fetch('https://api.flutterwave.com/v3/payments', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secret}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            tx_ref: txRef,
            amount,
            currency: 'NGN',
            redirect_url: `${returnUrl}?domain_checkout=return&domain_order=${encodeURIComponent(String(orderId))}`,
            customer: {
              email: contact.email,
              name: contact.fullname || b.name,
              phonenumber: contact.phonenumber,
            },
            customizations: {
              title: `Domain registration — ${domain}`,
              description: `${years}-year custom domain via WhoGoHost Reseller`,
            },
            meta: {
              businessId: b.id,
              domainOrderId: orderId,
              domain,
              type: 'amf_domain_purchase',
            },
          }),
        });
        const output = (await response.json()) as RecordData;
        if (!response.ok || output.status !== 'success' || !output.data?.link)
          return error(output.message || 'Could not start Flutterwave domain checkout.', 502);
        return json({ link: output.data.link, txRef, orderId, domain, amount });
      } catch {
        return error('Could not reach Flutterwave. Please try again.', 502);
      }
    },
  ],
  'POST /api/domains/verify': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const b = r.business;
      const input = (ctx.body || {}) as RecordData;
      const txRef = clean(input.txRef, 200);
      const orderId = clean(input.orderId, 160);
      const transactionId = clean(input.transactionId, 80);

      const orders = (await listAllDomainOrders(300)).filter(o => o.businessId === b.id);
      const order = orders.find(
        o => (txRef && o.txRef === txRef) || (orderId && String(o.id) === orderId)
      );
      if (!order) return error('Domain order not found for your store.', 404);
      if (order.status === 'active') {
        return json({
          active: true,
          status: 'active',
          customDomain: b.customDomain || order.domain,
          domainExpiresAt: b.domainExpiresAt || order.expiresAt,
          registrarOrderId: order.registrarOrderId || '',
          nameservers: order.nameservers || [],
        });
      }

      const secret = await flutterwaveSecret();
      if (!secret) return error('Flutterwave billing is not configured yet.', 503);

      try {
        const verifyUrl = transactionId
          ? `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`
          : `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(String(order.txRef))}`;
        const response = await fetch(verifyUrl, {
          headers: { Authorization: `Bearer ${secret}` },
        });
        const output = (await response.json()) as RecordData;
        const tx = output.data;
        if (
          !response.ok ||
          output.status !== 'success' ||
          tx?.status !== 'successful' ||
          tx?.tx_ref !== order.txRef ||
          Number(tx?.amount) < Number(order.amount) ||
          tx?.currency !== 'NGN'
        ) {
          return error('Flutterwave could not confirm this domain payment yet.', 400);
        }

        const resolvedId = String(tx?.id || transactionId || '');
        const { id: oid, ...oRest } = order;
        const paidOrder = {
          ...oRest,
          id: oid,
          status: 'paid',
          transactionId: resolvedId,
          paidAt: nowIso(),
          updatedAt: nowIso(),
        };
        await rawDb.update('domain_orders', [
          {
            id: String(oid),
            record: {
              ...oRest,
              status: 'paid',
              transactionId: resolvedId,
              paidAt: paidOrder.paidAt,
              updatedAt: paidOrder.updatedAt,
            },
          },
        ]);

        const owner = await userById(String(b.ownerId));
        const prov = await provisionPaidDomain(b, paidOrder, owner);
        return json({
          active: Boolean(prov.ok),
          status: prov.ok ? 'active' : 'paid_pending_registrar',
          customDomain: prov.ok ? prov.customDomain : '',
          domainExpiresAt: prov.domainExpiresAt || null,
          registrarOrderId: prov.registrarOrderId || '',
          nameservers: prov.nameservers || [],
          registrarMode: prov.registrarMode || 'sandbox',
          pendingRegistrar: Boolean(prov.pendingRegistrar),
          error: prov.error || '',
        });
      } catch {
        return error('Could not verify your Flutterwave domain payment. Please try again.', 502);
      }
    },
  ],
  'POST /api/domains/manual': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const b = r.business;
      const input = (ctx.body || {}) as RecordData;
      const domain = normalizeDomainName(input.domain);
      if (!isAllowedMerchantDomain(domain))
        return error('Only .com.ng and .name.ng domains are available for merchant stores.', 400);
      const catalog = await getDomainTlds();
      const tldInfo = tldOfDomain(domain, catalog);
      if (!tldInfo)
        return error('That domain extension is not supported.', 400);
      if (await domainReservedLocally(domain, b.id))
        return error('That domain is already reserved or registered on AMF.', 409);

      const senderName = clean(input.senderName, 120);
      const reference = clean(input.reference, 120);
      const note = clean(input.note, 250);
      if (!senderName || !reference)
        return error('Enter the sender account name and transfer reference.', 400);

      const years = [1, 2, 3].includes(Number(input.years)) ? Number(input.years) : 1;
      const amount =
        years === 1
          ? tldInfo.priceNgn
          : tldInfo.priceNgn + (years - 1) * (tldInfo.renewNgn || tldInfo.priceNgn);
      const owner = await userById(String(b.ownerId));
      const contact = buildDomainContact((input.contact || {}) as RecordData, b, owner);
      const txRef = `dom-man-${b.id}-${Date.now()}-${randomUUID().slice(0, 6)}`;

      const [orderId] = await rawDb.add('domain_orders', [
        {
          businessId: b.id,
          businessKey: b.businessKey,
          businessName: b.name,
          slug: b.slug,
          ownerEmail: owner?.email || contact.email,
          domain,
          tld: tldInfo.tld,
          years,
          amount,
          currency: 'NGN',
          method: 'manual_transfer',
          senderName,
          reference,
          note,
          txRef,
          contact,
          status: 'pending_review',
          registrar: 'whogohost',
          createdAt: nowIso(),
          updatedAt: nowIso(),
        },
      ]);

      if (owner?.email) {
        await mail(
          String(owner.email),
          `Domain bank transfer received — ${domain}`,
          'Domain transfer submitted for review',
          `<p>We received your manual bank transfer details to buy <b>${esc(domain)}</b> via WhoGoHost Reseller.</p>
          ${emailKeyValueTable(
            [
              ['Domain', domain],
              ['Duration', `${years} year(s)`],
              ['Amount', naira(amount)],
              ['Sender Name', senderName],
              ['Reference', reference],
              ['Status', 'Pending Admin Approval'],
            ],
            esc
          )}
          ${emailCallout('Once an AMF administrator confirms your transfer, your domain will be registered automatically on WhoGoHost and linked to your store.', 'amber')}`,
          'domain_request',
          { badge: 'PENDING REVIEW', badgeTone: 'amber' }
        );
      }

      return json({ submitted: true, orderId, txRef, domain, amount, status: 'pending_review' }, 201);
    },
  ],
  'POST /api/domains/request': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const b = r.business;
      if (!paymentIsActive(b) || (PLAN_LEVEL[String(b.plan || 'Starter')] ?? 0) < 1)
        return error('Free included domain requests require an active Business or Pro plan, or purchase a custom domain directly.', 402);
      const domain = clean(((ctx.body || {}) as RecordData).domain, 80).toLowerCase();
      if (!(domain.endsWith('.com.ng') || domain.endsWith('.name.ng')))
        return error('AMF included domains are .com.ng and .name.ng only. Buy any other TLD above.', 400);
      const name = domain.slice(0, domain.indexOf('.'));
      if (name.length < 3 || name.startsWith('-') || name.endsWith('-') || !name.split('').every(c => (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c === '-'))
        return error('Use letters, numbers and hyphens only, at least 3 characters.', 400);
      if (await domainReservedLocally(domain, b.id))
        return error('That domain was already requested or registered. Choose another.', 409);
      const owner = await userById(String(b.ownerId));
      await rawDb.add('domain_requests', [
        {
          businessId: b.id,
          businessName: b.name,
          ownerEmail: owner?.email || '',
          domain,
          status: 'requested',
          createdAt: nowIso(),
        },
      ]);
      if (owner?.email)
        await mail(
          String(owner.email),
          `We received your domain request: ${domain}`,
          'Domain request received',
          `<p>We received your custom domain connection request and our team is setting it up.</p>
          ${emailKeyValueTable([['Requested Domain', String(domain)], ['Status', 'Pending Setup']], esc)}`,
          'domain_request',
          { badge: 'DOMAIN REQUEST', badgeTone: 'slate' }
        );
      return json({ requested: true, domain });
    },
  ],
  'GET /api/admin/whogohost': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const cfg = await getWhoGoHostConfig();
      const cf = await getCloudflareConfig();
      const tlds = await getDomainTlds();
      const orders = await listAllDomainOrders(300);
      return json({
        config: {
          apiUrl: cfg.apiUrl,
          email: cfg.email,
          apiKeySet: Boolean(cfg.apiKey),
          apiKeyHint: cfg.apiKey ? cfg.apiKey.slice(-4) : '',
          nameservers: cfg.nameservers,
          sandbox: cfg.sandbox,
          dnsCname: cfg.dnsCname || '',
          dnsIp: cfg.dnsIp || '',
        },
        cloudflare: {
          configured: Boolean(cf.apiToken && cf.accountId),
          workerName: cf.workerName,
          originHost: cf.originHost,
        },
        tlds,
        orders,
      });
    },
  ],
  'POST /api/admin/cloudflare/setup': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const cf = await getCloudflareConfig();
      if (!cf.apiToken || !cf.accountId) {
        return error(
          'Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in Render Environment Variables first.',
          400
        );
      }
      const out = await ensureCloudflareWorker({
        apiToken: cf.apiToken,
        accountId: cf.accountId,
        workerName: cf.workerName,
        originHost: cf.originHost,
      });
      return out.ok
        ? json({ ok: true, workerName: out.workerName, originHost: cf.originHost })
        : error(out.error || 'Could not deploy Worker to Cloudflare.', 502);
    },
  ],
  'PUT /api/admin/whogohost': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const input = (ctx.body || {}) as RecordData;
      const savedCfg = await saveWhoGoHostConfig({
        apiUrl: input.apiUrl,
        email: input.email,
        apiKey: input.apiKey,
        ns1: Array.isArray(input.nameservers) ? input.nameservers[0] : input.ns1,
        ns2: Array.isArray(input.nameservers) ? input.nameservers[1] : input.ns2,
        sandbox: typeof input.sandbox === 'boolean' ? input.sandbox : undefined,
        dnsCname: input.dnsCname,
        dnsIp: input.dnsIp,
      });
      let savedTlds = await getDomainTlds();
      if (Array.isArray(input.tlds) && input.tlds.length) {
        const cleaned = (input.tlds as RecordData[])
          .map(t => ({
            tld: String(t.tld || '').trim().toLowerCase().startsWith('.')
              ? String(t.tld || '').trim().toLowerCase()
              : `.${String(t.tld || '').trim().toLowerCase()}`,
            priceNgn: Math.max(500, Math.round(Number(t.priceNgn || 0))),
            renewNgn: Math.max(500, Math.round(Number(t.renewNgn || t.priceNgn || 0))),
            popular: Boolean(t.popular),
          }))
          .filter(t => t.tld.length > 2 && Number.isFinite(t.priceNgn));
        if (cleaned.length) savedTlds = await saveDomainTlds(cleaned);
      }
      return json({
        config: {
          apiUrl: savedCfg.apiUrl,
          email: savedCfg.email,
          apiKeySet: Boolean(savedCfg.apiKey),
          apiKeyHint: savedCfg.apiKey ? savedCfg.apiKey.slice(-4) : '',
          nameservers: savedCfg.nameservers,
          sandbox: savedCfg.sandbox,
          dnsCname: savedCfg.dnsCname || '',
          dnsIp: savedCfg.dnsIp || '',
        },
        tlds: savedTlds,
      });
    },
  ],
  'POST /api/admin/whogohost/test': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const input = (ctx.body || {}) as RecordData;
      const current = await getWhoGoHostConfig();
      const testCfg: WhoGoHostConfig = {
        ...current,
        apiUrl: clean(input.apiUrl, 240) || current.apiUrl,
        email: clean(input.email, 140) || current.email,
        apiKey: clean(input.apiKey, 240) || current.apiKey,
      };
      const out = await testWhoGoHostConnection(testCfg);
      return out.ok
        ? json({ ok: true, checkedCount: out.checkedCount })
        : error(out.error || 'WhoGoHost connection failed.', 400);
    },
  ],
  'POST /api/admin/domain-orders/:id/action': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const input = (ctx.body || {}) as RecordData;
      const action = clean(input.action, 24);
      if (!['approve', 'provision', 'link', 'sync', 'reject', 'renew'].includes(action))
        return error('Choose approve, provision, link, sync, reject, or renew.', 400);

      const [order] = await rawDb.get<RecordData>('domain_orders', [ctx.params.id]);
      if (!order) return error('Domain order not found.', 404);
      const b = await getById(String(order.businessId));
      if (!b) return error('Business not found.', 404);
      const owner = await userById(String(b.ownerId));

      if (action === 'reject') {
        const reason = clean(input.reason, 250);
        const { id: _d, ...rest } = order;
        await rawDb.update('domain_orders', [
          {
            id: ctx.params.id,
            record: {
              ...rest,
              status: 'rejected',
              reviewNote: reason,
              reviewedBy: a.user.email,
              updatedAt: nowIso(),
            },
          },
        ]);
        if (order.ownerEmail || owner?.email) {
          await mail(
            String(order.ownerEmail || owner?.email),
            `Domain order update — ${order.domain}`,
            'Domain bank transfer not approved',
            `<p>We could not verify your payment for <b>${esc(order.domain)}</b>.</p>
            ${reason ? emailCallout(`<b>Reviewer Note:</b> ${esc(reason)}`, 'amber') : ''}
            <p>Please check your transfer details and submit again from your dashboard.</p>`,
            'domain_status',
            { badge: 'ACTION NEEDED', badgeTone: 'amber' }
          );
        }
        return json({ status: 'rejected' });
      }

      if (action === 'renew') {
        const cfg = await getWhoGoHostConfig();
        if (!cfg.sandbox && cfg.email && cfg.apiKey) {
          const ren = await renewDomain(cfg, String(order.domain), 1);
          if (!ren.ok) return error(ren.error || 'Could not renew domain on WhoGoHost.', 502);
        }
        const curExp = b.domainExpiresAt ? new Date(String(b.domainExpiresAt)) : new Date();
        const base = curExp.getTime() > Date.now() ? curExp : new Date();
        base.setFullYear(base.getFullYear() + 1);
        const { id: bid, ...brec } = b;
        await db.update('businesses', [
          { id: bid, record: { ...brec, domainExpiresAt: base.toISOString() } },
        ]);
        const { id: _d, ...rest } = order;
        await rawDb.update('domain_orders', [
          { id: ctx.params.id, record: { ...rest, expiresAt: base.toISOString(), updatedAt: nowIso() } },
        ]);
        return json({ status: 'active', expiresAt: base.toISOString() });
      }

      // approve, provision, sync, or link already-registered domain
      const fullOrder = { ...order, id: ctx.params.id };
      const prov = await provisionPaidDomain(b, fullOrder, owner, {
        skipRegister: action === 'link' || action === 'sync',
      });
      if (!prov.ok) {
        return json({ status: 'paid_pending_registrar', error: prov.error || 'Registrar failed' }, 200);
      }
      return json({ status: 'active', ...prov });
    },
  ],
  'GET /api/admin/domains': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const rows: RecordData[] = [];
      let next: string | undefined;
      do {
        const page = await safeList('domain_requests', { limit: PAGE, nextToken: next });
        rows.push(...page.items);
        next = page.nextToken;
      } while (next && rows.length < 200);
      rows.sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)));
      return json({ requests: rows });
    },
  ],
  'POST /api/admin/domains/:id/status': [
    async ctx => {
      const a = await adminOnly(ctx);
      if (a.issue) return a.issue;
      const status = clean(((ctx.body || {}) as RecordData).status, 20);
      if (!['active', 'rejected'].includes(status)) return error('Choose active or rejected.', 400);
      const [rec] = await rawDb.get<RecordData>('domain_requests', [ctx.params.id]);
      if (!rec) return error('Request not found.', 404);
      const { id: _drop, ...rest } = rec as RecordData;
      await rawDb.update('domain_requests', [{ id: ctx.params.id, record: { ...rest, status } }]);
      const b = await getById(String(rec.businessId));
      if (b && status === 'active') {
        await activateCustomDomainForBusiness(b, String(rec.domain), { provider: 'amf_manual' });
      }
      if (rec.ownerEmail)
        await mail(
          String(rec.ownerEmail),
          status === 'active' ? `Your domain ${rec.domain} is ready` : `About your domain request ${rec.domain}`,
          status === 'active' ? 'Your custom domain is live' : 'Domain request update',
          status === 'active'
            ? `<p>Great news! Your storefront is now reachable on your custom domain.</p>
            ${emailKeyValueTable([['Custom Domain', String(rec.domain)], ['Status', 'Active']], esc)}`
            : `<p>We could not connect <b>${esc(rec.domain)}</b> at this time. Please verify the domain spelling or choose another name from Billing &amp; Plan.</p>`,
          'domain_status',
          {
            badge: status === 'active' ? 'DOMAIN ACTIVE' : 'DOMAIN UPDATE',
            badgeTone: status === 'active' ? 'emerald' : 'amber',
            cta: {
              label: status === 'active' ? 'Visit custom domain' : 'Open Storefront',
              url: status === 'active' ? `https://${String(rec.domain)}` : SITE,
            },
          }
        );
      return json({ status });
    },
  ],
  'GET /api/store-by-domain': [
    async ctx => {
      const rawHost =
        ctx.query?.host ||
        ctx.headers?.['x-forwarded-host'] ||
        ctx.headers?.host ||
        ctx.event?.headers?.['x-forwarded-host'] ||
        ctx.event?.headers?.host;
      const host = normalizeDomainName(rawHost);
      if (!host) return error('Missing host.', 400);
      const pointer = await firstOf(`dm_${hash(host)}`);
      let b = pointer ? await firstOf(`b_${pointer.ref}`) : undefined;
      if (!b) {
        const subSlug = subdomainSlugOf(host);
        if (subSlug) {
          b = await find('businesses', 'slug', subSlug);
        }
      }
      if (!b) {
        // Fallback lookup for legacy domain orders/requests not yet indexed into dm_
        const orders = await listAllDomainOrders(300);
        const matchOrder = orders.find(
          o => normalizeDomainName(o.domain) === host && o.status === 'active'
        );
        if (matchOrder) {
          b = await getById(String(matchOrder.businessId));
          if (b) await setIndex(`dm_${hash(host)}`, String(b.businessKey));
        }
      }
      if (!b) return error('No store for this address.', 404);
      if (!isLive(b)) {
        const session = await sessionUser(ctx);
        const isOwner = session
          ? (await businessFor(session.userId))?.id === b.id
          : false;
        if (!isOwner) {
          return json(
            {
              slug: b.slug,
              name: b.name,
              customDomain: b.customDomain || host,
              live: false,
              error: 'This store is not published yet.',
            },
            403
          );
        }
      }
      return json({
        slug: b.slug,
        name: b.name,
        customDomain: b.customDomain || host,
        live: isLive(b),
      });
    },
  ],
  'GET /api/domains/check': [
    async ctx => {
      const slug = String(ctx.query?.slug || '').toLowerCase();
      if (!slug) return json({ available: false, slug });
      const existing = await find('businesses', 'slug', slug);
      return json({ available: !existing, slug });
    },
  ],
  'POST /api/auth/signup': [
    async ({ body }) => {
      const input = body as RecordData;
      if (!input.name || !input.email || !input.password || !input.businessName)
        return error('All fields are required', 400);
      const email = String(input.email || '')
        .trim()
        .toLowerCase();
      if (!email) return error('Enter a valid email address.', 400);
      if (await find('users', 'email', email))
        return error(
          'An account with that email already exists. Log in or use a different email.',
          409
        );
      const userId = randomUUID();
      const user = {
        userKey: userId,
        name: String(input.name).trim(),
        email,
        passwordHash: hash(String(input.password)),
        role: 'owner',
      };
      const slug =
        String(input.storeSlug || input.businessName)
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 35) || `store-${userId.slice(0, 6)}`;
      if (await find('businesses', 'slug', slug))
        return error(
          'That store URL is already in use. Please choose another.',
          409
        );
      const business = {
        businessKey: randomUUID(),
        ownerId: userId,
        name: String(input.businessName).trim(),
        slug,
        plan: 'Starter',
        template: 'fashion-clothing-editorial',
        category: '',
        site: {},
        onboardingComplete: false,
      };
      const session = createSessionRecord(userId);
      const [savedUser] = await db.add('users', [user]);
      if (!savedUser)
        return error('Could not save your account. Please try again.', 500);
      const [savedBusiness] = await db.add('businesses', [business]);
      if (!savedBusiness) {
        await db.delete('users', [savedUser]);
        return error('Could not save your store. Please try again.', 500);
      }
      await rawDb
        .add('registry', [
          { businessId: savedBusiness, ownerEmail: email, createdAt: nowIso() },
        ])
        .catch(() => null);
      try {
        await mail(
          email,
          `Welcome to AMF for Business, ${String(input.name).trim()}!`,
          `Welcome to AMF for Business`,
          `<p>Hello <b>${esc(String(input.name).trim())}</b>, we’re thrilled to have <b>${esc(input.businessName)}</b> on AMF for Business.</p>
          ${emailKeyValueTable(
            [
              ['Store Name', String(input.businessName).trim()],
              ['Store Address', `${slug}.amfforbusiness.ng`],
              ['Owner Account', email],
            ],
            esc
          )}
          <p><strong>Next steps to launch your storefront:</strong></p>
          <ol style="margin:8px 0 0;padding-left:20px;line-height:1.8;">
            <li>Verify your email address with the 6-digit code we just sent</li>
            <li>Choose your storefront design in the Storefront Atelier</li>
            <li>Add your products, payment methods, and delivery fees</li>
            <li>Activate a Starter, Business, or Pro plan to go live</li>
          </ol>`,
          'welcome',
          {
            badge: 'WELCOME',
            badgeTone: 'emerald',
            subtitle: 'Your merchant workspace is ready',
            cta: { label: 'Open AMF Dashboard', url: SITE },
          }
        );
        if (await emailReady()) {
          const code = await issueCode(email, 'verify');
          await mail(
            email,
            'Verify your AMF for Business email address',
            'Verify your signup email',
            `<p>Enter this 6-digit verification code to verify your email address and unlock your store setup.</p>
            ${codeBox(code, 'This code expires in 15 minutes.')}
            ${emailCallout('Keep this code private. If you did not register on AMF for Business, you can safely ignore this message.', 'slate')}`,
            'verify_email',
            { badge: 'VERIFICATION', badgeTone: 'emerald', subtitle: 'Confirm your email to continue' }
          );
        }
      } catch {
        // best effort
      }
      const [savedSession] = await db.add('sessions', [session]);
      if (!savedSession) {
        await db.delete('businesses', [savedBusiness]);
        await db.delete('users', [savedUser]);
        return error(
          'Could not start your account session. Please try again.',
          500
        );
      }
      return json(
        {
          token: session.token,
          expiresAt: session.expiresAt,
          user: {
            name: user.name,
            email: user.email,
            role: 'owner',
            emailVerified: false,
          },
          business: publicBusiness(business),
        },
        201
      );
    },
  ],
  'POST /api/auth/login': [
    async ({ body }) => {
      const input = body as RecordData;
      const loginEmail = String(input.email || '').trim().toLowerCase();
      const user = loginEmail ? await find('users', 'email', loginEmail) : undefined;
      if (!user || user.passwordHash !== hash(String(input.password || ''))) {
        if (user?.email) {
          const secShard = `sec_${hash(loginEmail)}`;
          const secRows = await safeList(secShard, { limit: 1 });
          const prevFails = Number((secRows.items[0] as RecordData)?.fails || 0);
          const fails = prevFails + 1;
          if (secRows.items[0]?.id) {
            await rawDb.update(secShard, [{ id: String(secRows.items[0].id), record: { fails, lastAt: nowIso() } }]);
          } else {
            await rawDb.add(secShard, [{ fails, lastAt: nowIso() }]);
          }
          if (fails >= 3 && fails % 3 === 0) {
            await mail(
              String(user.email),
              'Account security alert: repeated failed sign-in attempts',
              'Unusual sign-in activity detected',
              `<p>There have been <b>${fails} failed password attempts</b> on your AMF for Business account (<b>${esc(user.email)}</b>).</p>
              ${emailCallout('If this was not you, reset your password right away to keep your store secure.', 'red')}`,
              'account_security_alert',
              { badge: 'SECURITY ALERT', badgeTone: 'red', cta: { label: 'Reset password', url: SITE } }
            ).catch(() => null);
          }
        }
        return error('Invalid email or password', 401);
      }
      if (user.role === 'staff' && !user.active)
        return error('Your access has been paused. Contact the business owner.', 403);
      const business = await businessFor(user.userKey || user.id);
      const session = createSessionRecord(String(user.userKey || user.id));
      await db.add('sessions', [session]);
      if (user.email) {
        await mail(
          String(user.email),
          `New sign-in to your AMF account${business ? ` (${business.name})` : ''}`,
          'New sign-in detected',
          `<p>We noticed a new sign-in to your AMF for Business account.</p>
          ${emailKeyValueTable(
            [
              ['Account', String(user.email)],
              ['Role', user.role === 'admin' ? 'Platform Admin' : user.role === 'staff' ? `Staff (${user.staffRole || 'Team'})` : 'Business Owner'],
              ...(business ? ([['Store', String(business.name)]] as Array<[string, string]>) : []),
              ['Time', new Date().toLocaleString('en-NG')],
            ],
            esc
          )}
          ${emailCallout('If this was you, no action is needed. If you do not recognize this sign-in, reset your password immediately.', 'slate')}`,
          'new_login',
          { badge: 'NEW LOGIN', badgeTone: 'slate' }
        ).catch(() => null);
      }
      return json({
        token: session.token,
        expiresAt: session.expiresAt,
        user: {
          name: user.name,
          email: user.email,
          role: user.role === 'admin' ? 'admin' : 'owner',
          emailVerified: Boolean(user.emailVerified),
        },
        business: publicBusiness(business),
      });
    },
  ],
  'GET /api/auth/me': [
    async ctx => {
      const s = await sessionUser(ctx);
      if (!s) return error('Unauthorized', 401);
      const u = await userById(s.userId);
      const b = await businessFor(s.userId);
      if (!b && u?.role !== 'admin') return error('Business not found', 404);
      return json({
        expiresAt: Number(s.expiresAt || 0) || null,
        user: {
          name: u?.name || b?.name || 'Platform Owner',
          email: u?.email || '',
          role: u?.role === 'admin' ? 'admin' : 'owner',
          emailVerified: Boolean(u?.emailVerified),
        },
        emailEnabled: await emailReady(),
        business: b ? publicBusiness(b) : null,
      });
    },
  ],
  'POST /api/auth/logout': [
    async ctx => {
      const s = await sessionUser(ctx);
      if (s?.id) await db.delete('sessions', [String(s.id)]).catch(() => null);
      return json({ ok: true });
    },
  ],
  'GET /api/dashboard': [
    async ctx => {
      const s = await sessionUser(ctx);
      if (!s) return error('Unauthorized', 401);
      const b = await businessFor(s.userId);
      if (!b) return error('Business not found', 404);
      return json(await dashboard(b));
    },
  ],
  'GET /api/store/:slug': [
    async ctx => {
      const b = await find(
        'businesses',
        'slug',
        String(ctx.params.slug || '').toLowerCase()
      );
      if (!b) return error('Store not found', 404);
      const session = await sessionUser(ctx);
      const isOwner = session
        ? (await businessFor(session.userId))?.id === b.id
        : false;
      if (
        !isOwner &&
        (!b.onboardingComplete ||
          !b.published ||
          !paymentIsActive(b) ||
          b.adminPaused)
      )
        return error('This store is not live yet.', 403);
      if (!isOwner && isLive(b)) {
        const visits = Number(b.visitCount || 0) + 1;
        const notified = Array.isArray(b.milestonesNotified)
          ? [...b.milestonesNotified]
          : [];
        const milestones = [100, 500, 1000, 5000, 10000];
        const hit = milestones.find(m => visits >= m && !notified.includes(m));
        if (hit) notified.push(hit);
        const { id: bId, ...bRec } = b;
        db.update('businesses', [
          {
            id: bId,
            record: { ...bRec, visitCount: visits, milestonesNotified: notified },
          },
        ]).catch(() => null);
        if (hit) {
          userById(String(b.ownerId))
            .then(owner => {
              if (!owner?.email) return;
              return mail(
                String(owner.email),
                `Traffic milestone: ${hit.toLocaleString('en-NG')} visits on ${b.name}!`,
                'Website traffic milestone reached',
                `<p>Congratulations! Your store <b>${esc(b.name)}</b> just hit a major traffic milestone on AMF for Business.</p>
                ${emailKpiStrip(
                  [
                    { label: 'Milestone Hit', value: `${hit.toLocaleString('en-NG')} Visits` },
                    { label: 'Total Visits', value: visits.toLocaleString('en-NG') },
                  ],
                  esc
                )}`,
                'traffic_milestone',
                {
                  badge: 'MILESTONE',
                  badgeTone: 'emerald',
                  cta: { label: 'View your store analytics', url: SITE },
                }
              );
            })
            .catch(() => null);
        }
      }
      return json(await buildPublicStorePayload(b, isOwner));
    },
  ],
  'POST /api/business/setup': [
    async ({ body }) => {
      const input = body as RecordData;
      const session = await sessionByToken(input.accessToken);
      if (!session)
        return error(
          'Please sign in again to save your storefront details.',
          401
        );
      const b = await businessFor(session.userId);
      if (!b) return error('Business not found', 404);
      const next = {
        ...b,
        name: String(input.name || b.name).trim(),
        slug: String(input.slug || b.slug).toLowerCase(),
        category: String(input.category || b.category || ''),
        onboardingStep: 1,
      };
      if ((await find('businesses', 'slug', next.slug)) && next.slug !== b.slug)
        return error('That store URL is already in use. Choose another.', 409);
      const [ok] = await db.update('businesses', [{ id: b.id, record: next }]);
      if (!ok) return error('Could not save your business details.', 500);
      return json(publicBusiness(next));
    },
  ],
  'POST /api/onboarding/complete': [
    async ({ body }) => {
      const input = body as RecordData;
      const session = await sessionByToken(input.accessToken);
      if (!session) return error('Please sign in again to finish setup.', 401);
      const b = await businessFor(session.userId);
      if (!b) return error('Business not found', 404);
      const next = {
        ...b,
        template: String(
          input.template || b.template || 'fashion-clothing-editorial'
        ),
        onboardingComplete: true,
        onboardingStep: 4,
      };
      const [ok] = await db.update('businesses', [{ id: b.id, record: next }]);
      if (!ok) return error('Could not finish your storefront setup.', 500);
      return json(publicBusiness(next));
    },
  ],
  'GET /api/subscription': [
    async ctx => {
      const result = await ownerBusiness(ctx);
      if (result.issue) return result.issue;
      return json(await paymentSummary(result.business));
    },
  ],
  'POST /api/subscription/checkout': [
    async ctx => {
      const result = await ownerBusiness(ctx);
      if (result.issue) return result.issue;
      const input = (ctx.body || {}) as RecordData;
      const plan = String(input.plan || '');
      const months = [3, 6, 12].includes(Number(input.months))
        ? Number(input.months)
        : 6;
      const amount = await termAmount(plan, months);
      if (!amount) return error('Choose a valid AMF plan.', 400);

      let selectedDomain = '';
      let domainContact: RecordData | undefined;
      if (['Business', 'Pro'].includes(plan) && input.selectedDomain) {
        const domCheck = await validateIncludedDomainChoice(
          input.selectedDomain,
          result.business.id
        );
        if (!domCheck.ok) return error(domCheck.message, domCheck.status);
        selectedDomain = domCheck.domain;
        const ownerRec = result.session
          ? await userById(result.session.userId)
          : undefined;
        domainContact = buildDomainContact(
          (input.domainContact || {}) as RecordData,
          result.business,
          ownerRec
        );
      }

      const secret = await flutterwaveSecret();
      if (!secret)
        return error(
          'Flutterwave billing key is not configured in .env yet. Use Pay by Bank Transfer (Manual) or add FLUTTERWAVE_SECRET_KEY.',
          503
        );
      const returnUrl = returnBase(input.returnUrl) || SITE;
      const txRef = `amf-${result.business.id}-${Date.now()}-${randomUUID().slice(0, 8)}`;
      const payload = {
        tx_ref: txRef,
        amount,
        currency: 'NGN',
        redirect_url: `${returnUrl}?subscription=return`,
        customer: {
          email:
            (result.session &&
              (await userById(result.session.userId))?.email) ||
            'owner@amfforbusiness.ng',
          name: result.business.name,
        },
        customizations: {
          title: `AMF ${plan} plan`,
          description: selectedDomain
            ? `${months}-month AMF ${plan} plan + ${selectedDomain}`
            : `${months}-month AMF ${plan} plan`,
        },
        meta: {
          businessId: result.business.id,
          plan,
          selectedDomain,
          type: 'amf_subscription',
        },
      };
      try {
        const response = await fetch(
          'https://api.flutterwave.com/v3/payments',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${secret}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
          }
        );
        const output = await response.json();
        if (!response.ok || output.status !== 'success' || !output.data?.link)
          return error(
            output.message || 'Could not start Flutterwave checkout.',
            502
          );
        await db.add('subscription_payments', [
          {
            paymentKey: randomUUID(),
            businessId: result.business.id,
            plan,
            months,
            amount,
            currency: 'NGN',
            method: 'flutterwave',
            txRef,
            selectedDomain,
            domainContact,
            status: 'pending',
            createdAt: new Date().toISOString(),
          },
        ]);
        return json({ link: output.data.link, txRef, selectedDomain });
      } catch {
        return error(
          'Could not connect to Flutterwave. Please try again.',
          502
        );
      }
    },
  ],
  'POST /api/subscription/manual': [
    async ctx => {
      const result = await ownerBusiness(ctx);
      if (result.issue) return result.issue;
      const input = (ctx.body || {}) as RecordData;
      const plan = String(input.plan || '');
      const months = [3, 6, 12].includes(Number(input.months))
        ? Number(input.months)
        : 6;
      const amount = await termAmount(plan, months);
      if (!amount) return error('Choose a valid AMF plan.', 400);

      let selectedDomain = '';
      let domainContact: RecordData | undefined;
      if (['Business', 'Pro'].includes(plan) && input.selectedDomain) {
        const domCheck = await validateIncludedDomainChoice(
          input.selectedDomain,
          result.business.id
        );
        if (!domCheck.ok) return error(domCheck.message, domCheck.status);
        selectedDomain = domCheck.domain;
        const ownerRec = result.session
          ? await userById(result.session.userId)
          : undefined;
        domainContact = buildDomainContact(
          (input.domainContact || {}) as RecordData,
          result.business,
          ownerRec
        );
      }

      const senderName = clean(input.senderName, 120);
      const reference = clean(input.reference, 120);
      const note = clean(input.note, 250);
      if (!senderName || !reference)
        return error('Enter the sender account name and transfer reference.', 400);
      const txRef = `man-${result.business.id}-${Date.now()}-${randomUUID().slice(0, 6)}`;
      const [paymentId] = await db.add('subscription_payments', [
        {
          paymentKey: randomUUID(),
          businessId: result.business.id,
          plan,
          months,
          amount,
          currency: 'NGN',
          method: 'manual_transfer',
          senderName,
          reference,
          note,
          txRef,
          selectedDomain,
          domainContact,
          status: 'pending_review',
          createdAt: nowIso(),
        },
      ]);
      const owner = result.session
        ? await userById(result.session.userId)
        : undefined;
      await rawDb.add('manual_plan_payments', [
        {
          businessId: result.business.id,
          businessName: result.business.name,
          ownerEmail: owner?.email || '',
          paymentId,
          plan,
          months,
          amount,
          senderName,
          reference,
          note,
          txRef,
          selectedDomain,
          domainContact,
          status: 'pending_review',
          createdAt: nowIso(),
        },
      ]);
      if (owner?.email) {
        const bankRows: Array<[string, string]> = [
          ['Plan', String(plan)],
          ['Duration', `${months} months`],
          ['Amount', naira(amount)],
          ['Sender Account Name', String(senderName)],
          ['Transfer Reference', String(reference)],
          ['Status', 'Pending Admin Verification'],
        ];
        if (selectedDomain) bankRows.push(['Included Domain', selectedDomain]);
        await mail(
          String(owner.email),
          `Bank transfer received for review — AMF ${plan} plan`,
          'Bank transfer submitted for review',
          `<p>We received your manual bank transfer details for the <b>${esc(plan)}</b> plan.</p>
          ${emailKeyValueTable(bankRows, esc)}
          ${emailCallout('Once an AMF administrator confirms your transfer, your plan will be activated automatically and your custom domain will be registered.', 'amber')}`,
          'manual_payment_submitted',
          { badge: 'PENDING REVIEW', badgeTone: 'amber', cta: { label: 'Check status in Billing & Plan', url: SITE } }
        );
      }
      return json({ submitted: true, txRef, selectedDomain, status: 'pending_review' }, 201);
    },
  ],
  'POST /api/subscription/verify': [
    async ctx => {
      const result = await ownerBusiness(ctx);
      if (result.issue) return result.issue;
      const input = (ctx.body || {}) as RecordData;
      const txRef = String(input.txRef || '');
      const transactionId = String(input.transactionId || '');
      if (!txRef)
        return error('Payment confirmation details are missing.', 400);
      const pending = (
        await rowsFor('subscription_payments', result.business.id)
      ).find(row => row.txRef === txRef);
      if (!pending || pending.businessId !== result.business.id)
        return error('This payment does not belong to your account.', 404);
      if (pending.status === 'successful')
        return json({
          plan: result.business.plan,
          paidUntil: result.business.paidUntil,
          published: Boolean(result.business.published),
          customDomain: result.business.customDomain || '',
        });
      const secret = await flutterwaveSecret();
      if (!secret)
        return error('Flutterwave billing is not configured yet.', 503);
      try {
        const verifyUrl = transactionId
          ? `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`
          : `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`;
        const response = await fetch(verifyUrl, {
          headers: { Authorization: `Bearer ${secret}` },
        });
        const output = await response.json();
        const transaction = output.data;
        if (
          !response.ok ||
          output.status !== 'success' ||
          transaction?.status !== 'successful' ||
          transaction?.tx_ref !== txRef ||
          Number(transaction?.amount) < Number(pending.amount) ||
          transaction?.currency !== 'NGN'
        )
          return error('Flutterwave could not verify this payment.', 400);
        const resolvedId = String(transaction?.id || transactionId);
        await db.update('subscription_payments', [
          {
            id: pending.id,
            record: {
              ...pending,
              status: 'successful',
              transactionId: resolvedId,
              completedAt: new Date().toISOString(),
            },
          },
        ]);
        const next = await activateSubscription(result.business, {
          plan: String(pending.plan),
          months: Number(pending.months || 6),
          amount: Number(pending.amount || 0),
          txRef,
          transactionId: resolvedId,
          method: 'flutterwave',
          selectedDomain: String(pending.selectedDomain || ''),
          domainContact: (pending.domainContact || {}) as RecordData,
        });
        return json({
          plan: next.plan,
          paidUntil: next.paidUntil,
          published: Boolean(result.business.published),
          customDomain: next.customDomain || '',
          domainProvision: next._domainProvision || null,
        });
      } catch {
        return error(
          'Could not verify your Flutterwave payment. Please try again.',
          502
        );
      }
    },
  ],
  'POST /api/publish': [
    async ctx => {
      const result = await ownerBusiness(ctx);
      if (result.issue) return result.issue;
      if (!result.business.onboardingComplete)
        return error('Finish your storefront setup before publishing.', 400);
      if (!paymentIsActive(result.business))
        return error('Choose and pay for an AMF plan before publishing.', 402);
      if (await emailReady()) {
        const publisher = await userById(String(result.session?.userId));
        if (!publisher?.emailVerified)
          return error(
            'Verify your email address before publishing. Open your dashboard and enter the code we emailed you.',
            403
          );
      }
      const missing = (await readiness(result.business)).filter(
        item => item.required && !item.done
      );
      if (missing.length)
        return error(
          `Before publishing: ${missing.map(item => item.label.toLowerCase()).join(', ')}.`,
          400
        );
      const next = { ...result.business, published: true };
      await db.update('businesses', [{ id: result.business.id, record: next }]);
      try {
        const owner = await userById(String(result.business.ownerId));
        if (owner?.email)
          await mail(
            String(owner.email),
            `Your store is live on AMF — ${result.business.name}`,
            `${result.business.name} is now live`,
            `<p>Congratulations! <b>${esc(result.business.name)}</b> is now published and open to shoppers across Nigeria.</p>
            ${emailKeyValueTable(
              [
                ['Storefront Name', String(result.business.name)],
                ['Plan', String(result.business.plan || 'Starter')],
                ['Live Store URL', storeCustomerUrl(next)],
                ...(next.customDomain ? [['AMF Subdomain URL', `https://${String(result.business.slug || '')}.${PLATFORM_ROOT_DOMAIN}`] as [string, string]] : []),
              ],
              esc
            )}`,
            'store_published',
            {
              badge: 'STORE LIVE',
              badgeTone: 'emerald',
              subtitle: 'Customers can now browse & place orders',
              cta: {
                label: 'Visit your live storefront',
                url: storeCustomerUrl(next),
              },
            }
          );
      } catch {
        // best effort
      }
      return json({ published: true });
    },
  ],
  'POST /api/unpublish': [
    async ctx => {
      const result = await ownerBusiness(ctx);
      if (result.issue) return result.issue;
      const next = { ...result.business, published: false };
      await db.update('businesses', [{ id: result.business.id, record: next }]);
      return json({ published: false });
    },
  ],
  'POST /api/subscription/cancel': [
    async ctx => {
      const result = await ownerBusiness(ctx);
      if (result.issue) return result.issue;
      const b = result.business;
      const input = (ctx.body || {}) as RecordData;
      const immediate = Boolean(input.immediate);
      const { id, ...record } = b;
      const next = {
        ...record,
        subscriptionCancelled: true,
        autoRenew: false,
        ...(immediate ? { paymentStatus: 'cancelled', published: false } : {}),
      };
      const [ok] = await db.update('businesses', [{ id, record: next }]);
      if (!ok) return error('Could not cancel subscription.', 500);
      try {
        const owner = await userById(String(b.ownerId));
        if (owner?.email) {
          await mail(
            String(owner.email),
            `Subscription cancelled — ${b.name} on AMF for Business`,
            'Subscription cancellation confirmed',
            `<p>Your <b>${esc(b.plan || 'Starter')}</b> subscription auto-renewal has been cancelled as requested.</p>
            ${emailKeyValueTable(
              [
                ['Store', String(b.name)],
                ['Plan', String(b.plan || 'Starter')],
                ['Access Status', immediate ? 'Cancelled immediately' : `Active until ${String(b.paidUntil || '').slice(0, 10) || 'end of term'}`],
              ],
              esc
            )}
            ${emailCallout('Changed your mind? You can reactivate anytime from Billing & Plan with one click.', 'amber')}`,
            'subscription_cancelled',
            { badge: 'CANCELLED', badgeTone: 'amber', cta: { label: 'Open Billing & Plan', url: SITE } }
          );
        }
      } catch {
        // best effort
      }
      return json({ cancelled: true, paymentStatus: next.paymentStatus, subscriptionCancelled: true });
    },
  ],
  'POST /api/subscription/reactivate': [
    async ctx => {
      const result = await ownerBusiness(ctx);
      if (result.issue) return result.issue;
      const b = result.business;
      const hasRemaining =
        Boolean(b.paidUntil) &&
        new Date(String(b.paidUntil).replace(' ', 'T')).getTime() > Date.now();
      if (!hasRemaining) {
        return error('Your paid term has ended. Choose a plan payment method to renew and reactivate.', 402);
      }
      const { id, ...record } = b;
      const next = {
        ...record,
        paymentStatus: 'active',
        subscriptionCancelled: false,
        autoRenew: true,
      };
      const [ok] = await db.update('businesses', [{ id, record: next }]);
      if (!ok) return error('Could not reactivate subscription.', 500);
      try {
        const owner = await userById(String(b.ownerId));
        if (owner?.email) {
          await mail(
            String(owner.email),
            `Subscription reactivated — ${b.name} on AMF for Business`,
            'Subscription reactivated',
            `<p>Welcome back! Your <b>${esc(b.plan || 'Starter')}</b> subscription on AMF for Business is active again.</p>
            ${emailKeyValueTable(
              [
                ['Store', String(b.name)],
                ['Plan', String(b.plan || 'Starter')],
                ['Active Until', String(b.paidUntil || '').slice(0, 10)],
              ],
              esc
            )}`,
            'subscription_reactivated',
            { badge: 'REACTIVATED', badgeTone: 'emerald', cta: { label: 'Open Billing & Plan', url: SITE } }
          );
        }
      } catch {
        // best effort
      }
      return json({ reactivated: true, paymentStatus: 'active', subscriptionCancelled: false });
    },
  ],
  'PUT /api/business/domain': [
    async ctx => {
      const result = await ownerBusiness(ctx);
      if (result.issue) return result.issue;
      const input = (ctx.body || {}) as RecordData;
      const customDomain = normalizeDomainName(input.domain || '');
      const hasPaidDomainOrder = (await listAllDomainOrders(200)).some(
        o => o.businessId === result.business.id && normalizeDomainName(o.domain) === customDomain && o.status === 'active'
      );
      if (
        customDomain &&
        !hasPaidDomainOrder &&
        (!['Business', 'Pro'].includes(result.business.plan) ||
          !paymentIsActive(result.business))
      )
        return error(
          'An active Business or Pro plan is required to connect an external domain, or buy a domain directly with WhoGoHost.',
          402
        );
      if (customDomain && !isValidCustomDomain(customDomain))
        return error(
          'Enter a valid domain, for example shop.yourbrand.com.ng.',
          400
        );
      if (customDomain && (await domainReservedLocally(customDomain, result.business.id)))
        return error('That domain is already connected to another store.', 409);

      const oldDom = normalizeDomainName(result.business.customDomain);
      if (oldDom && oldDom !== customDomain) {
        await dropIndex(`dm_${hash(oldDom)}`);
      }
      const next = { ...result.business, customDomain };
      await db.update('businesses', [{ id: result.business.id, record: next }]);
      if (customDomain) {
        await setIndex(`dm_${hash(customDomain)}`, String(result.business.businessKey));
      }
      return json({ customDomain });
    },
  ],
  'GET /api/notifications': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const items = (await rowsFor('notifications', r.business.id))
        .sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)))
        .slice(0, 50)
        .map(n => ({
          id: n.id,
          message: n.message,
          created_at: n.createdAt,
          read_at: n.readAt,
        }));
      return json({ unread: items.filter(n => !n.read_at).length, items });
    },
  ],
  'POST /api/notifications/read-all': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const unread = (await rowsFor('notifications', r.business.id)).filter(n => !n.readAt);
      if (unread.length)
        await db.update(
          'notifications',
          unread.slice(0, 500).map(n => {
            const { id, ...record } = n;
            return { id, record: { ...record, readAt: nowIso() } };
          })
        );
      return json({ ok: true });
    },
  ],
  'PATCH /api/business': [
    async ctx => {
      const s = await sessionUser(ctx);
      if (!s) return error('Unauthorized', 401);
      const b = await businessFor(s.userId);
      if (!b) return error('Business not found', 404);
      const input = (ctx.body || {}) as RecordData;
      const next = { ...b };
      for (const key of [
        'name',
        'tagline',
        'description',
        'phone',
        'whatsapp',
        'email',
        'template',
        'category',
        'chosenPlan',
        'telegram',
      ])
        if (input[key] !== undefined) next[key] = String(input[key]);
      if (input.site !== undefined) {
        next.site =
          input.site && typeof input.site === 'object'
            ? { ...(b.site && typeof b.site === 'object' ? b.site : {}), ...(input.site as Record<string, unknown>) }
            : {};
      }
      if (input.availability !== undefined) {
        next.availability = input.availability === null ? null : normalizeAvailability(input.availability);
      }
      if (input.preorder !== undefined) {
        next.preorder = normalizePreorderSettings(input.preorder);
      }
      if (input.quantityDiscount !== undefined) {
        next.quantityDiscount = normalizeQuantityDiscount(input.quantityDiscount);
      }
      await db.update('businesses', [{ id: b.id, record: next }]);
      return json(publicBusiness(next));
    },
  ],
  'GET /api/products': [
    async ctx => {
      const s = await sessionUser(ctx);
      if (!s) return error('Unauthorized', 401);
      const b = await businessFor(s.userId);
      return json(
        b ? await rowsFor('products', b.id) : []
      );
    },
  ],
  'POST /api/products': [
    async ctx => {
      const s = await sessionUser(ctx);
      if (!s) return error('Unauthorized', 401);
      const b = await businessFor(s.userId);
      if (!b) return error('Business not found', 404);
      const input = (ctx.body || {}) as RecordData;
      const product = {
        productKey: randomUUID(),
        businessId: b.id,
        name: String(input.name || ''),
        price: Number(input.price || 0),
        stock: Number(input.stock || 0),
        category: String(input.category || 'General'),
        description: String(input.description || ''),
        image: input.image || null,
        studio: studioOf(input.studio, b),
        options: Array.isArray(input.options)
          ? input.options.map(x => clean(x, 60)).filter(Boolean)
          : [],
        colors: Array.isArray(input.colors)
          ? input.colors.map(x => clean(x, 60)).filter(Boolean)
          : [],
        bulkDiscount: normalizeProductDiscount(input.bulkDiscount),
        status: input.status || 'active',
      };
      if (JSON.stringify(product).length > 2000000)
        return error(
          'This photo is too large to save. Choose a smaller image.',
          413
        );
      const [id] = await db.add('products', [product]);
      if (!id)
        return error('Could not save this product. Please try again.', 500);
      return json({ ...product, id }, 201);
    },
  ],
  'PUT /api/products/:id': [
    async ctx => {
      const s = await sessionUser(ctx);
      if (!s) return error('Unauthorized', 401);
      const b = await businessFor(s.userId);
      if (!b) return error('Business not found', 404);
      const current = await find('products', 'id', ctx.params.id);
      if (!current || current.businessId !== b.id)
        return error('Product not found', 404);
      const input = (ctx.body || {}) as RecordData;
      const { id, ...record } = current;
      const next = {
        ...record,
        name: String(input.name ?? current.name),
        price: Number(input.price ?? current.price),
        stock: Number(input.stock ?? current.stock),
        category: String(input.category ?? current.category),
        description: String(input.description ?? current.description),
        image: input.image === undefined ? current.image : input.image,
        studio:
          input.studio === undefined
            ? current.studio || null
            : studioOf(input.studio, b),
        options:
          input.options === undefined
            ? current.options
            : Array.isArray(input.options)
              ? input.options.map(x => clean(x, 60)).filter(Boolean)
              : [],
        colors:
          input.colors === undefined
            ? current.colors || []
            : Array.isArray(input.colors)
              ? input.colors.map(x => clean(x, 60)).filter(Boolean)
              : [],
        bulkDiscount:
          input.bulkDiscount === undefined
            ? current.bulkDiscount || { enabled: false, minQty: 3, percent: 10 }
            : normalizeProductDiscount(input.bulkDiscount),
        status: input.status ?? current.status,
      };
      if (JSON.stringify(next).length > 2000000)
        return error(
          'This photo is too large to save. Choose a smaller image.',
          413
        );
      const [ok] = await db.update('products', [{ id, record: next }]);
      if (ok) {
        const oldStock = Number(current.stock || 0);
        const newStock = Number(next.stock || 0);
        if (newStock > oldStock) {
          await notifyInventoryRestock(b, [
            { name: String(next.name), added: newStock - oldStock, stock: newStock },
          ]);
          if (oldStock <= 0 && newStock > 0) {
            await notifyBackInStockSubscribers(b, { ...next, id });
          }
        } else if (newStock > 0 && newStock < 5 && (newStock < oldStock || oldStock >= 5)) {
          await notifyLowStock(b, [{ name: String(next.name), stock: newStock }]);
        }
      }
      return ok
        ? json({ ...next, id })
        : error('Could not save product changes.', 500);
    },
  ],
  'POST /api/orders/:id/dispute': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const order = await find('orders', 'id', ctx.params.id);
      if (!order || order.businessId !== r.business.id)
        return error('Order not found.', 404);
      const input = (ctx.body || {}) as RecordData;
      const reason = clean(input.reason, 250) || 'Payment dispute / chargeback opened on transaction.';
      const status = clean(input.status, 30) || 'open';
      const { id, ...record } = order;
      const next = { ...record, disputeStatus: status, disputeReason: reason, disputedAt: nowIso() };
      const [ok] = await db.update('orders', [{ id, record: next }]);
      if (!ok) return error('Could not log payment dispute.', 500);
      const alertEmails = await merchantAlertEmails(r.business);
      for (const to of alertEmails) {
        await mail(
          to,
          `Payment dispute alert — Order ${order.order_number} (${naira(order.total)})`,
          'Payment dispute / chargeback notice',
          `<p>A payment dispute update has been logged for <b>${esc(r.business.name)}</b>.</p>
          ${emailKeyValueTable(
            [
              ['Order Number', String(order.order_number)],
              ['Customer', String(order.customer_name || 'Customer')],
              ['Disputed Amount', naira(order.total)],
              ['Dispute Status', status.toUpperCase()],
            ],
            esc
          )}
          ${emailCallout(`<b>Details:</b> ${esc(reason)}`, 'red')}`,
          'payment_dispute',
          { badge: 'DISPUTE ALERT', badgeTone: 'red', cta: { label: 'Open Orders', url: SITE } }
        );
      }
      return json({ ...next, id });
    },
  ],
  'DELETE /api/products/:id': [
    async ctx => {
      const s = await sessionUser(ctx);
      if (!s) return error('Unauthorized', 401);
      const b = await businessFor(s.userId);
      const product = await find('products', 'id', ctx.params.id);
      if (!b || !product || product.businessId !== b.id)
        return error('Product not found', 404);
      const [ok] = await db.delete('products', [product.id]);
      return ok
        ? json({ deleted: true })
        : error('Could not remove product.', 500);
    },
  ],
  'GET /api/orders': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const orders = (await rowsFor('orders', r.business.id))
        .filter(o => o.status !== 'Pending payment')
        .sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)));
      return json(orders);
    },
  ],
  'GET /api/preorders': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const preorders = (await rowsFor('preorders', r.business.id)).sort((x, y) =>
        String(y.created_at || '').localeCompare(String(x.created_at || ''))
      );
      return json(preorders);
    },
  ],
  'PATCH /api/preorders/:id': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const preorder = await find('preorders', 'id', ctx.params.id);
      if (!preorder || preorder.businessId !== r.business.id)
        return error('Pre-order not found.', 404);
      const status = clean(((ctx.body || {}) as RecordData).status, 30);
      if (!PREORDER_STATUSES.includes(status))
        return error('Choose a valid pre-order status.', 400);
      const { id, ...record } = preorder;
      const [ok] = await db.update('preorders', [
        { id, record: { ...record, status, updatedAt: nowIso() } },
      ]);
      return ok
        ? json({ ...record, id, status })
        : error('Could not update pre-order.', 500);
    },
  ],
  'PATCH /api/orders/:id': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const order = await find('orders', 'id', ctx.params.id);
      if (!order || order.businessId !== r.business.id)
        return error('Order not found.', 404);
      const status = clean(((ctx.body || {}) as RecordData).status, 30);
      if (!ORDER_STATUSES.includes(status))
        return error('Choose a valid status.', 400);
      if (order.status === 'Pending payment')
        return error('This order is still waiting for payment.', 400);
      const { id, ...record } = order;
      if (status === 'Cancelled' && order.status !== 'Cancelled')
        await restock(r.business, order);
      const [ok] = await db.update('orders', [{ id, record: { ...record, status } }]);
      if (ok && order.email)
        await mail(
          String(order.email),
          `Order ${order.order_number}: ${status} — ${r.business.name}`,
          `Your order is now ${status}`,
          `<p>Hello <b>${esc(order.customer_name)}</b>, the status of your order with <b>${esc(r.business.name)}</b> has been updated.</p>
          ${emailKeyValueTable(
            [
              ['Order Number', String(order.order_number)],
              ['Store', String(r.business.name)],
              ['Updated Status', String(status)],
              ['Order Total', naira(order.total)],
            ],
            esc
          )}`,
          'order_status',
          {
            badge: String(status).toUpperCase(),
            badgeTone: status === 'Cancelled' ? 'red' : status === 'Delivered' ? 'emerald' : 'slate',
            brandTitle: String(r.business.name || 'AMF Store'),
            cta: {
              label: `Visit ${r.business.name}`,
              url: storeCustomerUrl(r.business),
            },
          }
        );
      return ok ? json({ ...record, status, id }) : error('Could not update the order.', 500);
    },
  ],
  'GET /api/delivery': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      return json(await deliveryList(r.business));
    },
  ],
  'PUT /api/delivery': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const input = ((ctx.body || {}) as RecordData).states;
      if (!Array.isArray(input)) return error('Send the list of states to save.', 400);
      await deliveryList(r.business);
      const rows = await rowsFor('delivery', r.business.id);
      const updates: Array<{ id: string; record: Record<string, unknown> }> = [];
      for (const row of input as RecordData[]) {
        const current = rows.find(x => x.state === row.state);
        const fee = Number(row.fee);
        if (!current || !Number.isFinite(fee) || fee < 0) continue;
        const { id, ...record } = current;
        updates.push({ id, record: { ...record, fee: Math.round(fee), enabled: row.enabled ? 1 : 0, touched: 1 } });
      }
      if (updates.length) await db.update('delivery', updates);
      return json(await deliveryList(r.business));
    },
  ],
  'GET /api/delivery/settings': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      return json({ payAtCheckout: r.business.deliveryPaidAtCheckout !== false });
    },
  ],
  'PUT /api/delivery/settings': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const payAtCheckout = Boolean(((ctx.body || {}) as RecordData).payAtCheckout);
      const { id, ...record } = r.business;
      const [ok] = await db.update('businesses', [
        { id, record: { ...record, deliveryPaidAtCheckout: payAtCheckout } },
      ]);
      return ok ? json({ payAtCheckout }) : error('Could not save this setting.', 500);
    },
  ],
  'GET /api/customers': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const orders = (await rowsFor('orders', r.business.id)).filter(isSale);
      const map = new Map<string, RecordData>();
      for (const o of orders) {
        const key = customerKey(o);
        if (!key) continue;
        const entry = map.get(key) || {
          name: o.customer_name,
          phone: o.phone,
          email: o.email,
          state: o.state,
          orders: 0,
          spent: 0,
          lastOrder: o.created_at,
        };
        entry.orders += 1;
        entry.spent += Number(o.total || 0);
        if (String(o.created_at) > String(entry.lastOrder)) {
          entry.lastOrder = o.created_at;
          entry.name = o.customer_name;
          entry.state = o.state;
        }
        map.set(key, entry);
      }
      return json(
        Array.from(map.values())
          .sort((x, y) => y.spent - x.spent)
          .map((c, index) => ({ id: index + 1, ...c }))
      );
    },
  ],
  'GET /api/reports': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const days = Math.min(90, Math.max(1, Number(ctx.query?.days) || 30));
      const orders = (await rowsFor('orders', r.business.id)).filter(isSale);
      const end = Date.now();
      const start = end - days * 864e5;
      const prevStart = start - days * 864e5;
      const at = (o: RecordData) => new Date(o.created_at).getTime();
      const current = orders.filter(o => at(o) >= start);
      const previous = orders.filter(o => at(o) >= prevStart && at(o) < start);
      const sum = (rows: RecordData[], field = 'total') =>
        rows.reduce((t, o) => t + Number(o[field] || 0), 0);
      const byDay: Record<string, number> = {};
      const products: Record<string, { name: string; qty: number; revenue: number }> = {};
      const states: Record<string, { state: string; orders: number; revenue: number }> = {};
      const statusCounts: Record<string, number> = {};
      for (const o of current) {
        const day = String(o.created_at).slice(0, 10);
        byDay[day] = (byDay[day] || 0) + Number(o.total || 0);
        statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
        const place = states[o.state] || (states[o.state] = { state: o.state, orders: 0, revenue: 0 });
        place.orders += 1;
        place.revenue += Number(o.total || 0);
        for (const line of (o.items || []) as RecordData[]) {
          const entry = products[line.name] || (products[line.name] = { name: line.name, qty: 0, revenue: 0 });
          entry.qty += Number(line.quantity || 0);
          entry.revenue += Number(line.price || 0) * Number(line.quantity || 0);
        }
      }
      const series = Array.from({ length: days }, (_, index) => {
        const day = new Date(end - (days - 1 - index) * 864e5).toISOString().slice(0, 10);
        return { day, revenue: byDay[day] || 0 };
      });
      const counts: Record<string, number> = {};
      const firstSeen: Record<string, string> = {};
      for (const o of orders) {
        const key = customerKey(o);
        counts[key] = (counts[key] || 0) + 1;
        if (!firstSeen[key] || String(o.created_at) < firstSeen[key]) firstSeen[key] = String(o.created_at);
      }
      const keys = Array.from(new Set(current.map(customerKey)));
      return json({
        totals: { revenue: sum(current), orders: current.length, discounts: sum(current, 'discount') },
        prev: { revenue: sum(previous), orders: previous.length },
        series,
        newCustomers: keys.filter(k => new Date(firstSeen[k]).getTime() >= start).length,
        repeatCustomers: keys.filter(k => counts[k] > 1).length,
        topProducts: Object.values(products).sort((x, y) => y.revenue - x.revenue).slice(0, 5),
        byState: Object.values(states).sort((x, y) => y.revenue - x.revenue).slice(0, 8),
        byStatus: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
      });
    },
  ],
  'POST /api/reports/email': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const input = (ctx.body || {}) as RecordData;
      const reportType = clean(input.reportType, 30) || 'revenue';
      const days = reportType.startsWith('weekly_')
        ? 7
        : Math.min(90, Math.max(1, Number(input.days) || 30));
      const allOrders = (await rowsFor('orders', r.business.id)).filter(isSale);
      const end = Date.now();
      const start = end - days * 864e5;
      const prevStart = start - days * 864e5;
      const at = (o: RecordData) => new Date(o.created_at).getTime();
      const current = allOrders.filter(o => at(o) >= start);
      const previous = allOrders.filter(o => at(o) >= prevStart && at(o) < start);

      const revenue = current.reduce((t, o) => t + Number(o.total || 0), 0);
      const prevRevenue = previous.reduce((t, o) => t + Number(o.total || 0), 0);
      const discounts = current.reduce((t, o) => t + Number(o.discount || 0), 0);
      const avgOrder = current.length ? Math.round(revenue / current.length) : 0;

      const byProduct: Record<string, { name: string; qty: number; revenue: number }> = {};
      const byStatus: Record<string, number> = {};
      for (const o of current) {
        const st = String(o.status || 'New');
        byStatus[st] = (byStatus[st] || 0) + 1;
        for (const line of (o.items || []) as RecordData[]) {
          const entry =
            byProduct[line.name] || (byProduct[line.name] = { name: String(line.name), qty: 0, revenue: 0 });
          entry.qty += Number(line.quantity || 0);
          entry.revenue += Number(line.price || 0) * Number(line.quantity || 0);
        }
      }
      const topProducts = Object.values(byProduct)
        .sort((x, y) => y.revenue - x.revenue)
        .slice(0, 6);
      const topRows: Array<[string, string]> = topProducts.map(p => [
        `${p.name} (${p.qty} sold)`,
        naira(p.revenue),
      ]);
      const statusRows: Array<[string, string]> = Object.entries(byStatus).map(([k, v]) => [
        `Status: ${k}`,
        `${v} order(s)`,
      ]);

      const owner = await userById(String(r.business.ownerId));
      if (!owner?.email) return error('No merchant email on file.', 400);
      const to = String(owner.email);

      let sent = false;
      if (reportType === 'weekly_sales') {
        const growth = prevRevenue
          ? `${revenue >= prevRevenue ? '+' : ''}${Math.round(((revenue - prevRevenue) / prevRevenue) * 100)}%`
          : '—';
        sent = await mail(
          to,
          `Weekly sales analysis — ${r.business.name}`,
          'Weekly sales analysis',
          `<p>Here is your 7-day sales trend analysis for <b>${esc(r.business.name)}</b>.</p>
          ${emailKpiStrip(
            [
              { label: '7-Day Sales', value: naira(revenue) },
              { label: 'Previous 7 Days', value: naira(prevRevenue) },
              { label: 'Growth', value: growth },
            ],
            esc
          )}
          ${emailKeyValueTable(
            [
              ['Total Orders', String(current.length)],
              ['Average Order Value', naira(avgOrder)],
              ['Discounts Given', naira(discounts)],
            ],
            esc
          )}`,
          'weekly_sales_analysis',
          { badge: 'WEEKLY ANALYSIS', badgeTone: 'emerald', cta: { label: 'Open Reports', url: SITE } }
        );
      } else if (reportType === 'weekly_orders') {
        sent = await mail(
          to,
          `Weekly order report — ${r.business.name}`,
          'Weekly order report',
          `<p>Summary of customer orders placed at <b>${esc(r.business.name)}</b> over the last 7 days.</p>
          ${emailKpiStrip(
            [
              { label: 'Total Orders', value: String(current.length) },
              { label: 'Prev 7 Days', value: String(previous.length) },
              { label: 'Order Value', value: naira(revenue) },
            ],
            esc
          )}
          ${statusRows.length ? emailKeyValueTable(statusRows, esc) : '<p>No orders placed this week.</p>'}`,
          'weekly_order_report',
          { badge: 'ORDER REPORT', badgeTone: 'slate', cta: { label: 'View Orders', url: SITE } }
        );
      } else if (reportType === 'best_sellers') {
        sent = await mail(
          to,
          `Best-selling products report (${days} days) — ${r.business.name}`,
          'Best-selling products report',
          `<p>Your top performing products on <b>${esc(r.business.name)}</b> over the last <b>${days} days</b>.</p>
          ${topRows.length ? emailKeyValueTable(topRows, esc) : '<p>No product sales recorded in this period yet.</p>'}`,
          'best_selling_products_report',
          { badge: 'BEST SELLERS', badgeTone: 'emerald', cta: { label: 'View Products & Reports', url: SITE } }
        );
      } else {
        sent = await mail(
          to,
          `Revenue report (${days} days) — ${r.business.name}`,
          `Revenue report (${days} days)`,
          `<p>Here is the financial performance summary for <b>${esc(r.business.name)}</b> over the last <b>${days} days</b>.</p>
          ${emailKpiStrip(
            [
              { label: 'Total Revenue', value: naira(revenue) },
              { label: 'Completed Orders', value: String(current.length) },
              { label: 'Discounts Applied', value: naira(discounts) },
            ],
            esc
          )}
          ${topRows.length ? `<p style="margin:14px 0 6px;font-weight:700;">Top Products</p>${emailKeyValueTable(topRows, esc)}` : ''}`,
          'revenue_report',
          { badge: `${days}-DAY REVENUE`, badgeTone: 'emerald', cta: { label: 'Open Full Reports', url: SITE } }
        );
      }
      return sent ? json({ sent: true, reportType }) : error('Could not send report email.', 502);
    },
  ],
  'GET /api/promos': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      return json(
        (await rowsFor('promos', r.business.id)).sort((x, y) =>
          String(y.createdAt).localeCompare(String(x.createdAt))
        )
      );
    },
  ],
  'POST /api/promos': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const input = (ctx.body || {}) as RecordData;
      const code = clean(input.code, 20).toUpperCase().split(' ').join('');
      const type = input.type === 'fixed' ? 'fixed' : 'percent';
      const value = Number(input.value);
      if (code.length < 3) return error('Codes need at least 3 letters or numbers.', 400);
      if (type === 'percent' && !(value >= 1 && value <= 90))
        return error('Choose a discount between 1% and 90%.', 400);
      if (type === 'fixed' && !(value >= 50 && value <= 1000000))
        return error('Choose a fixed discount between ₦50 and ₦1,000,000.', 400);
      if ((await rowsFor('promos', r.business.id)).some(row => row.code === code))
        return error('You already have a code with that name.', 409);
      const promo = {
        businessId: r.business.id,
        code,
        name: clean(input.name, 60) || code,
        type,
        value: Math.round(value),
        minOrder: Math.max(0, Number(input.minOrder) || 0),
        maxUses: Math.max(0, Math.floor(Number(input.maxUses) || 0)),
        uses: 0,
        expiresAt: clean(input.expiresAt, 40),
        active: 1,
        createdAt: nowIso(),
      };
      const [id] = await db.add('promos', [promo]);
      if (!id) return error('Could not save this code.', 500);
      return json({ ...promo, id }, 201);
    },
  ],
  'PATCH /api/promos/:id': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const promo = await find('promos', 'id', ctx.params.id);
      if (!promo || promo.businessId !== r.business.id) return error('Code not found.', 404);
      const { id, ...record } = promo;
      const active = ((ctx.body || {}) as RecordData).active ? 1 : 0;
      const [ok] = await db.update('promos', [{ id, record: { ...record, active } }]);
      return ok ? json({ ...record, active, id }) : error('Could not update this code.', 500);
    },
  ],
  'DELETE /api/promos/:id': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const promo = await find('promos', 'id', ctx.params.id);
      if (!promo || promo.businessId !== r.business.id) return error('Code not found.', 404);
      await db.delete('promos', [promo.id]);
      return json({ deleted: true });
    },
  ],
  'GET /api/subscribers': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      return json(
        (await rowsFor('subscribers', r.business.id)).sort((x, y) =>
          String(y.createdAt).localeCompare(String(x.createdAt))
        )
      );
    },
  ],
  'GET /api/staff': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const links = await rowsFor('staff_links', r.business.id);
      const staff: RecordData[] = [];
      for (const link of links) {
        const u = await find('users', 'userKey', String(link.userKey));
        if (u && u.role === 'staff' && u.businessId === r.business.id)
          staff.push({ id: u.id, name: u.name, email: u.email, role: u.staffRole, active: u.active ? 1 : 0 });
      }
      return json(staff);
    },
  ],
  'POST /api/staff': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const input = (ctx.body || {}) as RecordData;
      const name = clean(input.name, 100);
      const email = clean(input.email, 120).toLowerCase();
      const role = STAFF_ROLES.includes(String(input.role)) ? String(input.role) : 'Sales';
      if (!name || !validEmail(email) || String(input.password || '').length < 6)
        return error('Enter a name, a valid email and a password of at least 6 characters.', 400);
      if (await find('users', 'email', email))
        return error('An account with that email already exists.', 409);
      const user = {
        userKey: randomUUID(),
        name,
        email,
        passwordHash: hash(String(input.password)),
        role: 'staff',
        staffRole: role,
        businessId: r.business.id,
        active: 1,
      };
      const [id] = await db.add('users', [user]);
      if (!id) return error('Could not add this staff member.', 500);
      await db.add('staff_links', [
        { businessId: r.business.id, userKey: user.userKey },
      ]);
      await mail(
        email,
        `You're invited to join ${r.business.name} on AMF for Business`,
        `Join ${r.business.name} team`,
        `<p>Hello <b>${esc(name)}</b>, you have been invited as a team member for <b>${esc(r.business.name)}</b>.</p>
        ${emailKeyValueTable(
          [
            ['Store', String(r.business.name)],
            ['Assigned Role', role],
            ['Sign-In Email', email],
          ],
          esc
        )}
        ${emailCallout('Sign in with this email and the password provided by your store owner.', 'slate')}`,
        'staff_invitation',
        { badge: 'TEAM INVITATION', badgeTone: 'emerald', cta: { label: 'Sign in to AMF Dashboard', url: SITE } }
      ).catch(() => null);
      return json({ id, name, email, role, active: 1 }, 201);
    },
  ],
  'PATCH /api/staff/:id': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const user = await find('users', 'id', ctx.params.id);
      if (!user || user.role !== 'staff' || user.businessId !== r.business.id)
        return error('Staff member not found.', 404);
      const input = (ctx.body || {}) as RecordData;
      const { id, ...record } = user;
      const next = {
        ...record,
        active: input.active === undefined ? record.active : input.active ? 1 : 0,
        staffRole: STAFF_ROLES.includes(String(input.role)) ? String(input.role) : record.staffRole,
      };
      const [ok] = await db.update('users', [{ id, record: next }]);
      if (!ok) return error('Could not update this staff member.', 500);
      return json({ id, name: user.name, email: user.email, role: next.staffRole, active: next.active ? 1 : 0 });
    },
  ],
  'DELETE /api/staff/:id': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const user = await find('users', 'id', ctx.params.id);
      if (!user || user.role !== 'staff' || user.businessId !== r.business.id)
        return error('Staff member not found.', 404);
      const links = (await rowsFor('staff_links', r.business.id)).filter(
        link => link.userKey === user.userKey
      );
      if (links.length)
        await db.delete('staff_links', links.map(link => link.id));
      await db.delete('users', [user.id]);
      return json({ deleted: true });
    },
  ],
  'GET /api/settings/payments': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const settings = await paymentSettingsFor(r.business.id);
      const owner = await userById(String(r.business.ownerId));
      return json({
        connected: Boolean(settings?.secretKey),
        publicKey: settings?.publicKey || '',
        secretHint: settings?.secretKey ? String(settings.secretKey).slice(-4) : '',
        orderEmail: r.business.orderEmail || owner?.email || r.business.email || '',
        bank: {
          bankName: settings?.bankName || '',
          accountName: settings?.accountName || '',
          accountNumber: settings?.accountNumber || '',
          note: settings?.bankNote || '',
        },
        acceptCod: settings ? settings.acceptCod !== false : true,
        flwOn: settings ? settings.flwOn !== false : true,
        bankOn: settings ? settings.bankOn !== false : true,
        paystack: {
          connected: Boolean(settings?.paystackSecret),
          publicKey: settings?.paystackPublic || '',
          secretHint: settings?.paystackSecret
            ? String(settings.paystackSecret).slice(-4)
            : '',
          on: settings ? settings.paystackOn !== false : true,
        },
      });
    },
  ],
  'PUT /api/settings/order-email': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const orderEmail = clean(((ctx.body || {}) as RecordData).orderEmail, 120).toLowerCase();
      if (orderEmail && !validEmail(orderEmail))
        return error('Enter a valid email address.', 400);
      const { id, ...record } = r.business;
      const [ok] = await db.update('businesses', [
        { id, record: { ...record, orderEmail } },
      ]);
      return ok ? json({ orderEmail }) : error('Could not save order alert email.', 500);
    },
  ],
  'PUT /api/settings/payments': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const input = (ctx.body || {}) as RecordData;
      const existing = await paymentSettingsFor(r.business.id);
      const secretKey = clean(input.secretKey, 200) || String(existing?.secretKey || '');
      const publicKey = clean(input.publicKey, 200);
      if (!secretKey.startsWith('FLWSECK'))
        return error('Paste your Flutterwave secret key. It starts with FLWSECK.', 400);
      const check = await flutterwave(secretKey, '/banks/NG');
      if (!check.ok)
        return error('Flutterwave did not accept this secret key. Check it in your Flutterwave dashboard.', 400);
      const kept: RecordData = { ...(existing || {}) };
      delete kept.id;
      const record = { ...kept, businessId: r.business.id, publicKey, secretKey, flwOn: true, updatedAt: nowIso() };
      if (existing) await db.update('payment_settings', [{ id: existing.id, record }]);
      else await db.add('payment_settings', [record]);
      return json({ connected: true, publicKey, secretHint: secretKey.slice(-4) });
    },
  ],
  'DELETE /api/settings/payments': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const existing = await paymentSettingsFor(r.business.id);
      if (existing) {
        const kept: RecordData = { ...existing, secretKey: '', publicKey: '' };
        delete kept.id;
        await db.update('payment_settings', [{ id: existing.id, record: kept }]);
      }
      return json({ connected: false, publicKey: '', secretHint: '' });
    },
  ],
  'PUT /api/settings/bank': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const input = (ctx.body || {}) as RecordData;
      const bankName = clean(input.bankName, 80);
      const accountName = clean(input.accountName, 120);
      const accountNumber = clean(input.accountNumber, 20).split(' ').join('');
      if (accountNumber || bankName || accountName) {
        if (!bankName || !accountName)
          return error('Enter the bank name and the account name.', 400);
        if (accountNumber.length !== 10 || Number.isNaN(Number(accountNumber)))
          return error('A Nigerian account number has 10 digits.', 400);
      }
      const acceptCod = input.acceptCod !== false;
      const existing = await paymentSettingsFor(r.business.id);
      if (!acceptCod && !accountNumber && !existing?.secretKey && !existing?.paystackSecret)
        return error('Keep at least one payment method turned on.', 400);
      const record: RecordData = {
        ...(existing || {}),
        businessId: r.business.id,
        bankName,
        accountName,
        accountNumber,
        bankNote: clean(input.note, 200),
        bankOn: Boolean(accountNumber),
        acceptCod,
        updatedAt: nowIso(),
      };
      delete record.id;
      if (existing) await db.update('payment_settings', [{ id: existing.id, record }]);
      else await db.add('payment_settings', [record]);
      return json({ saved: true });
    },
  ],
  'POST /api/orders/:id/mark-paid': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      const order = await find('orders', 'id', ctx.params.id);
      if (!order || order.businessId !== r.business.id)
        return error('Order not found.', 404);
      if (order.status === 'Pending payment')
        return error('This order is waiting for the online payment.', 400);
      const { id, ...record } = order;
      const next = {
        ...record,
        paymentStatus: 'paid',
        paidAt: nowIso(),
        status: record.status === 'New' ? 'Confirmed' : record.status,
      };
      const [ok] = await db.update('orders', [{ id, record: next }]);
      if (ok) {
        if (order.email)
          await mail(
            String(order.email),
            `Payment confirmed for order ${order.order_number} — ${r.business.name}`,
            'Payment confirmed',
            `<p>Hello <b>${esc(order.customer_name)}</b>, <b>${esc(r.business.name)}</b> has confirmed receipt of your payment.</p>
            ${emailKeyValueTable(
              [
                ['Order Number', String(order.order_number)],
                ['Store', String(r.business.name)],
                ['Amount Confirmed', naira(order.total)],
                ['Payment Status', 'Paid'],
              ],
              esc
            )}`,
            'customer_payment',
            {
              badge: 'PAYMENT CONFIRMED',
              badgeTone: 'emerald',
              brandTitle: String(r.business.name || 'AMF Store'),
              cta: {
                label: `Visit ${r.business.name}`,
                url: storeCustomerUrl(r.business),
              },
            }
          );
        const alertEmails = await merchantAlertEmails(r.business);
        for (const merchantEmail of alertEmails)
          await mail(
            merchantEmail,
            `Customer payment recorded for order ${order.order_number}`,
            'Customer payment confirmed',
            `<p>Payment for order <b>${esc(order.order_number)}</b> from <b>${esc(order.customer_name)}</b> has been recorded as paid.</p>
            ${emailKeyValueTable(
              [
                ['Order Number', String(order.order_number)],
                ['Customer', String(order.customer_name || 'Customer')],
                ['Amount', naira(order.total)],
                ['Status', 'Paid'],
              ],
              esc
            )}`,
            'customer_payment',
            { badge: 'PAID', badgeTone: 'emerald', brandTitle: String(r.business.name || 'AMF Merchant') }
          );
      }
      const waMeta = orderWhatsappConfirmation(r.business, next);
      return ok ? json({ ...next, id, ...waMeta }) : error('Could not update this order.', 500);
    },
  ],
  'PUT /api/settings/paystack': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const input = (ctx.body || {}) as RecordData;
      const existing = await paymentSettingsFor(r.business.id);
      const secret = clean(input.secretKey, 200) || String(existing?.paystackSecret || '');
      const publicKey = clean(input.publicKey, 200);
      if (!(secret.startsWith('sk_live_') || secret.startsWith('sk_test_')))
        return error('Paste your Paystack secret key. It starts with sk_live_ or sk_test_.', 400);
      const check = await paystack(secret, '/bank?country=nigeria&perPage=1');
      if (!check.ok)
        return error('Paystack did not accept this secret key. Check it in your Paystack dashboard.', 400);
      const record: RecordData = {
        ...(existing || {}),
        businessId: r.business.id,
        paystackSecret: secret,
        paystackPublic: publicKey,
        paystackOn: true,
        updatedAt: nowIso(),
      };
      delete record.id;
      if (existing) await db.update('payment_settings', [{ id: existing.id, record }]);
      else await db.add('payment_settings', [record]);
      return json({ connected: true, secretHint: secret.slice(-4), publicKey, on: true });
    },
  ],
  'DELETE /api/settings/paystack': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const existing = await paymentSettingsFor(r.business.id);
      if (existing) {
        const kept: RecordData = { ...existing, paystackSecret: '', paystackPublic: '' };
        delete kept.id;
        await db.update('payment_settings', [{ id: existing.id, record: kept }]);
      }
      return json({ connected: false, secretHint: '', publicKey: '', on: false });
    },
  ],
  'PUT /api/settings/toggles': [
    async ctx => {
      const r = await ownerBusiness(ctx);
      if (r.issue) return r.issue;
      const input = (ctx.body || {}) as RecordData;
      const existing = await paymentSettingsFor(r.business.id);
      if (!existing) {
        if (input.cod === false)
          return error('Add another payment method first. Keep at least one turned on.', 400);
        return json({ acceptCod: true });
      }
      const next: RecordData = { ...existing };
      delete next.id;
      if (input.flutterwave !== undefined) next.flwOn = Boolean(input.flutterwave);
      if (input.paystack !== undefined) next.paystackOn = Boolean(input.paystack);
      if (input.bank !== undefined) next.bankOn = Boolean(input.bank);
      if (input.cod !== undefined) next.acceptCod = Boolean(input.cod);
      const anyOn = [
        next.secretKey && next.flwOn !== false,
        next.paystackSecret && next.paystackOn !== false,
        next.bankName && next.accountNumber && next.bankOn !== false,
        next.acceptCod !== false,
      ].some(Boolean);
      if (!anyOn)
        return error('Keep at least one payment method turned on so customers can pay.', 400);
      next.updatedAt = nowIso();
      await db.update('payment_settings', [{ id: existing.id, record: next }]);
      return json({
        flwOn: next.flwOn !== false,
        paystackOn: next.paystackOn !== false,
        bankOn: next.bankOn !== false,
        acceptCod: next.acceptCod !== false,
      });
    },
  ],
  'GET /api/publish-readiness': [
    async ctx => {
      const r = await memberBusiness(ctx);
      if (r.issue) return r.issue;
      return json(await readiness(r.business));
    },
  ],
  'POST /api/public/apply-code': [
    async ctx => {
      const input = (ctx.body || {}) as RecordData;
      const business = await find('businesses', 'slug', clean(input.slug).toLowerCase());
      if (!business) return error('Store not found.', 404);
      const promo = await promoFor(business, clean(input.code, 40).toUpperCase(), Number(input.subtotal) || 0);
      if (promo.issue) return error(promo.issue, 400);
      return json({ name: promo.name, value: promo.value, type: promo.type });
    },
  ],
  'POST /api/public/subscribe': [
    async ctx => {
      const input = (ctx.body || {}) as RecordData;
      const business = await find('businesses', 'slug', clean(input.slug).toLowerCase());
      if (!business) return error('Store not found.', 404);
      if (!isLive(business)) return error('Sign-ups open once the store is live.', 403);
      const email = clean(input.email, 120).toLowerCase();
      if (!validEmail(email)) return error('Enter a valid email address.', 400);
      const exists = (await rowsFor('subscribers', business.id)).some(row => row.email === email);
      if (!exists) {
        await db.add('subscribers', [{ businessId: business.id, email, createdAt: nowIso() }]);
        await mail(
          email,
          `Welcome to ${business.name}!`,
          `Welcome to ${business.name}`,
          `<p>Thanks for subscribing to <b>${esc(business.name)}</b>! You'll be the first to know about new arrivals, restocks, and special offers.</p>`,
          'customer_welcome',
          {
            badge: 'WELCOME',
            badgeTone: 'emerald',
            brandTitle: String(business.name || 'AMF Store'),
            cta: { label: `Shop ${business.name}`, url: storeCustomerUrl(business) },
          }
        ).catch(() => null);
      }
      return json({ subscribed: true });
    },
  ],
  'POST /api/public/back-in-stock': [
    async ctx => {
      const input = (ctx.body || {}) as RecordData;
      const business = await find('businesses', 'slug', clean(input.slug).toLowerCase());
      if (!business) return error('Store not found.', 404);
      if (!isLive(business)) return error('Alerts open once the store is live.', 403);
      const email = clean(input.email, 120).toLowerCase();
      const productId = clean(input.productId, 200);
      if (!validEmail(email) || !productId)
        return error('Enter a valid email address.', 400);
      const waiters = await rowsFor('back_in_stock', business.id);
      if (!waiters.some(w => String(w.productId) === productId && String(w.email) === email)) {
        await db.add('back_in_stock', [{ businessId: business.id, productId, email, createdAt: nowIso() }]);
      }
      return json({ subscribed: true });
    },
  ],
  'POST /api/public/preorder': [
    async ctx => {
      const input = (ctx.body || {}) as RecordData;
      const business = await find('businesses', 'slug', clean(input.slug).toLowerCase());
      if (!business) return error('Store not found.', 404);
      if (!isLive(business)) return error('Pre-orders open once the store is live.', 403);
      const preorderCfg =
        business.preorder && typeof business.preorder === 'object'
          ? (business.preorder as RecordData)
          : null;
      if (preorderCfg && preorderCfg.enabled === false) {
        return error('Pre-orders are currently turned off for this store.', 403);
      }
      const productId = clean(input.productId, 200);
      if (!productId) return error('Select a product to pre-order.', 400);
      const products = await rowsFor('products', business.id);
      const product = products.find(
        p => String(p.id) === productId && p.status !== 'hidden'
      );
      if (!product) return error('This product could not be found.', 404);
      if (Number(product.stock || 0) > 0)
        return error('This product is currently in stock and ready to order normally.', 400);

      const name = clean(input.name, 100) || 'Customer';
      const whatsapp = clean(input.whatsapp || input.phone, 40);
      const waDigits = whatsapp.replace(/\D/g, '');
      const email = clean(input.email, 120).toLowerCase();
      if (waDigits.length < 7)
        return error('Enter a valid WhatsApp number.', 400);
      if (!validEmail(email))
        return error('Enter a valid email address.', 400);
      const quantity = Math.max(1, Math.min(99, Math.floor(Number(input.quantity) || 1)));
      const variant = clean(input.variant, 80);
      const note = clean(input.note, 300);

      const preorderNumber = `PRE-${randomUUID().slice(0, 8).toUpperCase()}`;
      const record: RecordData = {
        businessId: business.id,
        preorderNumber,
        productId: String(product.id),
        productName: String(product.name),
        price: Number(product.price || 0),
        quantity,
        variant,
        name,
        whatsapp,
        email,
        note,
        status: 'Pending',
        created_at: nowIso(),
      };
      const [id] = await db.add('preorders', [record]);
      if (!id) return error('Could not save your pre-order. Please try again.', 500);

      const waiters = await rowsFor('back_in_stock', business.id);
      if (!waiters.some(w => String(w.productId) === String(product.id) && String(w.email) === email)) {
        await db.add('back_in_stock', [{ businessId: business.id, productId: String(product.id), email, createdAt: nowIso() }]);
      }

      const ownerEmails = await merchantAlertEmails(business);
      const waChatDigits = waDigits.startsWith('0') ? '234' + waDigits.slice(1) : waDigits;
      const waHref = `https://wa.me/${waChatDigits}?text=${encodeURIComponent(
        `Hello ${name}, your pre-order (${preorderNumber}) for ${product.name} at ${business.name} is ready!`
      )}`;

      await pushOwner(
        business,
        `New pre-order: ${product.name}`,
        `${name} · WhatsApp ${whatsapp} · ${quantity} unit(s)`
      );

      for (const ownerEmail of ownerEmails) {
        await mail(
          ownerEmail,
          `New pre-order ${preorderNumber} for ${product.name}`,
          'New out-of-stock pre-order',
          `<p><b>${esc(name)}</b> submitted a pre-order for an out-of-stock item in <b>${esc(business.name)}</b>.</p>
          ${emailKeyValueTable(
            [
              ['Pre-order Ref', preorderNumber],
              ['Product', String(product.name)],
              ...(variant ? ([['Option / Variant', variant]] as Array<[string, string]>) : []),
              ['Quantity', String(quantity)],
              ['Customer', name],
              ['WhatsApp', whatsapp],
              ['Email', email],
              ...(note ? ([['Note', note]] as Array<[string, string]>) : []),
            ],
            esc
          )}`,
          'preorder_alert',
          {
            badge: 'NEW PRE-ORDER',
            badgeTone: 'amber',
            brandTitle: String(business.name || 'AMF Store'),
            cta: { label: 'Message Customer on WhatsApp', url: waHref },
          }
        ).catch(() => null);
      }

      await mail(
        email,
        `Pre-order received: ${product.name} — ${business.name}`,
        'Your pre-order is saved',
        `<p>Hello <b>${esc(name)}</b>, <b>${esc(business.name)}</b> received your pre-order request. We will notify you by WhatsApp and email as soon as <b>${esc(product.name)}</b> is restocked.</p>
        ${emailKeyValueTable(
          [
            ['Pre-order Ref', preorderNumber],
            ['Product', String(product.name)],
            ...(variant ? ([['Option / Variant', variant]] as Array<[string, string]>) : []),
            ['Quantity', String(quantity)],
            ['WhatsApp Collected', whatsapp],
            ['Email Collected', email],
          ],
          esc
        )}`,
        'preorder_confirmation',
        {
          badge: 'PRE-ORDER SAVED',
          badgeTone: 'indigo',
          brandTitle: String(business.name || 'AMF Store'),
          cta: { label: `Visit ${business.name}`, url: storeCustomerUrl(business) },
        }
      ).catch(() => null);

      return json({ id, ...record }, 201);
    },
  ],
  'POST /api/public/checkout': [
    async ctx => {
      const input = (ctx.body || {}) as RecordData;
      const business = await find('businesses', 'slug', clean(input.slug).toLowerCase());
      if (!business) return error('Store not found.', 404);
      if (!isLive(business)) return error('This store is not taking orders yet.', 403);
      const name = clean(input.name, 100);
      const phone = clean(input.phone, 30);
      const whatsappNum = clean(input.whatsapp || phone, 40);
      const address = clean(input.address, 300);
      if (!name || !phone || !address)
        return error('Enter your name, phone number and delivery address.', 400);
      const bookingDate = clean(input.bookingDate, 20);
      const bookingTime = clean(input.bookingTime, 40);
      const rawAvail =
        business.availability && typeof business.availability === 'object'
          ? (business.availability as Record<string, unknown>)
          : null;
      if (rawAvail && rawAvail.enabled !== false) {
        if (!bookingDate || !dayShortFromIsoDate(bookingDate) || !bookingTime)
          return error('Select an available appointment date and time slot.', 400);
        const dayShort = dayShortFromIsoDate(bookingDate);
        const openDays = Array.isArray(rawAvail.days) ? rawAvail.days.map(String) : WEEK_DAYS_LIST.slice(0, 6);
        if (openDays.length && !openDays.includes(dayShort))
          return error(`This merchant is not available on ${dayShort}. Please choose another day.`, 400);
        const validSlots = availabilitySlotsFor(rawAvail);
        if (validSlots.length && !validSlots.includes(bookingTime))
          return error('The selected time slot is unavailable. Please choose another time.', 400);
      } else if (bookingDate && !dayShortFromIsoDate(bookingDate)) {
        return error('Choose a valid booking date.', 400);
      }
      const lines = Array.isArray(input.items) ? (input.items as RecordData[]).slice(0, 50) : [];
      if (!lines.length) return error('Your cart is empty.', 400);
      const products = await rowsFor('products', business.id);
      const items: RecordData[] = [];
      for (const line of lines) {
        const quantity = Math.floor(Number(line.quantity));
        const product = products.find(
          p => String(p.id) === String(line.productId) && p.status !== 'hidden'
        );
        if (!product || !(quantity >= 1) || quantity > 99)
          return error('One of the items in your cart is no longer available.', 400);
        const wantsPreorder = Boolean(line.isPreorder || line.preorder);
        const preorderCfg =
          business.preorder && typeof business.preorder === 'object'
            ? (business.preorder as RecordData)
            : null;
        const preorderAllowed = !preorderCfg || preorderCfg.enabled !== false;
        const isPreorderLine = wantsPreorder && preorderAllowed && Number(product.stock || 0) <= 0;
        if (wantsPreorder && !preorderAllowed && Number(product.stock || 0) <= 0)
          return error(`Pre-orders are currently turned off for ${product.name}.`, 400);
        if (!isPreorderLine && Number(product.stock || 0) < quantity)
          return error(`${product.name} only has ${Number(product.stock || 0)} left.`, 400);
        items.push({
          productId: product.id,
          name: product.name,
          price: Number(product.price),
          quantity,
          variant: clean(line.variant, 80),
          isPreorder: isPreorderLine,
          bulkDiscount: normalizeProductDiscount(product.bulkDiscount),
        });
      }
      const zone = (await rowsFor('delivery', business.id)).find(
        d => d.state === clean(input.state) && d.enabled
      );
      if (!zone) return error('We do not deliver to that state yet.', 400);
      const subtotal = items.reduce((total, row) => total + row.price * row.quantity, 0);
      const qtyByProduct: Record<string, number> = {};
      for (const it of items) {
        const pid = String(it.productId);
        qtyByProduct[pid] = (qtyByProduct[pid] || 0) + Number(it.quantity || 0);
      }
      let bulkDiscount = 0;
      for (const it of items) {
        const cfg = it.bulkDiscount as { enabled: boolean; minQty: number; percent: number };
        const totalForProduct = qtyByProduct[String(it.productId)] || 0;
        if (cfg?.enabled && totalForProduct >= cfg.minQty) {
          const lineDisc = Math.round((Number(it.price) * Number(it.quantity) * cfg.percent) / 100);
          it.discount = lineDisc;
          it.discountPercent = cfg.percent;
          bulkDiscount += lineDisc;
        }
        delete it.bulkDiscount;
      }
      bulkDiscount = Math.min(subtotal, bulkDiscount);
      let promoDiscount = 0;
      let promoCode = '';
      const code = clean(input.code, 40).toUpperCase();
      if (code) {
        const promo = await promoFor(business, code, subtotal);
        if (promo.issue) return error(promo.issue, 400);
        promoDiscount = discountOf(promo, Math.max(0, subtotal - bulkDiscount));
        promoCode = code;
      }
      const discount = Math.min(subtotal, bulkDiscount + promoDiscount);
      const fee = Number(zone.fee || 0);
      const settings = await paymentSettingsFor(business.id);
      const hasFlw = Boolean(settings?.secretKey) && settings?.flwOn !== false;
      const hasPay =
        Boolean(settings?.paystackSecret) && settings?.paystackOn !== false;
      const hasBank =
        Boolean(settings?.bankName && settings?.accountNumber) &&
        settings?.bankOn !== false;
      const allowCod = settings ? settings.acceptCod !== false : true;
      const wanted = clean(input.method, 20);
      const available: Record<string, boolean> = {
        flutterwave: hasFlw,
        paystack: hasPay,
        bank: hasBank,
        cod: allowCod,
      };
      const order4 = ['flutterwave', 'paystack', 'cod', 'bank'];
      const method = wanted
        ? order4.includes(wanted) && available[wanted]
          ? wanted
          : ''
        : order4.find(key => available[key]) || '';
      if (!method)
        return error('Choose one of the payment methods this store accepts.', 400);
      const online = method === 'flutterwave' || method === 'paystack';
      const feeLater = online && business.deliveryPaidAtCheckout === false;
      const total = Math.max(0, subtotal - discount + (feeLater ? 0 : fee));
      const email = clean(input.email, 120);
      const base = returnBase(input.returnUrl);
      if (online && !validEmail(email)) return error('Enter a valid email address to pay online.', 400);
      if (online && !base) return error('Could not start payment. Please refresh and try again.', 400);
      const order: RecordData = {
        businessId: business.id,
        order_number: newOrderNumber(),
        customer_name: name,
        phone,
        whatsapp: whatsappNum,
        email,
        state: zone.state,
        city: clean(input.city, 100),
        address,
        landmark: clean(input.landmark, 150),
        instructions: clean(input.instructions, 300),
        bookingDate,
        bookingTime,
        hasPreorder: items.some(it => Boolean(it.isPreorder)),
        items,
        subtotal,
        discount,
        bulkDiscount,
        delivery_fee: fee,
        deliveryPayLater: feeLater,
        total,
        promoCode,
        status: online ? 'Pending payment' : 'New',
        paymentMethod:
          method === 'flutterwave'
            ? 'Flutterwave'
            : method === 'paystack'
              ? 'Paystack'
              : method === 'bank'
                ? 'Bank transfer'
                : 'Pay on delivery',
        paymentStatus: online ? 'pending' : method === 'bank' ? 'awaiting transfer' : 'unpaid',
        txRef: online ? `order-${business.id}-${Date.now()}-${randomUUID().slice(0, 8)}` : '',
        created_at: nowIso(),
      };
      const [orderId] = await db.add('orders', [order]);
      if (!orderId) return error('Could not place your order. Please try again.', 500);
      if (!online) {
        await finalizeOrder(business, order);
        const bank =
          method === 'bank' && settings
            ? {
                bankName: String(settings.bankName),
                accountName: String(settings.accountName || ''),
                accountNumber: String(settings.accountNumber),
                note: String(settings.bankNote || ''),
              }
            : null;
        return json(
          {
            orderNumber: order.order_number,
            total,
            online: false,
            method,
            bank,
            customerName: name,
            whatsapp: whatsappNum,
            paymentStatus: order.paymentStatus,
            bookingDate,
            bookingTime,
          },
          201
        );
      }
      if (method === 'paystack') {
        const init = await paystack(
          String(settings?.paystackSecret),
          '/transaction/initialize',
          'POST',
          {
            email,
            amount: Math.round(total * 100),
            reference: order.txRef,
            currency: 'NGN',
            callback_url: `${base}?store=${encodeURIComponent(String(business.slug))}&checkout=return&gateway=paystack`,
            metadata: { orderNumber: order.order_number, businessId: business.id },
          }
        );
        if (!init.ok || !init.output.data?.authorization_url) {
          await db.delete('orders', [orderId]);
          return error('Could not start the payment. Please try again.', 502);
        }
        return json(
          {
            paymentLink: init.output.data.authorization_url,
            orderNumber: order.order_number,
            total,
            online: true,
            customerName: name,
            deliveryPayLater: feeLater ? fee : 0,
          },
          201
        );
      }
      const link = await flutterwave(String(settings?.secretKey), '/payments', 'POST', {
        tx_ref: order.txRef,
        amount: total,
        currency: 'NGN',
        redirect_url: `${base}?store=${encodeURIComponent(String(business.slug))}&checkout=return`,
        customer: { email, name, phonenumber: phone },
        customizations: { title: business.name, description: `Order ${order.order_number}` },
        meta: { orderNumber: order.order_number, businessId: business.id },
      });
      if (!link.ok || !link.output.data?.link) {
        await db.delete('orders', [orderId]);
        return error('Could not start the payment. Please try again.', 502);
      }
      return json(
        { paymentLink: link.output.data.link, orderNumber: order.order_number, total, online: true, customerName: name, deliveryPayLater: feeLater ? fee : 0 },
        201
      );
    },
  ],
  'POST /api/public/order-paid': [
    async ctx => {
      const input = (ctx.body || {}) as RecordData;
      const business = await find('businesses', 'slug', clean(input.slug).toLowerCase());
      if (!business) return error('Store not found.', 404);
      const orderNumber = clean(input.orderNumber, 40).toUpperCase();
      if (!orderNumber) return error('Order number is missing.', 400);
      const order = (await rowsFor('orders', business.id)).find(
        row => String(row.order_number || '').toUpperCase() === orderNumber
      );
      if (!order) return error('Order not found.', 404);
      if (order.paymentStatus === 'paid') {
        return json({
          orderNumber: order.order_number,
          paymentStatus: 'paid',
          status: order.status,
          total: order.total,
          customerName: order.customer_name,
          paidAt: order.paidAt || null,
        });
      }
      const { id, ...record } = order;
      const payerName = clean(input.payerName, 100);
      const transferNote = clean(input.transferNote, 200);
      const customerMarkedPaidAt = String(record.customerMarkedPaidAt || nowIso());
      const next = {
        ...record,
        paymentStatus: 'awaiting confirmation',
        customerMarkedPaidAt,
        payerName: payerName || record.payerName || '',
        transferNote: transferNote || record.transferNote || '',
      };
      const [ok] = await db.update('orders', [{ id: String(id), record: next }]);
      if (!ok) return error('Could not record your transfer notice. Please try again.', 500);

      await pushOwner(
        business,
        `Payment notice: ${order.order_number}`,
        `${order.customer_name || 'Customer'} clicked "I've Paid" (${naira(order.total)}) — confirm transfer`
      );
      const alertEmails = await merchantAlertEmails(business);
      for (const oem of alertEmails) {
        await mail(
          oem,
          `Transfer confirmation needed: Order ${order.order_number} (${naira(order.total)})`,
          'Customer marked bank transfer as paid',
          `<p><b>${esc(order.customer_name)}</b> clicked <b>I've Paid</b> on bank transfer order <b>${esc(order.order_number)}</b> in <b>${esc(business.name)}</b>.</p>
          ${emailKeyValueTable(
            [
              ['Order Number', String(order.order_number)],
              ['Customer', String(order.customer_name || 'Customer')],
              ['WhatsApp / Phone', String(order.whatsapp || order.phone || '—')],
              ['Amount', naira(order.total)],
              ...(payerName ? ([['Sender Name', payerName]] as Array<[string, string]>) : []),
              ...(transferNote ? ([['Reference Note', transferNote]] as Array<[string, string]>) : []),
            ],
            esc
          )}
          ${emailCallout('Verify this credit in your bank account, then open Dashboard → Orders and click Confirm payment to email & send the WhatsApp confirmation.', 'amber')}`,
          'manual_transfer_notice',
          { badge: 'VERIFY TRANSFER', badgeTone: 'amber', brandTitle: String(business.name || 'AMF Merchant') }
        ).catch(() => null);
      }

      return json({
        orderNumber: next.order_number,
        paymentStatus: 'awaiting confirmation',
        status: next.status,
        total: next.total,
        customerName: next.customer_name,
        whatsapp: next.whatsapp || next.phone || '',
        customerMarkedPaidAt,
      });
    },
  ],
  'GET /api/public/order-status': [
    async ctx => {
      const q = (ctx.query || {}) as RecordData;
      const slugVal = clean(q.slug, 80).toLowerCase();
      const orderNumber = clean(q.orderNumber, 40).toUpperCase();
      const business = await find('businesses', 'slug', slugVal);
      if (!business) return error('Store not found.', 404);
      const order = (await rowsFor('orders', business.id)).find(
        row => String(row.order_number || '').toUpperCase() === orderNumber
      );
      if (!order) return error('Order not found.', 404);
      return json({
        orderNumber: order.order_number,
        status: order.status,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        paidAt: order.paidAt || null,
        customerMarkedPaidAt: order.customerMarkedPaidAt || null,
        total: order.total,
        customerName: order.customer_name,
      });
    },
  ],
  'POST /api/public/checkout/verify': [
    async ctx => {
      const input = (ctx.body || {}) as RecordData;
      const business = await find('businesses', 'slug', clean(input.slug).toLowerCase());
      if (!business) return error('Store not found.', 404);
      const txRef = clean(input.txRef, 200);
      const transactionId = clean(input.transactionId, 60);
      if (!txRef) return error('Payment details are missing.', 400);
      const order = (await rowsFor('orders', business.id)).find(
        row => row.txRef === txRef
      );
      if (!order || order.businessId !== business.id) return error('Order not found.', 404);
      const done = {
        orderNumber: order.order_number,
        total: order.total,
        online: true,
        customerName: order.customer_name,
        deliveryPayLater: order.deliveryPayLater ? Number(order.delivery_fee || 0) : 0,
        bookingDate: order.bookingDate || '',
        bookingTime: order.bookingTime || '',
      };
      if (order.paymentStatus === 'paid') return json(done);
      const settings = await paymentSettingsFor(business.id);
      if (order.paymentMethod === 'Paystack') {
        if (!settings?.paystackSecret)
          return error('Payments are not set up for this store.', 503);
        const verify = await paystack(
          String(settings.paystackSecret),
          `/transaction/verify/${encodeURIComponent(txRef)}`
        );
        const psTx = verify.output.data;
        if (
          !verify.ok ||
          psTx?.status !== 'success' ||
          psTx?.reference !== txRef ||
          Number(psTx?.amount) < Math.round(Number(order.total) * 100) ||
          (psTx?.currency && psTx.currency !== 'NGN')
        )
          return error('We could not confirm this payment. If you were charged, please contact the store.', 400);
        const { id: orderKey, ...orderRecord } = order;
        const paidOrder = {
          ...orderRecord,
          status: 'New',
          paymentStatus: 'paid',
          transactionId: String(psTx?.id || ''),
          paidAt: nowIso(),
        };
        await db.update('orders', [{ id: orderKey, record: paidOrder }]);
        await finalizeOrder(business, paidOrder);
        return json(done);
      }
      if (!settings?.secretKey) return error('Payments are not set up for this store.', 503);
      const check = await flutterwave(
        String(settings.secretKey),
        transactionId
          ? `/transactions/${encodeURIComponent(transactionId)}/verify`
          : `/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`
      );
      const tx = check.output.data;
      if (
        !check.ok ||
        tx?.status !== 'successful' ||
        tx?.tx_ref !== txRef ||
        Number(tx?.amount) < Number(order.total) ||
        tx?.currency !== 'NGN'
      )
        return error('We could not confirm this payment. If you were charged, please contact the store.', 400);
      const { id, ...record } = order;
      const paid = { ...record, status: 'New', paymentStatus: 'paid', transactionId: String(tx?.id || transactionId), paidAt: nowIso() };
      await db.update('orders', [{ id, record: paid }]);
      await finalizeOrder(business, paid);
      return json(done);
    },
  ],
}));

export const dailyHandler = async (_event: unknown) => {
  try {
    const entries: RecordData[] = [];
    let next: string | undefined;
    do {
      const page = await safeList('registry', { limit: PAGE, nextToken: next });
      entries.push(...page.items);
      next = page.nextToken;
    } while (next && entries.length < 150);
    for (const entry of entries) {
      const b = await getById(String(entry.businessId));
      if (!b) continue;
      const created = new Date(String(entry.createdAt)).getTime();
      const ageDays = (Date.now() - created) / 864e5;
      const email = String(entry.ownerEmail || '');
      const { id, ...record } = b;
      if (!b.paidUntil && !b.released && ageDays >= 3) {
        const oldSlug = String(b.slug);
        await db.update('businesses', [
          {
            id,
            record: {
              ...record,
              slug: 'released-' + keyOf(b.id).slice(0, 8),
              released: true,
              releasedSlug: oldSlug,
              published: false,
            },
          },
        ]);
        if (email)
          await mail(
            email,
            'Your AMF 3-day free trial ended & store link was released',
            'Trial ended — store link released',
            `<p>Your 3-day free trial ended without an active plan, so the reserved link <b>${esc(oldSlug)}</b> has been released.</p>
            ${emailCallout('Your merchant account is still active. Sign in anytime, pay for a plan, and pick a store link to publish.', 'amber')}`,
            'trial_expired',
            { badge: 'TRIAL ENDED', badgeTone: 'amber', cta: { label: 'Open AMF for Business', url: SITE } }
          );
      } else if (!b.paidUntil && !b.released && ageDays >= 2 && !b.remindedAt) {
        await db.update('businesses', [
          { id, record: { ...record, remindedAt: nowIso() } },
        ]);
        if (email)
          await mail(
            email,
            'Trial expiration reminder: 1 day left to keep your AMF store link',
            'Your free trial expires tomorrow',
            `<p>Your 3-day store trial for <b>${esc(b.name)}</b> (<b>${esc(b.slug)}.amfforbusiness.ng</b>) ends tomorrow.</p>
            ${emailCallout('Activate any AMF plan within the next 24 hours so your storefront link stays reserved.', 'amber')}`,
            'trial_expiration_reminder',
            { badge: 'TRIAL REMINDER', badgeTone: 'amber', cta: { label: 'Choose a plan now', url: SITE } }
          );
      } else if (b.paidUntil) {
        const left = (new Date(String(b.paidUntil)).getTime() - Date.now()) / 864e5;
        if (left <= 0 && b.paymentStatus === 'active') {
          await db.update('businesses', [
            { id, record: { ...record, paymentStatus: 'expired' } },
          ]);
          if (email)
            await mail(
              email,
              'Your AMF subscription has expired',
              'Subscription expired',
              `<p>Your <b>${esc(b.plan)}</b> plan on AMF for Business expired on <b>${esc(String(b.paidUntil).slice(0, 10))}</b>.</p>
              ${emailCallout('Renew from Billing &amp; Plan to bring your storefront back online immediately.', 'red')}`,
              'subscription_expired',
              { badge: 'EXPIRED', badgeTone: 'red', cta: { label: 'Renew your plan', url: SITE } }
            );
        } else if (left > 0 && left <= 14 && b.expiryNoticeFor !== b.paidUntil) {
          await db.update('businesses', [
            { id, record: { ...record, expiryNoticeFor: b.paidUntil } },
          ]);
          if (email) {
            const monthsTerm = Number(b.billingMonths || 6);
            const isAnnual = monthsTerm === 12;
            const isSixMonth = monthsTerm === 6;
            const category = isAnnual
              ? 'annual_renewal_reminder'
              : isSixMonth
                ? 'six_month_renewal_reminder'
                : 'subscription_expiring';
            const subj = isAnnual
              ? `Annual plan renewal reminder — ${b.name}`
              : isSixMonth
                ? `Six-month plan renewal reminder — ${b.name}`
                : 'Your AMF plan ends soon';
            const title = isAnnual
              ? 'Annual plan renewal reminder'
              : isSixMonth
                ? 'Six-month plan renewal reminder'
                : 'Your plan ends soon';
            await mail(
              email,
              subj,
              title,
              `<p>Your <b>${esc(b.plan)}</b> (${isAnnual ? 'Annual' : isSixMonth ? '6-Month' : `${monthsTerm}-Month`}) plan ends on <b>${esc(String(b.paidUntil).slice(0, 10))}</b>. Renew early to keep your store live without interruption.</p>`,
              category,
              { badge: isAnnual ? 'ANNUAL RENEWAL' : isSixMonth ? '6-MONTH RENEWAL' : 'EXPIRING SOON', badgeTone: 'amber', cta: { label: 'Renew or upgrade', url: SITE } }
            );
          }
        }
      }
      if (b.customDomain && b.domainExpiresAt) {
        const domLeft = (new Date(String(b.domainExpiresAt)).getTime() - Date.now()) / 864e5;
        if (domLeft <= 14 && b.domainExpiryNoticeFor !== b.domainExpiresAt) {
          await db.update('businesses', [
            { id, record: { ...record, domainExpiryNoticeFor: b.domainExpiresAt } },
          ]);
          if (email)
            await mail(
              email,
              domLeft <= 0
                ? `Custom domain expired: ${b.customDomain}`
                : `Custom domain expiring soon: ${b.customDomain}`,
              domLeft <= 0 ? 'Domain expired' : 'Domain expiring soon',
              `<p>Your custom domain <b>${esc(b.customDomain)}</b> ${domLeft <= 0 ? 'expired on' : 'expires on'} <b>${esc(String(b.domainExpiresAt).slice(0, 10))}</b>. Renew it from Billing &amp; Plan so visitors can keep reaching your store.</p>`,
              'domain_expiration',
              {
                badge: domLeft <= 0 ? 'DOMAIN EXPIRED' : 'DOMAIN NOTICE',
                badgeTone: domLeft <= 0 ? 'red' : 'amber',
                cta: { label: 'Open Billing & Plan', url: SITE },
              }
            );
        }
      }
      if (b.customDomain) {
        const sslDateStr = String(b.sslExpiresAt || b.domainExpiresAt || '');
        if (sslDateStr) {
          const sslLeft = (new Date(sslDateStr).getTime() - Date.now()) / 864e5;
          if (sslLeft <= 14 && b.sslExpiryNoticeFor !== sslDateStr) {
            await db.update('businesses', [
              { id, record: { ...record, sslExpiryNoticeFor: sslDateStr } },
            ]);
            if (email) {
              await mail(
                email,
                `Custom-domain SSL expiry warning: ${b.customDomain}`,
                'Custom-domain SSL expiry warning',
                `<p>The SSL/HTTPS certificate for your custom domain <b>${esc(b.customDomain)}</b> is due to expire on <b>${esc(sslDateStr.slice(0, 10))}</b>.</p>
                ${emailCallout('Verify your WhoGoHost DNS nameservers / CNAME target remains pointed to AMF so auto-SSL renews seamlessly.', 'amber')}`,
                'domain_ssl_warning',
                {
                  badge: 'SSL WARNING',
                  badgeTone: 'amber',
                  cta: { label: 'Inspect domain DNS', url: SITE },
                }
              );
            }
          }
        }
      }
    }
  } catch (e: any) {
    console.error('AMF_DAILY_ERROR', String(e?.stack || e));
  }
  return { statusCode: 200 };
};

export const weeklyHandler = async (_event: unknown) => {
  try {
    const entries: RecordData[] = [];
    let next: string | undefined;
    do {
      const page = await safeList('registry', { limit: PAGE, nextToken: next });
      entries.push(...page.items);
      next = page.nextToken;
    } while (next && entries.length < 150);
    for (const entry of entries) {
      const b = await getById(String(entry.businessId));
      if (!b || !paymentIsActive(b) || b.adminPaused) continue;
      const stats = await weeklyStats(b);
      await pushOwner(
        b,
        'Your week on AMF',
        `${stats.orders} orders · ${naira(stats.revenue)} in the last 7 days`
      );
      if (!entry.ownerEmail) continue;
      const to = String(entry.ownerEmail);
      const topPairs: Array<[string, string]> = stats.top.map(([name, value]) => [
        `${name} (${value.qty} sold)`,
        naira(value.revenue),
      ]);
      const codePairs: Array<[string, string]> = Object.entries(stats.codes).map(
        ([code, count]) => [`Code: ${code}`, `${count} use(s)`]
      );
      const weekOrders = (await rowsFor('orders', b.id)).filter(
        o => isSale(o) && new Date(o.created_at).getTime() >= Date.now() - 7 * 864e5
      );
      const avgOrderVal = stats.orders ? Math.round(stats.revenue / stats.orders) : 0;
      const statusMap: Record<string, number> = {};
      for (const o of weekOrders) {
        const st = String(o.status || 'New');
        statusMap[st] = (statusMap[st] || 0) + 1;
      }
      const statusPairs: Array<[string, string]> = Object.entries(statusMap).map(([k, v]) => [
        `Status: ${k}`,
        `${v} order(s)`,
      ]);

      await mail(
        to,
        `Weekly sales analysis & revenue report — ${b.name}`,
        'Weekly sales analysis & revenue report',
        `<p>Here is the 7-day sales analysis and revenue report for <b>${esc(b.name)}</b>.</p>
        ${emailKpiStrip(
          [
            { label: '7-Day Revenue', value: naira(stats.revenue) },
            { label: 'Avg Order', value: naira(avgOrderVal) },
            { label: 'Customers', value: String(stats.customers) },
          ],
          esc
        )}
        ${codePairs.length ? `<p style="margin:18px 0 6px;font-weight:700;">Discount Codes Used</p>${emailKeyValueTable(codePairs, esc)}` : ''}`,
        'weekly_sales_analysis',
        { badge: 'WEEKLY SALES', badgeTone: 'emerald', cta: { label: 'Open AMF Dashboard', url: SITE } }
      );
      await mail(
        to,
        `Weekly order report — ${b.name}`,
        'Weekly order report',
        `<p>Order fulfillment summary for <b>${esc(b.name)}</b> over the last 7 days.</p>
        ${emailKpiStrip([{ label: 'Total Orders', value: String(stats.orders) }], esc)}
        ${statusPairs.length ? emailKeyValueTable(statusPairs, esc) : '<p>No orders recorded in the last 7 days.</p>'}`,
        'weekly_order_report',
        { badge: 'ORDER REPORT', badgeTone: 'slate', cta: { label: 'Manage Orders', url: SITE } }
      );
      if (topPairs.length) {
        await mail(
          to,
          `Best-selling products report — ${b.name}`,
          'Best-selling products report',
          `<p>Your top performing products on <b>${esc(b.name)}</b> this week.</p>
          ${emailKeyValueTable(topPairs, esc)}`,
          'best_selling_products_report',
          { badge: 'BEST SELLERS', badgeTone: 'emerald', cta: { label: 'View Products', url: SITE } }
        );
      }
    }
  } catch (e: any) {
    console.error('AMF_WEEKLY_ERROR', String(e?.stack || e));
  }
  return { statusCode: 200 };
};

const DEFAULT_SEO_TITLE = 'AMF for Business — Launch Your Online Store in Minutes';
const DEFAULT_SEO_DESC =
  'Create a fast online storefront in Nigeria with AMF for Business. Accept Paystack, Flutterwave, and bank transfers, take pre-orders, book appointments, and connect your .com.ng domain.';

export const publicSitemapUrls = async (originInput: string) => {
  const baseOrigin = String(originInput || SITE).replace(/\/+$/, '');
  let originHost = '';
  try {
    originHost = new URL(baseOrigin).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    originHost = '';
  }
  const { b: hostBiz } = await resolveStoreForRequest({ host: originHost }).catch(
    () => ({ b: undefined })
  );
  if (hostBiz && isLive(hostBiz)) {
    const lastmod = String(hostBiz.updatedAt || '').slice(0, 10);
    return [
      {
        loc: `${baseOrigin}/`,
        ...(lastmod && /^\d{4}-\d{2}-\d{2}$/.test(lastmod) ? { lastmod } : {}),
        changefreq: 'daily',
        priority: '1.0',
      },
    ];
  }
  const urls: Array<{ loc: string; lastmod?: string; changefreq: string; priority: string }> = [
    { loc: `${baseOrigin}/`, changefreq: 'daily', priority: '1.0' },
  ];
  return urls;
};

const isPlatformRootHost = (host: string) =>
  !host ||
  host === 'localhost' ||
  host === '127.0.0.1' ||
  host === PLATFORM_ROOT_DOMAIN ||
  host.endsWith('.onrender.com') ||
  host.endsWith('.devtunnels.ms') ||
  host.endsWith('appdeploy.ai');

const resolveStoreForRequest = async ({
  slug,
  host,
}: {
  slug?: string;
  host?: string;
}): Promise<{ b?: RecordData; normHost: string; cleanSlug: string }> => {
  const cleanSlug = clean(slug, 120).toLowerCase();
  const normHost = normalizeDomainName(host);
  const hostSubSlug = !cleanSlug && normHost ? subdomainSlugOf(normHost) : '';
  const resolvedSlug = cleanSlug || hostSubSlug;
  let b: RecordData | undefined;
  if (resolvedSlug) {
    const ptr = await firstOf(`bs_${hash(resolvedSlug)}`);
    b = ptr?.ref ? await firstOf(`b_${ptr.ref}`) : undefined;
    if (!b) {
      b = await find('businesses', 'slug', resolvedSlug);
    }
  } else if (normHost && !isPlatformRootHost(normHost)) {
    const ptr = await firstOf(`dm_${hash(normHost)}`);
    if (ptr) b = await firstOf(`b_${ptr.ref}`);
    if (!b) {
      const orders = await listAllDomainOrders(300);
      const matchOrder = orders.find(
        o => normalizeDomainName(o.domain) === normHost && o.status === 'active'
      );
      if (matchOrder) {
        b = await getById(String(matchOrder.businessId));
        if (b) await setIndex(`dm_${hash(normHost)}`, String(b.businessKey));
      }
    }
  }
  return { b, normHost, cleanSlug };
};

export const resolveBootStoreForRequest = async ({
  slug,
  host,
}: {
  slug?: string;
  host?: string;
}) => {
  try {
    const { b, normHost } = await resolveStoreForRequest({ slug, host });
    if (b && b.slug) {
      const live = isLive(b);
      let initialData: RecordData | null = null;
      if (live) {
        const full = await buildPublicStorePayload(b, false);
        if (JSON.stringify(full).length <= 1_500_000) {
          initialData = full;
        } else {
          initialData = { ...full, products: [] };
        }
      }
      return {
        host: normHost,
        slug: String(b.slug),
        customDomain: String(b.customDomain || normHost || ''),
        live,
        initialData,
      };
    }
  } catch {
    // ignore and let client resolve via API
  }
  return null;
};

export const seoMetaForRequest = async ({
  slug,
  host,
  origin,
}: {
  slug?: string;
  host?: string;
  origin?: string;
}) => {
  const baseOrigin = String(origin || SITE).replace(/\/+$/, '');
  try {
    const { b, cleanSlug } = await resolveStoreForRequest({ slug, host });
    if (b && isLive(b)) {
      const siteCfg = (b.site && typeof b.site === 'object' ? b.site : {}) as RecordData;
      const name = String(b.name || 'AMF Store').trim();
      const shortTag = String(b.tagline || siteCfg.headline || '').replace(/\s+/g, ' ').trim();
      const longCopy = String(b.description || siteCfg.about || shortTag || '')
        .replace(/\s+/g, ' ')
        .trim();
      const desc =
        longCopy ||
        `Shop ${name} online — fast checkout, WhatsApp ordering, and delivery across Nigeria.`;
      const canonical = cleanSlug
        ? `${baseOrigin}/?store=${encodeURIComponent(String(b.slug || cleanSlug))}`
        : `${baseOrigin}/`;
      const img =
        typeof siteCfg.heroImage === 'string' && siteCfg.heroImage.startsWith('http')
          ? siteCfg.heroImage
          : '';
      const sameAs = [siteCfg.instagram, siteCfg.facebook]
        .map(v => String(v || '').trim())
        .filter(v => /^https?:\/\//i.test(v));
      const cleanTitle = shortTag
        ? `${name} — ${shortTag.slice(0, 70)}`
        : `${name} — Official Online Store`;
      return {
        siteName: name,
        title: cleanTitle,
        description: desc.slice(0, 160),
        canonical,
        image: img,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'Store',
          name,
          url: canonical,
          description: desc.slice(0, 300),
          ...(b.category ? { additionalType: String(b.category) } : {}),
          ...(b.phone ? { telephone: String(b.phone) } : {}),
          ...(b.email ? { email: String(b.email) } : {}),
          ...(img ? { image: img } : {}),
          ...(sameAs.length ? { sameAs } : {}),
        },
      };
    }
  } catch {
    // fall through to platform default
  }
  return {
    siteName: 'AMF for Business',
    title: DEFAULT_SEO_TITLE,
    description: DEFAULT_SEO_DESC,
    canonical: `${baseOrigin}/`,
    image: '',
    jsonLd: null,
  };
};
