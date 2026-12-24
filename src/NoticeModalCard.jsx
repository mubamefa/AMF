import React from 'react';
import {
  ArrowRight,
  Gift,
  ShieldAlert,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { NOTICE_MODAL_TEMPLATES } from './storeExtras';

const MODAL_STYLE_CSS = `
@keyframes amfModalFade { from { opacity: 0; } to { opacity: 1; } }
@keyframes amfModalPop {
  from { opacity: 0; transform: translate3d(0, 18px, 0) scale(0.96); }
  to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
}
`;

const TEMPLATE_VISUALS = {
  welcome: {
    Icon: Sparkles,
    eyebrow: 'OFFICIAL STOREFRONT',
    heroGradient: 'linear-gradient(135deg, #064e3b 0%, #0c604d 55%, #115e59 100%)',
    glow: 'radial-gradient(circle at 88% 18%, rgba(110, 231, 183, 0.35), transparent 55%)',
    highlightBg: '#ecfdf5',
    highlightBorder: '#a7f3d0',
    highlightText: '#065f46',
    highlightLabel: 'Verified online store · Fast checkout & nationwide delivery',
    ctaGradient: 'linear-gradient(135deg, #0c604d 0%, #065f46 100%)',
    ctaShadow: '0 10px 24px rgba(12, 96, 77, 0.32)',
  },
  promo: {
    Icon: Gift,
    eyebrow: 'LIMITED-TIME OFFER',
    heroGradient: 'linear-gradient(135deg, #7c2d12 0%, #b45309 55%, #d97706 100%)',
    glow: 'radial-gradient(circle at 88% 18%, rgba(253, 224, 71, 0.34), transparent 55%)',
    highlightBg: '#fffbeb',
    highlightBorder: '#fde68a',
    highlightText: '#92400e',
    highlightLabel: 'Exclusive store savings available now — apply deals in your bag',
    ctaGradient: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
    ctaShadow: '0 10px 24px rgba(180, 83, 9, 0.32)',
    HighlightIcon: Tag,
  },
  warning: {
    Icon: ShieldAlert,
    eyebrow: 'STORE ADVISORY',
    heroGradient: 'linear-gradient(135deg, #7f1d1d 0%, #b91c1c 55%, #dc2626 100%)',
    glow: 'radial-gradient(circle at 88% 18%, rgba(254, 202, 202, 0.3), transparent 55%)',
    highlightBg: '#fef2f2',
    highlightBorder: '#fecaca',
    highlightText: '#991b1b',
    highlightLabel: 'Please read carefully before completing payment or delivery',
    ctaGradient: 'linear-gradient(135deg, #dc2626 0%, #991b1b 100%)',
    ctaShadow: '0 10px 24px rgba(185, 28, 28, 0.32)',
  },
};

export function NoticeModalCard({
  modal,
  brandName = 'Our Store',
  fontSerif,
  buttonRadius = '12px',
  onAction,
  onClose,
  secondaryAction,
}) {
  const key = NOTICE_MODAL_TEMPLATES[modal?.template] ? modal.template : 'welcome';
  const tpl = NOTICE_MODAL_TEMPLATES[key];
  const vis = TEMPLATE_VISUALS[key] || TEMPLATE_VISUALS.welcome;
  const Icon = vis.Icon;
  const HighlightIcon = vis.HighlightIcon || Icon;

  return (
    <div
      style={{
        borderRadius: 22,
        overflow: 'hidden',
        background: '#ffffff',
        border: `1px solid ${tpl.accentBorder}`,
        boxShadow: '0 28px 70px rgba(15, 23, 42, 0.28)',
        position: 'relative',
        animation: 'amfModalPop .28s cubic-bezier(.16, 1, .3, 1) both',
        textAlign: 'left',
      }}
    >
      <style>{MODAL_STYLE_CSS}</style>
      <div
        style={{
          position: 'relative',
          background: vis.heroGradient,
          color: '#ffffff',
          padding: '26px 24px 24px',
          overflow: 'hidden',
        }}
      >
        <div
          aria-hidden='true'
          style={{
            position: 'absolute',
            inset: 0,
            background: vis.glow,
            pointerEvents: 'none',
          }}
        />
        <div
          aria-hidden='true'
          style={{
            position: 'absolute',
            right: -28,
            top: -28,
            width: 132,
            height: 132,
            borderRadius: '50%',
            border: '1px solid rgba(255,255,255,0.16)',
            pointerEvents: 'none',
          }}
        />
        <div
          aria-hidden='true'
          style={{
            position: 'absolute',
            right: -8,
            top: -8,
            width: 84,
            height: 84,
            borderRadius: '50%',
            border: '1px solid rgba(255,255,255,0.12)',
            pointerEvents: 'none',
          }}
        />
        {onClose && (
          <button
            type='button'
            aria-label='Close notification'
            onClick={onClose}
            style={{
              position: 'absolute',
              top: 14,
              right: 14,
              zIndex: 2,
              border: '1px solid rgba(255,255,255,0.28)',
              background: 'rgba(15, 23, 42, 0.24)',
              backdropFilter: 'blur(6px)',
              color: '#ffffff',
              borderRadius: 999,
              width: 32,
              height: 32,
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        )}

        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, paddingRight: 32 }}>
          <div
            style={{
              width: 46,
              height: 46,
              borderRadius: 14,
              background: 'rgba(255,255,255,0.18)',
              border: '1px solid rgba(255,255,255,0.28)',
              backdropFilter: 'blur(8px)',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
            }}
          >
            <Icon size={22} color='#ffffff' />
          </div>
          <div style={{ display: 'grid', gap: 4 }}>
            <span
              style={{
                display: 'inline-block',
                width: 'fit-content',
                fontSize: 10,
                fontWeight: 800,
                letterSpacing: '0.14em',
                padding: '3px 10px',
                borderRadius: 999,
                background: 'rgba(255,255,255,0.2)',
                color: '#ffffff',
              }}
            >
              {String(modal?.badge || tpl.badge).toUpperCase()}
            </span>
            <small style={{ fontSize: 11, color: 'rgba(255,255,255,0.82)', fontWeight: 600, letterSpacing: '0.06em' }}>
              {brandName} · {vis.eyebrow}
            </small>
          </div>
        </div>

        <h2
          style={{
            position: 'relative',
            margin: 0,
            fontSize: 24,
            lineHeight: 1.2,
            fontWeight: 700,
            color: '#ffffff',
            fontFamily: fontSerif || 'Georgia, serif',
            paddingRight: 20,
          }}
        >
          {modal?.title || tpl.defaultTitle}
        </h2>
      </div>

      <div style={{ padding: '22px 24px 24px', display: 'grid', gap: 16 }}>
        <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.65, color: '#334155' }}>
          {modal?.message || tpl.defaultMessage}
        </p>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            padding: '10px 12px',
            borderRadius: 11,
            background: vis.highlightBg,
            border: `1px solid ${vis.highlightBorder}`,
            color: vis.highlightText,
            fontSize: 12,
            fontWeight: 600,
            lineHeight: 1.4,
          }}
        >
          <HighlightIcon size={15} style={{ flexShrink: 0 }} />
          <span>{vis.highlightLabel}</span>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type='button'
            onClick={onAction || onClose}
            style={{
              flex: '1 1 180px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              background: vis.ctaGradient,
              color: '#ffffff',
              border: 0,
              borderRadius: buttonRadius || '12px',
              padding: '13px 20px',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
              boxShadow: vis.ctaShadow,
            }}
          >
            <span>{modal?.ctaLabel || tpl.defaultCta}</span>
            <ArrowRight size={16} />
          </button>
          {secondaryAction}
        </div>
      </div>
    </div>
  );
}

export default function FancyNoticeModal({
  modal,
  brandName,
  fontSerif,
  buttonRadius,
  onClose,
}) {
  return (
    <div
      role='dialog'
      aria-modal='true'
      aria-label={modal?.title || 'Store notification'}
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9998,
        background: 'rgba(15, 23, 42, 0.62)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        animation: 'amfModalFade .2s ease both',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 460 }}
      >
        <NoticeModalCard
          modal={modal}
          brandName={brandName}
          fontSerif={fontSerif}
          buttonRadius={buttonRadius}
          onClose={onClose}
          onAction={onClose}
        />
      </div>
    </div>
  );
}
