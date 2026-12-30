import { describe, expect, it } from 'vitest';
import { absoluteLink, emailContent, pushPayload, shouldEmail } from '../../../../supabase/functions/deliver-notifications/message';

const APP = 'https://www.schedulematcher.app';
const notice = {
  id: 'n1', user_id: 'u1', kind: 'space_invite', link: '/spaces',
  title: 'Invitation to "<img src=x onerror=alert(1)>"', body: '@bob invited you & yours.',
};

describe('links', () => {
  it('stay inside the app', () => {
    expect(absoluteLink(`${APP}/`, '/spaces')).toBe(`${APP}/spaces`);
    for (const bad of [null, '//evil.example', 'https://evil.example', 'javascript:alert(1)']) {
      expect(absoluteLink(APP, bad)).toBe(`${APP}/notifications`);
    }
  });
});

describe('emailContent', () => {
  it('escapes what students typed', () => {
    const { html } = emailContent(notice, APP);
    expect(html).not.toContain('<img');
    expect(html).toContain('&#60;img');
    expect(html).toContain('you &#38; yours');
  });
  it('keeps the subject on one line and says how to stop', () => {
    const mail = emailContent({ ...notice, title: 'Hi\r\nBcc: x@y.z' }, APP);
    expect(mail.subject).toBe('Hi Bcc: x@y.z');
    expect(mail.text).toContain(`${APP}/settings/notifications`);
  });
});

describe('pushPayload', () => {
  it('has what an iPhone needs to show it and open the right page by itself', () => {
    expect(JSON.parse(pushPayload({ ...notice, body: null }, APP))).toEqual({
      web_push: 8030,
      notification: { title: notice.title, body: '', navigate: `${APP}/spaces`, tag: 'n1' },
    });
  });
  it('fits in one push message at its longest', () => {
    const longest = { ...notice, title: '日'.repeat(200), body: '日'.repeat(500), link: `/spaces/${'a'.repeat(36)}/tasks?task=${'b'.repeat(36)}` };
    // 4096 is the limit, and encryption adds 103.
    expect(new TextEncoder().encode(pushPayload(longest, APP)).length).toBeLessThan(4096 - 103);
  });
});

describe('shouldEmail', () => {
  it('is the fallback when no push got through', () => {
    expect(shouldEmail('space_invite', true, 0)).toBe(true);
    expect(shouldEmail('space_invite', true, 1)).toBe(false);
    expect(shouldEmail('space_invite', false, 0)).toBe(false);
    expect(shouldEmail('poll_open', true, 0)).toBe(false);
    expect(shouldEmail('friend_request', true, 0)).toBe(false);
  });
});
