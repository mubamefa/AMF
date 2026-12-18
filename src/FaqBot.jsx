import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  LifeBuoy,
  Send,
  Sparkles,
  X,
} from 'lucide-react';

const QUICK_FAQS = [
  { label: 'Plans & pricing', question: 'What are the AMF plans and billing options?' },
  { label: 'Storefront designs', question: 'Can I preview or change my storefront design?' },
  { label: 'Custom domains (.com.ng)', question: 'How do custom domains (.com.ng / .name.ng) work?' },
  { label: 'Service booking times', question: 'How do merchants set available booking days and times for services?' },
  { label: 'Pre-orders (out of stock)', question: 'How do customers pre-order out-of-stock products?' },
  { label: 'Payments & delivery', question: 'Which payment methods can customers use at checkout?' },
];

const LOCAL_FALLBACK_FAQS = [
  {
    keywords: ['plan', 'price', 'pricing', 'starter', 'business', 'pro', 'cost', 'renew', 'trial'],
    title: 'Plans & Billing',
    answer:
      'AMF offers Starter, Business, and Pro plans on 6-month and 12-month billing cycles. Business and Pro plans support custom domains (.com.ng / .name.ng).',
  },
  {
    keywords: ['design', 'template', 'theme', 'preview', 'demo'],
    title: 'Storefront Designs',
    answer:
      'Open Designs from the top menu or Change design inside your Dashboard to preview every category design before or after payment.',
  },
  {
    keywords: ['domain', 'com.ng', 'name.ng', 'whogohost'],
    title: 'Custom Domains',
    answer:
      'Search available .com.ng and .name.ng domains during high-plan checkout or in Dashboard → My store. After payment confirmation, AMF registers and links the domain automatically.',
  },
  {
    keywords: ['service', 'availability', 'time', 'slot', 'hours', 'book', 'appointment'],
    title: 'Service Availability',
    answer:
      'Merchants with service storefronts configure open days, hours, session durations, and break slots in Dashboard → My store → Service Availability & Booking Times.',
  },
  {
    keywords: ['preorder', 'pre-order', 'out of stock', 'sold out', 'whatsapp'],
    title: 'Out-of-Stock Pre-orders',
    answer:
      'Out-of-stock items show a Pre-order button where customers submit their WhatsApp number and email address. Requests appear under Dashboard → Orders → Pre-orders and customers get emailed upon restock.',
  },
];

function localFallbackAnswer(question) {
  const q = String(question || '').toLowerCase();
  const match = LOCAL_FALLBACK_FAQS.find(item =>
    item.keywords.some(k => q.includes(k))
  );
  if (match) {
    return { answered: true, title: match.title, answer: match.answer, relatedQuestions: [] };
  }
  return {
    answered: false,
    title: 'Start a support ticket',
    answer:
      "I couldn't find an exact answer in our FAQ guide. Start a support ticket below and our team will respond directly to your email.",
    relatedQuestions: [],
  };
}

export default function FaqBot({ route = 'home', auth = null, storeSlug = '', notify }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('chat'); // 'chat' | 'ticket'
  const [input, setInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'bot',
      answered: true,
      title: 'AMF Help & FAQ Assistant',
      text: 'Hi! Ask me anything about plans, designs, custom domains, service booking times, pre-orders, checkout, or orders. If I cannot answer it, you can open a support ticket right here.',
      relatedQuestions: QUICK_FAQS.slice(0, 3).map(x => x.question),
    },
  ]);

  const [ticket, setTicket] = useState({
    name: '',
    email: '',
    whatsapp: '',
    category: 'General question',
    subject: '',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [ticketSent, setTicketSent] = useState(null);
  const [ticketError, setTicketError] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    setTicket(curr => ({
      ...curr,
      name: curr.name || auth?.user?.name || '',
      email: curr.email || auth?.user?.email || '',
      whatsapp: curr.whatsapp || auth?.business?.whatsapp || auth?.business?.phone || '',
    }));
  }, [auth?.user?.name, auth?.user?.email, auth?.business?.whatsapp, auth?.business?.phone]);

  useEffect(() => {
    if (open && mode === 'chat') {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, mode, messages.length]);

  const askQuestion = async rawText => {
    const text = String(rawText ?? input).trim();
    if (!text || asking) return;
    setInput('');
    setMode('chat');
    const userMsg = { id: `u-${Date.now()}`, role: 'user', text };
    setMessages(prev => [...prev, userMsg]);
    setAsking(true);
    try {
      let data = null;
      const res = await fetch('api/public/faq', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question: text, page: route, storeSlug }),
      });
      if (res.ok) data = await res.json();
      else data = localFallbackAnswer(text);
      setMessages(prev => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          role: 'bot',
          answered: Boolean(data?.answered),
          title: data?.title || '',
          text: data?.answer || 'How can we help?',
          relatedQuestions: Array.isArray(data?.relatedQuestions) ? data.relatedQuestions : [],
          sourceQuestion: text,
        },
      ]);
    } catch {
      const fb = localFallbackAnswer(text);
      setMessages(prev => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          role: 'bot',
          answered: fb.answered,
          title: fb.title,
          text: fb.answer,
          relatedQuestions: [],
          sourceQuestion: text,
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const openTicketWithQuestion = suggestedSubject => {
    setTicketError('');
    setTicketSent(null);
    setTicket(curr => ({
      ...curr,
      subject: curr.subject || String(suggestedSubject || '').slice(0, 140),
    }));
    setMode('ticket');
  };

  const submitTicket = async e => {
    e.preventDefault();
    setTicketError('');
    if (!ticket.name.trim()) return setTicketError('Enter your full name.');
    if (!ticket.email.includes('@')) return setTicketError('Enter a valid email address.');
    if (!ticket.subject.trim() || !ticket.message.trim()) {
      return setTicketError('Enter a subject and describe your question or issue.');
    }
    setSubmitting(true);
    try {
      const res = await fetch('api/public/support-ticket', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...ticket,
          page: route,
          storeSlug,
          transcript: messages.slice(-8).map(m => ({ role: m.role, text: m.text })),
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Could not submit ticket.');
      setTicketSent(out);
      setTicket(curr => ({ ...curr, subject: '', message: '' }));
      notify && notify(`Support ticket ${out.ticketNumber} created`);
    } catch (err) {
      setTicketError(err.message || 'Could not submit ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  if (
    [
      'public-store',
      'store',
      'demo',
      'domain-error',
      'platform-admin',
    ].includes(route)
  ) {
    return null;
  }

  return (
    <>
      <button
        type='button'
        aria-label='Open FAQ and Support Bot'
        onClick={() => setOpen(v => !v)}
        style={{
          position: 'fixed',
          left: 18,
          bottom: 18,
          zIndex: 950,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '11px 16px',
          borderRadius: 999,
          border: '1px solid rgba(15, 23, 42, 0.14)',
          background: '#0f172a',
          color: '#fff',
          fontSize: 13.5,
          fontWeight: 600,
          cursor: 'pointer',
          boxShadow: '0 12px 30px rgba(15, 23, 42, 0.25)',
        }}
      >
        {open ? <X size={18} /> : <HelpCircle size={18} />}
        <span>{open ? 'Close Help' : 'Help & FAQ'}</span>
      </button>

      {open && (
        <section
          role='dialog'
          aria-label='AMF FAQ Bot and Support Ticket'
          style={{
            position: 'fixed',
            left: 18,
            bottom: 72,
            zIndex: 960,
            width: 'min(390px, calc(100vw - 36px))',
            maxHeight: 'min(600px, calc(100vh - 100px))',
            background: '#fff',
            color: '#0f172a',
            borderRadius: 16,
            border: '1px solid #e2e8f0',
            boxShadow: '0 24px 56px rgba(15, 23, 42, 0.24)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            fontFamily: "'DM Sans', system-ui, -apple-system, sans-serif",
          }}
        >
          <header
            style={{
              padding: '14px 16px',
              background: 'linear-gradient(135deg, #0f172a 0%, #0f766e 100%)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              {mode === 'ticket' ? <LifeBuoy size={18} /> : <Sparkles size={18} />}
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.2 }}>
                  {mode === 'ticket' ? 'Open a Support Ticket' : 'AMF FAQ Assistant'}
                </div>
                <div style={{ fontSize: 11.5, opacity: 0.85 }}>
                  {mode === 'ticket'
                    ? 'Fill in your details & our team will reply by email'
                    : 'Instant answers across the site'}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {mode === 'chat' ? (
                <button
                  type='button'
                  onClick={() => openTicketWithQuestion('')}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 999,
                    border: '1px solid rgba(255,255,255,0.3)',
                    background: 'rgba(255,255,255,0.14)',
                    color: '#fff',
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Open Ticket
                </button>
              ) : (
                <button
                  type='button'
                  onClick={() => setMode('chat')}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 999,
                    border: '1px solid rgba(255,255,255,0.3)',
                    background: 'rgba(255,255,255,0.14)',
                    color: '#fff',
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <ArrowLeft size={12} /> FAQ Chat
                </button>
              )}
            </div>
          </header>

          {mode === 'chat' ? (
            <>
              <div
                style={{
                  padding: '8px 12px',
                  borderBottom: '1px solid #f1f5f9',
                  display: 'flex',
                  gap: 6,
                  overflowX: 'auto',
                  background: '#f8fafc',
                  flexShrink: 0,
                }}
              >
                {QUICK_FAQS.map(item => (
                  <button
                    key={item.label}
                    type='button'
                    onClick={() => askQuestion(item.question)}
                    style={{
                      flex: '0 0 auto',
                      padding: '5px 10px',
                      borderRadius: 999,
                      border: '1px solid #cbd5e1',
                      background: '#fff',
                      color: '#334155',
                      fontSize: 11.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  background: '#fff',
                }}
              >
                {messages.map(m => (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                      maxWidth: '90%',
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: m.role === 'user' ? '#0f172a' : '#f1f5f9',
                      color: m.role === 'user' ? '#fff' : '#0f172a',
                      fontSize: 13,
                      lineHeight: 1.45,
                    }}
                  >
                    {m.role === 'bot' && m.title && (
                      <div style={{ fontWeight: 700, fontSize: 12, color: '#0f766e', marginBottom: 4 }}>
                        {m.title}
                      </div>
                    )}
                    <div>{m.text}</div>
                    {m.role === 'bot' && Array.isArray(m.relatedQuestions) && m.relatedQuestions.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                        {m.relatedQuestions.map(qText => (
                          <button
                            key={qText}
                            type='button'
                            onClick={() => askQuestion(qText)}
                            style={{
                              padding: '4px 8px',
                              borderRadius: 7,
                              border: '1px solid #cbd5e1',
                              background: '#fff',
                              color: '#334155',
                              fontSize: 11,
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            {qText}
                          </button>
                        ))}
                      </div>
                    )}
                    {m.role === 'bot' && m.id !== 'welcome' && (
                      <div style={{ marginTop: 8, paddingTop: 6, borderTop: '1px solid #e2e8f0' }}>
                        <button
                          type='button'
                          onClick={() => openTicketWithQuestion(m.sourceQuestion || '')}
                          style={{
                            border: 0,
                            background: 'transparent',
                            color: m.answered ? '#475569' : '#b45309',
                            fontWeight: 700,
                            fontSize: 11.5,
                            cursor: 'pointer',
                            padding: 0,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          {m.answered
                            ? 'Still need help? Start a support ticket'
                            : 'Start a support ticket'}
                          <ArrowRight size={12} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {asking && (
                  <div
                    style={{
                      alignSelf: 'flex-start',
                      padding: '8px 12px',
                      borderRadius: 12,
                      background: '#f1f5f9',
                      color: '#475569',
                      fontSize: 12.5,
                    }}
                  >
                    Checking FAQ…
                  </div>
                )}
                <div ref={endRef} />
              </div>

              <form
                onSubmit={e => {
                  e.preventDefault();
                  askQuestion();
                }}
                style={{
                  padding: 10,
                  borderTop: '1px solid #e2e8f0',
                  display: 'flex',
                  gap: 8,
                  background: '#fff',
                }}
              >
                <input
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  placeholder='Ask anything about the site...'
                  style={{
                    flex: 1,
                    padding: '9px 12px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: 13,
                  }}
                />
                <button
                  type='submit'
                  disabled={asking || !input.trim()}
                  aria-label='Ask FAQ question'
                  style={{
                    padding: '0 12px',
                    borderRadius: 8,
                    border: 0,
                    background: '#0f766e',
                    color: '#fff',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Send size={15} />
                </button>
              </form>
            </>
          ) : (
            <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
              {ticketSent ? (
                <div style={{ textAlign: 'center', padding: '18px 8px' }}>
                  <CheckCircle2 size={38} color='#0f766e' style={{ margin: '0 auto 10px' }} />
                  <h3 style={{ margin: '0 0 6px', fontSize: 17 }}>
                    Ticket Submitted ({ticketSent.ticketNumber})
                  </h3>
                  <p style={{ margin: '0 0 16px', fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
                    We received your details and emailed a confirmation to <b>{ticketSent.email}</b>. Our support team will follow up shortly.
                  </p>
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                    <button
                      type='button'
                      onClick={() => {
                        setTicketSent(null);
                        setMode('chat');
                      }}
                      style={{
                        padding: '9px 14px',
                        borderRadius: 8,
                        border: '1px solid #cbd5e1',
                        background: '#fff',
                        fontWeight: 600,
                        fontSize: 13,
                        cursor: 'pointer',
                      }}
                    >
                      Back to FAQ
                    </button>
                    <button
                      type='button'
                      onClick={() => setOpen(false)}
                      style={{
                        padding: '9px 16px',
                        borderRadius: 8,
                        border: 0,
                        background: '#0f172a',
                        color: '#fff',
                        fontWeight: 600,
                        fontSize: 13,
                        cursor: 'pointer',
                      }}
                    >
                      Close
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={submitTicket} style={{ display: 'grid', gap: 10 }}>
                  {ticketError && (
                    <div
                      style={{
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: '#fef2f2',
                        border: '1px solid #fecaca',
                        color: '#991b1b',
                        fontSize: 12.5,
                      }}
                    >
                      {ticketError}
                    </div>
                  )}
                  <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600 }}>
                    Full name *
                    <input
                      required
                      value={ticket.name}
                      onChange={e => setTicket({ ...ticket, name: e.target.value })}
                      placeholder='Your full name'
                      style={{ padding: '8px 10px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 13 }}
                    />
                  </label>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600 }}>
                    Email address *
                    <input
                      required
                      type='email'
                      value={ticket.email}
                      onChange={e => setTicket({ ...ticket, email: e.target.value })}
                      placeholder='you@example.com'
                      style={{ padding: '8px 10px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 13 }}
                    />
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600 }}>
                      WhatsApp / Phone
                      <input
                        type='tel'
                        value={ticket.whatsapp}
                        onChange={e => setTicket({ ...ticket, whatsapp: e.target.value })}
                        placeholder='+234 803...'
                        style={{ padding: '8px 10px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 13 }}
                      />
                    </label>
                    <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600 }}>
                      Category
                      <select
                        value={ticket.category}
                        onChange={e => setTicket({ ...ticket, category: e.target.value })}
                        style={{ padding: '8px 10px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff' }}
                      >
                        {[
                          'General question',
                          'Plans & billing',
                          'Custom domains',
                          'Storefront & orders',
                          'Service bookings / Pre-orders',
                          'Account or technical issue',
                        ].map(c => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600 }}>
                    Subject *
                    <input
                      required
                      value={ticket.subject}
                      onChange={e => setTicket({ ...ticket, subject: e.target.value })}
                      placeholder='Short summary of what you need help with'
                      style={{ padding: '8px 10px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 13 }}
                    />
                  </label>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600 }}>
                    Details *
                    <textarea
                      required
                      rows={4}
                      value={ticket.message}
                      onChange={e => setTicket({ ...ticket, message: e.target.value })}
                      placeholder='Tell us everything we should know so we can resolve this fast...'
                      style={{ padding: '8px 10px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 13, resize: 'vertical' }}
                    />
                  </label>
                  <button
                    type='submit'
                    disabled={submitting}
                    style={{
                      padding: '10px 14px',
                      borderRadius: 8,
                      border: 0,
                      background: '#0f766e',
                      color: '#fff',
                      fontWeight: 700,
                      fontSize: 13.5,
                      cursor: 'pointer',
                    }}
                  >
                    {submitting ? 'Submitting ticket…' : 'Submit Support Ticket'}
                  </button>
                </form>
              )}
            </div>
          )}
        </section>
      )}
    </>
  );
}
