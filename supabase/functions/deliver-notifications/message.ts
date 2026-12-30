// supabase/functions/deliver-notifications/message.ts
//
// Pure formatting, no Deno and no network, so Vitest can cover it
// (src/features/notifications/__tests__/message.test.ts).

export interface Notice {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
}

/** In-app paths only, like the notifications_link_path constraint. */
export function absoluteLink(appUrl: string, link: string | null): string {
  const base = appUrl.replace(/\/+$/, '');
  return link && /^\/(?!\/)/.test(link) ? base + link : `${base}/notifications`;
}

/**
 * Written the way "Declarative Web Push" asks (8030 is its marker). An iPhone
 * on iOS 18.4 or later then shows it and opens `navigate` by itself, without
 * our service worker: from there a tap on a closed app often opened the front
 * page, or nothing. Every other browser hands the same words to public/sw.js.
 */
export function pushPayload(notice: Notice, appUrl: string): string {
  return JSON.stringify({
    web_push: 8030,
    notification: {
      title: notice.title,
      body: notice.body ?? '',
      navigate: absoluteLink(appUrl, notice.link),
      tag: notice.id,
    },
  });
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Titles hold names students typed, so everything is escaped and the subject is one line. */
export function emailContent(notice: Notice, appUrl: string) {
  const link = absoluteLink(appUrl, notice.link);
  const settings = absoluteLink(appUrl, '/settings/notifications');
  const subject = notice.title.replace(/[\r\n]+/g, ' ').slice(0, 150);
  return {
    subject,
    text: [notice.title, notice.body, link, `Turn these emails off: ${settings}`].filter(Boolean).join('\n\n'),
    html:
      `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#0b0b0c">` +
      `<h1 style="font-size:28px;line-height:1.15;font-weight:500;letter-spacing:-0.02em;margin:0 0 10px">${escapeHtml(notice.title)}</h1>` +
      (notice.body ? `<p style="margin:0 0 24px;font-size:17px;line-height:1.45;color:#4a4a52">${escapeHtml(notice.body)}</p>` : '') +
      `<a href="${escapeHtml(link)}" style="display:inline-block;background:#0b0b0c;color:#fff;padding:15px 28px;border-radius:999px;text-decoration:none;font-size:16px;font-weight:500">Open Schedule Matcher</a>` +
      `<p style="margin:32px 0 0;font-size:13px;color:#6b6b76">You get this because you use Schedule Matcher. ` +
      `<a href="${escapeHtml(settings)}" style="color:#6b6b76">Turn these emails off</a>.</p></div>`,
  };
}

/**
 * What earns an email when no push got through. Polls and role changes can wait
 * in the app. Friend requests stay out: anyone can send one, to anyone.
 */
const EMAIL_KINDS = new Set(['space_invite', 'event_invite', 'event_changed', 'event_reminder', 'task_due']);

export function shouldEmail(kind: string, wantEmail: boolean, pushesDelivered: number): boolean {
  return wantEmail && pushesDelivered === 0 && EMAIL_KINDS.has(kind);
}
