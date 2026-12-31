// @vitest-environment jsdom
// src/features/legal/__tests__/AcceptDocuments.test.tsx
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Row = { document: string; version: string; language: string };
let saved: Row[] = [];
let failure: { code: string } | null = null;
/** The question what they accepted before gets no answer. */
let offline = false;
const asked = vi.fn();
const insert = vi.fn(async (row: Row) => {
  if (failure) return { error: failure };
  saved.push(row);
  return { error: null };
});
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      insert,
      select: () => ({
        eq: (_id: string, userId: string) => ({
          eq: async (_version: string, version: string) => {
            asked(userId, version);
            if (offline) return { data: null, error: { code: '' } };
            return { data: saved.filter((row) => row.version === version), error: null };
          },
        }),
      }),
    }),
  },
}));
const signOut = vi.fn(async () => {});
let students = 0;
const session = { user: { id: '' } };
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ session, signOut, profile: { username: 'riley' } }) }));

const { default: AcceptDocuments } = await import('../AcceptDocuments');
const { LAST_UPDATED_EN, LAST_UPDATED_FR, LEGAL_VERSION, WHAT_CHANGED } = await import('../LegalLayout');
const { hasAccepted } = await import('../acceptance');

/** How far below the top of the accept bar the text still goes on. */
let left = 5000;
const onDone = vi.fn();
let path = '';
function Where() {
  path = useLocation().pathname;
  return null;
}
const show = (older: boolean) =>
  render(
    <MemoryRouter initialEntries={['/onboarding']}>
      <AcceptDocuments older={older} onDone={onDone} />
      <Where />
    </MemoryRouter>,
  );
/** Up to the first document, in English. */
async function open(older = false) {
  show(older);
  fireEvent.click(await screen.findByRole('button', { name: 'Read in English' }));
}
const title = (name: string) => screen.findByRole('heading', { level: 1, name });
const box = () => screen.getByRole<HTMLInputElement>('checkbox');
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
function scrollTo(toGo: number) {
  left = toGo;
  fireEvent.scroll(window);
}
async function accept() {
  scrollTo(0);
  fireEvent.click(box());
  left = 5000;
  fireEvent.click(button(/Continue|Continuer/));
}

beforeEach(() => {
  saved = [];
  failure = null;
  offline = false;
  session.user.id = `student-${++students}`;
  localStorage.clear();
  left = 5000;
  for (const mock of [insert, asked, signOut, onDone]) mock.mockClear();
  window.scrollTo = vi.fn();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const isBar = this.classList.contains('sticky');
    return { top: isBar ? 600 : 600 + left, height: isBar ? 150 : 0 } as DOMRect;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('asks for the language first, in both, French on top', async () => {
  show(false);
  await screen.findByRole('button', { name: 'Lire en français' });
  const names = screen.getAllByRole('button').map((b) => b.textContent);
  expect(names.slice(0, 2)).toEqual(['Lire en français', 'Read in English']);
  expect(screen.queryByRole('checkbox')).toBeNull();
  fireEvent.click(button('Lire en français'));
  await title('Politique de confidentialité');
  await accept();
  await title('Conditions d’utilisation');
  expect(saved).toEqual([{ document: 'privacy', version: LEGAL_VERSION, language: 'fr' }]);
});

it('carries on in the language they had', async () => {
  saved = [{ document: 'privacy', version: LEGAL_VERSION, language: 'fr' }];
  show(false);
  await title('Conditions d’utilisation');
});

it('unlocks the box at the end of the document, not before', async () => {
  await open();
  await title('Privacy Policy');
  expect(box().disabled).toBe(true);
  expect(button('Continue').disabled).toBe(true);
  expect(screen.getByText('Scroll to the end first.')).toBeTruthy();
  scrollTo(40);
  expect(box().disabled).toBe(true);
  scrollTo(0);
  expect(box().disabled).toBe(false);
  // Still theirs to tick.
  expect(box().checked).toBe(false);
  expect(button('Continue').disabled).toBe(true);
  fireEvent.click(box());
  expect(button('Continue').disabled).toBe(false);
});

it('goes from the privacy policy to the terms, and only then on', async () => {
  await open();
  await title('Privacy Policy');
  await accept();
  await title('Terms of Service');
  expect(onDone).not.toHaveBeenCalled();
  // A new document, so to its end again.
  expect(box().disabled).toBe(true);
  await accept();
  await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  expect(saved).toEqual([
    { document: 'privacy', version: LEGAL_VERSION, language: 'en' },
    { document: 'terms', version: LEGAL_VERSION, language: 'en' },
  ]);
});

it('carries on where they were, and asks for nothing twice', async () => {
  saved = [{ document: 'privacy', version: LEGAL_VERSION, language: 'en' }];
  show(false);
  await title('Terms of Service');
  expect(asked).toHaveBeenCalledWith(session.user.id, LEGAL_VERSION);
  cleanup();
  saved.push({ document: 'terms', version: LEGAL_VERSION, language: 'en' });
  show(false);
  await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole('checkbox')).toBeNull();
});

it('does not count an older version', async () => {
  saved = [{ document: 'privacy', version: '2026-01-01', language: 'en' }];
  await open();
  await title('Privacy Policy');
});

it('has the French text one tap away, to be read to its own end', async () => {
  await open();
  await title('Privacy Policy');
  scrollTo(0);
  left = 5000;
  fireEvent.click(button('Français'));
  await title('Politique de confidentialité');
  expect(box().disabled).toBe(true);
  await accept();
  await title('Conditions d’utilisation');
  expect(saved).toEqual([{ document: 'privacy', version: LEGAL_VERSION, language: 'fr' }]);
});

it('stays put when it cannot be saved', async () => {
  failure = { code: '500' };
  await open();
  await title('Privacy Policy');
  await accept();
  expect((await screen.findByRole('alert')).textContent).toContain('Could not save that');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Privacy Policy');
  // Saved by the first try after all.
  failure = { code: '23505' };
  fireEvent.click(button('Continue'));
  await title('Terms of Service');
});

it('goes one step back for the privacy policy the terms link to', async () => {
  await open();
  await title('Privacy Policy');
  await accept();
  await title('Terms of Service');
  fireEvent.click(screen.getAllByRole('link', { name: 'Privacy Policy' })[0]);
  await title('Privacy Policy');
  expect(path).toBe('/onboarding');
  expect(box().checked).toBe(true);
  fireEvent.click(button('Continue'));
  await title('Terms of Service');
  expect(insert).toHaveBeenCalledTimes(1);
});

it('lets someone who does not accept sign out', async () => {
  await open();
  await title('Privacy Policy');
  fireEvent.click(button('Don’t accept? Sign out'));
  expect(signOut).toHaveBeenCalled();
});

it('files an acceptance under the date the documents show', () => {
  const day = new Date(`${LEGAL_VERSION}T12:00:00Z`);
  expect(LAST_UPDATED_EN).toBe(day.toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' }));
  expect(LAST_UPDATED_FR).toBe(day.toLocaleDateString('fr-CA', { dateStyle: 'long', timeZone: 'UTC' }));
});

describe('for an account from before', () => {
  it('says what changed, on the first document only', async () => {
    await open(true);
    await title('Privacy Policy');
    const changed = screen.getByRole('heading', { name: 'What changed' }).closest('section')!;
    expect(changed.querySelectorAll('li')).toHaveLength(WHAT_CHANGED.en.length);
    await accept();
    await title('Terms of Service');
    expect(screen.queryByRole('heading', { name: 'What changed' })).toBeNull();
    await accept();
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(hasAccepted(session.user.id)).toBe(true);
    expect(localStorage.getItem(`sm:accepted:${session.user.id}`)).toBe(LEGAL_VERSION);
  });

  it('lets them delete the account instead, which is behind this otherwise', async () => {
    await open(true);
    await title('Privacy Policy');
    expect(button('Delete my account')).toBeTruthy();
    cleanup();
    await open(false);
    await title('Privacy Policy');
    expect(screen.queryByRole('button', { name: 'Delete my account' })).toBeNull();
  });

  it('does not keep them out of the app when nobody answers, and asks again next time', async () => {
    offline = true;
    show(true);
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(hasAccepted(session.user.id)).toBe(true);
    expect(localStorage.getItem(`sm:accepted:${session.user.id}`)).toBeNull();
  });

  it('still asks someone new when nobody answers', async () => {
    offline = true;
    await open(false);
    await title('Privacy Policy');
    expect(onDone).not.toHaveBeenCalled();
  });
});
