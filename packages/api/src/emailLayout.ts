/*
 * Email constraints, not web ones: tables for layout, every style inlined, no images. A <style> block
 * is stripped by several clients, and a remote image is a tracking pixel and the first thing blocked.
 */

export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!,
  );
}

// Explicit cell backgrounds help email clients that invert light messages.
const INK = '#202d43';
const MUTED = '#606e82';
const LINE = '#e0e6ee';
const CANVAS = '#f7f9fc';
const ACCENT = '#2857ce';

interface EmailAction {
  label: string;
  url: string;
  validity?: string;
}

/**
 * Required, never defaulted. A footer answering "why am I getting this" with the wrong reason is
 * worse than none: the reader is usually consulting it to decide whether the message is a fake.
 */
export type EmailReason = 'sign-in' | 'sign-up' | 'password-reset' | 'alert';

export interface EmailContent {
  reason: EmailReason;
  /** Without one, clients preview the first words of the body instead. */
  preheader: string;
  heading: string;
  /** Already escaped. */
  paragraphs: string[];
  action?: EmailAction;
  footnote?: string | string[];
  ifNotYou?: string;
  facts?: { label: string; value: string }[];
  /**
   * The app they were reaching, named in the footer. The sender stays "aidenjang", so this is the
   * half they recognise. Falls back to the house name, and is ignored for an `alert`, which is
   * about the account rather than any one app.
   */
  app?: string | null | undefined;
}

export interface RenderedEmail {
  html: string;
  /** Text-only clients otherwise get raw markup, and a missing text part costs spam score. */
  text: string;
}

/** The whitespace padding is load-bearing: without it some clients run the preview into the body. */
function preheaderBlock(preheader: string): string {
  return (
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">` +
    `${escapeHtml(preheader)}${'&#847;&zwnj;&nbsp;'.repeat(40)}` +
    `</div>`
  );
}

const FONT = `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`;
const TABLE = '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"';
const SMALL = `font-size:13px;line-height:1.56;color:${MUTED};`;
const FINE = `font-size:12px;line-height:1.52;color:${MUTED};`;

function row(style: string, html: string): string {
  return `<tr><td style="font-family:${FONT};${style}">${html}</td></tr>`;
}

function paragraph(style: string, html: string): string {
  return `<p style="margin:0;${style}">${html}</p>`;
}

/** A bulletproof button: a table, because Outlook ignores padding on a link. */
function actionBlock(action: EmailAction): string {
  const button =
    `${TABLE} style="margin:0;"><tr>` +
    `<td align="center" bgcolor="${ACCENT}" style="border-radius:10px;font-family:${FONT};">` +
    `<a href="${escapeHtml(action.url)}" style="display:block;padding:15px 16px;border-radius:10px;` +
    `color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;line-height:20px;">` +
    `${escapeHtml(action.label)}</a></td></tr></table>`;
  return (
    row('padding-top:22px;', button) +
    (action.validity
      ? row('padding-top:11px;text-align:center;', paragraph(SMALL, escapeHtml(action.validity)))
      : '')
  );
}

function factsBlock(facts: { label: string; value: string }[]): string {
  const rows = facts
    .map((fact, i) => {
      const divider = i ? `border-top:1px solid ${LINE};` : '';
      const cell = `font-family:${FONT};font-size:13px;line-height:1.48;padding:10px 0;vertical-align:top;${divider}`;
      return (
        `<tr><td style="${cell}color:${MUTED};padding-right:13px;">${escapeHtml(fact.label)}</td>` +
        `<td align="right" style="${cell}color:${INK};font-weight:500;overflow-wrap:anywhere;">` +
        `${escapeHtml(fact.value)}</td></tr>`
      );
    })
    .join('');
  return row(
    'padding-top:20px;',
    `${TABLE} style="background:${CANVAS};padding:3px 15px;border-radius:13px;">${rows}</table>`,
  );
}

// Always show the destination so the recipient can inspect or copy it.
function fallbackLink(url: string): string {
  return row(
    'padding-top:22px;',
    paragraph(
      `${FINE}padding-top:17px;border-top:1px solid ${LINE};`,
      'If the button does not work, paste this into your browser.',
    ) +
      paragraph(
        `${FINE}margin-top:6px;word-break:normal;word-wrap:break-word;overflow-wrap:anywhere;color:#455771;`,
        escapeHtml(url),
      ),
  );
}

export function renderEmail(content: EmailContent): RenderedEmail {
  // Built twice, escaped only for the HTML part: the text part must stay literal.
  const appName = content.app ?? 'aidenjang';
  const why = (name: string): string => {
    switch (content.reason) {
      case 'sign-in':
        return `You are getting this because someone used this address to sign in to ${name}.`;
      case 'sign-up':
        return `You are getting this because this address was used to make an account on ${name}.`;
      case 'password-reset':
        return `You are getting this because somebody asked to reset the password for this address on ${name}.`;
      // No app name: a credential change is about the account, which is the same one everywhere.
      case 'alert':
        return 'You are getting this as a security notice for the account on this address.';
    }
  };
  const { action, ifNotYou } = content;
  const notes =
    typeof content.footnote === 'string' ? [content.footnote] : (content.footnote ?? []);
  const reassurance = 'If this was you, there is nothing to do.';
  const warning = 'If it was not,';
  const message =
    row(
      '',
      `<h1 style="margin:0;font-size:28px;font-weight:600;line-height:1.18;letter-spacing:-0.042em;color:${INK};">${escapeHtml(content.heading)}</h1>`,
    ) +
    content.paragraphs
      .map((p) =>
        row('padding-top:13px;', paragraph(`font-size:15px;line-height:1.56;color:${INK};`, p)),
      )
      .join('') +
    (content.facts ? factsBlock(content.facts) : '') +
    (ifNotYou
      ? row(
          'padding-top:18px;',
          paragraph(SMALL, reassurance) +
            paragraph(
              `${SMALL}margin-top:8px;`,
              `<strong style="font-weight:600;color:${INK};">${warning}</strong> ${escapeHtml(ifNotYou)}`,
            ),
        )
      : '') +
    (action ? actionBlock(action) : '') +
    (notes.length
      ? row(
          'padding-top:20px;',
          notes
            .map((note, i) => paragraph(i ? `${SMALL}margin-top:10px;` : SMALL, escapeHtml(note)))
            .join(''),
        )
      : '') +
    (action ? fallbackLink(action.url) : '');

  // Stay recognisable when the reader blocks images.
  const brand =
    `<span style="font-weight:700;font-size:17px;letter-spacing:-0.04em;color:${INK};">aidenjang</span>` +
    `<span style="margin-left:13px;padding-left:13px;border-left:1px solid #ccd6e5;color:#495971;font-size:14px;font-weight:400;">Accounts</span>`;
  const card =
    `${TABLE} style="background:#ffffff;border:1px solid ${LINE};border-radius:22px;table-layout:fixed;">` +
    row('padding:6.5%;text-align:left;', `${TABLE}>${message}</table>`) +
    '</table>';
  const footer = paragraph(FINE, `${why(escapeHtml(appName))} This mailbox is not monitored.`);

  const html =
    `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">` +
    `<title>${escapeHtml(content.heading)}</title></head>` +
    `<body style="margin:0;background:${CANVAS};padding:0;">` +
    preheaderBlock(content.preheader) +
    `${TABLE} style="background:${CANVAS};padding:34px 16px;"><tr><td align="center">` +
    `${TABLE} style="max-width:520px;table-layout:fixed;">` +
    row('padding:0 4px 22px;text-align:left;', brand) +
    row('', card) +
    row('padding:19px 6.5% 0;text-align:left;', footer) +
    '</table></td></tr></table></body></html>';

  const text = [
    content.heading,
    '',
    ...content.paragraphs.map(stripTags),
    ...(content.facts ? ['', ...content.facts.map((fact) => `${fact.label}: ${fact.value}`)] : []),
    ...(ifNotYou ? ['', reassurance, `${warning} ${ifNotYou}`] : []),
    ...(action ? ['', `${action.label}: ${action.url}`] : []),
    ...(action?.validity ? [action.validity] : []),
    ...(notes.length ? ['', ...notes] : []),
    '',
    '--',
    why(appName),
    'This mailbox is not monitored.',
  ].join('\n');

  return { html, text };
}

/** Body copy carries the odd `<strong>` and `<a>`. */
function stripTags(value: string): string {
  return value
    .replace(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g, '$2 ($1)')
    .replace(/<[^>]+>/g, '')
    .replace(
      /&(?:amp|lt|gt|quot|#39);/g,
      (entity) =>
        ({
          '&amp;': '&',
          '&lt;': '<',
          '&gt;': '>',
          '&quot;': '"',
          '&#39;': "'",
        })[entity] ?? entity,
    );
}

/** UTC, named as such: the service knows the account's coarse location but not its timezone, and
 *  guessing wrong on a security alert is worse than being explicit. */
export function readableTime(at: Date): string {
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(at);
  return `${formatted} UTC`;
}
