// @vitest-environment jsdom
// src/features/spaces/__tests__/WhoCanJoin.test.tsx
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '@/components/ConfirmDialog';
import { ToastProvider } from '@/components/Toast';

const setSpaceVisibility = vi.fn();
const updateMyMembership = vi.fn();
const reload = vi.fn();
let context: Record<string, unknown>;

vi.mock('../api', () => ({
  setSpaceVisibility: (...args: unknown[]) => setSpaceVisibility(...args),
  updateMyMembership: (...args: unknown[]) => updateMyMembership(...args),
}));
vi.mock('../SpaceLayout', () => ({ useSpace: () => context }));

const { default: WhoCanJoin } = await import('../WhoCanJoin');
const { default: ShareAsk } = await import('../ShareAsk');

function inSpace({ role = 'owner', visibility = 'private', school = null as string | null, shareLevel = 'hidden', members = 3 } = {}) {
  context = {
    space: { id: 's1', name: 'Calc 2 crew', visibility, school, membersCanInvite: true },
    members: Array.from({ length: members }),
    me: { userId: 'me', role, shareLevel, profile: { school: 'dawson' } },
    reload,
  };
}
const show = (element: React.ReactElement) =>
  render(
    <ToastProvider>
      <ConfirmProvider>{element}</ConfirmProvider>
    </ToastProvider>,
  );
const click = (role: string, name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole(role, { name })));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
});

describe('WhoCanJoin', () => {
  it('asks before going public, and starts with the owner’s own college', async () => {
    inSpace();
    show(<WhoCanJoin />);
    await click('radio', /^Public/);
    expect(setSpaceVisibility).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog').textContent).toContain('their schedules are hidden');

    await click('button', 'Cancel');
    expect(setSpaceVisibility).not.toHaveBeenCalled();

    await click('radio', /^Public/);
    await click('button', 'Make public');
    expect(setSpaceVisibility).toHaveBeenCalledWith('s1', 'public', 'dawson');
    expect(reload).toHaveBeenCalled();
  });

  it('goes private without a question, and changes the college on its own', async () => {
    inSpace({ visibility: 'public', school: 'dawson' });
    show(<WhoCanJoin />);
    await click('button', 'Both');
    expect(setSpaceVisibility).toHaveBeenLastCalledWith('s1', 'public', null);
    await click('radio', /^Private/);
    expect(setSpaceVisibility).toHaveBeenLastCalledWith('s1', 'private', null);
  });

  it('is only the owner’s to change', () => {
    inSpace({ role: 'admin', visibility: 'public' });
    show(<WhoCanJoin />);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByText(/This space is public\./)).toBeDefined();
  });
});

describe('ShareAsk', () => {
  it('turns on free or busy, and never class names', async () => {
    inSpace({ visibility: 'public' });
    show(<ShareAsk />);
    await click('button', 'Show them');
    expect(updateMyMembership).toHaveBeenCalledWith('s1', 'me', { shareLevel: 'busy' });
  });

  it('takes no for an answer', async () => {
    inSpace({ visibility: 'public' });
    show(<ShareAsk />);
    await click('button', 'Keep it hidden');
    expect(screen.queryByText('Show them when you’re free?')).toBeNull();
    cleanup();
    show(<ShareAsk />);
    expect(screen.queryByText('Show them when you’re free?')).toBeNull();
  });

  it.each([
    ['private', 'hidden'],
    ['public', 'busy'],
  ])('stays out of the way in a %s space with %s sharing', (visibility, shareLevel) => {
    inSpace({ visibility, shareLevel });
    show(<ShareAsk />);
    expect(screen.queryByText('Show them when you’re free?')).toBeNull();
  });
});
