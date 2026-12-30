// @vitest-environment jsdom
// src/features/profile/__tests__/ProfilePhoto.test.tsx
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const patchProfile = vi.fn();
const savePhoto = vi.fn();
const removePhoto = vi.fn();
const prepareAvatar = vi.fn();
const rememberPhoto = vi.fn();
let photo: string | null;

vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ profile: { id: 'me', username: 'riley' }, patchProfile }),
}));
vi.mock('../api', () => ({ savePhoto, removePhoto }));
vi.mock('../photos', () => ({ usePhoto: () => photo, rememberPhoto, photoFailed: vi.fn() }));
vi.mock('@/domain/image', () => ({ prepareAvatar }));
const { default: ProfilePhoto } = await import('../ProfilePhoto');

let opened: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  photo = null;
  vi.clearAllMocks();
  prepareAvatar.mockResolvedValue(new Blob(['x']));
  savePhoto.mockResolvedValue('https://x/new.jpg');
  removePhoto.mockResolvedValue(undefined);
  URL.createObjectURL = () => 'blob:preview';
  URL.revokeObjectURL = () => {};
  // jsdom never loads pictures; answer as a browser with the file at hand would.
  vi.stubGlobal(
    'Image',
    class {
      onload = () => {};
      set src(_: string) {
        queueMicrotask(() => this.onload());
      }
    }
  );
  opened = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const button = () => screen.getByRole('button', { name: /Add a photo|Change your photo/ });
const pencil = () => button().querySelector('svg');
/** detail 1 is a finger or a mouse; the keyboard sends 0. */
const tap = () => fireEvent.click(button(), { detail: 1 });
const pick = () =>
  fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'me.jpg')] } });

describe('changing the picture', () => {
  it('shows the pencil on the first tap and opens the chooser on the second', () => {
    render(<ProfilePhoto />);
    expect(pencil()).toBeNull();
    tap();
    expect(pencil()).not.toBeNull();
    expect(opened).not.toHaveBeenCalled();
    tap();
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it('puts it back on a tap elsewhere or Escape', () => {
    render(<ProfilePhoto />);
    tap();
    fireEvent.pointerDown(document.body);
    expect(pencil()).toBeNull();
    tap();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(pencil()).toBeNull();
  });

  it('opens the chooser at once from the keyboard', () => {
    render(<ProfilePhoto />);
    fireEvent.click(button(), { detail: 0 });
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it('uploads the pick and tells every screen', async () => {
    render(<ProfilePhoto />);
    pick();
    await screen.findByText('Your photo is updated.');
    expect(rememberPhoto).toHaveBeenCalledWith('riley', 'https://x/new.jpg');
    expect(patchProfile).toHaveBeenCalledWith({ avatarUrl: 'https://x/new.jpg' });
  });

  it('says what went wrong, changes nothing, and clears it on the next tap', async () => {
    savePhoto.mockRejectedValue(new Error('Could not upload your photo.'));
    render(<ProfilePhoto />);
    pick();
    expect((await screen.findByRole('alert')).textContent).toBe('Could not upload your photo.');
    expect(rememberPhoto).not.toHaveBeenCalled();
    await waitFor(() => expect(button().getAttribute('aria-busy')).toBe('false'));
    tap();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('removing it', () => {
  it('is only offered when there is a photo', () => {
    render(<ProfilePhoto />);
    expect(screen.queryByRole('button', { name: 'Remove your photo' })).toBeNull();
  });

  it('asks first, then goes back to initials everywhere', async () => {
    photo = 'https://x/old.jpg';
    const sure = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<ProfilePhoto />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove your photo' }));
    await waitFor(() => expect(sure).toHaveBeenCalledTimes(1));
    expect(removePhoto).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove your photo' }));
    await screen.findByText('Your photo is removed.');
    expect(removePhoto).toHaveBeenCalledWith('me');
    expect(rememberPhoto).toHaveBeenCalledWith('riley', null);
    expect(patchProfile).toHaveBeenCalledWith({ avatarUrl: null });
  });
});
