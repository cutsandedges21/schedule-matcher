// src/features/auth/IntroQuestions.tsx
import { useRef, useState } from 'react';
import Button from '@/components/Button';
import Icon from '@/components/Icon';
import StickyAction from '@/components/StickyAction';
import {
  QUESTIONS,
  payoff,
  type Answers,
  type QuestionId,
} from '@/domain/onboardingQuestions';

/**
 * The photo that closes the payoff, copied out of slideshow.ts rather than
 * imported from it: beat 4 was deleted, and this screen should not have held
 * the last reference to a list that was going away.
 *
 * One photo, not the four the beat used. slideshow.ts argued that four "read
 * as a person with a life" where one reads as a headshot, and that was a fair
 * argument — but whose face it is and how much of it to show is the founder's
 * call, and he made it. A headshot beside a name is the ordinary shape of a
 * sign-off anyway.
 */
const PHOTO = { src: '/about/us-4.jpg', alt: 'Me at work in a black shirt' };

/**
 * Three questions, then a payoff assembled from the answers. Replaces the old
 * beats 3 and 4 — see
 * docs/superpowers/specs/2026-09-15-onboarding-questions-design.md.
 *
 * Answers live here and nowhere else. They are never written to Supabase, to
 * localStorage, or to app_events; when this component unmounts they are gone.
 *
 * A slip is one tap to undo: the arrow goes back a question, and the answer
 * given there stays marked.
 *
 * Unlike AboutIntro there is no timer: the student advances on tap, so a fast
 * reader moves immediately and a slow one takes as long as they like. That is
 * the fix slideshow.ts asks for in its own header.
 */
/**
 * How long after an answer a second tap is ignored.
 *
 * Every question renders three options into the same three boxes at the same
 * three coordinates, so the screen after a tap looks almost exactly like the
 * screen before it. A student who taps and does not feel it land taps again,
 * and the second tap answers a question they never read — which puts a value
 * into `answers` that they did not choose, and the payoff then confidently
 * describes somebody who does not exist. That is precisely the untrue payoff
 * the fragments and the `denies` table exist to make impossible, arriving
 * through the one door those guards do not watch.
 *
 * 300ms is the 260ms enter animation plus a frame: taps are ignored until the
 * new question has actually finished arriving.
 */
export const CHOICE_LOCKOUT_MS = 300;

export default function IntroQuestions({ onDone }: { onDone: () => void }) {
  const [answers, setAnswers] = useState<Partial<Answers>>({});
  const [index, setIndex] = useState(0);
  const lastChoiceAt = useRef(0);

  function choose(id: QuestionId, value: string) {
    const now = Date.now();
    if (now - lastChoiceAt.current < CHOICE_LOCKOUT_MS) return;
    lastChoiceAt.current = now;

    setAnswers((current) => ({ ...current, [id]: value }));
    setIndex((current) => current + 1);
  }

  function goBack() {
    // Counts as a tap too, or the second half of a double-tap would answer.
    lastChoiceAt.current = Date.now();
    setIndex((current) => Math.max(0, current - 1));
  }

  // On the first question it only keeps its place, so nothing jumps on the second.
  const back = (
    <button
      type="button"
      aria-label="Previous question"
      onClick={goBack}
      className={`mt-4 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface active:bg-raised ${
        index === 0 ? 'invisible' : ''
      }`}
    >
      <Icon name="arrow-left" className="h-5 w-5" />
    </button>
  );

  if (index < QUESTIONS.length) {
    const question = QUESTIONS[index];

    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col p-6 pt-[max(1.5rem,env(safe-area-inset-top))]">
        {/* Outside the keyed block below, so it does not restart its colour
            transition every time a question mounts. */}
        <div aria-hidden className="flex gap-1.5">
          {QUESTIONS.map((_, i) => (
            <div
              key={i}
              className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                i <= index ? 'bg-ink' : 'bg-raised'
              }`}
            />
          ))}
        </div>

        {back}

        {/* Keyed by index so React remounts on every answer and the enter
            animation actually replays — without the key it is one element
            whose text changed, and CSS animations do not re-fire for that. */}
        <div
          key={index}
          className="question-enter flex flex-1 flex-col justify-center gap-8"
        >
          <h1 className="text-title font-medium">{question.prompt}</h1>

          <div className="flex flex-col gap-2">
            {question.options.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => choose(question.id, option.value)}
                className={`min-h-[68px] rounded-2xl bg-surface px-6 py-4 text-left text-lg font-medium leading-snug active:bg-ink active:text-night ${
                  answers[question.id] === option.value ? 'ring-2 ring-inset ring-ink' : ''
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </main>
    );
  }

  // All three answered, so the cast is safe: `index` starts at 0 and only
  // reaches QUESTIONS.length after one `choose` per question.
  const result = payoff(answers as Answers);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[max(1.5rem,env(safe-area-inset-top))]">
      {back}
      <div className="question-enter flex flex-1 flex-col justify-center gap-5">
        <p className="text-base text-muted">{result.recap}</p>

        <h1 className="text-title font-medium">{result.headline}</h1>

        {/* Keyed by index, which is the correct choice for once: this list is
            derived from one static string, is never reordered or filtered, and
            a <p> holds no state. Keying by the text instead would couple React
            correctness to copy content — repeat a short line inside one band
            for rhythm and you get a duplicate key, with no test to catch it. */}
        {result.body.split('\n\n').map((paragraph, i) => (
          <p key={i} className="text-lg leading-snug text-ink">
            {paragraph}
          </p>
        ))}

        <p className="text-lg leading-snug text-ink">{result.bridge}</p>

        {/* The old beat 4, now closing the payoff.

            Described rather than alt="", because the photo is the evidence for
            the signoff rather than decoration beside it. Hiding it leaves a
            screen-reader user with "I'm Mossimo" and nothing behind it, which
            is the anonymous "I built this" the beat existed to avoid. */}
        <img
          src={PHOTO.src}
          alt={PHOTO.alt}
          width={480}
          height={480}
          className="aspect-square w-24 rounded-full object-cover"
        />

        <p className="text-lg font-medium leading-snug">{result.signoff}</p>
      </div>

      <StickyAction>
        <Button onClick={onDone} className="w-full">
          Continue
        </Button>
      </StickyAction>
    </main>
  );
}
