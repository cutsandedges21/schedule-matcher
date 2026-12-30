// src/features/friends/QrCode.tsx
import { useEffect, useState } from 'react';

/** Light modules a camera needs around the code to find its edges. */
const QUIET_ZONE = 4;

/** One path for every dark module, a run at a time, on a grid of one unit each. */
function drawModules(rows: boolean[][]): string {
  let path = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      if (!row[x]) continue;
      const start = x;
      while (row[x + 1]) x += 1;
      const run = x + 1 - start;
      path += `M${start} ${y}h${run}v1h-${run}z`;
    }
  });
  return path;
}

/** A square QR code as wide as its place. The encoder is only fetched once one is on screen. */
export default function QrCode({ value, label }: { value: string; label: string }) {
  const [code, setCode] = useState<{ size: number; path: string } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    import('uqr')
      .then(({ encode }) => {
        const { size, data } = encode(value, { ecc: 'M', border: QUIET_ZONE });
        if (!gone) setCode({ size, path: drawModules(data) });
      })
      .catch(() => {
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
    };
  }, [value]);

  if (failed) {
    return (
      <p role="alert" className="flex aspect-square items-center rounded-xl bg-raised p-6 text-base">
        Could not draw your code. Check your connection, or share the link instead.
      </p>
    );
  }

  return (
    // Black on white in every theme, never the theme's own colours: cameras look
    // for dark on light and miss a code that is the other way round.
    <svg
      role="img"
      aria-label={label}
      viewBox={code ? `0 0 ${code.size} ${code.size}` : '0 0 1 1'}
      shapeRendering="crispEdges"
      className="block aspect-square w-full rounded-xl"
      style={{ backgroundColor: '#ffffff' }}
    >
      {code && <path d={code.path} fill="#000000" />}
    </svg>
  );
}
