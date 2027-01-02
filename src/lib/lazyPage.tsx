// src/lib/lazyPage.tsx
import { lazy, useState, type ComponentType } from 'react';
import { orNewVersion } from './newVersion';

type Load = () => Promise<{ default: ComponentType }>;

const pages: Load[] = [];

/**
 * `lazy`, for pages that are also fetched before anybody asks for them. One
 * that has already arrived is drawn in the same frame as the tap; React's own
 * `lazy` always waits a beat, even for code it has.
 */
export function lazyPage(load: Load): ComponentType {
  let ready: ComponentType | null = null;
  const fetchPage: Load = async () => {
    const page = await load();
    ready = page.default;
    return page;
  };
  pages.push(fetchPage);
  const Later = lazy(orNewVersion(fetchPage));

  return function Page() {
    // Settled once per visit: swapping one for the other would start the page over.
    const [Shown] = useState(() => ready ?? Later);
    return <Shown />;
  };
}

/** Fetches every page's code, a few at a time. One that fails is fetched again when it is opened. */
export async function fetchPages(): Promise<void> {
  const left = [...pages];
  const next = async () => {
    for (let load = left.shift(); load; load = left.shift()) await load().catch(() => {});
  };
  await Promise.all([next(), next(), next()]);
}
