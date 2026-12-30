// src/lib/safariBar.ts

/**
 * How many pixels of page Safari's bars give back when they shrink on a scroll.
 * It is the only trace a page gets of which bar layout the student chose: see
 * hidesShare(). Zero when the browser can't say.
 */
export function safariBarTravel(): number {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;top:0;width:0;visibility:hidden;pointer-events:none';
  document.body.append(probe);
  const height = (value: string) => {
    probe.style.height = value;
    return probe.getBoundingClientRect().height;
  };
  const travel = height('100lvh') - height('100svh');
  probe.remove();
  return travel;
}
