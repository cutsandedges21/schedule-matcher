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

it('push payload carries the in-app path', () => {
  expect(JSON.parse(pushPayload({ ...notice, body: null, link: null }))).toMatchObject({ body: '', link: '/notifications', tag: 'n1' });
});

describe('shouldEmail', () => {
  it('is the fallback when no push got through', () => {
    expect(shouldEmail('space_invite', true, 0)).toBe(true);
    expect(shouldEmail('space_invite', true, 1)).toBe(false);
    expect(shouldEmail('space_invite', false, 0)).toBe(false);
    expect(shouldEmail('poll_open', true, 0)).toBe(false);
  });
});
