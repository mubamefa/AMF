export const COLOR_CHOICES = [
  { name: 'Black', hex: '#111827' },
  { name: 'White', hex: '#ffffff' },
  { name: 'Cream', hex: '#f5f0e6' },
  { name: 'Brown', hex: '#78350f' },
  { name: 'Navy', hex: '#1e3a8a' },
  { name: 'Blue', hex: '#2563eb' },
  { name: 'Green', hex: '#15803d' },
  { name: 'Red', hex: '#dc2626' },
  { name: 'Burgundy', hex: '#881337' },
  { name: 'Pink', hex: '#ec4899' },
  { name: 'Gold', hex: '#ca8a04' },
  { name: 'Grey', hex: '#64748b' },
];

export const cssColorForName = name => {
  const clean = String(name || '').trim();
  if (!clean) return '';
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(clean)) return clean;
  const hit = COLOR_CHOICES.find(
    c => c.name.toLowerCase() === clean.toLowerCase()
  );
  if (hit) return hit.hex;
  if (/^[a-z]{3,20}$/i.test(clean)) return clean.toLowerCase();
  return '';
};

export const formatVariantLabel = (size, color) =>
  [String(size || '').trim(), String(color || '').trim()]
    .filter(Boolean)
    .join(' · ');

export function normalizeProductDiscount(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: Boolean(obj.enabled),
    minQty: Math.max(2, Math.min(999, Math.floor(Number(obj.minQty) || 3))),
    percent: Math.max(1, Math.min(90, Math.round(Number(obj.percent) || 10))),
  };
}

export function getProductDiscountBadge(product) {
  const cfg = normalizeProductDiscount(product?.bulkDiscount);
  if (!cfg.enabled) return '';
  return `Buy ${cfg.minQty}+ · ${cfg.percent}% off`;
}

export function evaluateCartProductDiscounts(cart = []) {
  const qtyByProduct = {};
  for (const row of cart || []) {
    const pid = String(row.id || row.productId || '');
    if (!pid) continue;
    qtyByProduct[pid] = (qtyByProduct[pid] || 0) + Math.max(0, Number(row.q ?? row.quantity ?? 0));
  }
  let amount = 0;
  const byProductMap = {};
  for (const row of cart || []) {
    const pid = String(row.id || row.productId || '');
    const cfg = normalizeProductDiscount(row.bulkDiscount);
    const totalQtyForProduct = qtyByProduct[pid] || 0;
    if (!cfg.enabled || totalQtyForProduct < cfg.minQty) continue;
    const qty = Math.max(0, Number(row.q ?? row.quantity ?? 0));
    const lineSub = Number(row.price || 0) * qty;
    const lineDisc = Math.round((lineSub * cfg.percent) / 100);
    if (lineDisc <= 0) continue;
    amount += lineDisc;
    if (!byProductMap[pid]) {
      byProductMap[pid] = {
        productId: pid,
        name: row.name || 'Item',
        percent: cfg.percent,
        minQty: cfg.minQty,
        qty: totalQtyForProduct,
        amount: 0,
      };
    }
    byProductMap[pid].amount += lineDisc;
  }
  return {
    amount,
    appliedItems: Object.values(byProductMap),
    qtyByProduct,
  };
}

export function normalizeQuantityDiscount(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const rulesRaw = Array.isArray(obj.rules) ? obj.rules : [];
  const rules = rulesRaw
    .map(r => ({
      minQty: Math.max(2, Math.min(999, Math.floor(Number(r?.minQty) || 0))),
      percent: Math.max(1, Math.min(90, Math.round(Number(r?.percent) || 0))),
    }))
    .filter(r => r.minQty >= 2 && r.percent >= 1)
    .sort((a, b) => a.minQty - b.minQty);

  const deduped = [];
  for (const r of rules) {
    const existing = deduped.find(x => x.minQty === r.minQty);
    if (existing) existing.percent = r.percent;
    else deduped.push(r);
  }

  return {
    enabled: Boolean(obj.enabled),
    label: String(obj.label || 'Quantity Discount').trim().slice(0, 60) || 'Quantity Discount',
    rules: deduped.length ? deduped.slice(0, 5) : [{ minQty: 3, percent: 10 }],
  };
}

export function evaluateQuantityDiscount(cfgRaw, totalQty, subtotal) {
  const cfg = normalizeQuantityDiscount(cfgRaw);
  if (!cfg.enabled || !cfg.rules.length || totalQty <= 0 || subtotal <= 0) {
    return {
      amount: 0,
      percent: 0,
      minQty: 0,
      label: cfg.label,
      nextRule: cfg.enabled ? cfg.rules[0] || null : null,
      rules: cfg.enabled ? cfg.rules : [],
    };
  }
  let matched = null;
  let nextRule = null;
  for (const rule of cfg.rules) {
    if (totalQty >= rule.minQty) matched = rule;
    else if (!nextRule) nextRule = rule;
  }
  if (!matched) {
    return {
      amount: 0,
      percent: 0,
      minQty: 0,
      label: cfg.label,
      nextRule,
      rules: cfg.rules,
    };
  }
  return {
    amount: Math.round((Number(subtotal) * matched.percent) / 100),
    percent: matched.percent,
    minQty: matched.minQty,
    label: cfg.label,
    nextRule,
    rules: cfg.rules,
  };
}

export const NOTICE_MODAL_TEMPLATES = {
  welcome: {
    id: 'welcome',
    name: 'Welcome Modal',
    subtitle: 'Warm store greeting for first-time shoppers',
    badge: 'WELCOME',
    defaultTitle: 'Welcome to our store!',
    defaultMessage:
      'Explore our newest pieces and everyday favourites. Need help choosing a size or colour? Chat with us anytime.',
    defaultCta: 'Start Shopping',
    accentBg: '#ecfdf5',
    accentBorder: '#6ee7b7',
    badgeBg: '#0c604d',
    badgeColor: '#ffffff',
    headerBg: 'linear-gradient(135deg, #0c604d 0%, #15392e 100%)',
    buttonBg: '#0c604d',
  },
  promo: {
    id: 'promo',
    name: 'Promo Announcement',
    subtitle: 'Highlight flash sales, bundle discounts & codes',
    badge: 'PROMO ANNOUNCEMENT',
    defaultTitle: 'Special Offer On Now!',
    defaultMessage:
      'Enjoy exclusive savings when you shop today — buy multiple items for automatic quantity discounts at checkout.',
    defaultCta: 'Shop Deals Now',
    accentBg: '#fffbeb',
    accentBorder: '#fcd34d',
    badgeBg: '#b45309',
    badgeColor: '#ffffff',
    headerBg: 'linear-gradient(135deg, #b45309 0%, #78350f 100%)',
    buttonBg: '#b45309',
  },
  warning: {
    id: 'warning',
    name: 'Store Warning / Alert',
    subtitle: 'Share important delivery, payment or safety notices',
    badge: 'IMPORTANT NOTICE',
    defaultTitle: 'Important Customer Notice',
    defaultMessage:
      'Please place orders and verify payment account details only on this official storefront. Dispatch times may vary during peak periods.',
    defaultCta: 'I Understand',
    accentBg: '#fef2f2',
    accentBorder: '#fca5a5',
    badgeBg: '#b91c1c',
    badgeColor: '#ffffff',
    headerBg: 'linear-gradient(135deg, #b91c1c 0%, #7f1d1d 100%)',
    buttonBg: '#b91c1c',
  },
};

export function normalizeNoticeModal(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const key = NOTICE_MODAL_TEMPLATES[obj.template] ? obj.template : 'welcome';
  const tpl = NOTICE_MODAL_TEMPLATES[key];
  return {
    enabled: Boolean(obj.enabled),
    template: key,
    badge: String(obj.badge ?? tpl.badge).trim().slice(0, 40) || tpl.badge,
    title: String(obj.title ?? tpl.defaultTitle).trim().slice(0, 120) || tpl.defaultTitle,
    message:
      String(obj.message ?? tpl.defaultMessage).trim().slice(0, 500) ||
      tpl.defaultMessage,
    ctaLabel: String(obj.ctaLabel ?? tpl.defaultCta).trim().slice(0, 40) || tpl.defaultCta,
  };
}
