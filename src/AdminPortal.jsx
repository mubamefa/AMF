import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  CreditCard,
  Globe,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Mail,
  Menu,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Trash2,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import './AdminPortal.css';

const AMF_ROOT_HOST = 'amfforbusiness.ng';
const money = n => '₦' + Number(n || 0).toLocaleString('en-NG');
const storeLink = (slug, customDomain = '') => {
  const dom = String(customDomain || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '');
  if (dom) return `https://${dom}`;
  const h = window.location.hostname.toLowerCase().replace(/^www\./, '').split(':')[0];
  if (h === AMF_ROOT_HOST || h.endsWith('.' + AMF_ROOT_HOST)) {
    return `https://${slug}.${AMF_ROOT_HOST}`;
  }
  return `${window.location.origin}${window.location.pathname}?store=${slug}`;
};

const apiRequest = async (method, path, token, body) => {
  const response = await fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const out = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(out.error || `Request failed (${response.status})`);
  }
  return out;
};

const fmtDate = value =>
  value
    ? new Date(value).toLocaleDateString('en-NG', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—';

const NAV_GROUPS = [
  {
    label: 'Core',
    items: [{ id: 'overview', label: 'Overview', icon: LayoutDashboard }],
  },
  {
    label: 'Merchants & Sites',
    items: [
      { id: 'active-websites', label: 'All active websites', icon: Globe },
      { id: 'expired-websites', label: 'Expired websites', icon: ShieldAlert },
      { id: 'merchants', label: 'Merchant management', icon: Users },
    ],
  },
  {
    label: 'Revenue & Plans',
    items: [
      { id: 'pricing', label: 'Subscriptions & pricing', icon: SlidersHorizontal },
      { id: 'expired-subs', label: 'Expired subscriptions', icon: Clock3 },
      { id: 'payments', label: 'Payments & finance', icon: Wallet },
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'analytics', label: 'Analytics & reports', icon: BarChart3 },
      { id: 'domains', label: 'Domains & Reseller', icon: Store },
      { id: 'emails', label: 'Email centre', icon: Mail },
      { id: 'tickets', label: 'Support tickets', icon: LifeBuoy },
      { id: 'reset', label: 'Platform reset', icon: Trash2 },
    ],
  },
];

const TAB_META = {
  overview: {
    title: 'AMF Control Room',
    subtitle: 'Monitor active websites, signups, subscriptions, revenue, and merchant operations.',
  },
  'active-websites': {
    title: 'All Active Websites',
    subtitle: 'Live storefronts currently published and accessible to shoppers across AMF.',
  },
  'expired-websites': {
    title: 'Expired Websites',
    subtitle: 'Offline or released storefronts whose subscription cycle has expired.',
  },
  merchants: {
    title: 'Merchant Management',
    subtitle: 'Search merchants, inspect live stores, manage subscription access, or suspend accounts.',
  },
  pricing: {
    title: 'Subscription & Pricing Management',
    subtitle: 'Adjust monthly platform plan prices live across Starter, Business, and Pro.',
  },
  'expired-subs': {
    title: 'Expired Subscriptions',
    subtitle: 'Merchants with expired or unpaid billing cycles ready for renewal or follow-up.',
  },
  payments: {
    title: 'Payment & Financial Management',
    subtitle: 'Verify Flutterwave configuration, approve manual bank transfers, and inspect the revenue ledger.',
  },
  analytics: {
    title: 'Analytics & Reports',
    subtitle: '14-day signup & revenue trends, GMV, store traffic, and channel performance.',
  },
  domains: {
    title: 'WhoGoHost Reseller & Custom Domains',
    subtitle: 'Configure your WhoGoHost Reseller API, domain extension pricing, and provision merchant domain orders.',
  },
  emails: {
    title: 'Platform Email Centre',
    subtitle: 'Audit transactional notifications sent to merchants and customers via Brevo.',
  },
  tickets: {
    title: 'Support Tickets',
    subtitle: 'Review visitor and merchant issues submitted from the site-wide FAQ Bot and reply by email.',
  },
  reset: {
    title: 'Platform Reset',
    subtitle: 'Permanently wipe local test registrations, stores, orders, and domain requests.',
  },
};

function AdminModal({ title, close, children }) {
  return (
    <div className='adm-modal-back' onClick={close}>
      <div className='adm-modal' onClick={e => e.stopPropagation()}>
        <div className='adm-modal-head'>
          <h3>{title}</h3>
          <button type='button' className='adm-icon-btn' onClick={close} aria-label='Close modal'>
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function AdminLoginScreen({ auth, nav, onAuth, logout, api, withPw }) {
  const [adminKey, setAdminKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [emailMode, setEmailMode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loginWithKey = async e => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (auth?.token) {
        await apiRequest('POST', '/api/admin/claim', auth.token, { adminKey });
        onAuth({ ...auth, user: { ...auth.user, role: 'admin' } });
      } else {
        const out = await apiRequest('POST', '/api/admin/key-login', '', { adminKey });
        onAuth(out);
      }
    } catch (err) {
      setError(err.message || 'Unable to sign in with that admin key.');
    } finally {
      setBusy(false);
    }
  };

  const loginWithEmail = async e => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const out = await api.post('/api/auth/login', withPw({ email, password }));
      onAuth(out.data);
    } catch (err) {
      setError(err?.response?.data?.error || err.message || 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className='amf-adm'>
      <div className='adm-login'>
        <div className='adm-login-art'>
          <div className='adm-logo adm-logo-light'>
            amf<span>.</span> <small style={{ fontSize: 12, fontWeight: 700, opacity: 0.78 }}>CONTROL ROOM</small>
          </div>

          <div className='adm-art-orb'>
            <span>
              <ShieldCheck size={34} />
            </span>
          </div>

          <div style={{ position: 'relative', display: 'grid', gap: 10, maxWidth: 380 }}>
            <h2 style={{ margin: 0, font: '700 28px/1.15 Manrope, sans-serif', letterSpacing: '-0.7px' }}>
              Platform command & revenue operations
            </h2>
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55, color: 'rgba(255,255,255,0.82)' }}>
              Approve manual bank transfers, adjust plan pricing in real time, monitor active storefronts,
              and manage merchant subscriptions from one unified console.
            </p>
          </div>
        </div>

        <div className='adm-login-panel'>
          <div className='adm-login-card'>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div className='adm-logo'>
                amf<span>.</span>
                <span className='adm-role-pill'>ADMIN</span>
              </div>
              <button type='button' className='adm-btn-link' onClick={() => nav('home')}>
                <ArrowLeft size={14} /> Back to AMF
              </button>
            </div>

            {!emailMode ? (
              <form onSubmit={loginWithKey} style={{ display: 'grid', gap: 16 }}>
                <div>
                  <h1>Access Control Room</h1>
                  <p style={{ marginTop: 6 }}>
                    {auth
                      ? `Signed in as ${auth.user?.email}. Enter the platform admin key to unlock administrator access.`
                      : 'Enter your private AMF platform access key to open the Control Room dashboard.'}
                  </p>
                </div>

                {error && <p className='adm-error'>{error}</p>}

                <label className='adm-field'>
                  Platform admin key
                  <div className='adm-key-wrap'>
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={adminKey}
                      onChange={e => setAdminKey(e.target.value)}
                      placeholder='Enter private admin key'
                      required
                    />
                    <button type='button' onClick={() => setShowKey(s => !s)}>
                      {showKey ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </label>

                <button className='adm-btn-primary' disabled={busy}>
                  <KeyRound size={15} />
                  {busy ? 'Verifying key…' : 'Access dashboard'}
                  <ArrowRight size={15} />
                </button>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  {auth ? (
                    <button type='button' className='adm-btn-link' onClick={logout}>
                      Sign out of {auth.user?.email}
                    </button>
                  ) : (
                    <button type='button' className='adm-btn-link' onClick={() => { setError(''); setEmailMode(true); }}>
                      Sign in with merchant email instead
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <form onSubmit={loginWithEmail} style={{ display: 'grid', gap: 15 }}>
                <div>
                  <h1>Account sign in</h1>
                  <p style={{ marginTop: 6 }}>Sign in with an existing AMF account, then verify your admin key.</p>
                </div>

                {error && <p className='adm-error'>{error}</p>}

                <label className='adm-field'>
                  Email address
                  <input
                    className='adm-input'
                    type='email'
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder='you@business.ng'
                    required
                  />
                </label>

                <label className='adm-field'>
                  Password
                  <input
                    className='adm-input'
                    type='password'
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder='Password'
                    required
                  />
                </label>

                <button className='adm-btn-primary' disabled={busy}>
                  {busy ? 'Signing in…' : 'Continue'}
                  <ArrowRight size={15} />
                </button>

                <button type='button' className='adm-btn-link' onClick={() => { setError(''); setEmailMode(false); }}>
                  <ArrowLeft size={14} /> Use admin key directly
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminPortal({ auth, nav, onAuth, logout, onPricingUpdated, api, withPw, syncPlanPricing }) {
  const [tab, setTab] = useState('overview');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [mobileMenu, setMobileMenu] = useState(false);

  const [data, setData] = useState(null);
  const [pay, setPay] = useState(null);
  const [domains, setDomains] = useState([]);
  const [domainOrders, setDomainOrders] = useState([]);
  const [wghForm, setWghForm] = useState({
    apiUrl: 'https://www.whogohost.com/host/modules/addons/DomainsReseller/api/index.php',
    email: '',
    apiKey: '',
    apiKeySet: false,
    apiKeyHint: '',
    ns1: 'ns1.whogohost.com',
    ns2: 'ns2.whogohost.com',
    sandbox: true,
    dnsCname: 'amfforbusiness.ng',
    dnsIp: '',
  });
  const [wghTlds, setWghTlds] = useState([]);
  const [savingWgh, setSavingWgh] = useState(false);
  const [testingWgh, setTestingWgh] = useState(false);
  const [cfStatus, setCfStatus] = useState({ configured: false, workerName: 'amf-domain-proxy', originHost: '' });
  const [settingUpCf, setSettingUpCf] = useState(false);
  const [manualPayments, setManualPayments] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [ticketFilter, setTicketFilter] = useState('All');
  const [ticketReplyMap, setTicketReplyMap] = useState({});
  const [emails, setEmails] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');

  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const [priceForm, setPriceForm] = useState({ Starter: 15000, Business: 25000, Pro: 50000 });
  const [savingPrice, setSavingPrice] = useState(false);

  const [subEditRow, setSubEditRow] = useState(null);
  const [subEditPlan, setSubEditPlan] = useState('Starter');
  const [subEditMonths, setSubEditMonths] = useState(6);

  const [previewEmail, setPreviewEmail] = useState(null);
  const [promoForm, setPromoForm] = useState({
    subject: '',
    headline: '',
    badge: 'SPECIAL OFFER',
    audience: 'all',
    message: '',
    ctaLabel: 'Open AMF for Business',
    ctaUrl: '',
  });
  const [sendingPromo, setSendingPromo] = useState(false);
  const [reasonModal, setReasonModal] = useState(null);
  const [reasonInput, setReasonInput] = useState('');

  const [resetText, setResetText] = useState('');
  const [resetNote, setResetNote] = useState('');

  const token = auth?.token || '';

  const loadOverview = () =>
    apiRequest('GET', '/api/admin/overview', token).then(d => {
      setData(d);
      if (d.plans) {
        setPriceForm({
          Starter: d.plans.Starter || 15000,
          Business: d.plans.Business || 25000,
          Pro: d.plans.Pro || 50000,
        });
        syncPlanPricing?.(d.plans);
      }
      return d;
    });

  const loadDomains = () =>
    apiRequest('GET', '/api/admin/domains', token)
      .then(d => setDomains(d.requests || []))
      .catch(() => {});

  const loadWhoGoHost = () =>
    apiRequest('GET', '/api/admin/whogohost', token)
      .then(d => {
        if (d.config) {
          setWghForm({
            apiUrl: d.config.apiUrl || 'https://www.whogohost.com/host/modules/addons/DomainsReseller/api/index.php',
            email: d.config.email || '',
            apiKey: '',
            apiKeySet: Boolean(d.config.apiKeySet),
            apiKeyHint: d.config.apiKeyHint || '',
            ns1: d.config.nameservers?.[0] || 'ns1.whogohost.com',
            ns2: d.config.nameservers?.[1] || 'ns2.whogohost.com',
            sandbox: Boolean(d.config.sandbox),
            dnsCname: d.config.dnsCname || 'amfforbusiness.ng',
            dnsIp: d.config.dnsIp || '',
          });
        }
        if (d.cloudflare) setCfStatus(d.cloudflare);
        if (Array.isArray(d.tlds)) setWghTlds(d.tlds);
        if (Array.isArray(d.orders)) setDomainOrders(d.orders);
      })
      .catch(() => {});

  const loadManualPayments = () =>
    apiRequest('GET', '/api/admin/manual-payments', token)
      .then(d => setManualPayments(d.payments || []))
      .catch(() => {});

  const loadEmails = () =>
    apiRequest('GET', '/api/admin/emails', token)
      .then(d => setEmails(d.emails || []))
      .catch(() => {});

  const loadTickets = () =>
    apiRequest('GET', '/api/admin/support-tickets', token)
      .then(d => setTickets(Array.isArray(d.tickets) ? d.tickets : []))
      .catch(() => {});

  const loadPayStatus = () =>
    apiRequest('GET', '/api/admin/payments-status', token)
      .then(setPay)
      .catch(() => {});

  const refreshAll = async () => {
    if (!token || auth?.user?.role !== 'admin') return;
    setLoading(true);
    setError('');
    try {
      await Promise.all([
        loadOverview(),
        loadPayStatus(),
        loadDomains(),
        loadWhoGoHost(),
        loadManualPayments(),
        loadEmails(),
        loadTickets(),
      ]);
    } catch (e) {
      setError(e.message || 'Unable to load admin overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (auth?.user?.role === 'admin' && token) {
      refreshAll();
    }
  }, [auth?.user?.role, token]);

  const filteredNavGroups = useMemo(() => {
    const term = sidebarSearch.trim().toLowerCase();
    if (!term) return NAV_GROUPS;
    return NAV_GROUPS.map(g => ({
      ...g,
      items: g.items.filter(item => item.label.toLowerCase().includes(term)),
    })).filter(g => g.items.length > 0);
  }, [sidebarSearch]);

  if (auth?.user?.role !== 'admin') {
    return (
      <AdminLoginScreen
        auth={auth}
        nav={nav}
        onAuth={onAuth}
        logout={logout}
        api={api}
        withPw={withPw}
      />
    );
  }

  const allRows = data?.rows || [];
  const activeWebsites = allRows.filter(r => r.live);
  const expiredWebsites = allRows.filter(r => r.status === 'Expired' || r.released);
  const expiredSubscriptions = allRows.filter(
    r => r.status === 'Expired' || r.status === 'Unpaid' || r.released
  );
  const filteredMerchants = allRows.filter(row => {
    const matchesStatus = statusFilter === 'All' || row.status === statusFilter;
    const term = q.trim().toLowerCase();
    const matchesQ =
      !term ||
      [row.name, row.slug, row.ownerEmail, row.ownerName, row.plan]
        .join(' ')
        .toLowerCase()
        .includes(term);
    return matchesStatus && matchesQ;
  });

  const stats = data?.stats || {};
  const series14 = data?.analytics?.series14 || [];
  const topStores = data?.analytics?.topStores || [];
  const paymentsLedger = data?.payments || [];
  const maxRev14 = Math.max(1, ...series14.map(s => Number(s.revenue || 0)));
  const maxSig14 = Math.max(1, ...series14.map(s => Number(s.signups || 0)));
  const pendingManualCount = manualPayments.filter(p => p.status === 'pending_review').length;
  const pendingDomainsCount =
    domains.filter(d => ['pending', 'requested'].includes(d.status)).length +
    domainOrders.filter(o => ['pending_review', 'paid_pending_registrar'].includes(o.status)).length;

  const openPlanEditor = row => {
    setSubEditRow(row);
    setSubEditPlan(row.plan || 'Starter');
    setSubEditMonths(6);
  };

  const applySubUpdate = async action => {
    if (!subEditRow) return;
    setBusyId(subEditRow.id);
    setError('');
    setNotice('');
    try {
      await apiRequest('POST', `/api/admin/stores/${subEditRow.id}/subscription`, token, {
        action,
        plan: subEditPlan,
        months: Number(subEditMonths),
      });
      setNotice(
        action === 'expire'
          ? `${subEditRow.name} subscription marked expired.`
          : `${subEditRow.name} updated to ${subEditPlan} (+${subEditMonths} months).`
      );
      setSubEditRow(null);
      await Promise.all([loadOverview(), loadEmails()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  const toggleSuspend = async (row, reason = '') => {
    setBusyId(row.id);
    setError('');
    setNotice('');
    try {
      await apiRequest('POST', `/api/admin/stores/${row.id}/pause`, token, {
        paused: !row.paused,
        reason,
      });
      setNotice(row.paused ? `${row.name} reactivated.` : `${row.name} suspended and notified.`);
      setReasonModal(null);
      setReasonInput('');
      await Promise.all([loadOverview(), loadEmails()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleManualDecision = async (row, decision, reason = '') => {
    setBusyId(row.id);
    setError('');
    setNotice('');
    try {
      await apiRequest('POST', `/api/admin/manual-payments/${row.id}/decision`, token, {
        decision,
        reason,
      });
      setNotice(
        decision === 'approve'
          ? `Approved manual transfer for ${row.businessName || 'merchant'} and activated store.`
          : `Rejected manual transfer for ${row.businessName || 'merchant'}.`
      );
      setReasonModal(null);
      setReasonInput('');
      await Promise.all([loadManualPayments(), loadOverview(), loadEmails()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  const decideDomain = async (row, status) => {
    setBusyId(row.id);
    setError('');
    try {
      await apiRequest('POST', `/api/admin/domains/${row.id}/status`, token, { status });
      setNotice(`Domain ${row.domain} marked ${status}.`);
      await loadDomains();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  const saveWhoGoHost = async e => {
    e.preventDefault();
    setSavingWgh(true);
    setError('');
    setNotice('');
    try {
      const out = await apiRequest('PUT', '/api/admin/whogohost', token, {
        apiUrl: wghForm.apiUrl,
        email: wghForm.email,
        ...(wghForm.apiKey.trim() ? { apiKey: wghForm.apiKey.trim() } : {}),
        ns1: wghForm.ns1,
        ns2: wghForm.ns2,
        sandbox: Boolean(wghForm.sandbox),
        dnsCname: wghForm.dnsCname,
        dnsIp: wghForm.dnsIp,
        tlds: wghTlds,
      });
      if (out.tlds) setWghTlds(out.tlds);
      setWghForm(f => ({
        ...f,
        apiKey: '',
        apiKeySet: Boolean(out.config?.apiKeySet),
        apiKeyHint: out.config?.apiKeyHint || f.apiKeyHint,
      }));
      setNotice('WhoGoHost Reseller configuration and TLD prices saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingWgh(false);
    }
  };

  const testWhoGoHost = async () => {
    setTestingWgh(true);
    setError('');
    setNotice('');
    try {
      const out = await apiRequest('POST', '/api/admin/whogohost/test', token, {
        apiUrl: wghForm.apiUrl,
        email: wghForm.email,
        ...(wghForm.apiKey.trim() ? { apiKey: wghForm.apiKey.trim() } : {}),
      });
      setNotice(
        `WhoGoHost Reseller API connected (${out.checkedCount ?? 1} lookup verified).`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setTestingWgh(false);
    }
  };

  const setupCloudflareWorker = async () => {
    setSettingUpCf(true);
    setError('');
    setNotice('');
    try {
      const out = await apiRequest('POST', '/api/admin/cloudflare/setup', token, {});
      setNotice(
        `Cloudflare Worker "${out.workerName}" is deployed & ready (proxying to ${out.originHost}).`
      );
      await loadWhoGoHost();
    } catch (err) {
      setError(err.message);
    } finally {
      setSettingUpCf(false);
    }
  };

  const approveStore = async row => {
    setBusyId(row.id);
    setError('');
    setNotice('');
    try {
      await apiRequest('POST', `/api/admin/stores/${row.id}/approve`, token);
      setNotice(`Store ${row.name} approved and merchant notified.`);
      await Promise.all([loadOverview(), loadEmails()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  const sendPromotionalCampaign = async e => {
    e.preventDefault();
    setSendingPromo(true);
    setError('');
    setNotice('');
    try {
      const out = await apiRequest('POST', '/api/admin/promotional-email', token, promoForm);
      setNotice(`Promotional email sent to ${out.count || 0} merchant(s).`);
      setPromoForm(p => ({ ...p, subject: '', headline: '', message: '' }));
      await loadEmails();
    } catch (err) {
      setError(err.message);
    } finally {
      setSendingPromo(false);
    }
  };

  const handleDomainOrderAction = async (row, action, reason = '') => {
    setBusyId(row.id);
    setError('');
    setNotice('');
    try {
      const out = await apiRequest(
        'POST',
        `/api/admin/domain-orders/${row.id}/action`,
        token,
        { action, reason }
      );
      if (out.status === 'paid_pending_registrar' && out.error) {
        setError(`Registrar failed: ${out.error}`);
      } else {
        setNotice(
          action === 'reject'
            ? `Rejected domain transfer for ${row.domain}.`
            : action === 'renew'
              ? `Renewed ${row.domain} for 1 year.`
              : action === 'sync'
                ? `Synced DNS/Cloudflare & SSL routing for ${row.domain}.`
                : `Domain ${row.domain} provisioned & linked to ${row.businessName || row.slug}.`
        );
      }
      setReasonModal(null);
      setReasonInput('');
      await Promise.all([loadWhoGoHost(), loadOverview(), loadEmails()]);
    } catch (err) {
      setError(err.message);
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
      const out = await apiRequest('PUT', '/api/admin/pricing', token, {
        Starter: Number(priceForm.Starter),
        Business: Number(priceForm.Business),
        Pro: Number(priceForm.Pro),
      });
      syncPlanPricing?.(out.plans);
      onPricingUpdated?.(out.plans);
      setNotice('Subscription plan prices updated across the entire platform.');
      await Promise.all([loadOverview(), loadPayStatus()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingPrice(false);
    }
  };

  const countForNav = id => {
    if (id === 'active-websites') return stats.activeWebsites ?? activeWebsites.length;
    if (id === 'expired-websites') return stats.expiredWebsites ?? expiredWebsites.length;
    if (id === 'merchants') return stats.totalSignups ?? allRows.length;
    if (id === 'expired-subs') return stats.expiredSubscriptions ?? expiredSubscriptions.length;
    if (id === 'payments') return pendingManualCount || null;
    if (id === 'domains') return pendingDomainsCount || null;
    return null;
  };

  const activeMeta = TAB_META[tab] || TAB_META.overview;

  const chooseTab = nextTab => {
    setTab(nextTab);
    setMobileMenu(false);
  };

  return (
    <div className='amf-adm'>
      <div className='adm-shell'>
        {/* Sidebar */}
        <aside className={`adm-sidebar ${mobileMenu ? 'open' : ''}`}>
          <div className='adm-side-brand'>
            <div className='adm-logo'>
              amf<span>.</span>
              <span className='adm-role-pill'>ADMIN</span>
            </div>
            {mobileMenu && (
              <button
                type='button'
                className='adm-icon-btn'
                onClick={() => setMobileMenu(false)}
                aria-label='Close navigation'
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className='adm-workspace'>
            <div className='adm-ws-avatar'>AM</div>
            <div>
              <strong>AMF Platform</strong>
              <small>Owner workspace</small>
            </div>
            <ChevronDown size={15} color='#87938b' />
          </div>

          <label className='adm-side-search'>
            <Search size={14} />
            <input
              value={sidebarSearch}
              onChange={e => setSidebarSearch(e.target.value)}
              placeholder='Find anything...'
            />
          </label>

          <nav style={{ display: 'grid', gap: 12 }}>
            {filteredNavGroups.map(group => (
              <div key={group.label} className='adm-nav-group'>
                <div className='adm-nav-label'>{group.label}</div>
                {group.items.map(item => {
                  const Icon = item.icon;
                  const count = countForNav(item.id);
                  const isWarn =
                    (item.id === 'payments' && pendingManualCount > 0) ||
                    (item.id === 'expired-subs' && Number(count || 0) > 0);
                  return (
                    <button
                      key={item.id}
                      type='button'
                      className={`adm-nav-item ${tab === item.id ? 'active' : ''}`}
                      onClick={() => chooseTab(item.id)}
                    >
                      <Icon size={15} />
                      <span>{item.label}</span>
                      {count !== null && count !== undefined && (
                        <span className={`adm-nav-count ${isWarn ? 'warn' : ''}`}>{count}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className='adm-side-bottom'>
            <div className='adm-owner-chip'>
              <span className='adm-dot' />
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: 'block', fontSize: 12.5 }}>
                  {auth.user?.name || 'Platform Owner'}
                </strong>
                <small style={{ display: 'block', fontSize: 11, color: '#6f7c74', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {auth.user?.email || 'admin@amfforbusiness.ng'}
                </small>
              </div>
            </div>
            <button type='button' className='adm-btn-secondary' onClick={logout}>
              <LogOut size={14} /> Sign out
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <div className='adm-main'>
          <header className='adm-topbar'>
            <div className='adm-crumb'>
              <button
                type='button'
                className='adm-mobile-menu'
                onClick={() => setMobileMenu(true)}
                aria-label='Open menu'
              >
                <Menu size={16} />
              </button>
              <span>AMF</span>
              <ChevronRight size={14} />
              <strong>{activeMeta.title}</strong>
            </div>

            <div className='adm-top-actions'>
              <span className='adm-live-pill'>
                <span className='adm-dot' />
                Admin workspace
              </span>
              <button
                type='button'
                className='adm-icon-btn'
                title={
                  pendingManualCount
                    ? `${pendingManualCount} manual payment(s) waiting for review`
                    : 'View email & payment alerts'
                }
                onClick={() => chooseTab(pendingManualCount ? 'payments' : 'emails')}
              >
                <Bell size={15} />
                {(pendingManualCount > 0 || pendingDomainsCount > 0) && (
                  <span className='adm-bell-badge' />
                )}
              </button>
              <button type='button' className='adm-btn-secondary' onClick={() => nav('home')}>
                <ArrowLeft size={14} /> Main site
              </button>
              <div className='adm-avatar' title={auth.user?.email || 'Platform Owner'}>
                PO
              </div>
            </div>
          </header>

          <main className='adm-content'>
            {/* Page Header */}
            <div className='adm-page-head'>
              <div>
                <div className='adm-eyebrow'>AMF CONTROL ROOM</div>
                <h1>{activeMeta.title}</h1>
                <p>{activeMeta.subtitle}</p>
              </div>
              <div className='adm-head-actions'>
                <span className='adm-live-pill'>
                  <span className='adm-dot' />
                  {pay?.configured
                    ? `FLUTTERWAVE ${String(pay.mode || 'LIVE').toUpperCase()} ACTIVE`
                    : 'PLATFORM LINK ACTIVE'}
                </span>
                <button
                  type='button'
                  className='adm-btn-secondary'
                  onClick={refreshAll}
                  disabled={loading}
                >
                  <RefreshCw size={14} />
                  {loading ? 'Syncing…' : 'Refresh data'}
                </button>
              </div>
            </div>

            {error && <p className='adm-error'>{error}</p>}
            {notice && (
              <div className='adm-notice'>
                <span>{notice}</span>
                <button
                  type='button'
                  className='adm-btn-link'
                  onClick={() => setNotice('')}
                  style={{ color: '#10462f' }}
                >
                  Dismiss
                </button>
              </div>
            )}

            {pendingManualCount > 0 && tab !== 'payments' && (
              <div className='adm-warn-banner'>
                <span>
                  {pendingManualCount} manual bank transfer{pendingManualCount > 1 ? 's' : ''} awaiting
                  verification before merchant stores can go live.
                </span>
                <button
                  type='button'
                  className='adm-btn-primary'
                  onClick={() => chooseTab('payments')}
                >
                  Review bank transfers <ArrowRight size={14} />
                </button>
              </div>
            )}

            {/* Top 5 KPI Cards (All 5 required headline metrics always one click away) */}
            <section className='adm-stats'>
              <button
                type='button'
                className='adm-stat'
                onClick={() => chooseTab('active-websites')}
              >
                <div className='adm-stat-top'>
                  <span className='adm-stat-label'>All active websites</span>
                  <span className='adm-stat-icon c0'>
                    <Globe size={16} />
                  </span>
                </div>
                <strong>{stats.activeWebsites ?? activeWebsites.length}</strong>
                <small>Live published merchant stores</small>
              </button>

              <button
                type='button'
                className='adm-stat'
                onClick={() => chooseTab('merchants')}
              >
                <div className='adm-stat-top'>
                  <span className='adm-stat-label'>Total signups</span>
                  <span className='adm-stat-icon c1'>
                    <Users size={16} />
                  </span>
                </div>
                <strong>{stats.totalSignups ?? allRows.length}</strong>
                <small>Registered merchant accounts</small>
              </button>

              <button
                type='button'
                className='adm-stat'
                onClick={() => chooseTab('expired-websites')}
              >
                <div className='adm-stat-top'>
                  <span className='adm-stat-label'>Expired websites</span>
                  <span className='adm-stat-icon c2'>
                    <ShieldAlert size={16} />
                  </span>
                </div>
                <strong>{stats.expiredWebsites ?? expiredWebsites.length}</strong>
                <small>Offline or released domains</small>
              </button>

              <button
                type='button'
                className='adm-stat'
                onClick={() => chooseTab('payments')}
              >
                <div className='adm-stat-top'>
                  <span className='adm-stat-label'>Platform revenue</span>
                  <span className='adm-stat-icon c3'>
                    <Wallet size={16} />
                  </span>
                </div>
                <strong>{money(stats.revenue)}</strong>
                <small>{money(stats.revenue30d)} in last 30 days</small>
              </button>

              <button
                type='button'
                className='adm-stat'
                onClick={() => chooseTab('expired-subs')}
              >
                <div className='adm-stat-top'>
                  <span className='adm-stat-label'>Expired subscriptions</span>
                  <span className='adm-stat-icon c4'>
                    <Clock3 size={16} />
                  </span>
                </div>
                <strong>{stats.expiredSubscriptions ?? expiredSubscriptions.length}</strong>
                <small>Overdue or unpaid cycles</small>
              </button>
            </section>

            {/* OVERVIEW */}
            {tab === 'overview' && (
              <>
                <div className='adm-overview-grid'>
                  <div className='adm-panel'>
                    <div className='adm-panel-head'>
                      <div>
                        <h2 className='adm-panel-title'>14-day subscription revenue</h2>
                        <p className='adm-panel-sub'>
                          Daily confirmed platform subscription collections across Flutterwave & manual bank transfers
                        </p>
                      </div>
                      <button
                        type='button'
                        className='adm-btn-secondary'
                        onClick={() => chooseTab('analytics')}
                      >
                        Full analytics <ArrowUpRight size={14} />
                      </button>
                    </div>
                    <div className='adm-bars-wrap'>
                      {series14.map(day => (
                        <div
                          key={day.date}
                          className='adm-bar-col'
                          title={`${day.date}: ${money(day.revenue)} · ${day.signups} signup(s)`}
                        >
                          <div
                            className='adm-bar'
                            style={{
                              height: `${Math.max(5, Math.round((Number(day.revenue || 0) / maxRev14) * 100))}%`,
                            }}
                          />
                          <span className='adm-bar-date'>{String(day.date || '').slice(5)}</span>
                        </div>
                      ))}
                    </div>
                    <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 12, color: '#6f7c74' }}>
                      <span>
                        Platform visits: <strong style={{ color: '#17211c' }}>{Number(stats.totalVisits || 0).toLocaleString()}</strong>
                      </span>
                      <span>
                        Merchant orders: <strong style={{ color: '#17211c' }}>{Number(stats.totalMerchantOrders || 0).toLocaleString()}</strong>
                      </span>
                      <span>
                        Merchant GMV: <strong style={{ color: '#17211c' }}>{money(stats.totalMerchantGmv)}</strong>
                      </span>
                    </div>
                  </div>

                  <div className='adm-panel'>
                    <div className='adm-panel-head'>
                      <div>
                        <h2 className='adm-panel-title'>Revenue & plan snapshot</h2>
                        <p className='adm-panel-sub'>Current pricing & collected breakdown</p>
                      </div>
                      <button
                        type='button'
                        className='adm-btn-secondary'
                        onClick={() => chooseTab('pricing')}
                      >
                        Adjust prices
                      </button>
                    </div>
                    <div className='adm-metric-list'>
                      {Object.entries(stats.revenueByPlan || { Starter: 0, Business: 0, Pro: 0 }).map(
                        ([planName, total]) => (
                          <div key={planName} className='adm-metric-row'>
                            <div>
                              <div style={{ fontWeight: 700 }}>{planName} Plan</div>
                              <span className='adm-sub'>
                                {money(data?.plans?.[planName] || priceForm[planName])}/month base rate
                              </span>
                            </div>
                            <strong>{money(total)}</strong>
                          </div>
                        )
                      )}
                      {Object.entries(stats.revenueByMethod || {}).map(([method, total]) => (
                        <div key={method} className='adm-metric-row'>
                          <div>
                            <div style={{ fontWeight: 700, textTransform: 'capitalize' }}>
                              {method} channel
                            </div>
                            <span className='adm-sub'>Verified platform receipts</span>
                          </div>
                          <strong>{money(total)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Recent merchants table */}
                <div className='adm-table-panel'>
                  <div className='adm-table-toolbar'>
                    <div>
                      <h2 className='adm-panel-title'>Recent merchant registrations</h2>
                      <p className='adm-panel-sub'>Latest businesses signed up on AMF for Business</p>
                    </div>
                    <button
                      type='button'
                      className='adm-btn-secondary'
                      onClick={() => chooseTab('merchants')}
                    >
                      Manage all merchants <ArrowRight size={14} />
                    </button>
                  </div>
                  <div className='adm-table-scroll'>
                    <table>
                      <thead>
                        <tr>
                          <th>Business</th>
                          <th>Owner</th>
                          <th>Plan</th>
                          <th>Orders / Visits</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {allRows.slice(0, 8).map(row => (
                          <tr key={row.id}>
                            <td>
                              <strong>{row.name}</strong>
                              <span className='adm-sub'>
                                {row.live ? (
                                  <a
                                    className='adm-store-link'
                                    href={storeLink(row.slug, row.customDomain)}
                                    target='_blank'
                                    rel='noreferrer'
                                  >
                                    {row.customDomain || `${row.slug}.amfforbusiness.ng`} <ArrowUpRight size={12} />
                                  </a>
                                ) : (
                                  `${row.slug}.amfforbusiness.ng`
                                )}
                              </span>
                            </td>
                            <td>
                              {row.ownerName}
                              <span className='adm-sub'>{row.ownerEmail}</span>
                            </td>
                            <td>
                              <strong>{row.plan}</strong>
                              <span className='adm-sub'>
                                {row.expiresAt ? `Ends ${fmtDate(row.expiresAt)}` : 'Not active yet'}
                              </span>
                            </td>
                            <td>
                              {row.orders || 0} orders
                              <span className='adm-sub'>{row.visits || 0} visits</span>
                            </td>
                            <td>
                              <span className={`adm-badge ${row.status}`}>{row.status}</span>
                            </td>
                            <td>
                              <div className='adm-actions-row'>
                                <button
                                  type='button'
                                  className='adm-btn-secondary'
                                  onClick={() => openPlanEditor(row)}
                                >
                                  Manage plan
                                </button>
                                <button
                                  type='button'
                                  className={row.paused ? 'adm-btn-secondary' : 'adm-btn-danger'}
                                  disabled={busyId === row.id}
                                  onClick={() => {
                                    if (row.paused) toggleSuspend(row, '');
                                    else {
                                      setReasonInput('');
                                      setReasonModal({ type: 'suspend', row });
                                    }
                                  }}
                                >
                                  {row.paused ? 'Reactivate' : 'Suspend'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {!allRows.length && (
                          <tr>
                            <td colSpan={6} className='adm-empty'>
                              No merchants registered yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* ALL ACTIVE WEBSITES */}
            {tab === 'active-websites' && (
              <div className='adm-table-panel'>
                <div className='adm-table-toolbar'>
                  <div>
                    <h2 className='adm-panel-title'>All active websites ({activeWebsites.length})</h2>
                    <p className='adm-panel-sub'>
                      Published merchant storefronts currently live to shoppers
                    </p>
                  </div>
                </div>
                <div className='adm-table-scroll'>
                  <table>
                    <thead>
                      <tr>
                        <th>Website</th>
                        <th>Merchant</th>
                        <th>Plan & Expiry</th>
                        <th>Traffic / Orders</th>
                        <th>Revenue</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeWebsites.map(row => (
                        <tr key={row.id}>
                          <td>
                            <strong>{row.name}</strong>
                            <span className='adm-sub'>
                              <a
                                className='adm-store-link'
                                href={storeLink(row.slug, row.customDomain)}
                                target='_blank'
                                rel='noreferrer'
                              >
                                Open live website <ArrowUpRight size={12} />
                              </a>
                            </span>
                          </td>
                          <td>
                            {row.ownerName}
                            <span className='adm-sub'>{row.ownerEmail}</span>
                          </td>
                          <td>
                            <strong>{row.plan}</strong>
                            <span className='adm-sub'>
                              {row.months || 6}m · Expires {fmtDate(row.expiresAt)}
                            </span>
                          </td>
                          <td>
                            {row.visits || 0} visits
                            <span className='adm-sub'>{row.orders || 0} orders</span>
                          </td>
                          <td>{money(row.revenue)}</td>
                          <td>
                            <div className='adm-actions-row'>
                              <button
                                type='button'
                                className='adm-btn-secondary'
                                onClick={() => openPlanEditor(row)}
                              >
                                Extend / edit plan
                              </button>
                              <button
                                type='button'
                                className='adm-btn-danger'
                                disabled={busyId === row.id}
                                onClick={() => {
                                  setReasonInput('');
                                  setReasonModal({ type: 'suspend', row });
                                }}
                              >
                                Suspend
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {!activeWebsites.length && (
                        <tr>
                          <td colSpan={6} className='adm-empty'>
                            No active websites published yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* EXPIRED WEBSITES */}
            {tab === 'expired-websites' && (
              <div className='adm-table-panel'>
                <div className='adm-table-toolbar'>
                  <div>
                    <h2 className='adm-panel-title'>Expired websites ({expiredWebsites.length})</h2>
                    <p className='adm-panel-sub'>
                      Websites taken offline due to expired subscription cycles
                    </p>
                  </div>
                </div>
                <div className='adm-table-scroll'>
                  <table>
                    <thead>
                      <tr>
                        <th>Website</th>
                        <th>Owner</th>
                        <th>Previous plan</th>
                        <th>Expired date</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expiredWebsites.map(row => (
                        <tr key={row.id}>
                          <td>
                            <strong>{row.name}</strong>
                            <span className='adm-sub'>{row.slug}.amfforbusiness.ng</span>
                          </td>
                          <td>
                            {row.ownerName}
                            <span className='adm-sub'>{row.ownerEmail}</span>
                          </td>
                          <td>{row.plan}</td>
                          <td>{fmtDate(row.expiresAt)}</td>
                          <td>
                            <span className='adm-badge Expired'>
                              {row.released ? 'Domain released' : 'Expired'}
                            </span>
                          </td>
                          <td>
                            <button
                              type='button'
                              className='adm-btn-primary'
                              onClick={() => openPlanEditor(row)}
                            >
                              Reactivate & extend
                            </button>
                          </td>
                        </tr>
                      ))}
                      {!expiredWebsites.length && (
                        <tr>
                          <td colSpan={6} className='adm-empty'>
                            No expired websites right now.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* MERCHANT MANAGEMENT */}
            {tab === 'merchants' && (
              <div className='adm-table-panel'>
                <div className='adm-table-toolbar'>
                  <div className='adm-filter-pills'>
                    {['All', 'Active', 'Unpaid', 'Expired', 'Paused'].map(st => (
                      <button
                        key={st}
                        type='button'
                        className={`adm-pill ${statusFilter === st ? 'active' : ''}`}
                        onClick={() => setStatusFilter(st)}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                  <label className='adm-search-box'>
                    <Search size={14} color='#87938b' />
                    <input
                      value={q}
                      onChange={e => setQ(e.target.value)}
                      placeholder='Search business, slug, or owner email...'
                    />
                  </label>
                </div>

                <div className='adm-table-scroll'>
                  <table>
                    <thead>
                      <tr>
                        <th>Business</th>
                        <th>Merchant owner</th>
                        <th>Plan & billing</th>
                        <th>Store metrics</th>
                        <th>Status</th>
                        <th>Controls</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredMerchants.map(row => (
                        <tr key={row.id}>
                          <td>
                            <strong>{row.name}</strong>
                            <span className='adm-sub'>
                              {row.live ? (
                                <a
                                  className='adm-store-link'
                                  href={storeLink(row.slug, row.customDomain)}
                                  target='_blank'
                                  rel='noreferrer'
                                >
                                  {row.customDomain || `${row.slug}.amfforbusiness.ng`} <ArrowUpRight size={12} />
                                </a>
                              ) : (
                                `${row.slug}.amfforbusiness.ng`
                              )}
                            </span>
                          </td>
                          <td>
                            {row.ownerName}
                            <span className='adm-sub'>{row.ownerEmail}</span>
                          </td>
                          <td>
                            <strong>{row.plan}</strong>
                            <span className='adm-sub'>
                              {row.paid ? `${money(row.amount)} · ends ${fmtDate(row.expiresAt)}` : 'Unpaid'}
                            </span>
                          </td>
                          <td>
                            {row.orders || 0} orders · {row.visits || 0} visits
                            <span className='adm-sub'>GMV {money(row.revenue)}</span>
                          </td>
                          <td>
                            <span className={`adm-badge ${row.status}`}>{row.status}</span>
                          </td>
                          <td>
                            <div className='adm-actions-row'>
                              <button
                                type='button'
                                className='adm-btn-primary'
                                disabled={busyId === row.id}
                                onClick={() => approveStore(row)}
                              >
                                <CheckCircle2 size={13} /> Approve
                              </button>
                              <button
                                type='button'
                                className='adm-btn-secondary'
                                onClick={() => openPlanEditor(row)}
                              >
                                Manage plan
                              </button>
                              <button
                                type='button'
                                className={row.paused ? 'adm-btn-secondary' : 'adm-btn-danger'}
                                disabled={busyId === row.id}
                                onClick={() => {
                                  if (row.paused) toggleSuspend(row, '');
                                  else {
                                    setReasonInput('');
                                    setReasonModal({ type: 'suspend', row });
                                  }
                                }}
                              >
                                {busyId === row.id
                                  ? 'Updating…'
                                  : row.paused
                                    ? 'Reactivate'
                                    : 'Suspend'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {!filteredMerchants.length && (
                        <tr>
                          <td colSpan={6} className='adm-empty'>
                            No merchants match that filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SUBSCRIPTION & PRICING MANAGEMENT */}
            {tab === 'pricing' && (
              <>
                <form className='adm-panel' onSubmit={savePricing}>
                  <div className='adm-panel-head'>
                    <div>
                      <h2 className='adm-panel-title'>Platform subscription pricing</h2>
                      <p className='adm-panel-sub'>
                        Changes apply immediately to checkout, plan cards, and merchant upgrades across AMF.
                      </p>
                    </div>
                    <button type='submit' className='adm-btn-primary' disabled={savingPrice}>
                      {savingPrice ? 'Saving prices…' : 'Save plan prices'}
                    </button>
                  </div>

                  <div className='adm-grid-3'>
                    {['Starter', 'Business', 'Pro'].map(tier => {
                      const val = Number(priceForm[tier] || 0);
                      return (
                        <div
                          key={tier}
                          className={`adm-price-card ${tier === 'Business' ? 'featured' : ''}`}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ font: '700 17px Manrope, sans-serif' }}>{tier}</strong>
                            <span className='adm-badge Active'>
                              {tier === 'Starter'
                                ? 'Up to 3 pages'
                                : tier === 'Business'
                                  ? 'Up to 10 pages'
                                  : 'Unlimited pages'}
                            </span>
                          </div>
                          <label className='adm-field'>
                            Monthly price (₦)
                            <input
                              className='adm-input'
                              type='number'
                              min={500}
                              step={500}
                              value={priceForm[tier]}
                              onChange={e =>
                                setPriceForm(p => ({ ...p, [tier]: Number(e.target.value) }))
                              }
                              required
                            />
                          </label>
                          <div style={{ display: 'grid', gap: 4, fontSize: 12, color: '#6f7c74' }}>
                            <span>6-month cycle (×6): <strong style={{ color: '#17211c' }}>{money(val * 6)}</strong></span>
                            <span>12-month cycle (2 months free, ×10): <strong style={{ color: '#17211c' }}>{money(val * 10)}</strong></span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </form>

                <div className='adm-table-panel'>
                  <div className='adm-table-toolbar'>
                    <div>
                      <h2 className='adm-panel-title'>Merchant subscription assignments</h2>
                      <p className='adm-panel-sub'>
                        Manually activate, extend, change tier, or expire any merchant subscription
                      </p>
                    </div>
                  </div>
                  <div className='adm-table-scroll'>
                    <table>
                      <thead>
                        <tr>
                          <th>Merchant</th>
                          <th>Plan</th>
                          <th>Amount paid</th>
                          <th>Expires</th>
                          <th>Status</th>
                          <th>Manage</th>
                        </tr>
                      </thead>
                      <tbody>
                        {allRows.map(row => (
                          <tr key={row.id}>
                            <td>
                              <strong>{row.name}</strong>
                              <span className='adm-sub'>{row.ownerEmail}</span>
                            </td>
                            <td>{row.plan}</td>
                            <td>{row.paid ? money(row.amount) : '—'}</td>
                            <td>{fmtDate(row.expiresAt)}</td>
                            <td>
                              <span className={`adm-badge ${row.status}`}>{row.status}</span>
                            </td>
                            <td>
                              <button
                                type='button'
                                className='adm-btn-secondary'
                                onClick={() => openPlanEditor(row)}
                              >
                                Activate / Extend
                              </button>
                            </td>
                          </tr>
                        ))}
                        {!allRows.length && (
                          <tr>
                            <td colSpan={6} className='adm-empty'>
                              No subscriptions to manage yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* EXPIRED SUBSCRIPTIONS */}
            {tab === 'expired-subs' && (
              <div className='adm-table-panel'>
                <div className='adm-table-toolbar'>
                  <div>
                    <h2 className='adm-panel-title'>
                      Expired & unpaid subscriptions ({expiredSubscriptions.length})
                    </h2>
                    <p className='adm-panel-sub'>
                      Accounts awaiting renewal payment or administrator activation
                    </p>
                  </div>
                </div>
                <div className='adm-table-scroll'>
                  <table>
                    <thead>
                      <tr>
                        <th>Business</th>
                        <th>Owner contact</th>
                        <th>Plan</th>
                        <th>Cycle end</th>
                        <th>Status</th>
                        <th>Renewal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expiredSubscriptions.map(row => (
                        <tr key={row.id}>
                          <td>
                            <strong>{row.name}</strong>
                            <span className='adm-sub'>{row.slug}.amfforbusiness.ng</span>
                          </td>
                          <td>
                            {row.ownerName}
                            <span className='adm-sub'>{row.ownerEmail}</span>
                          </td>
                          <td>{row.plan}</td>
                          <td>{fmtDate(row.expiresAt)}</td>
                          <td>
                            <span className={`adm-badge ${row.status}`}>{row.status}</span>
                          </td>
                          <td>
                            <button
                              type='button'
                              className='adm-btn-primary'
                              onClick={() => openPlanEditor(row)}
                            >
                              Renew / Extend plan
                            </button>
                          </td>
                        </tr>
                      ))}
                      {!expiredSubscriptions.length && (
                        <tr>
                          <td colSpan={6} className='adm-empty'>
                            No expired or unpaid subscriptions right now.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* PAYMENTS & FINANCIAL MANAGEMENT */}
            {tab === 'payments' && (
              <>
                <div className='adm-grid-2'>
                  <div className='adm-panel'>
                    <div className='adm-panel-head'>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className='adm-stat-icon c0'>
                          <CreditCard size={16} />
                        </span>
                        <div>
                          <h2 className='adm-panel-title'>Flutterwave payment gateway</h2>
                          <p className='adm-panel-sub'>
                            {pay?.configured
                              ? `Mode: ${String(pay.mode || 'test').toUpperCase()} · ${
                                  Array.isArray(pay.accepted)
                                    ? pay.accepted.join(', ')
                                    : pay.accepted
                                      ? 'Key verified by Flutterwave (card, bank transfer, USSD)'
                                      : 'Gateway key verification pending or rejected'
                                }`
                              : 'Flutterwave secret key is missing on the server'}
                          </p>
                        </div>
                      </div>
                      <button type='button' className='adm-btn-secondary' onClick={loadPayStatus}>
                        Check gateway
                      </button>
                    </div>
                    {pay?.redirectUrl && (
                      <div style={{ fontSize: 12, color: '#6f7c74', wordBreak: 'break-all' }}>
                        Verified callback URL: <code>{pay.redirectUrl}</code>
                      </div>
                    )}
                  </div>

                  <div className='adm-panel'>
                    <div className='adm-panel-head'>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className='adm-stat-icon c2'>
                          <Wallet size={16} />
                        </span>
                        <div>
                          <h2 className='adm-panel-title'>Manual bank transfer verification</h2>
                          <p className='adm-panel-sub'>
                            {pendingManualCount} pending transfer{pendingManualCount === 1 ? '' : 's'} waiting for review
                          </p>
                        </div>
                      </div>
                      <button type='button' className='adm-btn-secondary' onClick={loadManualPayments}>
                        Refresh queue
                      </button>
                    </div>
                    {pay?.bank && (
                      <div style={{ fontSize: 12, color: '#445249' }}>
                        <strong>{pay.bank.bankName}</strong> · {pay.bank.accountNumber} ({pay.bank.accountName})
                      </div>
                    )}
                  </div>
                </div>

                {/* Manual bank transfer approval queue */}
                <div className='adm-table-panel'>
                  <div className='adm-table-toolbar'>
                    <div>
                      <h2 className='adm-panel-title'>Manual transfer approval queue ({manualPayments.length})</h2>
                      <p className='adm-panel-sub'>
                        Verify bank receipts before publishing merchant websites
                      </p>
                    </div>
                  </div>
                  <div className='adm-table-scroll'>
                    <table>
                      <thead>
                        <tr>
                          <th>Submitted</th>
                          <th>Merchant</th>
                          <th>Plan & term</th>
                          <th>Sender details</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Decision</th>
                        </tr>
                      </thead>
                      <tbody>
                        {manualPayments.map(row => (
                          <tr key={row.id}>
                            <td>{fmtDate(row.createdAt)}</td>
                            <td>
                              <strong>{row.businessName || row.slug}</strong>
                              <span className='adm-sub'>{row.ownerEmail}</span>
                            </td>
                            <td>
                              {row.plan} · {row.months}m
                              {row.selectedDomain && (
                                <span className='adm-sub' style={{ color: '#125c37', fontWeight: 600 }}>
                                  + Domain: {row.selectedDomain}
                                </span>
                              )}
                              <span className='adm-sub'>{row.reference}</span>
                            </td>
                            <td>
                              {row.senderName || '—'}
                              <span className='adm-sub'>{row.transferReference || 'No bank ref'}</span>
                            </td>
                            <td>
                              <strong>{money(row.amount)}</strong>
                            </td>
                            <td>
                              <span className={`adm-badge ${row.status}`}>{row.status}</span>
                            </td>
                            <td>
                              {row.status === 'pending_review' ? (
                                <div className='adm-actions-row'>
                                  <button
                                    type='button'
                                    className='adm-btn-primary'
                                    disabled={busyId === row.id}
                                    onClick={() => handleManualDecision(row, 'approve', '')}
                                  >
                                    <CheckCircle2 size={14} /> Approve
                                  </button>
                                  <button
                                    type='button'
                                    className='adm-btn-danger'
                                    disabled={busyId === row.id}
                                    onClick={() => {
                                      setReasonInput('');
                                      setReasonModal({ type: 'rejectManual', row });
                                    }}
                                  >
                                    <XCircle size={14} /> Reject
                                  </button>
                                </div>
                              ) : (
                                <span className='adm-sub'>
                                  {row.reviewedBy || 'Reviewed'} · {fmtDate(row.reviewedAt)}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                        {!manualPayments.length && (
                          <tr>
                            <td colSpan={7} className='adm-empty'>
                              No manual bank transfer submissions yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Complete Financial Ledger */}
                <div className='adm-table-panel'>
                  <div className='adm-table-toolbar'>
                    <div>
                      <h2 className='adm-panel-title'>Financial payment ledger ({paymentsLedger.length})</h2>
                      <p className='adm-panel-sub'>
                        All verified and recorded subscription payments across Flutterwave and manual transfers
                      </p>
                    </div>
                  </div>
                  <div className='adm-table-scroll'>
                    <table>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Merchant</th>
                          <th>Plan</th>
                          <th>Method</th>
                          <th>Reference</th>
                          <th>Amount</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paymentsLedger.map(p => (
                          <tr key={p.id}>
                            <td>{fmtDate(p.createdAt)}</td>
                            <td>
                              <strong>{p.businessName || '—'}</strong>
                              <span className='adm-sub'>{p.ownerEmail}</span>
                            </td>
                            <td>
                              {p.plan} · {p.months || 6}m
                            </td>
                            <td style={{ textTransform: 'capitalize' }}>{p.method || 'card'}</td>
                            <td>
                              <code>{p.reference}</code>
                            </td>
                            <td>
                              <strong>{money(p.amount)}</strong>
                            </td>
                            <td>
                              <span className={`adm-badge ${p.status || 'paid'}`}>
                                {p.status || 'paid'}
                              </span>
                            </td>
                          </tr>
                        ))}
                        {!paymentsLedger.length && (
                          <tr>
                            <td colSpan={7} className='adm-empty'>
                              No recorded payments yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* ANALYTICS & REPORTS */}
            {tab === 'analytics' && (
              <>
                <div className='adm-stats'>
                  <div className='adm-stat'>
                    <div className='adm-stat-top'>
                      <span className='adm-stat-label'>30-day revenue</span>
                      <span className='adm-stat-icon c0'>
                        <Wallet size={16} />
                      </span>
                    </div>
                    <strong>{money(stats.revenue30d)}</strong>
                    <small>Confirmed subscriptions last 30 days</small>
                  </div>
                  <div className='adm-stat'>
                    <div className='adm-stat-top'>
                      <span className='adm-stat-label'>Platform visits</span>
                      <span className='adm-stat-icon c1'>
                        <Activity size={16} />
                      </span>
                    </div>
                    <strong>{Number(stats.totalVisits || 0).toLocaleString()}</strong>
                    <small>Aggregate shopper sessions</small>
                  </div>
                  <div className='adm-stat'>
                    <div className='adm-stat-top'>
                      <span className='adm-stat-label'>Merchant orders</span>
                      <span className='adm-stat-icon c2'>
                        <Store size={16} />
                      </span>
                    </div>
                    <strong>{Number(stats.totalMerchantOrders || 0).toLocaleString()}</strong>
                    <small>Completed store orders</small>
                  </div>
                  <div className='adm-stat'>
                    <div className='adm-stat-top'>
                      <span className='adm-stat-label'>Total merchant GMV</span>
                      <span className='adm-stat-icon c3'>
                        <BarChart3 size={16} />
                      </span>
                    </div>
                    <strong>{money(stats.totalMerchantGmv)}</strong>
                    <small>Gross merchandise volume</small>
                  </div>
                </div>

                <div className='adm-grid-2'>
                  <div className='adm-panel'>
                    <h2 className='adm-panel-title'>14-day subscription revenue</h2>
                    <div className='adm-bars-wrap'>
                      {series14.map(day => (
                        <div
                          key={day.date}
                          className='adm-bar-col'
                          title={`${day.date}: ${money(day.revenue)}`}
                        >
                          <div
                            className='adm-bar'
                            style={{
                              height: `${Math.max(5, Math.round((Number(day.revenue || 0) / maxRev14) * 100))}%`,
                            }}
                          />
                          <span className='adm-bar-date'>{String(day.date || '').slice(5)}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className='adm-panel'>
                    <h2 className='adm-panel-title'>14-day merchant signups</h2>
                    <div className='adm-bars-wrap'>
                      {series14.map(day => (
                        <div
                          key={day.date}
                          className='adm-bar-col'
                          title={`${day.date}: ${day.signups} signup(s)`}
                        >
                          <div
                            className='adm-bar alt'
                            style={{
                              height: `${Math.max(5, Math.round((Number(day.signups || 0) / maxSig14) * 100))}%`,
                            }}
                          />
                          <span className='adm-bar-date'>{String(day.date || '').slice(5)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className='adm-table-panel'>
                  <div className='adm-table-toolbar'>
                    <div>
                      <h2 className='adm-panel-title'>Top performing merchant stores</h2>
                      <p className='adm-panel-sub'>Ranked by orders, GMV, and traffic</p>
                    </div>
                  </div>
                  <div className='adm-table-scroll'>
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
                        {topStores.map(s => (
                          <tr key={s.slug}>
                            <td>
                              <strong>{s.name}</strong>
                              <span className='adm-sub'>{s.slug}.amfforbusiness.ng</span>
                            </td>
                            <td>{s.plan}</td>
                            <td>{s.visits || 0}</td>
                            <td>{s.orders || 0}</td>
                            <td>
                              <strong>{money(s.revenue)}</strong>
                            </td>
                          </tr>
                        ))}
                        {!topStores.length && (
                          <tr>
                            <td colSpan={5} className='adm-empty'>
                              No store analytics recorded yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* DOMAINS & WHOGOHOST RESELLER */}
            {tab === 'domains' && (
              <>
                <div className='adm-panel'>
                  <div className='adm-table-toolbar' style={{ padding: 0, marginBottom: 16 }}>
                    <div>
                      <h2 className='adm-panel-title'>WhoGoHost Domain Reseller Settings</h2>
                      <p className='adm-panel-sub'>
                        Configure your Go54 / WhoGoHost Reseller credentials, nameservers, and TLD retail prices
                      </p>
                    </div>
                    <span
                      className={`adm-badge ${
                        wghForm.apiKeySet && !wghForm.sandbox ? 'Active' : 'pending_review'
                      }`}
                    >
                      {wghForm.apiKeySet && !wghForm.sandbox
                        ? 'Live WhoGoHost Reseller'
                        : wghForm.apiKeySet
                          ? 'Sandbox Mode (Creds Saved)'
                          : 'Sandbox Mode'}
                    </span>
                  </div>
                  <form onSubmit={saveWhoGoHost} style={{ display: 'grid', gap: 16 }}>
                    <div className='adm-grid-2'>
                      <label className='adm-field'>
                        Reseller Account Email (username)
                        <input
                          className='adm-input'
                          type='email'
                          value={wghForm.email}
                          onChange={e => setWghForm({ ...wghForm, email: e.target.value })}
                          placeholder='reseller@yourdomain.com'
                        />
                      </label>
                      <label className='adm-field'>
                        Reseller API Key {wghForm.apiKeySet ? `(saved ····${wghForm.apiKeyHint})` : ''}
                        <input
                          className='adm-input'
                          type='password'
                          value={wghForm.apiKey}
                          onChange={e => setWghForm({ ...wghForm, apiKey: e.target.value })}
                          placeholder={
                            wghForm.apiKeySet
                              ? 'Leave blank to keep existing API key'
                              : 'Paste WhoGoHost Reseller API key'
                          }
                        />
                      </label>
                      <label className='adm-field'>
                        API Endpoint URL
                        <input
                          className='adm-input'
                          value={wghForm.apiUrl}
                          onChange={e => setWghForm({ ...wghForm, apiUrl: e.target.value })}
                        />
                      </label>
                      <label className='adm-field'>
                        Mode (Live vs Local Sandbox)
                        <select
                          className='adm-input'
                          value={wghForm.sandbox ? 'sandbox' : 'live'}
                          onChange={e =>
                            setWghForm({ ...wghForm, sandbox: e.target.value === 'sandbox' })
                          }
                        >
                          <option value='sandbox'>Sandbox (Instant test provisioning, no live charge)</option>
                          <option value='live'>Live WhoGoHost Registration API</option>
                        </select>
                      </label>
                      <label className='adm-field'>
                        Primary Nameserver (NS1)
                        <input
                          className='adm-input'
                          value={wghForm.ns1}
                          onChange={e => setWghForm({ ...wghForm, ns1: e.target.value })}
                        />
                      </label>
                      <label className='adm-field'>
                        Secondary Nameserver (NS2)
                        <input
                          className='adm-input'
                          value={wghForm.ns2}
                          onChange={e => setWghForm({ ...wghForm, ns2: e.target.value })}
                        />
                      </label>
                      <label className='adm-field'>
                        Store Routing CNAME Target
                        <input
                          className='adm-input'
                          value={wghForm.dnsCname}
                          onChange={e => setWghForm({ ...wghForm, dnsCname: e.target.value })}
                          placeholder='amfforbusiness.ng'
                        />
                      </label>
                      <label className='adm-field'>
                        Store Server A-Record IP (optional)
                        <input
                          className='adm-input'
                          value={wghForm.dnsIp}
                          onChange={e => setWghForm({ ...wghForm, dnsIp: e.target.value })}
                          placeholder='e.g. 102.215.x.x'
                        />
                      </label>
                    </div>

                    {wghTlds.length > 0 && (
                      <div>
                        <p className='adm-panel-sub' style={{ marginBottom: 8 }}>
                          Merchant Retail Pricing per Year (NGN)
                        </p>
                        <div className='adm-pricing-grid'>
                          {wghTlds.map((item, idx) => (
                            <label key={item.tld} className='adm-price-card'>
                              <span>{item.tld}</span>
                              <input
                                type='number'
                                min={500}
                                value={item.priceNgn}
                                onChange={e => {
                                  const nextVal = Number(e.target.value || 0);
                                  setWghTlds(prev =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? { ...row, priceNgn: nextVal, renewNgn: nextVal }
                                        : row
                                    )
                                  );
                                }}
                              />
                              <small style={{ color: '#6b7280' }}>NGN / year</small>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      <button type='submit' className='adm-btn-primary' disabled={savingWgh}>
                        <CheckCircle2 size={14} />{' '}
                        {savingWgh ? 'Saving...' : 'Save WhoGoHost settings & pricing'}
                      </button>
                      <button
                        type='button'
                        className='adm-btn-secondary'
                        disabled={testingWgh}
                        onClick={testWhoGoHost}
                      >
                        <RefreshCw size={14} />{' '}
                        {testingWgh ? 'Testing API...' : 'Test WhoGoHost API'}
                      </button>
                      <button
                        type='button'
                        className='adm-btn-secondary'
                        disabled={settingUpCf}
                        onClick={setupCloudflareWorker}
                      >
                        <Globe size={14} />{' '}
                        {settingUpCf
                          ? 'Setting up Cloudflare...'
                          : cfStatus.configured
                            ? `Deploy / Verify Cloudflare Worker (${cfStatus.workerName})`
                            : 'Setup Cloudflare Worker'}
                      </button>
                    </div>
                  </form>
                </div>

                {/* Purchased Custom Domain Orders */}
                <div className='adm-table-panel'>
                  <div className='adm-table-toolbar'>
                    <div>
                      <h2 className='adm-panel-title'>
                        Merchant Domain Purchases ({domainOrders.length})
                      </h2>
                      <p className='adm-panel-sub'>
                        Live card & bank-transfer domain purchases provisioned through WhoGoHost Reseller
                      </p>
                    </div>
                  </div>
                  <div className='adm-table-scroll'>
                    <table>
                      <thead>
                        <tr>
                          <th>Domain</th>
                          <th>Merchant Store</th>
                          <th>Method & Ref</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {domainOrders.map(row => (
                          <tr key={row.id}>
                            <td>
                              <strong>{row.domain}</strong>
                              <span className='adm-sub'>
                                {row.years || 1} yr · {row.registrarMode || 'sandbox'}
                                {row.registrarOrderId ? ` · #${row.registrarOrderId}` : ''}
                              </span>
                            </td>
                            <td>
                              {row.businessName}
                              <span className='adm-sub'>{row.ownerEmail}</span>
                            </td>
                            <td>
                              <span style={{ textTransform: 'capitalize' }}>
                                {String(row.method || 'card').replace('_', ' ')}
                              </span>
                              <span className='adm-sub'>{row.reference || row.txRef}</span>
                            </td>
                            <td>
                              <strong>{money(row.amount)}</strong>
                            </td>
                            <td>
                              <span className={`adm-badge ${row.status}`}>{row.status}</span>
                              {row.cloudflareSynced && (
                                <span className='adm-sub' style={{ color: '#047857' }}>
                                  Cloudflare SSL + Worker synced
                                </span>
                              )}
                              {row.registrarError && (
                                <span className='adm-sub' style={{ color: '#b91c1c' }}>
                                  {row.registrarError}
                                </span>
                              )}
                            </td>
                            <td>
                              <div className='adm-actions-row'>
                                {(row.status === 'pending_review' ||
                                  row.status === 'paid_pending_registrar') && (
                                  <>
                                    <button
                                      type='button'
                                      className='adm-btn-primary'
                                      disabled={busyId === row.id}
                                      onClick={() =>
                                        handleDomainOrderAction(
                                          row,
                                          row.status === 'pending_review' ? 'approve' : 'provision'
                                        )
                                      }
                                    >
                                      <CheckCircle2 size={14} />{' '}
                                      {row.status === 'pending_review'
                                        ? 'Approve & Register'
                                        : 'Retry WhoGoHost'}
                                    </button>
                                    {row.status === 'paid_pending_registrar' && (
                                      <button
                                        type='button'
                                        className='adm-btn-secondary'
                                        disabled={busyId === row.id}
                                        onClick={() => handleDomainOrderAction(row, 'link')}
                                      >
                                        Link Existing Domain
                                      </button>
                                    )}
                                  </>
                                )}
                                {row.status === 'active' && (
                                  <>
                                    <a
                                      href={storeLink(row.slug, row.domain)}
                                      target='_blank'
                                      rel='noreferrer'
                                      className='adm-btn-secondary'
                                    >
                                      Visit store <ArrowUpRight size={13} />
                                    </a>
                                    <button
                                      type='button'
                                      className='adm-btn-secondary'
                                      disabled={busyId === row.id}
                                      onClick={() => handleDomainOrderAction(row, 'sync')}
                                    >
                                      Sync Cloudflare &amp; DNS
                                    </button>
                                    <button
                                      type='button'
                                      className='adm-btn-secondary'
                                      disabled={busyId === row.id}
                                      onClick={() => handleDomainOrderAction(row, 'renew')}
                                    >
                                      Renew +1yr
                                    </button>
                                  </>
                                )}
                                {row.status === 'pending_review' && (
                                  <button
                                    type='button'
                                    className='adm-btn-danger'
                                    disabled={busyId === row.id}
                                    onClick={() => {
                                      setReasonInput('');
                                      setReasonModal({ type: 'rejectDomainOrder', row });
                                    }}
                                  >
                                    <XCircle size={14} /> Reject
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                        {!domainOrders.length && (
                          <tr>
                            <td colSpan={6} className='adm-empty'>
                              No merchant custom domain purchases yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Legacy / Included Domain Requests */}
                <div className='adm-table-panel'>
                  <div className='adm-table-toolbar'>
                    <div>
                      <h2 className='adm-panel-title'>Custom domain requests ({domains.length})</h2>
                      <p className='adm-panel-sub'>
                        Manage included .com.ng / .name.ng connection requests submitted on Business & Pro plans
                      </p>
                    </div>
                  </div>
                  <div className='adm-table-scroll'>
                    <table>
                      <thead>
                        <tr>
                          <th>Domain</th>
                          <th>Business</th>
                          <th>Requested</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {domains.map(row => (
                          <tr key={row.id}>
                            <td>
                              <strong>{row.domain}</strong>
                            </td>
                            <td>
                              {row.businessName}
                              <span className='adm-sub'>{row.ownerEmail}</span>
                            </td>
                            <td>{fmtDate(row.createdAt)}</td>
                            <td>
                              <span className={`adm-badge ${row.status}`}>{row.status}</span>
                            </td>
                            <td>
                              <div className='adm-actions-row'>
                                <button
                                  type='button'
                                  className='adm-btn-primary'
                                  disabled={busyId === row.id || row.status === 'active'}
                                  onClick={() => decideDomain(row, 'active')}
                                >
                                  Activate
                                </button>
                                <button
                                  type='button'
                                  className='adm-btn-danger'
                                  disabled={busyId === row.id || row.status === 'rejected'}
                                  onClick={() => decideDomain(row, 'rejected')}
                                >
                                  Reject
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {!domains.length && (
                          <tr>
                            <td colSpan={5} className='adm-empty'>
                              No custom domain requests submitted yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* EMAIL CENTRE */}
            {tab === 'emails' && (
              <>
                <div className='adm-panel'>
                  <div className='adm-table-toolbar' style={{ padding: 0, marginBottom: 14 }}>
                    <div>
                      <h2 className='adm-panel-title'>Send AMF Promotional Email Campaign</h2>
                      <p className='adm-panel-sub'>
                        Send branded announcements, seasonal promos, and plan upgrade offers to merchants
                      </p>
                    </div>
                  </div>
                  <form onSubmit={sendPromotionalCampaign} style={{ display: 'grid', gap: 14 }}>
                    <div className='adm-grid-2'>
                      <label className='adm-field'>
                        Email Subject
                        <input
                          className='adm-input'
                          value={promoForm.subject}
                          onChange={e => setPromoForm({ ...promoForm, subject: e.target.value })}
                          placeholder='e.g. Launch your custom .com.ng storefront today'
                          required
                        />
                      </label>
                      <label className='adm-field'>
                        Target Audience
                        <select
                          className='adm-input'
                          value={promoForm.audience}
                          onChange={e => setPromoForm({ ...promoForm, audience: e.target.value })}
                        >
                          <option value='all'>All registered merchants</option>
                          <option value='paid'>Active paid subscribers</option>
                          <option value='high_plan'>Business & Pro merchants</option>
                          <option value='starter_unpaid'>Starter & unpaid merchants</option>
                        </select>
                      </label>
                      <label className='adm-field'>
                        Email Headline
                        <input
                          className='adm-input'
                          value={promoForm.headline}
                          onChange={e => setPromoForm({ ...promoForm, headline: e.target.value })}
                          placeholder='Defaults to subject if blank'
                        />
                      </label>
                      <label className='adm-field'>
                        Badge Tag
                        <input
                          className='adm-input'
                          value={promoForm.badge}
                          onChange={e => setPromoForm({ ...promoForm, badge: e.target.value })}
                          placeholder='SPECIAL OFFER'
                        />
                      </label>
                    </div>
                    <label className='adm-field'>
                      Promotional Message
                      <textarea
                        className='adm-input'
                        rows={4}
                        value={promoForm.message}
                        onChange={e => setPromoForm({ ...promoForm, message: e.target.value })}
                        placeholder='Write your promotional announcement or offer for AMF merchants...'
                        required
                      />
                    </label>
                    <div className='adm-grid-2'>
                      <label className='adm-field'>
                        Button Label
                        <input
                          className='adm-input'
                          value={promoForm.ctaLabel}
                          onChange={e => setPromoForm({ ...promoForm, ctaLabel: e.target.value })}
                        />
                      </label>
                      <label className='adm-field'>
                        Button Link (optional)
                        <input
                          className='adm-input'
                          value={promoForm.ctaUrl}
                          onChange={e => setPromoForm({ ...promoForm, ctaUrl: e.target.value })}
                          placeholder='Defaults to AMF dashboard URL'
                        />
                      </label>
                    </div>
                    <div>
                      <button type='submit' className='adm-btn-primary' disabled={sendingPromo}>
                        <Mail size={14} />{' '}
                        {sendingPromo ? 'Sending campaign...' : 'Send promotional email'}
                      </button>
                    </div>
                  </form>
                </div>

                <div className='adm-table-panel'>
                <div className='adm-table-toolbar'>
                  <div>
                    <h2 className='adm-panel-title'>Platform email outbox ({emails.length})</h2>
                    <p className='adm-panel-sub'>
                      Recent verification codes, order alerts, and subscription notices sent via Brevo
                    </p>
                  </div>
                </div>
                <div className='adm-table-scroll'>
                  <table>
                    <thead>
                      <tr>
                        <th>Sent</th>
                        <th>Recipient</th>
                        <th>Subject</th>
                        <th>Provider</th>
                        <th>Preview</th>
                      </tr>
                    </thead>
                    <tbody>
                      {emails.map(item => (
                        <tr key={item.id}>
                          <td>{fmtDate(item.createdAt)}</td>
                          <td>{item.to}</td>
                          <td>
                            <strong>{item.subject}</strong>
                            <span className='adm-sub'>{item.category || 'general'}</span>
                          </td>
                          <td>{item.provider || 'local'}</td>
                          <td>
                            <div className='adm-actions-row'>
                              <button
                                type='button'
                                className='adm-btn-secondary'
                                onClick={() => setPreviewEmail(item)}
                              >
                                View email
                              </button>
                              {item.previewUrl && (
                                <a
                                  className='adm-store-link'
                                  href={item.previewUrl}
                                  target='_blank'
                                  rel='noreferrer'
                                >
                                  Preview <ArrowUpRight size={12} />
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {!emails.length && (
                        <tr>
                          <td colSpan={5} className='adm-empty'>
                            No outgoing emails recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              </>
            )}

            {/* SUPPORT TICKETS */}
            {tab === 'tickets' && (
              <div className='adm-panel'>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <h2 className='adm-panel-title'>Visitor &amp; Merchant Support Tickets ({tickets.length})</h2>
                    <p className='adm-panel-sub' style={{ marginTop: 4 }}>
                      Tickets opened from the FAQ Bot across every page of the platform.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {['All', 'Open', 'In progress', 'Resolved', 'Closed'].map(st => (
                      <button
                        key={st}
                        type='button'
                        className={ticketFilter === st ? 'adm-btn-primary' : 'adm-btn-secondary'}
                        onClick={() => setTicketFilter(st)}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
                {tickets.filter(t => ticketFilter === 'All' || (t.status || 'Open') === ticketFilter).length === 0 ? (
                  <p className='adm-panel-sub'>No support tickets match this filter yet.</p>
                ) : (
                  <div style={{ display: 'grid', gap: 12, marginTop: 14 }}>
                    {tickets
                      .filter(t => ticketFilter === 'All' || (t.status || 'Open') === ticketFilter)
                      .map(t => {
                        const draftReply = ticketReplyMap[t.id] ?? t.adminReply ?? '';
                        return (
                          <div
                            key={t.id}
                            style={{
                              padding: 14,
                              borderRadius: 12,
                              border: '1px solid #d7e2db',
                              background: '#fafcfb',
                              display: 'grid',
                              gap: 8,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                              <div>
                                <strong>{t.ticketNumber} · {t.subject}</strong>
                                <div style={{ fontSize: 12.5, color: '#536259' }}>
                                  From <b>{t.name}</b> ({t.email})
                                  {t.whatsapp ? ` · WhatsApp: ${t.whatsapp}` : ''}
                                  {t.category ? ` · ${t.category}` : ''}
                                  {t.storeSlug ? ` · Store: ${t.storeSlug}` : t.page ? ` · Page: ${t.page}` : ''}
                                </div>
                              </div>
                              <select
                                className='adm-input'
                                style={{ width: 'auto', minWidth: 135 }}
                                value={t.status || 'Open'}
                                onChange={async e => {
                                  const nextStatus = e.target.value;
                                  try {
                                    const updated = await apiRequest(
                                      'PATCH',
                                      `/api/admin/support-tickets/${t.id}`,
                                      token,
                                      { status: nextStatus }
                                    );
                                    setTickets(curr => curr.map(x => (x.id === t.id ? updated : x)));
                                  } catch (err) {
                                    setError(err.message || 'Could not update ticket');
                                  }
                                }}
                              >
                                {['Open', 'In progress', 'Resolved', 'Closed'].map(st => (
                                  <option key={st} value={st}>{st}</option>
                                ))}
                              </select>
                            </div>
                            <p style={{ margin: 0, fontSize: 13.5, whiteSpace: 'pre-wrap' }}>{t.message}</p>
                            {Array.isArray(t.transcript) && t.transcript.length > 0 && (
                              <details style={{ fontSize: 12, color: '#536259' }}>
                                <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
                                  FAQ chat context ({t.transcript.length} messages)
                                </summary>
                                <div style={{ display: 'grid', gap: 4, marginTop: 6, padding: 8, background: '#fff', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                  {t.transcript.map((m, idx) => (
                                    <div key={idx}>
                                      <b>{m.role === 'user' ? 'Visitor' : 'FAQ Bot'}:</b> {m.text}
                                    </div>
                                  ))}
                                </div>
                              </details>
                            )}
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                              <input
                                className='adm-input'
                                style={{ flex: 1, minWidth: 220 }}
                                value={draftReply}
                                onChange={e =>
                                  setTicketReplyMap(curr => ({ ...curr, [t.id]: e.target.value }))
                                }
                                placeholder='Write a reply to email the user...'
                              />
                              <button
                                type='button'
                                className='adm-btn-primary'
                                disabled={!draftReply.trim()}
                                onClick={async () => {
                                  try {
                                    const updated = await apiRequest(
                                      'PATCH',
                                      `/api/admin/support-tickets/${t.id}`,
                                      token,
                                      { status: t.status === 'Open' ? 'Resolved' : t.status, adminReply: draftReply }
                                    );
                                    setTickets(curr => curr.map(x => (x.id === t.id ? updated : x)));
                                  } catch (err) {
                                    setError(err.message || 'Could not send reply');
                                  }
                                }}
                              >
                                Send reply &amp; save
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}

            {/* PLATFORM RESET */}
            {tab === 'reset' && (
              <div className='adm-panel'>
                <div>
                  <h2 className='adm-panel-title' style={{ color: '#b42318' }}>
                    Danger zone: delete every registration
                  </h2>
                  <p className='adm-panel-sub' style={{ marginTop: 4 }}>
                    Permanently deletes all accounts, stores, products, orders, and domain requests. Cannot be undone.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', maxWidth: 520 }}>
                  <input
                    className='adm-input'
                    style={{ flex: 1 }}
                    value={resetText}
                    onChange={e => setResetText(e.target.value)}
                    placeholder='Type RESET ALL to unlock'
                  />
                  <button
                    type='button'
                    className='adm-btn-danger'
                    disabled={resetText !== 'RESET ALL'}
                    onClick={async () => {
                      try {
                        let done = false;
                        while (!done) {
                          const out = await apiRequest('POST', '/api/admin/reset-batch', token, {
                            confirm: 'RESET ALL',
                          });
                          done = out.done;
                          setResetNote(
                            done
                              ? 'Everything was deleted. Signing you out…'
                              : `Deleting… ${out.remaining} remaining`
                          );
                        }
                        setTimeout(logout, 1200);
                      } catch (err) {
                        setResetNote(err.message);
                      }
                    }}
                  >
                    <Trash2 size={14} /> Delete everything
                  </button>
                </div>
                {resetNote && <p style={{ margin: 0, fontWeight: 600 }}>{resetNote}</p>}
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Email preview modal */}
      {previewEmail && (
        <AdminModal title={previewEmail.subject} close={() => setPreviewEmail(null)}>
          <div style={{ fontSize: 12.5, color: '#6f7c74' }}>
            To: <strong style={{ color: '#17211c' }}>{previewEmail.to}</strong> · Provider:{' '}
            <strong style={{ color: '#17211c' }}>{previewEmail.provider || 'local'}</strong>
          </div>
          <div
            style={{
              maxHeight: 420,
              overflow: 'auto',
              border: '1px solid #e8eee9',
              borderRadius: 12,
              padding: 12,
              background: '#fff',
            }}
            dangerouslySetInnerHTML={{ __html: previewEmail.html }}
          />
        </AdminModal>
      )}

      {/* Manage plan modal */}
      {subEditRow && (
        <AdminModal title={`Manage plan · ${subEditRow.name}`} close={() => setSubEditRow(null)}>
          <label className='adm-field'>
            Subscription tier
            <select
              className='adm-input'
              value={subEditPlan}
              onChange={e => setSubEditPlan(e.target.value)}
            >
              <option value='Starter'>Starter ({money(priceForm.Starter)}/mo)</option>
              <option value='Business'>Business ({money(priceForm.Business)}/mo)</option>
              <option value='Pro'>Pro ({money(priceForm.Pro)}/mo)</option>
            </select>
          </label>
          <label className='adm-field'>
            Duration (months to activate / extend)
            <input
              className='adm-input'
              type='number'
              min={1}
              max={24}
              value={subEditMonths}
              onChange={e => setSubEditMonths(e.target.value)}
            />
          </label>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type='button'
              className='adm-btn-primary'
              disabled={busyId === subEditRow.id}
              onClick={() => applySubUpdate('extend')}
            >
              <CheckCircle2 size={14} /> Activate / Extend plan
            </button>
            <button
              type='button'
              className='adm-btn-danger'
              disabled={busyId === subEditRow.id}
              onClick={() => applySubUpdate('expire')}
            >
              <Clock3 size={14} /> Mark expired
            </button>
          </div>
        </AdminModal>
      )}

      {/* Suspend / reject reason modal */}
      {reasonModal && (
        <AdminModal
          title={
            reasonModal.type === 'suspend'
              ? `Suspend ${reasonModal.row.name}`
              : reasonModal.type === 'rejectDomainOrder'
                ? `Reject domain order · ${reasonModal.row.domain}`
                : `Reject bank transfer · ${reasonModal.row.businessName || reasonModal.row.slug}`
          }
          close={() => setReasonModal(null)}
        >
          <label className='adm-field'>
            Optional note sent to merchant email
            <textarea
              className='adm-input'
              rows={3}
              value={reasonInput}
              onChange={e => setReasonInput(e.target.value)}
              placeholder='Enter reason (optional)...'
            />
          </label>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button
              type='button'
              className='adm-btn-secondary'
              onClick={() => setReasonModal(null)}
            >
              Cancel
            </button>
            <button
              type='button'
              className='adm-btn-danger'
              disabled={busyId === reasonModal.row.id}
              onClick={() => {
                if (reasonModal.type === 'suspend') {
                  toggleSuspend(reasonModal.row, reasonInput);
                } else if (reasonModal.type === 'rejectDomainOrder') {
                  handleDomainOrderAction(reasonModal.row, 'reject', reasonInput);
                } else {
                  handleManualDecision(reasonModal.row, 'reject', reasonInput);
                }
              }}
            >
              {reasonModal.type === 'suspend' ? 'Confirm suspension' : 'Confirm rejection'}
            </button>
          </div>
        </AdminModal>
      )}
    </div>
  );
}
