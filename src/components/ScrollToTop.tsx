// src/components/ScrollToTop.tsx
import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * A new page starts at its top. The router leaves the scroll where the last page
 * had it, so opening Privacy from the bottom of Settings landed halfway down the
 * policy. Going back is left alone: the browser returns to your place by itself.
 * So is a change of filter, which only touches the part of the address after `?`.
 */
export default function ScrollToTop() {
  const { pathname } = useLocation();
  const type = useNavigationType();
  const shown = useRef(pathname);

  useLayoutEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    if (type !== 'POP') window.scrollTo(0, 0);
  }, [pathname, type]);

  return null;
}
