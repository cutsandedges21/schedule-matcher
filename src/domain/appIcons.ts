// src/domain/appIcons.ts
//
// The three logos: a default, and two a student can pick in Settings. Every
// path is under public/, where the SVG is the only copy of each drawing and
// `npm run icons` makes the PNGs from it.

export type AppIconId = 'slot' | 'peek' | 'u-free';

export interface AppIcon {
  id: AppIconId;
  name: string;
  /** The drawing: the browser tab, and the logo inside the app. */
  svg: string;
  /** What an iPhone reads when the app is added to a home screen. */
  touch: string;
  /** What every other phone reads. */
  manifest: string;
  /** How far to crop in for the logo. Much more and the round corners cut the drawing. */
  zoom: number;
}

export const DEFAULT_APP_ICON: AppIcon = {
  id: 'slot',
  name: 'One free slot',
  svg: '/icon.svg',
  touch: '/apple-touch-icon.png',
  manifest: '/manifest.webmanifest',
  zoom: 1.08,
};

export const APP_ICONS: readonly AppIcon[] = [
  DEFAULT_APP_ICON,
  {
    id: 'peek',
    name: 'Peek',
    svg: '/icons/peek.svg',
    touch: '/icons/peek-180.png',
    manifest: '/icons/peek.webmanifest',
    zoom: 1,
  },
  {
    id: 'u-free',
    name: 'u free?',
    svg: '/icons/u-free.svg',
    touch: '/icons/u-free-180.png',
    manifest: '/icons/u-free.webmanifest',
    zoom: 1,
  },
];

export function appIconById(id: string | null | undefined): AppIcon | null {
  return APP_ICONS.find((icon) => icon.id === id) ?? null;
}

/** The page that puts one of them on a home screen. */
export const appIconPath = (id: AppIconId): string => `/icon/${id}`;

/** The icon a `/icon/peek` address is about. */
export function appIconInPath(pathname: string): AppIcon | null {
  return appIconById(/^\/icon\/([\w-]+)\/?$/.exec(pathname)?.[1]);
}
