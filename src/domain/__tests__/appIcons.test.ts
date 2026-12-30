// src/domain/__tests__/appIcons.test.ts
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_ICONS, DEFAULT_APP_ICON, appIconById, appIconInPath, appIconPath } from '../appIcons';

const PUBLIC = path.resolve(__dirname, '../../../public');
const file = (url: string) => path.join(PUBLIC, url);

/** Width and height, straight out of the PNG header. */
const pngSize = (url: string) => {
  const png = readFileSync(file(url));
  return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
};

describe('app icons', () => {
  it('offers the default first, then the two others', () => {
    expect(APP_ICONS.map((icon) => icon.name)).toEqual(['One free slot', 'Peek', 'u free?']);
    expect(APP_ICONS[0]).toBe(DEFAULT_APP_ICON);
  });

  it('finds an icon by id and by address', () => {
    expect(appIconById('peek')?.name).toBe('Peek');
    expect(appIconById('nope')).toBeNull();
    expect(appIconById(null)).toBeNull();
    for (const icon of APP_ICONS) expect(appIconInPath(appIconPath(icon.id))).toBe(icon);
    expect(appIconInPath('/icon/peek/')?.id).toBe('peek');
    expect(appIconInPath('/icon/nope')).toBeNull();
    expect(appIconInPath('/icons/peek.svg')).toBeNull();
  });

  // A wrong path here is a blank square on someone's home screen.
  describe.each(APP_ICONS)('$name', (icon) => {
    const manifest = () => JSON.parse(readFileSync(file(icon.manifest), 'utf8'));

    it('has a drawing, and the 180px picture iPhones read', () => {
      expect(existsSync(file(icon.svg))).toBe(true);
      expect(pngSize(icon.touch)).toBe('180x180');
    });

    it('has a manifest whose pictures exist at the sizes it promises', () => {
      const { icons } = manifest();
      expect(icons).toHaveLength(3);
      for (const picture of icons) expect(pngSize(picture.src)).toBe(picture.sizes);
    });

    it('is the same app as the others, and says which icon it was added with', () => {
      const { id, start_url: start, icons, ...rest } = manifest();
      const { id: _id, start_url: _start, icons: _icons, ...expected } = JSON.parse(
        readFileSync(file(DEFAULT_APP_ICON.manifest), 'utf8'),
      );
      expect(id).toBe('/');
      expect(start).toBe(icon === DEFAULT_APP_ICON ? '/' : `/?icon=${icon.id}`);
      expect(rest).toEqual(expected);
      expect(icons[0].src).toContain(icon === DEFAULT_APP_ICON ? '/icon-' : `/icons/${icon.id}-`);
    });
  });
});
