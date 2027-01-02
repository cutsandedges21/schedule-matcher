// @vitest-environment jsdom
// src/features/friends/__tests__/invite.test.ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { inviteLink, shareInvite } from '../invite';

const LINK = `${window.location.origin}/invite/riley`;

/** jsdom has neither, which makes it a browser with no share sheet and no clipboard. */
function browser(has: { share?: unknown; writeText?: unknown }) {
  vi.stubGlobal('navigator', {
    ...(has.share ? { share: has.share } : {}),
    ...(has.writeText ? { clipboard: { writeText: has.writeText } } : {}),
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('shareInvite', () => {
  it('hands the student’s own link to the share sheet, and leaves the clipboard alone', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn();
    browser({ share, writeText });

    expect(await shareInvite('riley')).toBe('shared');
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ title: 'Schedule Matcher', url: LINK }));
    expect(writeText).not.toHaveBeenCalled();
  });

  it('takes closing the share sheet for an answer', async () => {
    const writeText = vi.fn();
    browser({ share: vi.fn().mockRejectedValue(new DOMException('closed', 'AbortError')), writeText });

    expect(await shareInvite('riley')).toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies the link when the browser refuses the share sheet', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    browser({ share: vi.fn().mockRejectedValue(new DOMException('no tap', 'NotAllowedError')), writeText });

    expect(await shareInvite('riley')).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(LINK);
  });

  it('copies the link where there is no share sheet', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    browser({ writeText });

    expect(await shareInvite('riley')).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(LINK);
  });

  it('fails when the browser will not copy, so the page can show the link instead', async () => {
    browser({ writeText: vi.fn().mockRejectedValue(new Error('denied')) });
    await expect(shareInvite('riley')).rejects.toThrow('denied');
    expect(inviteLink('riley')).toBe(LINK);
  });
});
