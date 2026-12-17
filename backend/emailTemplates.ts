export type BadgeTone = 'emerald' | 'amber' | 'red' | 'slate';

export type EmailShellOptions = {
  title: string;
  body: string;
  preheader?: string;
  badge?: string;
  badgeTone?: BadgeTone;
  subtitle?: string;
  cta?: { label: string; url: string };
  brandTitle?: string;
  siteUrl?: string;
  esc?: (v: unknown) => string;
};

const defaultEsc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const TONE_MAP: Record<BadgeTone, { bg: string; fg: string; border: string }> = {
  emerald: { bg: '#eaf5ed', fg: '#125c37', border: '#c5e2cf' },
  amber: { bg: '#fff4e5', fg: '#96540a', border: '#f2d9b1' },
  red: { bg: '#fdeeee', fg: '#a52218', border: '#f3c2be' },
  slate: { bg: '#eef2ef', fg: '#39473e', border: '#d6dfd8' },
};

export function renderEmailShell(opts: EmailShellOptions): string {
  const esc = opts.esc || defaultEsc;
  const brand = opts.brandTitle || 'AMF for Business';
  const siteUrl = opts.siteUrl || '';
  const preheader = opts.preheader || opts.title;
  const tone = TONE_MAP[opts.badgeTone || 'emerald'] || TONE_MAP.emerald;
  const badgeHtml = opts.badge
    ? `<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${tone.bg};color:${tone.fg};border:1px solid ${tone.border};font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;letter-spacing:1.1px;text-transform:uppercase;">${esc(opts.badge)}</span>`
    : '';

  const ctaHtml = opts.cta
    ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 6px;">
         <tr>
           <td style="border-radius:8px;background:#16834c;">
             <a href="${esc(opts.cta.url)}" target="_blank" rel="noreferrer" style="display:inline-block;padding:13px 22px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;">
               ${esc(opts.cta.label)} &rarr;
             </a>
           </td>
         </tr>
       </table>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(opts.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f2f5f3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;color:#17211c;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">${esc(preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f2f5f3;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e1e8e3;border-radius:14px;overflow:hidden;box-shadow:0 6px 24px rgba(16,70,47,0.06);">
          <!-- Header -->
          <tr>
            <td style="background:#10462f;background-image:linear-gradient(135deg,#0d3b27 0%,#166341 100%);padding:22px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <span style="font-family:Arial,Helvetica,sans-serif;font-size:21px;font-weight:800;letter-spacing:-0.6px;color:#ffffff;">amf<span style="color:#6ce5a3;">.</span></span>
                    <span style="display:inline-block;margin-left:8px;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:600;color:#d6e9de;letter-spacing:0.2px;">${esc(brand)}</span>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    ${badgeHtml}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Main Body -->
          <tr>
            <td style="padding:30px 28px 26px;">
              <h1 style="margin:0 0 8px;font-family:Arial,Helvetica,sans-serif;font-size:22px;line-height:1.25;font-weight:800;color:#14281d;letter-spacing:-0.3px;">${esc(opts.title)}</h1>
              ${opts.subtitle ? `<p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:#627067;">${esc(opts.subtitle)}</p>` : `<div style="height:12px;line-height:12px;">&nbsp;</div>`}
              <div style="font-size:14.5px;line-height:1.68;color:#2e3b34;">
                ${opts.body}
              </div>
              ${ctaHtml}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background:#f8faf8;border-top:1px solid #e6ece8;padding:18px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="font-size:12px;line-height:1.6;color:#718076;">
                    <strong style="color:#16462f;">AMF for Business</strong> &middot; Build, sell and grow in Nigeria.<br />
                    ${siteUrl ? `Workspace &amp; Storefronts: <a href="${esc(siteUrl)}" style="color:#16834c;text-decoration:none;font-weight:600;">${esc(siteUrl.replace(/^https?:\/\//, ''))}</a>` : 'This is an automated service notification from AMF for Business.'}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function emailOtpCard(code: string, note = 'This code expires in 15 minutes.', esc = defaultEsc): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:18px 0;background:#f4f8f5;border:1px solid #cfe3d5;border-top:3px solid #16834c;border-radius:10px;">
    <tr>
      <td align="center" style="padding:20px 16px;">
        <div style="font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#556b5d;margin-bottom:8px;">One-Time Security Code</div>
        <div style="font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:800;letter-spacing:8px;color:#10462f;line-height:1.15;">${esc(code)}</div>
        <div style="font-size:12px;color:#627067;margin-top:8px;">${esc(note)}</div>
      </td>
    </tr>
  </table>`;
}

export function emailKeyValueTable(rows: Array<[string, string]>, esc = defaultEsc): string {
  if (!rows.length) return '';
  const body = rows
    .map(
      ([label, val], i) => `<tr>
      <td style="padding:10px 14px;font-size:12.5px;color:#65736a;font-weight:600;border-bottom:${i === rows.length - 1 ? '0' : '1px solid #e9eee9'};width:38%;vertical-align:top;">${esc(label)}</td>
      <td style="padding:10px 14px;font-size:13.5px;color:#17211c;font-weight:700;border-bottom:${i === rows.length - 1 ? '0' : '1px solid #e9eee9'};text-align:right;vertical-align:top;">${esc(val)}</td>
    </tr>`
    )
    .join('');
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:16px 0;background:#fafcfa;border:1px solid #e3eae5;border-radius:10px;border-collapse:separate;">
    ${body}
  </table>`;
}

export function emailCallout(textHtml: string, tone: BadgeTone = 'slate'): string {
  const c = TONE_MAP[tone] || TONE_MAP.slate;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:16px 0;background:${c.bg};border:1px solid ${c.border};border-left:4px solid ${c.fg};border-radius:8px;">
    <tr>
      <td style="padding:13px 16px;font-size:13.5px;line-height:1.6;color:${c.fg};">
        ${textHtml}
      </td>
    </tr>
  </table>`;
}

export function emailLineItemsTable(
  items: Array<{ name: string; quantity: number; lineTotal: string; variant?: string }>,
  summaryRows: Array<[string, string, boolean?]>,
  esc = defaultEsc
): string {
  const itemRows = items
    .map(
      item => `<tr>
      <td style="padding:10px 14px;font-size:13px;color:#17211c;border-bottom:1px solid #eef2ef;">
        <strong>${esc(item.name)}</strong>
        ${item.variant ? `<span style="color:#6c7970;font-size:12px;"> (${esc(item.variant)})</span>` : ''}
        <div style="font-size:12px;color:#6c7970;">Qty: ${Number(item.quantity || 1)}</div>
      </td>
      <td align="right" style="padding:10px 14px;font-size:13px;font-weight:700;color:#17211c;border-bottom:1px solid #eef2ef;white-space:nowrap;">
        ${esc(item.lineTotal)}
      </td>
    </tr>`
    )
    .join('');

  const totals = summaryRows
    .map(
      ([label, val, bold], idx) => `<tr style="${bold ? 'background:#f4f8f5;' : ''}">
      <td style="padding:${bold ? '12px 14px' : '8px 14px'};font-size:${bold ? '14px' : '12.5px'};font-weight:${bold ? '800' : '600'};color:${bold ? '#10462f' : '#65736a'};${idx === summaryRows.length - 1 ? '' : 'border-bottom:1px solid #eef2ef;'}">${esc(label)}</td>
      <td align="right" style="padding:${bold ? '12px 14px' : '8px 14px'};font-size:${bold ? '15px' : '13px'};font-weight:${bold ? '800' : '700'};color:${bold ? '#10462f' : '#17211c'};${idx === summaryRows.length - 1 ? '' : 'border-bottom:1px solid #eef2ef;'}">${esc(val)}</td>
    </tr>`
    )
    .join('');

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:18px 0;border:1px solid #e3eae5;border-radius:10px;overflow:hidden;border-collapse:collapse;">
    <tr style="background:#f7faf8;">
      <th align="left" style="padding:10px 14px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.9px;color:#627067;border-bottom:1px solid #e3eae5;">Item</th>
      <th align="right" style="padding:10px 14px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.9px;color:#627067;border-bottom:1px solid #e3eae5;">Amount</th>
    </tr>
    ${itemRows}
    ${totals}
  </table>`;
}

export function emailKpiStrip(metrics: Array<{ label: string; value: string }>, esc = defaultEsc): string {
  if (!metrics.length) return '';
  const cells = metrics
    .map(
      m => `<td style="width:${Math.floor(100 / metrics.length)}%;padding:12px;background:#f7faf8;border:1px solid #e3eae5;border-radius:10px;text-align:center;">
      <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#65736a;">${esc(m.label)}</div>
      <div style="font-size:20px;font-weight:800;color:#10462f;margin-top:4px;">${esc(m.value)}</div>
    </td>`
    )
    .join('<td width="10">&nbsp;</td>');
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:16px 0;">
    <tr>${cells}</tr>
  </table>`;
}
