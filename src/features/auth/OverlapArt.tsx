// src/features/auth/OverlapArt.tsx

/** Four made-up days, as [class colour, start %, height %]. */
const DAYS: readonly (readonly [string, number, number])[][] = [
  [['bg-peri', 6, 26], ['bg-peach', 66, 22]],
  [['bg-pink', 14, 20], ['bg-aqua', 64, 14]],
  [['bg-butter', 4, 30], ['bg-lilac', 70, 20]],
  [['bg-mint', 18, 18], ['bg-azure', 62, 30]],
];

/** The whole idea in one picture: four people's days, and the gap they share. Fills its positioned parent. */
export default function OverlapArt() {
  return (
    <div aria-hidden className="absolute inset-0 flex gap-2">
      {DAYS.map((blocks, i) => (
        <span key={i} className="relative flex-1 overflow-hidden rounded-[28px] bg-surface">
          {blocks.map(([color, top, height]) => (
            <span
              key={top}
              className={`absolute inset-x-1 rounded-[22px] ${color}`}
              style={{ top: `${top}%`, height: `${height}%` }}
            />
          ))}
        </span>
      ))}
      <span className="absolute inset-x-0 top-[40%] flex h-[17%] origin-left items-center justify-center rounded-full bg-free text-xl font-medium text-night motion-safe:animate-line-up">
        All free
      </span>
    </div>
  );
}
