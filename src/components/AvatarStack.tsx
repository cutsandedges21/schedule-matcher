// src/components/AvatarStack.tsx
import Avatar from './Avatar';

/** The first few faces of a group, overlapping, then "+3". */
export default function AvatarStack({ usernames, max = 5 }: { usernames: string[]; max?: number }) {
  const shown = usernames.slice(0, max);
  const rest = usernames.length - shown.length;
  return (
    <span aria-hidden className="flex items-center">
      {shown.map((username, i) => (
        <span key={username} className={`rounded-full bg-night p-[3px] ${i > 0 ? '-ml-2' : ''}`}>
          <Avatar username={username} />
        </span>
      ))}
      {rest > 0 && <span className="ml-2 text-base font-medium">+{rest}</span>}
    </span>
  );
}
