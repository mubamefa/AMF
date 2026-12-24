import React, { useEffect, useState } from 'react';
import { api, auth as platformAuth, notifications } from '@appdeploy/client';
import './style.css';
import NewStorefront, {
  ChatButtons,
  waUrl,
  tgUrl,
  designTokens,
  familyOf,
} from './NewStorefront';
import BusinessSetup from './BusinessSetup';
import AdminPortal from './AdminPortal';
import FaqBot from './FaqBot';
import {
  COLOR_CHOICES,
  cssColorForName,
  normalizeQuantityDiscount,
  NOTICE_MODAL_TEMPLATES,
  normalizeNoticeModal,
} from './storeExtras';
import StorefrontAtelier, {
  ATELIER_CATEGORIES,
  DEFAULT_AVAILABILITY,
  WEEK_DAYS,
  atelierImageUrl,
  formatTimeLabel,
  generateTimeSlots,
  isServiceBusiness,
  productsForCategory,
  templateForAtelier,
} from './StorefrontAtelier';

const showDiag = (url, response) => {
  response
    .clone()
    .json()
    .catch(() => ({}))
    .then(out => {
      let box = document.getElementById('mile-diag');
      if (!box) {
        box = document.createElement('div');
        box.id = 'mile-diag';
        box.style.cssText =
          'position:fixed;left:12px;bottom:12px;z-index:99999;max-width:min(520px,calc(100vw - 24px));background:#1b1b1b;color:#fff;font:12px/1.4 Arial,sans-serif;padding:10px 14px;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.3)';
        document.body.appendChild(box);
      }
      box.textContent =
        'Problem: ' +
        url +
        ' → ' +
        response.status +
        (out.error ? ' · ' + out.error : '');
      clearTimeout(box._t);
      box._t = setTimeout(() => box.remove(), 15000);
    });
};
const nativeFetch = window.fetch.bind(window);
// Passwords travel as base64 so the hosting firewall never sees raw symbols.
const withPw = body => {
  if (!body || typeof body.password !== 'string') return body;
  const { password, ...rest } = body;
  const bytes = new TextEncoder().encode(password);
  let binary = '';
  bytes.forEach(b => {
    binary += String.fromCharCode(b);
  });
  return { ...rest, pw64: btoa(binary) };
};
// Every call to the MILE backend goes through the platform api client, which
// knows where the backend lives. The login token travels in the query string.
const apiFetch = async (url, init = {}) => {
  let path = url.startsWith('/') ? url : '/' + url;
  const method = String(init.method || 'GET').toUpperCase();
  const headers = new Headers(init.headers || {});
  const raw = headers.get('authorization') || '';
  const token = raw.startsWith('Bearer ') ? raw.slice(7) : '';
  if (token && token !== 'undefined' && token !== 'null')
    path +=
      (path.includes('?') ? '&' : '?') + '_t=' + encodeURIComponent(token);
  let body;
  if (init.body) {
    try {
      body = JSON.parse(init.body);
    } catch (e) {
      body = init.body;
    }
  }
  body = withPw(body);
  let status = 200;
  let data;
  try {
    const result =
      method === 'GET'
        ? await api.get(path)
        : method === 'POST'
          ? await api.post(path, body)
          : method === 'DELETE'
            ? await api.delete(path)
            : await api.put(path, body);
    data = result.data;
  } catch (e) {
    status = e?.response?.status || 500;
    data = e?.response?.data ?? { error: e?.message || 'Request failed' };
    if (
      typeof data !== 'object' ||
      data === null ||
      !(data.error || data.message)
    )
      data = {
        error:
          'Server problem (' +
          status +
          '): ' +
          (typeof data === 'string' ? data : JSON.stringify(data)).slice(0, 160),
      };
    else if (!data.error) data = { ...data, error: data.message };
  }
  return new Response(JSON.stringify(data ?? null), {
    status,
    headers: { 'content-type': 'application/json' },
  });
};
window.fetch = (input, init) =>
  (typeof input === 'string' &&
  (input.startsWith('api/') || input.startsWith('/api/'))
    ? apiFetch(input, init)
    : nativeFetch(input, init)
  ).then(response => {
    if (
      !response.ok &&
      typeof input === 'string' &&
      input.includes('api/') &&
      !input.includes('api/auth/') &&
      !input.includes('api/domains') &&
      !input.includes('api/store-by-domain')
    )
      showDiag(input, response);
    return response;
  });
const slugifyDesign = value =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const imageForCategory = (category, variant = 0) => {
  const c = String(category || '').toLowerCase();
  const groups = [
    [
      'shoe footwear',
      'photo-1542291026-7eec264c27ff',
      'photo-1495555961986-6d4c1ecb7be3',
      'photo-1460353581641-37baddab0fa2',
    ],
    [
      'bag accessor',
      'photo-1553062407-98eeb64c6a62',
      'photo-1584917865442-de89df76afd3',
      'photo-1590874103328-eac38a683ce7',
    ],
    [
      'jewel',
      'photo-1617038220319-276d3cfab638',
      'photo-1611652022419-a9419f74343d',
      'photo-1605100804763-247f67b3557e',
    ],
    [
      'fashion clothing',
      'photo-1483985988355-763728e1935b',
      'photo-1529139574466-a303027c1d8b',
      'photo-1539109136881-3be0616acf4b',
    ],
    [
      'beauty cosmetic skin',
      'photo-1522335789203-aabd1fc54bc9',
      'photo-1608248543803-ba4f8c70ae0b',
      'photo-1601049541289-9b1b7bbbfe19',
    ],
    [
      'hair barber wig',
      'photo-1560066984-138dadb4c035',
      'photo-1527799820374-dcf8d9d4a388',
      'photo-1595476108010-b4d1f102b1b1',
    ],
    [
      'perfume fragrance',
      'photo-1594035910387-fea47794261f',
      'photo-1541643600914-78b084683601',
      'photo-1592945403244-b3fbafd7f539',
    ],
    [
      'bakery cake food restaurant catering fast',
      'photo-1555939594-58d7cb561ad1',
      'photo-1509440159596-0249088772ff',
      'photo-1486427944299-d1955d23e34d',
    ],
    [
      'drink beverage grocery supermarket',
      'photo-1542838132-92c53300491e',
      'photo-1513558161293-cfaf765edfd4',
      'photo-1544145945-f90425340c7e',
    ],
    [
      'electronic phone technology software computer',
      'photo-1498049794561-7780e7231661',
      'photo-1511707171634-5f897ff02aa9',
      'photo-1519389950473-47ba0277781c',
    ],
    [
      'furniture home garden lifestyle',
      'photo-1600210492486-724fe5c67fb0',
      'photo-1600607687939-ce8a6c25118c',
      'photo-1616486338812-3dadae4b4ace',
    ],
    [
      'baby kid',
      'photo-1516627145497-ae6968895b75',
      'photo-1503919005314-30d93d07d823',
      'photo-1519689680058-324335c77eba',
    ],
    [
      'sport fitness',
      'photo-1517836357463-d25dfeac3438',
      'photo-1534438327276-14e5300c3a48',
      'photo-1571019613454-1cb2f99b2d8b',
    ],
    [
      'auto part automobile car',
      'photo-1492144534655-ae79c964c9d7',
      'photo-1503376780353-7e6692767b70',
      'photo-1486262715619-67b85e0b08d3',
    ],
    [
      'travel tourism hotel shortlet',
      'photo-1500530855697-b586d89ba3ee',
      'photo-1512453979798-5ea266f8880c',
      'photo-1566073771259-6a8506099945',
    ],
    [
      'real estate property construction',
      'photo-1600596542815-ffad4c1539a9',
      'photo-1600607687920-4e2a09cf159d',
      'photo-1600566753086-00f18fb6b3ea',
    ],
    [
      'agriculture poultry fish farming',
      'photo-1500382017468-9049fed747ef',
      'photo-1499529112087-3cb3b73cec95',
      'photo-1464226184884-fa280b87c399',
    ],
    [
      'logistics delivery',
      'photo-1586528116311-ad8dd3c8310d',
      'photo-1566576912321-d58ddd7a6088',
      'photo-1601584115197-04ecc0da31d7',
    ],
    [
      'health wellness pharmacy',
      'photo-1505751172876-fa1923c5c528',
      'photo-1576091160399-112ba8d25d1d',
      'photo-1579684385127-1ef15d508118',
    ],
    [
      'education school tutor',
      'photo-1503676260728-1c00da094a0b',
      'photo-1509062522246-3755977927d7',
      'photo-1427504494785-3a9ca7044f45',
    ],
    [
      'photo video event entertainment',
      'photo-1516035069371-29a1b244cc32',
      'photo-1511795409834-ef04bbd61622',
      'photo-1492684223066-81342ee5ff30',
    ],
    [
      'printing marketing service legal account consult creative manufact wholesale retail',
      'photo-1521737711867-e3b97375f902',
      'photo-1497366754035-f200968a6e72',
      'photo-1441986300917-64674bd600d8',
    ],
  ];
  const group = groups.find(([terms]) =>
    terms.split(' ').some(term => c.includes(term))
  );
  const choices = group
    ? group.slice(1)
    : [
        'photo-1470252649378-9c29740c9fa8',
        'photo-1500530855697-b586d89ba3ee',
        'photo-1521737711867-e3b97375f902',
      ];
  const index =
    (((Number(variant) || 0) % choices.length) + choices.length) %
    choices.length;
  return (
    'https://images.unsplash.com/' +
    choices[index] +
    '?auto=format&fit=crop&w=2200&q=88'
  );
};
const templates = [];
const designCategories = [
  'Fashion & Clothing',
  'Shoes & Footwear',
  'Bags & Accessories',
  'Jewelry',
  'Beauty & Cosmetics',
  'Hair & Barbing',
  'Skincare',
  'Food & Restaurant',
  'Fast Food',
  'Bakery & Cakes',
  'Catering',
  'Drinks & Beverages',
  'Supermarket & Grocery',
  'Electronics',
  'Phones & Accessories',
  'Furniture & Home Decor',
  'Baby & Kids',
  'Sports & Fitness',
  'Automobile',
  'Auto Parts',
  'Logistics & Delivery',
  'Travel & Tourism',
  'Hotels & Shortlets',
  'Real Estate',
  'Construction',
  'Agriculture',
  'Poultry',
  'Fish Farming',
  'Professional Services',
  'Legal',
  'Accounting',
  'Consulting',
  'Education',
  'Schools & Tutoring',
  'Health & Wellness',
  'Pharmacy',
  'Photography',
  'Videography',
  'Events',
  'Entertainment',
  'Printing',
  'Digital Marketing',
  'Technology',
  'Software',
  'Creative Services',
  'Manufacturing',
  'Wholesale',
  'Retail',
  'Ankara & Fabrics',
  'Tailoring & Fashion Design',
  'Wigs & Hair Extensions',
  'Perfumes & Fragrances',
  'Nail & Lash Studio',
  'Spa & Massage',
  'Gym & Fitness Studio',
  'Laptops & Computers',
  'Solar & Inverters',
  'Home Appliances',
  'Building Materials',
  'Interior Design',
  'Car Sales',
  'Mechanics & Auto Repair',
  'Cleaning & Laundry',
  'Event Planning',
  'Decorations & Rentals',
  'Books & Stationery',
  'Toys & Games',
  'Pet Supplies',
  'Frozen Foods & Meat',
  'Provisions & Mini Mart',
  'Water & Beverage Factory',
  'Farm Produce',
  'Cargo & Dispatch',
  'Music & Studio',
  'Art & Crafts',
  'Herbal Products',
  'Eyewear & Optical',
  'Gift Shop & Hampers',
  'Other',
];
designCategories.forEach((cat, j) =>
  ['Editorial', 'Modern', 'Bold'].forEach((style, i) =>
    templates.push({
      id: `${slugifyDesign(cat)}-${style.toLowerCase()}`,
      name: `${cat} ${style}`,
      cat,
      plan: i === 0 ? 'Starter' : i === 1 ? 'Business' : 'Pro',
      emoji: ['✦', '▦', '◈'][i],
      tone: ['cream', 'blue', 'charcoal'][i],
      layout: ['editorial', 'grid', 'service'][i],
      image: imageForCategory(cat, i),
      desc: `A ${style.toLowerCase()} Storefront Design for ${cat.toLowerCase()} businesses, with an image-led hero and a clear mobile shopping journey.`,
    })
  )
);
const templateType = id =>
  [
    'nova',
    'luxe',
    'atelier',
    'frame',
    'streetwear',
    'amara',
    'reverb',
    'monochrome',
    'vera',
    'scent',
  ].includes(id)
    ? 'editorial'
    : ['dine', 'habit', 'savour', 'mane', 'suede'].includes(id)
      ? 'service'
      : ['tech', 'motion'].includes(id)
        ? 'grid'
        : ['prime', 'hearth', 'oakwell', 'foundry'].includes(id)
          ? 'estate'
          : 'market';
const plans = {
  Starter: { price: '₦15,000', limit: 3, colour: 'starter' },
  Business: { price: '₦25,000', limit: 10, colour: 'business' },
  Pro: { price: '₦50,000', limit: Infinity, colour: 'pro' },
};
const level = { Starter: 0, Business: 1, Pro: 2 };
const planForTemplate = id =>
  String(id || '').endsWith('-bold')
    ? 'Pro'
    : String(id || '').endsWith('-modern')
      ? 'Business'
      : 'Starter';
const templateName = id =>
  templates.find(t => t.id === id)?.name || 'your design';
const money = n => '₦' + Number(n).toLocaleString('en-NG');
// AMF for Business support contacts, shown on the website.
const MILE_SUPPORT = { whatsapp: '', telegram: '' };
const AMF_ROOT_HOST = 'amfforbusiness.ng';
const RESERVED_SUBDOMAINS = new Set([
  'www',
  'api',
  'admin',
  'mail',
  'ftp',
  'smtp',
  'support',
]);
const isAmfHost = (host = window.location.hostname) => {
  const h = String(host || '')
    .toLowerCase()
    .replace(/^www\./, '')
    .split(':')[0];
  return h === AMF_ROOT_HOST || h.endsWith('.' + AMF_ROOT_HOST);
};
const subdomainSlugFromHost = host => {
  const clean = String(host || '')
    .toLowerCase()
    .replace(/^www\./, '')
    .split(':')[0];
  if (!clean.endsWith('.' + AMF_ROOT_HOST)) return '';
  const sub = clean.slice(0, -('.' + AMF_ROOT_HOST).length);
  if (!sub || sub.includes('.') || RESERVED_SUBDOMAINS.has(sub)) return '';
  return sub;
};
const isLiveBusiness = b =>
  Boolean(
    b &&
      b.onboardingComplete &&
      b.published &&
      !b.adminPaused &&
      b.paymentStatus === 'active'
  );
const sameOriginStorePreview = slug =>
  window.location.origin + window.location.pathname + '?store=' + slug;
const fallbackStoreLink = slug => {
  const clean = String(slug || '').trim().toLowerCase();
  if (!clean) return window.location.origin + window.location.pathname;
  if (isAmfHost()) return `https://${clean}.${AMF_ROOT_HOST}`;
  return window.location.origin + window.location.pathname + '?store=' + clean;
};
const domainPreviewLink = customDomain => {
  const dom = String(customDomain || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '');
  return (
    window.location.origin +
    window.location.pathname +
    '?domain=' +
    encodeURIComponent(dom)
  );
};
const storeLink = (slug, customDomain = '') => {
  const dom = String(customDomain || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '');
  if (dom) return 'https://' + dom;
  return fallbackStoreLink(slug);
};
const request = async (method, path, token, body) => {
  const response = await fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const out = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(out.error || 'Something went wrong. Please try again.');
  return out;
};
const demoData = t => {
  const names = [
    'Signature Pick',
    'Best Seller',
    'New Arrival',
    'Customer Favourite',
    'Limited Edition',
    'Everyday Essential',
  ];
  return {
    demo: true,
    preview: true,
    owner: false,
    live: false,
    online: false,
    deliveryAtCheckout: true,
    business: {
      name: 'Your ' + t.cat + ' Store',
      slug: 'demo',
      category: t.cat,
      template: t.id,
      tagline: 'A ' + t.name + ' storefront, ready for your products.',
      description: '',
      phone: '',
      whatsapp: '',
      email: '',
      site: {},
    },
    products: names.map((n, i) => ({
      id: 'demo-' + (i + 1),
      name: n,
      price: 8500 + i * 3500,
      stock: 12,
      category: ['Featured', 'New', 'Popular'][i % 3],
      description: 'Sample product. Replace this with your own.',
      image: imageForCategory(t.cat, i),
      options: [],
    })),
    delivery: [
      { state: 'Lagos', fee: 2000 },
      { state: 'Oyo', fee: 3500 },
    ],
  };
};
const SESSION_TIMEOUT_MS = 24 * 60 * 60 * 1000;
const hasValidStoredToken = () => {
  try {
    const t = localStorage.getItem('mile_token');
    const exp = Number(localStorage.getItem('mile_token_exp') || 0);
    if (!t || !exp || Date.now() > exp) {
      localStorage.removeItem('mile_token');
      localStorage.removeItem('mile_token_exp');
      return false;
    }
    return true;
  } catch (e) {
    return false;
  }
};

function Header({ nav, cart, auth, logout, authReady }) {
  const [open, setOpen] = useState(false);
  const hasToken = hasValidStoredToken();
  // Signed in, or a saved login is still being checked after a refresh.
  const loggedIn = Boolean(auth) || (!authReady && hasToken);
  useEffect(() => {
    setOpen(false);
  }, [loggedIn]);
  useEffect(() => {
    if (!open) return undefined;
    const close = event => {
      if (!event.target.closest || !event.target.closest('.mh-menu')) setOpen(false);
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [open]);
  if (loggedIn)
    return (
      <header className='mh-head mh-head-min'>
        <button className="brand" onClick={() => nav('home')}>
          <i>A</i> AMF <span>for Business</span>
        </button>
        <div className='mh-menu'>
          <button
            className='mh-menu-btn'
            aria-expanded={open}
            onClick={() => setOpen(value => !value)}
          >
            My store ▾
          </button>
          {open && (
            <div className='mh-menu-list'>
              {auth?.business && (
                <>
                  <button
                    disabled={!auth}
                    onClick={() => {
                      setOpen(false);
                      nav('dashboard');
                    }}
                  >
                    Dashboard
                  </button>
                  <button
                    disabled={!auth}
                    onClick={() => {
                      setOpen(false);
                      nav('store');
                    }}
                  >
                    View my store
                  </button>
                </>
              )}
              {auth?.user?.role === 'admin' && (
                <button
                  disabled={!auth}
                  onClick={() => {
                    setOpen(false);
                    nav('platform-admin');
                  }}
                >
                  Admin portal
                </button>
              )}
              <button
                disabled={!auth}
                onClick={() => {
                  setOpen(false);
                  logout();
                }}
              >
                Log out
              </button>
            </div>
          )}
        </div>
      </header>
    );
  return (
    <header className='mh-head'>
      <button className="brand" onClick={() => nav('home')}>
        <i>A</i> AMF <span>for Business</span>
      </button>
      <nav>
        {['home', 'features', 'pricing', 'templates', 'about', 'contact'].map(
          x => (
            <button onClick={() => nav(x)} key={x}>
              {x === 'templates' ? 'Designs' : x[0].toUpperCase() + x.slice(1)}
            </button>
          )
        )}
      </nav>
      <div className="headActions">
        <button className="linkBtn loginBtn" onClick={() => nav('login')}>
          Log in
        </button>
        <button className="linkBtn signupBtn" onClick={() => nav('signup')}>
          Sign up
        </button>
        <button className="primary mini" onClick={() => nav('signup')}>
          Start free
        </button>
      </div>
    </header>
  );
}
const homeCss = `
.mh{--g:#15392e;--g2:#1f5242;--cream:#fbf8f2;--clay:#d9825b;--ink:#17211c;background:var(--cream);color:var(--ink);font-family:'DM Sans',sans-serif;overflow-x:hidden}
.mh *{box-sizing:border-box}
.mh-wrap{max-width:1160px;margin:0 auto;padding:0 24px}
.mh h1,.mh h2,.mh h3{font-family:'Playfair Display',Georgia,serif;font-weight:600;letter-spacing:-.02em;margin:0}
.mh em{font-style:italic;color:var(--clay)}
@keyframes mhRise{from{opacity:0;transform:translateY(26px)}to{opacity:1;transform:none}}
@keyframes mhFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
@keyframes mhGlow{0%,100%{transform:translate3d(0,0,0) scale(1)}50%{transform:translate3d(30px,-20px,0) scale(1.15)}}
@keyframes mhMarquee{to{transform:translateX(-50%)}}
@keyframes mhPulse{0%{box-shadow:0 0 0 0 rgba(123,224,180,.6)}70%{box-shadow:0 0 0 12px rgba(123,224,180,0)}100%{box-shadow:0 0 0 0 rgba(123,224,180,0)}}
.mh [data-reveal]{opacity:0;transform:translateY(28px);transition:opacity .8s cubic-bezier(.2,.7,.2,1),transform .8s cubic-bezier(.2,.7,.2,1);transition-delay:var(--d,0s)}
.mh [data-reveal].in{opacity:1;transform:none}
.mh-hero{position:relative;background:radial-gradient(120% 90% at 80% 0%,#235c49 0%,var(--g) 55%,#0f2a21 100%);color:#fff;padding:96px 0 130px;overflow:hidden;isolation:isolate}
.mh-orb{position:absolute;border-radius:50%;filter:blur(70px);opacity:.45;z-index:-1;animation:mhGlow 14s ease-in-out infinite}
.mh-orb.a{width:380px;height:380px;background:#d9825b;top:-120px;right:-80px}
.mh-orb.b{width:320px;height:320px;background:#3f9a78;bottom:-140px;left:-60px;animation-delay:-6s}
.mh-hero-grid{display:grid;grid-template-columns:1.05fr .95fr;gap:56px;align-items:center}
.mh-pill{display:inline-flex;gap:10px;align-items:center;padding:8px 16px;border:1px solid rgba(255,255,255,.22);border-radius:999px;font-size:13px;letter-spacing:.04em;background:rgba(255,255,255,.07);animation:mhRise .8s both}
.mh-pill i{width:8px;height:8px;border-radius:50%;background:#7be0b4;animation:mhPulse 2.2s infinite}
.mh-hero h1{font-size:clamp(40px,6vw,76px);line-height:1.02;margin:22px 0 20px;animation:mhRise .9s .1s both}
.mh-hero p.lead{font-size:18px;line-height:1.7;color:rgba(255,255,255,.82);max-width:540px;margin:0 0 30px;animation:mhRise .9s .22s both}
.mh-actions{display:flex;flex-wrap:wrap;gap:14px;animation:mhRise .9s .34s both}
.mh-btn{border:0;border-radius:999px;padding:16px 28px;font:600 16px 'DM Sans',sans-serif;cursor:pointer;transition:transform .2s,box-shadow .2s}
.mh-btn:hover{transform:translateY(-3px)}
.mh-btn.clay{background:var(--clay);color:#fff;box-shadow:0 14px 34px rgba(217,130,91,.4)}
.mh-btn.ghost{background:transparent;color:#fff;border:1.5px solid rgba(255,255,255,.45)}
.mh-btn.green{background:var(--g);color:#fff}
.mh-trust{display:flex;flex-wrap:wrap;gap:10px 24px;margin-top:32px;font-size:14px;color:rgba(255,255,255,.78);animation:mhRise .9s .46s both}
.mh-trust span::before{content:'✓ ';color:#7be0b4;font-weight:700}
.mh-visual{position:relative;animation:mhRise 1s .25s both}
.mh-browser{background:#fff;color:var(--ink);border-radius:22px;box-shadow:0 40px 90px rgba(0,0,0,.4);overflow:hidden;transform:perspective(1200px) rotateY(-6deg) rotateX(3deg);transition:transform .6s}
.mh-visual:hover .mh-browser{transform:perspective(1200px) rotateY(0) rotateX(0)}
.mh-bar{display:flex;align-items:center;gap:8px;padding:12px 16px;background:#f3eee6}
.mh-bar b{width:10px;height:10px;border-radius:50%;background:#d8cfc2;display:block}
.mh-bar small{margin-left:10px;flex:1;background:#fff;border-radius:999px;padding:6px 12px;font-size:12px;color:#6b6f6a}
.mh-shop{padding:22px}
.mh-shop-hero{border-radius:16px;padding:26px;background:linear-gradient(135deg,#f4e3d3,#e8c4a6);min-height:150px;display:grid;align-content:end;gap:6px}
.mh-shop-hero small{letter-spacing:.2em;font-size:11px;color:#7c5a43}
.mh-shop-hero b{font:600 26px 'Playfair Display',Georgia,serif}
.mh-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:14px}
.mh-tiles span{aspect-ratio:1;border-radius:14px;display:block;animation:mhFloat 6s ease-in-out infinite}
.mh-tiles span:nth-child(1){background:linear-gradient(135deg,#cfe3d8,#9cc4b0)}
.mh-tiles span:nth-child(2){background:linear-gradient(135deg,#f0d9c8,#dba98a);animation-delay:-2s}
.mh-tiles span:nth-child(3){background:linear-gradient(135deg,#d6dcef,#a9b7dd);animation-delay:-4s}
.mh-card{position:absolute;background:#fff;color:var(--ink);border-radius:16px;padding:14px 18px;box-shadow:0 24px 50px rgba(0,0,0,.28);font-size:13px;display:grid;gap:2px;animation:mhFloat 5s ease-in-out infinite}
.mh-card b{font-size:15px}
.mh-card small{color:#7b807a}
.mh-card.one{left:-34px;bottom:70px}
.mh-card.two{right:-20px;top:-26px;animation-delay:-2.5s}
.mh-note{margin-top:18px;font-size:12px;color:rgba(255,255,255,.55);text-align:center}
.mh-stats{display:grid;grid-template-columns:repeat(4,1fr);margin:-62px auto 0;position:relative;z-index:2;background:#fff;border-radius:24px;box-shadow:0 30px 70px rgba(21,57,46,.15);max-width:1100px}
.mh-stats div{padding:30px 22px;text-align:center}
.mh-stats div+div{border-left:1px solid rgba(21,57,46,.08)}
.mh-stats b{display:block;font:600 46px 'Playfair Display',serif;color:var(--g)}
.mh-stats span{font-size:14px;color:#5d655f}
.mh-marquee{margin-top:56px;padding:20px 0;overflow:hidden;white-space:nowrap;border-block:1px solid rgba(21,57,46,.1)}
.mh-marquee div{display:inline-block;animation:mhMarquee 40s linear infinite}
.mh-marquee span{display:inline-block;padding:0 28px;font:500 14px 'DM Mono',monospace;letter-spacing:.14em;text-transform:uppercase;color:var(--g2)}
.mh-marquee span::after{content:'✦';margin-left:56px;color:var(--clay)}
.mh-sec{padding:104px 0}
.mh-eyebrow{display:inline-block;font:500 12px 'DM Mono',monospace;letter-spacing:.2em;text-transform:uppercase;color:var(--clay);margin-bottom:14px}
.mh-sec h2{font-size:clamp(32px,4.4vw,54px);line-height:1.06;max-width:720px}
.mh-sec .sub{font-size:18px;line-height:1.7;color:#4f5a53;max-width:620px;margin:18px 0 0}
.mh-center{text-align:center}
.mh-center h2,.mh-center .sub{margin-left:auto;margin-right:auto}
.mh-grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:22px;margin-top:52px}
.mh-feat{background:#fff;border:1px solid rgba(21,57,46,.09);border-radius:22px;padding:30px;transition:transform .35s,box-shadow .35s,border-color .35s}
.mh-feat:hover{transform:translateY(-8px);box-shadow:0 26px 60px rgba(21,57,46,.12);border-color:rgba(217,130,91,.5)}
.mh-ico{width:48px;height:48px;border-radius:14px;background:linear-gradient(135deg,var(--g),var(--g2));color:#fff;display:grid;place-items:center;font-size:21px;margin-bottom:18px}
.mh-feat h3{font-size:22px;margin-bottom:10px}
.mh-feat p{margin:0;line-height:1.65;color:#56615a;font-size:15px}
.mh-steps{display:grid;grid-template-columns:repeat(4,1fr);gap:22px;margin-top:56px;counter-reset:s}
.mh-step{position:relative;padding-top:64px}
.mh-step::before{counter-increment:s;content:'0' counter(s);position:absolute;top:0;left:0;font:600 40px 'Playfair Display',serif;color:var(--clay)}
.mh-step::after{content:'';position:absolute;top:22px;left:70px;right:-12px;height:1px;background:linear-gradient(90deg,var(--clay),transparent)}
.mh-step:last-child::after{display:none}
.mh-step h3{font-size:21px;margin-bottom:8px}
.mh-step p{margin:0;color:#56615a;line-height:1.6;font-size:15px}
.mh-dark{background:var(--g);color:#fff}
.mh-dark .sub{color:rgba(255,255,255,.75)}
.mh-tiers{display:grid;grid-template-columns:repeat(3,1fr);gap:22px;margin-top:52px}
.mh-tier{border-radius:24px;padding:22px;transition:transform .35s}
.mh-tier:hover{transform:translateY(-8px)}
.mh-tier .shot{border-radius:14px;height:190px;margin-bottom:18px;position:relative;overflow:hidden;display:grid;place-items:center}
.mh-tier h3{font-size:24px}
.mh-tier p{margin:6px 0 0;font-size:14px;line-height:1.6;opacity:.85}
.mh-tag{display:inline-block;margin-bottom:10px;font:500 11px 'DM Mono',monospace;letter-spacing:.16em;text-transform:uppercase;opacity:.7}
.mh-tier.t1{background:#fffdf9;color:#2a2622}
.mh-tier.t1 .shot{background:linear-gradient(180deg,#f7efe4,#ecdcc6)}
.mh-tier.t2{background:#eef2fb;color:#0f172a}
.mh-tier.t2 .shot{background:linear-gradient(135deg,#dbe6fb,#b6ccf5)}
.mh-tier.t3{background:#0b0b0e;color:#f4efe6;border:1px solid rgba(255,255,255,.12)}
.mh-tier.t3 .shot{background:linear-gradient(180deg,#26262e,#0b0b0e)}
.mh-plans{display:grid;grid-template-columns:repeat(3,1fr);gap:22px;margin-top:56px;align-items:stretch}
.mh-plan{background:#fff;border:1px solid rgba(21,57,46,.1);border-radius:26px;padding:34px;display:grid;gap:18px;align-content:start;position:relative;transition:transform .35s,box-shadow .35s}
.mh-plan:hover{transform:translateY(-8px);box-shadow:0 30px 70px rgba(21,57,46,.14)}
.mh-plan.pop{background:var(--g);color:#fff;border-color:transparent;transform:scale(1.03)}
.mh-plan.pop:hover{transform:scale(1.03) translateY(-8px)}
.mh-plan h3{font-size:26px}
.mh-plan .price{font:600 42px 'Playfair Display',serif}
.mh-plan .price small{font:500 14px 'DM Sans',sans-serif;opacity:.7;margin-left:6px}
.mh-plan ul{list-style:none;padding:0;margin:0;display:grid;gap:10px;font-size:15px}
.mh-plan li::before{content:'✓';margin-right:10px;color:var(--clay);font-weight:700}
.mh-badge{position:absolute;top:-13px;left:50%;transform:translateX(-50%);background:var(--clay);color:#fff;font:600 12px 'DM Sans',sans-serif;padding:6px 14px;border-radius:999px;letter-spacing:.06em}
.mh-incl{margin-top:32px;text-align:center;color:#56615a;font-size:15px;line-height:1.7}
.mh-faq{max-width:820px;margin:48px auto 0;display:grid;gap:12px}
.mh-faq details{background:#fff;border:1px solid rgba(21,57,46,.1);border-radius:18px;padding:20px 24px;transition:box-shadow .3s}
.mh-faq details[open]{box-shadow:0 18px 40px rgba(21,57,46,.1)}
.mh-faq summary{cursor:pointer;font-weight:600;font-size:17px;list-style:none;display:flex;justify-content:space-between;gap:16px}
.mh-faq summary::-webkit-details-marker{display:none}
.mh-faq summary::after{content:'+';font-size:22px;color:var(--clay);transition:transform .3s}
.mh-faq details[open] summary::after{transform:rotate(45deg)}
.mh-faq p{margin:14px 0 0;line-height:1.7;color:#56615a}
.mh-cta{position:relative;background:linear-gradient(135deg,#15392e,#1f5242);color:#fff;text-align:center;padding:110px 24px;overflow:hidden;isolation:isolate}
.mh-cta h2{font-size:clamp(32px,5vw,60px);max-width:800px;margin:0 auto 18px}
.mh-cta p{max-width:560px;margin:0 auto 32px;color:rgba(255,255,255,.8);line-height:1.7}
@media(max-width:900px){.mh-hero-grid,.mh-grid3,.mh-tiers,.mh-plans{grid-template-columns:1fr}.mh-steps{grid-template-columns:1fr 1fr}.mh-stats{grid-template-columns:1fr 1fr;margin:-40px 16px 0}.mh-stats div:nth-child(3){border-left:0}.mh-card.one{left:8px}.mh-card.two{right:8px}.mh-plan.pop{transform:none}.mh-plan.pop:hover{transform:translateY(-8px)}.mh-step::after{display:none}.mh-hero{padding:64px 0 100px}.mh-sec{padding:72px 0}}
@media(max-width:560px){.mh-steps{grid-template-columns:1fr}}
@media(max-width:760px){.mh-orb{display:none}.mh-marquee div{animation:none}.mh-card,.mh-tiles span,.mh-pill i{animation:none}.mh-browser{transform:none;box-shadow:0 12px 30px rgba(0,0,0,.25)}.mh [data-reveal]{transition-duration:.4s}.mh-sec{content-visibility:auto;contain-intrinsic-size:1px 700px}.mh-head{backdrop-filter:none!important;background:#fbf8f2!important}}
@media (prefers-reduced-motion:reduce){.mh *{animation:none!important;transition:none!important}.mh [data-reveal]{opacity:1;transform:none}}
`;
const siteCss = `
.mh-head{position:sticky;top:0;z-index:50;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px;padding:14px max(20px,4vw);background:rgba(251,248,242,.9);backdrop-filter:blur(14px);border-bottom:1px solid rgba(21,57,46,.1);font-family:'DM Sans',sans-serif}
.mh-head .brand{display:flex;align-items:center;gap:10px;background:none;border:0;font:700 18px 'DM Sans',sans-serif;color:#15392e;cursor:pointer;letter-spacing:.02em;padding:0}
.mh-head .brand i{width:32px;height:32px;border-radius:10px;background:#15392e;color:#fff;display:grid;place-items:center;font:italic 600 18px 'Playfair Display',serif}
.mh-head .brand span{font-weight:500;font-size:12px;opacity:.6}
.mh-head nav{display:flex;gap:4px;order:2}
.mh-head nav button{background:none;border:0;padding:8px 14px;border-radius:999px;font:500 15px 'DM Sans',sans-serif;color:#2c3a33;cursor:pointer;transition:background .2s}
.mh-head nav button:hover{background:rgba(21,57,46,.08)}
.mh-head .headActions{display:flex;align-items:center;gap:6px;order:3}
.mh-head .linkBtn,.mh-head .smallCart{background:none;border:0;font:500 15px 'DM Sans',sans-serif;color:#15392e;cursor:pointer;padding:8px 12px;border-radius:999px}
.mh-head .linkBtn:hover,.mh-head .smallCart:hover{background:rgba(21,57,46,.08)}
.mh-head .primary{background:#d9825b;color:#fff;border:0;border-radius:999px;padding:10px 20px;font:600 14px 'DM Sans',sans-serif;cursor:pointer;box-shadow:0 8px 20px rgba(217,130,91,.35);transition:transform .2s}
.mh-head .primary:hover{transform:translateY(-2px)}
.mh-head{height:auto!important;min-height:72px}
.mh-head.mh-head-min{flex-wrap:nowrap;justify-content:space-between}
.mh-menu{position:relative}
.mh-menu-btn{background:#15392e;color:#fff;border:0;border-radius:999px;padding:10px 20px;font:600 14px 'DM Sans',sans-serif;cursor:pointer}
.mh-menu-list{position:absolute;right:0;top:calc(100% + 8px);min-width:190px;background:#fff;border:1px solid #ece6da;border-radius:14px;box-shadow:0 14px 34px rgba(21,57,46,.16);padding:6px;z-index:60}
.mh-menu-list button{display:block;width:100%;text-align:left;padding:11px 14px;border-radius:10px;background:none;border:0;font:500 14px 'DM Sans',sans-serif;color:#17211c;cursor:pointer}
.mh-menu-list button:hover:not(:disabled){background:#f3efe6}
.mh-menu-list button:disabled{opacity:.5;cursor:default}
@media(max-width:900px){.mh-head{position:static!important;padding-top:10px;padding-bottom:6px;min-height:0}.mh-head nav{order:4;width:100%;overflow-x:auto;white-space:nowrap;scrollbar-width:none}.mh-head .signupBtn{display:none}}
.mh-foot{background:#0f2a21;color:rgba(255,255,255,.78);padding:56px max(24px,5vw) 36px;display:grid;gap:18px;font-family:'DM Sans',sans-serif;text-align:left}
.mh-foot .brand{display:flex;align-items:center;gap:10px;background:none;border:0;color:#fff;font:700 20px 'DM Sans',sans-serif;cursor:pointer;padding:0}
.mh-foot .brand i{width:32px;height:32px;border-radius:10px;background:#d9825b;color:#fff;display:grid;place-items:center;font:italic 600 18px 'Playfair Display',serif}
.mh-foot p{margin:0;color:rgba(255,255,255,.65)}
.mh-foot div{display:flex;flex-wrap:wrap;gap:6px 22px}
.mh-foot div button{background:none;border:0;color:rgba(255,255,255,.85);font:500 15px 'DM Sans',sans-serif;cursor:pointer;padding:4px 0}
.mh-foot div button:hover{color:#d9825b}
.mh-foot small{color:rgba(255,255,255,.45);font-size:13px}
main.mh.pricing,main.mh.static,main.mh.templates{padding:0!important;max-width:none!important;background:#fbf8f2!important;display:block!important;min-height:70vh}
main.mh.detail{padding:32px max(24px,5vw) 80px!important;max-width:none!important;background:#fbf8f2!important;display:block!important;font-family:'DM Sans',sans-serif}
.mh-pagehero,.mh .pageIntro{background:radial-gradient(120% 90% at 80% 0%,#235c49 0%,#15392e 55%,#0f2a21 100%);color:#fff;text-align:center;padding:88px 24px 120px;position:relative;overflow:hidden;max-width:none;margin:0}
.mh-pagehero h1,.mh .pageIntro h1{font:600 clamp(38px,5.6vw,68px)/1.04 'Playfair Display',Georgia,serif;letter-spacing:-.02em;margin:14px auto 16px;max-width:820px;color:#fff;animation:mhRise .9s .1s both}
.mh-pagehero h1 em,.mh .pageIntro h1 em{color:#d9825b;font-style:italic}
.mh-pagehero p,.mh .pageIntro p{max-width:620px;margin:0 auto;font-size:18px;line-height:1.7;color:rgba(255,255,255,.82);animation:mhRise .9s .22s both}
.mh-pagehero .mh-eyebrow,.mh .pageIntro .eyebrow{display:inline-block;font:500 12px 'DM Mono',monospace;letter-spacing:.2em;text-transform:uppercase;color:#d9825b;animation:mhRise .8s both}
.mh .templateGrid{max-width:1160px;margin:-56px auto 0;padding:0 24px 96px;display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:24px;position:relative;z-index:2}
.mh .templateCard{background:#fff;border-radius:24px;overflow:hidden;border:1px solid rgba(21,57,46,.09);box-shadow:0 16px 40px rgba(21,57,46,.1);transition:transform .35s,box-shadow .35s;animation:mhRise .8s both}
.mh .templateCard:hover{transform:translateY(-8px);box-shadow:0 30px 70px rgba(21,57,46,.16)}
.mh .templateInfo{padding:22px}
.mh .templateInfo h3{font:600 22px 'Playfair Display',Georgia,serif;margin:0 0 6px;color:#15392e}
.mh .templateInfo p{margin:0 0 12px;color:#56615a;line-height:1.6;font-size:14px}
.mh .locked{display:inline-block;font:500 11px 'DM Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:#d9825b;margin-bottom:14px}
.mh .cardActions{display:flex;gap:10px}
.mh .cardActions button{flex:1;border-radius:999px;padding:11px 16px;font:600 14px 'DM Sans',sans-serif;cursor:pointer;border:1px solid #15392e;background:#fff;color:#15392e;transition:transform .2s}
.mh .cardActions button.use{background:#15392e;color:#fff}
.mh .cardActions button:hover{transform:translateY(-2px)}
.mh .back{background:none;border:0;color:#15392e;font:600 15px 'DM Sans',sans-serif;cursor:pointer;margin-bottom:22px;padding:0}
.mh .detailHero h1{font:600 clamp(34px,4.6vw,56px)/1.05 'Playfair Display',Georgia,serif;color:#15392e;margin:12px 0}
.mh .detailHero .eyebrow{font:500 12px 'DM Mono',monospace;letter-spacing:.2em;text-transform:uppercase;color:#d9825b}
.mh .detailHero p{color:#4f5a53;line-height:1.7;font-size:17px}
.mh .actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:22px}
.mh .actions .primary{background:#d9825b;color:#fff;border:0;border-radius:999px;padding:15px 26px;font:600 15px 'DM Sans',sans-serif;cursor:pointer;box-shadow:0 12px 28px rgba(217,130,91,.35)}
.mh .actions .secondary{background:transparent;color:#15392e;border:1.5px solid #15392e;border-radius:999px;padding:14px 24px;font:600 15px 'DM Sans',sans-serif;cursor:pointer}
.authPage{min-height:calc(100vh - 70px);display:grid;place-items:center;padding:48px 20px;background:radial-gradient(120% 90% at 80% 0%,#235c49 0%,#15392e 60%,#0f2a21 100%);font-family:'DM Sans',sans-serif}
.authCard{background:#fff;border-radius:26px;padding:40px;max-width:460px;width:100%;box-shadow:0 40px 90px rgba(0,0,0,.35);display:grid;gap:14px;animation:mhRise .8s both}
.authCard h1{font:600 34px 'Playfair Display',Georgia,serif;margin:0;color:#15392e}
.authCard .eyebrow{font:500 12px 'DM Mono',monospace;letter-spacing:.2em;text-transform:uppercase;color:#d9825b}
.authCard p{margin:0;color:#56615a;line-height:1.6}
.authCard label{display:grid;gap:6px;font-weight:600;font-size:14px;color:#17211c}
.authCard input{padding:13px 16px;border:1px solid #ddd5c8;border-radius:12px;font:inherit;background:#fff}
.authCard input:focus{outline:none;border-color:#15392e;box-shadow:0 0 0 3px rgba(21,57,46,.15)}
.authCard .primary{background:#15392e;color:#fff;border:0;border-radius:999px;padding:14px;font:600 16px 'DM Sans',sans-serif;cursor:pointer;transition:transform .2s}
.authCard .primary:hover{transform:translateY(-2px)}
.authCard .secondary{background:transparent;color:#15392e;border:1.5px solid #15392e;border-radius:999px;padding:12px;font:600 15px 'DM Sans',sans-serif;cursor:pointer}
.authCard .authError{background:#fde2e2;color:#a12626;padding:10px 14px;border-radius:12px}
.authCard .textAction,.authCard .authSwitch button{background:none;border:0;color:#15392e;font:600 14px 'DM Sans',sans-serif;cursor:pointer;text-decoration:underline}
`;
const CountUp = ({ to }) => {
  const [node, setNode] = useState(null);
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!node) return undefined;
    if (!('IntersectionObserver' in window)) {
      setValue(to);
      return undefined;
    }
    let frame = 0;
    const observer = new IntersectionObserver(
      entries => {
        if (!entries[0].isIntersecting) return;
        observer.disconnect();
        const start = performance.now();
        const tick = now => {
          const progress = Math.min(1, (now - start) / 1200);
          setValue(Math.round(to * (1 - Math.pow(1 - progress, 3))));
          if (progress < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.4 }
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [node, to]);
  return <b ref={setNode}>{value}</b>;
};
function Home({ nav }) {
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll('.mh [data-reveal]'));
    if (!('IntersectionObserver' in window)) {
      nodes.forEach(node => node.classList.add('in'));
      return undefined;
    }
    const observer = new IntersectionObserver(
      entries =>
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('in');
          observer.unobserve(entry.target);
        }),
      { threshold: 0.15 }
    );
    nodes.forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, []);
  const categories = [
    'Fashion',
    'Food and drink',
    'Beauty',
    'Technology',
    'Health and wellness',
    'Home and living',
    'Education',
    'Services',
  ];
  const features = [
    ['✦', 'A storefront that looks established', 'Choose a design for your business, with a welcome page that introduces you before customers enter.'],
    ['₦', 'Get paid your way', 'Customers can pay online with Flutterwave, by bank transfer to your own account, or on delivery. You choose which to offer.'],
    ['➜', 'Deliver to every state', 'All 36 states and Abuja are ready. Set your own price for each state and decide whether delivery is paid at checkout.'],
    ['▦', 'Orders and customers in one place', 'See your orders, update their status, mark bank transfers as paid and keep a list of your customers.'],
    ['%', 'Discount codes that work', 'Create percent-off or fixed-amount codes, with limits and expiry dates, to bring customers back.'],
    ['◎', 'Preview before you publish', 'Check your store exactly as customers will see it. Only you can see it until you decide to publish.'],
  ];
  const steps = [
    ['Create your account', 'Sign up and choose your AMF plan.'],
    ['Pick a design', 'Choose from the designs your plan includes.'],
    ['Add your products', 'Upload products, set delivery prices and choose how customers pay.'],
    ['Preview and publish', 'Check it privately, publish, and share one link.'],
  ];
  const planPoints = {
    Starter: ['Starter (Editorial) designs', 'Welcome page for your store', 'Private preview before publishing', 'Product pages with share links', 'Order alerts on your phone'],
    Business: ['Starter and Business (Modern) designs', 'Welcome page for your store', 'Private preview before publishing', 'Product pages with share links', 'Your own .com.ng or .name.ng domain', 'Order emails and weekly sales report', 'AI product descriptions', 'Auto-reply on WhatsApp, Facebook and Instagram (coming soon)'],
    Pro: ['Every design, including Pro (Bold)', 'Welcome page for your store', 'Private preview before publishing', 'Product pages with share links', 'Your own .com.ng or .name.ng domain', 'Order emails and weekly sales report', 'AI product descriptions', 'Auto-reply on WhatsApp, Facebook and Instagram (coming soon)'],
  };
  const faqs = [
    ['Do I need technical skills?', 'No. You pick a design, add your products and publish. There is nothing to install and no code to write.'],
    ['How do my customers pay me?', 'You choose. Customers can pay online with Flutterwave, send a bank transfer to your own account, or pay on delivery. You can turn each method on or off.'],
    ['Can I see my store before it goes live?', 'Yes. A private preview shows your store exactly as customers will see it. Only you can see it until you publish.'],
    ['What happens when my plan period ends?', 'You can pay for 3 months, 6 months or a year. You can renew or upgrade at any time and your website stays online. If a plan lapses, the store goes offline until you renew, and your products and orders are kept.'],
    ['Can I change my design later?', 'Yes, at any time, within the designs your plan includes. To use a higher design, upgrade your plan.'],
  ];
  return (
    <main className='mh'>
      <style>{homeCss}</style>
      <section className='mh-hero'>
        <div className='mh-orb a' />
        <div className='mh-orb b' />
        <div className='mh-wrap mh-hero-grid'>
          <div>
            <span className='mh-pill'>
              <i /> Built in Nigeria, for Nigerian business
            </span>
            <h1>
              Your business deserves a storefront <em>people trust.</em>
            </h1>
            <p className='lead'>
              AMF for Business gives you a professional online store with a
              welcome page, secure payments, delivery to every Nigerian state
              and a dashboard to run it all, without hiring a developer.
            </p>
            <div className='mh-actions'>
              <button className='mh-btn clay' onClick={() => nav('signup')}>
                Create my storefront →
              </button>
              <button className='mh-btn ghost' onClick={() => nav('templates')}>
                Browse designs
              </button>
            </div>
            <div className='mh-trust'>
              <span>Flutterwave, bank transfer or pay on delivery</span>
              <span>Delivery to all 37 states</span>
              <span>Private preview before you publish</span>
            </div>
          </div>
          <div className='mh-visual'>
            <div className='mh-browser'>
              <div className='mh-bar'>
                <b />
                <b />
                <b />
                <small>your-store.amfforbusiness.ng</small>
              </div>
              <div className='mh-shop'>
                <div className='mh-shop-hero'>
                  <small>NEW COLLECTION</small>
                  <b>Made for everyday living</b>
                </div>
                <div className='mh-tiles'>
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            </div>
            <div className='mh-card one'>
              <small>New order</small>
              <b>₦24,500 · Lagos</b>
            </div>
            <div className='mh-card two'>
              <small>Payment received</small>
              <b>Flutterwave ✓</b>
            </div>
            <div className='mh-note'>Sample screens for illustration</div>
          </div>
        </div>
      </section>
      <div className='mh-wrap'>
        <div className='mh-stats' data-reveal>
          <div>
            <CountUp to={37} />
            <span>Nigerian states you can deliver to</span>
          </div>
          <div>
            <CountUp to={3} />
            <span>storefront styles: Starter, Business and Pro</span>
          </div>
          <div>
            <CountUp to={3} />
            <span>ways for customers to pay</span>
          </div>
          <div>
            <CountUp to={6} />
            <span>months covered by each plan payment</span>
          </div>
        </div>
      </div>
      <div className='mh-marquee' aria-hidden='true'>
        <div>
          {[0, 1].map(round => (
            <React.Fragment key={round}>
              {categories.map(name => (
                <span key={name + round}>{name}</span>
              ))}
            </React.Fragment>
          ))}
        </div>
      </div>
      <section className='mh-sec'>
        <div className='mh-wrap mh-center'>
          <span className='mh-eyebrow' data-reveal>
            Everything in one place
          </span>
          <h2 data-reveal>
            Everything your business needs to <em>move forward.</em>
          </h2>
          <p className='sub' data-reveal>
            From your first product to your hundredth order, AMF for Business
            keeps your store, customers and numbers in one clear place.
          </p>
          <div className='mh-grid3' style={{ textAlign: 'left' }}>
            {features.map(([icon, title, text], index) => (
              <article
                className='mh-feat'
                key={title}
                data-reveal
                style={{ '--d': (index % 3) * 0.1 + 's' }}
              >
                <div className='mh-ico'>{icon}</div>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className='mh-sec' style={{ paddingTop: 0 }}>
        <div className='mh-wrap'>
          <span className='mh-eyebrow' data-reveal>
            How it works
          </span>
          <h2 data-reveal>
            From sign-up to your first order in <em>four steps.</em>
          </h2>
          <div className='mh-steps'>
            {steps.map(([title, text], index) => (
              <div
                className='mh-step'
                key={title}
                data-reveal
                style={{ '--d': index * 0.12 + 's' }}
              >
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className='mh-sec mh-dark'>
        <div className='mh-wrap mh-center'>
          <span className='mh-eyebrow' data-reveal>
            Three styles
          </span>
          <h2 data-reveal>
            A design for every stage of <em>your business.</em>
          </h2>
          <p className='sub' data-reveal>
            Each plan unlocks a different style, so your store grows from
            elegant to bold as your business does.
          </p>
          <div className='mh-tiers' style={{ textAlign: 'left' }}>
            <div className='mh-tier t1' data-reveal>
              <div className='shot'>
                <i style={{ fontFamily: 'Georgia, serif', fontStyle: 'italic', fontSize: 30 }}>
                  Easy pieces
                </i>
              </div>
              <span className='mh-tag'>Starter</span>
              <h3>Editorial</h3>
              <p>Light and elegant, with large photos and calm typography.</p>
            </div>
            <div className='mh-tier t2' data-reveal style={{ '--d': '.12s' }}>
              <div className='shot'>
                <b style={{ fontSize: 30, letterSpacing: '-.03em', color: '#1d4ed8' }}>
                  Modern shop
                </b>
              </div>
              <span className='mh-tag'>Business</span>
              <h3>Modern</h3>
              <p>Bright and structured, with a split hero and clean product cards.</p>
            </div>
            <div className='mh-tier t3' data-reveal style={{ '--d': '.24s' }}>
              <div className='shot'>
                <b style={{ fontSize: 36, textTransform: 'uppercase', fontWeight: 900, lineHeight: 0.95, letterSpacing: '-.03em' }}>
                  Bold
                </b>
              </div>
              <span className='mh-tag'>Pro</span>
              <h3>Bold</h3>
              <p>Dark and premium, with a full-screen hero, a scrolling banner and a featured row.</p>
            </div>
          </div>
          <div style={{ marginTop: 40 }} data-reveal>
            <button className='mh-btn clay' onClick={() => nav('templates')}>
              Preview all designs →
            </button>
          </div>
        </div>
      </section>
      <section className='mh-sec'>
        <div className='mh-wrap mh-center'>
          <span className='mh-eyebrow' data-reveal>
            Simple pricing
          </span>
          <h2 data-reveal>
            One payment covers <em>six months.</em>
          </h2>
          <p className='sub' data-reveal>
            Pick the plan that matches the design you want. Renew or upgrade at
            any time and your website stays online.
          </p>
          <div className='mh-plans' style={{ textAlign: 'left' }}>
            {Object.entries(plans).map(([name, plan], index) => (
              <div
                className={'mh-plan' + (name === 'Business' ? ' pop' : '')}
                key={name}
                data-reveal
                style={{ '--d': index * 0.12 + 's' }}
              >
                {name === 'Business' && <span className='mh-badge'>MOST POPULAR</span>}
                <h3>{name}</h3>
                <div className='price'>
                  {plan.price}
                  <small>/ 6 months</small>
                </div>
                <ul>
                  {planPoints[name].map(point => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
                <button
                  className={'mh-btn ' + (name === 'Business' ? 'clay' : 'green')}
                  onClick={() => nav('signup')}
                >
                  Choose {name}
                </button>
              </div>
            ))}
          </div>
          <p className='mh-incl' data-reveal>
            Every plan includes delivery to all Nigerian states, three ways for
            customers to pay, discount codes, and an orders and customers
            dashboard.
          </p>
        </div>
      </section>
      <section className='mh-sec' style={{ paddingTop: 0 }}>
        <div className='mh-wrap mh-center'>
          <span className='mh-eyebrow' data-reveal>
            Questions
          </span>
          <h2 data-reveal>
            Good to know <em>before you start.</em>
          </h2>
          <div className='mh-faq' style={{ textAlign: 'left' }}>
            {faqs.map(([question, answer], index) => (
              <details key={question} data-reveal style={{ '--d': index * 0.06 + 's' }}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
      <section className='mh-cta'>
        <div className='mh-orb a' />
        <span className='mh-eyebrow'>Your next customer is online</span>
        <h2>
          Give your customers somewhere <em>beautiful</em> to find you.
        </h2>
        <p>
          Create your AMF storefront today and share one simple link
          everywhere.
        </p>
        <button className='mh-btn clay' onClick={() => nav('signup')}>
          Start my storefront →
        </button>
      </section>
      <Footer nav={nav} />
    </main>
  );
}
const dashCss = `
.dashboard{background:#f4f1ea;font-family:'DM Sans',sans-serif;color:#17211c;grid-template-columns:248px 1fr}
.dashboard h1,.dashboard h2,.dashboard h3{font-family:'Playfair Display',Georgia,serif;font-weight:600;letter-spacing:-.01em}
.dashboard .side{background:#15392e;color:#e7efe9;border-right:0;padding:26px 16px}
.dashboard .side .brand{color:#fff;font-size:20px}
.dashboard .side .brand i{background:#d9825b}
.dashboard .businessBadge{background:rgba(255,255,255,.08);color:#fff;border-radius:14px}
.dashboard .businessBadge small{color:#b9cfc4}
.dashboard .businessBadge>b{background:#d9825b}
.dashboard .sideLinks button{color:#cfe0d6;border-radius:12px;padding:11px 14px;font-size:14px}
.dashboard .sideLinks button:hover{background:rgba(255,255,255,.08)}
.dashboard .sideLinks .active{background:#fff;color:#15392e;font-weight:700}
.dashboard .help{color:#b9cfc4}
.dashboard .dashMain{padding:36px max(24px,3.5vw)}
.dashboard .dashTop h1{font-size:32px}
.dashboard .dashTop span{color:#6c786f}
.dashboard .avatar{background:#d9825b}
.dashboard .panel,.dashboard .stat,.dashboard .table,.dashboard .storeForm,.dashboard .gateway,.dashboard .reportChart,.dashboard .reportCols>div,.dashboard .promoTool,.dashboard .billingStatus,.dashboard .emptyState,.dashboard .plan{background:#fff;border:1px solid #ece6da;border-radius:20px;box-shadow:0 10px 28px rgba(21,57,46,.06)}
.dashboard .stat h2{font-size:28px;color:#15392e}
.dashboard .primary{background:#15392e;color:#fff;border-radius:999px;padding:13px 22px;font-weight:600;border:0}
.dashboard .secondary{border:1.5px solid #15392e;color:#15392e;background:transparent;border-radius:999px;padding:12px 20px;font-weight:600}
.dashboard .eyebrow{color:#d9825b;font-family:'DM Mono',monospace;letter-spacing:.16em}
.dashboard input,.dashboard select,.dashboard textarea,.modal input,.modal select,.modal textarea{border:1px solid #ddd5c8;border-radius:12px;padding:12px 14px;background:#fff;font:inherit}
.dashboard input:focus,.dashboard select:focus,.dashboard textarea:focus,.modal input:focus,.modal select:focus,.modal textarea:focus{outline:none;border-color:#15392e;box-shadow:0 0 0 3px rgba(21,57,46,.12)}
.dashboard .tr{padding:14px 18px}
.dashboard .tr.th{background:#faf7f1;color:#6c786f}
.dashboard .live{background:#dcf3e6;color:#17663f;border-radius:999px;padding:4px 10px}
.dashboard .out{background:#fbe5e1;color:#a4362f;border-radius:999px;padding:4px 10px}
.dashboard .storeStatus{background:#e7f1e9;color:#15392e;border-radius:14px;padding:14px 18px}
.dashboard .startPanel{background:#fff7ec;border:1px solid #f0dcc3}
.dashboard .chart i,.dashboard .bars span{background:#15392e}
.dashboard .manageHead{gap:12px;flex-wrap:wrap;align-items:center}
.dashboard .search{border-radius:999px}
.dashboard .integration{background:#f3f8f2;border-radius:12px;color:#4f5a53}
.dashboard .authError{background:#fde2e2;color:#a12626;border-radius:12px;padding:10px 14px}
.modalWrap .modal{border-radius:22px;font-family:'DM Sans',sans-serif}
.modalWrap .modal h2{font-family:'Playfair Display',Georgia,serif}
.modalWrap .primary{background:#15392e;color:#fff;border-radius:999px;border:0;padding:13px 22px}
.modalWrap .secondary{border:1.5px solid #15392e;color:#15392e;background:transparent;border-radius:999px;padding:12px 20px}
@media(max-width:800px){.dashboard{grid-template-columns:1fr}.dashboard .dashMain{padding:20px 14px}.dashboard .side.mobileOpen{background:#15392e}}
`;
const DESIGN_GROUPS = [
  ['all', 'All businesses'],
  ['fashion', 'Fashion & Style'],
  ['beauty', 'Skincare & Wellness'],
  ['glam', 'Beauty & Cosmetics'],
  ['tech', 'Tech & Electronics'],
  ['grocery', 'Groceries & Farm'],
  ['food', 'Restaurants & Food'],
  ['general', 'Home, Services & More'],
];
const libCss = `
.dp{position:relative;display:block;border-radius:var(--radius);overflow:hidden;background:var(--bg);color:var(--ink);font-family:var(--font-body);border:1px solid var(--line);box-shadow:var(--card-shadow)}
.dp-nav{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;background:var(--nav-bg);border-bottom:1px solid var(--line);font-size:9px}
.dp-nav b{font-family:var(--font-display);font-size:11px;letter-spacing:.14em;text-transform:uppercase}
.dp-nav span{opacity:.7}
.dp-nav i{font-style:normal;font-weight:700}
.dp-hero{position:relative;margin:8px;border-radius:calc(var(--radius) * .7);min-height:104px;background:linear-gradient(135deg,var(--hero-a),var(--hero-b));background-image:linear-gradient(90deg,rgba(8,8,8,.7),rgba(8,8,8,.1)),var(--dp-img);background-size:cover;background-position:center;color:#fff;display:flex;align-items:flex-end;padding:10px}
.dp-copy small{display:block;font-size:6px;letter-spacing:.22em;opacity:.85}
.dp-copy strong{display:block;font-family:var(--font-display);font-size:15px;line-height:1.05;margin:3px 0 5px;max-width:11ch;font-weight:500}
.dp-copy u{text-decoration:none;display:inline-block;background:var(--accent);color:var(--accent-ink);font-size:7px;font-weight:700;padding:4px 8px;border-radius:var(--btn-radius)}
.dp.tier-business .dp-hero{margin:0;border-radius:0;background-image:none;background:var(--surface-2);color:var(--ink);min-height:104px;display:grid;grid-template-columns:1fr 1fr;gap:6px;align-items:center}
.dp.tier-business .dp-hero:after{content:'';border-radius:calc(var(--radius) * .8);height:84px;background-image:var(--dp-img);background-size:cover;background-position:center;box-shadow:var(--card-shadow)}
.dp.tier-business .dp-chip{position:absolute;right:8px;top:8px;background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:3px 7px;font-size:6px;font-weight:700;z-index:2}
.dp.tier-pro .dp-hero{margin:0;border-radius:0;min-height:132px}
.dp.tier-pro .dp-copy strong{font-size:19px;text-transform:uppercase}
.dp-strip{position:absolute;left:8px;right:8px;bottom:6px;display:flex;justify-content:space-around;background:rgba(10,10,10,.45);border:1px solid rgba(255,255,255,.18);border-radius:6px;padding:3px;font-size:8px}
.dp-cats{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;padding:6px 8px 0}
.dp-cats i{height:14px;border-radius:calc(var(--radius) * .4);background:var(--surface);border:1px solid var(--line)}
.dp-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:8px}
.dp.tier-business .dp-grid{grid-template-columns:repeat(4,1fr)}
.dp-grid span{aspect-ratio:var(--img-ratio);border-radius:calc(var(--radius) * .5);background-size:cover;background-position:center;background-color:var(--surface-2);border:1px solid var(--line)}
.dp.family-food .dp-grid{grid-template-columns:1fr 1fr}
.dp.family-food .dp-grid span{aspect-ratio:2.2 / 1}
.dp.big{font-size:140%}
.dp{box-shadow:none}
.dp .dp-hero{margin:0;border-radius:0;display:flex;background:var(--hero-a);background-image:linear-gradient(rgba(0,0,0,.34),rgba(0,0,0,.34)),var(--dp-img);background-size:cover;background-position:center;color:#fff;min-height:112px}
.dp .dp-hero:after{content:none}
.dp-chip,.dp-strip,.dp-cats{display:none!important}
.dp-copy u{border-radius:var(--btn-radius)}
.dp-grid span{border-radius:0}
.dp.tier-business .dp-grid{grid-template-columns:repeat(4,1fr)}
.dlib{max-width:1240px;margin:0 auto;padding:0 max(20px,4vw) 90px;font-family:'DM Sans',sans-serif;color:#15392e}
.dlib-search{max-width:640px;margin:28px auto 0;position:relative;z-index:2}
.dlib-search input{width:100%;padding:16px 22px;border-radius:999px;border:0;font:500 16px 'DM Sans',sans-serif;box-shadow:0 14px 34px rgba(0,0,0,.25);box-sizing:border-box}
.dlib-nav,.dlib-types,.dlib-tiers{display:flex;gap:8px;overflow-x:auto;padding:6px 0;scrollbar-width:none}
.dlib-nav{margin-top:32px}
.dlib-nav button,.dlib-types button,.dlib-tiers button{white-space:nowrap;padding:10px 16px;border-radius:999px;border:1px solid #d9d2c4;background:#fff;color:#15392e;font:600 13px 'DM Sans',sans-serif;cursor:pointer}
.dlib-nav button.active,.dlib-types button.active,.dlib-tiers button.active{background:#15392e;color:#fff;border-color:#15392e}
.dlib-count{color:#5d655f;font-size:14px;margin:12px 0 4px}
.dlib-row{margin-top:38px}
.dlib-row h3{font:600 26px 'Playfair Display',Georgia,serif;margin:0 0 16px}
.dlib-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}
.dlib-card{background:#fff;border:1px solid #e7e0d5;border-radius:20px;padding:12px;transition:transform .3s,box-shadow .3s}
.dlib-card:hover{transform:translateY(-6px);box-shadow:0 24px 50px rgba(21,57,46,.14)}
.dlib-info{padding:14px 6px 6px}
.dlib-info h4{margin:0 0 4px;font:600 16px 'DM Sans',sans-serif}
.dlib-info p{margin:0 0 10px;color:#5d655f;font-size:13px;line-height:1.5}
.dlib-more{margin:34px auto 0;display:block;padding:14px 28px;border-radius:999px;border:1.5px solid #15392e;background:transparent;color:#15392e;font:600 14px 'DM Sans',sans-serif;cursor:pointer}
@media(max-width:900px){.dlib-cards{grid-template-columns:1fr}}
`;
function DesignPreview({ t, big }) {
  const family = familyOf(t.cat);
  const tier =
    t.plan === 'Pro' ? 'pro' : t.plan === 'Business' ? 'business' : 'starter';
  const pal = designTokens(family, tier);
  const pics = [0, 1, 2, 3, 4].map(i => imageForCategory(t.cat, i));
  return (
    <div
      className={
        'dp tier-' + tier + ' family-' + family + (big ? ' big' : '')
      }
      style={pal}
    >
      <div className='dp-nav'>
        <b>{t.cat.split(' ')[0]}</b>
        <span>Shop · About · Contact</span>
        <i>Cart</i>
      </div>
      <div className='dp-hero' style={{ '--dp-img': `url("${pics[0]}")` }}>
        <div className='dp-copy'>
          <small>{t.cat.toUpperCase()}</small>
          <strong>
            {tier === 'pro'
              ? 'Made to be noticed'
              : tier === 'business'
                ? 'Everything you need'
                : 'Simply well made'}
          </strong>
          <u>Shop now</u>
        </div>
        {tier === 'business' && <div className='dp-chip'>Delivery to 37 states</div>}
        {tier === 'pro' && (
          <div className='dp-strip'>
            <b>24</b>
            <b>37</b>
            <b>3</b>
          </div>
        )}
      </div>
      {tier !== 'starter' && (
        <div className='dp-cats'>
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      <div className='dp-grid'>
        {pics.slice(1, tier === 'business' ? 5 : 4).map((src, i) => (
          <span key={i} style={{ backgroundImage: `url("${src}")` }} />
        ))}
      </div>
    </div>
  );
}
function Templates(props) {
  return (
    <Boundary>
      <StorefrontAtelier {...props} />
    </Boundary>
  );
}
function TemplateMock({ t }) {
  let type = t.layout || templateType(t.id);
  return (
    <div className={'mockStore design-' + type + ' ' + t.tone}>
      <div className="designNav">
        <b>{t.name}</b>
        <span>
          {type === 'service'
            ? 'Menu · Reserve · Find us'
            : type === 'estate'
              ? 'Homes · Agents · Journal'
              : 'Shop · About · Contact'}
        </span>
        <i>☰</i>
      </div>
      <div
        className="designPhoto"
        style={{
          backgroundImage: `linear-gradient(180deg,#1110,#1116),url("${t.image}")`,
        }}
      />
      {type === 'editorial' && (
        <section className="editorialHero">
          <div>
            <small>THE NEW EDIT</small>
            <h2>
              Objects for a<br />
              <em>beautiful life.</em>
            </h2>
            <button>Discover now</button>
          </div>
          <b>{t.emoji}</b>
          <aside>
            01 — 04
            <br />
            <i>SCROLL TO EXPLORE</i>
          </aside>
        </section>
      )}
      {type === 'service' && (
        <section className="serviceHero">
          <small>WELCOME TO {t.name.toUpperCase()}</small>
          <h2>
            Made for
            <br />
            <em>good moments.</em>
          </h2>
          <div>
            <button>Book a table</button>
            <button>View menu</button>
          </div>
          <b>{t.emoji}</b>
        </section>
      )}
      {type === 'grid' && (
        <section className="gridHero">
          <div>
            <small>BUILT FOR WHAT'S NEXT</small>
            <h2>
              Technology that
              <br />
              keeps up.
            </h2>
            <button>Shop the drop →</button>
          </div>
          <aside>
            <b>{t.emoji}</b>
            <span>FAST · RELIABLE · HUMAN</span>
          </aside>
        </section>
      )}
      {type === 'estate' && (
        <section className="estateHero">
          <div>
            <small>FIND YOUR PLACE</small>
            <h2>
              Spaces worth
              <br />
              <em>coming home to.</em>
            </h2>
            <button>Explore homes →</button>
          </div>
          <aside>
            <span>FEATURED RESIDENCE</span>
            <b>{t.emoji}</b>
            <small>Ikoyi, Lagos · ₦450m</small>
          </aside>
        </section>
      )}
      {type === 'market' && (
        <section className="marketHero">
          <div>
            <small>CURATED FOR YOU</small>
            <h2>
              Everyday finds.
              <br />
              <em>Better living.</em>
            </h2>
            <button>Start shopping →</button>
          </div>
          <div className="marketTiles">
            <b>✦</b>
            <b>◒</b>
            <b>◐</b>
            <b>◌</b>
          </div>
        </section>
      )}
      <footer>
        <span>
          {type === 'service'
            ? 'Hours · Location · Instagram'
            : 'Curated with care'}
        </span>
        <span>● ● ●</span>
      </footer>
    </div>
  );
}
function Pricing({ plan, setPlan, nav }) {
  const [months, setMonths] = useState(6);
  const points = {
    Starter: [
      'Starter (Editorial) designs',
      'Welcome page for your store',
      'Private preview before publishing',
      'Product pages with share links',
      'Order alerts on your phone (coming soon)',
    ],
    Business: [
      'Starter and Business (Modern) designs',
      'Welcome page for your store',
      'Private preview before publishing',
      'Product pages with share links',
      'Your own .com.ng or .name.ng domain (coming soon)',
      'Order emails and weekly sales report (coming soon)',
      'AI product descriptions (coming soon)',
      'Auto-reply on WhatsApp, Facebook and Instagram (coming soon)',
    ],
    Pro: [
      'Every design, including Pro (Bold)',
      'Welcome page for your store',
      'Private preview before publishing',
      'Product pages with share links',
      'Your own .com.ng or .name.ng domain (coming soon)',
      'Order emails and weekly sales report (coming soon)',
      'AI product descriptions (coming soon)',
      'Auto-reply on WhatsApp, Facebook and Instagram (coming soon)',
    ],
  };
  return (
    <main className='pricing mh'>
      <section className='mh-pagehero'>
        <span className='mh-eyebrow'>Simple, honest pricing</span>
        <h1>
          Start where you are. <em>Grow when you are ready.</em>
        </h1>
        <p>
          Pay for 3 months, 6 months or a year. Pick the plan that matches the
          design you want, and upgrade at any time without taking your website
          down.
        </p>
        <TermTabs months={months} setMonths={setMonths} dark />
      </section>
      <div className='mh-wrap'>
        <div
          className='mh-plans'
          style={{ marginTop: -56, position: 'relative', zIndex: 2 }}
        >
          {Object.entries(plans).map(([n, p]) => (
            <div
              className={'mh-plan' + (n === 'Business' ? ' pop' : '')}
              key={n}
            >
              {n === 'Business' && <span className='mh-badge'>MOST POPULAR</span>}
              <h3>{n}</h3>
              <div className='price'>
                {priceFor(n, months)}
                <small>/ {termLabel(months)}</small>
              </div>
              <ul>
                {points[n].map(point => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              <button
                className={'mh-btn ' + (n === 'Business' ? 'clay' : 'green')}
                onClick={() => {
                  setPlan(n);
                  nav('onboarding');
                }}
              >
                {plan === n ? 'Selected · continue' : 'Choose ' + n}
              </button>
            </div>
          ))}
        </div>
        <p className='mh-incl' style={{ paddingBottom: 90 }}>
          Every plan includes delivery to all Nigerian states, three ways for
          customers to pay, discount codes, and an orders and customers
          dashboard.
        </p>
      </div>
      <Footer nav={nav} />
    </main>
  );
}
function Onboarding({
  step,
  setStep,
  nav,
  plan,
  setPlan,
  access,
  useTemplate,
  template,
  auth,
  setBusiness,
  notify,
}) {
  const steps = ['Business', 'Plan', 'Design', 'Finish'],
    storeSlug = auth?.business?.slug || '',
    storeName = auth?.business?.name || '';
  let next = () => {
      const value = Math.min(step + 1, 3);
      localStorage.setItem('mile_onboarding_step', String(value));
      setStep(value);
    },
    complete = async () => {
      try {
        const response = await api.post('/api/onboarding/complete', {
          accessToken: auth?.token,
          template,
        });
        setBusiness?.(response.data);
        localStorage.removeItem('mile_onboarding');
        localStorage.removeItem('mile_onboarding_step');
        nav('dashboard');
      } catch (error) {
        notify?.(error.message || 'Could not finish setup. Please try again.');
      }
    };
  return (
    <main className="onboard">
      <aside>
        <button className="brand">
          <i>A</i> AMF
        </button>
        <h2>
          Let’s build
          <br />
          <em>your next chapter.</em>
        </h2>
        <p>Take your time. You can always change these later.</p>
        {steps.map((s, i) => (
          <button
            className={i === step ? 'now' : i < step ? 'done' : ''}
            onClick={() => setStep(i)}
            key={s}
          >
            <b>{i < step ? '✓' : String(i + 1).padStart(2, '0')}</b>
            {s}
          </button>
        ))}
      </aside>
      <section className="onboardMain">
        {storeSlug && (
          <div className="onboardStoreAddress">
            <span>Your store link</span>
            <b>{storeLink(storeSlug)}</b>
            <small>{storeName}</small>
          </div>
        )}
        <div className="progress">
          <span>Step {step + 1} of 4</span>
          <i style={{ width: `${(step + 1) * 25}%` }} />
        </div>
        {step === 0 && (
          <BusinessSetup auth={auth} setBusiness={setBusiness} onNext={next} />
        )}{' '}
        {step === 1 && (
          <div className="flowContent">
            <span className="eyebrow">Explore first</span>
            <h1>
              Browse Storefront Designs—<em>no commitment yet.</em>
            </h1>
            <p>
              Locked Storefront Designs are still yours to preview. Choose only
              after you know what fits.
            </p>
            <div className="onboardTemplates">
              {templates
                .filter(
                  t =>
                    !auth?.business?.category ||
                    t.cat === auth.business.category
                )
                .slice(0, 6)
                .map(t => (
                  <article className="onboardDesignCard" key={t.id}>
                    <div
                      className={'templateArt ' + t.tone}
                      style={{
                        backgroundImage: `linear-gradient(180deg, rgba(16,32,23,0.18), rgba(16,32,23,0.78)), url(${t.image})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        color: '#fff',
                      }}
                    >
                      {t.emoji}
                      <small style={{ color: '#fff', textShadow: '0 1px 4px rgba(0,0,0,0.6)' }}>
                        {t.name} · {t.plan}
                      </small>
                    </div>
                    <div>
                      <button
                        className="secondary"
                        onClick={() => {
                          useTemplate(t);
                          nav('templates');
                        }}
                      >
                        Preview
                      </button>
                      <button
                        className="primary"
                        onClick={() => useTemplate(t)}
                      >
                        Use this design
                      </button>
                    </div>
                  </article>
                ))}
            </div>
            <button className="primary" onClick={next}>
              I’ve explored the library →
            </button>
            <button className="textAction" onClick={() => nav('templates')}>
              Open full Storefront Design Library
            </button>
          </div>
        )}{' '}
        {step === 2 && (
          <div className='flowContent'>
            <span className='eyebrow'>Choose your plan</span>
            <h1>
              A plan that grows
              <br />
              <em>with your business.</em>
            </h1>
            <p>
              Pick your AMF plan first. Next you choose a design included in
              it: Pro can use any design, Business can use Business or Starter
              designs, and Starter uses Starter designs. You can change your
              plan or design at any time.
            </p>
            <div className='quickPlans'>
              {Object.entries(plans).map(([n, p]) => (
                <button
                  onClick={() => setPlan(n)}
                  className={plan === n ? 'selected' : ''}
                  key={n}
                >
                  <b>{n}</b>
                  <span>{p.price} / 6 months</span>
                  <small>
                    {n === 'Starter'
                      ? 'Starter designs'
                      : n === 'Business'
                        ? 'Starter + Business designs'
                        : 'Every design'}
                  </small>
                </button>
              ))}
            </div>
            <button
              className='primary'
              onClick={() => {
                setPlan(plan);
                next();
              }}
            >
              Continue with {plan} →
            </button>
          </div>
        )}{' '}
        {step === 3 && (
          <div className='flowContent'>
            <span className='eyebrow'>Your {plan} plan</span>
            <h1>Choose your Storefront Design.</h1>
            <p>
              {plan === 'Pro'
                ? 'You can use any design.'
                : plan === 'Business'
                  ? 'You can use Starter or Business designs.'
                  : 'You can use Starter designs.'}{' '}
              You can change it at any time.
            </p>
            <div className='templatePicker'>
              {(templates.filter(
                t =>
                  access(t) &&
                  (!auth?.business?.category || t.cat === auth.business.category)
              ).length
                ? templates.filter(
                    t =>
                      access(t) &&
                      (!auth?.business?.category ||
                        t.cat === auth.business.category)
                  )
                : templates.filter(t => access(t) && t.cat === templates[0].cat)
              ).map(t => (
                <button
                  onClick={() => useTemplate(t)}
                  key={t.id}
                  className={'templateArt ' + t.tone}
                  style={{
                    backgroundImage: `linear-gradient(180deg, rgba(16,32,23,0.18), rgba(16,32,23,0.8)), url(${t.image})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    color: '#fff',
                    ...(template === t.id
                      ? { outline: '3px solid #16834c', outlineOffset: 3 }
                      : {}),
                  }}
                >
                  {t.emoji}
                  <small style={{ color: '#fff', textShadow: '0 1px 4px rgba(0,0,0,0.6)' }}>
                    {t.name} · {t.plan}
                  </small>
                </button>
              ))}
            </div>
            <button className='primary' onClick={complete}>
              Finish setup →
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
function Dashboard({
  tab,
  setTab,
  nav,
  orders,
  setOrders,
  plan,
  published,
  setPublished,
  template,
  notify,
  auth,
  logout,
  access,
  useTemplate,
  setBusiness,
  setSelected,
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  let tabs = [
    'overview',
    'my store',
    'products',
    'orders',
    'customers',
    'marketing',
    'inventory',
    'reports',
    'website builder',
    'delivery',
    'billing & plan',
    'settings',
  ];
  let bizName = auth?.business?.name || 'Your business';
  let content =
    tab === 'overview' ? (
      <Overview nav={nav} setTab={setTab} auth={auth} />
    ) : tab === 'my store' ? (
      <MyStore
        auth={auth}
        notify={notify}
        setBusiness={setBusiness}
        nav={nav}
      />
    ) : tab === 'products' ? (
      <Products notify={notify} auth={auth} />
    ) : tab === 'orders' ? (
      <Orders notify={notify} auth={auth} setBusiness={setBusiness} />
    ) : tab === 'customers' ? (
      <Customers notify={notify} auth={auth} />
    ) : tab === 'marketing' ? (
      <Marketing notify={notify} auth={auth} setBusiness={setBusiness} />
    ) : tab === 'delivery' ? (
      <Delivery notify={notify} auth={auth} />
    ) : tab === 'reports' ? (
      <Reports notify={notify} auth={auth} />
    ) : tab === 'inventory' ? (
      <Inventory notify={notify} auth={auth} />
    ) : tab === 'website builder' ? (
      <Builder
        template={template}
        notify={notify}
        auth={auth}
        setBusiness={setBusiness}
        nav={nav}
      />
    ) : tab === 'billing & plan' ? (
      <Billing
        auth={auth}
        notify={notify}
        setBusiness={setBusiness}
        nav={nav}
        useTemplate={useTemplate}
        setSelected={setSelected}
      />
    ) : tab === 'settings' ? (
      <>
        <PhoneAlerts auth={auth} notify={notify} />
        <PaymentMethods auth={auth} notify={notify} />
      </>
    ) : (
      <MyStore
        auth={auth}
        notify={notify}
        setBusiness={setBusiness}
        nav={nav}
      />
    );
  return (
    <div className="dashboard">
      <aside className={`side ${mobileNavOpen ? 'mobileOpen' : ''}`}>
        <button className="brand" onClick={() => nav('home')}>
          <i>A</i> AMF
        </button>
        <div className="businessBadge">
          <b>{bizName[0].toUpperCase()}</b>
          <span>
            {bizName}
            <small>{plan} plan</small>
          </span>
          <em>⌄</em>
        </div>
        <div className="sideLinks">
          {tabs.map(t => (
            <button
              className={tab === t ? 'active' : ''}
              onClick={() => {
                setTab(t);
                setMobileNavOpen(false);
              }}
              key={t}
            >
              <i>
                {
                  {
                    overview: '▦',
                    'my store': '⌂',
                    products: '◫',
                    orders: '◒',
                    customers: '◎',
                    marketing: '✺',
                    inventory: '▤',
                    reports: '↗',
                    'website builder': '✦',
                    delivery: '◉',
                    'billing & plan': '₦',
                    settings: '⚙',
                  }[t]
                }
              </i>
              {t}
            </button>
          ))}
        </div>
        <button className="help" onClick={logout}>
          ⎋ Log out
        </button>
      </aside>
      {mobileNavOpen && (
        <button
          className="sideBackdrop"
          aria-label="Close dashboard menu"
          onClick={() => setMobileNavOpen(false)}
        />
      )}
      <section className="dashMain">
        <div className="dashTop">
          <button
            className="dashMenuToggle"
            aria-label="Open dashboard menu"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen(v => !v)}
          >
            ☰
          </button>
          <div>
            <span>
              {new Date().toLocaleDateString('en-NG', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
            </span>
            <h1>
              {tab === 'overview'
                ? `Welcome, ${auth?.user?.name?.split(' ')[0] || 'there'}.`
                : tab[0].toUpperCase() + tab.slice(1)}
            </h1>
          </div>
          <div>
            <button className='secondary mini' onClick={() => nav('store')}>
              Preview website ↗
            </button>
            <button className="avatar">
              {bizName.slice(0, 2).toUpperCase()}
            </button>
          </div>
        </div>
        {content}
      </section>
    </div>
  );
}
function Overview({ nav, setTab, auth }) {
  const [data, setData] = useState(null),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!auth) return;
    fetch('api/dashboard', {
      headers: { authorization: `Bearer ${auth.token}` },
    })
      .then(r => r.json())
      .then(setData)
      .catch(() =>
        setData({
          sales: { total: 0, orders: 0 },
          monthSales: { total: 0, orders: 0 },
          avgOrder: 0,
          bestProduct: null,
          bestDay: null,
          lowStock: [],
          outOfStock: 0,
          customers: 0,
          products: 0,
          recentOrders: [],
          business: auth.business || { slug: 'store' },
        })
      )
      .finally(() => setLoading(false));
  }, [auth]);
  if (loading) return <p className="integration">Loading your dashboard…</p>;
  if (!data)
    return <p className="integration">Could not load your dashboard.</p>;
  let {
    sales,
    monthSales,
    avgOrder,
    bestProduct,
    bestDay,
    lowStock,
    outOfStock,
    customers,
    products,
    recentOrders,
    business,
  } = data;
  let live = business.published && business.paymentStatus === 'active';
  let dayLabel = bestDay
    ? new Date(bestDay.day + 'T00:00:00').toLocaleDateString('en-NG', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      })
    : 'No sales yet';
  let kpis = [
    ['Total sales', money(sales.total), `${sales.orders} orders lifetime`],
    [
      'This month',
      money(monthSales.total),
      `${monthSales.orders} orders so far`,
    ],
    ['Avg. order value', money(avgOrder), 'per completed order'],
    [
      'Best sales day',
      dayLabel,
      bestDay ? money(bestDay.total) + ' in sales' : '',
    ],
  ];
  return (
    <>
      <div className="storeStatus">
        <span className={'dot' + (live ? '' : ' off')} />
        {live ? (
          <>
            {' '}
            Your store is live at{' '}
            <b>{storeLink(business.slug, business.customDomain)}</b>
            {business.customDomain && (
              <small style={{ marginLeft: 8, color: '#5d655f' }}>
                (AMF link: {fallbackStoreLink(business.slug)})
              </small>
            )}
          </>
        ) : (
          <>
            {' '}
            Private preview (only you can see it) at{' '}
            <b>{fallbackStoreLink(business.slug)}</b>
          </>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginLeft: 'auto' }}>
          <button
            type='button'
            className='secondary mini'
            onClick={() => setTab('billing & plan')}
          >
            {business.customDomain ? 'Manage domain' : 'Buy custom domain'}
          </button>
          <button type='button' onClick={() => nav('store')}>
            {live ? 'Visit store ↗' : 'Preview store ↗'}
          </button>
        </div>
      </div>
      {products === 0 && (
        <article className="panel startPanel">
          <h3>Get your store ready</h3>
          <p>Finish these steps, then pay for a plan to publish your store.</p>
          <ol>
            <li>
              <button onClick={() => setTab('products')}>
                Add your first product
              </button>
            </li>
            <li>
              <button onClick={() => setTab('my store')}>
                Customize your store details
              </button>
            </li>
            <li>
              <button onClick={() => setTab('delivery')}>
                Choose the Nigerian states you deliver to
              </button>
            </li>
            <li>
              <button onClick={() => setTab('settings')}>
                Connect your Flutterwave account to take online payments
                (optional)
              </button>
            </li>
            <li>
              <button onClick={() => nav('store')}>
                Preview your website
              </button>
            </li>
            <li>
              <button onClick={() => setTab('billing & plan')}>
                Pay for an AMF plan &amp; publish your store
              </button>
            </li>
          </ol>
        </article>
      )}
      <div className="statGrid">
        {kpis.map(([title, value, sub]) => (
          <article className="stat" key={title}>
            <span>{title}</span>
            <h2>{value}</h2>
            <small>{sub}</small>
          </article>
        ))}
      </div>
      <div className="dashGrid">
        <article className="panel sales">
          <div>
            <h3>Best-selling product</h3>
          </div>
          {bestProduct ? (
            <>
              <div className="bigNum">{bestProduct.name}</div>
              <p>
                {bestProduct.qty} sold · {money(bestProduct.revenue)} in revenue
              </p>
            </>
          ) : (
            <p>
              No sales yet — your top product will show up here once orders come
              in.
            </p>
          )}
        </article>
        <article className="panel quick">
          <h3>Quick actions</h3>
          <button onClick={() => setTab('products')}>＋ Add product</button>
          <button onClick={() => setTab('orders')}>◒ View orders</button>
          <button onClick={() => setTab('marketing')}>✦ Run a promotion</button>
          <button onClick={() => setTab('customers')}>◎ View customers</button>
        </article>
        <article className="panel ordersPanel">
          <div>
            <h3>Recent orders</h3>
            <button onClick={() => setTab('orders')}>View all →</button>
          </div>
          {recentOrders.length ? (
            recentOrders.map(o => (
              <p key={o.id}>
                <b>
                    {o.hasPreorder && (
                      <span
                        style={{
                          display: 'inline-block',
                          marginRight: 6,
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: '#fef3c7',
                          color: '#92400e',
                          fontSize: 10.5,
                          fontWeight: 700,
                        }}
                      >
                        PRE-ORDER
                      </span>
                    )}
                    {o.order_number}
                  <small>
                    {o.state} ·{' '}
                    {new Date(o.created_at).toLocaleDateString('en-NG', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </small>
                </b>
                <span>
                  {money(o.total)}
                  <em>{o.status}</em>
                </span>
              </p>
            ))
          ) : (
            <p>No orders yet.</p>
          )}
        </article>
        <article className="panel lowStock">
          <h3>Stock alerts</h3>
          {lowStock.length ? (
            lowStock.map(p => (
              <p key={p.id}>
                <b>{p.name}</b>
                <span>{p.stock} left</span>
              </p>
            ))
          ) : (
            <p>Nothing running low.</p>
          )}
          {outOfStock > 0 && (
            <p>
              <b>
                {outOfStock} product{outOfStock > 1 ? 's' : ''}
              </b>
              <span>out of stock</span>
            </p>
          )}
          <button onClick={() => setTab('products')}>Manage inventory →</button>
        </article>
      </div>
    </>
  );
}
function Stat({ title, value, up }) {
  return (
    <article className="stat">
      <span>{title}</span>
      <h2>{value}</h2>
      <b>↗ {up}</b>
      <small>vs last month</small>
    </article>
  );
}
function Staff({ notify, auth }) {
  const roles = [
    ['Manager', 'Full access except staff and payment settings'],
    ['Sales', 'Orders, customers, notifications; can view products'],
    ['Inventory', 'Manage products and stock, see notifications'],
  ];
  const [items, setItems] = useState([]),
    [loading, setLoading] = useState(true),
    [show, setShow] = useState(false),
    [saving, setSaving] = useState(false),
    [form, setForm] = useState({
      name: '',
      email: '',
      password: '',
      role: 'Sales',
    });
  let headers = {
    'content-type': 'application/json',
    authorization: `Bearer ${auth?.token}`,
  };
  let load = () =>
    fetch('api/staff', { headers })
      .then(r => r.json())
      .then(d => setItems(Array.isArray(d) ? d : []))
      .catch(() => notify('Could not load staff'))
      .finally(() => setLoading(false));
  useEffect(() => {
    if (auth) load();
  }, [auth]);
  let invite = async () => {
      if (!form.name || !form.email || form.password.length < 6)
        return notify(
          'Name, email and a password of at least 6 characters are required'
        );
      setSaving(true);
      try {
        let r = await fetch('api/staff', {
            method: 'POST',
            headers,
            body: JSON.stringify(form),
          }),
          out = await r.json();
        if (!r.ok) throw new Error(out.error);
        setItems([out, ...items]);
        setShow(false);
        setForm({ name: '', email: '', password: '', role: 'Sales' });
        notify(`${out.name} added as ${out.role}`);
      } catch (e) {
        notify(e.message);
      } finally {
        setSaving(false);
      }
    },
    toggle = async s => {
      let active = s.active ? 0 : 1;
      setItems(items.map(x => (x.id === s.id ? { ...x, active } : x)));
      try {
        await fetch(`api/staff/${s.id}`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ active }),
        });
        notify(active ? 'Access restored' : 'Access paused');
      } catch {
        notify('Could not update');
      }
    },
    setRole = async (s, role) => {
      setItems(items.map(x => (x.id === s.id ? { ...x, role } : x)));
      try {
        await fetch(`api/staff/${s.id}`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ role }),
        });
        notify('Role updated');
      } catch {
        notify('Could not update role');
      }
    },
    remove = async s => {
      try {
        await fetch(`api/staff/${s.id}`, { method: 'DELETE', headers });
        setItems(items.filter(x => x.id !== s.id));
        notify('Staff member removed');
      } catch {
        notify('Could not remove staff');
      }
    };
  return (
    <div className="manage">
      <div className="manageHead">
        <p>
          Invite teammates with only the access they need. They log in with
          their own email.
        </p>
        <button className="primary" onClick={() => setShow(true)}>
          ＋ Add staff
        </button>
      </div>
      {loading ? (
        <p className="integration">Loading staff…</p>
      ) : items.length ? (
        <div className="table">
          <div className="tr th">
            <span>Name</span>
            <span>Email</span>
            <span>Role</span>
            <span>Status</span>
            <span />
          </div>
          {items.map(s => (
            <div className="tr" key={s.id}>
              <span>
                <b>{s.name}</b>
              </span>
              <span>{s.email}</span>
              <span>
                <select
                  value={s.role}
                  onChange={e => setRole(s, e.target.value)}
                >
                  {roles.map(([r]) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </span>
              <span>
                <em className={s.active ? 'live' : 'out'}>
                  {s.active ? 'Active' : 'Paused'}
                </em>
              </span>
              <span>
                <button onClick={() => toggle(s)}>
                  {s.active ? 'Pause' : 'Restore'}
                </button>
                <button onClick={() => remove(s)}>Remove</button>
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="integration">
          No staff yet — add someone above and they can log in right away.
        </p>
      )}
      {show && (
        <Modal title="Add a staff member" close={() => setShow(false)}>
          <label>
            Full name
            <input
              value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label>
            Email
            <input
              type="email"
              value={form.email}
              onChange={e => setForm({ ...form, email: e.target.value })}
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={form.password}
              onChange={e => setForm({ ...form, password: e.target.value })}
              minLength={6}
            />
          </label>
          <label>
            Role
            <select
              value={form.role}
              onChange={e => setForm({ ...form, role: e.target.value })}
            >
              {roles.map(([r]) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <p className="integration">
            {roles.find(r => r[0] === form.role)[1]}
          </p>
          <button className="primary" disabled={saving} onClick={invite}>
            {saving ? 'Adding…' : 'Add staff member'}
          </button>
        </Modal>
      )}
    </div>
  );
}
function Reports({ notify, auth }) {
  const [days, setDays] = useState(30),
    [data, setData] = useState(null),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!auth) return;
    setLoading(true);
    fetch(`api/reports?days=${days}`, {
      headers: { authorization: `Bearer ${auth.token}` },
    })
      .then(r => r.json())
      .then(setData)
      .catch(() => notify('Could not load reports'))
      .finally(() => setLoading(false));
  }, [auth, days]);
  if (loading && !data) return <p className="integration">Loading reports…</p>;
  if (!data) return null;
  let change = p =>
      data.prev[p]
        ? Math.round(((data.totals[p] - data.prev[p]) / data.prev[p]) * 100)
        : null,
    rc = change('revenue'),
    oc = change('orders'),
    max = Math.max(1, ...data.series.map(x => x.revenue));
  return (
    <div className="manage reports">
      <div className="manageHead">
        <p>See sales trends, best products and where your customers are.</p>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {[
            ['revenue', 'Revenue report'],
            ['weekly_sales', 'Weekly sales analysis'],
            ['weekly_orders', 'Weekly order report'],
            ['best_sellers', 'Best-selling products'],
          ].map(([rtype, label]) => (
            <button
              key={rtype}
              type="button"
              className="secondary mini"
              onClick={() =>
                request('POST', '/api/reports/email', auth.token, { days, reportType: rtype })
                  .then(() => notify(`${label} emailed to ${auth?.user?.email || 'your email'}`))
                  .catch(e => notify(e.message))
              }
            >
              Email {label}
            </button>
          ))}
          <select value={days} onChange={e => setDays(+e.target.value)}>
            {[7, 30, 90].map(d => (
              <option key={d} value={d}>
                Last {d} days
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="statGrid">
        <Stat
          title="Revenue"
          value={money(data.totals.revenue)}
          up={rc !== null ? (rc >= 0 ? '+' : '') + rc + '%' : null}
        />
        <Stat
          title="Orders"
          value={data.totals.orders}
          up={oc !== null ? (oc >= 0 ? '+' : '') + oc + '%' : null}
        />
        <Stat title="Discounts given" value={money(data.totals.discounts)} />
        <Stat title="New customers" value={data.newCustomers} />
        <Stat title="Repeat customers" value={data.repeatCustomers} />
      </div>
      <div className="reportChart">
        <b>Revenue by day</b>
        <div className="bars">
          {data.series.map(x => (
            <span
              key={x.day}
              title={x.day + ' · ' + money(x.revenue)}
              style={{ height: 6 + (94 * x.revenue) / max + '%' }}
            />
          ))}
        </div>
      </div>
      <div className="reportCols">
        <div>
          <b>Top products</b>
          {data.topProducts.length ? (
            <ul>
              {data.topProducts.map(p => (
                <li key={p.name}>
                  <span>{p.name}</span>
                  <em>
                    {p.qty} sold · {money(p.revenue)}
                  </em>
                </li>
              ))}
            </ul>
          ) : (
            <p className="integration">No sales yet in this period.</p>
          )}
        </div>
        <div>
          <b>Sales by state</b>
          {data.byState.length ? (
            <ul>
              {data.byState.map(s => (
                <li key={s.state}>
                  <span>{s.state}</span>
                  <em>
                    {s.orders} orders · {money(s.revenue)}
                  </em>
                </li>
              ))}
            </ul>
          ) : (
            <p className="integration">No orders yet in this period.</p>
          )}
        </div>
        <div>
          <b>Orders by status</b>
          {data.byStatus.length ? (
            <ul>
              {data.byStatus.map(s => (
                <li key={s.status}>
                  <span>{s.status}</span>
                  <em>{s.count}</em>
                </li>
              ))}
            </ul>
          ) : (
            <p className="integration">Nothing yet.</p>
          )}
        </div>
      </div>
      {modalPreviewOpen && (
        <Modal title={`Modal Preview · ${activeModalTpl.name}`} close={() => setModalPreviewOpen(false)}>
          <div style={{ display: 'grid', gap: 14 }}>
            <p style={{ margin: 0, fontSize: 12.5, color: '#64748b' }}>
              This is how shoppers see your {activeModalTpl.name.toLowerCase()} when they open your storefront.
            </p>
            <div
              style={{
                borderRadius: 16,
                overflow: 'hidden',
                border: `1px solid ${activeModalTpl.accentBorder}`,
                boxShadow: '0 20px 44px rgba(15, 23, 42, 0.16)',
                background: '#fff',
              }}
            >
              <div style={{ background: activeModalTpl.headerBg, color: '#fff', padding: '18px 20px' }}>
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
                  {(noticeModal.badge || activeModalTpl.badge).toUpperCase()}
                </span>
                <h3 style={{ margin: 0, fontSize: 20, color: '#fff', fontFamily: activeFonts.serif }}>
                  {noticeModal.title || activeModalTpl.defaultTitle}
                </h3>
              </div>
              <div style={{ padding: '18px 20px', display: 'grid', gap: 14 }}>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: '#334155' }}>
                  {noticeModal.message || activeModalTpl.defaultMessage}
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    style={{
                      background: activeModalTpl.buttonBg,
                      color: '#fff',
                      border: 0,
                      borderRadius: previewRadius,
                      padding: '10px 18px',
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: 'pointer',
                    }}
                    onClick={() => setModalPreviewOpen(false)}
                  >
                    {noticeModal.ctaLabel || activeModalTpl.defaultCta}
                  </button>
                  <button
                    type="button"
                    className="secondary mini"
                    onClick={() => {
                      updateNoticeModal({ enabled: true });
                      setModalPreviewOpen(false);
                      notify('Modal enabled — click Save changes to publish');
                    }}
                  >
                    Use this modal
                  </button>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {Object.values(NOTICE_MODAL_TEMPLATES).map(tpl => (
                <button
                  key={tpl.id}
                  type="button"
                  className={noticeModal.template === tpl.id ? 'primary mini' : 'secondary mini'}
                  onClick={() => pickNoticeTemplate(tpl.id)}
                >
                  {tpl.name}
                </button>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
function Inventory({ notify, auth }) {
  const [items, setItems] = useState([]),
    [loading, setLoading] = useState(true),
    [q, setQ] = useState(''),
    [filter, setFilter] = useState('all');
  let headers = {
    'content-type': 'application/json',
    authorization: `Bearer ${auth?.token}`,
  };
  useEffect(() => {
    if (!auth) return;
    fetch('api/products', { headers })
      .then(r => r.json())
      .then(d => setItems(Array.isArray(d) ? d : []))
      .catch(() => notify('Could not load inventory'))
      .finally(() => setLoading(false));
  }, [auth]);
  let adjust = async (p, delta) => {
    let stock = Math.max(0, p.stock + delta);
    setItems(items.map(x => (x.id === p.id ? { ...x, stock } : x)));
    try {
      let r = await fetch(`api/products/${p.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ stock }),
      });
      if (!r.ok) throw new Error();
    } catch {
      notify('Could not update stock');
      setItems(items.map(x => (x.id === p.id ? { ...x, stock: p.stock } : x)));
    }
  };
  let visible = items.filter(
    p =>
      p.name.toLowerCase().includes(q.toLowerCase()) &&
      (filter === 'all' ||
        (filter === 'low' && p.stock > 0 && p.stock < 5) ||
        (filter === 'out' && p.stock === 0))
  );
  let low = items.filter(p => p.stock > 0 && p.stock < 5).length,
    out = items.filter(p => p.stock === 0).length;
  return (
    <div className="manage">
      <div className="manageHead">
        <p>
          Track stock and adjust it directly — no need to open each product.
        </p>
      </div>
      <div className="statGrid small">
        <Stat title="Products" value={items.length} />
        <Stat title="Low stock" value={low} />
        <Stat title="Out of stock" value={out} />
      </div>
      <div className="deliveryTools">
        <input
          className="search"
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Search products..."
        />
        <button
          className={filter === 'all' ? 'active' : ''}
          onClick={() => setFilter('all')}
        >
          All
        </button>
        <button
          className={filter === 'low' ? 'active' : ''}
          onClick={() => setFilter('low')}
        >
          Low stock
        </button>
        <button
          className={filter === 'out' ? 'active' : ''}
          onClick={() => setFilter('out')}
        >
          Out of stock
        </button>
      </div>
      {loading ? (
        <p className="integration">Loading inventory…</p>
      ) : visible.length ? (
        <div className="table">
          <div className="tr th">
            <span>Product</span>
            <span>Category</span>
            <span>Stock</span>
            <span>Status</span>
            <span />
          </div>
          {visible.map(p => (
            <div className="tr" key={p.id}>
              <span className="prod">
                {p.image ? (
                  <img className="prodThumb" src={p.image} alt={p.name} />
                ) : (
                  <i className="prodThumb placeholder">◻</i>
                )}
                <b>{p.name}</b>
              </span>
              <span>{p.category}</span>
              <span className={p.stock < 5 ? 'low' : ''}>{p.stock}</span>
              <span>
                <em
                  className={
                    p.stock === 0 ? 'out' : p.stock < 5 ? 'low' : 'live'
                  }
                >
                  {p.stock === 0
                    ? 'Out of stock'
                    : p.stock < 5
                      ? 'Low stock'
                      : 'In stock'}
                </em>
              </span>
              <span className="stockAdjust">
                <button onClick={() => adjust(p, -1)} disabled={p.stock === 0}>
                  −
                </button>
                <button onClick={() => adjust(p, 1)}>＋</button>
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="integration">No products match.</p>
      )}
    </div>
  );
}
function NotificationsTab({ notify, auth, onRead }) {
  const [data, setData] = useState(null),
    [loading, setLoading] = useState(true);
  let headers = { authorization: `Bearer ${auth?.token}` };
  let load = () =>
    fetch('api/notifications', { headers })
      .then(r => r.json())
      .then(setData)
      .catch(() => notify('Could not load notifications'))
      .finally(() => setLoading(false));
  useEffect(() => {
    if (auth) load();
  }, [auth]);
  let readAll = async () => {
    await fetch('api/notifications/read-all', { method: 'POST', headers });
    load();
    onRead && onRead();
  };
  if (loading) return <p className="integration">Loading notifications…</p>;
  let items = data?.items || [];
  return (
    <div className="manage">
      <div className="manageHead">
        <p>Order updates and stock alerts live here.</p>
        {!!data?.unread && (
          <button className="secondary" onClick={readAll}>
            Mark all as read
          </button>
        )}
      </div>
      {items.length ? (
        <div className="notifList">
          {items.map(n => (
            <div
              className={'notifRow' + (n.read_at ? '' : ' unread')}
              key={n.id}
            >
              <span>{n.message}</span>
              <small>
                {new Date(n.created_at).toLocaleString('en-NG', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </small>
            </div>
          ))}
        </div>
      ) : (
        <p className="integration">
          Nothing yet — order and stock alerts will show up here.
        </p>
      )}
    </div>
  );
}
function Products({ notify, auth }) {
  const [items, setItems] = useState([]),
    [query, setQuery] = useState(''),
    [loading, setLoading] = useState(true),
    [show, setShow] = useState(false),
    [saving, setSaving] = useState(false),
    [imgBusy, setImgBusy] = useState(false),
    [form, setForm] = useState({
      name: '',
      price: '',
      stock: '',
      category: '',
      image: '',
      options: '',
      colors: '',
      description: '',
    }),
    [edit, setEdit] = useState(null),
    [editForm, setEditForm] = useState(null);
  let headers = () => ({
    'content-type': 'application/json',
    authorization: `Bearer ${auth?.token}`,
  });
  let compressImage = file =>
    new Promise((resolve, reject) => {
      const image = new Image(),
        reader = new FileReader();
      reader.onload = () => {
        image.onload = () => {
          let max = 1200,
            quality = 0.82,
            data = '';
          for (let i = 0; i < 16; i++) {
            const scale = Math.min(
              1,
              max / Math.max(image.naturalWidth, image.naturalHeight)
            );
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
            canvas.height = Math.max(
              1,
              Math.round(image.naturalHeight * scale)
            );
            canvas
              .getContext('2d')
              .drawImage(image, 0, 0, canvas.width, canvas.height);
            data = canvas.toDataURL('image/jpeg', quality);
            if (data.length <= 450000) break;
            if (quality > 0.45) quality -= 0.08;
            else {
              max = Math.round(max * 0.78);
              quality = 0.7;
            }
          }
          if (!data || data.length > 1800000)
            return reject(
              new Error(
                'Image is still too large after compression. Choose another photo.'
              )
            );
          resolve(data);
        };
        image.onerror = () =>
          reject(
            new Error(
              'Could not read this image. Choose a JPG, PNG, or WEBP photo.'
            )
          );
        image.src = String(reader.result);
      };
      reader.onerror = () => reject(new Error('Could not read this image.'));
      reader.readAsDataURL(file);
    });
  useEffect(() => {
    if (!auth) return;
    fetch('api/products', { headers: headers() })
      .then(r => r.json())
      .then(d => setItems(Array.isArray(d) ? d : []))
      .catch(() => notify('Could not load products'))
      .finally(() => setLoading(false));
  }, [auth]);
  let visible = items.filter(p =>
    p.name.toLowerCase().includes(query.toLowerCase())
  );
  let onImage = async e => {
    let file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15000000)
      return notify('Please choose an image under 15MB');
    setImgBusy(true);
    try {
      let image = await compressImage(file);
      setForm(f => ({ ...f, image }));
    } catch (error) {
      notify(error.message || 'Could not prepare this image');
    } finally {
      setImgBusy(false);
    }
  };
  let openEdit = p => {
      setEdit(p);
      setEditForm({
        name: p.name,
        price: p.price,
        stock: p.stock,
        category: p.category,
        image: p.image || '',
        options: (p.options || []).join(', '),
        colors: (p.colors || []).join(', '),
        description: p.description || '',
        studio: p.studio || null,
        status: p.status || 'active',
      });
    },
    onEditImage = async e => {
      let file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 15000000)
        return notify('Please choose an image under 15MB');
      setImgBusy(true);
      try {
        let image = await compressImage(file);
        setEditForm(f => ({ ...f, image }));
      } catch (error) {
        notify(error.message || 'Could not prepare this image');
      } finally {
        setImgBusy(false);
      }
    },
    saveEdit = async () => {
      if (!editForm.name || !editForm.price)
        return notify('Name and price are required');
      setSaving(true);
      try {
        let r = await fetch(`api/products/${edit.id}`, {
            method: 'PUT',
            headers: headers(),
            body: JSON.stringify({
              name: editForm.name,
              price: +editForm.price,
              stock: +editForm.stock || 0,
              category: editForm.category,
              description: editForm.description,
              image: editForm.image || null,
              studio: editForm.studio || undefined,
              options: editForm.options
                .split(',')
                .map(x => x.trim())
                .filter(Boolean),
              colors: String(editForm.colors || '')
                .split(',')
                .map(x => x.trim())
                .filter(Boolean),
              status: editForm.status,
            }),
          }),
          out = await r.json();
        if (!r.ok) throw new Error(out.error);
        setItems(items.map(x => (x.id === out.id ? out : x)));
        setEdit(null);
        notify('Product updated');
      } catch (e) {
        notify(e.message);
      } finally {
        setSaving(false);
      }
    };
  let remove = async p => {
    try {
      await fetch(`api/products/${p.id}`, {
        method: 'DELETE',
        headers: headers(),
      });
      setItems(items.filter(x => x.id !== p.id));
      notify('Product removed');
    } catch {
      notify('Could not remove product');
    }
  };
  let save = async () => {
    if (!form.name || !form.price) return notify('Name and price are required');
    setSaving(true);
    try {
      let r = await fetch('api/products', {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify({
            name: form.name,
            price: +form.price,
            stock: +form.stock || 0,
            category: form.category || 'Uncategorized',
            description: form.description,
            image: form.image || null,
            studio: form.studio || undefined,
            options: form.options
              .split(',')
              .map(x => x.trim())
              .filter(Boolean),
            colors: String(form.colors || '')
              .split(',')
              .map(x => x.trim())
              .filter(Boolean),
          }),
        }),
        out = await r.json();
      if (!r.ok) throw new Error(out.error);
      setItems([out, ...items]);
      setShow(false);
      setForm({
        name: '',
        price: '',
        stock: '',
        category: '',
        image: '',
        options: '',
        colors: '',
        description: '',
      });
      notify('Product added');
    } catch (e) {
      notify(e.message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="manage">
      <div className="manageHead">
        <p>Keep your catalogue fresh and ready to sell.</p>
        <BulkStudio
          auth={auth}
          notify={notify}
          products={items}
          onSaved={out =>
            setItems(list => list.map(x => (x.id === out.id ? out : x)))
          }
        />
        <button className="primary" onClick={() => setShow(true)}>
          ＋ Add product
        </button>
      </div>
      <input
        className="search"
        value={query}
        onChange={e => setQuery(e.target.value)}
        placeholder="Search products..."
      />
      {loading ? (
        <p className="integration">Loading products…</p>
      ) : (
        <div className="table">
          {items.length ? null : (
            <p className="integration">
              No products yet — add your first one above.
            </p>
          )}
          {items.length > 0 && (
            <div className="tr th">
              <span>Product</span>
              <span>Price</span>
              <span>Stock</span>
              <span>Status</span>
              <span />
            </div>
          )}
          {visible.map(p => (
            <div className="tr" key={p.id}>
              <span className="prod">
                {p.image ? (
                  <img className="prodThumb" src={p.image} alt={p.name} />
                ) : (
                  <i className="prodThumb placeholder">◻</i>
                )}
                <b>
                  {p.name}
                  <small>
                    {p.category} · SKU-00{p.id}
                  </small>
                </b>
              </span>
              <span>{money(p.price)}</span>
              <span className={p.stock < 5 ? 'low' : ''}>{p.stock}</span>
              <span>
                <em className={p.stock ? 'live' : 'out'}>
                  {p.stock ? 'Active' : 'Out of stock'}
                </em>
              </span>
              <span className="rowActions">
                <button onClick={() => openEdit(p)}>Edit</button>
                <button onClick={() => remove(p)}>Remove</button>
              </span>
            </div>
          ))}
        </div>
      )}
      {show && (
        <Modal title="Add a product" close={() => setShow(false)}>
          <label>
            Product name
            <input
              value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })}
              placeholder="New AMF product"
            />
          </label>
          <label>
            Price
            <input
              value={form.price}
              onChange={e => setForm({ ...form, price: e.target.value })}
              type="number"
              placeholder="15000"
            />
          </label>
          <label>
            Stock quantity
            <input
              value={form.stock}
              onChange={e => setForm({ ...form, stock: e.target.value })}
              type="number"
              placeholder="10"
            />
          </label>
          <label>
            Category
            <input
              value={form.category}
              onChange={e => setForm({ ...form, category: e.target.value })}
              placeholder="e.g. Fashion"
            />
          </label>
          <label>
            Sizes / Options (comma separated)
            <input
              value={form.options}
              onChange={e => setForm({ ...form, options: e.target.value })}
              placeholder="e.g. Small, Medium, Large"
            />
          </label>
          <SizeChips
            value={form.options}
            onChange={options => setForm({ ...form, options })}
          />
          <small>
            Leave blank if customers do not need to choose a size or option.
          </small>
          <label>
            Colors (comma separated — or type custom colors)
            <input
              value={form.colors}
              onChange={e => setForm({ ...form, colors: e.target.value })}
              placeholder="e.g. Black, White, Navy Blue, Olive"
            />
          </label>
          <ColorChips
            value={form.colors}
            onChange={colors => setForm({ ...form, colors })}
          />
          <small>
            Leave blank if this product does not have color choices.
          </small>
          <label>
            Description
            <textarea
              rows={4}
              value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })}
              placeholder='Tell customers about this product'
              style={{
                border: '1px solid #d9ddd6',
                padding: 11,
                borderRadius: 6,
                font: 'inherit',
              }}
            />
          </label>
          <label>
            Product image
            <input type="file" accept="image/*" onChange={onImage} />
          </label>
          {imgBusy && <small>Preparing image…</small>}
          {form.image && (
            <img className="prodPreview" src={form.image} alt="Preview" />
          )}
          <StudioLauncher
            auth={auth}
            notify={notify}
            image={form.image}
            name={form.name}
            studio={form.studio}
            onApply={(it, out) =>
              setForm(f => ({ ...f, image: out.image, studio: out.studio }))
            }
          />
          <button className="primary" disabled={saving || imgBusy} onClick={save}>
            {imgBusy ? 'Preparing image…' : saving ? 'Saving…' : 'Save product'}
          </button>
        </Modal>
      )}
      {edit && (
        <Modal title={'Edit ' + edit.name} close={() => setEdit(null)}>
          <label>
            Product name
            <input
              value={editForm.name}
              onChange={e => setEditForm({ ...editForm, name: e.target.value })}
            />
          </label>
          <label>
            Price
            <input
              value={editForm.price}
              onChange={e =>
                setEditForm({ ...editForm, price: e.target.value })
              }
              type="number"
            />
          </label>
          <label>
            Stock quantity
            <input
              value={editForm.stock}
              onChange={e =>
                setEditForm({ ...editForm, stock: e.target.value })
              }
              type="number"
            />
          </label>
          <label>
            Category
            <input
              value={editForm.category}
              onChange={e =>
                setEditForm({ ...editForm, category: e.target.value })
              }
            />
          </label>
          <label>
            Sizes / Options (comma separated)
            <input
              value={editForm.options}
              onChange={e =>
                setEditForm({ ...editForm, options: e.target.value })
              }
              placeholder="e.g. Small, Medium, Large"
            />
          </label>
          <SizeChips
            value={editForm.options}
            onChange={options => setEditForm({ ...editForm, options })}
          />
          <label>
            Colors (comma separated — or type custom colors)
            <input
              value={editForm.colors || ''}
              onChange={e =>
                setEditForm({ ...editForm, colors: e.target.value })
              }
              placeholder="e.g. Black, White, Navy Blue, Olive"
            />
          </label>
          <ColorChips
            value={editForm.colors || ''}
            onChange={colors => setEditForm({ ...editForm, colors })}
          />
          <label>
            Description
            <textarea
              rows={4}
              value={editForm.description}
              onChange={e => setEditForm({ ...editForm, description: e.target.value })}
              placeholder='Tell customers about this product'
              style={{
                border: '1px solid #d9ddd6',
                padding: 11,
                borderRadius: 6,
                font: 'inherit',
              }}
            />
          </label>
          <small>These choices appear on the customer product page.</small>
          <label>
            Visibility
            <select
              value={editForm.status}
              onChange={e =>
                setEditForm({ ...editForm, status: e.target.value })
              }
            >
              <option value="active">Active — visible in store</option>
              <option value="hidden">Hidden — not shown in store</option>
            </select>
          </label>
          <label>
            Product image
            <input type="file" accept="image/*" onChange={onEditImage} />
          </label>
          {imgBusy && <small>Preparing image…</small>}
          {editForm.image && (
            <img className="prodPreview" src={editForm.image} alt="Preview" />
          )}
          <StudioLauncher
            auth={auth}
            notify={notify}
            image={editForm.image}
            name={editForm.name}
            productId={edit && edit.id}
            studio={editForm.studio}
            onApply={(it, out) =>
              setEditForm(f => ({ ...f, image: out.image, studio: out.studio }))
            }
          />
          <button className="primary" disabled={saving || imgBusy} onClick={saveEdit}>
            {imgBusy ? 'Preparing image…' : saving ? 'Saving…' : 'Save changes'}
          </button>
        </Modal>
      )}
    </div>
  );
}
function buildOrderWhatsappMessage(o, storeName) {
  const itemLines = Array.isArray(o.items) && o.items.length
    ? o.items
        .map(
          it =>
            `- ${it.name || 'Item'}${it.variant ? ` (${it.variant})` : ''} x${Number(it.quantity || 1)}: ${money(Number(it.price || 0) * Number(it.quantity || 1))}`
        )
        .join('\n')
    : '';
  return [
    `Hello ${o.customer_name || 'Customer'},`,
    `Your payment has been CONFIRMED at ${storeName || 'our store'}!`,
    '',
    `Order Number: ${o.order_number}`,
    `Total Price Paid: ${money(o.total)}`,
    ...(itemLines ? [`Items:\n${itemLines}`] : []),
    ...(Number(o.delivery_fee || 0) > 0
      ? [`Delivery (${o.state || 'Nigeria'}): ${money(o.delivery_fee)}`]
      : []),
    ...(o.bookingDate
      ? [`Appointment: ${o.bookingDate}${o.bookingTime ? ` at ${formatTimeLabel(o.bookingTime)}` : ''}`]
      : []),
    ...([o.address, o.state].filter(Boolean).length
      ? [`Delivery Address: ${[o.address, o.state].filter(Boolean).join(', ')}`]
      : []),
    '',
    'Thank you for your order — we are processing it now!',
  ].join('\n');
}

function Orders({ notify, auth, setBusiness }) {
  const [items, setItems] = useState([]),
    [preorders, setPreorders] = useState([]),
    [viewTab, setViewTab] = useState('orders'),
    [waConfirm, setWaConfirm] = useState(null),
    [selectedOrder, setSelectedOrder] = useState(null),
    [loading, setLoading] = useState(true);
  let headers = {
    'content-type': 'application/json',
    authorization: `Bearer ${auth?.token}`,
  };
  useEffect(() => {
    if (!auth) return;
    Promise.all([
      fetch('api/orders', { headers }).then(r => r.json()).catch(() => []),
      fetch('api/preorders', { headers }).then(r => r.json()).catch(() => []),
    ])
      .then(([ordersData, preordersData]) => {
        setItems(Array.isArray(ordersData) ? ordersData : []);
        setPreorders(Array.isArray(preordersData) ? preordersData : []);
      })
      .catch(() => notify('Could not load orders'))
      .finally(() => setLoading(false));
  }, [auth]);
  const updatePreorder = async (p, status) => {
    const prev = preorders;
    setPreorders(preorders.map(x => (x.id === p.id ? { ...x, status } : x)));
    try {
      const r = await fetch(`api/preorders/${p.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status }),
      });
      if (!r.ok) throw new Error();
      notify(`${p.preorderNumber} marked ${status}`);
    } catch {
      setPreorders(prev);
      notify('Could not update pre-order');
    }
  };
  const exportPreordersCsv = () => {
    const rows = [
      ['Ref', 'Product', 'Option', 'Qty', 'Customer', 'WhatsApp', 'Email', 'Note', 'Status', 'Date'],
      ...preorders.map(p => [
        p.preorderNumber || '',
        p.productName || '',
        p.variant || '',
        p.quantity || 1,
        p.name || '',
        p.whatsapp || '',
        p.email || '',
        p.note || '',
        p.status || 'Pending',
        p.created_at || '',
      ]),
    ];
    const csv = rows
      .map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(','))
      .join(String.fromCharCode(10));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'preorders.csv';
    a.click();
  };
  let update = async (o, status) => {
      let prev = items;
      setItems(items.map(x => (x.id === o.id ? { ...x, status } : x)));
      try {
        let r = await fetch(`api/orders/${o.id}`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ status }),
        });
        if (!r.ok) throw new Error();
        notify(`${o.order_number} marked ${status}`);
      } catch {
        setItems(prev);
        notify('Could not update order');
      }
    },
    markPaid = async o => {
      const prePhone = o.whatsapp || o.phone || '';
      const preMsg = buildOrderWhatsappMessage(o, auth?.business?.name);
      const preUrl = waUrl(prePhone, preMsg);
      if (preUrl) {
        try {
          window.open(preUrl, '_blank', 'noopener,noreferrer');
        } catch {}
      }
      try {
        const out = await request(
          'POST',
          `/api/orders/${o.id}/mark-paid`,
          auth.token
        );
        setItems(items.map(x => (x.id === o.id ? { ...x, ...out } : x)));
        setSelectedOrder(curr => (curr && curr.id === o.id ? { ...curr, ...out } : curr));
        const custPhone = out.customerWhatsapp || prePhone;
        const defaultMsg = out.whatsappConfirmText || preMsg;
        setWaConfirm({
          orderNumber: o.order_number,
          customerName: o.customer_name || 'Customer',
          customerWhatsapp: custPhone,
          text: defaultMsg,
        });
        notify(
          preUrl
            ? `${o.order_number} confirmed — WhatsApp opened with confirmation message`
            : `${o.order_number} confirmed as paid`
        );
      } catch (e) {
        notify(e.message);
      }
    },
    flagDispute = async o => {
      const reason = window.prompt(
        `Describe the payment dispute or chargeback on order ${o.order_number}:`,
        'Customer payment dispute / chargeback'
      );
      if (reason === null) return;
      try {
        const out = await request(
          'POST',
          `/api/orders/${o.id}/dispute`,
          auth.token,
          { reason }
        );
        setItems(items.map(x => (x.id === o.id ? { ...x, ...out } : x)));
        setSelectedOrder(curr => (curr && curr.id === o.id ? { ...curr, ...out } : curr));
        notify(`Dispute alert emailed for ${o.order_number}`);
      } catch (e) {
        notify(e.message);
      }
    },
    exportCsv = () => {
      let rows = [
          [
            'Order',
            'Customer',
            'WhatsApp / Phone',
            'Email',
            'Address',
            'City',
            'State',
            'Landmark',
            'Instructions',
            'Items',
            'Subtotal',
            'Delivery Fee',
            'Discount',
            'Total',
            'Payment Method',
            'Payment Status',
            'Status',
            'Booking',
            'Date',
          ],
          ...items.map(o => [
            o.order_number,
            o.customer_name || '',
            o.whatsapp || o.phone || '',
            o.email || '',
            o.address || '',
            o.city || '',
            o.state || '',
            o.landmark || '',
            o.instructions || '',
            Array.isArray(o.items)
              ? o.items
                  .map(
                    it =>
                      `${it.name || 'Item'}${it.variant ? ` (${it.variant})` : ''}${it.isPreorder ? ' [PRE-ORDER]' : ''} x${it.quantity || 1}`
                  )
                  .join('; ')
              : '',
            o.subtotal ?? '',
            o.delivery_fee ?? 0,
            o.discount ?? 0,
            o.total,
            o.paymentMethod || '',
            o.paymentStatus || '',
            o.status,
            o.bookingDate ? `${o.bookingDate}${o.bookingTime ? ` ${o.bookingTime}` : ''}` : '',
            o.created_at,
          ]),
        ],
        csv = rows
          .map(r =>
            r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')
          )
          .join(String.fromCharCode(10)),
        a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = 'orders.csv';
      a.click();
    };
  return (
    <div className="manage">
      <div className="manageHead">
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={viewTab === 'orders' ? 'primary mini' : 'secondary mini'}
            onClick={() => setViewTab('orders')}
          >
            Orders ({items.length})
          </button>
          <button
            type="button"
            className={viewTab === 'preorders' ? 'primary mini' : 'secondary mini'}
            onClick={() => setViewTab('preorders')}
          >
            Pre-orders ({preorders.length})
          </button>
          <p style={{ margin: 0 }}>
            {viewTab === 'preorders'
              ? 'Customer pre-order requests (WhatsApp & email) for out-of-stock products.'
              : `${items.length} order${items.length === 1 ? '' : 's'} across your business.`}
          </p>
        </div>
        {viewTab === 'orders' && items.length > 0 && (
          <button className="secondary" onClick={exportCsv}>
            Export CSV
          </button>
        )}
        {viewTab === 'preorders' && preorders.length > 0 && (
          <button className="secondary" onClick={exportPreordersCsv}>
            Export Pre-orders CSV
          </button>
        )}
      </div>
      {waConfirm && (
        <div
          style={{
            marginBottom: 16,
            padding: 16,
            borderRadius: 12,
            border: '1px solid #86efac',
            background: '#ecfdf5',
            display: 'grid',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <strong style={{ color: '#065f46', fontSize: 14 }}>
              ✓ Payment Confirmed for {waConfirm.orderNumber} — Notify {waConfirm.customerName} on WhatsApp
            </strong>
            <button
              type="button"
              className="secondary mini"
              onClick={() => setWaConfirm(null)}
            >
              Dismiss
            </button>
          </div>
          <div style={{ fontSize: 12.5, color: '#047857' }}>
            Customer WhatsApp: <b>{waConfirm.customerWhatsapp || 'No number on order'}</b>
          </div>
          <textarea
            rows={3}
            value={waConfirm.text}
            onChange={e => setWaConfirm({ ...waConfirm, text: e.target.value })}
            style={{
              width: '100%',
              padding: '9px 11px',
              borderRadius: 8,
              border: '1px solid #a7f3d0',
              fontSize: 13,
              background: '#fff',
            }}
          />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {waUrl(waConfirm.customerWhatsapp, waConfirm.text) ? (
              <a
                href={waUrl(waConfirm.customerWhatsapp, waConfirm.text)}
                target="_blank"
                rel="noreferrer"
                className="primary"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '9px 16px',
                  borderRadius: 8,
                  background: '#16a34a',
                  color: '#fff',
                  textDecoration: 'none',
                  fontWeight: 700,
                  fontSize: 13,
                }}
              >
                Send Payment Confirmation on WhatsApp ↗
              </a>
            ) : (
              <span style={{ fontSize: 12.5, color: '#b45309' }}>
                No valid WhatsApp number saved on this order.
              </span>
            )}
            <button
              type="button"
              className="secondary mini"
              onClick={() => {
                navigator.clipboard?.writeText(waConfirm.text);
                notify('Confirmation message copied');
              }}
            >
              Copy message
            </button>
          </div>
        </div>
      )}
      {loading ? (
        <p className="integration">Loading…</p>
      ) : viewTab === 'preorders' ? (
        <>
          <PreorderSettingsCard
            auth={auth}
            notify={notify}
            setBusiness={setBusiness}
            compact
          />
          {preorders.length ? (
          <div className="table ordersTable">
            <div className="tr th">
              <span>Product &amp; Ref</span>
              <span>Customer</span>
              <span>WhatsApp &amp; Email</span>
              <span>Status</span>
              <span />
            </div>
            {preorders.map(p => (
              <div className="tr" key={p.id}>
                <span>
                  <b>
                    {p.productName} × {p.quantity || 1}
                    <small>
                      {p.preorderNumber}
                      {p.variant ? ` · ${p.variant}` : ''}
                      {p.created_at
                        ? ` · ${new Date(p.created_at).toLocaleDateString('en-NG', {
                            month: 'short',
                            day: 'numeric',
                          })}`
                        : ''}
                    </small>
                  </b>
                </span>
                <span>
                  {p.name || 'Customer'}
                  {p.note && <small style={{ display: 'block', color: '#64748b' }}>{p.note}</small>}
                </span>
                <span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 12.5 }}>
                    <a
                      href={waUrl(
                        p.whatsapp,
                        `Hello ${p.name || 'there'}, your pre-order (${p.preorderNumber}) for ${p.productName} is ready!`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#0f766e', fontWeight: 600 }}
                    >
                      WhatsApp: {p.whatsapp} ↗
                    </a>
                    <a href={`mailto:${p.email}`} style={{ color: '#334155' }}>
                      {p.email}
                    </a>
                  </div>
                </span>
                <span>
                  <select
                    value={p.status || 'Pending'}
                    onChange={e => updatePreorder(p, e.target.value)}
                  >
                    {['Pending', 'Contacted', 'Notified', 'Fulfilled', 'Cancelled'].map(s => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </span>
                <span />
              </div>
            ))}
          </div>
        ) : (
          <p className="integration">
            No pre-orders yet — when customers pre-order out-of-stock products, their WhatsApp numbers and emails will appear here.
          </p>
        )}
        </>
      ) : items.length ? (
        <div className="table ordersTable">
          <div className="tr th">
            <span>Order</span>
            <span>Customer</span>
            <span>Total</span>
            <span>Status</span>
            <span />
          </div>
          {items.map(o => (
            <div className="tr" key={o.id}>
              <span>
                <b>
                    {o.hasPreorder && (
                      <span
                        style={{
                          display: 'inline-block',
                          marginRight: 6,
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: '#fef3c7',
                          color: '#92400e',
                          fontSize: 10.5,
                          fontWeight: 700,
                        }}
                      >
                        PRE-ORDER
                      </span>
                    )}
                    {o.order_number}
                  <small>
                    {new Date(o.created_at).toLocaleDateString('en-NG', {
                      month: 'short',
                      day: 'numeric',
                    })}{' '}
                    · {o.state} · {o.paymentMethod || 'Pay on delivery'}:{' '}
                    <span
                      style={
                        o.paymentStatus === 'awaiting confirmation'
                          ? { color: '#b45309', fontWeight: 700 }
                          : o.paymentStatus === 'paid'
                            ? { color: '#15803d', fontWeight: 700 }
                            : undefined
                      }
                    >
                      {o.paymentStatus === 'awaiting confirmation'
                        ? 'Customer paid — waiting confirmation'
                        : o.paymentStatus || 'unpaid'}
                    </span>
                    {o.payerName ? ` · Sender: ${o.payerName}` : ''}
                    {o.bookingDate ? ` · Booked: ${o.bookingDate}${o.bookingTime ? ` ${formatTimeLabel(o.bookingTime)}` : ''}` : ''}
                    {Array.isArray(o.items) && o.items.length > 0 && (
                      <>
                        <span style={{ display: 'block', marginTop: 3, color: '#0f172a', fontWeight: 600 }}>
                          {o.items
                            .map(
                              it =>
                                `${it.name || 'Item'}${it.variant ? ` (Size: ${it.variant})` : ''}${it.isPreorder ? ' [Pre-order]' : ''} × ${it.quantity || 1}`
                            )
                            .join(', ')}
                        </span>
                      </>
                    )}
                    {(o.address || o.city || o.state) && (
                      <span style={{ display: 'block', marginTop: 2, color: '#475569' }}>
                        Address: {[o.address, o.city, o.state].filter(Boolean).join(', ')}
                        {o.landmark ? ` (Near: ${o.landmark})` : ''}
                      </span>
                    )}
                    {o.instructions && (
                      <span style={{ display: 'block', marginTop: 2, color: '#64748b' }}>
                        Note: {o.instructions}
                      </span>
                    )}
                  </small>
                </b>
              </span>
              <span>
                {o.customer_name || '—'}
                {(o.whatsapp || o.phone) && (
                  <small style={{ display: 'block', color: '#475569' }}>
                    WhatsApp: {o.whatsapp || o.phone}
                  </small>
                )}
                {o.email && (
                  <small style={{ display: 'block', color: '#64748b' }}>
                    {o.email}
                  </small>
                )}
              </span>
              <span>{money(o.total)}</span>
              <span>
                <span
                  style={{
                    display: 'inline-block',
                    padding: '4px 10px',
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 700,
                    background:
                      o.paymentStatus === 'paid'
                        ? '#dcfce7'
                        : o.paymentStatus === 'awaiting confirmation'
                          ? '#fef3c7'
                          : o.status === 'Cancelled'
                            ? '#fee2e2'
                            : '#f1f5f9',
                    color:
                      o.paymentStatus === 'paid'
                        ? '#166534'
                        : o.paymentStatus === 'awaiting confirmation'
                          ? '#92400e'
                          : o.status === 'Cancelled'
                            ? '#991b1b'
                            : '#334155',
                  }}
                >
                  {o.paymentStatus === 'paid'
                    ? 'Confirmed'
                    : o.paymentStatus === 'awaiting confirmation'
                      ? 'Waiting confirmation'
                      : o.status || 'New'}
                </span>
              </span>
              <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  className="secondary mini"
                  onClick={() => setSelectedOrder(o)}
                  style={{ whiteSpace: 'nowrap' }}
                >
                  View details
                </button>
                {o.paymentStatus !== 'paid' && o.status !== 'Cancelled' && (
                  <button
                    type="button"
                    className="primary"
                    onClick={() => markPaid(o)}
                    style={{
                      background: '#0f766e',
                      color: '#fff',
                      border: 'none',
                      borderRadius: 8,
                      padding: '8px 16px',
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      boxShadow: '0 2px 8px rgba(15, 118, 110, 0.22)',
                    }}
                  >
                    Confirm
                  </button>
                )}
                {o.paymentStatus === 'paid' && (o.whatsapp || o.phone) && (
                  <a
                    href={waUrl(
                      o.whatsapp || o.phone,
                      buildOrderWhatsappMessage(o, auth?.business?.name)
                    )}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '8px 14px',
                      borderRadius: 8,
                      background: '#16a34a',
                      color: '#fff',
                      textDecoration: 'none',
                      fontWeight: 700,
                      fontSize: 12.5,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    WhatsApp Confirm ↗
                  </a>
                )}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="integration">
          No orders yet — they'll show up here as customers check out at your
          store.
        </p>
      )}
      {selectedOrder && (
        <Modal
          title={`Order ${selectedOrder.order_number}`}
          close={() => setSelectedOrder(null)}
        >
          <div style={{ display: 'grid', gap: 14, fontSize: 13.5, color: '#0f172a' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
              <div style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', marginBottom: 6 }}>CUSTOMER DETAILS</div>
                <div><b>Name:</b> {selectedOrder.customer_name || '—'}</div>
                <div><b>Phone:</b> {selectedOrder.phone || '—'}</div>
                <div><b>WhatsApp:</b> {selectedOrder.whatsapp || selectedOrder.phone || '—'}</div>
                <div><b>Email:</b> {selectedOrder.email || '—'}</div>
              </div>
              <div style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', marginBottom: 6 }}>DELIVERY DETAILS</div>
                <div><b>Address:</b> {selectedOrder.address || '—'}</div>
                <div><b>City / Area:</b> {selectedOrder.city || '—'}</div>
                <div><b>State:</b> {selectedOrder.state || '—'}</div>
                {selectedOrder.landmark && <div><b>Landmark:</b> {selectedOrder.landmark}</div>}
                {selectedOrder.instructions && <div><b>Instructions:</b> {selectedOrder.instructions}</div>}
                {selectedOrder.bookingDate && (
                  <div>
                    <b>Appointment:</b> {selectedOrder.bookingDate}
                    {selectedOrder.bookingTime ? ` at ${formatTimeLabel(selectedOrder.bookingTime)}` : ''}
                  </div>
                )}
              </div>
            </div>

            <div style={{ padding: 12, borderRadius: 10, background: '#fff', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', marginBottom: 8 }}>ORDERED ITEMS</div>
              <div style={{ display: 'grid', gap: 8 }}>
                {(selectedOrder.items || []).map((it, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      paddingBottom: 6,
                      borderBottom: '1px solid #f1f5f9',
                    }}
                  >
                    <div>
                      <strong>{it.name || 'Item'}</strong>
                      {it.isPreorder && (
                        <span style={{ marginLeft: 6, padding: '1px 6px', borderRadius: 999, background: '#fef3c7', color: '#92400e', fontSize: 10, fontWeight: 700 }}>
                          PRE-ORDER
                        </span>
                      )}
                      <div style={{ fontSize: 12, color: '#475569' }}>
                        Qty: {it.quantity || 1}
                        {it.variant ? ` · Size/Option: ${it.variant}` : ''}
                        {' · '}Unit: {money(it.price || 0)}
                      </div>
                    </div>
                    <strong>{money(Number(it.price || 0) * Number(it.quantity || 1))}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0', display: 'grid', gap: 4 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', marginBottom: 4 }}>PAYMENT &amp; TOTALS</div>
              <div><b>Method:</b> {selectedOrder.paymentMethod || 'Checkout'} ({selectedOrder.paymentStatus || 'unpaid'})</div>
              {selectedOrder.payerName && <div><b>Sender Name:</b> {selectedOrder.payerName}</div>}
              {selectedOrder.transferNote && <div><b>Transfer Note:</b> {selectedOrder.transferNote}</div>}
              <div><b>Subtotal:</b> {money(selectedOrder.subtotal ?? selectedOrder.total)}</div>
              {Number(selectedOrder.discount || 0) > 0 && (
                <div><b>Discount{selectedOrder.promoCode ? ` (${selectedOrder.promoCode})` : ''}:</b> −{money(selectedOrder.discount)}</div>
              )}
              <div>
                <b>Delivery Fee:</b> {money(selectedOrder.delivery_fee || 0)}
                {selectedOrder.deliveryPayLater ? ' (Customer pays rider)' : ''}
              </div>
              <div style={{ fontSize: 15, marginTop: 4 }}><b>Total:</b> {money(selectedOrder.total)}</div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {selectedOrder.paymentStatus !== 'paid' && selectedOrder.status !== 'Cancelled' && (
                <button
                  type="button"
                  className="primary"
                  onClick={() => markPaid(selectedOrder)}
                  style={{
                    background: '#0f766e',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 8,
                    padding: '9px 18px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Confirm Payment &amp; Open WhatsApp
                </button>
              )}
              {selectedOrder.paymentStatus === 'paid' && (selectedOrder.whatsapp || selectedOrder.phone) && (
                <a
                  href={waUrl(
                    selectedOrder.whatsapp || selectedOrder.phone,
                    buildOrderWhatsappMessage(selectedOrder, auth?.business?.name)
                  )}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '9px 16px',
                    borderRadius: 8,
                    background: '#16a34a',
                    color: '#fff',
                    textDecoration: 'none',
                    fontWeight: 700,
                  }}
                >
                  Send Confirmation on WhatsApp ↗
                </a>
              )}
              <button type="button" className="secondary" onClick={() => setSelectedOrder(null)}>
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
function MyStore({
  auth,
  notify,
  template,
  access,
  useTemplate,
  setBusiness,
  nav,
}) {
  const b = auth?.business || {};
  const [form, setForm] = useState({
      name: b.name || '',
      tagline: b.tagline || '',
      phone: b.phone || '',
      whatsapp: b.whatsapp || '',
      email: b.email || '',
      telegram: b.telegram || '',
    }),
    [saving, setSaving] = useState(false);
  let set = k => e => setForm({ ...form, [k]: e.target.value }),
    save = async () => {
      if (!form.name.trim()) return notify('Business name is required');
      setSaving(true);
      try {
        let r = await fetch('api/business', {
            method: 'PATCH',
            headers: {
              'content-type': 'application/json',
              authorization: `Bearer ${auth.token}`,
            },
            body: JSON.stringify(form),
          }),
          out = await r.json();
        if (!r.ok) throw new Error(out.error);
        setBusiness(out);
        notify('Store details saved');
      } catch (e) {
        notify(e.message);
      } finally {
        setSaving(false);
      }
    };
  return (
    <div className="manage myStore">
      <div className="storeStatus">
        <span className="dot" /> Your website address{' '}
        <b>{storeLink(b.slug, b.customDomain)}</b>
        <button onClick={() => nav('store')}>Preview website ↗</button>
      </div>
      <div className="storeForm">
        <h3>Store details</h3>
        <label>
          Business name
          <input value={form.name} onChange={set('name')} />
        </label>
        <label>
          Tagline
          <input
            value={form.tagline}
            onChange={set('tagline')}
            placeholder="Shown on your welcome page"
          />
        </label>
        <label>
          Phone
          <input
            value={form.phone}
            onChange={set('phone')}
            placeholder="08031234567"
          />
        </label>
        <label>
          WhatsApp number
          <input
            value={form.whatsapp}
            onChange={set('whatsapp')}
            placeholder="Shoppers can chat with you here"
          />
        </label>
        <label>
          Contact email
          <input
            type="email"
            value={form.email}
            onChange={set('email')}
            placeholder="Shown on your store contact section"
          />
        </label>
        <label>
          Telegram username
          <input
            value={form.telegram}
            onChange={set('telegram')}
            placeholder="@yourbusiness"
          />
        </label>
        <StoreLinkEditor auth={auth} notify={notify} setBusiness={setBusiness} />
        <button className="primary" disabled={saving} onClick={save}>
          {saving ? 'Saving…' : 'Save details'}
        </button>
      </div>
      <PreorderSettingsCard auth={auth} notify={notify} setBusiness={setBusiness} />
      <ServiceAvailabilityCard auth={auth} notify={notify} setBusiness={setBusiness} />
      <ChangeEmailCard auth={auth} notify={notify} />
    </div>
  );
}
function PreorderSettingsCard({ auth, notify, setBusiness, compact = false }) {
  const b = auth?.business || {};
  const saved = b.preorder && typeof b.preorder === 'object' ? b.preorder : null;
  const [cfg, setCfg] = useState(() => ({
    enabled: saved ? saved.enabled !== false : true,
    whatsapp: saved?.whatsapp || b.whatsapp || '',
    phone: saved?.phone || b.phone || '',
    email: saved?.email || b.email || '',
    note: saved?.note || '',
  }));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const nextSaved = b.preorder && typeof b.preorder === 'object' ? b.preorder : null;
    setCfg({
      enabled: nextSaved ? nextSaved.enabled !== false : true,
      whatsapp: nextSaved?.whatsapp ?? b.whatsapp ?? '',
      phone: nextSaved?.phone ?? b.phone ?? '',
      email: nextSaved?.email ?? b.email ?? '',
      note: nextSaved?.note || '',
    });
  }, [b.id, b.preorder, b.whatsapp, b.phone, b.email]);

  const persistPreorder = async (nextCfg, successMsg) => {
    if (!auth?.token) return;
    setSaving(true);
    try {
      const r = await fetch('api/business', {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${auth.token}`,
        },
        body: JSON.stringify({ preorder: nextCfg }),
      });
      const out = await r.json();
      if (!r.ok) throw new Error(out.error || 'Could not save pre-order settings');
      setBusiness?.(out);
      notify(successMsg || 'Pre-order settings saved');
    } catch (e) {
      notify(e.message || 'Could not save pre-order settings');
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = () => {
    const nextCfg = { ...cfg, enabled: !cfg.enabled };
    setCfg(nextCfg);
    persistPreorder(
      nextCfg,
      nextCfg.enabled
        ? 'Pre-orders turned ON for out-of-stock products'
        : 'Pre-orders turned OFF for out-of-stock products'
    );
  };

  return (
    <div
      className="storeForm"
      style={
        compact
          ? {
              marginBottom: 16,
              padding: 16,
              borderRadius: 12,
              border: '1px solid #e2e8f0',
              background: '#f8fafc',
            }
          : undefined
      }
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h3 style={{ margin: 0 }}>Pre-orders &amp; Customer Contact</h3>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            Turn pre-orders ON or OFF for out-of-stock items and set the contact details customers can use to reach you.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={toggleEnabled}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 14px',
            borderRadius: 999,
            border: cfg.enabled ? '1px solid #059669' : '1px solid #cbd5e1',
            background: cfg.enabled ? '#ecfdf5' : '#fff',
            color: cfg.enabled ? '#065f46' : '#475569',
            fontWeight: 700,
            fontSize: 12.5,
            cursor: 'pointer',
          }}
        >
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: '50%',
              background: cfg.enabled ? '#10b981' : '#94a3b8',
            }}
          />
          {cfg.enabled ? 'Pre-orders ON (click to turn OFF)' : 'Pre-orders OFF (click to turn ON)'}
        </button>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 10,
          marginTop: 12,
        }}
      >
        <label>
          WhatsApp number for customers
          <input
            value={cfg.whatsapp}
            onChange={e => setCfg({ ...cfg, whatsapp: e.target.value })}
            placeholder="08031234567"
          />
        </label>
        <label>
          Phone number for calls
          <input
            value={cfg.phone}
            onChange={e => setCfg({ ...cfg, phone: e.target.value })}
            placeholder="08031234567"
          />
        </label>
        <label>
          Contact email address
          <input
            type="email"
            value={cfg.email}
            onChange={e => setCfg({ ...cfg, email: e.target.value })}
            placeholder="orders@yourbusiness.com"
          />
        </label>
      </div>
      <label style={{ marginTop: 8 }}>
        Pre-order contact note / restock timeline (optional)
        <input
          value={cfg.note}
          onChange={e => setCfg({ ...cfg, note: e.target.value })}
          placeholder="e.g. Restocking within 5–7 days. Chat us on WhatsApp anytime."
        />
      </label>
      <div style={{ marginTop: 10, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="primary"
          disabled={saving}
          onClick={() => persistPreorder(cfg, 'Pre-order contact details saved')}
        >
          {saving ? 'Saving…' : 'Save pre-order settings'}
        </button>
      </div>
    </div>
  );
}
function ServiceAvailabilityCard({ auth, notify, setBusiness, compact = false }) {
  const b = auth?.business || {};
  const defaultIsService = isServiceBusiness(b.category, b.availability);
  const saved = b.availability && typeof b.availability === 'object' ? b.availability : null;
  const [avail, setAvail] = useState(() => ({
    ...DEFAULT_AVAILABILITY,
    ...(saved || {}),
    enabled: saved ? saved.enabled !== false : defaultIsService,
  }));
  const [customSlot, setCustomSlot] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const nextSaved = b.availability && typeof b.availability === 'object' ? b.availability : null;
    setAvail({
      ...DEFAULT_AVAILABILITY,
      ...(nextSaved || {}),
      enabled: nextSaved ? nextSaved.enabled !== false : isServiceBusiness(b.category, b.availability),
    });
  }, [b.id, b.category, b.availability]);

  const toggleDay = day => {
    const days = Array.isArray(avail.days) ? avail.days : [];
    const nextDays = days.includes(day) ? days.filter(d => d !== day) : WEEK_DAYS.filter(d => d === day || days.includes(d));
    setAvail({ ...avail, days: nextDays.length ? nextDays : [day] });
  };

  const allSlots = generateTimeSlots({ ...avail, disabledSlots: [] });
  const disabledSet = new Set(Array.isArray(avail.disabledSlots) ? avail.disabledSlots : []);

  const toggleSlot = slotValue => {
    const next = new Set(disabledSet);
    if (next.has(slotValue)) next.delete(slotValue);
    else next.add(slotValue);
    setAvail({ ...avail, disabledSlots: Array.from(next).sort() });
  };

  const addCustom = () => {
    if (!/^\d{2}:\d{2}$/.test(customSlot)) return notify('Choose a time in HH:MM format');
    const existing = Array.isArray(avail.customSlots) ? avail.customSlots : [];
    if (!existing.includes(customSlot)) {
      setAvail({ ...avail, customSlots: [...existing, customSlot].sort() });
    }
    setCustomSlot('');
  };

  const saveAvailability = async () => {
    setSaving(true);
    try {
      const r = await fetch('api/business', {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${auth.token}`,
        },
        body: JSON.stringify({ availability: avail }),
      });
      const out = await r.json();
      if (!r.ok) throw new Error(out.error || 'Could not save availability');
      setBusiness(out);
      notify('Service availability saved');
    } catch (e) {
      notify(e.message || 'Could not save availability');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="storeForm" style={compact ? { marginTop: 18, paddingTop: 18, borderTop: '1px solid #e2e8f0' } : undefined}>
      <h3>Service Availability &amp; Booking Times</h3>
      <p style={{ margin: '0 0 12px', fontSize: 13, color: '#64748b' }}>
        {defaultIsService
          ? `Set the days and time slots customers can book for your ${b.category || 'service'} storefront.`
          : 'Optionally let customers choose a booking day and time at checkout.'}
      </p>
      <label style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 10, cursor: 'pointer', marginBottom: 12 }}>
        <input
          type="checkbox"
          checked={Boolean(avail.enabled)}
          onChange={e => setAvail({ ...avail, enabled: e.target.checked })}
          style={{ width: 16, height: 16 }}
        />
        <span>Accept customer bookings during available times</span>
      </label>
      {avail.enabled && (
        <>
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Available days</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {WEEK_DAYS.map(day => {
                const active = (avail.days || []).includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    style={{
                      padding: '6px 11px',
                      borderRadius: 8,
                      border: active ? '1px solid #0f766e' : '1px solid #cbd5e1',
                      background: active ? '#0f766e' : '#fff',
                      color: active ? '#fff' : '#334155',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, marginBottom: 12 }}>
            <label>
              Available from
              <input
                type="time"
                value={avail.startTime}
                onChange={e => setAvail({ ...avail, startTime: e.target.value })}
              />
            </label>
            <label>
              Available until
              <input
                type="time"
                value={avail.endTime}
                onChange={e => setAvail({ ...avail, endTime: e.target.value })}
              />
            </label>
            <label>
              Slot length
              <select
                value={avail.slotMinutes}
                onChange={e => setAvail({ ...avail, slotMinutes: Number(e.target.value) })}
              >
                {[15, 30, 45, 60, 90, 120].map(m => (
                  <option key={m} value={m}>{m} mins</option>
                ))}
              </select>
            </label>
          </div>
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
              Bookable time slots (click any slot to mark unavailable/break)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {allSlots.map(slot => {
                const blocked = disabledSet.has(slot.value);
                return (
                  <button
                    key={slot.value}
                    type="button"
                    onClick={() => toggleSlot(slot.value)}
                    title={blocked ? 'Blocked — click to enable' : 'Available — click to block'}
                    style={{
                      padding: '5px 9px',
                      borderRadius: 7,
                      fontSize: 12,
                      border: blocked ? '1px dashed #cbd5e1' : '1px solid #0f766e',
                      background: blocked ? '#f8fafc' : '#ecfdf5',
                      color: blocked ? '#94a3b8' : '#065f46',
                      textDecoration: blocked ? 'line-through' : 'none',
                      cursor: 'pointer',
                    }}
                  >
                    {slot.label}
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="time"
                value={customSlot}
                onChange={e => setCustomSlot(e.target.value)}
                style={{ width: 130 }}
              />
              <button type="button" className="secondary" onClick={addCustom}>
                + Add custom time
              </button>
            </div>
          </div>
          <label>
            Booking note for customers
            <input
              value={avail.note || ''}
              onChange={e => setAvail({ ...avail, note: e.target.value })}
              placeholder="e.g. Home service available or arrive 10 mins early"
            />
          </label>
        </>
      )}
      <button type="button" className="primary" disabled={saving} onClick={saveAvailability}>
        {saving ? 'Saving…' : 'Save availability'}
      </button>
    </div>
  );
}
function ChangeEmailCard({ auth, notify }) {
  const [newEmail, setNewEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [awaitingCode, setAwaitingCode] = useState(false);
  const [busy, setBusy] = useState(false);

  const requestChange = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      await request('POST', '/api/auth/change-email/request', auth.token, {
        newEmail,
        password,
      });
      setAwaitingCode(true);
      notify(`Confirmation code sent to ${newEmail}`);
    } catch (err) {
      notify(err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmChange = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      const out = await request('POST', '/api/auth/change-email/confirm', auth.token, {
        newEmail,
        code,
      });
      notify(`Account email updated to ${out.email}`);
      setAwaitingCode(false);
      setPassword('');
      setCode('');
    } catch (err) {
      notify(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="storeForm" style={{ marginTop: 18 }}>
      <h3>Account email address</h3>
      <p className="integration">
        Current sign-in email: <b>{auth?.user?.email}</b>. Changing it sends security &amp; confirmation emails to both addresses.
      </p>
      {!awaitingCode ? (
        <form onSubmit={requestChange} style={{ display: 'grid', gap: 10 }}>
          <label>
            New email address
            <input
              type="email"
              value={newEmail}
              onChange={e => setNewEmail(e.target.value)}
              placeholder="new-email@example.com"
              required
            />
          </label>
          <label>
            Current password
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
          </label>
          <button type="submit" className="secondary" disabled={busy}>
            {busy ? 'Sending code…' : 'Send email change verification code'}
          </button>
        </form>
      ) : (
        <form onSubmit={confirmChange} style={{ display: 'grid', gap: 10 }}>
          <label>
            6-digit code sent to {newEmail}
            <input
              value={code}
              onChange={e => setCode(e.target.value)}
              placeholder="123456"
              required
            />
          </label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'Confirming…' : 'Confirm new email'}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => setAwaitingCode(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
function Delivery({ notify, auth }) {
  const [list, setList] = useState([]),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    [q, setQ] = useState(''),
    [bulk, setBulk] = useState(''),
    [payNow, setPayNow] = useState(true);
  let headers = {
    'content-type': 'application/json',
    authorization: `Bearer ${auth?.token}`,
  };
  useEffect(() => {
    if (!auth) return;
    fetch('api/delivery', { headers })
      .then(r => r.json())
      .then(d => setList(Array.isArray(d) ? d : []))
      .catch(() => notify('Could not load delivery settings'))
      .finally(() => setLoading(false));
  }, [auth]);
  useEffect(() => {
    if (!auth) return;
    request('GET', '/api/delivery/settings', auth.token)
      .then(d => setPayNow(d.payAtCheckout))
      .catch(() => {});
  }, [auth]);
  let savePayNow = async value => {
    setPayNow(value);
    try {
      await request('PUT', '/api/delivery/settings', auth.token, {
        payAtCheckout: value,
      });
      notify(
        value
          ? 'Customers will pay delivery at checkout'
          : 'Customers will pay delivery to the rider'
      );
    } catch (e) {
      setPayNow(!value);
      notify(e.message);
    }
  };
  let edit = (state, patch) =>
      setList(list.map(x => (x.state === state ? { ...x, ...patch } : x))),
    save = async () => {
      setSaving(true);
      try {
        let r = await fetch('api/delivery', {
            method: 'PUT',
            headers,
            body: JSON.stringify({ states: list }),
          }),
          out = await r.json();
        if (!r.ok) throw new Error(out.error);
        setList(out);
        notify('Delivery settings saved');
      } catch (e) {
        notify(e.message);
      } finally {
        setSaving(false);
      }
    },
    visible = list
      .filter(x => x.state.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => a.state.localeCompare(b.state)),
    on = list.filter(x => x.enabled).length;
  return (
    <div className="manage">
      <div className="manageHead">
        <p>
          Shoppers pick their state at checkout and see the exact fee.{' '}
          <b>
            {on} of {list.length}
          </b>{' '}
          Nigerian states enabled.
        </p>
        <button className="primary" disabled={saving} onClick={save}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
      <div className='storeForm'>
        <h3>How customers pay for delivery</h3>
        <label>
          <span>
            <input
              type='checkbox'
              checked={payNow}
              onChange={e => savePayNow(e.target.checked)}
            />{' '}
            Customers pay the delivery fee at checkout
          </span>
        </label>
        <p className='integration'>
          {payNow
            ? 'The delivery fee is added to the amount customers pay online.'
            : 'Customers pay only for their items online and give your rider the delivery fee when the order arrives.'}{' '}
          This applies to online Flutterwave payments. With pay-on-delivery
          checkout, everything is paid when the order arrives.
        </p>
      </div>
      <div className="deliveryTools">
        <input
          className="search"
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Search states..."
        />
        <button onClick={() => setList(list.map(x => ({ ...x, enabled: 1 })))}>
          Enable all
        </button>
        <button onClick={() => setList(list.map(x => ({ ...x, enabled: 0 })))}>
          Disable all
        </button>
        <span>
          <input
            type="number"
            min="0"
            value={bulk}
            onChange={e => setBulk(e.target.value)}
            placeholder="One fee for all (₦)"
          />
          <button
            onClick={() =>
              bulk !== '' && setList(list.map(x => ({ ...x, fee: +bulk })))
            }
          >
            Apply to all
          </button>
        </span>
      </div>
      {loading ? (
        <p className="integration">Loading delivery zones…</p>
      ) : (
        <div className="deliveryList">
          {visible.map(x => (
            <label key={x.state} className={x.enabled ? '' : 'off'}>
              <span>
                <b>{x.state}</b>
                <small>{x.enabled ? 'Delivering' : 'Not delivering'}</small>
              </span>
              <input
                type="number"
                min="0"
                value={x.fee}
                onChange={e => edit(x.state, { fee: +e.target.value })}
              />
              <em>₦</em>
              <input
                type="checkbox"
                title="Deliver to this state"
                checked={!!x.enabled}
                onChange={e =>
                  edit(x.state, { enabled: e.target.checked ? 1 : 0 })
                }
              />
            </label>
          ))}
          {!visible.length && (
            <p className="integration">No state matches “{q}”.</p>
          )}
        </div>
      )}
      <p className="integration">
        Set a price for each state, or one price for all. Only enabled states
        appear at your checkout.
      </p>
    </div>
  );
}
const BUILDER_SWATCHES = [
  ['Emerald', '#0c604d'],
  ['Obsidian', '#0f172a'],
  ['Terracotta', '#b45309'],
  ['Gold', '#b18b55'],
  ['Cobalt', '#1d4ed8'],
  ['Plum', '#9d174d'],
];

const SURFACE_THEMES = {
  auto: { label: 'Template default', bg: '', text: '' },
  ivory: { label: 'Warm Ivory', bg: '#f8f5ed', text: '#1f2922' },
  clean: { label: 'Crisp White', bg: '#ffffff', text: '#0f172a' },
  sand: { label: 'Warm Sand', bg: '#f1ebe0', text: '#2a241d' },
  dark: { label: 'Obsidian Dark', bg: '#171411', text: '#f4eee4' },
};

const FONT_PAIRINGS = {
  editorial: { label: 'Editorial Serif (Playfair + DM Sans)', serif: "'Playfair Display', Georgia, serif", sans: "'DM Sans', system-ui, sans-serif" },
  modern: { label: 'Modern Clean (Manrope)', serif: "'Manrope', system-ui, sans-serif", sans: "'Manrope', system-ui, sans-serif" },
  classic: { label: 'Luxury Classic (DM Serif + Sans)', serif: "'DM Serif Display', Georgia, serif", sans: "'DM Sans', system-ui, sans-serif" },
  minimal: { label: 'Crisp Minimal (System Sans)', serif: "system-ui, -apple-system, sans-serif", sans: "system-ui, -apple-system, sans-serif" },
};

const BUTTON_RADII = {
  square: '0px',
  rounded: '10px',
  pill: '999px',
};

const BG_SWATCHES = [
  ['Cream', '#f8f5ed'],
  ['Pure White', '#ffffff'],
  ['Warm Sand', '#f1ebe0'],
  ['Soft Mint', '#f0fdf4'],
  ['Blush Rose', '#fdf2f8'],
  ['Deep Charcoal', '#171411'],
];

function contrastTextForHex(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || '').trim());
  if (!m) return '';
  const lum = (0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16)) / 255;
  return lum < 0.52 ? '#f8fafc' : '#0f172a';
}

function Builder({ template, notify, auth, setBusiness, nav }) {
  let t = templates.find(x => x.id === template) || templates[0],
    site = auth?.business?.site || {};
  const [form, setForm] = useState({
      headline: site.headline || '',
      label: site.label || '',
      button: site.button || '',
      about: site.about || '',
      footer: site.footer || '',
      instagram: site.instagram || '',
      facebook: site.facebook || '',
      accent: site.accent || '#0c604d',
      backgroundColor: site.backgroundColor || '',
      surfaceTheme: site.surfaceTheme || 'auto',
      fontStyle: site.fontStyle || 'editorial',
      heroLayout: site.heroLayout || 'standard',
      buttonShape: site.buttonShape || 'rounded',
      gridCols: site.gridCols || 'auto',
      heroImage: site.heroImage || '',
      showAnnouncement: site.showAnnouncement !== false,
      showNewsletter: site.showNewsletter !== false,
      noticeModal: normalizeNoticeModal(site.noticeModal),
    }),
    [previewDevice, setPreviewDevice] = useState('desktop'),
    [modalPreviewOpen, setModalPreviewOpen] = useState(false),
    [saving, setSaving] = useState(false);

  useEffect(() => {
    const s = auth?.business?.site || {};
    setForm({
      headline: s.headline || '',
      label: s.label || '',
      button: s.button || '',
      about: s.about || '',
      footer: s.footer || '',
      instagram: s.instagram || '',
      facebook: s.facebook || '',
      accent: s.accent || '#0c604d',
      backgroundColor: s.backgroundColor || '',
      surfaceTheme: s.surfaceTheme || 'auto',
      fontStyle: s.fontStyle || 'editorial',
      heroLayout: s.heroLayout || 'standard',
      buttonShape: s.buttonShape || 'rounded',
      gridCols: s.gridCols || 'auto',
      heroImage: s.heroImage || '',
      showAnnouncement: s.showAnnouncement !== false,
      showNewsletter: s.showNewsletter !== false,
      noticeModal: normalizeNoticeModal(s.noticeModal),
    });
  }, [auth?.business?.id]);

  let set = k => e => setForm({ ...form, [k]: e.target.value }),
    uploadHeroBanner = e => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          const maxW = 1400;
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          setForm(curr => ({ ...curr, heroImage: canvas.toDataURL('image/jpeg', 0.82) }));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    },
    resetDesignStyle = () => {
      setForm(curr => ({
        ...curr,
        accent: '#0c604d',
        backgroundColor: '',
        surfaceTheme: 'auto',
        fontStyle: 'editorial',
        heroLayout: 'standard',
        buttonShape: 'rounded',
        gridCols: 'auto',
        heroImage: '',
        showAnnouncement: true,
        showNewsletter: true,
        noticeModal: normalizeNoticeModal({ enabled: false, template: 'welcome' }),
      }));
      notify('Reset style settings — click Save changes to publish');
    },
    save = async () => {
      setSaving(true);
      try {
        let r = await fetch('api/business', {
            method: 'PATCH',
            headers: {
              'content-type': 'application/json',
              authorization: `Bearer ${auth.token}`,
            },
            body: JSON.stringify({ site: form }),
          }),
          out = await r.json();
        if (!r.ok) throw new Error(out.error);
        setBusiness(out);
        notify('Website design changes saved');
      } catch (e) {
        notify(e.message);
      } finally {
        setSaving(false);
      }
    };

  const activeSurface = SURFACE_THEMES[form.surfaceTheme] || SURFACE_THEMES.auto;
  const activeFonts = FONT_PAIRINGS[form.fontStyle] || FONT_PAIRINGS.editorial;
  const previewBg = form.backgroundColor || activeSurface.bg || (t.plan === 'Pro' ? '#171411' : '#f8f5ed');
  const previewText =
    (form.backgroundColor ? contrastTextForHex(form.backgroundColor) : '') ||
    activeSurface.text ||
    (t.plan === 'Pro' ? '#f4eee4' : '#1f2922');
  const previewRadius = BUTTON_RADII[form.buttonShape] || '10px';
  const previewBanner = form.heroImage || t.image;
  const noticeModal = form.noticeModal || normalizeNoticeModal({});
  const pickNoticeTemplate = tplId => {
    const tpl = NOTICE_MODAL_TEMPLATES[tplId] || NOTICE_MODAL_TEMPLATES.welcome;
    setForm(curr => ({
      ...curr,
      noticeModal: {
        ...(curr.noticeModal || {}),
        template: tpl.id,
        badge: tpl.badge,
        title: tpl.defaultTitle,
        message: tpl.defaultMessage,
        ctaLabel: tpl.defaultCta,
      },
    }));
  };
  const updateNoticeModal = patch =>
    setForm(curr => ({
      ...curr,
      noticeModal: { ...(curr.noticeModal || normalizeNoticeModal({})), ...patch },
    }));
  const activeModalTpl =
    NOTICE_MODAL_TEMPLATES[noticeModal.template] || NOTICE_MODAL_TEMPLATES.welcome;
  const previewGridCols =
    previewDevice === 'mobile'
      ? 2
      : form.gridCols === '4'
        ? 4
        : form.gridCols === '2'
          ? 2
          : 3;

  return (
    <div className="builder">
      <div className="builderTools">
        <b>Customize your store design</b>

        <div style={{ padding: '12px', borderRadius: 10, border: '1px solid #e2e8f0', background: '#f8fafc', display: 'grid', gap: 10 }}>
          <strong style={{ fontSize: 12.5, color: '#0f172a' }}>Colors, Fonts &amp; Layout</strong>
          <div>
            <div style={{ fontSize: 12, marginBottom: 6, fontWeight: 600 }}>Accent colour</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              {BUILDER_SWATCHES.map(([label, hex]) => (
                <button
                  key={hex}
                  type="button"
                  title={label}
                  onClick={() => setForm({ ...form, accent: hex })}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 999,
                    background: hex,
                    border: form.accent.toLowerCase() === hex ? '2.5px solid #0f172a' : '1.5px solid #fff',
                    boxShadow: '0 0 0 1px #cbd5e1',
                    padding: 0,
                  }}
                />
              ))}
              <input
                type="color"
                value={form.accent}
                onChange={set('accent')}
                aria-label="Custom accent colour"
                style={{ width: 32, height: 26, padding: 0, border: 0 }}
              />
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600 }}>Website background colour</span>
              {form.backgroundColor && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, backgroundColor: '' })}
                  style={{ border: 0, background: 'transparent', color: '#64748b', fontSize: 11, fontWeight: 600, cursor: 'pointer', padding: 0 }}
                >
                  Reset
                </button>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              {BG_SWATCHES.map(([label, hex]) => (
                <button
                  key={hex}
                  type="button"
                  title={label}
                  onClick={() => setForm({ ...form, backgroundColor: hex })}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 999,
                    background: hex,
                    border: form.backgroundColor?.toLowerCase() === hex ? '2.5px solid #0f172a' : '1.5px solid #e2e8f0',
                    boxShadow: '0 0 0 1px #cbd5e1',
                    padding: 0,
                  }}
                />
              ))}
              <input
                type="color"
                value={form.backgroundColor || activeSurface.bg || '#f8f5ed'}
                onChange={e => setForm({ ...form, backgroundColor: e.target.value })}
                aria-label="Custom website background colour"
                style={{ width: 32, height: 26, padding: 0, border: 0 }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <label>
              Surface tone
              <select value={form.surfaceTheme} onChange={set('surfaceTheme')}>
                {Object.entries(SURFACE_THEMES).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </label>
            <label>
              Font style
              <select value={form.fontStyle} onChange={set('fontStyle')}>
                {Object.entries(FONT_PAIRINGS).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </label>
            <label>
              Hero layout
              <select value={form.heroLayout} onChange={set('heroLayout')}>
                <option value="standard">Classic Editorial</option>
                <option value="centered">Centered Showcase</option>
                <option value="split">Split Framed Photo</option>
                <option value="compact">Compact Top Banner</option>
              </select>
            </label>
            <label>
              Button shape
              <select value={form.buttonShape} onChange={set('buttonShape')}>
                <option value="rounded">Soft Rounded</option>
                <option value="pill">Pill</option>
                <option value="square">Sharp Square</option>
              </select>
            </label>
          </div>

          <label>
            Product grid columns
            <select value={form.gridCols} onChange={set('gridCols')}>
              <option value="auto">Template default</option>
              <option value="2">2 Columns (Large cards)</option>
              <option value="3">3 Columns (Balanced)</option>
              <option value="4">4 Columns (Dense catalogue)</option>
            </select>
          </label>

          <div style={{ display: 'grid', gap: 6 }}>
            <div style={{ fontSize: 12, fontWeight: 600 }}>Custom hero banner image</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input type="file" accept="image/*" onChange={uploadHeroBanner} style={{ fontSize: 12 }} />
              {form.heroImage && (
                <button
                  type="button"
                  className="secondary mini"
                  onClick={() => setForm(curr => ({ ...curr, heroImage: '' }))}
                >
                  Clear banner
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gap: 6 }}>
            <label style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(form.showAnnouncement)}
                onChange={e => setForm({ ...form, showAnnouncement: e.target.checked })}
                style={{ width: 15, height: 15 }}
              />
              Show announcement bar at top
            </label>
            <label style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(form.showNewsletter)}
                onChange={e => setForm({ ...form, showNewsletter: e.target.checked })}
                style={{ width: 15, height: 15 }}
              />
              Show newsletter sign-up section
            </label>
          </div>
        </div>

        <label>
          Announcement / small label
          <input
            value={form.label}
            onChange={set('label')}
            placeholder="e.g. THE NEW SEASON · NATIONWIDE DELIVERY"
          />
        </label>
        <label>
          Headline
          <input
            value={form.headline}
            onChange={set('headline')}
            placeholder="e.g. Dress like you mean it"
          />
        </label>
        <label>
          Button text
          <input
            value={form.button}
            onChange={set('button')}
            placeholder="e.g. Shop the collection →"
          />
        </label>
        <label>
          About your brand
          <textarea
            rows="3"
            value={form.about}
            onChange={set('about')}
            placeholder="Tell shoppers your story"
          />
        </label>
        <label>
          Footer note
          <input
            value={form.footer}
            onChange={set('footer')}
            placeholder="e.g. Made with love in Lagos"
          />
        </label>
        <label>
          Instagram handle
          <input
            value={form.instagram}
            onChange={set('instagram')}
            placeholder="@yourbrand"
          />
        </label>
        <label>
          Facebook page
          <input
            value={form.facebook}
            onChange={set('facebook')}
            placeholder="facebook.com/yourbrand"
          />
        </label>

        <div
          style={{
            padding: 12,
            borderRadius: 10,
            border: '1px solid #e2e8f0',
            background: '#f8fafc',
            display: 'grid',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 12.5, color: '#0f172a' }}>
              Welcome &amp; Notification Modal
            </strong>
            <button
              type="button"
              className="secondary mini"
              onClick={() => setModalPreviewOpen(true)}
            >
              Preview modal
            </button>
          </div>
          <label style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(noticeModal.enabled)}
              onChange={e => updateNoticeModal({ enabled: e.target.checked })}
              style={{ width: 15, height: 15 }}
            />
            Show notification modal when customers enter your store
          </label>
          <div style={{ fontSize: 12, fontWeight: 600 }}>Choose modal template (click to switch &amp; preview)</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
            {Object.values(NOTICE_MODAL_TEMPLATES).map(tpl => {
              const selected = noticeModal.template === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => pickNoticeTemplate(tpl.id)}
                  style={{
                    textAlign: 'left',
                    padding: '9px 10px',
                    borderRadius: 8,
                    border: selected ? `2px solid ${tpl.badgeBg}` : '1px solid #cbd5e1',
                    background: selected ? tpl.accentBg : '#fff',
                    cursor: 'pointer',
                    display: 'grid',
                    gap: 4,
                  }}
                >
                  <span
                    style={{
                      display: 'inline-block',
                      width: 'fit-content',
                      fontSize: 9.5,
                      fontWeight: 700,
                      padding: '2px 6px',
                      borderRadius: 999,
                      background: tpl.badgeBg,
                      color: tpl.badgeColor,
                    }}
                  >
                    {tpl.badge}
                  </span>
                  <strong style={{ fontSize: 12, color: '#0f172a' }}>{tpl.name}</strong>
                  <small style={{ fontSize: 10.5, color: '#475569', lineHeight: 1.3 }}>
                    {tpl.subtitle}
                  </small>
                </button>
              );
            })}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <label>
              Badge text
              <input
                value={noticeModal.badge || ''}
                onChange={e => updateNoticeModal({ badge: e.target.value })}
                placeholder={activeModalTpl.badge}
              />
            </label>
            <label>
              Button text
              <input
                value={noticeModal.ctaLabel || ''}
                onChange={e => updateNoticeModal({ ctaLabel: e.target.value })}
                placeholder={activeModalTpl.defaultCta}
              />
            </label>
          </div>
          <label>
            Modal headline
            <input
              value={noticeModal.title || ''}
              onChange={e => updateNoticeModal({ title: e.target.value })}
              placeholder={activeModalTpl.defaultTitle}
            />
          </label>
          <label>
            Modal message
            <textarea
              rows={2}
              value={noticeModal.message || ''}
              onChange={e => updateNoticeModal({ message: e.target.value })}
              placeholder={activeModalTpl.defaultMessage}
            />
          </label>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="primary" disabled={saving} onClick={save} style={{ flex: 1 }}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
          <button type="button" className="secondary" onClick={resetDesignStyle}>
            Reset style
          </button>
        </div>
        {isServiceBusiness(auth?.business?.category, auth?.business?.availability) && (
          <ServiceAvailabilityCard auth={auth} notify={notify} setBusiness={setBusiness} compact />
        )}
      </div>
      <div className="builderPreview">
        <div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className={previewDevice === 'desktop' ? 'primary mini' : 'secondary mini'}
              onClick={() => setPreviewDevice('desktop')}
            >
              Desktop
            </button>
            <button
              type="button"
              className={previewDevice === 'mobile' ? 'primary mini' : 'secondary mini'}
              onClick={() => setPreviewDevice('mobile')}
            >
              Mobile
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {nav && (
              <button type="button" onClick={() => nav('templates')}>
                Switch base template ({t.name}) →
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                window.open(
                  isLiveBusiness(auth.business)
                    ? storeLink(auth.business.slug, auth.business.customDomain)
                    : auth.business.customDomain
                      ? domainPreviewLink(auth.business.customDomain)
                      : sameOriginStorePreview(auth.business.slug),
                  '_blank'
                )
              }
            >
              Preview live storefront ↗
            </button>
          </div>
        </div>
        <div
          style={{
            margin: '0 auto',
            width: previewDevice === 'mobile' ? 340 : '100%',
            maxWidth: '100%',
            borderRadius: 14,
            overflow: 'hidden',
            border: '1px solid #d6d3cd',
            background: previewBg,
            color: previewText,
            fontFamily: activeFonts.sans,
            transition: 'width .25s ease, background .25s ease',
          }}
        >
          {form.showAnnouncement && (
            <div
              style={{
                background: form.accent || '#0c604d',
                color: '#fff',
                textAlign: 'center',
                padding: '6px 10px',
                fontSize: 10,
                letterSpacing: '0.1em',
                fontWeight: 700,
              }}
            >
              {(form.label || 'WELCOME TO OUR ONLINE STORE').toUpperCase()}
            </div>
          )}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '10px 16px',
              borderBottom: '1px solid rgba(128,128,128,0.2)',
              fontSize: 11,
            }}
          >
            <span>MENU</span>
            <strong style={{ fontFamily: activeFonts.serif, fontSize: 14 }}>
              {auth.business?.name || t.name}
            </strong>
            <span>BAG (0)</span>
          </div>
          <div
            style={{
              height: form.heroLayout === 'compact' ? 145 : 220,
              backgroundImage:
                form.heroLayout === 'split'
                  ? undefined
                  : `linear-gradient(180deg, rgba(16,24,23,0.18), rgba(16,24,23,0.74)), url(${previewBanner})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              display: form.heroLayout === 'split' ? 'grid' : 'flex',
              gridTemplateColumns: form.heroLayout === 'split' ? '1.1fr 0.9fr' : undefined,
              flexDirection: 'column',
              alignItems: form.heroLayout === 'centered' ? 'center' : 'flex-start',
              textAlign: form.heroLayout === 'centered' ? 'center' : 'left',
              justifyContent: form.heroLayout === 'centered' ? 'center' : 'flex-end',
              gap: 12,
              padding: 20,
              color: form.heroLayout === 'split' ? previewText : '#fff',
            }}
          >
            <div style={{ display: 'grid', gap: 6, justifyItems: form.heroLayout === 'centered' ? 'center' : 'start' }}>
              <strong style={{ fontSize: previewDevice === 'mobile' ? 19 : 24, lineHeight: 1.08, fontFamily: activeFonts.serif }}>
                {form.headline || auth.business?.name || t.name}
              </strong>
              <p style={{ margin: 0, fontSize: 12, opacity: 0.88, maxWidth: 360 }}>
                {(form.about || 'Curated pieces delivered straight to your doorstep.').slice(0, 95)}
              </p>
              <span
                style={{
                  marginTop: 4,
                  display: 'inline-block',
                  padding: '7px 14px',
                  fontSize: 11,
                  fontWeight: 700,
                  borderRadius: previewRadius,
                  background: form.accent || '#0c604d',
                  color: '#fff',
                }}
              >
                {form.button || 'SHOP COLLECTION'}
              </span>
            </div>
            {form.heroLayout === 'split' && (
              <img
                src={previewBanner}
                alt=''
                style={{ width: '100%', height: '100%', minHeight: 150, objectFit: 'cover', borderRadius: 10 }}
              />
            )}
          </div>
          <div style={{ padding: 14 }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${previewGridCols}, minmax(0, 1fr))`,
                gap: 8,
              }}
            >
              {[1, 2, 3, 4].slice(0, previewGridCols).map(idx => (
                <div
                  key={idx}
                  style={{
                    borderRadius: 8,
                    padding: 8,
                    border: '1px solid rgba(128,128,128,0.2)',
                    background: 'rgba(128,128,128,0.06)',
                  }}
                >
                  <div style={{ height: 48, borderRadius: 6, background: 'rgba(128,128,128,0.16)', marginBottom: 6 }} />
                  <div style={{ fontSize: 11, fontWeight: 700 }}>Featured Item {idx}</div>
                  <div
                    style={{
                      marginTop: 5,
                      padding: '4px 6px',
                      textAlign: 'center',
                      fontSize: 9.5,
                      fontWeight: 700,
                      borderRadius: previewRadius,
                      background: form.accent || '#0c604d',
                      color: '#fff',
                    }}
                  >
                    ADD TO BAG
                  </div>
                </div>
              ))}
            </div>
            {form.showNewsletter && (
              <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 8, background: 'rgba(128,128,128,0.08)', fontSize: 11, textAlign: 'center' }}>
                Newsletter sign-up active
              </div>
            )}
          </div>
          <div style={{ padding: '12px 14px', borderTop: '1px solid rgba(128,128,128,0.2)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 11 }}>
            <span>{form.footer || t.cat + ' · ' + t.plan + ' tier'}</span>
            <span>{[form.instagram, form.facebook].filter(Boolean).join(' · ') || 'Powered by AMF'}</span>
          </div>
        </div>
      </div>
      {modalPreviewOpen && (
        <Modal title={`Modal Preview · ${activeModalTpl.name}`} close={() => setModalPreviewOpen(false)}>
          <div style={{ display: 'grid', gap: 14 }}>
            <p style={{ margin: 0, fontSize: 12.5, color: '#64748b' }}>
              This is how shoppers see your {activeModalTpl.name.toLowerCase()} when they open your storefront.
            </p>
            <div
              style={{
                borderRadius: 16,
                overflow: 'hidden',
                border: `1px solid ${activeModalTpl.accentBorder}`,
                boxShadow: '0 20px 44px rgba(15, 23, 42, 0.16)',
                background: '#fff',
              }}
            >
              <div style={{ background: activeModalTpl.headerBg, color: '#fff', padding: '18px 20px' }}>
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
                  {(noticeModal.badge || activeModalTpl.badge).toUpperCase()}
                </span>
                <h3 style={{ margin: 0, fontSize: 20, color: '#fff', fontFamily: activeFonts.serif }}>
                  {noticeModal.title || activeModalTpl.defaultTitle}
                </h3>
              </div>
              <div style={{ padding: '18px 20px', display: 'grid', gap: 14 }}>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: '#334155' }}>
                  {noticeModal.message || activeModalTpl.defaultMessage}
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    style={{
                      background: activeModalTpl.buttonBg,
                      color: '#fff',
                      border: 0,
                      borderRadius: previewRadius,
                      padding: '10px 18px',
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: 'pointer',
                    }}
                    onClick={() => setModalPreviewOpen(false)}
                  >
                    {noticeModal.ctaLabel || activeModalTpl.defaultCta}
                  </button>
                  <button
                    type="button"
                    className="secondary mini"
                    onClick={() => {
                      updateNoticeModal({ enabled: true });
                      setModalPreviewOpen(false);
                      notify('Modal enabled — click Save changes to publish');
                    }}
                  >
                    Use this modal
                  </button>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {Object.values(NOTICE_MODAL_TEMPLATES).map(tpl => (
                <button
                  key={tpl.id}
                  type="button"
                  className={noticeModal.template === tpl.id ? 'primary mini' : 'secondary mini'}
                  onClick={() => pickNoticeTemplate(tpl.id)}
                >
                  {tpl.name}
                </button>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
function Billing({ auth, notify, setBusiness, nav, setSelected }) {
  const [data, setData] = useState(null),
    [loading, setLoading] = useState(true),
    [payingPlan, setPayingPlan] = useState(null),
    [manualPlan, setManualPlan] = useState(''),
    [senderName, setSenderName] = useState(''),
    [reference, setReference] = useState(''),
    [manualNote, setManualNote] = useState(''),
    [submittingManual, setSubmittingManual] = useState(false),
    [verifyingRef, setVerifyingRef] = useState(''),
    [domain, setDomain] = useState(''),
    [savingDomain, setSavingDomain] = useState(false),
    [publishing, setPublishing] = useState(false),
    [months, setMonths] = useState(6),
    [designGate, setDesignGate] = useState(null),
    [gateCat, setGateCat] = useState(
      () => auth?.business?.category || ATELIER_CATEGORIES[0].name
    ),
    [savingGate, setSavingGate] = useState(false),
    [domainGate, setDomainGate] = useState(null),
    [domQuery, setDomQuery] = useState(
      () => auth?.business?.slug || auth?.business?.name || ''
    ),
    [domResults, setDomResults] = useState(null),
    [domSearching, setDomSearching] = useState(false),
    [domPicked, setDomPicked] = useState(''),
    [domContact, setDomContact] = useState(() => {
      const parts = String(auth?.user?.name || auth?.business?.name || '')
        .trim()
        .split(/\s+/);
      return {
        firstname: parts[0] || '',
        lastname: parts.slice(1).join(' ') || parts[0] || '',
        email: auth?.user?.email || auth?.business?.email || '',
        phonenumber: auth?.business?.phone || auth?.business?.whatsapp || '',
        city: 'Lagos',
        state: 'Lagos',
        address1: '',
      };
    }),
    [selectedDomainForPlan, setSelectedDomainForPlan] = useState(null);
  const designKey = 'amf_design_chosen_' + (auth?.business?.slug || 'store');
  const hasChosenDesign = (() => {
    try {
      return (
        localStorage.getItem(designKey) === '1' ||
        (Boolean(auth?.business?.template) &&
          auth.business.template !== 'fashion-clothing-editorial')
      );
    } catch {
      return Boolean(auth?.business?.template);
    }
  })();
  let headers = {
    'content-type': 'application/json',
    authorization: `Bearer ${auth.token}`,
  };
  let load = () =>
    fetch('api/subscription', { headers })
      .then(r => r.json())
      .then(d => {
        setData(d);
        setDomain(d.customDomain || '');
      })
      .catch(() => notify('Could not load billing'))
      .finally(() => setLoading(false));
  useEffect(() => {
    load();
  }, []);
  let canDomain = d =>
    ['Business', 'Pro'].includes(d.plan) && d.paymentStatus === 'active';
  let startPay = async (targetPlan, chosenDomain = '', chosenContact = null) => {
    setPayingPlan(targetPlan);
    try {
      let r = await fetch('api/subscription/checkout', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            plan: targetPlan,
            months,
            ...(chosenDomain ? { selectedDomain: chosenDomain, domainContact: chosenContact } : {}),
            returnUrl: window.location.origin + window.location.pathname,
          }),
        }),
        out = await r.json();
      if (!r.ok) throw new Error(out.error);
      window.location.href = out.link;
    } catch (e) {
      notify(e.message);
      setPayingPlan(null);
    }
  };
  let searchGateDomain = async (qOverride) => {
    const qVal = (qOverride ?? domQuery).trim();
    if (qVal.length < 2) {
      notify('Enter at least 2 characters to search a domain');
      return;
    }
    setDomSearching(true);
    try {
      const out = await request(
        'GET',
        '/api/domains/search?q=' + encodeURIComponent(qVal),
        auth.token
      );
      setDomResults(out.results || []);
      if (domPicked && !(out.results || []).some(item => item.domain === domPicked && item.available)) {
        setDomPicked('');
      }
    } catch (e) {
      notify(e.message);
    } finally {
      setDomSearching(false);
    }
  };
  let openHighPlanStep = (targetPlan, mode) => {
    if (
      ['Business', 'Pro'].includes(targetPlan) &&
      !data?.customDomain &&
      !auth?.business?.customDomain
    ) {
      const initialQ = (auth?.business?.slug || auth?.business?.name || '').trim();
      setDomQuery(initialQ);
      setDomPicked('');
      setDomResults(null);
      setDomainGate({ plan: targetPlan, method: mode });
      if (initialQ.length >= 2) {
        searchGateDomain(initialQ);
      }
      return;
    }
    setSelectedDomainForPlan(null);
    if (mode === 'flutterwave') startPay(targetPlan);
    else setManualPlan(targetPlan);
  };
  let confirmDomainGateAndPay = () => {
    if (!domainGate || !domPicked) {
      notify('Search and select an available .com.ng or .name.ng domain first');
      return;
    }
    if (!domContact.firstname.trim() || !domContact.email.trim() || !domContact.phonenumber.trim()) {
      notify('Enter your first name, email, and phone number for domain registration.');
      return;
    }
    const targetPlan = domainGate.plan;
    const mode = domainGate.method;
    const chosenDom = domPicked;
    const chosenContact = { ...domContact };
    setDomainGate(null);
    if (mode === 'flutterwave') {
      startPay(targetPlan, chosenDom, chosenContact);
    } else {
      setSelectedDomainForPlan({ domain: chosenDom, contact: chosenContact });
      setManualPlan(targetPlan);
    }
  };
  let beginPlanCheckout = (targetPlan, method) => {
    const currentTier = planForTemplate(auth?.business?.template);
    if (!hasChosenDesign || currentTier !== targetPlan) {
      setGateCat(auth?.business?.category || ATELIER_CATEGORIES[0].name);
      setDesignGate({ plan: targetPlan, method });
      return;
    }
    openHighPlanStep(targetPlan, method);
  };
  let confirmDesignAndProceed = async nextMethod => {
    if (!designGate) return;
    setSavingGate(true);
    try {
      const tpl = templateForAtelier(gateCat, designGate.plan);
      const r = await fetch('api/business', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ template: tpl.id, chosenPlan: designGate.plan }),
      });
      const out = await r.json();
      if (!r.ok) throw new Error(out.error || 'Could not save design selection');
      setBusiness(out);
      try {
        localStorage.setItem(designKey, '1');
      } catch {}
      const targetPlan = designGate.plan;
      const mode = nextMethod || designGate.method;
      setDesignGate(null);
      notify(`${tpl.name} selected`);
      if (mode === 'flutterwave' || mode === 'manual') {
        openHighPlanStep(targetPlan, mode);
      }
    } catch (err) {
      notify(err.message);
    } finally {
      setSavingGate(false);
    }
  };
  let submitManual = async e => {
    e.preventDefault();
    if (!manualPlan) return;
    setSubmittingManual(true);
    try {
      await request('POST', '/api/subscription/manual', auth.token, {
        plan: manualPlan,
        months,
        senderName,
        reference,
        note: manualNote,
        ...(selectedDomainForPlan
          ? {
              selectedDomain: selectedDomainForPlan.domain,
              domainContact: selectedDomainForPlan.contact,
            }
          : {}),
      });
      notify(
        selectedDomainForPlan
          ? `Bank transfer submitted for ${manualPlan} plan + ${selectedDomainForPlan.domain}`
          : 'Bank transfer submitted for admin approval'
      );
      setManualPlan('');
      setSelectedDomainForPlan(null);
      setSenderName('');
      setReference('');
      setManualNote('');
      await load();
    } catch (err) {
      notify(err.message);
    } finally {
      setSubmittingManual(false);
    }
  };
  let togglePublish = async () => {
    setPublishing(true);
    try {
      let r = await fetch(data.published ? 'api/unpublish' : 'api/publish', {
          method: 'POST',
          headers,
        }),
        out = await r.json();
      if (!r.ok) throw new Error(out.error);
      setData({ ...data, published: out.published });
      setBusiness({ ...auth.business, published: out.published });
      notify(
        out.published ? 'Your store is now live' : 'Your store is now offline'
      );
    } catch (e) {
      notify(e.message);
    } finally {
      setPublishing(false);
    }
  };
  let saveDomain = async () => {
    setSavingDomain(true);
    try {
      let r = await fetch('api/business/domain', {
          method: 'PUT',
          headers,
          body: JSON.stringify({ domain }),
        }),
        out = await r.json();
      if (!r.ok) throw new Error(out.error);
      setData({ ...data, customDomain: out.customDomain });
      setBusiness({ ...auth.business, customDomain: out.customDomain });
      notify(
        out.customDomain ? 'Custom domain saved' : 'Custom domain removed'
      );
    } catch (e) {
      notify(e.message);
    } finally {
      setSavingDomain(false);
    }
  };
  if (loading || !data) return <p className="integration">Loading billing…</p>;
  let active = data.paymentStatus === 'active',
    daysLeft = data.paidUntil
      ? Math.max(
          0,
          Math.ceil(
            (new Date(data.paidUntil.replace(' ', 'T')) - new Date()) / 864e5
          )
        )
      : 0;
  return (
    <div className="manage billing">
      <div className="billingStatus">
        <div>
          <span className={'dot' + (active ? '' : ' off')} />
          {active ? `On the ${data.plan} plan` : 'No active AMF plan'}
        </div>
        {active && (
          <small>
            {daysLeft} day{daysLeft === 1 ? '' : 's'} left · paid up until{' '}
            {new Date(data.paidUntil.replace(' ', 'T')).toLocaleDateString(
              'en-NG',
              { day: 'numeric', month: 'short' }
            )}
          </small>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            className={data.published ? 'secondary' : 'primary'}
            disabled={!active || publishing}
            onClick={togglePublish}
          >
            {publishing
              ? 'Please wait…'
              : data.published
                ? 'Unpublish store'
                : 'Publish store'}
          </button>
          {active && !data.subscriptionCancelled && (
            <button
              type="button"
              className="secondary"
              onClick={() =>
                request('POST', '/api/subscription/cancel', auth.token, { immediate: false })
                  .then(() => {
                    notify('Subscription cancellation confirmed by email');
                    load();
                  })
                  .catch(e => notify(e.message))
              }
            >
              Cancel renewal
            </button>
          )}
          {data.subscriptionCancelled && (
            <button
              type="button"
              className="primary"
              onClick={() =>
                request('POST', '/api/subscription/reactivate', auth.token, {})
                  .then(() => {
                    notify('Subscription reactivated & confirmed by email');
                    load();
                  })
                  .catch(e => notify(e.message))
              }
            >
              Reactivate subscription
            </button>
          )}
        </div>
      </div>
      <Readiness auth={auth} notify={notify} />
      {!active && (
        <p className="integration">
          Pay for a plan below to publish your store — until then it stays
          private and only you can preview it.
        </p>
      )}
      <p className='integration'>
        Your design <b>{templateName(auth.business.template)}</b> needs the{' '}
        <b>{planForTemplate(auth.business.template)}</b> plan.{' '}
        {active &&
        level[data.plan] < level[planForTemplate(auth.business.template)]
          ? 'Upgrade to publish this design, or switch to a design included in your plan. Visitors see the Starter version until then.'
          : 'You can preview or change your design at any time.'}{' '}
        {nav && (
          <button
            type='button'
            className='secondary mini'
            style={{ marginLeft: 8 }}
            onClick={() => nav('templates')}
          >
            Browse all 60+ Atelier designs →
          </button>
        )}
      </p>
      <p className='integration'>
        Pay for 3 months, 6 months or a year. You can renew or upgrade at any
        time and your website stays online — nothing changes for your
        customers. Upgrading starts your new plan straight away and adds the
        period you paid for after your current period ends.
      </p>
      <TermTabs months={months} setMonths={setMonths} />
      <div className="planGrid">
        {Object.entries(plans).map(([n, p]) => (
          <article
            className={'plan ' + (data.plan === n && active ? 'chosen' : '')}
            key={n}
          >
            <span>
              {auth.business.chosenPlan === n
                ? 'Your chosen plan'
                : n === 'Business'
                  ? 'Most popular'
                  : 'AMF plan'}
            </span>
            <h2>{n}</h2>
            <h3>
              {priceFor(n, months)}
              <small> / {termLabel(months)}</small>
            </h3>
            <p>
              {p.limit === Infinity
                ? 'Every AMF design.'
                : `Choose from ${p.limit} Storefront Designs.`}
            </p>
            <ul>
              <li>Professional storefront</li>
              <li>Products, orders & customers</li>
              <li>Nigerian delivery setup</li>
              {n !== 'Starter' && <li>Custom domain</li>}
            </ul>
            <div style={{ display: 'grid', gap: 8 }}>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setGateCat(auth?.business?.category || ATELIER_CATEGORIES[0].name);
                  setDesignGate({ plan: n, method: 'previewOnly' });
                }}
              >
                Preview & pick {n} design
              </button>
              <button
                className={n === 'Business' ? 'primary' : 'secondary'}
                disabled={
                  payingPlan === n || (active && data.plan === n && daysLeft > 30)
                }
                onClick={() => beginPlanCheckout(n, 'flutterwave')}
              >
                {payingPlan === n
                  ? 'Redirecting…'
                  : active && data.plan === n
                    ? daysLeft > 30
                      ? 'Current plan'
                      : 'Renew with Flutterwave'
                    : active
                      ? 'Upgrade with Flutterwave'
                      : 'Pay with Flutterwave'}
              </button>
              {!(active && data.plan === n && daysLeft > 30) && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => beginPlanCheckout(n, 'manual')}
                >
                  Pay by Bank Transfer (Manual)
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      {designGate && (() => {
        const catMeta =
          ATELIER_CATEGORIES.find(c => c.name === gateCat) || ATELIER_CATEGORIES[0];
        const gateTpl = templateForAtelier(catMeta.name, designGate.plan);
        const sampleItems = productsForCategory(catMeta.name, catMeta.kind === 'Bookings');
        return (
          <Modal
            title={`Select your ${designGate.plan} design before paying`}
            close={() => setDesignGate(null)}
          >
            <div style={{ display: 'grid', gap: 12 }}>
              <p className="integration" style={{ margin: 0 }}>
                Preview how your storefront looks on the <b>{designGate.plan}</b> plan, choose
                an industry look, and continue to payment.
              </p>
              <label>
                Business-type style
                <select
                  value={gateCat}
                  onChange={e => setGateCat(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid #d5ddd6' }}
                >
                  {ATELIER_CATEGORIES.map(c => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.kind})
                    </option>
                  ))}
                </select>
              </label>
              <div
                style={{
                  border: '1px solid #dfe5df',
                  borderRadius: 14,
                  overflow: 'hidden',
                  background: '#faf9f5',
                }}
              >
                <div
                  style={{
                    height: 170,
                    backgroundImage: `linear-gradient(180deg, rgba(14,24,18,0.14), rgba(14,24,18,0.78)), url(${atelierImageUrl(catMeta.image, 900)})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    padding: 16,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    color: '#fff',
                  }}
                >
                  <small style={{ letterSpacing: 1.5, fontSize: 10, opacity: 0.85 }}>
                    {designGate.plan.toUpperCase()} EDITION · {catMeta.name.toUpperCase()}
                  </small>
                  <strong style={{ fontSize: 21, fontFamily: "'Playfair Display', serif" }}>
                    {auth?.business?.name || gateTpl.name}
                  </strong>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 8,
                    padding: 12,
                  }}
                >
                  {sampleItems.slice(0, 3).map(item => (
                    <div key={item.name} style={{ fontSize: 11 }}>
                      <img
                        src={atelierImageUrl(item.image, 360)}
                        alt={item.name}
                        style={{ width: '100%', height: 68, objectFit: 'cover', borderRadius: 8 }}
                      />
                      <b style={{ display: 'block', marginTop: 4 }}>{item.name}</b>
                      <span style={{ color: '#6b7068' }}>{item.price}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ display: 'grid', gap: 8 }}>
                {designGate.method === 'previewOnly' ? (
                  <>
                    <button
                      type="button"
                      className="primary"
                      disabled={savingGate}
                      onClick={() => confirmDesignAndProceed('flutterwave')}
                    >
                      {savingGate
                        ? 'Saving design…'
                        : `Select & pay with Flutterwave · ${priceFor(designGate.plan, months)} →`}
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      disabled={savingGate}
                      onClick={() => confirmDesignAndProceed('manual')}
                    >
                      Select & pay by Bank Transfer →
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      disabled={savingGate}
                      onClick={() => confirmDesignAndProceed('none')}
                    >
                      Save design only
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="primary"
                    disabled={savingGate}
                    onClick={() => confirmDesignAndProceed()}
                  >
                    {savingGate
                      ? 'Saving design…'
                      : `Use this design & pay (${priceFor(designGate.plan, months)}) →`}
                  </button>
                )}
                {nav && (
                  <button
                    type="button"
                    className="textAction"
                    onClick={() => {
                      setSelected?.(gateTpl);
                      setDesignGate(null);
                      nav('templates');
                    }}
                  >
                    Open full interactive Storefront Atelier library →
                  </button>
                )}
              </div>
            </div>
          </Modal>
        );
      })()}
      {domainGate && (
        <Modal
          title={`Claim your free .com.ng or .name.ng domain (${domainGate.plan} plan)`}
          close={() => setDomainGate(null)}
        >
          <div style={{ display: 'grid', gap: 12 }}>
            <div
              style={{
                background: '#f4f8f5',
                border: '1px solid #cfe3d5',
                borderRadius: 10,
                padding: '10px 14px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <b style={{ color: '#10462f' }}>
                  {domainGate.plan} Plan ({termLabel(months)})
                </b>
                <div style={{ fontSize: 12, color: '#4c6154' }}>
                  Exact plan price is charged. Domain registration via WhoGoHost is included once payment is confirmed.
                </div>
              </div>
              <strong style={{ fontSize: 17, color: '#10462f' }}>
                {priceFor(domainGate.plan, months)}
              </strong>
            </div>

            <label>
              Search your store domain name (.com.ng or .name.ng only)
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                <input
                  style={{ flex: 1, minWidth: 200 }}
                  value={domQuery}
                  onChange={e => setDomQuery(e.target.value)}
                  placeholder='e.g. glowskin'
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      searchGateDomain();
                    }
                  }}
                />
                <button
                  type='button'
                  className='primary'
                  disabled={domSearching}
                  onClick={() => searchGateDomain()}
                >
                  {domSearching ? 'Checking…' : 'Check availability'}
                </button>
              </div>
            </label>

            {domResults && (
              <div className='table'>
                <div className='tr th'>
                  <span>Domain</span>
                  <span>Availability</span>
                  <span>Included</span>
                  <span />
                </div>
                {domResults.map(item => (
                  <div className='tr' key={item.domain}>
                    <span>
                      <b>{item.domain}</b>
                    </span>
                    <span>
                      <em className={item.available ? 'live' : 'out'}>
                        {item.statusText}
                      </em>
                    </span>
                    <span style={{ fontSize: 12, color: '#125c37', fontWeight: 700 }}>
                      Included
                    </span>
                    <span>
                      <button
                        type='button'
                        className={domPicked === item.domain ? 'primary mini' : 'secondary mini'}
                        disabled={!item.available}
                        onClick={() => setDomPicked(item.domain)}
                      >
                        {domPicked === item.domain
                          ? 'Selected ✓'
                          : item.available
                            ? 'Select'
                            : 'Taken'}
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            )}

            {domPicked && (
              <>
                <p style={{ margin: '4px 0 0', fontSize: 13, fontWeight: 700, color: '#15392e' }}>
                  Registrant details for <b>{domPicked}</b>
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <label>
                    First name
                    <input
                      value={domContact.firstname}
                      onChange={e => setDomContact({ ...domContact, firstname: e.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Last name
                    <input
                      value={domContact.lastname}
                      onChange={e => setDomContact({ ...domContact, lastname: e.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Email
                    <input
                      type='email'
                      value={domContact.email}
                      onChange={e => setDomContact({ ...domContact, email: e.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Phone
                    <input
                      value={domContact.phonenumber}
                      onChange={e => setDomContact({ ...domContact, phonenumber: e.target.value })}
                      required
                    />
                  </label>
                  <label>
                    City
                    <input
                      value={domContact.city}
                      onChange={e => setDomContact({ ...domContact, city: e.target.value })}
                    />
                  </label>
                  <label>
                    State
                    <input
                      value={domContact.state}
                      onChange={e => setDomContact({ ...domContact, state: e.target.value })}
                    />
                  </label>
                </div>
                <label>
                  Street address
                  <input
                    value={domContact.address1}
                    onChange={e => setDomContact({ ...domContact, address1: e.target.value })}
                    placeholder='e.g. 14 Admiralty Way, Lekki'
                  />
                </label>
                <button
                  type='button'
                  className='primary'
                  onClick={confirmDomainGateAndPay}
                >
                  {`Proceed to pay ${priceFor(domainGate.plan, months)} & register ${domPicked} →`}
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
      {manualPlan && (
        <Modal
          title={`Bank transfer for ${manualPlan} plan`}
          close={() => {
            setManualPlan('');
            setSelectedDomainForPlan(null);
          }}
        >
          <p className="integration">
            Transfer{' '}
            <b>{priceFor(manualPlan, months)}</b>{' '}
            ({termLabel(months)}) to the AMF account below
            {selectedDomainForPlan
              ? ` — ${selectedDomainForPlan.domain} will be registered via WhoGoHost and linked once confirmed:`
              : ', then submit your transfer reference for confirmation:'}
          </p>
          <div
            className="storeStatus"
            style={{
              display: 'grid',
              gap: 4,
              marginBottom: 14,
              background: '#f7f8f5',
            }}
          >
            <span>
              Bank: <b>{data.bank?.bankName || 'AMF Settlement Bank'}</b>
            </span>
            <span>
              Account name:{' '}
              <b>{data.bank?.accountName || 'AMF for Business Ltd'}</b>
            </span>
            <span>
              Account number:{' '}
              <b>{data.bank?.accountNumber || '0123456789'}</b>
            </span>
          </div>
          <form onSubmit={submitManual} style={{ display: 'grid', gap: 10 }}>
            <label>
              Sender account name
              <input
                value={senderName}
                onChange={e => setSenderName(e.target.value)}
                placeholder="Name on the bank account you transferred from"
                required
              />
            </label>
            <label>
              Transfer reference / session ID
              <input
                value={reference}
                onChange={e => setReference(e.target.value)}
                placeholder="e.g. NIP-20261206-8834"
                required
              />
            </label>
            <label>
              Note (optional)
              <input
                value={manualNote}
                onChange={e => setManualNote(e.target.value)}
                placeholder="Bank used or transfer time"
              />
            </label>
            <button className="primary" disabled={submittingManual}>
              {submittingManual ? 'Submitting…' : 'Submit transfer for review'}
            </button>
          </form>
        </Modal>
      )}
      <h3>Billing history</h3>
      {data.history.length ? (
        <div className="table">
          <div className="tr th">
            <span>Plan</span>
            <span>Amount</span>
            <span>Status</span>
            <span>Date</span>
          </div>
          {data.history.map((h, i) => (
            <div className="tr" key={i}>
              <span>{h.plan}</span>
              <span>{money(h.amount)}</span>
              <span>
                <em
                  className={
                    h.status === 'successful'
                      ? 'live'
                      : h.status === 'pending' || h.status === 'pending_review'
                        ? ''
                        : 'out'
                  }
                >
                  {h.status}
                </em>
                {h.status === 'pending' && h.txRef && h.method !== 'manual_transfer' && (
                  <button
                    type="button"
                    className="secondary mini"
                    style={{ marginLeft: 8 }}
                    disabled={verifyingRef === h.txRef}
                    onClick={async () => {
                      setVerifyingRef(h.txRef);
                      try {
                        const out = await request(
                          'POST',
                          '/api/subscription/verify',
                          auth.token,
                          { txRef: h.txRef }
                        );
                        setBusiness({
                          ...auth.business,
                          plan: out.plan,
                          paymentStatus: 'active',
                          paidUntil: out.paidUntil,
                        });
                        notify(`Payment confirmed — you're on the ${out.plan} plan`);
                        await load();
                      } catch (err) {
                        notify(err.message);
                      } finally {
                        setVerifyingRef('');
                      }
                    }}
                  >
                    {verifyingRef === h.txRef ? 'Checking…' : 'Verify payment'}
                  </button>
                )}
              </span>
              <span>
                {new Date(
                  String(h.createdAt || h.created_at || '')
                ).toLocaleDateString('en-NG', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="integration">No payments yet.</p>
      )}
    </div>
  );
}
function Readiness({ auth, notify }) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    request('GET', '/api/publish-readiness', auth.token)
      .then(setItems)
      .catch(e => notify(e.message));
  }, [auth]);
  const link = storeLink(auth.business.slug, auth.business.customDomain);
  const openUrl = isLiveBusiness(auth.business)
    ? link
    : auth.business.customDomain
      ? domainPreviewLink(auth.business.customDomain)
      : sameOriginStorePreview(auth.business.slug);
  return (
    <div className='storeForm'>
      <h3>Preview before you publish</h3>
      <p className='integration'>
        Only you can see your website until you publish it. Open the preview to
        check your design, products and delivery options exactly as customers
        will see them.
      </p>
      {items && (
        <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 6 }}>
          {items.map(i => (
            <li key={i.key}>
              {i.done ? '✓' : '○'} {i.label}
              {i.required ? '' : ' (optional)'}
            </li>
          ))}
        </ul>
      )}
      <p>
        Your website address: <b>{link}</b>
      </p>
      <button className='primary' onClick={() => window.open(openUrl, '_blank')}>
        Preview my website ↗
      </button>
    </div>
  );
}
function Customers({ notify, auth }) {
  const [items, setItems] = useState([]),
    [loading, setLoading] = useState(true),
    [q, setQ] = useState('');
  useEffect(() => {
    if (!auth) return;
    request('GET', '/api/customers', auth.token)
      .then(setItems)
      .catch(e => notify(e.message))
      .finally(() => setLoading(false));
  }, [auth]);
  const visible = items.filter(c =>
    [c.name, c.phone, c.email]
      .join(' ')
      .toLowerCase()
      .includes(q.toLowerCase())
  );
  const exportCsv = () => {
    const rows = [
      ['Name', 'Phone', 'Email', 'State', 'Orders', 'Total spent', 'Last order'],
      ...visible.map(c => [c.name, c.phone, c.email, c.state, c.orders, c.spent, c.lastOrder]),
    ];
    const csv = rows
      .map(r => r.map(v => '"' + String(v ?? '').split('"').join('""') + '"').join(','))
      .join(String.fromCharCode(10));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'customers.csv';
    a.click();
  };
  return (
    <div className='manage'>
      <div className='manageHead'>
        <p>People who have bought from your store, with what they have spent.</p>
        {items.length > 0 && (
          <button className='secondary' onClick={exportCsv}>
            Export CSV
          </button>
        )}
      </div>
      <input
        className='search'
        value={q}
        onChange={e => setQ(e.target.value)}
        placeholder='Search customers...'
      />
      {loading ? (
        <p className='integration'>Loading customers…</p>
      ) : visible.length ? (
        <div className='table'>
          <div className='tr th'>
            <span>Customer</span>
            <span>State</span>
            <span>Orders</span>
            <span>Total spent</span>
            <span>Last order</span>
          </div>
          {visible.map(c => (
            <div className='tr' key={c.id}>
              <span className='crmContact'>
                <b>{c.name}</b>
                <small>{c.phone || c.email}</small>
              </span>
              <span>{c.state}</span>
              <span>{c.orders}</span>
              <span>{money(c.spent)}</span>
              <span>
                {new Date(c.lastOrder).toLocaleDateString('en-NG', {
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className='integration'>
          No customers yet. They appear here after their first order.
        </p>
      )}
    </div>
  );
}
function QuantityDiscountCard({ auth, notify, setBusiness }) {
  const b = auth?.business || {};
  const [cfg, setCfg] = useState(() => normalizeQuantityDiscount(b.quantityDiscount));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCfg(normalizeQuantityDiscount(b.quantityDiscount));
  }, [b.id, b.quantityDiscount]);

  const updateRule = (idx, key, val) =>
    setCfg(curr => ({
      ...curr,
      rules: curr.rules.map((r, i) => (i === idx ? { ...r, [key]: val } : r)),
    }));

  const addTier = () => {
    if (cfg.rules.length >= 5) return notify('Maximum 5 quantity tiers');
    const last = cfg.rules[cfg.rules.length - 1] || { minQty: 2, percent: 5 };
    setCfg(curr => ({
      ...curr,
      rules: [
        ...curr.rules,
        {
          minQty: Math.min(999, Number(last.minQty || 2) + 2),
          percent: Math.min(90, Number(last.percent || 5) + 5),
        },
      ],
    }));
  };

  const removeTier = idx =>
    setCfg(curr => ({
      ...curr,
      rules: curr.rules.length > 1 ? curr.rules.filter((_, i) => i !== idx) : curr.rules,
    }));

  const saveDiscount = async (nextOverride = null) => {
    const payload = normalizeQuantityDiscount(nextOverride || cfg);
    setSaving(true);
    try {
      const out = await request('PATCH', '/api/business', auth.token, {
        quantityDiscount: payload,
      });
      setBusiness?.(out);
      setCfg(normalizeQuantityDiscount(out.quantityDiscount || payload));
      notify(
        payload.enabled
          ? 'Automatic quantity discount saved & active'
          : 'Automatic quantity discount turned off'
      );
    } catch (e) {
      notify(e.message || 'Could not save quantity discount');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='storeForm' style={{ marginBottom: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ margin: 0 }}>Automatic Quantity Discount (%)</h3>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            Give customers an automatic percentage off once their cart reaches a set number of products.
          </p>
        </div>
        <button
          type='button'
          disabled={saving}
          onClick={() => {
            const next = { ...cfg, enabled: !cfg.enabled };
            setCfg(next);
            saveDiscount(next);
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 14px',
            borderRadius: 999,
            border: cfg.enabled ? '1px solid #059669' : '1px solid #cbd5e1',
            background: cfg.enabled ? '#ecfdf5' : '#fff',
            color: cfg.enabled ? '#065f46' : '#475569',
            fontWeight: 700,
            fontSize: 12.5,
            cursor: 'pointer',
          }}
        >
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: '50%',
              background: cfg.enabled ? '#10b981' : '#94a3b8',
            }}
          />
          {cfg.enabled ? 'Quantity discount ON' : 'Quantity discount OFF'}
        </button>
      </div>

      <label style={{ marginTop: 10 }}>
        Offer label (shown at checkout)
        <input
          value={cfg.label}
          onChange={e => setCfg({ ...cfg, label: e.target.value })}
          placeholder='e.g. Bulk Savings'
        />
      </label>

      <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
        <div style={{ fontSize: 12, fontWeight: 600 }}>Discount tiers</div>
        {cfg.rules.map((rule, idx) => (
          <div
            key={idx}
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr auto',
              gap: 8,
              alignItems: 'end',
            }}
          >
            <label style={{ margin: 0 }}>
              Min items bought
              <input
                type='number'
                min='2'
                max='999'
                value={rule.minQty}
                onChange={e => updateRule(idx, 'minQty', e.target.value)}
              />
            </label>
            <label style={{ margin: 0 }}>
              Percent off (%)
              <input
                type='number'
                min='1'
                max='90'
                value={rule.percent}
                onChange={e => updateRule(idx, 'percent', e.target.value)}
              />
            </label>
            {cfg.rules.length > 1 && (
              <button type='button' className='secondary' onClick={() => removeTier(idx)}>
                Remove
              </button>
            )}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
        <button type='button' className='secondary' onClick={addTier}>
          + Add tier
        </button>
        <button type='button' className='primary' disabled={saving} onClick={() => saveDiscount()}>
          {saving ? 'Saving…' : 'Save quantity discount'}
        </button>
      </div>
    </div>
  );
}
function Marketing({ notify, auth, setBusiness }) {
  const blank = {
    code: '',
    name: '',
    type: 'percent',
    value: '10',
    minOrder: '',
    maxUses: '',
    expiresAt: '',
  };
  const [promos, setPromos] = useState([]),
    [subs, setSubs] = useState([]),
    [form, setForm] = useState(blank),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!auth) return;
    Promise.all([
      request('GET', '/api/promos', auth.token),
      request('GET', '/api/subscribers', auth.token),
    ])
      .then(([p, s]) => {
        setPromos(p);
        setSubs(s);
      })
      .catch(e => notify(e.message))
      .finally(() => setLoading(false));
  }, [auth]);
  const set = k => e => setForm({ ...form, [k]: e.target.value });
  const create = async () => {
    setSaving(true);
    try {
      const out = await request('POST', '/api/promos', auth.token, form);
      setPromos([out, ...promos]);
      setForm(blank);
      notify('Discount code created');
    } catch (e) {
      notify(e.message);
    } finally {
      setSaving(false);
    }
  };
  const toggle = async p => {
    try {
      const out = await request('PATCH', '/api/promos/' + p.id, auth.token, { active: !p.active });
      setPromos(promos.map(x => (x.id === p.id ? out : x)));
    } catch (e) {
      notify(e.message);
    }
  };
  const remove = async p => {
    try {
      await request('DELETE', '/api/promos/' + p.id, auth.token);
      setPromos(promos.filter(x => x.id !== p.id));
    } catch (e) {
      notify(e.message);
    }
  };
  const copyEmails = () => {
    navigator.clipboard
      ?.writeText(subs.map(s => s.email).join(', '))
      .then(() => notify('Email addresses copied'))
      .catch(() => notify('Could not copy. Select the emails manually.'));
  };
  return (
    <div className='manage'>
      <div className='manageHead'>
        <p>Reward multi-item buyers automatically or create discount codes for checkout.</p>
      </div>
      <QuantityDiscountCard auth={auth} notify={notify} setBusiness={setBusiness} />
      <div className='storeForm'>
        <h3>New discount code</h3>
        <label>
          Code
          <input value={form.code} onChange={set('code')} placeholder='WELCOME10' />
        </label>
        <label>
          Label (shown to the customer)
          <input value={form.name} onChange={set('name')} placeholder='Welcome offer' />
        </label>
        <label>
          Discount type
          <select value={form.type} onChange={set('type')}>
            <option value='percent'>Percent off (%)</option>
            <option value='fixed'>Fixed amount off (₦)</option>
          </select>
        </label>
        <label>
          {form.type === 'fixed' ? 'Amount off (₦)' : 'Percent off (1 to 90)'}
          <input
            type='number'
            min='1'
            max={form.type === 'fixed' ? '1000000' : '90'}
            value={form.value}
            onChange={set('value')}
          />
        </label>
        <label>
          Minimum order (₦, optional)
          <input type='number' min='0' value={form.minOrder} onChange={set('minOrder')} />
        </label>
        <label>
          Maximum uses (optional)
          <input type='number' min='0' value={form.maxUses} onChange={set('maxUses')} />
        </label>
        <label>
          Expires on (optional)
          <input type='date' value={form.expiresAt} onChange={set('expiresAt')} />
        </label>
        <button className='primary' disabled={saving} onClick={create}>
          {saving ? 'Saving…' : 'Create code'}
        </button>
      </div>
      <h3>Your codes</h3>
      {loading ? (
        <p className='integration'>Loading…</p>
      ) : promos.length ? (
        <div className='table'>
          <div className='tr th'>
            <span>Code</span>
            <span>Discount</span>
            <span>Used</span>
            <span>Status</span>
            <span />
          </div>
          {promos.map(p => (
            <div className='tr' key={p.id}>
              <span>
                <b>
                  {p.code}
                  <small>{p.name}</small>
                </b>
              </span>
              <span>
                {p.type === 'fixed' ? money(p.value) : p.value + '%'} off
              </span>
              <span>
                {p.uses || 0}
                {p.maxUses ? ' / ' + p.maxUses : ''}
              </span>
              <span>
                <em className={p.active ? 'live' : 'out'}>
                  {p.active ? 'Active' : 'Paused'}
                </em>
              </span>
              <span className='rowActions'>
                <button onClick={() => toggle(p)}>{p.active ? 'Pause' : 'Resume'}</button>
                <button onClick={() => remove(p)}>Delete</button>
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className='integration'>No discount codes yet.</p>
      )}
      <h3>Newsletter sign-ups ({subs.length})</h3>
      {subs.length ? (
        <>
          <p className='integration'>{subs.slice(0, 20).map(s => s.email).join(', ')}{subs.length > 20 ? ' …' : ''}</p>
          <button className='secondary' onClick={copyEmails}>Copy all emails</button>
        </>
      ) : (
        <p className='integration'>
          Visitors who join your newsletter from your live website appear here.
        </p>
      )}
    </div>
  );
}
function PhoneAlerts({ auth, notify }) {
  const [busy, setBusy] = useState(false);
  const turnOn = async () => {
    setBusy(true);
    try {
      const signedIn =
        typeof platformAuth.isSignedIn === 'function'
          ? platformAuth.isSignedIn()
          : false;
      if (!signedIn) await platformAuth.signIn();
      await notifications.subscribe();
      await request('POST', '/api/push/link', auth.token);
      notify('Phone alerts are on. Check your phone for a test message.');
    } catch (e) {
      notify(
        e?.code === 'popup_blocked'
          ? 'Allow pop-ups for this site, then try again.'
          : e?.message || 'Could not turn on phone alerts.'
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className='manage'>
      <div className='gateway'>
        <span className='eyebrow'>Phone alerts</span>
        <h2>Get a message on your phone when someone orders</h2>
        <p>
          Works on Android and iPhone. On iPhone, first add AMF to your Home
          Screen (Share, then Add to Home Screen), open it from there, then tap
          the button.
        </p>
        <button className='secondary' disabled={busy} onClick={turnOn}>
          {busy ? 'Setting up…' : 'Turn on phone alerts'}
        </button>
        <small>
          You sign in once with an account of your choice so AMF knows which
          phone to alert. You can switch alerts off in your phone settings.
        </small>
      </div>
    </div>
  );
}
function StoreLinkEditor({ auth, notify, setBusiness }) {
  const [slug, setSlug] = useState(auth.business.slug || '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const out = await request('PUT', '/api/business/slug', auth.token, { slug });
      if (setBusiness)
        setBusiness({ ...auth.business, slug: out.slug, released: false });
      notify('Store link saved');
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className='storeForm'>
      <h3>Store link</h3>
      {auth.business.released && (
        <p className='authError'>
          Your old store link was released because no plan was paid within 3
          days. Choose a new one.
        </p>
      )}
      <label>
        Link
        <input
          value={slug}
          onChange={e => setSlug(e.target.value.toLowerCase())}
        />
      </label>
      <p className='integration'>
        Customers visit {fallbackStoreLink(slug || 'yourstore')}
        {auth.business.customDomain
          ? ` (or https://${auth.business.customDomain})`
          : ''}
      </p>
      <button className='primary' disabled={busy} onClick={save}>
        Save store link
      </button>
    </div>
  );
}
function DomainPicker({
  auth,
  notify,
  allowed = true,
  canConnectExternal = false,
  setBusiness,
  onReload,
}) {
  const [query, setQuery] = useState(auth.business.slug || auth.business.name || '');
  const [searchMeta, setSearchMeta] = useState(null);
  const [results, setResults] = useState(null);
  const [mine, setMine] = useState(null);
  const [busy, setBusy] = useState(false);

  const [buyTarget, setBuyTarget] = useState(null);
  const [years, setYears] = useState(1);
  const [payingOnline, setPayingOnline] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [senderName, setSenderName] = useState('');
  const [transferRef, setTransferRef] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [contact, setContact] = useState(() => {
    const parts = String(auth.user?.name || auth.business.name || '')
      .trim()
      .split(/\s+/);
    return {
      firstname: parts[0] || '',
      lastname: parts.slice(1).join(' ') || parts[0] || '',
      email: auth.user?.email || auth.business.email || '',
      phonenumber: auth.business.phone || auth.business.whatsapp || '',
      address1: '',
      city: 'Lagos',
      state: 'Lagos',
    };
  });

  const [existingDomain, setExistingDomain] = useState(auth.business.customDomain || '');
  const [savingExisting, setSavingExisting] = useState(false);

  const loadMine = () =>
    request('GET', '/api/domains/mine', auth.token)
      .then(d => {
        setMine(d);
        if (d.customDomain) setExistingDomain(d.customDomain);
      })
      .catch(() => {});

  useEffect(() => {
    loadMine();
  }, []);

  const search = async () => {
    setBusy(true);
    try {
      const out = await request(
        'GET',
        '/api/domains/search?q=' + encodeURIComponent(query),
        auth.token
      );
      setSearchMeta(out);
      setResults(out.results || []);
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  };

  const openBuy = item => {
    setBuyTarget(item);
    setYears(1);
    setShowManual(false);
  };

  const domainTotal = item => {
    if (!item) return 0;
    return years === 1
      ? Number(item.priceNgn || 0)
      : Number(item.priceNgn || 0) + (years - 1) * Number(item.renewNgn || item.priceNgn || 0);
  };

  const startOnlineDomainPay = async () => {
    if (!buyTarget) return;
    if (!contact.firstname.trim() || !contact.email.trim() || !contact.phonenumber.trim()) {
      return notify('Enter your first name, email, and phone number for WhoGoHost registration.');
    }
    setPayingOnline(true);
    try {
      const out = await request('POST', '/api/domains/checkout', auth.token, {
        domain: buyTarget.domain,
        years,
        contact,
        returnUrl: window.location.origin + window.location.pathname,
      });
      window.location.href = out.link;
    } catch (e) {
      notify(e.message);
      setPayingOnline(false);
    }
  };

  const submitManualDomain = async e => {
    e.preventDefault();
    if (!buyTarget) return;
    setPayingOnline(true);
    try {
      await request('POST', '/api/domains/manual', auth.token, {
        domain: buyTarget.domain,
        years,
        contact,
        senderName,
        reference: transferRef,
        note: transferNote,
      });
      notify(`Bank transfer submitted for ${buyTarget.domain}`);
      setBuyTarget(null);
      setSenderName('');
      setTransferRef('');
      setTransferNote('');
      await loadMine();
      onReload?.();
    } catch (e2) {
      notify(e2.message);
    } finally {
      setPayingOnline(false);
    }
  };

  const connectExisting = async () => {
    setSavingExisting(true);
    try {
      const out = await request('PUT', '/api/business/domain', auth.token, {
        domain: existingDomain,
      });
      if (setBusiness) {
        setBusiness({ ...auth.business, customDomain: out.customDomain });
      }
      notify(out.customDomain ? `Connected ${out.customDomain}` : 'Custom domain disconnected');
      await loadMine();
    } catch (e) {
      notify(e.message);
    } finally {
      setSavingExisting(false);
    }
  };

  const copyUrl = url => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(url)
        .then(() => notify('Link copied: ' + url))
        .catch(() => notify(url));
    } else {
      notify(url);
    }
  };

  const dns = mine?.dnsTarget || searchMeta?.dnsTarget;
  const activeDom = mine?.customDomain || auth.business.customDomain;

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {activeDom && (
        <div
          style={{
            padding: '14px 16px',
            borderRadius: 12,
            background: '#edf7f0',
            border: '1px solid #b9dec5',
            display: 'grid',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <div>
              <strong style={{ color: '#10462f', fontSize: 15 }}>
                Active custom domain: https://{activeDom}
              </strong>
              <small style={{ display: 'block', color: '#456151', marginTop: 2 }}>
                {mine?.domainProvider === 'whogohost' ? 'Registered via WhoGoHost Reseller' : 'Connected to your store'}
                {mine?.domainExpiresAt
                  ? ` · Expires ${new Date(mine.domainExpiresAt).toLocaleDateString('en-NG')}`
                  : ''}
              </small>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type='button'
                className='secondary mini'
                onClick={() => copyUrl('https://' + activeDom)}
              >
                Copy domain link
              </button>
              <button
                type='button'
                className='primary mini'
                onClick={() => window.open(domainPreviewLink(activeDom), '_blank')}
              >
                Open store via domain ↗
              </button>
            </div>
          </div>
          <div style={{ fontSize: 12.5, color: '#395544', borderTop: '1px solid #cce7d5', paddingTop: 8 }}>
            <b>WhoGoHost Nameservers:</b>{' '}
            {(mine?.domainNameservers || dns?.nameservers || ['ns1.whogohost.com', 'ns2.whogohost.com']).join(', ')}
            {dns?.cname && (
              <span>
                {' '}
                · <b>DNS Target (CNAME):</b> {dns.cname}
              </span>
            )}
            {dns?.ip && (
              <span>
                {' '}
                · <b>A Record:</b> {dns.ip}
              </span>
            )}
          </div>
        </div>
      )}

      <div>
        <label>
          Search for a domain name to buy (powered by WhoGoHost Reseller)
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
            <input
              style={{ flex: 1, minWidth: 210 }}
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder='e.g. glowskin or glowskin.com.ng'
              disabled={!allowed}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  search();
                }
              }}
            />
            <button
              type='button'
              className='primary'
              disabled={busy || !allowed}
              onClick={search}
            >
              {busy ? 'Checking WhoGoHost…' : 'Search domain'}
            </button>
          </div>
        </label>
        <p className='integration' style={{ marginTop: 6 }}>
          Only .com.ng and .name.ng domains are supported. Business &amp; Pro plans include one at checkout with zero extra domain fee, or you can purchase directly here.
        </p>
      </div>

      {results && (
        <div className='table'>
          <div className='tr th'>
            <span>Domain</span>
            <span>Status</span>
            <span>1-Year Price</span>
            <span>Registrar</span>
            <span />
          </div>
          {results.map(item => (
            <div className='tr' key={item.domain}>
              <span>
                <b>{item.domain}</b>
              </span>
              <span>
                <em className={item.available ? 'live' : item.ownedByMe ? 'live' : 'out'}>
                  {item.statusText}
                </em>
              </span>
              <span>
                <b>{money(item.priceNgn)}</b>
                <small style={{ color: '#616b64' }}>/yr</small>
              </span>
              <span style={{ fontSize: 12, color: '#616b64' }}>
                {item.source === 'whogohost' ? 'WhoGoHost Live' : 'WhoGoHost Reseller'}
              </span>
              <span>
                {item.ownedByMe ? (
                  <button
                    type='button'
                    className='secondary mini'
                    onClick={() => window.open(domainPreviewLink(item.domain), '_blank')}
                  >
                    Visit ↗
                  </button>
                ) : (
                  <button
                    type='button'
                    className='primary mini'
                    disabled={!item.available}
                    onClick={() => openBuy(item)}
                  >
                    {item.available ? 'Buy domain' : 'Taken'}
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
      )}

      {mine?.orders?.length > 0 && (
        <div>
          <p className='integration' style={{ marginBottom: 6 }}>
            <b>Your domain purchases</b>
          </p>
          <div className='table'>
            <div className='tr th'>
              <span>Domain</span>
              <span>Amount</span>
              <span>Method</span>
              <span>Status</span>
              <span />
            </div>
            {mine.orders.map(o => (
              <div className='tr' key={o.id}>
                <span>
                  <b>{o.domain}</b>
                  {o.registrarOrderId && (
                    <small style={{ display: 'block', color: '#616b64' }}>
                      WhoGoHost #{o.registrarOrderId}
                    </small>
                  )}
                </span>
                <span>{money(o.amount)}</span>
                <span style={{ textTransform: 'capitalize' }}>
                  {String(o.method || 'card').replace('_', ' ')}
                </span>
                <span>
                  <em className={o.status === 'active' ? 'live' : o.status === 'rejected' ? 'out' : ''}>
                    {o.status}
                  </em>
                </span>
                <span>
                  {o.status === 'active' && (
                    <button
                      type='button'
                      className='secondary mini'
                      onClick={() => window.open(domainPreviewLink(o.domain), '_blank')}
                    >
                      Open store ↗
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {canConnectExternal && (
        <div style={{ borderTop: '1px solid #e7ece8', paddingTop: 12 }}>
          <label>
            Already own a domain at WhoGoHost or another registrar? Point its CNAME to{' '}
            <b>{dns?.cname || 'amfforbusiness.ng'}</b> and save it below:
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
              <input
                style={{ flex: 1, minWidth: 210 }}
                value={existingDomain}
                onChange={e => setExistingDomain(e.target.value)}
                placeholder='shop.yourbrand.com.ng'
              />
              <button
                type='button'
                className='secondary'
                disabled={savingExisting}
                onClick={connectExisting}
              >
                {savingExisting ? 'Saving…' : 'Connect existing domain'}
              </button>
            </div>
          </label>
        </div>
      )}

      {buyTarget && (
        <Modal title={`Buy ${buyTarget.domain}`} close={() => !payingOnline && setBuyTarget(null)}>
          <div style={{ display: 'grid', gap: 12 }}>
            <div
              style={{
                background: '#f4f8f5',
                border: '1px solid #cfe3d5',
                borderRadius: 10,
                padding: '12px 14px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <div>
                <b style={{ fontSize: 16, color: '#10462f' }}>{buyTarget.domain}</b>
                <div style={{ fontSize: 12.5, color: '#56685d' }}>
                  Registered via WhoGoHost Reseller · Auto-linked to {auth.business.name}
                </div>
              </div>
              <strong style={{ fontSize: 18, color: '#10462f' }}>
                {money(domainTotal(buyTarget))}
              </strong>
            </div>

            <label>
              Registration period
              <select value={years} onChange={e => setYears(Number(e.target.value))}>
                <option value={1}>1 Year — {money(buyTarget.priceNgn)}</option>
                <option value={2}>
                  2 Years — {money(Number(buyTarget.priceNgn) + Number(buyTarget.renewNgn || buyTarget.priceNgn))}
                </option>
                <option value={3}>
                  3 Years — {money(Number(buyTarget.priceNgn) + 2 * Number(buyTarget.renewNgn || buyTarget.priceNgn))}
                </option>
              </select>
            </label>

            <p style={{ margin: '4px 0 0', fontSize: 13, fontWeight: 700, color: '#15392e' }}>
              WHOIS / Registrant details
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label>
                First name
                <input
                  value={contact.firstname}
                  onChange={e => setContact({ ...contact, firstname: e.target.value })}
                  required
                />
              </label>
              <label>
                Last name
                <input
                  value={contact.lastname}
                  onChange={e => setContact({ ...contact, lastname: e.target.value })}
                  required
                />
              </label>
              <label>
                Email
                <input
                  type='email'
                  value={contact.email}
                  onChange={e => setContact({ ...contact, email: e.target.value })}
                  required
                />
              </label>
              <label>
                Phone number
                <input
                  value={contact.phonenumber}
                  onChange={e => setContact({ ...contact, phonenumber: e.target.value })}
                  placeholder='+23480...'
                  required
                />
              </label>
              <label>
                City
                <input
                  value={contact.city}
                  onChange={e => setContact({ ...contact, city: e.target.value })}
                />
              </label>
              <label>
                State
                <input
                  value={contact.state}
                  onChange={e => setContact({ ...contact, state: e.target.value })}
                />
              </label>
            </div>
            <label>
              Street address
              <input
                value={contact.address1}
                onChange={e => setContact({ ...contact, address1: e.target.value })}
                placeholder='e.g. 14 Admiralty Way, Lekki'
              />
            </label>

            {!showManual ? (
              <div style={{ display: 'grid', gap: 8, marginTop: 4 }}>
                <button
                  type='button'
                  className='primary'
                  disabled={payingOnline}
                  onClick={startOnlineDomainPay}
                >
                  {payingOnline
                    ? 'Opening checkout…'
                    : `Pay ${money(domainTotal(buyTarget))} online (Flutterwave)`}
                </button>
                <button
                  type='button'
                  className='secondary'
                  disabled={payingOnline}
                  onClick={() => setShowManual(true)}
                >
                  Pay by Bank Transfer (Manual)
                </button>
              </div>
            ) : (
              <form onSubmit={submitManualDomain} style={{ display: 'grid', gap: 10, borderTop: '1px solid #e7ece8', paddingTop: 10 }}>
                <div style={{ background: '#fafcfa', border: '1px solid #e0e7e2', borderRadius: 8, padding: 10, fontSize: 13 }}>
                  <div><b>Bank:</b> {(mine?.bank?.bankName) || 'AMF Settlement Bank'}</div>
                  <div><b>Account Name:</b> {(mine?.bank?.accountName) || 'AMF for Business Ltd'}</div>
                  <div><b>Account Number:</b> {(mine?.bank?.accountNumber) || '0123456789'}</div>
                  <div><b>Amount:</b> {money(domainTotal(buyTarget))}</div>
                </div>
                <label>
                  Sender account name
                  <input
                    value={senderName}
                    onChange={e => setSenderName(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Transfer reference
                  <input
                    value={transferRef}
                    onChange={e => setTransferRef(e.target.value)}
                    placeholder='e.g. NIP-20261208-1234'
                    required
                  />
                </label>
                <label>
                  Note (optional)
                  <input
                    value={transferNote}
                    onChange={e => setTransferNote(e.target.value)}
                  />
                </label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type='submit' className='primary' disabled={payingOnline}>
                    {payingOnline ? 'Submitting…' : 'Submit transfer'}
                  </button>
                  <button
                    type='button'
                    className='secondary'
                    disabled={payingOnline}
                    onClick={() => setShowManual(false)}
                  >
                    Back
                  </button>
                </div>
              </form>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
const termMult = { 3: 0.5, 6: 1, 12: 2 };
const baseAmount = { Starter: 15000, Business: 25000, Pro: 50000 };
const syncPlanPricing = nextPlans => {
  if (!nextPlans || typeof nextPlans !== 'object') return;
  for (const name of ['Starter', 'Business', 'Pro']) {
    const val = Number(nextPlans[name]);
    if (Number.isFinite(val) && val > 0) {
      baseAmount[name] = val;
      if (plans[name]) plans[name].price = money(val);
    }
  }
};
const priceFor = (plan, months) =>
  money(Math.round((baseAmount[plan] || 0) * (termMult[months] || 1)));
const termLabel = months => (months === 12 ? 'year' : months + ' months');
function TermTabs({ months, setMonths, dark }) {
  return (
    <div
      style={{
        display: 'inline-flex',
        gap: 6,
        padding: 5,
        borderRadius: 999,
        background: dark ? 'rgba(255,255,255,.12)' : '#eee9df',
        margin: '18px 0',
      }}
    >
      {[
        [3, '3 months'],
        [6, '6 months'],
        [12, 'Yearly'],
      ].map(([value, label]) => (
        <button
          type='button'
          key={value}
          onClick={() => setMonths(value)}
          style={{
            padding: '9px 18px',
            borderRadius: 999,
            border: 0,
            cursor: 'pointer',
            font: "600 14px 'DM Sans', sans-serif",
            background: months === value ? '#d9825b' : 'transparent',
            color: months === value ? '#fff' : dark ? '#fff' : '#15392e',
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
const SIZE_CHOICES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'One size'];
function SizeChips({ value, onChange }) {
  const current = String(value || '')
    .split(',')
    .map(x => x.trim())
    .filter(Boolean);
  const toggle = size =>
    onChange(
      (current.includes(size)
        ? current.filter(x => x !== size)
        : [...current, size]
      ).join(', ')
    );
  return (
    <div
      style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '4px 0 10px' }}
    >
      {SIZE_CHOICES.map(size => (
        <button
          type='button'
          key={size}
          onClick={() => toggle(size)}
          style={{
            padding: '6px 12px',
            borderRadius: 999,
            border: '1px solid #15392e',
            background: current.includes(size) ? '#15392e' : '#fff',
            color: current.includes(size) ? '#fff' : '#15392e',
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          {size}
        </button>
      ))}
    </div>
  );
}
function ColorChips({ value, onChange }) {
  const current = String(value || '')
    .split(',')
    .map(x => x.trim())
    .filter(Boolean);
  const toggle = colorName =>
    onChange(
      (current.some(x => x.toLowerCase() === colorName.toLowerCase())
        ? current.filter(x => x.toLowerCase() !== colorName.toLowerCase())
        : [...current, colorName]
      ).join(', ')
    );
  return (
    <div
      style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '4px 0 10px' }}
    >
      {COLOR_CHOICES.map(c => {
        const active = current.some(
          x => x.toLowerCase() === c.name.toLowerCase()
        );
        return (
          <button
            type='button'
            key={c.name}
            onClick={() => toggle(c.name)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 11px',
              borderRadius: 999,
              border: active ? '1.5px solid #15392e' : '1px solid #cbd5e1',
              background: active ? '#15392e' : '#fff',
              color: active ? '#fff' : '#0f172a',
              fontSize: 12.5,
              cursor: 'pointer',
            }}
          >
            <span
              style={{
                width: 11,
                height: 11,
                borderRadius: '50%',
                background: cssColorForName(c.name) || c.hex,
                border: '1px solid rgba(15,23,42,0.22)',
              }}
            />
            {c.name}
          </button>
        );
      })}
    </div>
  );
}
const studioCss = `
.ps-wrap{position:fixed;inset:0;background:rgba(10,14,12,.62);z-index:1200;display:grid;place-items:center;padding:12px;overflow:auto}
.ps-panel{background:#fff;color:#15392e;border-radius:22px;width:min(980px,100%);max-height:calc(100vh - 24px);overflow:auto;padding:22px;font-family:'DM Sans',sans-serif}
.ps-panel header{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;border-bottom:1px solid #eee;padding-bottom:14px;margin-bottom:16px;height:auto;position:static}
.ps-panel header small{letter-spacing:.2em;font-size:10px;color:#d9825b;font-weight:700}
.ps-panel header h2{margin:6px 0 4px;font:600 26px 'Playfair Display',Georgia,serif}
.ps-panel header p{margin:0;color:#5d655f;font-size:13px}
.ps-panel header button{font-size:28px;line-height:1;background:none;border:0;cursor:pointer}
.ps-list{display:grid;gap:22px}
.ps-item{border:1px solid #ece6da;border-radius:18px;padding:16px;display:grid;gap:12px}
.ps-item h3{margin:0;font-size:16px}
.ps-stage{position:relative;aspect-ratio:1 / 1;max-height:420px;width:100%;margin:0 auto;background:repeating-conic-gradient(#f2f0eb 0 25%,#fff 0 50%) 0 0 / 20px 20px;border-radius:14px;overflow:hidden;display:grid;place-items:center}
.ps-big{width:100%;height:100%;object-fit:contain}
.ps-loading{display:grid;gap:10px;justify-items:center;color:#5d655f;font-size:14px;background:#ffffffd9;padding:18px;border-radius:14px}
.ps-loading i{width:34px;height:34px;border:4px solid #d9e4dc;border-top-color:#15392e;border-radius:50%;animation:psSpin .9s linear infinite}
@keyframes psSpin{to{transform:rotate(360deg)}}
.ps-error{padding:20px;text-align:center;color:#a12626;font-size:14px;background:#fff;border-radius:12px;display:grid;gap:10px}
.ps-compare{position:relative;width:100%;height:100%}
.ps-compare img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.ps-compare input{position:absolute;left:0;right:0;bottom:8px;width:100%;z-index:3}
.ps-compare i{position:absolute;top:0;bottom:0;width:2px;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.25);z-index:2;pointer-events:none}
.ps-tag{position:absolute;top:8px;font-size:10px;font-weight:700;background:rgba(21,57,46,.85);color:#fff;padding:3px 8px;border-radius:99px;z-index:3}
.ps-tag.a{left:8px}
.ps-tag.b{right:8px}
.ps-thumbs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.ps-thumbs button{border:2px solid transparent;background:#faf8f4;border-radius:12px;padding:6px;display:grid;gap:4px;cursor:pointer;font:600 11px 'DM Sans',sans-serif;color:inherit;text-align:center}
.ps-thumbs button.on{border-color:#15392e}
.ps-thumbs button:disabled{opacity:.5;cursor:default}
.ps-thumbs img{width:100%;aspect-ratio:1 / 1;object-fit:cover;border-radius:8px;background:#fff}
.ps-thumbs em{display:grid;place-items:center;aspect-ratio:1 / 1;background:#fdecec;color:#a12626;border-radius:8px;font-style:normal;font-weight:800}
.ps-actions{display:flex;flex-wrap:wrap;gap:10px}
.ps-solid{background:#15392e;color:#fff;border:0;border-radius:999px;padding:12px 22px;font:600 14px 'DM Sans',sans-serif;cursor:pointer}
.ps-ghost{background:transparent;color:#15392e;border:1.5px solid #15392e;border-radius:999px;padding:11px 18px;font:600 14px 'DM Sans',sans-serif;cursor:pointer}
.ps-solid:disabled{opacity:.55;cursor:default}
.ps-note{color:#9a5a24;font-size:12px}
.ps-promise{font-size:12px;color:#5d655f;background:#f3f8f2;border-radius:10px;padding:10px 12px;margin:0 0 14px}
.ps-panel footer{display:flex;gap:10px;justify-content:flex-end;margin-top:16px}
@media(max-width:640px){.ps-wrap{padding:0;place-items:end center}.ps-panel{border-radius:20px 20px 0 0;padding:16px;max-height:94vh}.ps-thumbs{grid-template-columns:repeat(2,1fr)}.ps-actions button{flex:1 1 45%}.ps-stage{max-height:340px}}
`;
function StudioCompare({ before, after }) {
  const [pos, setPos] = useState(50);
  return (
    <div className='ps-compare'>
      <img src={after} alt='Enhanced version' />
      <img
        src={before}
        alt='Original'
        style={{ clipPath: 'inset(0 ' + (100 - pos) + '% 0 0)' }}
      />
      <span className='ps-tag a'>Original</span>
      <span className='ps-tag b'>Enhanced</span>
      <i style={{ left: pos + '%' }} />
      <input
        type='range'
        min='0'
        max='100'
        value={pos}
        onChange={e => setPos(Number(e.target.value))}
        aria-label='Drag to compare the original and the enhanced photo'
      />
    </div>
  );
}
function ProductStudio({ auth, notify, items, onApply, onClose, autoStart }) {
  const [jobs, setJobs] = useState({});
  const [applying, setApplying] = useState('');
  const patch = (key, change) =>
    setJobs(all => ({ ...all, [key]: { ...(all[key] || {}), ...change } }));
  const run = async item => {
    patch(item.key, { status: 'working', error: '', data: null });
    try {
      const data = await request('POST', '/api/studio/enhance', auth.token, {
        image: item.image,
      });
      const good = data.variants.find(v => v.url);
      patch(item.key, {
        status: 'ready',
        data,
        choice: good ? good.key : 'original',
        mode: 'compare',
      });
    } catch (e) {
      patch(item.key, { status: 'error', error: e.message });
    }
  };
  const runAll = list => {
    const queue = [...list];
    const worker = async () => {
      while (queue.length) await run(queue.shift());
    };
    worker();
    worker();
  };
  useEffect(() => {
    if (autoStart) runAll(items);
  }, []);
  const apply = async (item, choice) => {
    const data = jobs[item.key] && jobs[item.key].data;
    if (!data) return;
    const pick =
      choice === 'original'
        ? data.original
        : data.variants.find(v => v.key === choice);
    if (!pick || !pick.path) return;
    setApplying(item.key);
    try {
      const out = await request('POST', '/api/studio/apply', auth.token, {
        path: pick.path,
        originalPath: data.original.path,
        productId: item.productId || undefined,
        choice,
      });
      await onApply(item, out);
      notify(
        choice === 'original'
          ? 'Original photo kept'
          : 'Enhanced photo saved to your product'
      );
    } catch (e) {
      notify(e.message);
    } finally {
      setApplying('');
    }
  };
  const restoreStored = async item => {
    setApplying(item.key);
    try {
      const out = await request('POST', '/api/studio/restore', auth.token, {
        productId: item.productId,
      });
      await onApply(item, out);
      notify('Original photo restored');
    } catch (e) {
      notify(e.message);
    } finally {
      setApplying('');
    }
  };
  return (
    <div className='ps-wrap' onClick={onClose}>
      <style>{studioCss}</style>
      <section className='ps-panel' onClick={e => e.stopPropagation()}>
        <header>
          <div>
            <small>AMF AI PRODUCT STUDIO</small>
            <h2>Make your product photos shine</h2>
            <p>Three professional versions of every photo, ready in seconds.</p>
          </div>
          <button onClick={onClose} aria-label='Close'>
            ×
          </button>
        </header>
        <p className='ps-promise'>
          Your product itself is never redrawn. Only the background, shadow and
          framing change, so labels, logos, text and colours stay exactly as you
          photographed them. Your original is always kept.
        </p>
        <div className='ps-list'>
          {items.map(item => {
            const job = jobs[item.key] || { status: 'idle' };
            const data = job.data;
            const choice = job.choice;
            const chosen =
              data &&
              (choice === 'original'
                ? data.original
                : data.variants.find(v => v.key === choice));
            return (
              <article className='ps-item' key={item.key}>
                <h3>{item.name || 'Product'}</h3>
                <div className='ps-stage'>
                  {job.status === 'working' && (
                    <div className='ps-loading'>
                      <i />
                      <span>Creating your 3 versions…</span>
                    </div>
                  )}
                  {job.status === 'error' && (
                    <div className='ps-error'>
                      <p>{job.error}</p>
                      <button className='ps-ghost' onClick={() => run(item)}>
                        Try again
                      </button>
                    </div>
                  )}
                  {job.status === 'ready' &&
                    chosen &&
                    (job.mode === 'compare' && choice !== 'original' ? (
                      <StudioCompare before={data.original.url} after={chosen.url} />
                    ) : (
                      <img className='ps-big' src={chosen.url} alt='' />
                    ))}
                  {job.status === 'idle' && (
                    <img className='ps-big' src={item.image} alt='' />
                  )}
                </div>
                {job.status === 'ready' && data && (
                  <>
                    <div className='ps-thumbs'>
                      <button
                        className={choice === 'original' ? 'on' : ''}
                        onClick={() => patch(item.key, { choice: 'original' })}
                      >
                        <img src={data.original.url} alt='' />
                        <span>Original</span>
                      </button>
                      {data.variants.map(v => (
                        <button
                          key={v.key}
                          disabled={!v.url}
                          className={choice === v.key ? 'on' : ''}
                          onClick={() => patch(item.key, { choice: v.key })}
                          title={v.error || ''}
                        >
                          {v.url ? <img src={v.url} alt='' /> : <em>!</em>}
                          <span>{v.label}</span>
                        </button>
                      ))}
                    </div>
                    {data.variants.some(v => v.error) && (
                      <small className='ps-note'>
                        Some versions could not be made. You can still use the others
                        or press Regenerate.
                      </small>
                    )}
                    <div className='ps-actions'>
                      <button className='ps-ghost' onClick={() => run(item)}>
                        ↻ Regenerate
                      </button>
                      {choice !== 'original' && (
                        <button
                          className='ps-ghost'
                          onClick={() =>
                            patch(item.key, {
                              mode: job.mode === 'compare' ? 'single' : 'compare',
                            })
                          }
                        >
                          {job.mode === 'compare' ? 'Hide comparison' : 'Before / after'}
                        </button>
                      )}
                      {item.productId && item.studio && (
                        <button
                          className='ps-ghost'
                          disabled={applying === item.key}
                          onClick={() => restoreStored(item)}
                        >
                          Restore original
                        </button>
                      )}
                      <button
                        className='ps-solid'
                        disabled={applying === item.key}
                        onClick={() => apply(item, choice)}
                      >
                        {applying === item.key
                          ? 'Saving…'
                          : choice === 'original'
                            ? 'Keep original'
                            : 'Use This Image'}
                      </button>
                    </div>
                  </>
                )}
                {job.status === 'idle' && (
                  <div className='ps-actions'>
                    <button className='ps-solid' onClick={() => run(item)}>
                      ✨ Enhance this photo
                    </button>
                    {item.productId && item.studio && (
                      <button
                        className='ps-ghost'
                        disabled={applying === item.key}
                        onClick={() => restoreStored(item)}
                      >
                        Restore original
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
        {items.length > 1 && (
          <footer>
            <button className='ps-ghost' onClick={() => runAll(items)}>
              Enhance all
            </button>
            <button className='ps-solid' onClick={onClose}>
              Done
            </button>
          </footer>
        )}
      </section>
    </div>
  );
}
function StudioLauncher({ auth, notify, image, name, productId, studio, onApply }) {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [auto, setAuto] = useState(false);
  const [seen, setSeen] = useState(image || '');
  useEffect(() => {
    request('GET', '/api/studio/status', auth.token)
      .then(s => setEnabled(Boolean(s.enabled)))
      .catch(() => setEnabled(false));
  }, []);
  useEffect(() => {
    if (enabled && image && String(image).startsWith('data:image/') && image !== seen) {
      setSeen(image);
      setAuto(true);
      setOpen(true);
    }
  }, [enabled, image]);
  if (!enabled) return null;
  const item = { key: 'form', name: name || 'Your product', image, productId, studio };
  const handleApply = async (it, out) => {
    setSeen(out.image);
    await onApply(it, out);
  };
  return (
    <>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          type='button'
          className='secondary'
          disabled={!image}
          onClick={() => {
            setAuto(false);
            setOpen(true);
          }}
        >
          ✨ Improve photo with AI
        </button>
      </div>
      {open && image && (
        <ProductStudio
          auth={auth}
          notify={notify}
          items={[item]}
          autoStart={auto}
          onApply={handleApply}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
function BulkStudio({ auth, notify, products, onSaved }) {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    request('GET', '/api/studio/status', auth.token)
      .then(s => setEnabled(Boolean(s.enabled)))
      .catch(() => setEnabled(false));
  }, []);
  if (!enabled) return null;
  const withImages = products.filter(
    p => p.image && String(p.image).startsWith('data:image/')
  );
  const items = withImages.slice(0, 12).map(p => ({
    key: p.id,
    name: p.name,
    image: p.image,
    productId: p.id,
    studio: p.studio,
  }));
  return (
    <>
      <button
        className='secondary'
        disabled={!withImages.length}
        onClick={() => setOpen(true)}
      >
        ✨ AI Studio · improve photos
      </button>
      {open && (
        <ProductStudio
          auth={auth}
          notify={notify}
          items={items}
          autoStart={false}
          onApply={async (it, out) => {
            if (out.product) onSaved(out.product);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
function PaymentMethods({ auth, notify }) {
  const [info, setInfo] = useState(null),
    [selectedMethod, setSelectedMethod] = useState('flutterwave'),
    [flwPublicKey, setFlwPublicKey] = useState(''),
    [flwSecretKey, setFlwSecretKey] = useState(''),
    [psPublicKey, setPsPublicKey] = useState(''),
    [psSecretKey, setPsSecretKey] = useState(''),
    [bank, setBank] = useState({
      bankName: '',
      accountName: '',
      accountNumber: '',
      note: '',
    }),
    [cod, setCod] = useState(true),
    [orderEmail, setOrderEmail] = useState(''),
    [busy, setBusy] = useState(false);

  const load = () =>
    request('GET', '/api/settings/payments', auth.token)
      .then(d => {
        setInfo(d);
        setFlwPublicKey(d.publicKey || '');
        setPsPublicKey(d.paystack?.publicKey || '');
        setBank(
          d.bank || {
            bankName: '',
            accountName: '',
            accountNumber: '',
            note: '',
          }
        );
        setCod(d.acceptCod !== false);
        setOrderEmail(d.orderEmail || auth?.user?.email || '');
      })
      .catch(e => notify(e.message));

  useEffect(() => {
    load();
  }, [auth]);

  const toggle = async (key, value) => {
    try {
      await request('PUT', '/api/settings/toggles', auth.token, {
        [key]: value,
      });
      await load();
      notify(value ? 'Payment method enabled' : 'Payment method disabled');
    } catch (e) {
      notify(e.message);
    }
  };

  const saveFlutterwave = async () => {
    setBusy(true);
    try {
      await request('PUT', '/api/settings/payments', auth.token, {
        publicKey: flwPublicKey,
        secretKey: flwSecretKey,
      });
      setFlwSecretKey('');
      await load();
      notify('Flutterwave connected and enabled for customers');
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  };

  const disconnectFlutterwave = async () => {
    setBusy(true);
    try {
      await request('DELETE', '/api/settings/payments', auth.token);
      setFlwPublicKey('');
      await load();
      notify('Flutterwave disconnected');
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  };

  const savePaystack = async () => {
    setBusy(true);
    try {
      await request('PUT', '/api/settings/paystack', auth.token, {
        secretKey: psSecretKey,
        publicKey: psPublicKey,
      });
      setPsSecretKey('');
      await load();
      notify('Paystack connected and enabled for customers');
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  };

  const removePaystack = async () => {
    setBusy(true);
    try {
      await request('DELETE', '/api/settings/paystack', auth.token);
      setPsPublicKey('');
      await load();
      notify('Paystack disconnected');
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  };

  const saveBank = async () => {
    setBusy(true);
    try {
      await request('PUT', '/api/settings/bank', auth.token, {
        ...bank,
        acceptCod: cod,
      });
      await load();
      notify('Bank transfer & delivery payment settings saved');
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  };

  const saveOrderEmail = async () => {
    setBusy(true);
    try {
      await request('PUT', '/api/settings/order-email', auth.token, {
        orderEmail,
      });
      await load();
      notify('Order notification email saved');
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  };

  const rows = info
    ? [
        [
          'flutterwave',
          'Flutterwave (Cards, Transfer & USSD)',
          info.connected,
          info.flwOn !== false,
          'Add your Flutterwave API key to enable',
        ],
        [
          'paystack',
          'Paystack (Cards, Transfer & USSD)',
          info.paystack?.connected,
          info.paystack?.on !== false,
          'Add your Paystack API key to enable',
        ],
        [
          'bank',
          'Direct Bank Transfer',
          Boolean(info.bank?.accountNumber),
          info.bankOn !== false,
          'Add your 10-digit bank account to enable',
        ],
        [
          'cod',
          'Pay on Delivery',
          true,
          info.acceptCod !== false,
          'Collect payment when delivering',
        ],
      ]
    : [];

  const activeLabels = rows
    .filter(([, , ready, on]) => ready && on)
    .map(([, label]) => label.split(' (')[0]);

  return (
    <div className='manage'>
      <div className='gateway'>
        <span className='eyebrow'>How customers pay</span>
        <h2>Choose &amp; configure payment methods</h2>
        <p>
          Select any method below to add your API keys or bank details, and
          toggle which options your customers can choose at checkout.
        </p>
        {!info && <p>Loading…</p>}
        {info && (
          <p className='domainAvailable' style={{ marginBottom: 12 }}>
            Active at checkout:{' '}
            <b>{activeLabels.length ? activeLabels.join(' · ') : 'None'}</b>
          </p>
        )}
        <div style={{ display: 'grid', gap: 10 }}>
          {rows.map(([key, label, ready, on, hint]) => (
            <div
              key={key}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '10px 12px',
                borderRadius: 10,
                border:
                  selectedMethod === key
                    ? '1.5px solid #15392e'
                    : '1px solid #e5e8e1',
                background: selectedMethod === key ? '#f7f9f5' : '#fff',
              }}
            >
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  margin: 0,
                  cursor: 'pointer',
                  flex: 1,
                }}
              >
                <input
                  type='checkbox'
                  checked={Boolean(ready && on)}
                  onChange={e => {
                    if (!ready) {
                      setSelectedMethod(key);
                      notify(hint);
                      return;
                    }
                    toggle(key, e.target.checked);
                  }}
                />
                <span>
                  <b>{label}</b>
                  <small style={{ display: 'block', color: '#616b64' }}>
                    {ready
                      ? on
                        ? 'Enabled for customers'
                        : 'Configured (currently turned off)'
                      : hint}
                  </small>
                </span>
              </label>
              <button
                type='button'
                className={
                  selectedMethod === key ? 'primary mini' : 'secondary mini'
                }
                onClick={() => setSelectedMethod(key)}
              >
                {ready ? 'Configure' : 'Set up'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {selectedMethod === 'flutterwave' && (
        <div className='gateway'>
          <span className='eyebrow'>Customer checkout · Flutterwave</span>
          <h2>Take payments with your Flutterwave account</h2>
          <p>
            Customers pay straight into your own Flutterwave account. These keys
            are separate from your AMF subscription.
          </p>
          {info && (
            <p className={info.connected ? 'domainAvailable' : 'authError'}>
              {info.connected
                ? 'Connected · secret key ending ' + info.secretHint
                : 'Not connected yet'}
            </p>
          )}
          <label>
            Flutterwave public key (optional)
            <input
              value={flwPublicKey}
              onChange={e => setFlwPublicKey(e.target.value)}
              placeholder='FLWPUBK_TEST-... or FLWPUBK-...'
            />
          </label>
          <label>
            Flutterwave secret key
            <input
              type='password'
              value={flwSecretKey}
              onChange={e => setFlwSecretKey(e.target.value)}
              placeholder={
                info?.connected
                  ? 'Leave blank to keep the saved key'
                  : 'FLWSECK_TEST-... or FLWSECK-...'
              }
            />
          </label>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              className='primary'
              disabled={busy}
              onClick={saveFlutterwave}
            >
              {busy ? 'Checking…' : 'Save & connect Flutterwave'}
            </button>
            {info?.connected && (
              <button
                className='secondary'
                disabled={busy}
                onClick={disconnectFlutterwave}
              >
                Disconnect
              </button>
            )}
          </div>
          <small>
            The secret key is stored on the server and never shown again. Use a
            test key first, place a test order, then switch to your live key.
          </small>
        </div>
      )}

      {selectedMethod === 'paystack' && (
        <div className='gateway'>
          <span className='eyebrow'>Customer checkout · Paystack</span>
          <h2>Take payments with your Paystack account</h2>
          <p>
            Customers pay straight into your own Paystack account. Use a test
            key (sk_test_) first, then switch to your live key (sk_live_).
          </p>
          {info && (
            <p
              className={
                info.paystack?.connected ? 'domainAvailable' : 'authError'
              }
            >
              {info.paystack?.connected
                ? 'Connected · secret key ending ' + info.paystack.secretHint
                : 'Not connected yet'}
            </p>
          )}
          <label>
            Paystack public key (optional)
            <input
              value={psPublicKey}
              onChange={e => setPsPublicKey(e.target.value)}
              placeholder='pk_test_... or pk_live_...'
            />
          </label>
          <label>
            Paystack secret key
            <input
              type='password'
              value={psSecretKey}
              onChange={e => setPsSecretKey(e.target.value)}
              placeholder={
                info?.paystack?.connected
                  ? 'Leave blank to keep the saved key'
                  : 'sk_test_... or sk_live_...'
              }
            />
          </label>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className='primary' disabled={busy} onClick={savePaystack}>
              {busy ? 'Checking…' : 'Save & connect Paystack'}
            </button>
            {info?.paystack?.connected && (
              <button
                className='secondary'
                disabled={busy}
                onClick={removePaystack}
              >
                Disconnect
              </button>
            )}
          </div>
          <small>
            The secret key is stored on the server and never shown again.
          </small>
        </div>
      )}

      {(selectedMethod === 'bank' || selectedMethod === 'cod') && (
        <div className='gateway'>
          <span className='eyebrow'>Local &amp; manual payments</span>
          <h2>Direct Bank Transfer &amp; Pay on Delivery</h2>
          <p>
            Customers see your bank account details after ordering and transfer
            straight to you. You then mark the order as paid in Orders.
          </p>
          <label>
            Bank name
            <input
              value={bank.bankName}
              onChange={e => setBank({ ...bank, bankName: e.target.value })}
              placeholder='e.g. GTBank, Access, Opay'
            />
          </label>
          <label>
            Account name
            <input
              value={bank.accountName}
              onChange={e => setBank({ ...bank, accountName: e.target.value })}
            />
          </label>
          <label>
            Account number (10 digits)
            <input
              inputMode='numeric'
              maxLength={10}
              value={bank.accountNumber}
              onChange={e =>
                setBank({ ...bank, accountNumber: e.target.value })
              }
            />
          </label>
          <label>
            Note for customers (optional)
            <input
              value={bank.note}
              onChange={e => setBank({ ...bank, note: e.target.value })}
              placeholder='e.g. Use your order number as transfer narration'
            />
          </label>
          <label>
            <span>
              <input
                type='checkbox'
                checked={cod}
                onChange={e => setCod(e.target.checked)}
              />{' '}
              Also allow Pay on Delivery
            </span>
          </label>
          <button className='primary' disabled={busy} onClick={saveBank}>
            {busy ? 'Saving…' : 'Save bank & delivery methods'}
          </button>
        </div>
      )}

      <div className='gateway'>
        <span className='eyebrow'>Order email notifications</span>
        <h2>Receive an email whenever a customer orders</h2>
        <p>
          Every new order and customer payment confirmation is emailed to your
          merchant address automatically.
        </p>
        <label>
          Order alert email address
          <input
            type='email'
            value={orderEmail}
            onChange={e => setOrderEmail(e.target.value)}
            placeholder='you@example.com'
          />
        </label>
        <button className='secondary' disabled={busy} onClick={saveOrderEmail}>
          {busy ? 'Saving…' : 'Save order alert email'}
        </button>
      </div>
    </div>
  );
}
class Boundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error)
      return (
        <div style={{ padding: 24, fontFamily: 'Arial, sans-serif' }}>
          <h2>Something went wrong on this page</h2>
          <p>{String(this.state.error.message || this.state.error)}</p>
        </div>
      );
    return this.props.children;
  }
}
const adminCss = `
.padm{min-height:100vh;background:#f4f1ea;color:#17211c;font-family:'DM Sans',sans-serif;padding:32px 24px 80px}
.padm-wrap{max-width:1200px;margin:0 auto}
.padm-top{display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center;margin-bottom:20px}
.padm-top h1{font:600 32px 'Playfair Display',Georgia,serif;margin:0}
.padm-top div{display:flex;gap:10px;flex-wrap:wrap}
.padm button{font:600 13px 'DM Sans',sans-serif;border-radius:999px;padding:9px 16px;border:1px solid #15392e;background:#fff;color:#15392e;cursor:pointer}
.padm button.dark{background:#15392e;color:#fff}
.padm button.activeTab{background:#15392e;color:#fff}
.padm button:disabled{opacity:.5;cursor:default}
.padm-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:22px}
.padm-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:14px;margin-bottom:24px}
.padm-stat{background:#fff;border-radius:18px;padding:18px 20px;box-shadow:0 8px 24px rgba(21,57,46,.08)}
.padm-stat b{display:block;font:600 30px 'Playfair Display',serif;color:#15392e}
.padm-stat span{font-size:13px;color:#5d655f}
.padm-card{background:#fff;border-radius:20px;padding:22px;box-shadow:0 8px 24px rgba(21,57,46,.08);margin-bottom:22px;overflow-x:auto}
.padm-card h2{font:600 22px 'Playfair Display',serif;margin:0 0 14px}
.padm table{width:100%;border-collapse:collapse;font-size:14px}
.padm th{text-align:left;font:500 11px 'DM Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:#7b807a;padding:8px 10px;border-bottom:1px solid #eee}
.padm td{padding:12px 10px;border-bottom:1px solid #f0ede7;vertical-align:middle}
.padm small{color:#7b807a;display:block}
.padm-badge{display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:600}
.padm-badge.Active{background:#dcf3e6;color:#17663f}
.padm-badge.Expired,.padm-badge.Unpaid{background:#f6ece1;color:#9a5a24}
.padm-badge.Paused{background:#fde2e2;color:#a12626}
.padm-search{width:100%;max-width:320px;padding:10px 14px;border:1px solid #ddd;border-radius:999px;margin-bottom:14px;font:inherit}
.padm-input{padding:10px 12px;border:1px solid #ddd;border-radius:10px;font:inherit;width:100%;background:#fff}
.padm-grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}
.padm-bars{display:flex;align-items:flex-end;gap:6px;height:120px;padding:10px 0 4px}
.padm-bars span{flex:1;background:#15392e;border-radius:6px 6px 0 0;min-height:4px;opacity:.85}
.padm-error{background:#fde2e2;color:#a12626;border-radius:12px;padding:12px 16px;margin-bottom:16px}
.padm-ok{background:#dcf3e6;color:#17663f;border-radius:12px;padding:12px 16px;margin-bottom:16px}
`;
function AdminPanel({ auth, nav, logout, onPricingUpdated }) {
  const [data, setData] = useState(null),
    [adminTab, setAdminTab] = useState('overview'),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [q, setQ] = useState(''),
    [statusFilter, setStatusFilter] = useState('All'),
    [busyId, setBusyId] = useState(''),
    [pay, setPay] = useState(null),
    [domains, setDomains] = useState([]),
    [manualPayments, setManualPayments] = useState([]),
    [emails, setEmails] = useState([]),
    [previewEmail, setPreviewEmail] = useState(null),
    [priceForm, setPriceForm] = useState({ Starter: 15000, Business: 25000, Pro: 50000 }),
    [savingPrice, setSavingPrice] = useState(false),
    [subEditRow, setSubEditRow] = useState(null),
    [subEditPlan, setSubEditPlan] = useState('Starter'),
    [subEditMonths, setSubEditMonths] = useState(6),
    [resetText, setResetText] = useState(''),
    [resetNote, setResetNote] = useState('');
  const load = () =>
    request('GET', '/api/admin/overview', auth.token)
      .then(d => {
        setData(d);
        if (d.plans) {
          setPriceForm({
            Starter: d.plans.Starter || 15000,
            Business: d.plans.Business || 25000,
            Pro: d.plans.Pro || 50000,
          });
          syncPlanPricing(d.plans);
        }
        setError('');
      })
      .catch(e => setError(e.message));
  const loadDomains = () =>
    request('GET', '/api/admin/domains', auth.token)
      .then(d => setDomains(d.requests || []))
      .catch(() => {});
  const loadManualPayments = () =>
    request('GET', '/api/admin/manual-payments', auth.token)
      .then(d => setManualPayments(d.payments || []))
      .catch(() => {});
  const loadEmails = () =>
    request('GET', '/api/admin/emails', auth.token)
      .then(d => setEmails(d.emails || []))
      .catch(() => {});
  const decideManual = async (row, decision) => {
    setBusyId(row.id);
    try {
      const reason =
        decision === 'reject'
          ? window.prompt('Optional reason for rejecting this transfer:', '') || ''
          : '';
      await request(
        'POST',
        '/api/admin/manual-payments/' + row.id + '/decision',
        auth.token,
        { decision, reason }
      );
      setNotice(`Manual payment ${decision === 'approve' ? 'approved' : 'rejected'}.`);
      await Promise.all([loadManualPayments(), load(), loadEmails()]);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  };
  const decideDomain = async (row, status) => {
    try {
      await request(
        'POST',
        '/api/admin/domains/' + row.id + '/status',
        auth.token,
        { status }
      );
      await loadDomains();
    } catch (e) {
      setError(e.message);
    }
  };
  const checkPayments = () =>
    request('GET', '/api/admin/payments-status', auth.token)
      .then(setPay)
      .catch(e => setError(e.message));
  useEffect(() => {
    load();
    checkPayments();
    loadDomains();
    loadManualPayments();
    loadEmails();
  }, []);
  const toggle = async row => {
    setBusyId(row.id);
    try {
      const reason = !row.paused
        ? window.prompt('Reason for suspending this store (optional):', '') || ''
        : '';
      await request(
        'POST',
        '/api/admin/stores/' + row.id + '/pause',
        auth.token,
        { paused: !row.paused, reason }
      );
      setNotice(row.paused ? `${row.name} reactivated.` : `${row.name} suspended.`);
      await Promise.all([load(), loadEmails()]);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  };
  const savePricing = async e => {
    e.preventDefault();
    setSavingPrice(true);
    setError('');
    setNotice('');
    try {
      const out = await request('PUT', '/api/admin/pricing', auth.token, {
        Starter: Number(priceForm.Starter),
        Business: Number(priceForm.Business),
        Pro: Number(priceForm.Pro),
      });
      syncPlanPricing(out.plans);
      onPricingUpdated?.(out.plans);
      setNotice('Subscription plan prices updated across the platform.');
      await Promise.all([load(), checkPayments()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingPrice(false);
    }
  };
  const applySubUpdate = async action => {
    if (!subEditRow) return;
    setBusyId(subEditRow.id);
    try {
      await request(
        'POST',
        '/api/admin/stores/' + subEditRow.id + '/subscription',
        auth.token,
        {
          action,
          plan: subEditPlan,
          months: Number(subEditMonths),
        }
      );
      setNotice(
        action === 'expire'
          ? `${subEditRow.name} subscription marked expired.`
          : `${subEditRow.name} updated to ${subEditPlan} (+${subEditMonths}m).`
      );
      setSubEditRow(null);
      await Promise.all([load(), loadEmails()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };
  const date = value =>
    value
      ? new Date(value).toLocaleDateString('en-NG', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : '—';
  const allRows = data?.rows || [];
  const activeWebsites = allRows.filter(r => r.live);
  const expiredRows = allRows.filter(r => r.status === 'Expired' || r.released);
  const rows = allRows.filter(row => {
    const matchesStatus = statusFilter === 'All' || row.status === statusFilter;
    const matchesQ = [row.name, row.slug, row.ownerEmail]
      .join(' ')
      .toLowerCase()
      .includes(q.toLowerCase());
    return matchesStatus && matchesQ;
  });
  const stats = data?.stats;
  const maxRev14 = Math.max(1, ...((data?.analytics?.series14 || []).map(s => s.revenue)));
  const maxSig14 = Math.max(1, ...((data?.analytics?.series14 || []).map(s => s.signups)));
  const pendingManualCount = manualPayments.filter(p => p.status === 'pending_review').length;

  return (
    <main className='padm'>
      <style>{adminCss}</style>
      <div className='padm-wrap'>
        <div className='padm-top'>
          <h1>AMF for Business — Platform Admin</h1>
          <div>
            <button onClick={() => { load(); loadManualPayments(); loadEmails(); loadDomains(); checkPayments(); }}>Refresh</button>
            <button onClick={() => nav('home')}>Back to AMF</button>
            <button className='dark' onClick={logout}>
              Sign out
            </button>
          </div>
        </div>
        {error && <div className='padm-error'>{error}</div>}
        {notice && <div className='padm-ok'>{notice}</div>}
        {stats && (
          <div className='padm-stats'>
            <div className='padm-stat'>
              <b>{stats.activeWebsites}</b>
              <span>All active websites</span>
            </div>
            <div className='padm-stat'>
              <b>{stats.totalSignups}</b>
              <span>Total signups</span>
            </div>
            <div className='padm-stat'>
              <b>{stats.expiredWebsites}</b>
              <span>Expired websites</span>
            </div>
            <div className='padm-stat'>
              <b>{money(stats.revenue)}</b>
              <span>Platform revenue</span>
            </div>
            <div className='padm-stat'>
              <b>{stats.expiredSubscriptions}</b>
              <span>Expired subscriptions</span>
            </div>
          </div>
        )}
        <div className='padm-tabs'>
          {[
            ['overview', 'Websites & Overview'],
            ['merchants', `Merchant Management (${allRows.length})`],
            ['pricing', 'Subscription & Pricing'],
            ['payments', `Payments & Finance${pendingManualCount ? ` (${pendingManualCount})` : ''}`],
            ['analytics', 'Analytics & Reports'],
          ].map(([key, label]) => (
            <button
              key={key}
              className={adminTab === key ? 'activeTab' : ''}
              onClick={() => setAdminTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {adminTab === 'overview' && (
          <>
            <div className='padm-card'>
              <h2>All active websites ({activeWebsites.length})</h2>
              {activeWebsites.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>Website</th>
                      <th>Owner</th>
                      <th>Plan</th>
                      <th>Visits</th>
                      <th>Orders</th>
                      <th>Valid until</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {activeWebsites.map(row => (
                      <tr key={row.id}>
                        <td>
                          <b>{row.name}</b>
                          <small>{row.customDomain || `${row.slug}.amfforbusiness.ng`}</small>
                        </td>
                        <td>{row.ownerEmail || '—'}</td>
                        <td>{row.plan}</td>
                        <td>{row.visitCount || 0}</td>
                        <td>{row.ordersCount || 0}</td>
                        <td>{date(row.paidUntil)}</td>
                        <td>
                          <button onClick={() => window.open(storeLink(row.slug), '_blank')}>
                            Visit ↗
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p>No active websites live right now.</p>
              )}
            </div>
            <div className='padm-card'>
              <h2>Expired websites &amp; expired subscriptions ({expiredRows.length})</h2>
              {expiredRows.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>Business</th>
                      <th>Owner</th>
                      <th>Last plan</th>
                      <th>Expired on</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {expiredRows.map(row => (
                      <tr key={row.id}>
                        <td>
                          <b>{row.name}</b>
                          <small>{row.slug}</small>
                        </td>
                        <td>{row.ownerEmail || '—'}</td>
                        <td>{row.plan}</td>
                        <td>{date(row.paidUntil)}</td>
                        <td>
                          <span className='padm-badge Expired'>{row.status}</span>
                        </td>
                        <td>
                          <button
                            onClick={() => {
                              setSubEditRow(row);
                              setSubEditPlan(row.plan || 'Starter');
                              setSubEditMonths(6);
                            }}
                          >
                            Renew / Manage
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p>No expired websites or expired subscriptions.</p>
              )}
            </div>
          </>
        )}

        {adminTab === 'merchants' && (
          <div className='padm-card'>
            <h2>Merchant management ({rows.length})</h2>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
              <input
                className='padm-search'
                style={{ marginBottom: 0 }}
                value={q}
                onChange={e => setQ(e.target.value)}
                placeholder='Search name, store link or email'
              />
              {['All', 'Active', 'Expired', 'Unpaid', 'Paused'].map(st => (
                <button
                  key={st}
                  className={statusFilter === st ? 'activeTab' : ''}
                  onClick={() => setStatusFilter(st)}
                >
                  {st}
                </button>
              ))}
            </div>
            {!data ? (
              <p>Loading…</p>
            ) : rows.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Business</th>
                    <th>Owner</th>
                    <th>Plan</th>
                    <th>Status</th>
                    <th>Paid until</th>
                    <th>Joined</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map(row => (
                    <tr key={row.id}>
                      <td>
                        <b>{row.name}</b>
                        <small>{row.slug}</small>
                      </td>
                      <td>{row.ownerEmail || '—'}</td>
                      <td>{row.plan}</td>
                      <td>
                        <span className={'padm-badge ' + row.status}>
                          {row.status}
                        </span>
                        {row.live && <small>Store is live</small>}
                      </td>
                      <td>{date(row.paidUntil)}</td>
                      <td>{date(row.createdAt)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {row.live && (
                          <button onClick={() => window.open(storeLink(row.slug), '_blank')}>
                            View
                          </button>
                        )}{' '}
                        <button
                          onClick={() => {
                            setSubEditRow(row);
                            setSubEditPlan(row.plan || 'Starter');
                            setSubEditMonths(6);
                          }}
                        >
                          Plan
                        </button>{' '}
                        <button
                          disabled={busyId === row.id}
                          onClick={() => toggle(row)}
                        >
                          {row.paused ? 'Reactivate' : 'Suspend'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>No merchants match this filter.</p>
            )}
          </div>
        )}

        {adminTab === 'pricing' && (
          <>
            <div className='padm-card'>
              <h2>Subscription &amp; pricing management</h2>
              <p>
                Adjust the 6-month base price (₦) for each plan. 3-month (50%) and 12-month (2×) rates
                update automatically across the public Pricing page, Onboarding, and Merchant Billing.
              </p>
              <form onSubmit={savePricing} style={{ display: 'grid', gap: 16 }}>
                <div className='padm-grid3'>
                  {['Starter', 'Business', 'Pro'].map(name => {
                    const val = Number(priceForm[name] || 0);
                    return (
                      <div key={name} style={{ border: '1px solid #e7e2d8', borderRadius: 14, padding: 16 }}>
                        <b>{name} plan (6 months)</b>
                        <input
                          className='padm-input'
                          type='number'
                          min={500}
                          step={500}
                          value={priceForm[name]}
                          onChange={e => setPriceForm(f => ({ ...f, [name]: e.target.value }))}
                          style={{ margin: '10px 0' }}
                          required
                        />
                        <small>
                          3 months: {money(Math.round(val * 0.5))} · Yearly: {money(Math.round(val * 2))}
                        </small>
                      </div>
                    );
                  })}
                </div>
                <div>
                  <button className='dark' disabled={savingPrice}>
                    {savingPrice ? 'Saving…' : 'Save plan prices'}
                  </button>
                </div>
              </form>
            </div>
            <div className='padm-card'>
              <h2>Expired subscriptions ({expiredRows.length})</h2>
              {expiredRows.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>Merchant</th>
                      <th>Owner</th>
                      <th>Plan</th>
                      <th>Expired at</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {expiredRows.map(row => (
                      <tr key={row.id}>
                        <td><b>{row.name}</b></td>
                        <td>{row.ownerEmail || '—'}</td>
                        <td>{row.plan}</td>
                        <td>{date(row.paidUntil)}</td>
                        <td>
                          <button
                            onClick={() => {
                              setSubEditRow(row);
                              setSubEditPlan(row.plan || 'Starter');
                              setSubEditMonths(6);
                            }}
                          >
                            Renew
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p>No expired subscriptions right now.</p>
              )}
            </div>
            <div className='padm-card'>
              <h2>Custom domain requests</h2>
              {domains.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>Business</th>
                      <th>Domain</th>
                      <th>Owner</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {domains.map(row => (
                      <tr key={row.id}>
                        <td>{row.businessName}</td>
                        <td>{row.domain}</td>
                        <td>{row.ownerEmail || '—'}</td>
                        <td>{row.status}</td>
                        <td>
                          {row.status === 'requested' && (
                            <>
                              <button onClick={() => decideDomain(row, 'active')}>Mark ready</button>{' '}
                              <button onClick={() => decideDomain(row, 'rejected')}>Reject</button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p>No domain requests yet.</p>
              )}
            </div>
          </>
        )}

        {adminTab === 'payments' && (
          <>
            <div className='padm-card'>
              <h2>Manual plan payments (Bank Transfer)</h2>
              {manualPayments.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>Business</th>
                      <th>Plan</th>
                      <th>Amount</th>
                      <th>Sender &amp; Reference</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {manualPayments.map(row => (
                      <tr key={row.id}>
                        <td>
                          <b>{row.businessName}</b>
                          <small>{row.ownerEmail || '—'}</small>
                        </td>
                        <td>{row.plan} ({row.months || 6}m)</td>
                        <td>{money(row.amount)}</td>
                        <td>
                          <b>{row.senderName}</b>
                          <small>Ref: {row.reference}{row.note ? ' · ' + row.note : ''}</small>
                        </td>
                        <td>
                          <span className={'padm-badge ' + (row.status === 'successful' ? 'Active' : row.status === 'pending_review' ? 'Unpaid' : 'Paused')}>
                            {row.status}
                          </span>
                        </td>
                        <td>
                          {row.status === 'pending_review' && (
                            <>
                              <button
                                disabled={busyId === row.id}
                                onClick={() => decideManual(row, 'approve')}
                              >
                                Approve
                              </button>{' '}
                              <button
                                disabled={busyId === row.id}
                                onClick={() => decideManual(row, 'reject')}
                              >
                                Reject
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p>No manual plan transfers submitted yet.</p>
              )}
            </div>
            <div className='padm-card'>
              <h2>Flutterwave &amp; bank gateway status</h2>
              {pay ? (
                <>
                  <p>
                    Flutterwave key: <b>{pay.configured ? 'saved' : 'not set'}</b>
                    {pay.configured && (
                      <>
                        {' '}· Mode: <b>{pay.mode}</b> · Accepted: <b>{pay.accepted ? 'yes' : 'no'}</b>
                      </>
                    )}
                  </p>
                  <p>
                    Manual Bank Account: <b>{pay.bank?.bankName}</b> · {pay.bank?.accountName} ({pay.bank?.accountNumber})
                  </p>
                </>
              ) : (
                <p>Checking…</p>
              )}
              <button onClick={checkPayments}>Test Flutterwave connection</button>
            </div>
            <div className='padm-card'>
              <h2>Financial ledger ({data?.payments?.length || 0} recent payments)</h2>
              {data && data.payments.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Business</th>
                      <th>Plan</th>
                      <th>Method</th>
                      <th>Reference</th>
                      <th>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.payments.map(payment => (
                      <tr key={payment.txRef}>
                        <td>{date(payment.at)}</td>
                        <td>{payment.businessName}</td>
                        <td>{payment.plan}</td>
                        <td>{payment.method || 'flutterwave'}</td>
                        <td><small>{payment.txRef}</small></td>
                        <td><b>{money(payment.amount)}</b></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p>No payments recorded yet.</p>
              )}
            </div>
          </>
        )}

        {adminTab === 'analytics' && (
          <>
            {stats && (
              <div className='padm-stats'>
                <div className='padm-stat'>
                  <b>{money(stats.revenue30d || 0)}</b>
                  <span>Platform revenue (30 days)</span>
                </div>
                <div className='padm-stat'>
                  <b>{stats.totalVisits || 0}</b>
                  <span>Total storefront visits</span>
                </div>
                <div className='padm-stat'>
                  <b>{stats.totalMerchantOrders || 0}</b>
                  <span>Merchant orders placed</span>
                </div>
                <div className='padm-stat'>
                  <b>{money(stats.totalMerchantGmv || 0)}</b>
                  <span>Total merchant GMV</span>
                </div>
                <div className='padm-stat'>
                  <b>{stats.expiringSoon || 0}</b>
                  <span>Plans ending in 14 days</span>
                </div>
              </div>
            )}
            <div className='padm-grid3' style={{ marginBottom: 22 }}>
              <div className='padm-card' style={{ marginBottom: 0 }}>
                <h2>Revenue by plan</h2>
                {Object.entries(stats?.revenueByPlan || {}).map(([p, amt]) => (
                  <p key={p} style={{ display: 'flex', justifyContent: 'space-between', margin: '8px 0' }}>
                    <span>{p}</span>
                    <b>{money(amt)}</b>
                  </p>
                ))}
              </div>
              <div className='padm-card' style={{ marginBottom: 0 }}>
                <h2>Revenue by method</h2>
                {Object.entries(stats?.revenueByMethod || {}).map(([m, amt]) => (
                  <p key={m} style={{ display: 'flex', justifyContent: 'space-between', margin: '8px 0' }}>
                    <span>{m}</span>
                    <b>{money(amt)}</b>
                  </p>
                ))}
              </div>
              <div className='padm-card' style={{ marginBottom: 0 }}>
                <h2>Account breakdown</h2>
                <p style={{ display: 'flex', justifyContent: 'space-between', margin: '8px 0' }}><span>Active</span><b>{stats?.activePlans || 0}</b></p>
                <p style={{ display: 'flex', justifyContent: 'space-between', margin: '8px 0' }}><span>Expired</span><b>{stats?.expiredSubscriptions || 0}</b></p>
                <p style={{ display: 'flex', justifyContent: 'space-between', margin: '8px 0' }}><span>Unpaid</span><b>{stats?.unpaidStores || 0}</b></p>
                <p style={{ display: 'flex', justifyContent: 'space-between', margin: '8px 0' }}><span>Suspended</span><b>{stats?.pausedStores || 0}</b></p>
              </div>
            </div>
            <div className='padm-grid3' style={{ marginBottom: 22 }}>
              <div className='padm-card' style={{ marginBottom: 0 }}>
                <h2>14-day platform revenue</h2>
                <div className='padm-bars'>
                  {(data?.analytics?.series14 || []).map(s => (
                    <span
                      key={s.day}
                      title={`${s.day}: ${money(s.revenue)}`}
                      style={{ height: `${Math.max(4, Math.round((s.revenue / maxRev14) * 100))}%` }}
                    />
                  ))}
                </div>
              </div>
              <div className='padm-card' style={{ marginBottom: 0 }}>
                <h2>14-day merchant signups</h2>
                <div className='padm-bars'>
                  {(data?.analytics?.series14 || []).map(s => (
                    <span
                      key={s.day}
                      title={`${s.day}: ${s.signups} signup(s)`}
                      style={{ height: `${Math.max(4, Math.round((s.signups / maxSig14) * 100))}%` }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className='padm-card'>
              <h2>Top stores by sales &amp; traffic</h2>
              {(data?.analytics?.topStores || []).length ? (
                <table>
                  <thead>
                    <tr>
                      <th>Store</th>
                      <th>Plan</th>
                      <th>Visits</th>
                      <th>Orders</th>
                      <th>Store GMV</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.analytics.topStores.map(st => (
                      <tr key={st.id}>
                        <td><b>{st.name}</b><small>{st.slug}</small></td>
                        <td>{st.plan}</td>
                        <td>{st.visitCount || 0}</td>
                        <td>{st.ordersCount || 0}</td>
                        <td><b>{money(st.merchantRevenue || 0)}</b></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p>No store activity yet.</p>
              )}
            </div>
            <div className='padm-card'>
              <h2>Email Outbox ({emails.length})</h2>
              {emails.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>To</th>
                      <th>Subject</th>
                      <th>Provider</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {emails.map(item => (
                      <tr key={item.id}>
                        <td>{date(item.createdAt)}</td>
                        <td>{item.to}</td>
                        <td><b>{item.subject}</b><small>{item.category || 'general'}</small></td>
                        <td>{item.provider || 'local'}</td>
                        <td>
                          <button onClick={() => setPreviewEmail(item)}>View email</button>{' '}
                          {item.previewUrl && (
                            <a href={item.previewUrl} target='_blank' rel='noreferrer'>Ethereal ↗</a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p>No emails sent yet.</p>
              )}
            </div>
            <div className='padm-card'>
              <h2>Danger zone: delete every registration</h2>
              <p>
                Deletes all accounts, stores, products, orders, and domain requests. Cannot be undone.
              </p>
              <input
                className='padm-search'
                value={resetText}
                onChange={e => setResetText(e.target.value)}
                placeholder='Type RESET ALL to unlock'
              />{' '}
              <button
                disabled={resetText !== 'RESET ALL'}
                onClick={async () => {
                  try {
                    let done = false;
                    while (!done) {
                      const out = await request(
                        'POST',
                        '/api/admin/reset-batch',
                        auth.token,
                        { confirm: 'RESET ALL' }
                      );
                      done = out.done;
                      setResetNote(
                        done
                          ? 'Everything was deleted. Signing you out.'
                          : 'Deleting… ' + out.remaining + ' left'
                      );
                    }
                    setTimeout(logout, 1200);
                  } catch (e) {
                    setResetNote(e.message);
                  }
                }}
              >
                Delete everything
              </button>
              {resetNote && <p>{resetNote}</p>}
            </div>
          </>
        )}

        {previewEmail && (
          <Modal title={previewEmail.subject} close={() => setPreviewEmail(null)}>
            <p style={{ fontSize: 13, color: '#555' }}>
              To: <b>{previewEmail.to}</b> · Provider: <b>{previewEmail.provider}</b>
            </p>
            <div
              style={{ maxHeight: 420, overflow: 'auto', border: '1px solid #eee', borderRadius: 10 }}
              dangerouslySetInnerHTML={{ __html: previewEmail.html }}
            />
          </Modal>
        )}

        {subEditRow && (
          <Modal title={`Manage plan · ${subEditRow.name}`} close={() => setSubEditRow(null)}>
            <label>
              Plan
              <select
                value={subEditPlan}
                onChange={e => setSubEditPlan(e.target.value)}
                style={{ padding: 10, borderRadius: 8, border: '1px solid #ddd' }}
              >
                <option value='Starter'>Starter</option>
                <option value='Business'>Business</option>
                <option value='Pro'>Pro</option>
              </select>
            </label>
            <label>
              Duration (months to activate / extend)
              <input
                type='number'
                min={1}
                max={24}
                value={subEditMonths}
                onChange={e => setSubEditMonths(e.target.value)}
              />
            </label>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                className='primary'
                disabled={busyId === subEditRow.id}
                onClick={() => applySubUpdate('extend')}
              >
                Activate / Extend plan
              </button>
              <button
                className='secondary'
                disabled={busyId === subEditRow.id}
                onClick={() => applySubUpdate('expire')}
              >
                Mark expired
              </button>
            </div>
          </Modal>
        )}
      </div>
    </main>
  );
}
function PlatformAdmin({ auth, nav, onAuth, logout, onPricingUpdated }) {
  return (
    <Boundary>
      <AdminPortal
        auth={auth}
        nav={nav}
        onAuth={onAuth}
        logout={logout}
        onPricingUpdated={onPricingUpdated}
        api={api}
        withPw={withPw}
        syncPlanPricing={syncPlanPricing}
      />
    </Boundary>
  );
}
function Modal({ title, children, close }) {
  useEffect(() => {
    const htmlOverflow = document.documentElement.style.overflow,
      bodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = htmlOverflow;
      document.body.style.overflow = bodyOverflow;
    };
  }, []);
  return (
    <div className="modalWrap">
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <button className="close" onClick={close}>
          ×
        </button>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}
function Static({ route, nav }) {
  const pages = {
    features: [
      'Features that move business forward',
      'Build, publish, sell, deliver and manage, without stitching together ten different tools.',
    ],
    about: [
      'Built for the people building Nigeria',
      'AMF for Business is a calmer, more capable home for independent businesses and their customers.',
    ],
    contact: [
      'Let’s talk about your business',
      'Reach our friendly team on WhatsApp or Telegram.',
    ],
  };
  const p = pages[route] || [
    'Create your AMF account',
    'Your store begins with one small step.',
  ];
  const featureCards = [
    ['✦', 'A storefront that looks established', 'Choose a design for your business, with a welcome page that introduces you before customers enter.'],
    ['₦', 'Get paid your way', 'Customers can pay online with Flutterwave, by bank transfer to your own account, or on delivery.'],
    ['➜', 'Deliver to every state', 'All 36 states and Abuja are ready. Set your own price for each state.'],
    ['▦', 'Orders and customers in one place', 'See your orders, update their status and keep a list of your customers.'],
    ['%', 'Discount codes that work', 'Create percent-off or fixed-amount codes, with limits and expiry dates.'],
    ['◎', 'Preview before you publish', 'Check your store exactly as customers will see it. Only you can see it until you publish.'],
  ];
  const values = [
    ['Simple', 'Tools that make sense the first time you use them. No code and no jargon.'],
    ['Made for Nigeria', 'Delivery to every state, Flutterwave, bank transfer and pay on delivery are built in.'],
    ['Fair', 'Clear plans. One payment covers six months, and your store stays online when you renew or upgrade.'],
  ];
  const cta = (
    <div style={{ textAlign: 'center', padding: '20px 0 96px' }}>
      <button className='mh-btn clay' onClick={() => nav('signup')}>
        Create my storefront →
      </button>
    </div>
  );
  return (
    <main className='static mh'>
      <section className='mh-pagehero'>
        <span className='mh-eyebrow'>AMF for Business</span>
        <h1>{p[0]}</h1>
        <p>{p[1]}</p>
      </section>
      <div className='mh-wrap'>
        {route === 'features' && (
          <>
            <div
              className='mh-grid3'
              style={{ marginTop: -56, position: 'relative', zIndex: 2 }}
            >
              {featureCards.map(([icon, title, text]) => (
                <article className='mh-feat' key={title}>
                  <div className='mh-ico'>{icon}</div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </article>
              ))}
            </div>
            <div style={{ height: 56 }} />
            {cta}
          </>
        )}
        {route === 'about' && (
          <>
            <div
              className='mh-grid3'
              style={{ marginTop: -56, position: 'relative', zIndex: 2 }}
            >
              {values.map(([title, text]) => (
                <article className='mh-feat' key={title}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </article>
              ))}
            </div>
            <div style={{ height: 56 }} />
            {cta}
          </>
        )}
        {route === 'contact' && (
          <div
            className='mh-feat'
            style={{
              marginTop: -56,
              position: 'relative',
              zIndex: 2,
              textAlign: 'center',
              marginBottom: 96,
            }}
          >
            {waUrl(MILE_SUPPORT.whatsapp) || tgUrl(MILE_SUPPORT.telegram) ? (
              <div className='actions' style={{ justifyContent: 'center' }}>
                {waUrl(MILE_SUPPORT.whatsapp) && (
                  <a
                    className='primary'
                    style={{ textDecoration: 'none' }}
                    href={waUrl(
                      MILE_SUPPORT.whatsapp,
                      'Hello AMF for Business, I have a question.'
                    )}
                    target='_blank'
                    rel='noreferrer'
                  >
                    Chat on WhatsApp
                  </a>
                )}
                {tgUrl(MILE_SUPPORT.telegram) && (
                  <a
                    className='secondary'
                    style={{ textDecoration: 'none' }}
                    href={tgUrl(MILE_SUPPORT.telegram)}
                    target='_blank'
                    rel='noreferrer'
                  >
                    Message on Telegram
                  </a>
                )}
              </div>
            ) : (
              <p>Our WhatsApp and Telegram details are coming soon.</p>
            )}
          </div>
        )}
      </div>
      <Footer nav={nav} />
    </main>
  );
}
function Footer({ nav }) {
  return (
    <footer className="footer mh-foot">
      <button className="brand" onClick={() => nav('home')}>
        <i>A</i> AMF
      </button>
      <p>Build boldly. Sell beautifully.</p>
      <div>
        {['Features', 'Pricing', 'Designs', 'About', 'Contact'].map(x => (
          <button onClick={() => nav(x.toLowerCase())} key={x}>
            {x}
          </button>
        ))}
      </div>
      <small>
        © 2026 AMF for Business · Made for growing Nigerian businesses
      </small>
    </footer>
  );
}
function Login({ nav, onAuth }) {
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [err, setErr] = useState(''),
    [info, setInfo] = useState(''),
    [mode, setMode] = useState('login'),
    [code, setCode] = useState(''),
    [newPassword, setNewPassword] = useState(''),
    [busy, setBusy] = useState(false);
  let submit = async e => {
    e.preventDefault();
    setErr('');
    setInfo('');
    setBusy(true);
    try {
      let r = await fetch('api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      let out = await r.json().catch(() => ({}));
      if (!r.ok)
        throw new Error(
          out.error || 'Unable to log in (error ' + r.status + ')'
        );
      onAuth(out);
      nav(
        !out.business
          ? 'home'
          : out.user?.role !== 'admin' && !out.user?.emailVerified
            ? 'verify-email'
            : out.business?.onboardingComplete
              ? 'dashboard'
              : 'onboarding'
      );
    } catch (e) {
      setErr(e.message || 'Unable to log in. Check your details.');
    } finally {
      setBusy(false);
    }
  };
  let sendReset = async e => {
    e.preventDefault();
    setErr('');
    setInfo('');
    setBusy(true);
    try {
      let r = await fetch('api/auth/forgot', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      let out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.error || 'Could not send reset code.');
      setMode('reset');
      setInfo('If an account exists for that email, a 6-digit reset code was sent.');
    } catch (e) {
      setErr(e.message || 'Could not send reset code.');
    } finally {
      setBusy(false);
    }
  };
  let doReset = async e => {
    e.preventDefault();
    setErr('');
    setInfo('');
    setBusy(true);
    try {
      let r = await fetch('api/auth/reset', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, code, password: newPassword }),
      });
      let out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.error || 'Could not reset password.');
      setMode('login');
      setPassword('');
      setCode('');
      setNewPassword('');
      setInfo('Password updated. You can now log in.');
    } catch (e) {
      setErr(e.message || 'Could not reset password.');
    } finally {
      setBusy(false);
    }
  };
  if (mode !== 'login') {
    return (
      <main className="authPage">
        <form className="authCard" onSubmit={mode === 'forgot' ? sendReset : doReset}>
          <span className="eyebrow">Account recovery</span>
          <h1>{mode === 'forgot' ? 'Forgot password' : 'Enter reset code'}</h1>
          <p>
            {mode === 'forgot'
              ? 'Enter your AMF account email to receive a reset code.'
              : 'Enter the 6-digit code sent to your email and your new password.'}
          </p>
          {err && <p className="authError">{err}</p>}
          {info && <p className="domainAvailable">{info}</p>}
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
          </label>
          {mode === 'reset' && (
            <>
              <label>
                Reset code
                <input
                  value={code}
                  onChange={e => setCode(e.target.value)}
                  placeholder="6-digit code"
                  required
                />
              </label>
              <label>
                New password
                <input
                  type="password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  minLength={6}
                  required
                />
              </label>
            </>
          )}
          <button className="primary" disabled={busy}>
            {busy
              ? 'Please wait…'
              : mode === 'forgot'
                ? 'Send reset code →'
                : 'Reset password →'}
          </button>
          <p className="authSwitch">
            <button type="button" onClick={() => { setMode('login'); setErr(''); setInfo(''); }}>
              ← Back to log in
            </button>
          </p>
        </form>
      </main>
    );
  }
  return (
    <main className="authPage">
      <form className="authCard" onSubmit={submit}>
        <span className="eyebrow">Welcome back</span>
        <h1>Log in to AMF for Business</h1>
        <p>Access your business dashboard.</p>
        {err && <p className="authError">{err}</p>}
        {info && <p className="domainAvailable">{info}</p>}
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />
        </label>
        <button className="primary" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in →'}
        </button>
        <p className="authSwitch">
          <button type="button" onClick={() => { setMode('forgot'); setErr(''); setInfo(''); }}>
            Forgot password?
          </button>
        </p>
        <p className="authSwitch">
          New to AMF for Business?{' '}
          <button type="button" onClick={() => nav('signup')}>
            Create an account
          </button>
        </p>
      </form>
    </main>
  );
}
function Signup({ nav, onAuth }) {
  const [form, setForm] = useState({
      name: '',
      email: '',
      password: '',
      businessName: '',
      storeSlug: '',
    }),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false),
    [availability, setAvailability] = useState(null),
    [checking, setChecking] = useState(false);
  let slugify = v =>
    v
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 35);
  let set = k => e => {
    let value = e.target.value;
    setForm(f => ({
      ...f,
      [k]: value,
      ...(k === 'businessName' ? { storeSlug: slugify(value) } : {}),
    }));
  };
  useEffect(() => {
    let slug = (form.storeSlug || form.businessName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 35);
    if (slug.length < 3) {
      setAvailability(null);
      return;
    }
    setChecking(true);
    let reserved = ['amf', 'mile', 'admin', 'www', 'support', 'help', 'api'];
    let timer = setTimeout(
      () =>
        api
          .get('/api/domains/check?slug=' + encodeURIComponent(slug))
          .then(response =>
            setAvailability(
              Boolean(response.data?.available) && !reserved.includes(slug)
            )
          )
          .catch(() => setAvailability(!reserved.includes(slug)))
          .finally(() => setChecking(false)),
      350
    );
    return () => clearTimeout(timer);
  }, [form.businessName, form.storeSlug]);
  let submit = async e => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const businessName = form.businessName.trim(),
        storeSlug = slugify(form.storeSlug || businessName);
      if (!businessName || storeSlug.length < 3)
        throw new Error(
          'Enter a business name with at least 3 letters or numbers.'
        );
      const signupDetails = { ...form, businessName, storeSlug };
      localStorage.removeItem('mile_onboarding');
      localStorage.removeItem('mile_onboarding_step');
      let response = await api.post(
        '/api/auth/signup',
        withPw(signupDetails)
      );
      let out = response.data;
      if (!out?.token)
        throw new Error(
          out?.error || 'Account was not created. Please try again.'
        );
      const account = {
        ...out,
        business: {
          ...(out.business || {}),
          name: businessName,
          slug: storeSlug,
        },
      };
      localStorage.setItem(
        'mile_onboarding',
        JSON.stringify({ name: businessName, slug: storeSlug })
      );
      onAuth(account, true);
      nav(account.user?.emailVerified ? 'onboarding' : 'verify-email');
    } catch (e) {
      setErr(
        e?.response?.data?.error ||
          e?.response?.data?.message ||
          e?.data?.error ||
          e.message ||
          'Unable to create account. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };
  let preview = (form.storeSlug || form.businessName || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return (
    <main className="authPage">
      <form className="authCard" onSubmit={submit}>
        <span className="eyebrow">Start your business</span>
        <h1>Create your AMF account</h1>
        <p>Set up your workspace in under a minute.</p>
        {err && <p className="authError">{err}</p>}
        <label>
          Your name
          <input value={form.name} onChange={set('name')} required />
        </label>
        <label>
          Business name
          <input
            value={form.businessName}
            onChange={set('businessName')}
            required
          />
        </label>
        <label>
          Store URL
          <div className="signupDomain">
            <input
              value={form.storeSlug}
              onChange={set('storeSlug')}
              placeholder="business-name"
            />
          </div>
          <small>
            {preview ? (
              <>
                Your website will be <b>{storeLink(preview)}</b> after signup.
              </>
            ) : (
              <>Enter your business name to preview your website address.</>
            )}
          </small>
          {checking ? (
            <small>Checking domain availability…</small>
          ) : availability === true ? (
            <small className="domainAvailable">
              ✓ {preview} is available
            </small>
          ) : availability === false ? (
            <small className="authError">
              That domain is already taken. Try another name.
            </small>
          ) : null}
        </label>
        <label>
          Email
          <input
            type="email"
            value={form.email}
            onChange={set('email')}
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={form.password}
            onChange={set('password')}
            required
            minLength={6}
          />
        </label>
        <button
          className="primary"
          disabled={busy || checking || availability === false}
        >
          {busy ? 'Creating account…' : 'Create account →'}
        </button>
        <p className="authSwitch">
          Already have an account?{' '}
          <button type="button" onClick={() => nav('login')}>
            Log in
          </button>
        </p>
      </form>
    </main>
  );
}
function VerifyEmail({ auth, notify, onVerified, logout, nav }) {
  const [code, setCode] = useState(''),
    [err, setErr] = useState(''),
    [info, setInfo] = useState(''),
    [busy, setBusy] = useState(false),
    [sending, setSending] = useState(false);

  const submit = async e => {
    e.preventDefault();
    setErr('');
    setInfo('');
    setBusy(true);
    try {
      await request('POST', '/api/auth/verify-email/confirm', auth.token, {
        code,
      });
      onVerified();
      notify('Email verified!');
      nav(auth?.business?.onboardingComplete ? 'dashboard' : 'onboarding');
    } catch (error) {
      setErr(error.message || 'Invalid or expired verification code.');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setErr('');
    setInfo('');
    setSending(true);
    try {
      await request('POST', '/api/auth/verify-email/send', auth.token);
      setInfo('A new 6-digit verification code has been sent to ' + auth.user.email);
    } catch (error) {
      setErr(error.message || 'Could not send verification code.');
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="authPage">
      <form className="authCard" onSubmit={submit}>
        <span className="eyebrow">Step 2 · Verify your email</span>
        <h1>Check your email</h1>
        <p>
          We sent a 6-digit verification code to <b>{auth?.user?.email}</b>.
          Enter it below to continue to your store setup.
        </p>
        {err && <p className="authError">{err}</p>}
        {info && <p className="domainAvailable">{info}</p>}
        <label>
          Verification code
          <input
            value={code}
            onChange={e => setCode(e.target.value)}
            placeholder="Enter 6-digit code"
            maxLength={8}
            required
          />
        </label>
        <button className="primary" disabled={busy}>
          {busy ? 'Verifying…' : 'Verify & continue →'}
        </button>
        <button
          type="button"
          className="secondary"
          disabled={sending}
          onClick={resend}
        >
          {sending ? 'Sending…' : 'Resend code'}
        </button>
        <p className="authSwitch">
          Wrong email?{' '}
          <button type="button" onClick={logout}>
            Sign out
          </button>
        </p>
      </form>
    </main>
  );
}
const isPlatformHostname = host => {
  const clean = String(host || '').toLowerCase().replace(/^www\./, '');
  return (
    clean === 'localhost' ||
    clean === '127.0.0.1' ||
    clean === 'amfforbusiness.ng' ||
    clean.endsWith('appdeploy.ai') ||
    clean.endsWith('.devtunnels.ms') ||
    clean.endsWith('.onrender.com')
  );
};

function APIApp() {
  const qs0 = new URLSearchParams(window.location.search);
  const host0 = window.location.hostname;
  const isPlatformHost0 = isPlatformHostname(host0);
  const queryDomain0 = qs0.get('domain') || '';
  const queryStore0 = qs0.get('store') || '';
  const subSlug0 = !queryStore0 && !queryDomain0 ? subdomainSlugFromHost(host0) : '';

  const [hostSlug, setHostSlug] = useState(subSlug0);
  const [hostDomainError, setHostDomainError] = useState('');
  const [customHostDomain, setCustomHostDomain] = useState(() =>
    queryDomain0 ? queryDomain0 : subSlug0 ? host0 : !isPlatformHost0 ? host0 : ''
  );
  const [route, setRoute] = useState(() => {
      if (queryStore0 || subSlug0) return 'public-store';
      if (qs0.get('admin') === '1' || window.location.hash === '#admin')
        return 'platform-admin';
      return 'home';
    }),
    [, setPricingVersion] = useState(0),
    [selectedPlan, setSelectedPlan] = useState('Starter'),
    [cart, setCart] = useState([]),
    [selected, setSelected] = useState(null),
    [dash, setDash] = useState('overview'),
    [step, setStep] = useState(0),
    [toast, setToast] = useState(''),
    [template, setTemplate] = useState('fashion-clothing-editorial'),
    [orders, setOrders] = useState([]),
    [auth, setAuth] = useState(null),
    [authReady, setAuthReady] = useState(false);
  const publicSlug =
    new URLSearchParams(window.location.search).get('store') || hostSlug;
  useEffect(() => {
    const qs = new URLSearchParams(window.location.search);
    if (qs.get('store') || qs.get('admin') === '1' || window.location.hash === '#admin') return;
    const explicitDomain = qs.get('domain');
    const host = explicitDomain || window.location.hostname;
    const isPlat = isPlatformHostname(host);
    if (!explicitDomain && (isPlat || subdomainSlugFromHost(host))) return;

    fetch('api/store-by-domain?host=' + encodeURIComponent(host))
      .then(response => response.json().then(out => ({ ok: response.ok, status: response.status, out })).catch(() => ({ ok: false, status: response.status, out: null })))
      .then(({ ok, status, out }) => {
        if ((ok || status === 403) && out && out.slug) {
          setHostSlug(out.slug);
          setCustomHostDomain(out.customDomain || host);
          setRoute('public-store');
          return;
        }
        if (explicitDomain) {
          setHostDomainError(out?.error || `No store is linked to ${explicitDomain} yet.`);
          setRoute('domain-error');
        } else {
          setRoute('home');
        }
      })
      .catch(() => {
        if (explicitDomain) {
          setHostDomainError(`Could not open ${explicitDomain}.`);
          setRoute('domain-error');
        } else {
          setRoute('home');
        }
      });
  }, []);
  const chosenPlan = auth?.business?.chosenPlan || selectedPlan;
  const paidPlan =
    auth?.business?.paymentStatus === 'active' ? auth.business.plan : 'Starter';
  const pickPlan = level[paidPlan] >= level[chosenPlan] ? paidPlan : chosenPlan;
  let plan = auth?.business?.plan || selectedPlan,
    setPlan = setSelectedPlan,
    nav = x => {
      if (route === 'demo') setCart([]);
      if (
        window.location.search.includes('store=') ||
        window.location.search.includes('domain=') ||
        (x !== 'platform-admin' &&
          (window.location.search.includes('admin=') || window.location.hash === '#admin'))
      )
        window.history.replaceState({}, '', window.location.pathname);
      setRoute(x);
      scrollTo(0, 0);
    },
    notify = x => {
      setToast(x);
      setTimeout(() => setToast(''), 2500);
    },
    access = t => !auth || level[pickPlan] >= level[t.plan],
    choosePlan = n => {
      setSelectedPlan(n);
      if (!auth) return;
      setAuth(a => ({ ...a, business: { ...a.business, chosenPlan: n } }));
      fetch('api/business', {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer ' + auth.token,
        },
        body: JSON.stringify({ chosenPlan: n }),
      }).catch(() => {});
    },
    saveTemplate = (id, extra = {}) => {
      if (!auth) return Promise.resolve(null);
      try {
        if (auth.business?.slug) {
          localStorage.setItem('amf_design_chosen_' + auth.business.slug, '1');
        }
      } catch {}
      setAuth(a =>
        a?.business
          ? { ...a, business: { ...a.business, template: id, ...extra } }
          : a
      );
      return fetch('api/business', {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${auth.token}`,
        },
        body: JSON.stringify({ template: id, ...extra }),
      })
        .then(r => (r.ok ? r.json() : null))
        .then(out => {
          if (out) setBusiness(out);
          return out;
        })
        .catch(() => null);
    },
    setBusiness = out => setAuth(a => ({ ...a, business: out })),
    useTemplate = t => {
      if (!access(t)) {
        notify(
          `${t.name} needs the ${t.plan} plan. Choose that plan to use this design.`
        );
        return;
      }
      setTemplate(t.id);
      saveTemplate(t.id);
      notify(`${t.name} is now active`);
    },
    add = p => {
      const pVar = p.variant || '';
      setCart(c => {
        let f = c.find(x => x.id === p.id && (x.variant || '') === pVar);
        return f
          ? c.map(x =>
              x.id === p.id && (x.variant || '') === pVar
                ? { ...x, q: x.q + (p.q || 1) }
                : x
            )
          : [...c, { ...p, q: p.q || 1 }];
      });
      notify('Added to bag');
    },
    onAuth = (out, isNew) => {
      const expiresAt = Number(out?.expiresAt || 0) || Date.now() + SESSION_TIMEOUT_MS;
      setAuth({ ...out, expiresAt });
      try {
        localStorage.setItem('mile_token', out.token);
        localStorage.setItem('mile_token_exp', String(expiresAt));
      } catch (e) {}
      if (isNew && selected) setSelectedPlan(selected.plan);
      setTemplate(
        isNew && selected
          ? selected.id
          : out.business?.template || 'fashion-clothing-editorial'
      );
    },
    logout = (reason = 'Logged out') => {
      const tok = auth?.token || localStorage.getItem('mile_token');
      if (tok) {
        fetch('api/auth/logout', {
          method: 'POST',
          headers: { authorization: `Bearer ${tok}` },
        }).catch(() => {});
      }
      setAuth(null);
      try {
        localStorage.removeItem('mile_token');
        localStorage.removeItem('mile_token_exp');
      } catch (e) {}
      notify(typeof reason === 'string' && reason ? reason : 'Logged out');
      if (route !== 'platform-admin') nav('home');
    };
  useEffect(() => {
    if (!authReady) return;
    let qs = new URLSearchParams(window.location.search);
    if (qs.get('domain_checkout') === 'return') {
      let txRef = qs.get('tx_ref'),
        orderId = qs.get('domain_order'),
        transactionId = qs.get('transaction_id'),
        status = qs.get('status');
      window.history.replaceState({}, '', window.location.pathname);
      if (!auth) {
        notify('Please log in to confirm your domain payment');
        nav('login');
        return;
      }
      if (status && status !== 'successful' && status !== 'completed') {
        notify('Domain payment was not completed');
        nav('dashboard');
        setDash('billing & plan');
        return;
      }
      fetch('api/domains/verify', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${auth.token}`,
        },
        body: JSON.stringify({ txRef: txRef || '', orderId: orderId || '', transactionId: transactionId || '' }),
      })
        .then(r => r.json().then(out => ({ ok: r.ok, out })))
        .then(({ ok, out }) => {
          if (ok && out.customDomain) {
            setAuth(a => ({
              ...a,
              business: {
                ...a.business,
                customDomain: out.customDomain,
                domainExpiresAt: out.domainExpiresAt,
                domainProvider: 'whogohost',
              },
            }));
            notify(`Domain ${out.customDomain} is registered and linked to your store!`);
          } else if (ok && out.pendingRegistrar) {
            notify(out.error || 'Payment received — completing WhoGoHost domain setup.');
          } else {
            notify(out.error || 'Could not confirm domain payment');
          }
        })
        .catch(() => notify('Could not confirm domain payment'))
        .finally(() => {
          nav('dashboard');
          setDash('billing & plan');
        });
      return;
    }
    if (qs.get('subscription') !== 'return') return;
    let txRef = qs.get('tx_ref'),
      transactionId = qs.get('transaction_id'),
      status = qs.get('status');
    window.history.replaceState({}, '', window.location.pathname);
    if (!auth) {
      notify('Please log in to confirm your payment');
      nav('login');
      return;
    }
    if (status && status !== 'successful' && status !== 'completed') {
      notify('Payment was not completed');
      nav('dashboard');
      setDash('billing & plan');
      return;
    }
    fetch('api/subscription/verify', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${auth.token}`,
      },
      body: JSON.stringify({ txRef, transactionId: transactionId || '' }),
    })
      .then(r => r.json().then(out => ({ ok: r.ok, out })))
      .then(({ ok, out }) => {
        if (ok) {
          setAuth(a => ({
            ...a,
            business: {
              ...a.business,
              plan: out.plan,
              paymentStatus: 'active',
              paidUntil: out.paidUntil,
              ...(out.customDomain ? { customDomain: out.customDomain, domainProvider: 'whogohost' } : {}),
            },
          }));
          notify(
            out.customDomain
              ? `Payment confirmed — ${out.plan} plan active & ${out.customDomain} linked!`
              : out.domainProvision?.pendingRegistrar
                ? `Payment confirmed (${out.plan} plan). Completing domain registration...`
                : `Payment confirmed — you're on the ${out.plan} plan`
          );
        } else notify(out.error || 'Could not confirm payment');
      })
      .catch(() => notify('Could not confirm payment'))
      .finally(() => {
        nav('dashboard');
        setDash('billing & plan');
      });
  }, [authReady]);
  useEffect(() => {
    fetch('api/pricing')
      .then(r => (r.ok ? r.json() : null))
      .then(out => {
        if (out?.plans) {
          syncPlanPricing(out.plans);
          setPricingVersion(v => v + 1);
        }
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!hasValidStoredToken()) {
      setAuthReady(true);
      return;
    }
    let t = localStorage.getItem('mile_token');
    fetch('api/auth/me', { headers: { authorization: `Bearer ${t}` } })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(out => {
        const exp = Number(out?.expiresAt || localStorage.getItem('mile_token_exp') || 0);
        if (!exp || Date.now() > exp) {
          localStorage.removeItem('mile_token');
          localStorage.removeItem('mile_token_exp');
          return;
        }
        try {
          localStorage.setItem('mile_token_exp', String(exp));
        } catch (e) {}
        setAuth({ token: t, expiresAt: exp, ...out });
        setTemplate(out.business?.template || 'fashion-clothing-editorial');
        setRoute(current =>
          ['public-store', 'domain-error', 'platform-admin'].includes(current)
            ? current
            : !out.business
              ? 'home'
              : out.user?.role !== 'admin' && !out.user?.emailVerified
                ? 'verify-email'
                : out.business?.onboardingComplete
                  ? 'dashboard'
                  : 'onboarding'
        );
      })
      .catch(() => {
        localStorage.removeItem('mile_token');
        localStorage.removeItem('mile_token_exp');
      })
      .finally(() => setAuthReady(true));
  }, []);
  useEffect(() => {
    if (!auth?.token) return;
    const exp = Number(auth.expiresAt || localStorage.getItem('mile_token_exp') || 0);
    if (!exp) return;
    const remaining = exp - Date.now();
    if (remaining <= 0) {
      logout('Your 24-hour session expired. Please sign in again.');
      return;
    }
    const timer = setTimeout(() => {
      logout('Your 24-hour session expired. Please sign in again.');
    }, remaining);
    return () => clearTimeout(timer);
  }, [auth?.token, auth?.expiresAt]);
  let page =
    route === 'home' ? (
      <Home nav={nav} />
    ) : route === 'login' ? (
      <Login nav={nav} onAuth={onAuth} />
    ) : route === 'signup' ? (
      <Signup nav={nav} onAuth={onAuth} />
    ) : route === 'templates' ? (
      <Templates
        nav={nav}
        plan={plan}
        access={access}
        auth={auth}
        useTemplate={
          auth
            ? useTemplate
            : t => {
                setSelected(t);
                nav('signup');
              }
        }
        onSelectAndPay={
          auth
            ? tpl => {
                saveTemplate(tpl.id, { chosenPlan: tpl.plan });
                choosePlan(tpl.plan);
                setTemplate(tpl.id);
                setSelected(tpl);
                setDash('billing & plan');
                nav('dashboard');
                notify(`${tpl.name} selected — complete payment to activate.`);
              }
            : undefined
        }
        selected={selected}
        setSelected={setSelected}
      />
    ) : route === 'pricing' ? (
      <Pricing plan={plan} setPlan={setPlan} nav={nav} />
    ) : route === 'verify-email' ||
      ((route === 'onboarding' || route === 'dashboard') &&
        auth?.user &&
        auth.user.role !== 'admin' &&
        !auth.user.emailVerified) ? (
      auth ? (
        <VerifyEmail
          auth={auth}
          notify={notify}
          logout={logout}
          nav={nav}
          onVerified={() =>
            setAuth(a =>
              a ? { ...a, user: { ...a.user, emailVerified: true } } : a
            )
          }
        />
      ) : (
        <Signup nav={nav} onAuth={onAuth} />
      )
    ) : route === 'onboarding' ? (
      auth ? (
        <Onboarding
          step={step}
          setStep={setStep}
          nav={x => nav(x === 'dashboard' && !auth ? 'signup' : x)}
          plan={chosenPlan}
          setPlan={choosePlan}
          access={access}
          useTemplate={useTemplate}
          template={template}
          auth={auth}
          setBusiness={setBusiness}
          notify={notify}
        />
      ) : (
        <Signup nav={nav} onAuth={onAuth} />
      )
    ) : route === 'dashboard' ? (
      !authReady ? (
        <main className="success">
          <p>Loading your workspace…</p>
        </main>
      ) : auth ? (
        <Dashboard
          tab={dash}
          setTab={setDash}
          nav={nav}
          orders={orders}
          setOrders={setOrders}
          plan={plan}
          template={template}
          notify={notify}
          auth={auth}
          logout={logout}
          access={access}
          useTemplate={useTemplate}
          setBusiness={setBusiness}
          setSelected={setSelected}
        />
      ) : (
        <Login nav={nav} onAuth={onAuth} />
      )
    ) : route === 'demo' ? (
      selected ? (
        <NewStorefront
          cart={cart}
          add={add}
          setCart={setCart}
          nav={nav}
          setOrders={setOrders}
          notify={notify}
          slug='demo'
          isOwner={false}
          token={null}
          demo={demoData(selected)}
          onUseDesign={() =>
            auth ? (useTemplate(selected), nav('dashboard')) : nav('signup')
          }
        />
      ) : (
        <Templates
          nav={nav}
          plan={plan}
          access={access}
          useTemplate={
          auth
            ? useTemplate
            : t => {
                setSelected(t);
                nav('signup');
              }
        }
          selected={selected}
          setSelected={setSelected}
        />
      )
    ) : route === 'domain-error' ? (
      <main className='mile-store'>
        <section className='mile-empty'>
          <small>{customHostDomain}</small>
          <h1>Storefront not found</h1>
          <p>{hostDomainError || 'No active AMF store is connected to this domain yet.'}</p>
          <button
            type='button'
            className='mile-primary'
            style={{ marginTop: 14 }}
            onClick={() => nav('home')}
          >
            Go to AMF for Business
          </button>
        </section>
      </main>
    ) : route === 'public-store' ? (
      <NewStorefront
        cart={cart}
        add={add}
        setCart={setCart}
        nav={nav}
        setOrders={setOrders}
        notify={notify}
        slug={publicSlug}
        customHostDomain={customHostDomain}
        isOwner={!!auth}
        token={auth?.token}
      />
    ) : route === 'platform-admin' ? (
      <PlatformAdmin
        auth={auth}
        nav={nav}
        onAuth={onAuth}
        logout={logout}
        onPricingUpdated={nextPlans => {
          syncPlanPricing(nextPlans);
          setPricingVersion(v => v + 1);
        }}
      />
    ) : route === 'store' ? (
      <StoreLive
        cart={cart}
        add={add}
        setCart={setCart}
        nav={nav}
        setOrders={setOrders}
        notify={notify}
        template={template}
        slug={auth?.business?.slug || ''}
        isOwner={!!auth}
        token={auth?.token}
        previewDesign={!auth ? selected : null}
      />
    ) : (
      <Static route={route} nav={nav} />
    );
  return (
    <>
      {![
        'dashboard',
        'login',
        'signup',
        'verify-email',
        'onboarding',
        'platform-admin',
        'public-store',
        'domain-error',
        'templates',
      ].includes(route) && (
        <Header
          nav={nav}
          cart={cart}
          auth={auth}
          logout={logout}
          authReady={authReady}
        />
      )}{' '}
      {page}
      {['home', 'templates', 'pricing', 'features', 'about', 'contact'].includes(
        route
      ) && (
        <ChatButtons
          whatsapp={MILE_SUPPORT.whatsapp}
          telegram={MILE_SUPPORT.telegram}
          message='Hello AMF for Business, I have a question about building my store.'
        />
      )}
      {[
        'home',
        'templates',
        'pricing',
        'features',
        'about',
        'contact',
        'login',
        'signup',
        'verify-email',
        'onboarding',
        'dashboard',
      ].includes(route) && (
        <FaqBot
          route={route}
          auth={auth}
          storeSlug={auth?.business?.slug || ''}
          notify={notify}
        />
      )}
      <style>{homeCss + siteCss + libCss + dashCss}</style>
      {toast && <div className="toast">✓ {toast}</div>}
    </>
  );
}
function StoreLive({
  cart,
  add,
  setCart,
  nav,
  setOrders,
  notify,
  template,
  slug = '',
  isOwner = false,
  token = null,
  previewDesign = null,
}) {
  return (
    <NewStorefront
      cart={cart}
      add={add}
      setCart={setCart}
      nav={nav}
      setOrders={setOrders}
      notify={notify}
      template={template}
      slug={slug}
      isOwner={isOwner}
      token={token}
      previewDesign={previewDesign}
    />
  );
}
if (window.location.search.includes('selftest=1')) {
  const token = localStorage.getItem('mile_token') || '';
  const paths = [
    'api/_healthcheck',
    'api/_selftest',
    'api/auth/me',
    'api/dashboard',
    'api/orders',
    'api/products',
  ];
  const box = document.createElement('pre');
  box.style.cssText =
    'position:fixed;inset:0;z-index:100000;margin:0;overflow:auto;background:#fff;color:#111;padding:20px;white-space:pre-wrap;font:13px/1.5 monospace';
  box.textContent =
    'AMF self-test running...\nSigned-in token present: ' +
    Boolean(token) +
    '\n';
  document.body.appendChild(box);
  (async () => {
    for (const path of paths) {
      try {
        const response = await fetch(path, {
          headers: token ? { authorization: 'Bearer ' + token } : {},
        });
        const text = await response.text();
        box.textContent +=
          '\n' +
          path +
          ' -> HTTP ' +
          response.status +
          ' ' +
          (response.headers.get('content-type') || '') +
          '\n' +
          text.slice(0, 600) +
          '\n';
      } catch (e) {
        box.textContent += '\n' + path + ' -> network error: ' + e.message + '\n';
      }
    }
    box.textContent += '\nDone. Take a screenshot of this page and send it.';
  })();
}
export default APIApp;
