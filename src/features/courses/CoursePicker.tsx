// src/features/courses/CoursePicker.tsx
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import Button from '@/components/Button';
import { TextField } from '@/components/Field';
import Icon from '@/components/Icon';
import { Badge, Notice, rowClassName } from '@/components/Layout';
import Spinner from '@/components/Spinner';
import TwoLines from '@/components/TwoLines';
import {
  classNameOf,
  courseSearch,
  hasSection,
  isOfSection,
  narrowSections,
  sectionClasses,
  timesOf,
  type Course,
  type CourseList,
  type Section,
} from '@/domain/courseList';
import { formatRun } from '@/domain/schoolCalendar';
import type { ExtractedClass } from '@/domain/types';
import { cn } from '@/lib/cn';
import { useModal } from '@/lib/useModal';
import type { Courses } from './useCourseList';

/** Nobody reads past this many. Another letter does more. */
const SHOWN = 40;
/** With more sections than this there is a field to narrow them down. */
const FEW = 8;

const row = cn(rowClassName, 'bg-raised active:bg-high');
const counted = (sections: readonly Section[]) => (sections.length === 1 ? '1 section' : `${sections.length} sections`);
const different = (values: (string | undefined)[]) => [...new Set(values.filter(Boolean))].join(', ');
/** Each time on a line of its own. */
const times = (section: Section) =>
  timesOf(section.meetings).map((time) => (
    <span key={time} className="block">
      {time}
    </span>
  ));

interface Props {
  courses: Courses;
  /** The schedule being put together. What is picked goes straight into it. */
  value: ExtractedClass[];
  onChange: (next: ExtractedClass[]) => void;
  /** "Type it in instead", with what is known about the class so far. */
  onType: (known: Partial<ExtractedClass>) => void;
  onClose: () => void;
}

/**
 * Finds a class in the college's course list, and puts every meeting of the
 * section that is tapped into the schedule. All of it happens on the device:
 * the list is one file, and what is typed here goes nowhere.
 *
 * Anchored to the top of a phone for the same reason as ClassSheet: the
 * keyboard takes the lower half.
 */
export default function CoursePicker({ courses, value, onChange, onType, onClose }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const rows = useRef<HTMLUListElement>(null);
  const titleId = useId();
  const addedId = useId();
  useModal(panel, onClose);
  useEffect(() => field.current?.focus(), []);

  /** Undefined while it is on its way, null when it did not arrive. */
  const [list, setList] = useState<CourseList | null>();
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let here = true;
    courses.load().then(
      (loaded) => here && setList(loaded),
      () => here && setList(null)
    );
    return () => {
      here = false;
    };
    // `courses` is made anew on every render, and always the same list.
  }, [tries]);

  const [typed, setTyped] = useState('');
  const [opened, setOpened] = useState<number | null>(null);
  const [narrow, setNarrow] = useState('');
  /** Since this was opened, to see what is done and to take a wrong one back out. */
  const [added, setAdded] = useState<{ course: Course; section: Section }[]>([]);

  const search = useMemo(() => (list ? courseSearch(list) : null), [list]);
  const results = useMemo(() => search?.(typed) ?? [], [search, typed]);
  const found = opened === null ? null : results[opened];

  /** Draws the change at once, so the focus moves in the same tap. iOS opens its keyboard for nothing later. */
  function show(change: () => void, next: () => HTMLElement | null | undefined) {
    flushSync(change);
    next()?.focus();
  }

  const open = (index: number) =>
    show(
      () => {
        setOpened(index);
        setNarrow('');
      },
      () => heading.current
    );
  const back = () => show(() => setOpened(null), () => rows.current?.children[opened!]?.querySelector('button'));
  const add = (course: Course, section: Section) =>
    show(
      () => {
        onChange([...value, ...sectionClasses(course, section)]);
        setAdded([...added, { course, section }]);
        setOpened(null);
        setTyped('');
      },
      () => field.current
    );
  const remove = (one: { course: Course; section: Section }) =>
    show(
      () => {
        onChange(value.filter((c) => !isOfSection(c, one.course, one.section)));
        setAdded(added.filter((other) => other !== one));
      },
      () => field.current
    );

  function typeIn() {
    const text = typed.trim();
    if (found) onType({ name: found.title ?? found.course.name, courseCode: found.course.code });
    else if (!text) onType({});
    else onType(/^\d{3}/.test(text) ? { courseCode: text } : { name: text });
  }
  const typeInstead = (
    <Button variant="ghost" onClick={typeIn} className="w-full">
      Type it in instead
    </Button>
  );

  return createPortal(
    <>
      <div className="fixed inset-0 z-40 bg-black/70" onClick={onClose} aria-hidden="true" data-testid="sheet-backdrop" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="fixed inset-x-0 top-0 z-50 mx-auto flex h-[92dvh] max-w-2xl flex-col overflow-hidden rounded-b-3xl bg-surface pt-[env(safe-area-inset-top)] outline-none lg:top-[8dvh] lg:h-[min(44rem,84dvh)] lg:rounded-3xl"
      >
        <div className="flex items-start gap-3 p-4 pb-3">
          {found && (
            <button
              type="button"
              onClick={back}
              aria-label="Back"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-raised text-ink active:bg-high"
            >
              <Icon name="arrow-left" className="h-5 w-5" />
            </button>
          )}
          <div className="min-w-0 flex-1 self-center">
            <h2 ref={heading} id={titleId} tabIndex={-1} className="break-words text-heading font-medium outline-none">
              {found ? (found.title ?? found.course.name) : 'Add a class'}
            </h2>
            <p className="break-words text-sm text-muted">
              {!found ? `${courses.college}, ${courses.term}` : found.title ? `${found.course.name}, ${found.course.code}` : found.course.code}
            </p>
          </div>
          <Button size="sm" onClick={onClose}>
            Done
          </Button>
        </div>

        {found ? (
          <div key="sections" className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {found.sections.length > FEW && (
              <TextField
                label="Section number or name"
                hideLabel
                value={narrow}
                onChange={(e) => setNarrow(e.target.value)}
                placeholder="Section number or name"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
              />
            )}
            <Sections course={found.course} sections={narrowSections(found.sections, narrow)} titled={found.title === null} value={value} onPick={add} />
            {typeInstead}
          </div>
        ) : (
          <>
            <div className="px-4 pb-3">
              <TextField
                ref={field}
                label="Name or course number"
                hideLabel
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  if (results.length === 1) open(0);
                  else e.currentTarget.blur();
                }}
                placeholder="Biology or 101-SN1"
                enterKeyHint="search"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </div>
            <div
              key="search"
              className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
              // Reading the results, not typing: what is under the keyboard comes out.
              onTouchMove={() => field.current?.blur()}
            >
              {list === undefined ? (
                <Spinner inline label={`Getting ${courses.college}’s course list`} />
              ) : list === null ? (
                <Notice tone="error">
                  {courses.college}’s course list did not load. Check your connection.
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-2 block"
                    onClick={() => {
                      setList(undefined);
                      setTries(tries + 1);
                    }}
                  >
                    Try again
                  </Button>
                </Notice>
              ) : typed.trim().length < 2 ? (
                <Start added={added} addedId={addedId} onRemove={remove} />
              ) : results.length === 0 ? (
                <p className="text-base text-muted">
                  Nothing like that in {courses.college}’s list for {courses.term}.
                </p>
              ) : (
                <>
                  <ul ref={rows} className="flex flex-col gap-2">
                    {results.slice(0, SHOWN).map(({ course, title, sections }, i) => (
                      <li key={`${course.code} ${title}`}>
                        <button type="button" onClick={() => open(i)} className={row}>
                          <TwoLines
                            whole
                            title={title ?? course.name}
                            detail={`${title ? `${course.name}, ` : ''}${course.code}, ${counted(sections)}`}
                          />
                          <Icon name="chevron-right" className="h-5 w-5 shrink-0 text-muted" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  {results.length > SHOWN && (
                    <p className="text-sm text-muted">{results.length - SHOWN} more. Type another letter or two to see fewer.</p>
                  )}
                </>
              )}
              {typeInstead}
              {list && (
                <p className="mt-auto pt-4 text-sm text-muted">
                  Times can still change, so check them against Omnivox.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </>,
    document.body
  );
}

/** Before anything is typed: what to do, or what is done already. */
function Start({
  added,
  addedId,
  onRemove,
}: {
  added: { course: Course; section: Section }[];
  addedId: string;
  onRemove: (one: { course: Course; section: Section }) => void;
}) {
  if (added.length === 0) {
    return <p className="text-base text-muted">Find a class, then tap your section. Its days, times and teacher are filled in for you.</p>;
  }
  return (
    <div role="status">
      <h3 id={addedId} className="text-sm text-muted">
        Added
      </h3>
      <ul aria-labelledby={addedId} className="mt-2 flex flex-col gap-2">
        {added.map((one) => {
          const name = classNameOf(one.course, one.section);
          return (
            <li key={`${one.course.code} ${one.section.id}`} className="flex min-h-[64px] items-center gap-3 rounded-xl bg-raised py-2 pl-4 pr-2">
              <Icon name="check" className="h-5 w-5 shrink-0 text-ink" />
              <TwoLines whole title={name} detail={times(one.section)} />
              <button
                type="button"
                onClick={() => onRemove(one)}
                aria-label={`Remove ${name}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted active:bg-high"
              >
                <Icon name="x" className="h-5 w-5" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Sections({
  course,
  sections,
  titled,
  value,
  onPick,
}: {
  course: Course;
  sections: Section[];
  /** Whether to say which title each one has. Not when they all have the one at the top. */
  titled: boolean;
  value: ExtractedClass[];
  onPick: (course: Course, section: Section) => void;
}) {
  if (sections.length === 0) return <p className="text-base text-muted">No section like that.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {sections.map((section) => {
        const there = hasSection(value, course, section);
        const timeless = section.meetings.length === 0;
        const who = different([...section.meetings.map((m) => m.teacher), ...section.meetings.map((m) => m.room)]);
        return (
          <li key={section.id}>
            <button type="button" disabled={there || timeless} onClick={() => onPick(course, section)} className={row}>
              <span className="min-w-0 flex-1 break-words">
                <span className="block text-base font-medium">Section {section.id}</span>
                {titled && section.title && <span className="block text-base">{section.title}</span>}
                {timeless && <span className="block text-sm text-muted">The list has no weekly times for this one. Type it in instead.</span>}
                <span className="block text-sm">{times(section)}</span>
                {section.only && <span className="block text-sm text-butter">Only {formatRun({ from: section.only[0], to: section.only[1] })}</span>}
                {who && <span className="block text-sm text-muted">{who}</span>}
              </span>
              {there ? <Badge>In your schedule</Badge> : !timeless && <Icon name="plus" className="h-5 w-5 shrink-0 text-muted" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
