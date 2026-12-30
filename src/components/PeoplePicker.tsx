// src/components/PeoplePicker.tsx
import Avatar from './Avatar';
import Icon from './Icon';

export interface Pickable {
  id: string;
  username: string;
  /** Under the face: "You", or the username. */
  name: string;
  /** Always in, like the person planning the event. */
  locked?: boolean;
}

/** Faces to tap in and out of something. Whoever is in has a ring and a tick. */
export default function PeoplePicker({
  label,
  people,
  picked,
  onToggle,
}: {
  label: string;
  people: Pickable[];
  picked: ReadonlySet<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <ul aria-label={label} className="grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-x-1 gap-y-3">
      {people.map((person) => {
        const on = person.locked || picked.has(person.id);
        return (
          <li key={person.id}>
            <button
              type="button"
              aria-pressed={on}
              disabled={person.locked}
              onClick={() => onToggle(person.id)}
              className="flex w-full flex-col items-center gap-2 pt-1"
            >
              <span className={`relative rounded-full p-1 ring-[3px] ${on ? 'ring-ink' : 'ring-transparent'}`}>
                <Avatar username={person.username} size="lg" />
                {on && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-night">
                    <Icon name="check" className="h-3 w-3" />
                  </span>
                )}
              </span>
              <span className={`w-full truncate text-center text-sm ${on ? 'text-ink' : 'text-muted'}`}>{person.name}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
