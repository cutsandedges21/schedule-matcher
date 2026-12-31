// src/features/coursework/ConnectCourseworkPage.tsx
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import NotFoundPage from '@/features/error/NotFoundPage';
import { useSchedule } from '@/features/schedule/useSchedule';
import { isNews } from '@/domain/omnivoxSchedule';
import { nextWait, readStep, startWait, type Wait } from '@/domain/waiting';
import { forget } from '@/lib/remembered';
import { messageOf } from '@/lib/supabaseErrors';
import BackButton from '@/components/BackButton';
import Button from '@/components/Button';
import { Card, Notice, PageHeader } from '@/components/Layout';
import Spinner from '@/components/Spinner';
import { useToast } from '@/components/Toast';
import WaitingCard from './WaitingCard';
import { loadCoursework, startConnecting, useCoursework } from './api';

/** Long enough to see the bar fill up. */
const DONE_MS = 500;

/**
 * What a student says yes to. Short on purpose, and every line of it is a
 * promise the connector keeps. Clauses 3.10, 7.7 and 9.6 of the privacy policy
 * and 11.3, 11.4 and 14.4 of the terms say the same at length: change them together.
 */
const AGREEING = [
  ['What is read', 'Your main page and class schedule, each time you log in. A login could reach more, like grades and messages. Those are never opened.'],
  ['What is kept', 'Tests and due dates (name, class, date), classes (time, room, teacher), college events and calendar. You choose what shows, and check your classes before they are saved.'],
  ['Who sees it', 'Friends see your schedule as they do now, never your tests or due dates.'],
  ['Your password', 'Used once, never saved. Then Omnivox is closed. What lets it recognise you stays encrypted for 30 days, so you may skip the 2-step code.'],
  ['Where it is stored', 'With Supabase, in the United States. Supabase is responsible for securing its servers. As far as the law allows, Schedule Matcher is not liable for a breach there. “Remove my Omnivox data” deletes it all.'],
];

type Stage = { name: 'asking' } | { name: 'opening' } | { name: 'open'; url: string; ticket: string; stopped: boolean };

/**
 * Consent first, then the login box. The box is a frame from another address on
 * purpose: this page, and any code that ever gets into it, cannot see what is
 * typed there. All it hears is how tall the box is, which step Omnivox is at and
 * how it went. While Omnivox is busy the box is folded away behind the bar.
 */
export default function ConnectCourseworkPage() {
  const { session } = useAuth();
  const { classes } = useSchedule(session?.user.id);
  const { data, loading } = useCoursework();
  const [stage, setStage] = useState<Stage>({ name: 'asking' });
  const [error, setError] = useState<string | null>(null);
  const [height, setHeight] = useState(260);
  const [wait, setWait] = useState<Wait | null>(null);
  /** Null until it worked. Then how the class times went. */
  const [finished, setFinished] = useState<{ classes: unknown } | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const navigate = useNavigate();
  const toast = useToast();

  const url = stage.name === 'open' ? stage.url : null;
  const ticket = stage.name === 'open' ? stage.ticket : null;
  const heard = useCallback(
    (event: MessageEvent) => {
      if (!url || event.origin !== url || event.source !== frame.current?.contentWindow) return;
      const said = event.data as { omnivox?: string; height?: unknown; classes?: unknown };
      if (said?.omnivox === 'ready') {
        const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
        frame.current?.contentWindow?.postMessage({ ticket, theme }, url);
      } else if (said?.omnivox === 'height' && typeof said.height === 'number') {
        setHeight(Math.min(700, Math.max(80, said.height)));
      } else if (said?.omnivox === 'progress') {
        const step = readStep(said);
        if (step) setWait((before) => nextWait(before, step, Date.now()));
      } else if (said?.omnivox === 'asking') {
        setWait(null);
      } else if (said?.omnivox === 'stopped') {
        setWait(null);
        setStage((current) => (current.name === 'open' ? { ...current, stopped: true } : current));
      } else if (said?.omnivox === 'done') {
        setFinished({ classes: said.classes });
      }
    },
    [url, ticket],
  );
  useEffect(() => {
    window.addEventListener('message', heard);
    return () => window.removeEventListener('message', heard);
  }, [heard]);

  useEffect(() => {
    if (!finished) return;
    let left = false;
    // Written by the server, so nothing here noticed.
    forget(['coursework']);
    const seen = new Promise((resolve) => setTimeout(resolve, DONE_MS));
    void Promise.all([loadCoursework().catch(() => null), seen]).then(([fresh]) => {
      if (left) return;
      // New class times come first: they wait for a look before they are saved.
      if (fresh?.schedule && isNews(fresh.schedule, classes)) return navigate('/schedule/omnivox', { replace: true });
      if (finished.classes === 'failed') toast(classes.length > 0 ? 'Your class times could not be read this time' : 'Your class times could not be read. You can upload a screenshot.', 'error');
      if (finished.classes === 'confirm') toast('Omnivox wants you to confirm your schedule on its own site first. Do that, then update again.', 'error');
      if (finished.classes === 'not_out') toast(classes.length > 0 ? 'Your next schedule is not in Omnivox yet. Your classes stay as they are.' : 'Your class schedule is not in Omnivox yet', 'info');
      navigate('/coursework', { replace: true });
    });
    return () => {
      left = true;
    };
  }, [finished, classes, navigate, toast]);

  if (loading) return <Spinner label="Loading" />;
  if (!data) return <NotFoundPage />;
  /** They said yes to all of it before, so this time it is one line. */
  const again = data.sync.lastOkAt !== null;

  async function connect() {
    setError(null);
    setStage({ name: 'opening' });
    setWait(startWait(Date.now()));
    try {
      const pass = await startConnecting();
      setStage({ name: 'open', url: new URL(pass.url).origin, ticket: pass.ticket, stopped: false });
    } catch (caught) {
      setWait(null);
      setError(messageOf(caught, 'Could not open the Omnivox login. Try again.'));
      setStage({ name: 'asking' });
    }
  }

  return (
    <main className="mx-auto max-w-2xl p-4 pt-[max(1rem,env(safe-area-inset-top))]">
      <BackButton to={again ? '/coursework' : '/'} />
      <div className="mt-5">
        <PageHeader
          title={again ? 'Update from Omnivox' : 'Connect Omnivox'}
          subtitle={again ? 'Log in to bring in anything new or changed.' : 'Log in and your classes, tests and due dates come in. Do it again whenever you want an update.'}
        />
      </div>
      {error && (
        <Notice tone="error" className="mt-4">
          {error}
        </Notice>
      )}

      {wait && (
        <Card className="mt-6">
          <WaitingCard wait={wait} finished={finished !== null} />
        </Card>
      )}

      {stage.name === 'opening' ? null : stage.name === 'asking' ? (
        <div className="mt-6 flex flex-col gap-4">
          <Card>
            {again ? (
              <p className="text-base">Schedule Matcher reads your main page and your class schedule. Your password is used once and never saved.</p>
            ) : (
              <dl data-tour="omnivox-agree" className="flex flex-col gap-3 text-base">
                {AGREEING.map(([title, text]) => (
                  <div key={title}>
                    <dt className="font-medium">{title}</dt>
                    <dd className="mt-0.5 text-muted">{text}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Card>
          <Button onClick={() => void connect()} className="w-full">
            {again ? 'Log in to Omnivox' : 'I agree, connect'}
          </Button>
          <div className="flex justify-center gap-6 text-sm text-muted">
            <Link to="/privacy" className="flex min-h-touch items-center">
              Privacy policy
            </Link>
            <Link to="/terms" className="flex min-h-touch items-center">
              Terms
            </Link>
          </div>
        </div>
      ) : (
        // Folded away and out of reach, not gone: the login lives in it.
        <div inert={wait !== null} className={wait ? 'h-0 overflow-hidden' : 'mt-6 flex flex-col gap-4'}>
          <Card>
            <iframe
              ref={frame}
              key={stage.ticket}
              src={`${stage.url}/box`}
              title="Omnivox login"
              referrerPolicy="origin"
              sandbox="allow-scripts allow-same-origin allow-forms"
              style={{ height }}
              className="block w-full border-0"
            />
          </Card>
          {stage.stopped && (
            <Button variant="secondary" onClick={() => void connect()} className="w-full">
              Start again
            </Button>
          )}
        </div>
      )}
    </main>
  );
}
