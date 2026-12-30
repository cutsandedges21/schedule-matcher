// src/domain/__tests__/settingsNav.test.ts
import { describe, it, expect } from 'vitest';
import { usesSettingsNav } from '../settingsNav';

describe('usesSettingsNav', () => {
  it('is Settings and every page under it', () => {
    for (const path of ['/settings', '/settings/', '/settings/notifications', '/settings/customization']) {
      expect(usesSettingsNav(path), path).toBe(true);
    }
  });

  it('is nowhere else, not even on the pages Settings links to', () => {
    for (const path of ['/', '/schedule', '/schedule/availability', '/notifications', '/friends', '/compare/alice']) {
      expect(usesSettingsNav(path), path).toBe(false);
    }
  });

  it('is not a space’s own settings, which belong to Spaces', () => {
    expect(usesSettingsNav('/spaces/abc/settings')).toBe(false);
  });

  it('does not take a name that only starts the same', () => {
    expect(usesSettingsNav('/settingsx')).toBe(false);
  });
});
