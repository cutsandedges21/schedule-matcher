import { describe, expect, it, vi } from 'vitest';
import { centredSquare, encodeUnder, prepareAvatar } from '../image';

describe('centredSquare', () => {
  it('takes the middle of a wide, a tall and a square picture', () => {
    expect(centredSquare(400, 300)).toEqual({ x: 50, y: 0, size: 300 });
    expect(centredSquare(300, 401)).toEqual({ x: 0, y: 50, size: 300 });
    expect(centredSquare(90, 90)).toEqual({ x: 0, y: 0, size: 90 });
  });
});

describe('encodeUnder', () => {
  const sized = (size: number) => ({ size }) as Blob;

  it('stops at the first quality that is small enough', async () => {
    const encode = vi.fn(async (quality: number) => sized(quality * 1000));
    expect((await encodeUnder(700, encode))?.size).toBe(700);
    expect(encode).toHaveBeenCalledTimes(2);
  });

  it('settles for the smallest when none is, and gives up when encoding fails', async () => {
    expect((await encodeUnder(1, async (quality) => sized(quality * 1000)))?.size).toBe(350);
    expect(await encodeUnder(1, async () => null)).toBeNull();
  });
});

it('turns down an enormous file before opening it', async () => {
  const file = { size: 31 * 1024 * 1024, name: 'a.jpg', type: 'image/jpeg' } as File;
  await expect(prepareAvatar(file, 'red')).rejects.toThrow('Pick one under 30 MB');
});
