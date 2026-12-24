import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock,
  Copy,
  CreditCard,
  Heart,
  Mail,
  Menu,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Send,
  Share2,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  ATELIER_CATEGORIES,
  atelierImageUrl,
  availabilitySummaryText,
  dayShortFromIso,
  formatTimeLabel,
} from './StorefrontAtelier';
import {
  NOTICE_MODAL_TEMPLATES,
  cssColorForName,
} from './storeExtras';

const money = value => '₦' + Number(value || 0).toLocaleString('en-NG');
const onlyDigits = value =>
  String(value || '')
    .split('')
    .filter(c => c >= '0' && c <= '9')
    .join('');

const waLink = (number, text) => {
  let digits = onlyDigits(number);
  if (digits.startsWith('0')) digits = '234' + digits.slice(1);
  return digits
    ? 'https://wa.me/' + digits + (text ? '?text=' + encodeURIComponent(text) : '')
    : '';
};

const tgLink = handle => {
  const name = String(handle || '')
    .trim()
    .replace('https://t.me/', '')
    .replace('@', '');
  return name ? 'https://t.me/' + name : '';
};

export default function StorefrontView({
  data,
  business,
  tier,
  industryKey,
  isService,
  serviceAvailability,
  serviceSlots,
  bookingDayValid,
  entered,
  enterStore,
  heroImage,
  picks,
  view,
  setView,
  menu,
  setMenu,
  setSearch,
  query,
  setQuery,
  category,
  setCategory,
  categories,
  visible,
  shown,
  setShown,
  cart,
  add,
  setCart,
  changeQty,
  subtotal,
  discount,
  bulkDiscount,
  promoDiscount,
  promo,
  code,
  setCode,
  applyCode,
  states,
  activeState,
  setState,
  delivery,
  deliveryNow,
  total,
  form,
  updateForm,
  methods,
  chosen,
  setMethod,
  payOnline,
  busy,
  placeOrder,
  success,
  setSuccess,
  product,
  openProduct,
  closeProduct,
  size,
  setSize,
  customSize,
  setCustomSize,
  useCustomSize,
  setUseCustomSize,
  supportsCustomSize,
  isWearableStore,
  updateCartVariant,
  sizeList,
  colour,
  setColour,
  colorList,
  noticeModal,
  showNoticeModal,
  dismissNoticeModal,
  addProduct,
  shareProduct,
  copyLink,
  productUrl,
  saved,
  setSaved,
  nav,
  notify,
  onUseDesign,
  slug,
  products,
  preorderEnabled,
  preorderContact,
  preorderTarget,
  preorderForm,
  preorderBusy,
  preorderDone,
  openPreorder,
  closePreorder,
  updatePreorderForm,
  submitPreorder,
  markManualPaid,
  markingPaid,
  transferPayer,
  setTransferPayer,
  refreshOrderStatus,
  checkingOrderStatus,
  ChatButtons,
  postJson,
}) {
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterDone, setNewsletterDone] = useState(false);
  const [copiedField, setCopiedField] = useState('');

  const copyBankField = (label, value) => {
    if (!value) return;
    navigator.clipboard?.writeText(String(value)).catch(() => {});
    setCopiedField(label);
    notify?.(`${label} copied`);
    setTimeout(() => setCopiedField(curr => (curr === label ? '' : curr)), 2000);
  };

  const matchedCat =
    ATELIER_CATEGORIES.find(
      c => c.name.toLowerCase() === String(business.category || '').toLowerCase()
    ) || ATELIER_CATEGORIES[0];
  const fallbackHero = atelierImageUrl(matchedCat.image, 1500);
  const slideUrls = Array.from(
    new Set([heroImage, ...picks.map(p => p.image)].filter(Boolean))
  );
  const heroSlides = slideUrls.length ? slideUrls : [fallbackHero];

  const brandName = business.name || 'AMF Store';
  const siteCfg = business.site && typeof business.site === 'object' ? business.site : {};
  const siteAccent = siteCfg.accent || '';
  const surfaceStyles = {
    ivory: { bg: '#f8f5ed', text: '#1f2922' },
    clean: { bg: '#ffffff', text: '#0f172a' },
    sand: { bg: '#f1ebe0', text: '#2a241d' },
    dark: { bg: '#171411', text: '#f4eee4' },
  }[siteCfg.surfaceTheme || 'auto'] || null;
  const customBgHex = /^#[0-9a-f]{6}$/i.test(String(siteCfg.backgroundColor || '').trim())
    ? String(siteCfg.backgroundColor).trim()
    : '';
  const customBgText = (() => {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(customBgHex);
    if (!m) return '';
    const lum = (0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16)) / 255;
    return lum < 0.52 ? '#f8fafc' : '#0f172a';
  })();
  const resolvedSurface = customBgHex
    ? { bg: customBgHex, text: customBgText }
    : surfaceStyles;
  const fontStyles = {
    editorial: { serif: "'Playfair Display', Georgia, serif", sans: "'DM Sans', system-ui, sans-serif" },
    modern: { serif: "'Manrope', system-ui, sans-serif", sans: "'Manrope', system-ui, sans-serif" },
    classic: { serif: "'DM Serif Display', Georgia, serif", sans: "'DM Sans', system-ui, sans-serif" },
    minimal: { serif: "system-ui, -apple-system, sans-serif", sans: "system-ui, -apple-system, sans-serif" },
  }[siteCfg.fontStyle || ''] || null;
  const btnRadius =
    siteCfg.buttonShape === 'square'
      ? '0px'
      : siteCfg.buttonShape === 'pill'
        ? '999px'
        : siteCfg.buttonShape === 'rounded'
          ? '10px'
          : '';
  const gridCols = ['2', '3', '4'].includes(String(siteCfg.gridCols || ''))
    ? String(siteCfg.gridCols)
    : '';
  const heroLayout = ['standard', 'centered', 'split', 'compact'].includes(String(siteCfg.heroLayout || ''))
    ? String(siteCfg.heroLayout)
    : 'standard';
  const showAnnouncement = siteCfg.showAnnouncement !== false && Boolean(siteCfg.label);
  const showNewsletter = siteCfg.showNewsletter !== false;

  const customSiteCss = [
    siteAccent
      ? `.amf-custom-site{--accent:${siteAccent};--amf-accent:${siteAccent}}
         .amf-custom-site .amf-storefront-hero-copy button,.amf-custom-site .amf-add-primary,.amf-custom-site .amf-card-buy:hover,.amf-custom-site .customer-announcement{background:${siteAccent};color:#fff;border-color:${siteAccent}}`
      : '',
    resolvedSurface
      ? `.amf-custom-site,.amf-custom-site .amf-starter-products,.amf-custom-site .amf-business-catalogue,.amf-custom-site .amf-pro-catalogue,.amf-custom-site .amf-starter-store-nav,.amf-custom-site .amf-business-store-nav,.amf-custom-site .amf-pro-store-nav{background:${resolvedSurface.bg}!important;color:${resolvedSurface.text}!important}`
      : '',
    fontStyles
      ? `.amf-custom-site{--amf-serif:${fontStyles.serif};--amf-sans:${fontStyles.sans};font-family:${fontStyles.sans}}
         .amf-custom-site h1,.amf-custom-site h2,.amf-custom-site h3,.amf-custom-site .amf-detail-price{font-family:${fontStyles.serif}}`
      : '',
    btnRadius
      ? `.amf-custom-site button,.amf-custom-site .amf-card-buy,.amf-custom-site .amf-add-primary,.amf-custom-site .amf-buy-secondary{border-radius:${btnRadius}}`
      : '',
    heroLayout === 'centered'
      ? `.amf-custom-site .amf-storefront-hero{text-align:center;justify-content:center}.amf-custom-site .amf-storefront-hero-copy{margin:0 auto;align-items:center}`
      : heroLayout === 'compact'
        ? `.amf-custom-site .amf-storefront-hero{min-height:340px!important;padding-top:42px!important;padding-bottom:42px!important}`
        : heroLayout === 'split'
          ? `@media(min-width:860px){.amf-custom-site .amf-storefront-hero.amf-hero-split{display:grid;grid-template-columns:1fr 1fr;gap:36px;align-items:center;padding:48px 6%;background:none}.amf-custom-site .amf-hero-split .amf-storefront-hero-media{position:relative;inset:auto;border-radius:14px;overflow:hidden;height:420px;order:2}.amf-custom-site .amf-hero-split .amf-storefront-hero-media img{opacity:1}.amf-custom-site .amf-hero-split .amf-storefront-hero-copy{order:1;color:inherit}}`
          : '',
    gridCols
      ? `@media(min-width:900px){.amf-custom-site .amf-starter-grid,.amf-custom-site .amf-business-grid,.amf-custom-site .amf-pro-grid{grid-template-columns:repeat(${gridCols}, minmax(0, 1fr))!important}}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const heroHeadline =
    siteCfg.headline || business.tagline || `Welcome to ${brandName}.`;
  const heroCopy =
    siteCfg.about ||
    business.description ||
    'Thoughtful pieces curated with care, delivered reliably across Nigeria.';
  const heroCta = siteCfg.button || 'SHOP THE COLLECTION';
  const totalCartQty = cart.reduce((sum, row) => sum + row.q, 0);
  const resolvedBulk = bulkDiscount || { amount: 0, percent: 0, minQty: 0, label: 'Quantity Discount', nextRule: null, rules: [] };
  const resolvedPromoDiscount =
    typeof promoDiscount === 'number'
      ? promoDiscount
      : Math.max(0, Number(discount || 0) - Number(resolvedBulk.amount || 0));
  const activeNoticeModal = noticeModal?.enabled ? noticeModal : null;
  const activeNoticeTpl = activeNoticeModal
    ? NOTICE_MODAL_TEMPLATES[activeNoticeModal.template] || NOTICE_MODAL_TEMPLATES.welcome
    : null;
  const zones = data.delivery || [];
  const paySummary = [
    methods.flutterwave && 'Card & transfer',
    methods.paystack && 'Paystack',
    methods.bank && 'Bank transfer',
    methods.cod && 'Pay on delivery',
  ]
    .filter(Boolean)
    .join(' · ');

  const closeMenu = () => {
    setMenu(false);
    setSearch(false);
  };

  const toggleWishlist = (e, id) => {
    e.stopPropagation();
    setSaved(items =>
      items.includes(id) ? items.filter(x => x !== id) : [...items, id]
    );
  };

  const handleNewsletter = async e => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    if (data.demo) {
      setNewsletterDone(true);
      notify('This is a demo. Newsletter sign-ups work on a live store.');
      return;
    }
    try {
      await postJson('/api/public/subscribe', { slug, email: newsletterEmail.trim() });
      setNewsletterDone(true);
      notify('You’re on the list. Watch your inbox!');
    } catch (err) {
      notify(err.message);
    }
  };

  const rawPreorderCfg =
    business.preorder && typeof business.preorder === 'object' ? business.preorder : null;
  const resolvedPreorderEnabled =
    typeof preorderEnabled === 'boolean'
      ? preorderEnabled
      : rawPreorderCfg
        ? rawPreorderCfg.enabled !== false
        : true;
  const resolvedPreorderContact = {
    whatsapp: String(
      preorderContact?.whatsapp ?? rawPreorderCfg?.whatsapp ?? business.whatsapp ?? business.phone ?? ''
    ).trim(),
    phone: String(
      preorderContact?.phone ?? rawPreorderCfg?.phone ?? business.phone ?? business.whatsapp ?? ''
    ).trim(),
    email: String(
      preorderContact?.email ?? rawPreorderCfg?.email ?? business.email ?? ''
    ).trim(),
    note: String(preorderContact?.note ?? rawPreorderCfg?.note ?? '').trim(),
  };

  const renderMerchantContactBlock = itemName => {
    const waHref = waLink(
      resolvedPreorderContact.whatsapp,
      itemName
        ? `Hello ${brandName}, I would like to ask about pre-ordering ${itemName}.`
        : `Hello ${brandName}, I have a question about a pre-order.`
    );
    const phoneDigits = onlyDigits(resolvedPreorderContact.phone);
    const hasContact = Boolean(
      waHref || phoneDigits || resolvedPreorderContact.email || resolvedPreorderContact.note
    );
    if (!hasContact) return null;
    return (
      <div
        style={{
          marginTop: 12,
          padding: '10px 12px',
          borderRadius: 8,
          border: '1px solid #e2e8f0',
          background: '#fff',
          display: 'grid',
          gap: 6,
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
          Contact {brandName} directly
        </div>
        {resolvedPreorderContact.note && (
          <div style={{ fontSize: 12, color: '#475569' }}>{resolvedPreorderContact.note}</div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 12.5 }}>
          {waHref && (
            <a
              href={waHref}
              target='_blank'
              rel='noreferrer'
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                color: '#047857',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              <MessageCircle size={14} /> WhatsApp ({resolvedPreorderContact.whatsapp})
            </a>
          )}
          {phoneDigits && (
            <a
              href={`tel:${resolvedPreorderContact.phone}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                color: '#0f172a',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              <Phone size={14} /> {resolvedPreorderContact.phone}
            </a>
          )}
          {resolvedPreorderContact.email && (
            <a
              href={`mailto:${resolvedPreorderContact.email}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                color: '#1d4ed8',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              <Mail size={14} /> {resolvedPreorderContact.email}
            </a>
          )}
        </div>
      </div>
    );
  };

  const renderPreorderForm = (targetItem, inModal = false) => {
    if (!targetItem) return null;
    if (!resolvedPreorderEnabled) {
      return (
        <div
          style={{
            marginTop: inModal ? 0 : 14,
            padding: 16,
            borderRadius: 10,
            border: '1px solid #d1d5db',
            background: '#f8fafc',
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <strong style={{ fontSize: 13.5, color: '#0f172a' }}>
              {targetItem.name}
            </strong>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 999,
                background: '#fee2e2',
                color: '#991b1b',
              }}
            >
              OUT OF STOCK
            </span>
          </div>
          <p style={{ margin: 0, fontSize: 12.5, color: '#475569' }}>
            This item is currently out of stock and pre-orders are turned off. Reach out to {brandName} using the contact details below to check when stock returns.
          </p>
          {renderMerchantContactBlock(targetItem.name)}
        </div>
      );
    }
    if (!updatePreorderForm || !submitPreorder) return null;
    const confirmed = Boolean(preorderDone);
    return (
      <div
        style={{
          marginTop: inModal ? 0 : 14,
          padding: 16,
          borderRadius: 10,
          border: '1px solid #d1d5db',
          background: '#f8fafc',
          textAlign: 'left',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <strong style={{ fontSize: 13.5, color: '#0f172a' }}>
            Pre-order: {targetItem.name}
          </strong>
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              padding: '2px 8px',
              borderRadius: 999,
              background: '#fef3c7',
              color: '#92400e',
            }}
          >
            OUT OF STOCK
          </span>
        </div>
        {confirmed ? (
          <div style={{ fontSize: 13, color: '#065f46', background: '#ecfdf5', padding: 12, borderRadius: 8, border: '1px solid #a7f3d0' }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>
              ✓ Pre-order saved ({preorderDone.preorderNumber})
            </div>
            <div>
              We collected your WhatsApp (<b>{preorderDone.whatsapp}</b>) and email (<b>{preorderDone.email}</b>) for{' '}
              <b>{preorderDone.quantity || 1} × {preorderDone.productName || targetItem.name}</b>. You will be alerted as soon as stock arrives.
            </div>
            {inModal && closePreorder && (
              <button
                type='button'
                className='amf-add-primary'
                style={{ marginTop: 12, padding: '8px 16px' }}
                onClick={closePreorder}
              >
                DONE
              </button>
            )}
          </div>
        ) : (
          <form
            onSubmit={e => {
              e.preventDefault();
              submitPreorder(targetItem);
            }}
            style={{ display: 'grid', gap: 10 }}
          >
            <p style={{ margin: 0, fontSize: 12.5, color: '#475569' }}>
              Currently out of stock ({money(targetItem.price)}). Enter your WhatsApp number and email address to proceed to checkout and pay for your pre-order.
            </p>
            <input
              value={preorderForm?.name || ''}
              onChange={e => updatePreorderForm('name', e.target.value)}
              placeholder='Your full name'
              style={{ padding: '9px 11px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff' }}
            />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
              <input
                required
                type='tel'
                value={preorderForm?.whatsapp || ''}
                onChange={e => updatePreorderForm('whatsapp', e.target.value)}
                placeholder='WhatsApp number (e.g. 0803...)'
                style={{ padding: '9px 11px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff' }}
              />
              <input
                required
                type='email'
                value={preorderForm?.email || ''}
                onChange={e => updatePreorderForm('email', e.target.value)}
                placeholder='Email address'
                style={{ padding: '9px 11px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff' }}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 8 }}>
              <input
                type='number'
                min={1}
                max={99}
                value={preorderForm?.quantity || 1}
                onChange={e => updatePreorderForm('quantity', e.target.value)}
                placeholder='Qty'
                style={{ padding: '9px 11px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff' }}
              />
              <input
                value={preorderForm?.note || ''}
                onChange={e => updatePreorderForm('note', e.target.value)}
                placeholder='Preferred variant, size, or delivery note (optional)'
                style={{ padding: '9px 11px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff' }}
              />
            </div>
            <button
              type='submit'
              className='amf-add-primary'
              disabled={preorderBusy}
              style={{ marginTop: 2 }}
            >
              {preorderBusy
                ? 'OPENING CHECKOUT…'
                : `PRE-ORDER & PAY · ${money(Number(targetItem.price || 0) * Math.max(1, Number(preorderForm?.quantity || 1)))}`}{' '}
              <ArrowRight size={15} />
            </button>
          </form>
        )}
        {renderMerchantContactBlock(targetItem.name)}
      </div>
    );
  };

  if (success) {
    const isBank = success.method === 'bank';
    const isBankWaiting = isBank && success.paymentStatus === 'awaiting confirmation';
    const isBankConfirmed = isBank && success.paymentStatus === 'paid';
    const isBankPayStep = isBank && !isBankWaiting && !isBankConfirmed;

    return (
      <main className={`atelier-customer-site ${tier} industry-${industryKey}`}>
        <ChatButtons
          whatsapp={business.whatsapp}
          telegram={business.telegram}
          message={`Hello ${brandName}, I just placed order ${success.orderNumber}.`}
        />
        <div
          className='amf-live-checkout-wrap'
          style={{ padding: 'clamp(16px, 4vw, 44px) 14px', minHeight: '75vh', display: 'flex', alignItems: 'center' }}
        >
          <div
            className='checkout-confirm'
            style={{
              width: '100%',
              maxWidth: 520,
              margin: '0 auto',
              padding: 'clamp(20px, 5vw, 34px) clamp(16px, 4vw, 28px)',
              borderRadius: 18,
              background: '#ffffff',
              color: '#0f172a',
              border: '1px solid #e2e8f0',
              boxShadow: '0 20px 50px rgba(15, 23, 42, 0.08)',
              boxSizing: 'border-box',
              textAlign: 'center',
            }}
          >
            <div
              className='order-success-mark'
              style={{
                margin: '0 auto 14px',
                width: 58,
                height: 58,
                borderRadius: 999,
                display: 'grid',
                placeItems: 'center',
                background: isBankWaiting ? '#fef3c7' : isBankPayStep ? '#ecfdf5' : '#dcfce7',
                color: isBankWaiting ? '#b45309' : '#0f766e',
                border: isBankWaiting ? '1px solid #fde68a' : '1px solid #a7f3d0',
              }}
            >
              {isBankWaiting ? <Clock size={28} /> : isBankPayStep ? <CreditCard size={26} /> : <Check size={28} />}
            </div>

            <span
              className='order-success-label'
              style={{
                display: 'inline-block',
                padding: '4px 12px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.08em',
                background: isBankWaiting ? '#fef3c7' : '#f1f5f9',
                color: isBankWaiting ? '#92400e' : '#334155',
                marginBottom: 10,
              }}
            >
              {success.online || isBankConfirmed
                ? 'PAYMENT CONFIRMED'
                : isBankWaiting
                  ? 'WAIT FOR PAYMENT CONFIRMATION'
                  : isBankPayStep
                    ? 'BANK TRANSFER PAYMENT'
                    : 'ORDER CONFIRMED'}
            </span>

            <h3 style={{ margin: '0 0 8px', fontSize: 'clamp(21px, 5vw, 26px)', lineHeight: 1.2 }}>
              {isBankWaiting
                ? 'Waiting for payment confirmation'
                : isBankConfirmed
                  ? `Payment confirmed, ${(success.customerName || form.name || 'Customer').split(' ')[0]}!`
                  : isBankPayStep
                    ? 'Complete your bank transfer'
                    : `Thank you, ${(success.customerName || form.name || 'Customer').split(' ')[0]}.`}
            </h3>

            <p style={{ margin: '0 0 18px', fontSize: 14, lineHeight: 1.55, color: '#475569' }}>
              Order <strong>{success.orderNumber}</strong> with <strong>{brandName}</strong>.{' '}
              {success.bookingDate && (
                <>
                  Scheduled for <strong>{success.bookingDate}</strong>
                  {success.bookingTime && (
                    <>
                      {' '}at <strong>{formatTimeLabel(success.bookingTime)}</strong>
                    </>
                  )}
                  .{' '}
                </>
              )}
              {success.online || isBankConfirmed
                ? 'Your payment has been confirmed.' +
                  (success.deliveryPayLater
                    ? ` Please pay ${money(success.deliveryPayLater)} for delivery when your order arrives.`
                    : '')
                : isBankWaiting
                  ? `We notified ${brandName} that you paid ${money(success.total)}. Hold on while the merchant confirms receipt — they will also notify you on WhatsApp (${success.whatsapp || form.whatsapp || form.phone || 'your number'}).`
                  : isBankPayStep
                    ? 'Transfer the exact amount below to the merchant account, then tap "I\'ve Paid".'
                    : 'You will pay when your order is delivered.'}
            </p>

            {isBankPayStep && success.bank && (
              <div style={{ display: 'grid', gap: 14, textAlign: 'left' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 11.5, color: '#166534', fontWeight: 600 }}>EXACT AMOUNT TO TRANSFER</div>
                    <strong style={{ fontSize: 'clamp(20px, 5vw, 24px)', color: '#14532d' }}>
                      {money(success.total)}
                    </strong>
                  </div>
                  <button
                    type='button'
                    onClick={() => copyBankField('Amount', String(success.total))}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid #86efac',
                      background: '#fff',
                      color: '#15803d',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <Copy size={13} /> {copiedField === 'Amount' ? 'Copied ✓' : 'Copy amount'}
                  </button>
                </div>

                <div
                  style={{
                    borderRadius: 14,
                    border: '1px solid #e2e8f0',
                    background: '#f8fafc',
                    padding: '14px',
                    display: 'grid',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', borderBottom: '1px solid #e2e8f0', paddingBottom: 10 }}>
                    <div>
                      <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>BANK NAME</div>
                      <strong style={{ fontSize: 14.5, color: '#0f172a' }}>{success.bank.bankName}</strong>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>ACCOUNT NAME</div>
                      <strong style={{ fontSize: 14.5, color: '#0f172a' }}>{success.bank.accountName}</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>ACCOUNT NUMBER</div>
                      <strong style={{ fontSize: 19, letterSpacing: '0.06em', color: '#0f172a', fontFamily: 'monospace' }}>
                        {success.bank.accountNumber}
                      </strong>
                    </div>
                    <button
                      type='button'
                      onClick={() => copyBankField('Account number', success.bank.accountNumber)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: '1px solid #cbd5e1',
                        background: '#fff',
                        color: '#0f172a',
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <Copy size={13} /> {copiedField === 'Account number' ? 'Copied ✓' : 'Copy account'}
                    </button>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', borderTop: '1px solid #e2e8f0', paddingTop: 10 }}>
                    <div>
                      <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>TRANSFER REFERENCE</div>
                      <strong style={{ fontSize: 14, color: '#0f172a' }}>{success.orderNumber}</strong>
                    </div>
                    <button
                      type='button'
                      onClick={() => copyBankField('Reference', success.orderNumber)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '7px 11px',
                        borderRadius: 8,
                        border: '1px solid #cbd5e1',
                        background: '#fff',
                        color: '#334155',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <Copy size={12} /> {copiedField === 'Reference' ? 'Copied ✓' : 'Copy ref'}
                    </button>
                  </div>

                  {success.bank.note && (
                    <div style={{ fontSize: 12.5, color: '#475569', background: '#fff', padding: '8px 10px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                      {success.bank.note}
                    </div>
                  )}
                </div>

                <div style={{ display: 'grid', gap: 10 }}>
                  <input
                    value={transferPayer || ''}
                    onChange={e => setTransferPayer && setTransferPayer(e.target.value)}
                    placeholder='Sender / account name you paid from (optional)'
                    style={{
                      width: '100%',
                      minHeight: 46,
                      padding: '10px 13px',
                      borderRadius: 10,
                      border: '1px solid #cbd5e1',
                      fontSize: 14,
                      background: '#fff',
                      boxSizing: 'border-box',
                    }}
                  />
                  <button
                    type='button'
                    disabled={markingPaid}
                    onClick={markManualPaid}
                    style={{
                      width: '100%',
                      minHeight: 50,
                      padding: '12px 18px',
                      borderRadius: 10,
                      border: 'none',
                      background: '#0f766e',
                      color: '#fff',
                      fontSize: 15,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      cursor: 'pointer',
                      boxShadow: '0 8px 20px rgba(15, 118, 110, 0.24)',
                    }}
                  >
                    {markingPaid ? 'SUBMITTING PAYMENT NOTICE…' : "I'VE PAID"} <Check size={18} />
                  </button>
                </div>
              </div>
            )}

            {isBankWaiting && (
              <div
                style={{
                  marginTop: 8,
                  padding: 16,
                  borderRadius: 14,
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  fontSize: 13.5,
                  color: '#78350f',
                  display: 'grid',
                  gap: 12,
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span>Order: <b>{success.orderNumber}</b></span>
                  <strong>{money(success.total)}</strong>
                </div>
                <div style={{ fontSize: 12.5, color: '#92400e' }}>
                  Status: <b>Awaiting merchant verification</b> (auto-refreshes every 10s)
                </div>
                <button
                  type='button'
                  disabled={checkingOrderStatus}
                  onClick={refreshOrderStatus}
                  style={{
                    width: '100%',
                    minHeight: 44,
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: '1px solid #f59e0b',
                    background: '#fff',
                    color: '#92400e',
                    fontSize: 13.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {checkingOrderStatus ? 'Checking status…' : 'Check Confirmation Status'}
                </button>
              </div>
            )}

            <div style={{ marginTop: 16 }}>
              <button
                type='button'
                onClick={() => {
                  setSuccess(null);
                  setView('shop');
                }}
                style={{
                  width: '100%',
                  minHeight: 46,
                  padding: '10px 20px',
                  borderRadius: 10,
                  border: isBankPayStep ? '1px solid #cbd5e1' : 'none',
                  background: isBankPayStep ? '#fff' : '#0f172a',
                  color: isBankPayStep ? '#334155' : '#fff',
                  fontSize: 13.5,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  cursor: 'pointer',
                }}
              >
                CONTINUE SHOPPING <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (!entered) {
    return (
      <section
        className={`atelier-customer-welcome full-viewport ${tier} industry-${industryKey}`}
        aria-label={`Welcome to ${brandName}`}
      >
        <div className='customer-welcome-showcase' aria-hidden='true'>
          {heroSlides.slice(0, 3).map((src, index) => (
            <div
              className='customer-welcome-slide'
              key={`${src}-${index}`}
              style={{ animationDelay: `${index * 4}s` }}
            >
              <img src={src} alt='' loading={index === 0 ? 'eager' : 'lazy'} decoding='async' />
            </div>
          ))}
        </div>
        <div className='customer-welcome-shade' />
        <div className='customer-welcome-content'>
          <span className='customer-welcome-brand'>{brandName}</span>
          {business.tagline && (
            <p
              style={{
                margin: 0,
                maxWidth: 480,
                color: 'rgba(255,255,255,0.88)',
                font: '17px/1.6 DM Sans, sans-serif',
              }}
            >
              {business.tagline}
            </p>
          )}
          <button type='button' className='customer-enter-store' onClick={enterStore}>
            ENTER STORE <ArrowRight size={17} />
          </button>
        </div>
      </section>
    );
  }

  const relatedProducts = product
    ? products.filter(
        row =>
          row.id !== product.id &&
          (!product.category || !row.category || row.category === product.category)
      )
    : [];

  return (
    <main className={`atelier-customer-site ${tier} industry-${industryKey} amf-custom-site`}>
      {customSiteCss && <style>{customSiteCss}</style>}
      {showAnnouncement && (
        <div className='customer-announcement'>{String(siteCfg.label).toUpperCase()}</div>
      )}
      <ChatButtons
        whatsapp={business.whatsapp}
        telegram={business.telegram}
        message={`Hello ${brandName}, I have a question about your store.`}
        onDemo={
          data.demo
            ? () =>
                notify(
                  'These buttons open your own WhatsApp and Telegram once you add them in My store.'
                )
            : undefined
        }
      />

      {data.demo && (
        <div className='amf-live-ownerbar'>
          <span>
            Demo · {business.category} ({tier.toUpperCase()} design)
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            {onUseDesign && (
              <button type='button' onClick={onUseDesign}>
                Use this design →
              </button>
            )}
            <button type='button' onClick={() => nav('templates')}>
              ← All designs
            </button>
          </div>
        </div>
      )}

      {data.owner && (
        <div className='amf-live-ownerbar'>
          <span>
            {data.preview
              ? 'Preview · only you can see this storefront until published.' +
                (data.needsUpgrade ? ` This design requires the ${data.designPlan} plan.` : '')
              : 'Your storefront is live. Viewing as owner.' +
                (data.needsUpgrade
                  ? ` Visitors see Starter until upgraded to ${data.designPlan}.`
                  : '')}
          </span>
          <button type='button' onClick={() => nav('dashboard')}>
            ← Back to dashboard
          </button>
        </div>
      )}

      {isService && serviceAvailability && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            flexWrap: 'wrap',
            padding: '8px 16px',
            fontSize: 12,
            letterSpacing: '0.03em',
            background: '#0f172a',
            color: '#f8fafc',
          }}
        >
          <CalendarDays size={14} />
          <span>
            <strong>Booking Hours:</strong> {availabilitySummaryText(serviceAvailability)}
            {serviceAvailability.slotMinutes ? ` (${serviceAvailability.slotMinutes} min sessions)` : ''}
          </span>
          {serviceAvailability.note && (
            <span style={{ opacity: 0.8 }}>· {serviceAvailability.note}</span>
          )}
        </div>
      )}

      {/* Navigation + Slide-out Editorial Menu */}
      {view === 'shop' && (
        <>
          {tier === 'starter' ? (
            <nav className='amf-starter-store-nav'>
              <button
                type='button'
                className='amf-store-menu-trigger'
                onClick={() => setMenu(v => !v)}
              >
                <Menu size={19} />
                <span>MENU</span>
              </button>
              <strong>{brandName}</strong>
              <button
                type='button'
                className='amf-store-bag-trigger'
                onClick={() => setView('cart')}
              >
                <ShoppingBag size={17} />
                <span>BAG ({totalCartQty})</span>
              </button>
            </nav>
          ) : tier === 'business' ? (
            <nav className='amf-business-store-nav'>
              <button
                type='button'
                className='amf-store-menu-trigger'
                onClick={() => setMenu(v => !v)}
              >
                <Menu size={19} />
                <span>MENU</span>
              </button>
              <div className='amf-business-wordmark'>
                {brandName}
                <small>EST. 2026</small>
              </div>
              <div className='amf-business-nav-actions'>
                <button
                  type='button'
                  aria-label='Saved items'
                  onClick={() =>
                    document
                      .getElementById('customer-products')
                      ?.scrollIntoView({ behavior: 'smooth' })
                  }
                >
                  <Heart size={17} />
                  <span>{saved.length}</span>
                </button>
                <button
                  type='button'
                  className='amf-store-bag-trigger'
                  onClick={() => setView('cart')}
                >
                  <ShoppingBag size={17} />
                  <span>BAG ({totalCartQty})</span>
                </button>
              </div>
            </nav>
          ) : (
            <nav className='amf-pro-store-nav'>
              <button
                type='button'
                className='amf-store-menu-trigger'
                onClick={() => setMenu(v => !v)}
              >
                <Menu size={19} />
                <span>MENU</span>
              </button>
              <div>
                <small>THE HOUSE OF</small>
                <strong>{brandName}</strong>
              </div>
              <button
                type='button'
                className='amf-store-bag-trigger'
                onClick={() => setView('cart')}
              >
                <span>BAG ({totalCartQty})</span>
                <ShoppingBag size={17} />
              </button>
            </nav>
          )}

          {menu && (
            <>
              <button
                type='button'
                className='amf-store-menu-backdrop'
                aria-label='Close menu'
                onClick={closeMenu}
              />
              <div className='amf-store-menu-panel'>
                <div className='amf-store-menu-heading'>
                  <div>
                    <small>EXPLORE {brandName.toUpperCase()}</small>
                    <strong>Find your way.</strong>
                  </div>
                  <button type='button' onClick={closeMenu} aria-label='Close menu'>
                    <X size={19} />
                  </button>
                </div>
                <button
                  type='button'
                  onClick={() => {
                    setCategory('All');
                    closeMenu();
                    document
                      .getElementById('customer-products')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  <span>01</span>
                  <b>SHOP ALL PRODUCTS</b>
                  <ArrowUpRight size={17} />
                </button>
                {categories.slice(1, 5).map((cat, idx) => (
                  <button
                    type='button'
                    key={cat}
                    onClick={() => {
                      setCategory(cat);
                      closeMenu();
                      document
                        .getElementById('customer-products')
                        ?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    <span>0{idx + 2}</span>
                    <b>{cat.toUpperCase()}</b>
                    <ArrowUpRight size={17} />
                  </button>
                ))}
                <button
                  type='button'
                  onClick={() => {
                    closeMenu();
                    setView('cart');
                  }}
                >
                  <span>•</span>
                  <b>SHOPPING BAG ({totalCartQty})</b>
                  <ArrowUpRight size={17} />
                </button>
                <button
                  type='button'
                  onClick={() => {
                    closeMenu();
                    document
                      .getElementById('mile-contact')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  <span>•</span>
                  <b>CONTACT STORE</b>
                  <ArrowUpRight size={17} />
                </button>
                <div className='amf-store-menu-foot'>
                  <span>MADE WITH CARE</span>
                  <span>POWERED BY AMF</span>
                </div>
              </div>
            </>
          )}

          {/* HERO SECTION */}
          {tier === 'starter' ? (
            <>
              <section className={`amf-starter-hero amf-storefront-hero amf-hero-${heroLayout}`}>
                <div className='amf-storefront-hero-media' aria-hidden='true'>
                  {heroSlides.slice(0, 3).map((src, index) => (
                    <div className='amf-storefront-hero-slide' key={`${src}-${index}`}>
                      <img src={src} alt='' loading={index === 0 ? 'eager' : 'lazy'} />
                    </div>
                  ))}
                </div>
                <div className='amf-starter-hero-copy amf-storefront-hero-copy'>
                  <h2>{heroHeadline}</h2>
                  <p>{heroCopy}</p>
                  <button
                    type='button'
                    onClick={() =>
                      document
                        .getElementById('customer-products')
                        ?.scrollIntoView({ behavior: 'smooth' })
                    }
                  >
                    {heroCta} <ArrowRight size={15} />
                  </button>
                </div>
              </section>
              <div className='amf-starter-benefits'>
                <span>
                  {zones.length
                    ? `DELIVERY TO ${zones.length} STATES`
                    : 'NATIONWIDE DELIVERY'}
                </span>
                <span>{paySummary ? paySummary.toUpperCase() : 'SECURE CHECKOUT'}</span>
                <span>DIRECT CUSTOMER SUPPORT</span>
              </div>
            </>
          ) : tier === 'business' ? (
            <section className={`amf-business-hero amf-storefront-hero amf-hero-${heroLayout}`}>
              <div className='amf-storefront-hero-media' aria-hidden='true'>
                {heroSlides.slice(0, 3).map((src, index) => (
                  <div className='amf-storefront-hero-slide' key={`${src}-${index}`}>
                    <img src={src} alt='' loading={index === 0 ? 'eager' : 'lazy'} />
                  </div>
                ))}
              </div>
              <div className='amf-business-hero-copy amf-storefront-hero-copy'>
                <h2>{heroHeadline}</h2>
                <p>{heroCopy}</p>
                <button
                  type='button'
                  onClick={() =>
                    document
                      .getElementById('customer-products')
                      ?.scrollIntoView({ behavior: 'smooth' })
                  }
                >
                  {heroCta} <ArrowUpRight size={15} />
                </button>
                <span>{(business.category || 'CURATED STORE').toUpperCase()}</span>
              </div>
            </section>
          ) : (
            <section className={`amf-pro-hero amf-storefront-hero amf-hero-${heroLayout}`}>
              <div className='amf-storefront-hero-media' aria-hidden='true'>
                {heroSlides.slice(0, 3).map((src, index) => (
                  <div className='amf-storefront-hero-slide' key={`${src}-${index}`}>
                    <img src={src} alt='' loading={index === 0 ? 'eager' : 'lazy'} />
                  </div>
                ))}
              </div>
              <div className='amf-pro-hero-copy amf-storefront-hero-copy'>
                <h2>{heroHeadline}</h2>
                <p>{heroCopy}</p>
                <button
                  type='button'
                  onClick={() =>
                    document
                      .getElementById('customer-products')
                      ?.scrollIntoView({ behavior: 'smooth' })
                  }
                >
                  {heroCta} <ArrowRight size={15} />
                </button>
                <span>
                  THE SIGNATURE EDIT / {(business.category || 'COLLECTION').toUpperCase()}
                </span>
              </div>
            </section>
          )}

          {/* PRODUCT CATALOGUE SECTION */}
          <section
            id='customer-products'
            className={
              tier === 'pro'
                ? 'amf-pro-catalogue'
                : tier === 'business'
                  ? 'amf-business-catalogue'
                  : 'amf-starter-products'
            }
          >
            {tier === 'business' ? (
              <div className='amf-business-catalogue-head'>
                <div>
                  <small>THE COLLECTION</small>
                  <h2>Shop the edit</h2>
                </div>
                <span>{String(visible.length).padStart(2, '0')} PIECES</span>
              </div>
            ) : tier === 'pro' ? (
              <div>
                <small>THE COLLECTION</small>
                <h2>Signature pieces</h2>
              </div>
            ) : (
              <div className='amf-section-intro'>
                <small>THE COLLECTION</small>
                <h2>Good things, gathered.</h2>
                <p>Explore our pieces and add your favourites to bag.</p>
              </div>
            )}

            {resolvedBulk.rules?.length > 0 && (
              <div
                style={{
                  margin: '14px 0 18px',
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  color: '#065f46',
                  fontSize: 13,
                  fontWeight: 600,
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 10,
                  alignItems: 'center',
                }}
              >
                <span>% {resolvedBulk.label || 'Quantity Discount'}:</span>
                <span>
                  {resolvedBulk.rules
                    .map(r => `Buy ${r.minQty}+ items → ${r.percent}% off`)
                    .join(' · ')}
                </span>
              </div>
            )}

            <div className='amf-filter-bar'>
              <div className='amf-cat-pills'>
                {categories.map(value => (
                  <button
                    type='button'
                    key={value}
                    className={category === value ? 'active' : ''}
                    onClick={() => setCategory(value)}
                  >
                    {value}
                  </button>
                ))}
              </div>
              <label className='amf-inline-search'>
                <Search size={14} />
                <input
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder='Search products...'
                />
                {query && (
                  <button
                    type='button'
                    onClick={() => setQuery('')}
                    aria-label='Clear search'
                    style={{ border: 0, background: 'transparent', padding: 0 }}
                  >
                    <X size={13} />
                  </button>
                )}
              </label>
            </div>

            {tier === 'starter' ? (
              <div className='amf-starter-grid'>
                {visible.slice(0, shown).map(row => (
                  <article key={row.id} onClick={() => openProduct(row)}>
                    <div>
                      {row.image ? (
                        <img
                          src={row.image}
                          alt={row.name}
                          loading={String(row.image).startsWith('data:') ? 'eager' : 'lazy'}
                        />
                      ) : (
                        <div className='amf-no-photo'>{(row.name || 'A').slice(0, 1)}</div>
                      )}
                      {!row.stock && (
                        <span className='amf-sold-tag'>
                          {resolvedPreorderEnabled ? 'PRE-ORDER' : 'OUT OF STOCK'}
                        </span>
                      )}
                      <button
                        type='button'
                        aria-label='Save item'
                        className={saved.includes(row.id) ? 'saved' : ''}
                        onClick={e => toggleWishlist(e, row.id)}
                      >
                        <Heart
                          size={16}
                          fill={saved.includes(row.id) ? 'currentColor' : 'none'}
                        />
                      </button>
                    </div>
                    <small>{(row.category || 'COLLECTION').toUpperCase()}</small>
                    <strong>{row.name}</strong>
                    <span>{money(row.price)}</span>
                    <button
                      type='button'
                      className='amf-card-buy'
                      onClick={e => {
                        e.stopPropagation();
                        if (row.stock) add({ ...row, q: 1 });
                        else if (resolvedPreorderEnabled && openPreorder) openPreorder(row);
                        else openProduct(row);
                      }}
                    >
                      {row.stock ? (
                        <>
                          ADD TO BAG <Plus size={13} />
                        </>
                      ) : resolvedPreorderEnabled ? (
                        <>
                          PRE-ORDER <ArrowUpRight size={13} />
                        </>
                      ) : (
                        <>
                          OUT OF STOCK <ArrowUpRight size={13} />
                        </>
                      )}
                    </button>
                  </article>
                ))}
              </div>
            ) : tier === 'business' ? (
              <div className='amf-business-grid'>
                {visible.slice(0, shown).map(row => (
                  <article key={row.id} onClick={() => openProduct(row)}>
                    <div className='amf-business-card-image'>
                      {row.image ? (
                        <img
                          src={row.image}
                          alt={row.name}
                          loading={String(row.image).startsWith('data:') ? 'eager' : 'lazy'}
                        />
                      ) : (
                        <div className='amf-no-photo'>{(row.name || 'A').slice(0, 1)}</div>
                      )}
                      {!row.stock && (
                        <span className='amf-sold-tag'>
                          {resolvedPreorderEnabled ? 'PRE-ORDER' : 'OUT OF STOCK'}
                        </span>
                      )}
                      <button
                        type='button'
                        aria-label='Save item'
                        className={saved.includes(row.id) ? 'saved' : ''}
                        onClick={e => toggleWishlist(e, row.id)}
                      >
                        <Heart
                          size={17}
                          fill={saved.includes(row.id) ? 'currentColor' : 'none'}
                        />
                      </button>
                    </div>
                    <small>{(row.category || 'CURATED').toUpperCase()}</small>
                    <div>
                      <strong>{row.name}</strong>
                      <b>{money(row.price)}</b>
                    </div>
                    <button
                      type='button'
                      className='amf-card-buy'
                      onClick={e => {
                        e.stopPropagation();
                        if (row.stock) add({ ...row, q: 1 });
                        else if (resolvedPreorderEnabled && openPreorder) openPreorder(row);
                        else openProduct(row);
                      }}
                    >
                      {row.stock ? (
                        <>
                          ADD TO BAG <ArrowUpRight size={14} />
                        </>
                      ) : resolvedPreorderEnabled ? (
                        <>
                          PRE-ORDER <ArrowUpRight size={14} />
                        </>
                      ) : (
                        <>
                          OUT OF STOCK <ArrowUpRight size={14} />
                        </>
                      )}
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <div className='amf-pro-grid'>
                {visible.slice(0, shown).map((row, index) => (
                  <article key={row.id} onClick={() => openProduct(row)}>
                    <div>
                      {row.image ? (
                        <img
                          src={row.image}
                          alt={row.name}
                          loading={String(row.image).startsWith('data:') ? 'eager' : 'lazy'}
                        />
                      ) : (
                        <div className='amf-no-photo'>{(row.name || 'A').slice(0, 1)}</div>
                      )}
                      {!row.stock && (
                        <span className='amf-sold-tag'>
                          {resolvedPreorderEnabled ? 'PRE-ORDER' : 'OUT OF STOCK'}
                        </span>
                      )}
                      <button
                        type='button'
                        aria-label='Save item'
                        className={saved.includes(row.id) ? 'saved' : ''}
                        onClick={e => toggleWishlist(e, row.id)}
                      >
                        <Heart
                          size={17}
                          fill={saved.includes(row.id) ? 'currentColor' : 'none'}
                        />
                      </button>
                      <span>
                        {String(index + 1).padStart(2, '0')} /{' '}
                        {String(visible.length).padStart(2, '0')}
                      </span>
                    </div>
                    <small>{(row.category || 'SIGNATURE').toUpperCase()}</small>
                    <h3>{row.name}</h3>
                    <strong>{money(row.price)}</strong>
                    <button
                      type='button'
                      className='amf-card-buy'
                      onClick={e => {
                        e.stopPropagation();
                        if (row.stock) add({ ...row, q: 1 });
                        else if (resolvedPreorderEnabled && openPreorder) openPreorder(row);
                        else openProduct(row);
                      }}
                    >
                      {row.stock ? (
                        <>
                          ADD TO BAG <ArrowUpRight size={14} />
                        </>
                      ) : resolvedPreorderEnabled ? (
                        <>
                          PRE-ORDER <ArrowUpRight size={14} />
                        </>
                      ) : (
                        <>
                          OUT OF STOCK <ArrowUpRight size={14} />
                        </>
                      )}
                    </button>
                  </article>
                ))}
              </div>
            )}

            {visible.length === 0 && (
              <p style={{ textAlign: 'center', padding: '40px 0', opacity: 0.7 }}>
                No products match “{query}”. Try a different search.
              </p>
            )}

            {visible.length > shown && (
              <div style={{ textAlign: 'center', marginTop: 34 }}>
                <button
                  type='button'
                  className='amf-store-bag-trigger'
                  onClick={() => setShown(count => count + 12)}
                >
                  SHOW MORE PRODUCTS
                </button>
              </div>
            )}
          </section>

          {/* NEWSLETTER SECTION */}
          {showNewsletter && (
            <section className='store-newsletter-section'>
            <div className='store-newsletter-copy'>
              <small>LETTERS FROM {brandName.toUpperCase()}</small>
              <h2>
                A little note,
                <br />
                <em>now and then.</em>
              </h2>
              <p>Get new arrivals and updates from {brandName}.</p>
            </div>
            {newsletterDone ? (
              <div className='store-newsletter-success'>
                <Check size={24} />
                <strong>You’re on the list.</strong>
                <span>Watch your inbox for updates from {brandName}.</span>
              </div>
            ) : (
              <form className='store-newsletter-form' onSubmit={handleNewsletter}>
                <label htmlFor='live-store-newsletter'>Your email address</label>
                <div>
                  <input
                    id='live-store-newsletter'
                    type='email'
                    value={newsletterEmail}
                    onChange={e => setNewsletterEmail(e.target.value)}
                    placeholder='you@example.com'
                    required
                  />
                  <button type='submit'>
                    JOIN <ArrowRight size={15} />
                  </button>
                </div>
              </form>
            )}
            </section>
          )}

          {/* FOOTER */}
          <footer id='mile-contact' className='customer-footer'>
            <div>
              <strong>{brandName}</strong>
              {siteCfg.footer && (
                <small style={{ display: 'block', marginTop: 4, opacity: 0.78 }}>
                  {siteCfg.footer}
                </small>
              )}
            </div>
            <div className='store-contact-links'>
              {(business.email || resolvedPreorderContact.email) && (
                <a href={`mailto:${business.email || resolvedPreorderContact.email}`}>
                  <Mail size={16} />
                  <span>{business.email || resolvedPreorderContact.email}</span>
                </a>
              )}
              {(business.phone || resolvedPreorderContact.phone) && (
                <a href={`tel:${business.phone || resolvedPreorderContact.phone}`}>
                  <Phone size={16} />
                  <span>{business.phone || resolvedPreorderContact.phone}</span>
                </a>
              )}
              {waLink(business.whatsapp || resolvedPreorderContact.whatsapp || business.phone) && (
                <a
                  href={waLink(
                    business.whatsapp || business.phone,
                    `Hello ${brandName}, I have a question.`
                  )}
                  target='_blank'
                  rel='noreferrer'
                >
                  <MessageCircle size={16} />
                  <span>WhatsApp</span>
                </a>
              )}
              {tgLink(business.telegram) && (
                <a href={tgLink(business.telegram)} target='_blank' rel='noreferrer'>
                  <Send size={16} />
                  <span>Telegram</span>
                </a>
              )}
              {siteCfg.instagram && (
                <a
                  href={`https://instagram.com/${String(siteCfg.instagram).replace(/^@/, '')}`}
                  target='_blank'
                  rel='noreferrer'
                >
                  <span>Instagram</span>
                </a>
              )}
              {siteCfg.facebook && (
                <a
                  href={
                    String(siteCfg.facebook).startsWith('http')
                      ? siteCfg.facebook
                      : `https://${siteCfg.facebook}`
                  }
                  target='_blank'
                  rel='noreferrer'
                >
                  <span>Facebook</span>
                </a>
              )}
            </div>
            <span className='powered-by-amf'>
              Powered by <b>AMF for Business</b>
            </span>
          </footer>
        </>
      )}

      {/* PRODUCT DETAIL VIEW */}
      {view === 'product' && product && (
        <section className='luxury-product-page'>
          <div className='luxury-product-header'>
            <button type='button' className='luxury-back-link' onClick={closeProduct}>
              <ArrowRight size={15} /> BACK TO COLLECTION
            </button>
            <strong>{brandName}</strong>
            <button
              type='button'
              className='luxury-cart-link'
              onClick={() => setView('cart')}
            >
              <ShoppingBag size={17} /> BAG ({totalCartQty})
            </button>
          </div>

          <div
            className={
              tier === 'pro'
                ? 'amf-detail-pro'
                : tier === 'business'
                  ? 'amf-detail-business'
                  : 'amf-detail-starter'
            }
          >
            <div className='amf-starter-photo'>
              {product.image ? (
                <img src={product.image} alt={product.name} />
              ) : (
                <div className='amf-no-photo' style={{ height: '100%' }}>
                  {(product.name || 'A').slice(0, 1)}
                </div>
              )}
            </div>

            <div className='amf-starter-detail'>
              <small>{(product.category || 'PRODUCT DETAILS').toUpperCase()}</small>
              <h1>{product.name}</h1>
              <strong className='amf-detail-price'>{money(product.price)}</strong>
              <p>
                {product.description ||
                  'A considered piece made for everyday use. Add it to your bag and check out whenever you are ready.'}
              </p>

              {(sizeList.length > 0 || supportsCustomSize) && (
                <div className='amf-option-row'>
                  <b>{supportsCustomSize ? 'SELECT OR ENTER YOUR SIZE' : 'SELECT OPTION'}</b>
                  {sizeList.length > 0 && (
                    <div>
                      {sizeList.map(value => (
                        <button
                          type='button'
                          key={value}
                          className={!useCustomSize && size === value ? 'chosen' : ''}
                          onClick={() => {
                            setUseCustomSize && setUseCustomSize(false);
                            setSize(value);
                          }}
                        >
                          {value}
                        </button>
                      ))}
                      {supportsCustomSize && (
                        <button
                          type='button'
                          className={useCustomSize ? 'chosen' : ''}
                          onClick={() => setUseCustomSize && setUseCustomSize(true)}
                        >
                          Custom size
                        </button>
                      )}
                    </div>
                  )}
                  {supportsCustomSize && (
                    <div style={{ marginTop: sizeList.length > 0 ? 10 : 6, display: 'grid', gap: 6, width: '100%', maxWidth: 340 }}>
                      <input
                        value={customSize || ''}
                        onChange={e => {
                          setCustomSize && setCustomSize(e.target.value);
                          setUseCustomSize && setUseCustomSize(Boolean(e.target.value.trim()));
                        }}
                        placeholder='Set your own size (e.g. EU 43, UK 9, XXL, Waist 34)'
                        style={{
                          padding: '9px 12px',
                          borderRadius: 8,
                          border: useCustomSize ? '1.5px solid var(--amf-accent, #0f766e)' : '1px solid rgba(15,23,42,0.2)',
                          fontSize: 13,
                          background: '#fff',
                        }}
                      />
                      <small style={{ fontSize: 11.5, opacity: 0.78 }}>
                        Active size: <b>{(useCustomSize ? customSize?.trim() : customSize?.trim() || size) || 'Not set yet'}</b>
                      </small>
                    </div>
                  )}
                </div>
              )}

              {Array.isArray(colorList) && colorList.length > 0 && (
                <div className='amf-option-row'>
                  <b>SELECT COLOR</b>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {colorList.map(value => {
                      const dot = cssColorForName(value);
                      const active = colour === value;
                      return (
                        <button
                          type='button'
                          key={value}
                          className={active ? 'chosen' : ''}
                          onClick={() => setColour && setColour(value)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
                        >
                          {dot && (
                            <span
                              style={{
                                width: 12,
                                height: 12,
                                borderRadius: '50%',
                                background: dot,
                                border: '1px solid rgba(15,23,42,0.25)',
                              }}
                            />
                          )}
                          <span>{value}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {isService && (
                <div className='amf-option-row' style={{ marginBottom: 16 }}>
                  <b>CHOOSE AVAILABLE DATE &amp; TIME</b>
                  <p style={{ fontSize: 12, margin: '4px 0 8px', opacity: 0.8 }}>
                    {availabilitySummaryText(serviceAvailability)}
                    {serviceAvailability?.note ? ` · ${serviceAvailability.note}` : ''}
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <input
                      type='date'
                      min={new Date().toISOString().slice(0, 10)}
                      value={form.bookingDate}
                      onChange={e => updateForm('bookingDate', e.target.value)}
                      style={{
                        padding: '9px 12px',
                        borderRadius: 6,
                        border: '1px solid rgba(15,23,42,0.2)',
                        fontSize: 13,
                        maxWidth: 220,
                      }}
                    />
                    {!bookingDayValid && (
                      <small style={{ color: '#dc2626', fontWeight: 600 }}>
                        Closed on {dayShortFromIso(form.bookingDate) || 'this day'}. Open:{' '}
                        {(serviceAvailability?.days || []).join(', ')}.
                      </small>
                    )}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {(serviceSlots || []).map(slot => (
                        <button
                          type='button'
                          key={slot.value}
                          className={form.bookingTime === slot.value ? 'chosen' : ''}
                          onClick={() => updateForm('bookingTime', slot.value)}
                        >
                          {slot.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {product.stock ? (
                <>
                  <button
                    type='button'
                    className='amf-add-primary'
                    onClick={addProduct}
                  >
                    {isService ? 'ADD SERVICE TO BOOKING' : 'ADD TO BAG'}{' '}
                    <ShoppingBag size={16} />
                  </button>
                  <button
                    type='button'
                    className='amf-buy-secondary'
                    onClick={() => {
                      if (addProduct()) setView(isService ? 'checkout' : 'cart');
                    }}
                  >
                    {isService ? 'BOOK TIME & CHECKOUT' : 'BUY NOW'}
                  </button>
                </>
              ) : (
                renderPreorderForm(product, false)
              )}

              <div
                style={{
                  marginTop: 18,
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 10,
                  fontSize: 12,
                  opacity: 0.85,
                }}
              >
                <span>
                  {product.stock
                    ? `${product.stock} in stock`
                    : resolvedPreorderEnabled
                      ? 'Out of stock · Pre-order available'
                      : 'Currently out of stock'}{' '}
                  · {methods.cod ? 'Pay on delivery available' : 'Delivery across Nigeria'}
                </span>
              </div>

              {waLink(
                business.whatsapp || business.phone,
                `Hello ${brandName}, I have a question about ${product.name}`
              ) && (
                <a
                  href={waLink(
                    business.whatsapp || business.phone,
                    `Hello ${brandName}, I have a question about ${product.name}`
                  )}
                  target='_blank'
                  rel='noreferrer'
                  className='amf-share-inline'
                  style={{ textDecoration: 'underline', marginTop: 16 }}
                >
                  <MessageCircle size={15} /> ORDER ON WHATSAPP
                </a>
              )}

              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 18 }}>
                <button type='button' className='amf-share-inline' style={{ margin: 0 }} onClick={shareProduct}>
                  <Share2 size={14} /> SHARE
                </button>
                <button type='button' className='amf-share-inline' style={{ margin: 0 }} onClick={copyLink}>
                  COPY LINK
                </button>
                <a
                  className='amf-share-inline'
                  style={{ margin: 0, textDecoration: 'none' }}
                  href={`https://wa.me/?text=${encodeURIComponent(`${product.name} ${productUrl()}`)}`}
                  target='_blank'
                  rel='noreferrer'
                >
                  WHATSAPP
                </a>
              </div>
            </div>
          </div>

          {relatedProducts.length > 0 && (
            <section className='luxury-related'>
              <div>
                <small>MORE FROM {brandName.toUpperCase()}</small>
                <h2>More to explore</h2>
              </div>
              <div className='luxury-related-grid'>
                {relatedProducts.slice(0, 4).map(row => (
                  <button type='button' key={row.id} onClick={() => openProduct(row)}>
                    {row.image ? (
                      <img src={row.image} alt={row.name} />
                    ) : (
                      <div className='amf-no-photo' style={{ aspectRatio: '0.85' }}>
                        {(row.name || 'A').slice(0, 1)}
                      </div>
                    )}
                    <span>{row.name}</span>
                    <strong>{money(row.price)}</strong>
                  </button>
                ))}
              </div>
            </section>
          )}
        </section>
      )}

      {/* SHOPPING BAG VIEW */}
      {view === 'cart' && (
        <section>
          <div className='luxury-product-header' style={{ padding: '0 6%' }}>
            <button
              type='button'
              className='luxury-back-link'
              onClick={() => setView('shop')}
            >
              <ArrowRight size={15} /> CONTINUE SHOPPING
            </button>
            <strong>{brandName}</strong>
            <span>BAG ({totalCartQty})</span>
          </div>

          <div className='amf-live-checkout-wrap'>
            <div className='amf-live-cart-grid'>
              <div>
                <h2 style={{ font: '400 36px var(--amf-serif)', margin: '0 0 18px' }}>
                  Your bag ({totalCartQty})
                </h2>
                {cart.length === 0 ? (
                  <div style={{ padding: '40px 0', color: '#6d7068' }}>
                    <p>Your bag is empty. Explore the collection to add items.</p>
                    <button
                      type='button'
                      className='amf-store-bag-trigger'
                      onClick={() => setView('shop')}
                    >
                      BROWSE COLLECTION
                    </button>
                  </div>
                ) : (
                  <>
                    {cart.map(row => (
                      <div
                        key={`${row.id}__${row.variant || ''}`}
                        className='amf-bag-starter-item'
                        style={{ margin: '0 0 16px', padding: '16px 0' }}
                      >
                        {row.image ? (
                          <img src={row.image} alt={row.name} />
                        ) : (
                          <div
                            className='amf-no-photo'
                            style={{ width: 115, height: 145 }}
                          >
                            {(row.name || 'A').slice(0, 1)}
                          </div>
                        )}
                        <div>
                          <small>
                            {row.isPreorder ? 'PRE-ORDER · ' : ''}
                            {row.variant ? `SIZE / OPTION: ${row.variant}` : row.category || 'ITEM'}
                          </small>
                          <strong>{row.name}</strong>
                          <b>{money(row.price * row.q)}</b>
                          {(isWearableStore || row.variant) && updateCartVariant && (
                            <input
                              value={row.variant || ''}
                              onChange={e => updateCartVariant(row.id, row.variant || '', e.target.value)}
                              placeholder='Set your size (e.g. EU 43, L, Waist 34)'
                              style={{
                                margin: '6px 0 8px',
                                padding: '6px 9px',
                                borderRadius: 6,
                                border: '1px solid #cbd5e1',
                                fontSize: 12,
                                maxWidth: 240,
                                background: '#fff',
                              }}
                            />
                          )}
                          <div>
                            <button type='button' onClick={() => changeQty(row.id, -1, row.variant)}>
                              −
                            </button>
                            {row.q}
                            <button type='button' onClick={() => changeQty(row.id, 1, row.variant)}>
                              +
                            </button>
                            <button
                              type='button'
                              style={{ marginLeft: 12, width: 'auto', padding: '0 8px', fontSize: 11 }}
                              onClick={() =>
                                setCart(items =>
                                  items.filter(
                                    item =>
                                      !(
                                        item.id === row.id &&
                                        (item.variant || '') === (row.variant || '')
                                      )
                                  )
                                )
                              }
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                    <button
                      type='button'
                      className='amf-store-bag-trigger'
                      onClick={() => setCart([])}
                    >
                      CLEAR BAG
                    </button>
                  </>
                )}
              </div>

              <aside className='amf-summary-card'>
                <h3>Order summary</h3>
                <div className='amf-summary-line'>
                  <span>Subtotal</span>
                  <b>{money(subtotal)}</b>
                </div>
                {resolvedBulk.amount > 0 && (
                  <div className='amf-summary-line' style={{ color: '#047857' }}>
                    <span>
                      {resolvedBulk.label} ({resolvedBulk.percent}% off · {resolvedBulk.minQty}+ items)
                    </span>
                    <b>−{money(resolvedBulk.amount)}</b>
                  </div>
                )}
                {!resolvedBulk.amount && resolvedBulk.nextRule && (
                  <div style={{ fontSize: 12, color: '#0f766e', background: '#f0fdf4', padding: '7px 10px', borderRadius: 8, margin: '6px 0' }}>
                    Add {Math.max(1, resolvedBulk.nextRule.minQty - totalCartQty)} more item(s) to unlock{' '}
                    <b>{resolvedBulk.nextRule.percent}% off</b> automatically!
                  </div>
                )}
                {resolvedPromoDiscount > 0 && promo && (
                  <div className='amf-summary-line'>
                    <span>{promo.name}</span>
                    <b>−{money(resolvedPromoDiscount)}</b>
                  </div>
                )}
                <div className='amf-summary-line'>
                  <span>Delivery</span>
                  <b>Calculated at checkout</b>
                </div>
                <div className='amf-summary-total'>
                  <span>Total</span>
                  <strong>{money(subtotal - discount)}</strong>
                </div>
                <button
                  type='button'
                  className='amf-add-primary'
                  disabled={!cart.length}
                  onClick={() => setView('checkout')}
                >
                  CONTINUE TO CHECKOUT <ArrowRight size={15} />
                </button>
              </aside>
            </div>
          </div>
        </section>
      )}

      {/* CHECKOUT VIEW */}
      {view === 'checkout' && (
        <section>
          <div className='luxury-product-header' style={{ padding: '0 6%' }}>
            <button
              type='button'
              className='luxury-back-link'
              onClick={() => setView('cart')}
            >
              <ArrowRight size={15} /> BACK TO BAG
            </button>
            <strong>{brandName}</strong>
            <span>CHECKOUT</span>
          </div>

          <div className='amf-live-checkout-wrap'>
            <div className='amf-live-cart-grid'>
              <div>
                <h2 style={{ font: '400 36px var(--amf-serif)', margin: '0 0 18px' }}>
                  {isService ? 'Booking details & payment' : 'Delivery & payment'}
                </h2>
                {isService && (
                  <div
                    style={{
                      marginBottom: 20,
                      padding: 16,
                      borderRadius: 10,
                      border: '1px solid #d1d5db',
                      background: '#f8fafc',
                    }}
                  >
                    <strong style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                      <Clock size={16} /> Select your available appointment time
                    </strong>
                    <p style={{ margin: '4px 0 12px', fontSize: 12.5, color: '#475569' }}>
                      Merchant availability: {availabilitySummaryText(serviceAvailability)}
                      {serviceAvailability?.note ? ` · ${serviceAvailability.note}` : ''}
                    </p>
                    <div style={{ display: 'grid', gap: 12 }}>
                      <label style={{ display: 'grid', gap: 5, fontSize: 12.5, fontWeight: 600 }}>
                        Preferred date
                        <input
                          type='date'
                          min={new Date().toISOString().slice(0, 10)}
                          value={form.bookingDate}
                          onChange={e => updateForm('bookingDate', e.target.value)}
                          style={{
                            padding: '10px 12px',
                            borderRadius: 8,
                            border: '1px solid #cbd5e1',
                            fontSize: 13.5,
                            maxWidth: 240,
                            background: '#fff',
                          }}
                        />
                      </label>
                      {!bookingDayValid && (
                        <small style={{ color: '#dc2626', fontWeight: 600 }}>
                          This merchant is unavailable on {dayShortFromIso(form.bookingDate) || 'this day'}. Open days:{' '}
                          {(serviceAvailability?.days || []).join(', ')}.
                        </small>
                      )}
                      <div>
                        <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                          Available time slots
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          {(serviceSlots || []).map(slot => {
                            const selectedSlot = form.bookingTime === slot.value;
                            return (
                              <button
                                key={slot.value}
                                type='button'
                                onClick={() => updateForm('bookingTime', slot.value)}
                                style={{
                                  padding: '7px 12px',
                                  borderRadius: 8,
                                  fontSize: 12.5,
                                  fontWeight: 600,
                                  border: selectedSlot ? '1px solid #0f766e' : '1px solid #cbd5e1',
                                  background: selectedSlot ? '#0f766e' : '#fff',
                                  color: selectedSlot ? '#fff' : '#0f172a',
                                  cursor: 'pointer',
                                }}
                              >
                                {slot.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                <div className='checkout-fields' style={{ margin: 0 }}>
                  {[
                    ['name', 'Full name'],
                    ['phone', 'Phone number'],
                    ['whatsapp', 'WhatsApp number (for confirmation)'],
                    ['email', 'Email address'],
                    ['city', 'City / area'],
                    ['address', 'Street address'],
                    ['landmark', 'Landmark (optional)'],
                  ].map(([key, label]) => (
                    <label key={key} className={key === 'address' ? 'field-wide' : ''}>
                      {label}
                      <input
                        value={form[key]}
                        onChange={e => updateForm(key, e.target.value)}
                        placeholder={label}
                      />
                    </label>
                  ))}
                  <label>
                    State
                    <select value={activeState} onChange={e => setState(e.target.value)}>
                      {states.map(row => (
                        <option key={row.state} value={row.state}>
                          {row.state}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className='field-wide'>
                    Delivery instructions (optional)
                    <textarea
                      value={form.instructions}
                      onChange={e => updateForm('instructions', e.target.value)}
                      placeholder='Gate code, preferred time, or other details'
                    />
                  </label>
                </div>

                <div className='checkout-payment' style={{ marginTop: 22 }}>
                  <strong>
                    <CreditCard size={16} /> Payment method
                  </strong>
                  <div>
                    {methods.flutterwave && (
                      <button
                        type='button'
                        className={chosen === 'flutterwave' ? 'selected' : ''}
                        onClick={() => setMethod('flutterwave')}
                      >
                        {chosen === 'flutterwave' && <Check size={13} />} Pay online (Flutterwave)
                      </button>
                    )}
                    {methods.paystack && (
                      <button
                        type='button'
                        className={chosen === 'paystack' ? 'selected' : ''}
                        onClick={() => setMethod('paystack')}
                      >
                        {chosen === 'paystack' && <Check size={13} />} Pay online (Paystack)
                      </button>
                    )}
                    {methods.bank && (
                      <button
                        type='button'
                        className={chosen === 'bank' ? 'selected' : ''}
                        onClick={() => setMethod('bank')}
                      >
                        {chosen === 'bank' && <Check size={13} />} Bank transfer
                      </button>
                    )}
                    {methods.cod && (
                      <button
                        type='button'
                        className={chosen === 'cod' ? 'selected' : ''}
                        onClick={() => setMethod('cod')}
                      >
                        {chosen === 'cod' && <Check size={13} />} Pay on delivery
                      </button>
                    )}
                  </div>
                  <p style={{ fontSize: 12.5, color: '#6d7068', margin: '0 0 16px' }}>
                    {payOnline
                      ? 'Card, bank transfer and USSD options open securely on the next screen.'
                      : chosen === 'bank'
                        ? 'Bank details appear once your order is placed. Include your order number as reference.'
                        : 'Pay when your order arrives.'}
                  </p>
                </div>

                <div>
                  <strong style={{ fontSize: 12 }}>Discount code</strong>
                  <div className='amf-promo-row'>
                    <input
                      value={code}
                      onChange={e => setCode(e.target.value.toUpperCase())}
                      placeholder='Enter promo code'
                    />
                    <button type='button' onClick={applyCode}>
                      APPLY
                    </button>
                  </div>
                  {promo && (
                    <small style={{ color: '#16834c', fontWeight: 700, display: 'block', marginTop: 6 }}>
                      ✓ {promo.name} applied
                    </small>
                  )}
                </div>
              </div>

              <aside className='amf-summary-card'>
                <h3>Order summary</h3>
                {cart.map(row => (
                  <div className='amf-summary-line' key={`${row.id}__${row.variant || ''}`}>
                    <span>
                      {row.name}
                      {row.variant ? ` (${row.variant})` : ''}
                      {row.isPreorder ? ' [Pre-order]' : ''} × {row.q}
                    </span>
                    <b>{money(row.price * row.q)}</b>
                  </div>
                ))}
                <div className='amf-summary-line' style={{ borderTop: '1px solid #e7e4dd', paddingTop: 10 }}>
                  <span>Subtotal</span>
                  <b>{money(subtotal)}</b>
                </div>
                {resolvedBulk.amount > 0 && (
                  <div className='amf-summary-line' style={{ color: '#047857' }}>
                    <span>
                      {resolvedBulk.label} ({resolvedBulk.percent}% off · {resolvedBulk.minQty}+ items)
                    </span>
                    <b>−{money(resolvedBulk.amount)}</b>
                  </div>
                )}
                {!resolvedBulk.amount && resolvedBulk.nextRule && (
                  <div style={{ fontSize: 12, color: '#0f766e', background: '#f0fdf4', padding: '7px 10px', borderRadius: 8, margin: '6px 0' }}>
                    Add {Math.max(1, resolvedBulk.nextRule.minQty - totalCartQty)} more item(s) to unlock{' '}
                    <b>{resolvedBulk.nextRule.percent}% off</b>!
                  </div>
                )}
                {resolvedPromoDiscount > 0 && promo && (
                  <div className='amf-summary-line'>
                    <span>{promo.name}</span>
                    <b>−{money(resolvedPromoDiscount)}</b>
                  </div>
                )}
                <div className='amf-summary-line'>
                  <span>Delivery · {activeState || 'Nigeria'}</span>
                  <b>
                    {deliveryNow === delivery
                      ? money(delivery)
                      : `${money(delivery)} · pay rider`}
                  </b>
                </div>
                {isService && form.bookingDate && (
                  <div className='amf-summary-line'>
                    <span>Appointment</span>
                    <b>
                      {form.bookingDate}
                      {form.bookingTime ? ` · ${formatTimeLabel(form.bookingTime)}` : ''}
                    </b>
                  </div>
                )}
                <div className='amf-summary-total'>
                  <span>Total</span>
                  <strong>{money(total)}</strong>
                </div>
                <button
                  type='button'
                  className='amf-add-primary'
                  disabled={
                    busy ||
                    !cart.length ||
                    (isService && (!form.bookingDate || !form.bookingTime || !bookingDayValid))
                  }
                  onClick={placeOrder}
                >
                  {busy
                    ? 'PROCESSING…'
                    : `${
                        cart.some(r => r.isPreorder)
                          ? payOnline
                            ? 'PAY & PRE-ORDER'
                            : 'PLACE PRE-ORDER'
                          : payOnline
                            ? isService
                              ? 'PAY & BOOK'
                              : 'PAY'
                            : isService
                              ? 'CONFIRM BOOKING'
                              : 'PLACE ORDER'
                      } · ${money(total)}`}{' '}
                  <ArrowRight size={15} />
                </button>
              </aside>
            </div>
          </div>
        </section>
      )}
      {preorderTarget && (
        <div
          role='dialog'
          aria-modal='true'
          aria-label={`Pre-order ${preorderTarget.name}`}
          onClick={closePreorder}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.56)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 460,
              background: '#fff',
              borderRadius: 14,
              padding: 18,
              boxShadow: '0 24px 48px rgba(0,0,0,0.22)',
              position: 'relative',
            }}
          >
            <button
              type='button'
              aria-label='Close pre-order form'
              onClick={closePreorder}
              style={{
                position: 'absolute',
                top: 12,
                right: 12,
                border: 0,
                background: 'transparent',
                cursor: 'pointer',
                padding: 4,
              }}
            >
              <X size={18} />
            </button>
            {renderPreorderForm(preorderTarget, true)}
          </div>
        </div>
      )}
      {showNoticeModal && activeNoticeModal && activeNoticeTpl && (
        <div
          role='dialog'
          aria-modal='true'
          aria-label={activeNoticeModal.title}
          onClick={dismissNoticeModal}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9998,
            background: 'rgba(15, 23, 42, 0.58)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 460,
              borderRadius: 16,
              overflow: 'hidden',
              background: '#fff',
              border: `1px solid ${activeNoticeTpl.accentBorder}`,
              boxShadow: '0 24px 56px rgba(15, 23, 42, 0.28)',
              position: 'relative',
            }}
          >
            <div style={{ background: activeNoticeTpl.headerBg, color: '#fff', padding: '20px 22px', position: 'relative' }}>
              <button
                type='button'
                aria-label='Close notification'
                onClick={dismissNoticeModal}
                style={{
                  position: 'absolute',
                  top: 12,
                  right: 12,
                  border: 0,
                  background: 'rgba(255,255,255,0.18)',
                  color: '#fff',
                  borderRadius: 999,
                  width: 30,
                  height: 30,
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
              <span
                style={{
                  display: 'inline-block',
                  fontSize: 10.5,
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  padding: '3px 9px',
                  borderRadius: 999,
                  background: 'rgba(255,255,255,0.2)',
                  color: '#fff',
                  marginBottom: 8,
                }}
              >
                {(activeNoticeModal.badge || activeNoticeTpl.badge).toUpperCase()}
              </span>
              <h2 style={{ margin: 0, fontSize: 22, color: '#fff', paddingRight: 28 }}>
                {activeNoticeModal.title}
              </h2>
            </div>
            <div style={{ padding: '20px 22px', display: 'grid', gap: 16 }}>
              <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.6, color: '#334155' }}>
                {activeNoticeModal.message}
              </p>
              <button
                type='button'
                onClick={dismissNoticeModal}
                style={{
                  background: activeNoticeTpl.buttonBg,
                  color: '#fff',
                  border: 0,
                  borderRadius: btnRadius || '10px',
                  padding: '12px 20px',
                  fontWeight: 700,
                  fontSize: 13.5,
                  cursor: 'pointer',
                }}
              >
                {activeNoticeModal.ctaLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
