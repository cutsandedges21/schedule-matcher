// src/domain/settingsNav.ts

/** The pages whose navigation bar is the Settings one rather than the main tabs. */
export function usesSettingsNav(pathname: string): boolean {
  return pathname === '/settings' || pathname.startsWith('/settings/');
}
