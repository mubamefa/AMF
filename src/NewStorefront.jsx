import React, { useEffect, useState } from 'react';
import StorefrontView from './StorefrontView';
import {
  DEFAULT_AVAILABILITY,
  dayShortFromIso,
  generateTimeSlots,
  industryKeyFor,
  isServiceBusiness,
  nextAvailableDateIso,
} from './StorefrontAtelier';
import './AtelierStyles.css';
import {
  evaluateCartProductDiscounts,
  formatVariantLabel,
  normalizeNoticeModal,
} from './storeExtras';

const SIZEABLE_ITEM_RE = /cloth|fashion|apparel|wear|dress|shirt|trouser|jean|pant|skirt|gown|suit|ankara|kaftan|shoe|footwear|sneaker|heel|sandal|boot|loafer|slipper|tailor|jersey|hoodie|jacket|bag|cap|hat/i;
const money = value => '₦' + Number(value || 0).toLocaleString('en-NG');
const whatsapp = value => {
  let number = String(value || '').replace(/\D/g, '');
  if (number.startsWith('0')) number = '234' + number.slice(1);
  return number ? 'https://wa.me/' + number : '';
};

const storeMotionCss = `
@keyframes mileKen{from{transform:scale(1) translate3d(0,0,0)}to{transform:scale(1.14) translate3d(-1.5%,-1%,0)}}
@keyframes mileRise{from{opacity:0;transform:translate3d(0,28px,0)}to{opacity:1;transform:none}}
@keyframes mileFade{from{opacity:0}to{opacity:1}}
@keyframes mileFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
.mile-hero{position:relative;overflow:hidden;isolation:isolate}
.mile-hero-media{position:absolute;inset:0;z-index:-1;overflow:hidden}
.mile-hero-media img{width:100%;height:100%;object-fit:cover;opacity:.34;animation:mileKen 22s ease-in-out infinite alternate}
.mile-hero h1{animation:mileRise .9s cubic-bezier(.2,.7,.2,1) .1s both}
.mile-hero p{animation:mileRise .9s cubic-bezier(.2,.7,.2,1) .25s both}
.mile-hero button{animation:mileRise .9s cubic-bezier(.2,.7,.2,1) .4s both}
.mile-hero-note{animation:mileFloat 5s ease-in-out infinite}
.mile-product-card{animation:mileRise .7s cubic-bezier(.2,.7,.2,1) both;transition:transform .35s ease,box-shadow .35s ease}
.mile-product-card:nth-child(2){animation-delay:.08s}
.mile-product-card:nth-child(3){animation-delay:.16s}
.mile-product-card:nth-child(4){animation-delay:.24s}
.mile-product-card:nth-child(5){animation-delay:.32s}
.mile-product-card:nth-child(n+6){animation-delay:.4s}
.mile-product-card:hover{transform:translateY(-6px);box-shadow:0 18px 40px rgba(0,0,0,.14)}
.mile-product-photo{overflow:hidden}
.mile-product-photo img{transition:transform .8s cubic-bezier(.2,.7,.2,1)}
.mile-product-card:hover .mile-product-photo img{transform:scale(1.08)}
.mile-add,.mile-primary{transition:transform .2s ease,box-shadow .2s ease}
.mile-add:hover,.mile-primary:hover{transform:translateY(-2px)}
.mile-add:active,.mile-primary:active{transform:scale(.97)}
.mile-collection,.mile-newsletter,.mile-store-footer{animation:mileFade .9s ease both}
.mile-pay-options{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.mile-pay-options button{border:1px solid currentColor;background:transparent;padding:10px 14px;border-radius:999px;cursor:pointer;font:inherit;opacity:.65}
.mile-pay-options button.active{opacity:1;background:#111;color:#fff}
.mile-ownerbar{position:relative;z-index:60}
.mile-announce{text-align:center;font-size:12px;letter-spacing:.08em;padding:9px 16px;background:var(--mile-accent);color:#fff}
.mile-nav-left{display:flex;align-items:center;gap:22px}
.mile-links{display:flex;gap:22px}
.mile-links button{font-size:12px;letter-spacing:.1em;text-transform:uppercase;opacity:.8;padding:6px 0;border-bottom:2px solid transparent}
.mile-links button:hover{opacity:1;border-bottom-color:var(--mile-accent)}
@media(min-width:901px){.mile-menu-btn{display:none}}
@media(max-width:900px){.mile-links{display:none}}
.mile-product-page{max-width:1180px;margin:0 auto;padding:36px 5vw 90px}
.mile-pp-grid{display:grid;grid-template-columns:1.05fr .95fr;gap:clamp(24px,5vw,64px);margin-top:24px;align-items:start}
.mile-pp-media{background:var(--mile-wash);border-radius:20px;overflow:hidden;aspect-ratio:4/5;display:grid;place-items:center;font:120px Georgia,serif;color:#bbb;position:sticky;top:96px}
.mile-pp-media img{width:100%;height:100%;object-fit:cover;display:block}
.mile-pp-info{display:grid;gap:16px;align-content:start}
.mile-pp-info small{font-size:11px;letter-spacing:.18em;color:var(--mile-muted);text-transform:uppercase}
.mile-pp-info h1{font:600 clamp(30px,4vw,48px)/1.05 Georgia,serif;margin:0;letter-spacing:-.02em}
.mile-pp-price{font-size:26px;font-weight:700}
.mile-pp-info p{color:var(--mile-muted);line-height:1.75;margin:0}
.mile-pp-sizes{display:flex;flex-wrap:wrap;gap:10px}
.mile-pp-sizes button{min-width:54px;padding:12px 16px;border:1px solid var(--mile-line);background:transparent;color:inherit;border-radius:10px;font-weight:600}
.mile-pp-sizes button.active{background:var(--mile-ink);color:var(--mile-paper);border-color:var(--mile-ink)}
.mile-pp-actions{display:flex;flex-wrap:wrap;gap:12px}
.mile-pp-share{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding-top:14px;border-top:1px solid var(--mile-line);font-size:13px;color:var(--mile-muted)}
.mile-pp-share a,.mile-pp-share button{border:1px solid var(--mile-line);border-radius:999px;padding:9px 14px;background:transparent;color:inherit;text-decoration:none;font:inherit;font-size:13px;cursor:pointer}
.mile-pp-related{margin-top:70px}
.mile-pp-related h2{font:600 28px Georgia,serif;margin:0 0 20px}
@media(max-width:860px){.mile-pp-grid{grid-template-columns:1fr}.mile-pp-media{position:static}}
.mile-welcome{position:fixed;inset:0;z-index:40;overflow:auto;isolation:isolate;padding:72px 20px 40px;display:flex;align-items:center;justify-content:center;background:#fbf8f3;color:#1b1713;animation:mileFade .6s ease both}
.mile-welcome-bg{position:absolute;inset:0;overflow:hidden;z-index:-1}
.mile-welcome-bg img{width:100%;height:100%;object-fit:cover;opacity:.28;animation:mileKen 24s ease-in-out infinite alternate}
.mile-welcome-card{position:relative;max-width:880px;width:100%;display:grid;gap:18px;text-align:center}
.mile-welcome small{letter-spacing:.2em;font-size:12px;opacity:.7}
.mile-welcome h1{font-size:clamp(38px,8vw,76px);line-height:1;margin:0;animation:mileRise .9s cubic-bezier(.2,.7,.2,1) both}
.mile-welcome-tag{font-size:clamp(18px,3vw,24px);opacity:.85;margin:0;animation:mileRise .9s cubic-bezier(.2,.7,.2,1) .15s both}
.mile-welcome-about{max-width:680px;margin:0 auto;line-height:1.7;animation:mileRise .9s cubic-bezier(.2,.7,.2,1) .3s both}
.mile-welcome-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;animation:mileRise .9s cubic-bezier(.2,.7,.2,1) .45s both}
.mile-welcome-facts div{background:rgba(255,255,255,.75);border:1px solid rgba(0,0,0,.08);border-radius:16px;padding:14px;text-align:left}
.mile-welcome-facts b{display:block;font-size:13px;margin-bottom:4px}
.mile-welcome-facts span{font-size:13px;opacity:.8;line-height:1.5}
.mile-welcome-picks{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;animation:mileRise .9s cubic-bezier(.2,.7,.2,1) .6s both}
.mile-welcome-picks figure{margin:0;width:140px;text-align:left}
.mile-welcome-picks img{width:140px;height:140px;object-fit:cover;border-radius:14px;display:block;animation:mileFloat 6s ease-in-out infinite}
.mile-welcome-picks figcaption{font-size:12px;margin-top:6px}
.mile-welcome .mile-primary{justify-self:center;font-size:16px;padding:14px 28px;animation:mileRise .9s cubic-bezier(.2,.7,.2,1) .75s both}
@keyframes mileSpot{from{opacity:0;transform:scale(.94) rotate(-2deg)}to{opacity:1;transform:none}}
@keyframes mileNudge{0%,100%{transform:translateX(0)}50%{transform:translateX(6px)}}
@keyframes mileBeat{0%,100%{transform:scale(1)}50%{transform:scale(1.04)}}
.mile-welcome::before{content:'';position:absolute;inset:0;z-index:-1;background:radial-gradient(60% 50% at 80% 20%,color-mix(in srgb,var(--mile-accent) 28%,transparent),transparent 70%),radial-gradient(50% 40% at 10% 90%,color-mix(in srgb,var(--mile-accent) 18%,transparent),transparent 70%);animation:mileFade 1.2s ease both}
.mile-welcome-card{max-width:1120px;grid-template-columns:1.1fr .9fr;gap:40px;text-align:left;align-items:center}
.mile-welcome-copy{display:grid;gap:16px;justify-items:start;min-width:0}
.mile-welcome .mile-welcome-kicker{color:var(--mile-accent);font-weight:700;letter-spacing:.24em;opacity:1}
.mile-welcome-about{margin:0;max-width:56ch;font-size:17px}
.mile-welcome-cta{display:flex;flex-wrap:wrap;gap:12px;align-items:center;animation:mileRise .9s cubic-bezier(.2,.7,.2,1) .4s both}
.mile-welcome .mile-enter{display:inline-flex;align-items:center;gap:12px;font-size:17px;padding:16px 30px;border-radius:999px;background:var(--mile-accent);color:#fff;box-shadow:0 14px 34px rgba(0,0,0,.22);animation:mileRise .9s cubic-bezier(.2,.7,.2,1) .4s both,mileBeat 2.4s ease-in-out 1.5s infinite}
.mile-enter span{display:inline-block;animation:mileNudge 1.2s ease-in-out infinite}
.mile-ghost{background:transparent;border:1.5px solid currentColor;color:inherit;border-radius:999px;padding:15px 24px;font:inherit;cursor:pointer;transition:transform .2s}
.mile-ghost:hover{transform:translateY(-2px)}
.mile-welcome-facts{grid-template-columns:repeat(auto-fit,minmax(160px,1fr));width:100%}
.mile-welcome-stage{position:relative;display:grid;gap:14px;justify-items:center}
.mile-spot{margin:0;position:relative;width:min(100%,380px);aspect-ratio:4/5;border-radius:28px;overflow:hidden;box-shadow:0 30px 70px rgba(0,0,0,.28);animation:mileSpot .9s cubic-bezier(.2,.7,.2,1) both}
.mile-spot img{width:100%;height:100%;object-fit:cover;animation:mileKen 9s ease-in-out infinite alternate}
.mile-spot figcaption{position:absolute;left:14px;right:14px;bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;background:rgba(255,255,255,.92);color:#1b1713;border-radius:16px;padding:12px 14px}
.mile-spot figcaption span{font-weight:800;color:var(--mile-accent)}
.mile-spot-thumbs{display:flex;gap:10px}
.mile-spot-thumbs button{width:54px;height:54px;padding:0;border:2px solid transparent;border-radius:14px;overflow:hidden;cursor:pointer;opacity:.6;transition:all .25s;background:none}
.mile-spot-thumbs button.active{opacity:1;border-color:var(--mile-accent);transform:translateY(-3px)}
.mile-spot-thumbs img{width:100%;height:100%;object-fit:cover;display:block}
.mile-spot-empty{width:min(100%,320px);aspect-ratio:1;border-radius:28px;display:grid;place-items:center;font-size:120px;font-weight:800;color:#fff;background:var(--mile-accent)}
@media(max-width:860px){.mile-welcome-card{grid-template-columns:1fr;text-align:center}.mile-welcome-copy{justify-items:center}.mile-welcome-stage{order:-1}.mile-spot{width:min(70%,300px)}.mile-welcome-cta{justify-content:center}}
main.mile-store .mile-store-nav{backdrop-filter:saturate(1.2) blur(8px)}
main.mile-store input,main.mile-store select,main.mile-store textarea{border-radius:10px;transition:border-color .2s,box-shadow .2s}
main.mile-store input:focus,main.mile-store select:focus,main.mile-store textarea:focus{outline:none;border-color:var(--mile-accent);box-shadow:0 0 0 3px rgba(128,128,128,.25)}
main.mile-store .mile-cart-layout{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(280px,1fr);gap:28px;align-items:start}
main.mile-store .mile-summary{position:sticky;top:90px;border-radius:18px;padding:22px;box-shadow:0 14px 40px rgba(0,0,0,.08)}
main.mile-store .mile-cart-item{display:flex;gap:14px;align-items:center;padding:14px 0;border-bottom:1px solid rgba(128,128,128,.2)}
main.mile-store .mile-cart-thumb{width:84px;height:84px;border-radius:14px;overflow:hidden;flex:none}
main.mile-store .mile-cart-thumb img{width:100%;height:100%;object-fit:cover}
main.mile-store .mile-checkout-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
main.mile-store .mile-checkout-fields .wide{grid-column:1/-1}
main.mile-store .mile-product-dialog{border-radius:22px;overflow:hidden;animation:mileSpot .5s both}
main.mile-store .mile-dialog-image img{width:100%;height:100%;object-fit:cover}
main.mile-store .mile-empty-results{text-align:center;padding:40px 0;opacity:.7}
main.mile-store .mile-store-footer{padding:48px max(24px,6vw)}
@media(max-width:820px){main.mile-store .mile-cart-layout{grid-template-columns:1fr}main.mile-store .mile-checkout-fields{grid-template-columns:1fr}main.mile-store .mile-summary{position:static}}
.mile-mobile-cart{display:none}
main.mile-store button:focus-visible,main.mile-store a:focus-visible{outline:2px solid var(--mile-accent);outline-offset:2px}
@media(max-width:860px){.mile-mobile-cart{display:block;position:fixed;left:12px;right:84px;bottom:14px;z-index:44;padding:15px 18px;border-radius:14px;background:var(--mile-ink);color:var(--mile-paper);border:0;font-weight:700;box-shadow:0 14px 30px rgba(0,0,0,.3)}}
@media(max-width:760px){.mile-hero-media img,.mile-hero-note,.mile-welcome-bg img,.mile-spot img{animation:none}.mile-product-card,.mile-collection,.mile-newsletter,.mile-store-footer{animation:none}.mile-welcome::before{display:none}.mile-store-nav,main.mile-store .mile-store-nav{backdrop-filter:none!important}.mile-spot{box-shadow:0 12px 30px rgba(0,0,0,.25)}.mile-chat .wa{animation:mileChatIn .7s both}}
@media (prefers-reduced-motion:reduce){.mile-store *{animation:none!important;transition:none!important}}
`;

const accentFor = category => {
  const c = String(category || '').toLowerCase();
  const has = words => words.some(w => c.includes(w));
  if (has(['fashion', 'cloth', 'apparel', 'shoe', 'wear'])) return '#c2602f';
  if (has(['beauty', 'cosmetic', 'hair', 'salon', 'skin', 'makeup']))
    return '#d0457f';
  if (has(['food', 'restaurant', 'cafe', 'bak', 'cater', 'drink', 'grocer']))
    return '#e0482d';
  if (has(['tech', 'electronic', 'phone', 'gadget', 'computer', 'software']))
    return '#3b82f6';
  if (has(['health', 'pharm', 'fitness', 'well', 'medical'])) return '#19a97f';
  if (has(['home', 'furniture', 'decor', 'estate', 'property', 'interior']))
    return '#b8893d';
  if (has(['educat', 'book', 'station', 'school', 'tutor'])) return '#7c5ce6';
  return '#2e9a73';
};
const tierCss = (selector, css) => css.split('@P').join(selector);
const starterCss = `
@P{background:#fffdf9;color:#2a2622;font-family:Georgia,'Times New Roman',serif}
@P .mile-store-nav{background:#fffdf9;color:#2a2622;border-bottom:1px solid rgba(0,0,0,.1)}
@P .mile-wordmark{font-style:italic;font-size:26px;letter-spacing:.01em}
@P .mile-hero{min-height:78vh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:96px 24px;gap:14px}
@P .mile-hero h1{font-weight:400;font-style:italic;font-size:clamp(40px,7vw,84px);line-height:1.04;max-width:14ch}
@P .mile-hero-media img{opacity:.22;filter:saturate(.8)}
@P .mile-primary{background:var(--mile-accent);color:#fff;border-radius:0;letter-spacing:.14em;text-transform:uppercase;font-size:12px;padding:14px 26px}
@P .mile-product-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:36px 28px}
@P .mile-product-card{background:transparent;border:0;box-shadow:none}
@P .mile-product-photo{aspect-ratio:4/5;border-radius:0}
@P .mile-product-photo img{width:100%;height:100%;object-fit:cover}
@P .mile-add{border-radius:0;border:1px solid var(--mile-accent);background:transparent;color:var(--mile-accent)}
@P .mile-categories button{border-radius:0;border:0;border-bottom:2px solid transparent;background:transparent}
@P .mile-categories button.active{border-bottom-color:var(--mile-accent)}
@P .mile-welcome h1{font-style:italic;font-weight:400}
`;
const businessCss = `
@P{background:#f4f6fb;color:#0f172a;font-family:'Segoe UI',Helvetica,Arial,sans-serif}
@P .mile-store-nav{background:var(--mile-accent);color:#fff;position:sticky;top:0;z-index:30;box-shadow:0 4px 18px rgba(0,0,0,.12)}
@P .mile-store-nav button,@P .mile-store-nav a{color:#fff}
@P .mile-wordmark{font-weight:800;letter-spacing:-.02em;font-size:22px}
@P .mile-hero{display:grid;grid-template-columns:1.05fr .95fr;align-items:center;gap:8px 48px;padding:64px max(24px,6vw);min-height:70vh}
@P .mile-hero>*:not(.mile-hero-media){grid-column:1}
@P .mile-hero-media{position:relative;inset:auto;z-index:0;grid-column:2;grid-row:1 / span 6;height:min(540px,68vh);border-radius:28px;box-shadow:0 30px 60px rgba(15,23,42,.22);transform:rotate(1.5deg)}
@P .mile-hero-media img{opacity:1;animation:none}
@P .mile-hero h1{font-weight:800;letter-spacing:-.03em;font-size:clamp(36px,5.4vw,68px);line-height:1.02}
@P .mile-hero>span{color:var(--mile-accent);font-weight:700;letter-spacing:.14em}
@P .mile-primary{background:var(--mile-accent);color:#fff;border-radius:12px;box-shadow:0 10px 24px rgba(0,0,0,.18)}
@P .mile-trustbar{display:flex;flex-wrap:wrap;gap:10px 28px;justify-content:center;padding:16px 24px;background:#fff;border-block:1px solid rgba(15,23,42,.08);font-size:14px;font-weight:600}
@P .mile-trustbar span::before{content:'✓ ';color:var(--mile-accent)}
@P .mile-product-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:18px}
@P .mile-product-card{background:#fff;border-radius:18px;box-shadow:0 8px 24px rgba(15,23,42,.08);overflow:hidden;padding:0 0 14px}
@P .mile-product-photo{aspect-ratio:1/1;border-radius:0}
@P .mile-product-photo img{width:100%;height:100%;object-fit:cover}
@P .mile-product-meta{padding:12px 14px 0}
@P .mile-add{background:var(--mile-accent);color:#fff;border:0;border-radius:10px;margin:10px 14px 0;width:calc(100% - 28px)}
@P .mile-categories button{border-radius:999px;border:1px solid rgba(15,23,42,.15);background:#fff}
@P .mile-categories button.active{background:var(--mile-accent);color:#fff;border-color:var(--mile-accent)}
@P .mile-welcome{background:#f4f6fb}
@P .mile-welcome h1{color:var(--mile-accent);font-weight:800;letter-spacing:-.03em}
@media(max-width:820px){@P .mile-hero{grid-template-columns:1fr}@P .mile-hero-media{grid-column:1;grid-row:auto;height:300px;order:-1;transform:none}}
`;
const proCss = `
@keyframes mileMarquee{to{transform:translateX(-50%)}}
@keyframes milePulse{0%{box-shadow:0 0 0 0 rgba(255,255,255,.35)}70%{box-shadow:0 0 0 16px rgba(255,255,255,0)}100%{box-shadow:0 0 0 0 rgba(255,255,255,0)}}
@P{background:#0b0b0e;color:#f4efe6;font-family:'Helvetica Neue',Arial,sans-serif}
@P .mile-store-nav{background:rgba(11,11,14,.88);backdrop-filter:blur(10px);color:#f4efe6;border-bottom:1px solid rgba(255,255,255,.1);position:sticky;top:0;z-index:30}
@P .mile-store-nav button,@P .mile-store-nav a{color:#f4efe6}
@P .mile-wordmark{text-transform:uppercase;letter-spacing:.28em;font-weight:800;font-size:15px}
@P .mile-hero{min-height:92vh;display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-start;padding:120px max(24px,6vw) 72px;gap:16px}
@P .mile-hero-media img{opacity:.85;filter:contrast(1.05) saturate(1.1)}
@P .mile-hero-media::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,11,14,.1) 0%,rgba(11,11,14,.55) 55%,#0b0b0e 100%)}
@P .mile-hero h1{font-size:clamp(46px,10vw,132px);line-height:.92;text-transform:uppercase;letter-spacing:-.03em;font-weight:900;max-width:12ch;color:#fff}
@P .mile-hero p{max-width:52ch;color:rgba(244,239,230,.82);font-size:18px}
@P .mile-hero>span{color:var(--mile-accent);letter-spacing:.3em;font-weight:700}
@P .mile-primary{background:var(--mile-accent);color:#0b0b0e;border-radius:0;text-transform:uppercase;letter-spacing:.16em;font-weight:800;padding:16px 30px;animation:milePulse 2.4s infinite}
@P .mile-ticker{overflow:hidden;white-space:nowrap;border-block:1px solid rgba(255,255,255,.12);padding:14px 0;text-transform:uppercase;letter-spacing:.3em;font-size:12px;color:var(--mile-accent)}
@P .mile-ticker div{display:inline-block;animation:mileMarquee 30s linear infinite}
@P .mile-ticker span{padding-right:2em}
@P .mile-rail{padding:40px max(24px,6vw) 0}
@P .mile-rail>div{display:flex;gap:16px;overflow-x:auto;padding:14px 0}
@P .mile-rail button{flex:0 0 220px;background:#15151a;border:1px solid rgba(255,255,255,.1);color:inherit;text-align:left;padding:0 0 12px;cursor:pointer;transition:transform .35s,border-color .35s}
@P .mile-rail button:hover{transform:translateY(-6px);border-color:var(--mile-accent)}
@P .mile-rail img{width:100%;height:240px;object-fit:cover;display:block}
@P .mile-rail b,@P .mile-rail em{display:block;padding:8px 12px 0;font-style:normal}
@P .mile-product-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:22px}
@P .mile-product-card{background:#15151a;border:1px solid rgba(255,255,255,.08);color:#f4efe6;border-radius:0}
@P .mile-product-photo{aspect-ratio:3/4;border-radius:0}
@P .mile-product-photo img{width:100%;height:100%;object-fit:cover}
@P .mile-add{background:transparent;color:var(--mile-accent);border:1px solid var(--mile-accent);border-radius:0;text-transform:uppercase;letter-spacing:.14em}
@P .mile-add:hover{background:var(--mile-accent);color:#0b0b0e}
@P .mile-categories button{background:transparent;color:#f4efe6;border:1px solid rgba(255,255,255,.2);border-radius:0;text-transform:uppercase;letter-spacing:.12em;font-size:12px}
@P .mile-categories button.active{background:var(--mile-accent);color:#0b0b0e;border-color:var(--mile-accent)}
@P .mile-section-heading h2{font-size:clamp(28px,5vw,56px);text-transform:uppercase;letter-spacing:-.02em}
@P .mile-search-inline,@P input,@P select,@P textarea{background:#15151a;color:#f4efe6;border:1px solid rgba(255,255,255,.2)}
@P .mile-newsletter{background:#15151a;color:#f4efe6}
@P .mile-store-footer{background:#050507;color:#cfc9bd}
@P .mile-cart-page,@P .mile-summary,@P .mile-payment-note,@P .mile-checkout-fields{color:#f4efe6}
@P .mile-summary{background:#15151a;border:1px solid rgba(255,255,255,.1)}
@P .mile-product-dialog,@P .mile-drawer,@P .mile-search-dialog{background:#15151a;color:#f4efe6}
@P .mile-welcome{background:#0b0b0e;color:#f4efe6}
@P .mile-welcome-facts div{background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.12)}
@P .mile-welcome h1{text-transform:uppercase;letter-spacing:-.03em;font-weight:900}
`;
const themeCss = `
main.mile-store.mile-theme-dark{--mile-paper:#0e1012;--mile-wash:#16191c;--mile-line:#272b2f;--mile-ink:#eceae4;--mile-muted:#9ba19b;background:#0e1012;color:#eceae4}
main.mile-store.mile-theme-dark.mile-design-editorial .mile-store-nav{background:rgba(14,16,18,.92);color:#eceae4;border-bottom-color:#272b2f}
main.mile-store.mile-theme-dark.mile-design-editorial .mile-store-nav button{color:#eceae4}
main.mile-store.mile-theme-dark.mile-design-grid{background:#0b0e14}
main.mile-store.mile-theme-dark.mile-design-grid .mile-trustbar{background:#12161e;color:#e5e9f2;border-color:#232a37}
main.mile-store.mile-theme-dark .mile-hero{background:#14171a;color:#eceae4}
main.mile-store.mile-theme-dark.mile-design-grid .mile-hero{background:#0f141c}
main.mile-store.mile-theme-dark.mile-design-service .mile-hero{background:#0b0b0e}
main.mile-store.mile-theme-dark .mile-hero h1{color:#f4f1ea}
main.mile-store.mile-theme-dark .mile-hero p{color:#b4b9b2}
main.mile-store.mile-theme-dark .mile-product-card{background:#15181b;border-color:#272b2f;color:#eceae4;box-shadow:none}
main.mile-store.mile-theme-dark.mile-design-editorial .mile-product-card{background:transparent}
main.mile-store.mile-theme-dark .mile-product-photo{background:#16191c}
main.mile-store.mile-theme-dark .mile-product-photo>span{background:linear-gradient(140deg,#1d2125,#101214);color:#555}
main.mile-store.mile-theme-dark .mile-categories button,main.mile-store.mile-theme-dark .mile-search-inline{background:#15181b;border-color:#272b2f;color:#eceae4}
main.mile-store.mile-theme-dark .mile-categories button.active{background:var(--mile-accent);color:#fff;border-color:var(--mile-accent)}
main.mile-store.mile-theme-dark .mile-add{background:transparent;color:#eceae4;border-color:#3a3f44}
main.mile-store.mile-theme-dark .mile-newsletter,main.mile-store.mile-theme-dark .mile-summary,main.mile-store.mile-theme-dark .mile-payment-note,main.mile-store.mile-theme-dark .mile-empty-results{background:#16191c;color:#eceae4}
main.mile-store.mile-theme-dark .mile-store-footer{background:#0a0b0d;color:#bfc4be;border-color:#272b2f}
main.mile-store.mile-theme-dark input,main.mile-store.mile-theme-dark select,main.mile-store.mile-theme-dark textarea{background:#16191c;color:#eceae4;border:1px solid #2c3136}
main.mile-store.mile-theme-dark .mile-cart-item,main.mile-store.mile-theme-dark .mile-summary hr{border-color:#272b2f}
main.mile-store.mile-theme-dark .mile-ghost{color:#eceae4}
main.mile-store.mile-theme-dark .mile-primary{background:var(--mile-accent);color:#fff}
main.mile-store.mile-theme-dark .mile-drawer,main.mile-store.mile-theme-dark .mile-search-dialog{background:#15181b;color:#eceae4}
main.mile-store.mile-theme-dark .mile-drawer button,main.mile-store.mile-theme-dark .mile-drawer a{background:#15181b;color:#eceae4;border-color:#272b2f}
main.mile-store.mile-theme-dark .mile-pp-media{background:#16191c}
main.mile-store.mile-theme-light.mile-design-service{--mile-paper:#fff;--mile-wash:#f3f1ec;--mile-line:#e5e2db;--mile-ink:#15171a;--mile-muted:#6c706a;background:#faf8f4;color:#15171a}
main.mile-store.mile-theme-light.mile-design-service .mile-store-nav{background:rgba(250,248,244,.92);color:#15171a;border-bottom:1px solid #e5e2db}
main.mile-store.mile-theme-light.mile-design-service .mile-store-nav button,main.mile-store.mile-theme-light.mile-design-service .mile-store-nav a{color:#15171a}
main.mile-store.mile-theme-light.mile-design-service .mile-hero-media::after{background:linear-gradient(180deg,rgba(0,0,0,.25),rgba(0,0,0,.6))}
main.mile-store.mile-theme-light.mile-design-service .mile-ticker{border-color:#e5e2db}
main.mile-store.mile-theme-light.mile-design-service .mile-rail button{background:#fff;border-color:#e5e2db;color:#15171a}
main.mile-store.mile-theme-light.mile-design-service .mile-product-card{background:#fff;border-color:#e5e2db;color:#15171a}
main.mile-store.mile-theme-light.mile-design-service .mile-add{color:var(--mile-accent);border-color:var(--mile-accent)}
main.mile-store.mile-theme-light.mile-design-service .mile-add:hover{background:var(--mile-accent);color:#fff}
main.mile-store.mile-theme-light.mile-design-service .mile-categories button{color:#15171a;border-color:#d9d6ce}
main.mile-store.mile-theme-light.mile-design-service .mile-categories button.active{background:var(--mile-accent);color:#fff;border-color:var(--mile-accent)}
main.mile-store.mile-theme-light.mile-design-service input,main.mile-store.mile-theme-light.mile-design-service select,main.mile-store.mile-theme-light.mile-design-service textarea,main.mile-store.mile-theme-light.mile-design-service .mile-search-inline{background:#fff;color:#15171a;border:1px solid #d9d6ce}
main.mile-store.mile-theme-light.mile-design-service .mile-newsletter{background:#f1eee8;color:#15171a}
main.mile-store.mile-theme-light.mile-design-service .mile-summary{background:#fff;color:#15171a;border:1px solid #e5e2db}
main.mile-store.mile-theme-light.mile-design-service .mile-cart-page,main.mile-store.mile-theme-light.mile-design-service .mile-payment-note,main.mile-store.mile-theme-light.mile-design-service .mile-checkout-fields{color:#15171a}
main.mile-store.mile-theme-light.mile-design-service .mile-drawer,main.mile-store.mile-theme-light.mile-design-service .mile-search-dialog{background:#fff;color:#15171a}
main.mile-store.mile-theme-light.mile-design-service .mile-welcome{background:#faf8f4;color:#15171a}
main.mile-store.mile-theme-light.mile-design-service .mile-welcome-facts div{background:#fff;border-color:#e5e2db}
main.mile-store.mile-theme-light.mile-design-service .mile-ghost{color:#15171a}
`;
const fontsCss = `@import url('https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,wght@0,500;0,600;1,500&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=Manrope:wght@400;500;600;700;800&family=Inter:wght@400;500;600&display=swap');`;
const FONT = {
  bodoni: `'Bodoni Moda', Georgia, serif`,
  cormorant: `'Cormorant Garamond', Georgia, serif`,
  playfair: `'Playfair Display', Georgia, serif`,
  manrope: `'Manrope', 'DM Sans', Arial, sans-serif`,
  inter: `'Inter', 'DM Sans', Arial, sans-serif`,
};
const palette = o => ({
  '--bg': o.bg,
  '--surface': o.surface,
  '--surface-2': o.surface2,
  '--ink': o.ink,
  '--muted': o.muted,
  '--line': o.line,
  '--accent': o.accent,
  '--accent-ink': o.accentInk,
  '--nav-bg': o.navBg,
  '--footer-bg': o.footerBg,
  '--footer-ink': o.footerInk,
  '--hero-a': o.heroA,
  '--hero-b': o.heroB,
  '--radius': o.radius,
  '--btn-radius': o.btn,
  '--card-shadow': o.shadow,
  '--font-display': o.display,
  '--font-body': o.body,
  '--img-ratio': o.ratio,
});
const both = (base, light, dark) => ({
  light: palette({ ...base, ...light }),
  dark: palette({ ...base, ...dark }),
});
const PALETTES = {
  fashion: both(
    { radius: '0px', btn: '0px', display: FONT.bodoni, body: FONT.inter, ratio: '4 / 5', heroA: '#2b2720', heroB: '#0f0e0b' },
    { bg: '#f6f3ec', surface: '#ffffff', surface2: '#efeadf', ink: '#16140f', muted: '#6d685d', line: '#ded8cb', accent: '#b08d4f', accentInk: '#ffffff', navBg: 'rgba(246,243,236,.92)', footerBg: '#ebe6da', footerInk: '#3a362d', shadow: '0 18px 50px rgba(20,16,8,.10)' },
    { bg: '#0e0d0b', surface: '#171512', surface2: '#1d1a16', ink: '#f3eee3', muted: '#a39d90', line: '#2b2823', accent: '#c9a665', accentInk: '#15110a', navBg: 'rgba(14,13,11,.9)', footerBg: '#080706', footerInk: '#b9b3a6', shadow: '0 18px 50px rgba(0,0,0,.5)' }
  ),
  beauty: both(
    { radius: '18px', btn: '10px', display: FONT.cormorant, body: FONT.inter, ratio: '1 / 1', heroA: '#e6cfae', heroB: '#a77e55', accentInk: '#2b2018' },
    { bg: '#fbf6ee', surface: '#fffdf9', surface2: '#f4ebdf', ink: '#2b2018', muted: '#7a6b5e', line: '#e9dccb', accent: '#d8a35d', navBg: 'rgba(251,246,238,.92)', footerBg: '#f1e6d6', footerInk: '#4a3b2e', shadow: '0 16px 44px rgba(80,55,30,.12)' },
    { bg: '#16110d', surface: '#1f1812', surface2: '#261d16', ink: '#f4e8d8', muted: '#b7a48d', line: '#33281f', accent: '#d9a864', navBg: 'rgba(22,17,13,.9)', footerBg: '#0e0a07', footerInk: '#cbb9a1', shadow: '0 16px 44px rgba(0,0,0,.5)' }
  ),
  glam: both(
    { radius: '18px', btn: '999px', display: FONT.cormorant, body: FONT.inter, ratio: '4 / 5', heroA: '#3a1c26', heroB: '#0b0809' },
    { bg: '#fff6f7', surface: '#ffffff', surface2: '#ffe9ee', ink: '#2a1318', muted: '#8a6a72', line: '#f3d5dc', accent: '#e0577c', accentInk: '#ffffff', navBg: 'rgba(255,246,247,.92)', footerBg: '#ffe3ea', footerInk: '#5a2a36', shadow: '0 16px 44px rgba(160,60,90,.14)' },
    { bg: '#0b0809', surface: '#150f11', surface2: '#1b1316', ink: '#f7edef', muted: '#b79ea5', line: '#2a1d21', accent: '#ffc4d0', accentInk: '#2a1017', navBg: 'rgba(11,8,9,.9)', footerBg: '#060405', footerInk: '#c9b3b9', shadow: '0 0 44px rgba(255,150,170,.16)' }
  ),
  tech: both(
    { radius: '14px', btn: '12px', display: FONT.playfair, body: FONT.inter, ratio: '1 / 1', heroA: '#1b2a3a', heroB: '#0d1013' },
    { bg: '#fafaf8', surface: '#ffffff', surface2: '#f3f1ec', ink: '#16171a', muted: '#6b6f76', line: '#e6e3dc', accent: '#e5a966', accentInk: '#1d1408', navBg: 'rgba(250,250,248,.92)', footerBg: '#efece5', footerInk: '#3d4046', shadow: '0 16px 44px rgba(30,25,15,.10)' },
    { bg: '#0d1013', surface: '#151a1f', surface2: '#1a2026', ink: '#f2f4f6', muted: '#9aa4ad', line: '#242c33', accent: '#6db3ff', accentInk: '#06121f', navBg: 'rgba(13,16,19,.9)', footerBg: '#080a0c', footerInk: '#a7b0b8', shadow: '0 18px 50px rgba(0,0,0,.5)' }
  ),
  grocery: both(
    { radius: '20px', btn: '999px', display: FONT.manrope, body: FONT.manrope, ratio: '1 / 1', heroA: '#176b43', heroB: '#8be04e', accentInk: '#ffffff' },
    { bg: '#f3f7f1', surface: '#ffffff', surface2: '#e7f1e4', ink: '#0f2a1e', muted: '#5b7266', line: '#dbe8d8', accent: '#176b43', navBg: 'rgba(243,247,241,.92)', footerBg: '#0f2a1e', footerInk: '#c7dccf', shadow: '0 14px 40px rgba(20,80,50,.12)' },
    { bg: '#0b1710', surface: '#12231a', surface2: '#173024', ink: '#e8f5ec', muted: '#8fb09b', line: '#1f3a2b', accent: '#8be04e', accentInk: '#0b1710', navBg: 'rgba(11,23,16,.9)', footerBg: '#07110b', footerInk: '#a9c8b4', shadow: '0 14px 40px rgba(0,0,0,.5)' }
  ),
  food: both(
    { radius: '12px', btn: '10px', display: FONT.manrope, body: FONT.manrope, ratio: '1 / 1', heroA: '#8a3b1a', heroB: '#2b1307', accentInk: '#ffffff' },
    { bg: '#ffffff', surface: '#ffffff', surface2: '#f6f3ee', ink: '#161616', muted: '#6b6a68', line: '#ece8e2', accent: '#c4491f', navBg: 'rgba(255,255,255,.94)', footerBg: '#161616', footerInk: '#cfcac2', shadow: '0 12px 34px rgba(40,25,10,.10)' },
    { bg: '#121110', surface: '#1a1816', surface2: '#201d1a', ink: '#f5efe6', muted: '#a89f93', line: '#2d2925', accent: '#e8643a', navBg: 'rgba(18,17,16,.9)', footerBg: '#0a0908', footerInk: '#b9b1a5', shadow: '0 12px 34px rgba(0,0,0,.5)' }
  ),
  general: both(
    { radius: '14px', btn: '10px', display: FONT.playfair, body: FONT.inter, ratio: '4 / 5', heroA: '#2b3a33', heroB: '#0f1512', accent: '#2e9a73', accentInk: '#ffffff' },
    { bg: '#faf8f4', surface: '#ffffff', surface2: '#f1ede5', ink: '#1a1b17', muted: '#6d7068', line: '#e4e0d6', navBg: 'rgba(250,248,244,.92)', footerBg: '#ece7dc', footerInk: '#3b3d36', shadow: '0 16px 44px rgba(30,30,20,.10)' },
    { bg: '#0f100e', surface: '#171815', surface2: '#1d1e1a', ink: '#efeee8', muted: '#a0a39a', line: '#2a2c27', navBg: 'rgba(15,16,14,.9)', footerBg: '#0a0b09', footerInk: '#b3b6ac', shadow: '0 16px 44px rgba(0,0,0,.5)' }
  ),
};
const familyOf = category => {
  const c = String(category || '').toLowerCase();
  const has = words => words.some(w => c.includes(w));
  if (has(['restaurant', 'fast food', 'bakery', 'cake', 'cater', 'drink', 'beverage', 'cafe', 'kitchen', 'food & ', 'food and'])) return 'food';
  if (has(['grocery', 'supermarket', 'agric', 'poultry', 'fish', 'farm', 'provision', 'frozen', 'water', 'wholesale'])) return 'grocery';
  if (has(['phone', 'electronic', 'tech', 'gadget', 'computer', 'laptop', 'software', 'digital', 'solar', 'appliance'])) return 'tech';
  if (has(['skincare', 'perfume', 'fragrance', 'herbal', 'health', 'pharm', 'wellness'])) return 'beauty';
  if (has(['beauty', 'cosmetic', 'makeup', 'hair', 'wig', 'salon', 'barb', 'spa', 'nail', 'lash'])) return 'glam';
  if (has(['fashion', 'cloth', 'apparel', 'shoe', 'foot', 'bag', 'jewel', 'tailor', 'ankara', 'fabric', 'wear', 'eyewear', 'gift'])) return 'fashion';
  return 'general';
};
const defaultTheme = (family, tier) =>
  family === 'glam'
    ? 'dark'
    : family === 'tech'
      ? tier === 'starter'
        ? 'light'
        : 'dark'
      : family === 'fashion' && tier === 'pro'
        ? 'dark'
        : 'light';
const iconFor = name => {
  const c = String(name || '').toLowerCase();
  const table = [['coat', '🧥'], ['knit', '🧣'], ['dress', '👗'], ['shirt', '👔'], ['shoe', '👟'], ['sneaker', '👟'], ['bag', '👜'], ['leather', '👜'], ['accessor', '🕶️'], ['jewel', '💍'], ['watch', '⌚'], ['phone', '📱'], ['laptop', '💻'], ['gadget', '🎧'], ['audio', '🎧'], ['skin', '🧴'], ['serum', '🧴'], ['hair', '💇'], ['wig', '💇'], ['makeup', '💄'], ['lip', '💄'], ['perfume', '🌸'], ['fragrance', '🌸'], ['bake', '🥐'], ['cake', '🎂'], ['drink', '🥤'], ['rice', '🍚'], ['meat', '🥩'], ['fish', '🐟'], ['egg', '🥚'], ['fruit', '🍎'], ['vegetable', '🥦'], ['grocer', '🧺'], ['pizza', '🍕'], ['burger', '🍔'], ['soup', '🍲'], ['salad', '🥗'], ['coffee', '☕'], ['furniture', '🛋️'], ['decor', '🪴'], ['book', '📚'], ['toy', '🧸'], ['baby', '🍼'], ['sport', '⚽'], ['car', '🚗'], ['tool', '🛠️'], ['pharm', '💊'], ['med', '💊']];
  const hit = table.find(([key]) => c.includes(key));
  return hit ? hit[1] : '◆';
};
const designCss = `
main.mile-store{--mile-paper:var(--bg);--mile-ink:var(--ink);--mile-muted:var(--muted);--mile-line:var(--line);--mile-wash:var(--surface-2);--mile-accent:var(--accent);background:var(--bg);color:var(--ink);font-family:var(--font-body)}
main.mile-store h1,main.mile-store h2,main.mile-store h3{font-family:var(--font-display);font-weight:500;letter-spacing:-.01em}
main.mile-store .mile-announce{background:var(--ink);color:var(--bg);font-size:11px;letter-spacing:.14em;text-transform:uppercase;padding:9px 16px}
main.mile-store .mile-store-nav{background:var(--nav-bg);color:var(--ink);border-bottom:1px solid var(--line);height:76px;position:sticky;top:0;z-index:30;backdrop-filter:blur(10px)}
main.mile-store .mile-store-nav button,main.mile-store .mile-store-nav a{color:inherit}
main.mile-store .mile-wordmark{font-family:var(--font-display);font-size:20px;letter-spacing:.16em;text-transform:uppercase;font-weight:600}
main.mile-store .mile-links button{font-size:11px;letter-spacing:.16em}
main.mile-store .mile-cart-link b{background:var(--accent);color:var(--accent-ink)}
main.mile-store .mile-primary{background:var(--accent);color:var(--accent-ink);border:0;border-radius:var(--btn-radius);min-height:52px;padding:0 28px;font-weight:700;letter-spacing:.06em;box-shadow:var(--card-shadow)}
main.mile-store .mile-ghost{border:1.5px solid currentColor;border-radius:var(--btn-radius);background:transparent;color:inherit}
main.mile-store .mile-hero{position:relative;isolation:isolate;overflow:hidden;display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-end;width:calc(100% - max(32px,8vw));max-width:1240px;min-height:430px;margin:28px auto 0;padding:clamp(28px,5vw,64px);border-radius:var(--radius);background:linear-gradient(135deg,var(--hero-a),var(--hero-b));color:#fff}
main.mile-store .mile-hero:after{content:none}
main.mile-store .mile-hero-media{position:absolute;inset:0;z-index:-1;overflow:hidden}
main.mile-store .mile-hero-media:after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,rgba(8,8,8,.74) 0,rgba(8,8,8,.2) 65%,rgba(8,8,8,.05))}
main.mile-store .mile-hero-media img{width:100%;height:100%;object-fit:cover;opacity:1}
main.mile-store .mile-hero>span{font-size:11px;letter-spacing:.3em;text-transform:uppercase;color:rgba(255,255,255,.85)}
main.mile-store .mile-hero h1{font-size:clamp(34px,5.4vw,66px);line-height:1.02;margin:14px 0 12px;max-width:13ch;color:#fff;text-shadow:none}
main.mile-store .mile-hero p{color:rgba(255,255,255,.86);max-width:46ch;font-size:16px;line-height:1.7;text-shadow:none}
main.mile-store .mile-hero-note{display:none}
main.mile-store .mile-hero .mile-primary{margin-top:22px}
main.mile-store .mile-float,main.mile-store .mile-heroStrip{display:none}
main.mile-store.tier-business .mile-hero{display:grid;grid-template-columns:1.05fr .95fr;gap:8px 56px;align-items:center;justify-content:normal;width:auto;max-width:none;margin:0;border-radius:0;min-height:68vh;padding:64px max(24px,6vw);background:var(--surface-2);color:var(--ink)}
main.mile-store.tier-business .mile-hero>*:not(.mile-hero-media):not(.mile-float){grid-column:1}
main.mile-store.tier-business .mile-hero-media{position:relative;inset:auto;z-index:0;grid-column:2;grid-row:1 / span 6;height:min(520px,66vh);border-radius:calc(var(--radius) * 1.5);box-shadow:var(--card-shadow)}
main.mile-store.tier-business .mile-hero-media:after{content:none}
main.mile-store.tier-business .mile-hero>span{color:var(--accent)}
main.mile-store.tier-business .mile-hero h1{color:var(--ink);max-width:14ch}
main.mile-store.tier-business .mile-hero p{color:var(--muted)}
main.mile-store.tier-business .mile-float{position:absolute;display:grid;gap:2px;background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:16px;padding:13px 17px;box-shadow:var(--card-shadow);font-size:13px;z-index:2}
main.mile-store.tier-business .mile-float b{font-size:14px}
main.mile-store.tier-business .mile-float small{color:var(--muted);font-size:10px;letter-spacing:.14em}
main.mile-store.tier-business .mile-float.one{right:max(18px,3vw);top:16%}
main.mile-store.tier-business .mile-float.two{right:calc(max(24px,6vw) + 40%);bottom:14%}
main.mile-store.tier-pro .mile-hero{width:auto;max-width:none;margin:0;border-radius:0;min-height:90vh;padding:150px max(24px,6vw) 170px;justify-content:flex-end}
main.mile-store.tier-pro .mile-hero-media:after{background:linear-gradient(180deg,rgba(0,0,0,.18),rgba(0,0,0,.35) 55%,var(--bg))}
main.mile-store.tier-pro .mile-hero h1{font-size:clamp(46px,9vw,118px);line-height:.95;text-transform:uppercase;letter-spacing:-.03em;max-width:12ch}
main.mile-store.tier-pro .mile-heroStrip{position:absolute;left:max(24px,6vw);right:max(24px,6vw);bottom:34px;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:18px;padding:20px 26px;background:rgba(10,10,10,.45);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(14px);border-radius:var(--radius);color:#fff;z-index:2}
main.mile-store.tier-pro .mile-heroStrip b{display:block;font-size:22px;font-family:var(--font-display);font-weight:500}
main.mile-store.tier-pro .mile-heroStrip span{font-size:11px;letter-spacing:.14em;text-transform:uppercase;opacity:.8}
main.mile-store .mile-trustbar{background:var(--surface);border-block:1px solid var(--line);color:var(--ink)}
main.mile-store .mile-ticker{border-block:1px solid var(--line);color:var(--accent)}
main.mile-store .mile-rail button{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);color:inherit}
main.mile-store .mile-catsec{padding:56px max(24px,6vw) 0}
main.mile-store .mile-catsec h2{margin:0 0 22px;text-align:center;letter-spacing:.2em;text-transform:uppercase;font-size:14px;font-family:var(--font-body);font-weight:700}
main.mile-store .mile-catrow{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:14px}
main.mile-store .mile-catrow button{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:20px 10px;display:grid;gap:10px;justify-items:center;color:var(--ink);font-weight:600;font-size:13px;transition:transform .25s,box-shadow .25s}
main.mile-store .mile-catrow button:hover{transform:translateY(-4px);box-shadow:var(--card-shadow)}
main.mile-store .mile-catrow i{font-style:normal;font-size:28px}
main.mile-store.family-grocery .mile-catrow button:nth-child(5n+1){background:#e4eefc}
main.mile-store.family-grocery .mile-catrow button:nth-child(5n+2){background:#fde4e0}
main.mile-store.family-grocery .mile-catrow button:nth-child(5n+3){background:#fff3c7}
main.mile-store.family-grocery .mile-catrow button:nth-child(5n+4){background:#e1f4e1}
main.mile-store.family-grocery .mile-catrow button:nth-child(5n+5){background:#efe4fa}
main.mile-store.family-grocery .mile-catrow button{color:#0f2a1e}
main.mile-store .mile-collection{padding:72px max(24px,6vw)}
main.mile-store .mile-section-heading h2{font-size:clamp(28px,3.6vw,46px)}
main.mile-store .mile-categories button{background:var(--surface);border:1px solid var(--line);color:var(--ink);border-radius:var(--btn-radius)}
main.mile-store .mile-categories button.active{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
main.mile-store .mile-search-inline{background:var(--surface);border:1px solid var(--line);color:var(--muted);border-radius:var(--btn-radius)}
main.mile-store .mile-product-grid{display:grid;gap:22px;grid-template-columns:repeat(3,minmax(0,1fr))}
main.mile-store.tier-business .mile-product-grid{grid-template-columns:repeat(4,minmax(0,1fr))}
main.mile-store.tier-pro .mile-product-grid{gap:28px}
main.mile-store .mile-product-card{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;box-shadow:none}
main.mile-store .mile-product-card:hover{transform:translateY(-5px);box-shadow:var(--card-shadow)}
main.mile-store .mile-product-photo{display:block;width:100%;aspect-ratio:var(--img-ratio);background:var(--surface-2);overflow:hidden}
main.mile-store .mile-product-photo>span{width:100%;height:100%;min-width:0;min-height:0;display:grid;place-items:center;background:none}
main.mile-store .mile-product-photo img{display:block;width:100%;height:100%;object-fit:cover;max-height:none}
main.mile-store .mile-product-meta{padding:14px 16px 4px}
main.mile-store .mile-product-meta h3{font-size:17px}
main.mile-store .mile-add{margin:10px 16px 16px;width:calc(100% - 32px);background:var(--ink);color:var(--bg);border:0;border-radius:var(--btn-radius);padding:13px;font-weight:600;letter-spacing:.05em}
main.mile-store .mile-add:hover{background:var(--accent);color:var(--accent-ink)}
main.mile-store.family-fashion .mile-product-meta{text-align:center;justify-content:center}
main.mile-store.family-grocery .mile-product-grid{grid-template-columns:repeat(5,minmax(0,1fr));gap:14px}
main.mile-store.family-grocery .mile-product-meta h3{font-size:14px}
main.mile-store.family-grocery .mile-add{background:transparent;color:var(--accent);border:1.5px solid var(--accent)}
main.mile-store.family-grocery .mile-add:hover{background:var(--accent);color:var(--accent-ink)}
main.mile-store.family-food .mile-product-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
main.mile-store.family-food .mile-product-card{display:grid;grid-template-columns:1fr 132px;grid-template-areas:'meta photo' 'add photo';align-items:center;padding:16px;gap:6px 14px}
main.mile-store.family-food .mile-product-photo{grid-area:photo;width:132px;height:132px;aspect-ratio:auto;border-radius:12px}
main.mile-store.family-food .mile-product-meta{grid-area:meta;padding:0;text-align:left}
main.mile-store.family-food .mile-add{grid-area:add;margin:0;width:auto;justify-self:start;padding:9px 18px;background:var(--accent);color:var(--accent-ink)}
main.mile-store .mile-newsletter{background:var(--surface-2);color:var(--ink)}
main.mile-store .mile-newsletter input{color:var(--ink)}
main.mile-store .mile-store-footer{background:var(--footer-bg);color:var(--footer-ink);border-top:1px solid var(--line)}
main.mile-store .mile-store-footer a,main.mile-store .mile-store-footer p,main.mile-store .mile-store-footer small{color:inherit}
main.mile-store .mile-cart-page,main.mile-store .mile-success{background:var(--bg);color:var(--ink)}
main.mile-store .mile-summary,main.mile-store .mile-payment-note{background:var(--surface-2);color:var(--ink);border:1px solid var(--line);border-radius:var(--radius)}
main.mile-store input,main.mile-store select,main.mile-store textarea{background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:calc(var(--radius) / 2 + 2px)}
main.mile-store .mile-cart-item{border-color:var(--line)}
main.mile-store .mile-pay-options button{border:1px solid var(--line);color:var(--ink);border-radius:var(--btn-radius);opacity:1}
main.mile-store .mile-pay-options button.active{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
main.mile-store .mile-back{color:var(--muted)}
main.mile-store .mile-welcome{background:var(--bg);color:var(--ink)}
main.mile-store .mile-welcome h1{font-family:var(--font-display);font-weight:500}
main.mile-store .mile-welcome .mile-enter{background:var(--accent);color:var(--accent-ink)}
main.mile-store .mile-welcome-facts div{background:var(--surface);border:1px solid var(--line)}
main.mile-store .mile-drawer,main.mile-store .mile-search-dialog{background:var(--surface);color:var(--ink)}
main.mile-store .mile-drawer button,main.mile-store .mile-drawer a{background:var(--surface);color:var(--ink);border-color:var(--line)}
main.mile-store .mile-pp-sizes button.active{background:var(--ink);color:var(--bg)}
main.mile-store .mile-ownerbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 14px;padding:10px max(16px,5vw);background:var(--surface-2);color:var(--ink);border-bottom:1px solid var(--line);font-size:13px;line-height:1.45}
main.mile-store .mile-ownerbar span{flex:1 1 320px}
main.mile-store .mile-ownerbar button{border:1.5px solid currentColor;background:transparent;color:inherit;border-radius:999px;padding:10px 18px;font-weight:700;font-size:13px;white-space:nowrap;cursor:pointer}
main.mile-store .mile-ownerbar button:first-of-type{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
@media(max-width:700px){main.mile-store .mile-ownerbar{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:12px 16px}main.mile-store .mile-ownerbar span{grid-column:1 / -1;text-align:center;font-size:12.5px}main.mile-store .mile-ownerbar button:only-of-type{grid-column:1 / -1}}
@media(max-width:1000px){main.mile-store .mile-product-grid,main.mile-store.tier-business .mile-product-grid,main.mile-store.family-grocery .mile-product-grid{grid-template-columns:repeat(2,minmax(0,1fr))}main.mile-store.family-food .mile-product-grid{grid-template-columns:1fr}}
@media(max-width:860px){main.mile-store .mile-hero{width:calc(100% - 24px);margin-top:16px;min-height:380px}main.mile-store.tier-business .mile-hero{grid-template-columns:1fr;padding:40px 22px;width:auto;margin:0}main.mile-store.tier-business .mile-hero-media{grid-column:1;grid-row:auto;height:280px;order:-1}main.mile-store.tier-business .mile-float{display:none}main.mile-store.tier-pro .mile-hero{width:auto;min-height:84vh;padding:110px 22px 210px;margin:0}main.mile-store.tier-pro .mile-heroStrip{left:16px;right:16px;grid-template-columns:1fr 1fr}main.mile-store .mile-catsec{padding-top:36px}main.mile-store .mile-collection{padding:48px 16px}}
`;
export { PALETTES, familyOf, defaultTheme, designTokens };
const PERSONALITIES = {
  airy: palette({ bg: '#faf9f6', surface: '#faf9f6', surface2: '#f1efe9', ink: '#1c1b19', muted: '#6f6d68', line: '#e3e0d8', accent: '#7a6a55', accentInk: '#ffffff', navBg: '#faf9f6', footerBg: '#faf9f6', footerInk: '#6f6d68', heroA: '#2a2825', heroB: '#2a2825', radius: '0px', btn: '0px', shadow: 'none', display: FONT.cormorant, body: FONT.inter, ratio: '4 / 5' }),
  warm: palette({ bg: '#f5eee2', surface: '#f5eee2', surface2: '#ece2d2', ink: '#3b2a1e', muted: '#7d6a58', line: '#dccfba', accent: '#b0502c', accentInk: '#ffffff', navBg: '#f5eee2', footerBg: '#f5eee2', footerInk: '#7d6a58', heroA: '#4a3426', heroB: '#4a3426', radius: '4px', btn: '4px', shadow: 'none', display: FONT.playfair, body: FONT.inter, ratio: '4 / 5' }),
  darkpink: palette({ bg: '#0e0e0f', surface: '#0e0e0f', surface2: '#171718', ink: '#f2eee8', muted: '#a39e96', line: '#2a2a2c', accent: '#e9b8c2', accentInk: '#1a1013', navBg: '#0e0e0f', footerBg: '#0e0e0f', footerInk: '#a39e96', heroA: '#1b1214', heroB: '#1b1214', radius: '2px', btn: '2px', shadow: 'none', display: FONT.cormorant, body: FONT.inter, ratio: '4 / 5' }),
  darkgold: palette({ bg: '#0e0e0f', surface: '#0e0e0f', surface2: '#171718', ink: '#f2eee8', muted: '#a39e96', line: '#2a2a2c', accent: '#c9a96a', accentInk: '#17120a', navBg: '#0e0e0f', footerBg: '#0e0e0f', footerInk: '#a39e96', heroA: '#1a1710', heroB: '#1a1710', radius: '2px', btn: '2px', shadow: 'none', display: FONT.cormorant, body: FONT.inter, ratio: '4 / 5' }),
  bold: palette({ bg: '#ffffff', surface: '#ffffff', surface2: '#f4f4f2', ink: '#0a0a0a', muted: '#666666', line: '#e6e6e6', accent: '#0a0a0a', accentInk: '#ffffff', navBg: '#ffffff', footerBg: '#ffffff', footerInk: '#666666', heroA: '#222222', heroB: '#222222', radius: '0px', btn: '0px', shadow: 'none', display: FONT.manrope, body: FONT.inter, ratio: '4 / 5' }),
};
const personalityOf = (family, tier) => {
  const table = {
    fashion: ['airy', 'bold', 'darkgold'],
    beauty: ['warm', 'airy', 'darkpink'],
    glam: ['airy', 'warm', 'darkpink'],
    tech: ['airy', 'bold', 'darkgold'],
    grocery: ['airy', 'warm', 'bold'],
    food: ['warm', 'bold', 'darkgold'],
    general: ['airy', 'warm', 'bold'],
  };
  return (table[family] || table.general)[
    tier === 'pro' ? 2 : tier === 'business' ? 1 : 0
  ];
};
const designTokens = (family, tier) =>
  PERSONALITIES[personalityOf(family, tier)];
const clipWords = (text, count) => {
  const words = String(text || '').trim().split(' ').filter(Boolean);
  return words.length > count ? words.slice(0, count).join(' ') : words.join(' ');
};
const shortLine = text => {
  const value = String(text || '').trim();
  const cut = value.indexOf('. ');
  const first = cut > 0 ? value.slice(0, cut + 1) : value;
  return first.length > 110 ? first.slice(0, 107).trim() + '…' : first;
};
const calmRaw = `
@S{--card-shadow:none;background:var(--bg);color:var(--ink);font-family:var(--font-body);font-size:16px;line-height:1.6;letter-spacing:0}
@S *{animation:none!important;text-shadow:none!important}
@S *:not(.mile-fade){transition:none!important}
@S h1,@S h2,@S h3{font-family:var(--font-display);font-weight:500;letter-spacing:0;text-transform:none}
@S .mile-announce,@S .mile-chat,@S .mile-float,@S .mile-heroStrip,@S .mile-trustbar,@S .mile-ticker,@S .mile-rail,@S .mile-catsec,@S .mile-hero-note,@S .mile-product-meta>button,@S .mile-product-meta small,@S .mile-product-photo i,@S .mile-pp-share,@S .mile-pp-actions .mile-ghost,@S .mile-pp-stock,@S .mile-pp-info>small,@S .mile-search-inline,@S .mile-store-nav .mile-icon[aria-label^='Switch']{display:none!important}
@S .mile-store-nav{height:64px;background:var(--bg);border-bottom:1px solid var(--line);backdrop-filter:none;position:sticky;top:0;z-index:30;padding:0 max(16px,4vw)}
@S .mile-wordmark{font-family:var(--font-display);font-size:22px;letter-spacing:.04em;text-transform:none;font-weight:500}
@S .mile-links button{font-size:13px;letter-spacing:0;text-transform:none;opacity:.85;border:0}
@S .mile-links button:hover{opacity:1;border-bottom:0;text-decoration:underline}
@S .mile-cart-link{font-size:13px;letter-spacing:0;text-transform:none}
@S .mile-store-nav .mile-icon{font-size:13px;padding:6px}
@S .mile-hero{display:flex;width:auto;max-width:none;margin:0;border-radius:0;min-height:72vh;padding:0 max(20px,6vw) 9vh;justify-content:flex-end;align-items:flex-start;background:var(--hero-a);color:#fff;grid-template-columns:none}
@S .mile-hero-media{position:absolute;inset:0;height:auto;border-radius:0;box-shadow:none;transform:none;grid-column:auto;grid-row:auto}
@S .mile-hero-media:after{content:'';position:absolute;inset:0;background:rgba(0,0,0,.34)}
@S .mile-hero>span{display:none}
@S .mile-hero h1{font-size:clamp(34px,5vw,60px);line-height:1.08;max-width:14ch;margin:0 0 10px;text-transform:none;letter-spacing:0;font-weight:500;color:#fff}
@S .mile-hero p{max-width:42ch;font-size:16px;margin:0;color:rgba(255,255,255,.92)}
@S .mile-hero .mile-primary{margin-top:22px}
@S .mile-primary{background:var(--accent);color:var(--accent-ink);border:0;border-radius:var(--btn-radius);min-height:48px;padding:0 26px;font-weight:600;letter-spacing:0;box-shadow:none;font-size:15px}
@S .mile-ghost{border:1px solid currentColor;border-radius:var(--btn-radius);background:transparent;color:inherit;letter-spacing:0;font-size:14px}
@S .mile-collection{padding:64px max(16px,6vw)}
@S .mile-section-heading{display:flex;justify-content:space-between;align-items:baseline}
@S .mile-section-heading h2{font-size:clamp(24px,3vw,34px);margin:0}
@S .mile-section-heading small{display:none}
@S .mile-filterlink{background:none;border:0;color:var(--ink);text-decoration:underline;font-size:14px;padding:0;cursor:pointer}
@S .mile-categories{display:none;gap:18px;padding:14px 0 6px;overflow:auto}
@S .mile-categories.open{display:flex}
@S .mile-categories button{background:none;border:0;border-bottom:1px solid transparent;border-radius:0;padding:4px 0;color:var(--muted);font-size:14px}
@S .mile-categories button.active{color:var(--ink);border-bottom-color:var(--ink);background:none}
@S .mile-product-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:36px 18px}
@media(min-width:760px){@S .mile-product-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:56px 28px}@S.tier-business .mile-product-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@S .mile-product-card{display:block;padding:0;background:transparent;border:0;border-radius:0;box-shadow:none;overflow:visible;transform:none;position:relative}
@S .mile-product-card:hover{transform:none;box-shadow:none}
@S .mile-product-photo{display:block;width:100%;height:auto;grid-area:auto;aspect-ratio:4 / 5;background:var(--surface-2);border-radius:0;overflow:hidden}
@S .mile-product-photo>span{display:block;width:100%;height:100%}
@S .mile-product-photo img{display:block;width:100%;height:100%;object-fit:cover}
@S .mile-product-meta{display:block;grid-area:auto;padding:12px 0 0;text-align:left}
@S .mile-product-meta h3{font-family:var(--font-body);font-size:15px;font-weight:500;margin:0 0 4px}
@S .mile-product-meta p{margin:0;font-size:15px;color:var(--muted)}
@S .mile-add{grid-area:auto;margin:10px 0 0;width:auto;padding:9px 16px;background:transparent;color:var(--ink);border:1px solid var(--ink);border-radius:var(--btn-radius);font-size:13px;letter-spacing:0;opacity:0;pointer-events:none}
@S .mile-product-card:hover .mile-add{opacity:1;pointer-events:auto}
@media(hover:none){@S .mile-add{display:none}}
@S .mile-fade{opacity:0;transition:opacity .9s ease!important}
@S .mile-fade.seen{opacity:1}
@S .mile-newsletter{background:var(--surface-2);color:var(--ink);padding:44px max(16px,6vw);border-radius:0}
@S .mile-newsletter h2{font-size:26px}
@S .mile-store-footer{display:flex;flex-wrap:wrap;gap:14px 28px;align-items:center;justify-content:space-between;background:var(--bg);color:var(--muted);border-top:1px solid var(--line);padding:28px max(16px,6vw);font-size:13px}
@S .mile-store-footer b{letter-spacing:0;text-transform:none;font-family:var(--font-display);font-size:18px;color:var(--ink)}
@S .mile-store-footer p{display:none}
@S .mile-store-footer>div{display:flex;gap:18px;flex-wrap:wrap;justify-content:flex-start}
@S .mile-store-footer>small{flex:1 1 100%;border:0;padding:0}
@S .mile-store-footer a{color:var(--ink);text-decoration:underline}
@S .mile-product-page{padding:28px max(16px,6vw) 80px;max-width:1180px}
@S .mile-pp-grid{display:grid;grid-template-columns:1fr;gap:28px}
@media(min-width:860px){@S .mile-pp-grid{grid-template-columns:1.1fr .9fr;gap:64px}}
@S .mile-pp-media{border-radius:0;aspect-ratio:4 / 5;background:var(--surface-2);position:static}
@S .mile-pp-info{display:flex;flex-direction:column;gap:16px}
@S .mile-pp-info h1{order:1;font-size:clamp(28px,3.4vw,40px);margin:0;line-height:1.1}
@S .mile-pp-price{order:2;font-size:20px;font-weight:500}
@S .mile-pp-sizeblock{order:3}
@S .mile-pp-sizeblock small{font-size:12px;letter-spacing:0;text-transform:none;color:var(--muted)}
@S .mile-pp-actions{order:4}
@S .mile-pp-desc{order:5;color:var(--muted)}
@S .mile-pp-note{order:6;font-size:13px;color:var(--muted);margin:0}
@S .mile-pp-wa{order:7;font-size:13px;color:var(--ink);text-decoration:underline}
@S .mile-pp-sizes button{border-radius:0;border:1px solid var(--line);min-width:48px;padding:10px 14px;font-weight:500;color:var(--ink)}
@S .mile-pp-sizes button.active{background:var(--ink);color:var(--bg);border-color:var(--ink)}
@S .mile-pp-related h2{font-size:24px}
@S .mile-summary,@S .mile-payment-note{background:var(--surface-2);border:0;border-radius:0;box-shadow:none}
@S input,@S select,@S textarea{border-radius:0;border:1px solid var(--line);background:transparent;color:var(--ink)}
@S .mile-cart-item{border-top:1px solid var(--line)}
@S .mile-pay-options button{border-radius:0}
@S .mile-mobile-cart{border-radius:0;background:var(--ink);color:var(--bg);box-shadow:none;left:12px;right:12px}
@S .mile-ownerbar{display:flex;gap:10px 16px;align-items:center;justify-content:space-between;padding:8px max(16px,4vw);background:transparent;color:var(--muted);border-bottom:1px solid var(--line);font-size:12px}
@S .mile-ownerbar span{flex:1 1 auto}
@S .mile-ownerbar button,@S .mile-ownerbar button:first-of-type{background:none;border:0;color:var(--ink);text-decoration:underline;padding:2px 4px;font-weight:500;border-radius:0;font-size:12px}
@S .mile-demobar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:60;border:1px solid var(--line);background:var(--bg);padding:8px 16px;width:auto;max-width:calc(100% - 24px)}
@S .mile-demobar span{display:none}
@S .mile-welcome::before{display:none}
@S .mile-welcome .mile-enter{border-radius:var(--btn-radius);box-shadow:none}
@media(max-width:900px){@S .mile-store-nav .mile-icon[aria-label='Search']{display:none}}
@media(max-width:700px){@S .mile-ownerbar{display:flex;grid-template-columns:none;padding:8px 16px}@S .mile-ownerbar span{text-align:left;font-size:11.5px}@S .mile-demobar{bottom:74px}@S .mile-hero{min-height:64vh}}
`;
const calmCss = calmRaw.split('@S').join('main.mile-store.mile-store');
const tierStyles = {
  editorial: tierCss('main.mile-store.mile-design-editorial', starterCss),
  grid: tierCss('main.mile-store.mile-design-grid', businessCss),
  service: tierCss('main.mile-store.mile-design-service', proCss),
};

const onlyDigits = value =>
  String(value || '')
    .split('')
    .filter(c => c >= '0' && c <= '9')
    .join('');
export const waUrl = (number, text) => {
  let digits = onlyDigits(number);
  if (digits.startsWith('0')) digits = '234' + digits.slice(1);
  return digits
    ? 'https://wa.me/' +
        digits +
        (text ? '?text=' + encodeURIComponent(text) : '')
    : '';
};
export const tgUrl = handle => {
  const name = String(handle || '')
    .trim()
    .replace('https://t.me/', '')
    .replace('@', '');
  return name ? 'https://t.me/' + name : '';
};
const chatCss = `
@keyframes mileChatIn{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
@keyframes mileChatRing{0%{box-shadow:0 0 0 0 rgba(37,211,102,.55)}70%{box-shadow:0 0 0 14px rgba(37,211,102,0)}100%{box-shadow:0 0 0 0 rgba(37,211,102,0)}}
.mile-chat{position:fixed;right:18px;bottom:18px;z-index:45;display:grid;gap:10px;justify-items:end}
.mile-chat a,.mile-chat button{display:flex;align-items:center;gap:10px;border:0;cursor:pointer;text-decoration:none;color:#fff;font:600 14px 'DM Sans',Arial,sans-serif;padding:12px 18px 12px 14px;border-radius:999px;box-shadow:0 12px 30px rgba(0,0,0,.28);transition:transform .2s;animation:mileChatIn .7s both}
.mile-chat a:hover,.mile-chat button:hover{transform:translateY(-3px) scale(1.03)}
.mile-chat .wa{background:#25d366;animation:mileChatIn .7s both,mileChatRing 2.6s 1s infinite}
.mile-chat .tg{background:#229ed9;animation-delay:.12s}
.mile-chat svg{width:22px;height:22px;fill:currentColor;flex:none}
@media(max-width:560px){.mile-chat a span,.mile-chat button span{display:none}.mile-chat a,.mile-chat button{padding:14px}}
@media (prefers-reduced-motion:reduce){.mile-chat *{animation:none!important;transition:none!important}}
`;
export function ChatButtons({ whatsapp, telegram, message, onDemo }) {
  const wa = waUrl(whatsapp, message);
  const tg = tgUrl(telegram);
  if (!wa && !tg && !onDemo) return null;
  const waIcon = (
    <svg viewBox='0 0 24 24' aria-hidden='true'>
      <path d='M12 2a10 10 0 0 0-8.6 15L2 22l5.2-1.4A10 10 0 1 0 12 2zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 20z' />
      <path d='M9 7.5c.3 0 .5 0 .7.5l.7 1.6c.1.3 0 .5-.2.7l-.5.6c.8 1.4 1.8 2.3 3.2 3l.7-.8c.2-.2.4-.2.7-.1l1.5.7c.3.1.4.3.3.7-.2.9-1 1.5-1.9 1.4-3-.4-5.6-3-6.3-6-.1-.9.4-1.8 1.1-2.3z' />
    </svg>
  );
  const tgIcon = (
    <svg viewBox='0 0 24 24' aria-hidden='true'>
      <path d='M21.9 4.1 2.8 11.4c-.9.3-.9 1.2-.2 1.5l4.8 1.5 1.8 5.5c.2.6.9.7 1.3.3l2.6-2.4 4.9 3.6c.6.4 1.4.1 1.6-.6L23 5.3c.2-.9-.5-1.5-1.1-1.2zM9.2 14l8.5-5.3c.4-.2.7.1.4.4l-6.9 6.3-.3 3-1.7-4.4z' />
    </svg>
  );
  return (
    <div className='mile-chat'>
      <style>{chatCss}</style>
      {wa ? (
        <a className='wa' href={wa} target='_blank' rel='noreferrer'>
          {waIcon}
          <span>Chat on WhatsApp</span>
        </a>
      ) : onDemo ? (
        <button className='wa' onClick={onDemo}>
          {waIcon}
          <span>Chat on WhatsApp</span>
        </button>
      ) : null}
      {tg ? (
        <a className='tg' href={tg} target='_blank' rel='noreferrer'>
          {tgIcon}
          <span>Message on Telegram</span>
        </a>
      ) : onDemo ? (
        <button className='tg' onClick={onDemo}>
          {tgIcon}
          <span>Message on Telegram</span>
        </button>
      ) : null}
    </div>
  );
}

const postJson = async (path, body) => {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const out = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(out.error || 'Something went wrong. Please try again.');
  return out;
};

export default function NewStorefront({
  cart,
  add,
  setCart,
  nav,
  setOrders,
  notify,
  slug,
  customHostDomain = '',
  isOwner,
  token,
  demo = null,
  onUseDesign,
  previewDesign = null,
  bootData = null,
  bootUnavailable = false,
}) {
  const matchedBootData =
    !demo && bootData?.business?.slug === slug ? bootData : null;
  const [data, setData] = useState(() => demo || matchedBootData);
  const [method, setMethod] = useState('');
  const [spot, setSpot] = useState(0);
  const [shown, setShown] = useState(12);
  const [showFilter, setShowFilter] = useState(false);
  const [themeChoice, setThemeChoice] = useState(() => {
    try {
      return localStorage.getItem('mile_theme') || '';
    } catch (e) {
      return '';
    }
  });
  const [entered, setEntered] = useState(() => {
    try {
      return !demo && sessionStorage.getItem('mile_entered_' + slug) === '1';
    } catch (e) {
      return false;
    }
  });
  const [unavailable, setUnavailable] = useState(() =>
    !demo && bootUnavailable ? 'This store is not live yet.' : false
  );
  const [view, setView] = useState('shop');
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [product, setProduct] = useState(null);
  const [size, setSize] = useState('One size');
  const [customSize, setCustomSize] = useState('');
  const [useCustomSize, setUseCustomSize] = useState(false);
  const [colour, setColour] = useState('');
  const [noticeDismissedKey, setNoticeDismissedKey] = useState('');
  const [saved, setSaved] = useState([]);
  const [state, setState] = useState('');
  const [form, setForm] = useState({
    name: '',
    phone: '',
    whatsapp: '',
    email: '',
    city: '',
    address: '',
    landmark: '',
    instructions: '',
    bookingDate: '',
    bookingTime: '',
  });
  const [code, setCode] = useState('');
  const [promo, setPromo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(null);
  const [preorderTarget, setPreorderTarget] = useState(null);
  const [preorderForm, setPreorderForm] = useState({
    name: '',
    whatsapp: '',
    email: '',
    quantity: 1,
    variant: '',
    note: '',
  });
  const [preorderBusy, setPreorderBusy] = useState(false);
  const [preorderDone, setPreorderDone] = useState(null);
  const [markingPaid, setMarkingPaid] = useState(false);
  const [transferPayer, setTransferPayer] = useState('');
  const [checkingOrderStatus, setCheckingOrderStatus] = useState(false);

  useEffect(() => {
    if (demo) {
      setUnavailable(false);
      setData(demo);
      return;
    }
    if (bootUnavailable && !(isOwner && token)) {
      setUnavailable('This store is not live yet.');
      return;
    }
    setUnavailable(false);
    const hasBootForSlug = Boolean(bootData && bootData.business?.slug === slug);
    setData(curr => {
      if (curr?.business?.slug === slug) return curr;
      return hasBootForSlug ? bootData : null;
    });
    fetch('api/store/' + encodeURIComponent(slug), {
      headers: isOwner && token ? { authorization: 'Bearer ' + token } : {},
    })
      .then(response =>
        response.ok
          ? response.json()
          : response
              .json()
              .catch(() => ({}))
              .then(out =>
                Promise.reject(out.error || 'This store could not be opened.')
              )
      )
      .then(fresh => {
        setUnavailable(false);
        setData(fresh);
      })
      .catch(message => {
        if (hasBootForSlug) return;
        setUnavailable(
          typeof message === 'string' ? message : 'This store could not be opened.'
        );
      });
  }, [slug, isOwner, token, demo, bootUnavailable]);
  useEffect(() => {
    if (entered) return undefined;
    const timer = setInterval(() => setSpot(i => i + 1), 3200);
    return () => clearInterval(timer);
  }, [entered]);
  useEffect(() => {
    if (!data?.business?.name || demo) return undefined;
    const prev = document.title;
    const metaDesc = document.querySelector?.('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute?.('content') || '';
    const storeName = data.business.name;
    const siteCfg =
      data.business.site && typeof data.business.site === 'object'
        ? data.business.site
        : {};
    const shortTag = String(data.business.tagline || siteCfg.headline || '').replace(/\s+/g, ' ').trim();
    const storeDesc =
      String(data.business.description || siteCfg.about || shortTag || '').replace(/\s+/g, ' ').trim() ||
      `Shop ${storeName} online — fast checkout, WhatsApp ordering, and delivery across Nigeria.`;
    document.title = shortTag
      ? `${storeName} — ${shortTag.slice(0, 70)}`
      : `${storeName} — Official Online Store`;
    if (metaDesc?.setAttribute) metaDesc.setAttribute('content', storeDesc.slice(0, 160));
    return () => {
      document.title = prev;
      if (metaDesc?.setAttribute && prevDesc) metaDesc.setAttribute('content', prevDesc);
    };
  }, [data?.business?.name, data?.business?.tagline, data?.business?.description, data?.business?.site, demo]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (
      params.get('checkout') !== 'return' ||
      (params.get('store') && params.get('store') !== slug)
    )
      return;
    const gateway = params.get('gateway');
    const txRef =
      params.get('tx_ref') || params.get('reference') || params.get('trxref');
    const transactionId = params.get('transaction_id');
    const status = params.get('status');
    const isCustomDomainHost = Boolean(
      customHostDomain &&
        window.location.hostname.replace(/^www\./i, '').toLowerCase() ===
          customHostDomain.replace(/^www\./i, '').toLowerCase()
    );
    const domainParam = new URLSearchParams(window.location.search).get('domain');
    const cleanTarget = isCustomDomainHost
      ? window.location.pathname
      : domainParam
        ? window.location.pathname + '?domain=' + encodeURIComponent(domainParam)
        : window.location.pathname + '?store=' + encodeURIComponent(slug);
    window.history.replaceState({}, '', cleanTarget);
    if (
      !txRef ||
      (gateway !== 'paystack' &&
        status &&
        status !== 'successful' &&
        status !== 'completed')
    ) {
      notify('Your payment was not completed, so no order was placed.');
      return;
    }
    postJson('/api/public/checkout/verify', {
      slug,
      txRef,
      transactionId: transactionId || '',
    })
      .then(result => {
        setCart([]);
        setEntered(true);
        setSuccess(result);
      })
      .catch(error => notify(error.message));
  }, [slug]);
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll('.mile-fade:not(.seen)'));
    if (!('IntersectionObserver' in window)) {
      nodes.forEach(node => node.classList.add('seen'));
      return undefined;
    }
    const observer = new IntersectionObserver(
      entries =>
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('seen');
          observer.unobserve(entry.target);
        }),
      { rootMargin: '120px 0px 120px 0px' }
    );
    nodes.forEach(node => observer.observe(node));
    const fallbackTimer = setTimeout(() => {
      nodes.forEach(node => node.classList.add('seen'));
    }, 350);
    return () => {
      clearTimeout(fallbackTimer);
      observer.disconnect();
    };
  }, [data, view, category, query, shown, entered, product]);
  useEffect(() => {
    if (!data) return;
    const id = new URLSearchParams(window.location.search).get('product');
    if (!id) return;
    const found = (data.products || []).find(row => String(row.id) === id);
    if (!found) return;
    setProduct(found);
    setSize((found.options && found.options[0]) || '');
    setCustomSize('');
    setUseCustomSize(false);
    setColour((found.colors && found.colors[0]) || '');
    setView('product');
    setEntered(true);
  }, [data]);
  useEffect(() => {
    const b = data?.business;
    if (!b || !isServiceBusiness(b.category, b.availability)) return;
    const avail =
      b.availability && typeof b.availability === 'object'
        ? { ...DEFAULT_AVAILABILITY, ...b.availability }
        : DEFAULT_AVAILABILITY;
    const slots = generateTimeSlots(avail);
    setForm(current => {
      const nextDate = current.bookingDate || nextAvailableDateIso(avail.days);
      const validTime = slots.some(s => s.value === current.bookingTime)
        ? current.bookingTime
        : slots[0]?.value || '';
      if (nextDate === current.bookingDate && validTime === current.bookingTime) return current;
      return { ...current, bookingDate: nextDate, bookingTime: validTime };
    });
  }, [data?.business?.slug, data?.business?.category, data?.business?.availability]);
  useEffect(() => {
    if (!success || success.method !== 'bank' || success.paymentStatus !== 'awaiting confirmation')
      return undefined;
    const poll = () => {
      fetch(
        `api/public/order-status?slug=${encodeURIComponent(slug)}&orderNumber=${encodeURIComponent(success.orderNumber)}`
      )
        .then(r => (r.ok ? r.json() : null))
        .then(out => {
          if (out?.paymentStatus) {
            setSuccess(curr => (curr ? { ...curr, ...out } : curr));
          }
        })
        .catch(() => {});
    };
    const id = setInterval(poll, 10000);
    return () => clearInterval(id);
  }, [slug, success?.orderNumber, success?.method, success?.paymentStatus]);

  if (unavailable)
    return (
      <main className="mile-store">
        <section className="mile-empty">
          <small>{slug}</small>
          <h1>
            {typeof unavailable === 'string' &&
            unavailable !== 'This store is not live yet.'
              ? 'We could not open this store.'
              : 'This store isn’t live yet.'}
          </h1>
          <p>
            {typeof unavailable === 'string'
              ? unavailable
              : 'Please check back soon.'}
          </p>
        </section>
      </main>
    );
  if (!data)
    return <main className="mile-store" aria-busy="true" />;

  const business = data.business;
  const themeId = previewDesign?.id || business.template || 'fashion-clothing-editorial';
  const design =
    themeId.endsWith('-editorial') ||
    ['nova', 'luxe', 'atelier', 'frame'].includes(themeId)
      ? 'editorial'
      : themeId.endsWith('-bold') || ['dine', 'habit'].includes(themeId)
        ? 'service'
        : themeId.endsWith('-modern') ||
            ['tech', 'motion'].includes(themeId)
          ? 'grid'
          : themeId === 'prime'
            ? 'estate'
            : 'market';
  const products = data.products || [];
  const states = data.delivery || [];
  const activeState = state || states[0]?.state || '';
  const delivery = states.find(row => row.state === activeState)?.fee || 0;
  const subtotal = cart.reduce((sum, row) => sum + row.price * row.q, 0);
  const bulkDiscount = evaluateCartProductDiscounts(cart);
  const afterBulk = Math.max(0, subtotal - bulkDiscount.amount);
  const promoDiscount = promo
    ? promo.type === 'fixed'
      ? Math.min(Math.round(promo.value), afterBulk)
      : Math.round((afterBulk * promo.value) / 100)
    : 0;
  const discount = Math.min(subtotal, bulkDiscount.amount + promoDiscount);
  const methods = data.methods || {
    flutterwave: Boolean(data.online),
    bank: null,
    cod: true,
  };
  const chosen =
    method ||
    (methods.flutterwave
      ? 'flutterwave'
      : methods.paystack
        ? 'paystack'
        : methods.cod
          ? 'cod'
          : 'bank');
  const payOnline = chosen === 'flutterwave' || chosen === 'paystack';
  const tier =
    design === 'service' ? 'pro' : design === 'grid' ? 'business' : 'starter';
  const family = familyOf(business.category);
  const theme = themeChoice || defaultTheme(family, tier);
  const accentOverride =
    business.site?.accent ||
    (family === 'general' ? accentFor(business.category) : '');
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setThemeChoice(next);
    try {
      localStorage.setItem('mile_theme', next);
    } catch (e) {}
  };
  const heroImage =
    business.site?.heroImage ||
    (data.products || []).find(row => row.image)?.image ||
    '';
  const deliveryNow =
    payOnline && data.deliveryAtCheckout === false ? 0 : delivery;
  const productCount = (data.products || []).length;
  const zones = data.delivery || [];
  const picks = (data.products || []).filter(row => row.image).slice(0, 4);
  const spotIndex = picks.length ? spot % picks.length : 0;
  const payText = [
    methods.flutterwave && 'Card, transfer and USSD online',
    methods.paystack && 'Paystack online',
    methods.bank && 'Bank transfer',
    methods.cod && 'Pay on delivery',
  ]
    .filter(Boolean)
    .join(' · ');
  const deliveryText = zones.length
    ? 'We deliver to ' +
      zones.length +
      (zones.length === 1 ? ' state: ' : ' states: ') +
      zones
        .slice(0, 4)
        .map(z => z.state)
        .join(', ') +
      (zones.length > 4 ? ' and more.' : '.')
    : 'Delivery options are shown at checkout.';
  const contactText = [
    business.phone,
    business.whatsapp && business.whatsapp !== business.phone
      ? 'WhatsApp ' + business.whatsapp
      : '',
    business.telegram
      ? 'Telegram @' + String(business.telegram).replace('@', '')
      : '',
    business.email,
  ]
    .filter(Boolean)
    .join(' · ');
  const welcomeAbout =
    business.name +
    ' is a ' +
    (business.category ? business.category.toLowerCase() : 'Nigerian') +
    ' business with ' +
    productCount +
    (productCount === 1 ? ' product' : ' products') +
    ' ready to order online. Browse the collection, choose how you want to pay, and have your order delivered to your door.';
  const enterStore = () => {
    if (!data.demo) {
      try {
        sessionStorage.setItem('mile_entered_' + slug, '1');
      } catch (e) {}
    }
    setEntered(true);
    window.scrollTo(0, 0);
  };
  const total = subtotal - discount + deliveryNow;
  const categories = [
    'All',
    ...new Set(products.map(row => row.category).filter(Boolean)),
  ];
  const visible = products.filter(
    row =>
      (category === 'All' || category === row.category) &&
      row.name.toLowerCase().includes(query.toLowerCase())
  );
  const chat = whatsapp(business.whatsapp || business.phone);
  const changeQty = (id, change, variant) =>
    setCart(rows =>
      rows.map(row =>
        row.id === id && (row.variant || '') === (variant || '')
          ? { ...row, q: Math.max(1, row.q + change) }
          : row
      )
    );
  const updateCartVariant = (id, oldVariant, newVariant) =>
    setCart(rows =>
      rows.map(row =>
        row.id === id && (row.variant || '') === (oldVariant || '')
          ? { ...row, variant: newVariant }
          : row
      )
    );
  const updateForm = (key, value) =>
    setForm(current => ({ ...current, [key]: value }));
  const addProduct = () => {
    if (!product) return false;
    if (useCustomSize && !customSize.trim()) {
      notify('Enter your custom size (e.g. EU 43, UK 9, XXL)');
      return false;
    }
    const chosenSize = useCustomSize
      ? customSize.trim()
      : customSize.trim() || size || '';
    const chosenColor = colorList.length
      ? colour || colorList[0] || ''
      : '';
    const chosenVariant = formatVariantLabel(chosenSize, chosenColor) || undefined;
    add({
      ...product,
      q: 1,
      variant: chosenVariant,
      color: chosenColor || undefined,
    });
    notify('Added to your cart');
    return true;
  };
  const applyCode = async () => {
    if (!code.trim()) return;
    if (data.demo)
      return notify('Discount codes work on a live store, not in this demo.');
    try {
      const result = await postJson('/api/public/apply-code', {
        slug,
        subtotal,
        code: code.trim().toUpperCase(),
      });
      setPromo(result);
      notify('Discount applied');
    } catch (error) {
      setPromo(null);
      notify(error.message);
    }
  };
  const placeOrder = async () => {
    if (data.demo)
      return notify(
        'This is a demo store. Create your AMF store to start taking real orders.'
      );
    if (!data.live)
      return notify(
        'This is a preview. Customers can place orders once you publish your store.'
      );
    if (!form.name.trim() || !form.phone.trim() || !form.address.trim())
      return notify('Enter your name, phone number and delivery address');
    if (isService) {
      if (!form.bookingDate || !form.bookingTime)
        return notify('Select an available appointment date and time slot');
      if (!bookingDayValid)
        return notify(`This merchant is closed on ${chosenDayShort || 'that day'}. Choose another date.`);
    }
    setBusy(true);
    try {
      const result = await postJson('/api/public/checkout', {
        slug,
        ...form,
        state: activeState,
        method: chosen,
        code: promo ? code : '',
        returnUrl: window.location.origin + window.location.pathname,
        items: cart.map(row => ({
          productId: row.id,
          quantity: row.q,
          variant: row.variant,
          isPreorder: Boolean(row.isPreorder),
        })),
      });
      if (result.paymentLink) {
        window.location.href = result.paymentLink;
        return;
      }
      setOrders(rows => [
        {
          id: result.orderNumber,
          name: form.name,
          total: result.total,
          status: 'New',
          date: 'Just now',
        },
        ...rows,
      ]);
      setCart([]);
      setSuccess(result);
    } catch (error) {
      notify(error.message);
    } finally {
      setBusy(false);
    }
  };

  const markManualPaid = async () => {
    if (!success?.orderNumber || markingPaid) return;
    setMarkingPaid(true);
    try {
      const out = await postJson('/api/public/order-paid', {
        slug,
        orderNumber: success.orderNumber,
        payerName: transferPayer,
      });
      setSuccess(curr => (curr ? { ...curr, ...out } : curr));
      notify('Payment notice sent — waiting for merchant confirmation');
    } catch (error) {
      notify(error.message || 'Could not record transfer notice');
    } finally {
      setMarkingPaid(false);
    }
  };
  const refreshOrderStatus = async () => {
    if (!success?.orderNumber || checkingOrderStatus) return;
    setCheckingOrderStatus(true);
    try {
      const r = await fetch(
        `api/public/order-status?slug=${encodeURIComponent(slug)}&orderNumber=${encodeURIComponent(success.orderNumber)}`
      );
      const out = await r.json().catch(() => ({}));
      if (r.ok && out.orderNumber) {
        setSuccess(curr => (curr ? { ...curr, ...out } : curr));
        if (out.paymentStatus === 'paid') notify('Your payment is confirmed!');
        else notify('Still waiting for merchant confirmation');
      }
    } catch {
      notify('Could not refresh payment status');
    } finally {
      setCheckingOrderStatus(false);
    }
  };

  const rawPreorder =
    business.preorder && typeof business.preorder === 'object'
      ? business.preorder
      : null;
  const preorderEnabled = rawPreorder ? rawPreorder.enabled !== false : true;
  const preorderContact = {
    whatsapp: String(rawPreorder?.whatsapp || business.whatsapp || business.phone || '').trim(),
    phone: String(rawPreorder?.phone || business.phone || business.whatsapp || '').trim(),
    email: String(rawPreorder?.email || business.email || '').trim(),
    note: String(rawPreorder?.note || '').trim(),
  };

  const openPreorder = (row, chosenVariant) => {
    if (!preorderEnabled) {
      notify('Pre-orders are currently turned off for this store.');
      if (row) openProduct(row);
      return;
    }
    setPreorderDone(null);
    setPreorderTarget(row || null);
    setPreorderForm(curr => ({
      ...curr,
      quantity: 1,
      variant: chosenVariant || (row?.options && row.options[0]) || '',
    }));
  };
  const closePreorder = () => {
    setPreorderTarget(null);
    setPreorderDone(null);
  };
  const updatePreorderForm = (key, value) =>
    setPreorderForm(curr => ({ ...curr, [key]: value }));
  const submitPreorder = async targetRow => {
    if (!preorderEnabled) {
      notify('Pre-orders are currently turned off for this store.');
      return;
    }
    const item = targetRow || preorderTarget || product;
    if (!item) return;
    const digits = String(preorderForm.whatsapp || '').replace(/\D/g, '');
    if (digits.length < 7) return notify('Enter a valid WhatsApp number');
    if (!String(preorderForm.email || '').includes('@'))
      return notify('Enter a valid email address');
    if (useCustomSize && item === product && !customSize.trim()) {
      return notify('Enter your custom size (e.g. EU 43, UK 9, XXL)');
    }
    const qty = Math.max(1, Math.min(99, Math.floor(Number(preorderForm.quantity) || 1)));
    const chosenSize =
      item === product
        ? useCustomSize
          ? customSize.trim()
          : customSize.trim() || preorderForm.variant || size
        : preorderForm.variant;
    const chosenColor =
      item === product && colorList.length
        ? colour || colorList[0] || ''
        : '';
    const chosenVariant =
      formatVariantLabel(chosenSize, chosenColor) || chosenSize;

    setForm(curr => ({
      ...curr,
      name: preorderForm.name.trim() || curr.name,
      phone: curr.phone || preorderForm.whatsapp.trim(),
      whatsapp: preorderForm.whatsapp.trim(),
      email: preorderForm.email.trim(),
      instructions: preorderForm.note.trim() || curr.instructions,
    }));
    add({ ...item, q: qty, variant: chosenVariant || undefined, isPreorder: true });
    setPreorderTarget(null);
    setPreorderDone(null);
    setView('checkout');
    window.scrollTo(0, 0);
    if (data.demo) {
      notify('Added pre-order to checkout — real stores collect payment here.');
    } else if (!data.live) {
      notify('Preview checkout opened — publish your store to accept pre-order payments.');
    } else {
      notify('Pre-order details saved — complete payment below to reserve your item.');
    }
  };

  const isService = isServiceBusiness(business.category, business.availability);
  const serviceAvailability =
    business.availability && typeof business.availability === 'object'
      ? { ...DEFAULT_AVAILABILITY, ...business.availability }
      : DEFAULT_AVAILABILITY;
  const serviceSlots = generateTimeSlots(serviceAvailability);
  const chosenDayShort = dayShortFromIso(form.bookingDate);
  const bookingDayValid =
    !isService ||
    !form.bookingDate ||
    !(serviceAvailability.days || []).length ||
    serviceAvailability.days.includes(chosenDayShort);
  const isBookingStore = isService;
  const industryKey = industryKeyFor(business.category, isBookingStore);

  const closeDialogs = () => {
    setMenu(false);
    setSearch(false);
  };
  const sizeList = Array.isArray(product?.options) ? product.options : [];
  const colorList = Array.isArray(product?.colors) ? product.colors : [];
  const noticeModal = normalizeNoticeModal(business.site?.noticeModal);
  const noticeSessionKey = noticeModal.enabled
    ? `mile_notice_${slug}_${noticeModal.template}_${noticeModal.title}_${noticeModal.message}`
    : '';
  const noticeAlreadyClosed = (() => {
    if (!noticeSessionKey) return true;
    if (noticeDismissedKey === noticeSessionKey) return true;
    try {
      return !data.demo && sessionStorage.getItem(noticeSessionKey) === '1';
    } catch {
      return false;
    }
  })();
  const showNoticeModal = Boolean(noticeModal.enabled && entered && !noticeAlreadyClosed);
  const dismissNoticeModal = () => {
    if (!noticeSessionKey) return;
    setNoticeDismissedKey(noticeSessionKey);
    try {
      if (!data.demo) sessionStorage.setItem(noticeSessionKey, '1');
    } catch {}
  };
  const isWearableStore = SIZEABLE_ITEM_RE.test(String(business.category || ''));
  const supportsCustomSize = Boolean(
    product &&
      (isWearableStore ||
        SIZEABLE_ITEM_RE.test(String(product.category || '')) ||
        SIZEABLE_ITEM_RE.test(String(product.name || '')) ||
        sizeList.length > 0)
  );
  const isCustomDomainHost = Boolean(
    customHostDomain &&
      window.location.hostname.replace(/^www\./i, '').toLowerCase() ===
        customHostDomain.replace(/^www\./i, '').toLowerCase()
  );
  const queryDomParam = new URLSearchParams(window.location.search).get('domain');
  const storeBasePath = isCustomDomainHost
    ? window.location.pathname
    : queryDomParam
      ? window.location.pathname + '?domain=' + encodeURIComponent(queryDomParam)
      : window.location.pathname + '?store=' + encodeURIComponent(slug);
  const productUrl = target => {
    const id = encodeURIComponent((target || product).id);
    if (isCustomDomainHost) {
      return window.location.origin + window.location.pathname + '?product=' + id;
    }
    return window.location.origin + storeBasePath + '&product=' + id;
  };
  const openProduct = row => {
    setProduct(row);
    setSize((row.options && row.options[0]) || '');
    setCustomSize('');
    setUseCustomSize(false);
    setColour((row.colors && row.colors[0]) || '');
    setPreorderDone(null);
    setPreorderTarget(null);
    setView('product');
    try {
      window.history.pushState({}, '', productUrl(row));
    } catch (e) {}
    window.scrollTo(0, 0);
  };
  const closeProduct = () => {
    setView('shop');
    setProduct(null);
    try {
      window.history.pushState({}, '', storeBasePath);
    } catch (e) {}
  };
  const copyLink = () => {
    const url = productUrl();
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(url).then(
        () => notify('Product link copied'),
        () => notify(url)
      );
    else notify(url);
  };
  const shareProduct = () => {
    if (navigator.share)
      navigator
        .share({
          title: product.name,
          text: product.name + ' at ' + business.name,
          url: productUrl(),
        })
        .catch(() => {});
    else copyLink();
  };

  return (
    <StorefrontView
      data={data}
      business={business}
      tier={tier}
      industryKey={industryKey}
      isService={isService}
      serviceAvailability={serviceAvailability}
      serviceSlots={serviceSlots}
      bookingDayValid={bookingDayValid}
      entered={entered}
      enterStore={enterStore}
      heroImage={heroImage}
      picks={picks}
      view={view}
      setView={setView}
      menu={menu}
      setMenu={setMenu}
      setSearch={setSearch}
      query={query}
      setQuery={setQuery}
      category={category}
      setCategory={setCategory}
      categories={categories}
      visible={visible}
      shown={shown}
      setShown={setShown}
      cart={cart}
      add={add}
      setCart={setCart}
      changeQty={changeQty}
      subtotal={subtotal}
      discount={discount}
      bulkDiscount={bulkDiscount}
      promoDiscount={promoDiscount}
      promo={promo}
      code={code}
      setCode={setCode}
      applyCode={applyCode}
      states={states}
      activeState={activeState}
      setState={setState}
      delivery={delivery}
      deliveryNow={deliveryNow}
      total={total}
      form={form}
      updateForm={updateForm}
      methods={methods}
      chosen={chosen}
      setMethod={setMethod}
      payOnline={payOnline}
      busy={busy}
      placeOrder={placeOrder}
      success={success}
      setSuccess={setSuccess}
      product={product}
      openProduct={openProduct}
      closeProduct={closeProduct}
      size={size}
      setSize={setSize}
      customSize={customSize}
      setCustomSize={setCustomSize}
      useCustomSize={useCustomSize}
      setUseCustomSize={setUseCustomSize}
      supportsCustomSize={supportsCustomSize}
      isWearableStore={isWearableStore}
      updateCartVariant={updateCartVariant}
      sizeList={sizeList}
      colour={colour}
      setColour={setColour}
      colorList={colorList}
      noticeModal={noticeModal}
      showNoticeModal={showNoticeModal}
      dismissNoticeModal={dismissNoticeModal}
      addProduct={addProduct}
      shareProduct={shareProduct}
      copyLink={copyLink}
      productUrl={productUrl}
      saved={saved}
      setSaved={setSaved}
      nav={nav}
      notify={notify}
      onUseDesign={onUseDesign}
      slug={slug}
      products={products}
      preorderEnabled={preorderEnabled}
      preorderContact={preorderContact}
      preorderTarget={preorderTarget}
      preorderForm={preorderForm}
      preorderBusy={preorderBusy}
      preorderDone={preorderDone}
      openPreorder={openPreorder}
      closePreorder={closePreorder}
      updatePreorderForm={updatePreorderForm}
      submitPreorder={submitPreorder}
      markManualPaid={markManualPaid}
      markingPaid={markingPaid}
      transferPayer={transferPayer}
      setTransferPayer={setTransferPayer}
      refreshOrderStatus={refreshOrderStatus}
      checkingOrderStatus={checkingOrderStatus}
      ChatButtons={ChatButtons}
      postJson={postJson}
    />
  );
}
