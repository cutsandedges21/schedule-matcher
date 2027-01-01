// src/features/tour/__tests__/steps.test.ts
import { describe, expect, it } from 'vitest';
import { PARTS, tourSteps } from '../steps';

const collegeDates = [{ title: 'Last day to change courses', note: null, first_day: '2027-01-31', last_day: '2027-01-31', exams: false }];


describe.each([
  ['a phone', false, false],
  ['a computer', true, false],
  ['a phone, with Omnivox', false, true],
  ['a computer, with Omnivox', true, true],
])('the stops on %s', (_name, wide, omnivox) => {
  const steps = tourSteps({ date: '2027-01-05', zone: 'America/Toronto', omnivox, collegeDates }, wide);

  it('have a name of their own', () => {
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
  });

  it('go through every part, once, in order', () => {
    const order = steps.map((s) => s.part).filter((part, i, all) => part !== all[i - 1]);
    expect(order).toEqual(PARTS.map((p) => p.id));
  });

  it('are ten at most in each part', () => {
    for (const { id } of PARTS) expect(steps.filter((s) => s.part === id).length, id).toBeLessThanOrEqual(10);
  });

  it('are short enough to read', () => {
    for (const { id, title, body } of steps) {
      expect(title.split(' ').length, id).toBeLessThanOrEqual(5);
      expect(body.split(' ').length, id).toBeLessThanOrEqual(32);
    }
  });

  it('cover every page in the menu and every page of Settings', () => {
    const pages = new Set(steps.map((s) => s.path.split('?')[0]));
    for (const page of ['/', '/schedule', '/compare', '/spaces', '/calendar', '/tasks', '/friends', '/notifications', '/settings',
      '/settings/notifications', '/settings/customization', '/schedule/availability', '/upload', '/plan', '/spaces/new']) {
      expect(pages, page).toContain(page);
    }
  });

  it('show Omnivox to those who have it, and no sign of it to anyone else', () => {
    const about = steps.filter((s) => s.path.startsWith('/coursework') || /omnivox|due dates/i.test(s.title + s.id));
    expect(about.length > 0).toBe(omnivox);
    expect(steps.some((s) => s.id === 'due-dates-tab')).toBe(omnivox && !wide);
    if (omnivox) for (const page of ['/coursework', '/coursework/connect']) expect(steps.map((s) => s.path), page).toContain(page);
  });

  it('close every bold name they open', () => {
    for (const { id, title, body } of steps) {
      expect(title, id).not.toContain('**');
      expect(body.split('**').length % 2, id).toBe(1);
      for (const [i, part] of body.split('**').entries()) if (i % 2) expect(part, id).toMatch(/^\S(.*\S)?$/);
    }
  });

  it('never mention a time zone, or money for a coffee', () => {
    for (const { title, body } of steps) expect(`${title} ${body}`).not.toMatch(/time zone|coffee/i);
  });
});

it('speak of a college’s dates only where there are some', () => {
  const calendar = (dates: typeof collegeDates) =>
    tourSteps({ date: '2027-01-05', zone: 'America/Toronto', omnivox: false, collegeDates: dates }, false).find((s) => s.path === '/calendar')!.body;
  expect(calendar(collegeDates)).toMatch(/deadlines and exam days/);
  expect(calendar([])).not.toMatch(/college/);
});

it('name the button for adding classes by what it says', () => {
  const upload = (courseList: string | null) =>
    tourSteps({ date: '2027-01-05', zone: 'America/Toronto', omnivox: false, collegeDates }, false, courseList).find((s) => s.id === 'upload')!.body;
  expect(upload(null)).toContain('**type them in instead**');
  expect(upload('Dawson')).toContain('**pick them from Dawson’s course list**');
  expect(upload('Dawson').split(' ').length).toBeLessThanOrEqual(32);
});
