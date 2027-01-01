// src/features/upload/UploadPage.tsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { prepareCanvas, type CropRect } from '@/domain/image';
import { extractScheduleByOcr, mergeAcrossDays, type OcrResult } from '@/domain/ocrSchedule';
import { ocrProgressFraction, ocrProgressLabel } from '@/domain/ocrProgress';
import type { CourseList } from '@/domain/courseList';
import { repairFromList } from '@/domain/repairFromList';
import { useCourseList } from '@/features/courses/useCourseList';
import { saveSchedule } from '@/features/schedule/useSchedule';
import ImagePicker from './ImagePicker';
import ImageCropper from './ImageCropper';
import ReviewForm from './ReviewForm';
import Screenshot from './Screenshot';
import Button from '@/components/Button';
import BackButton from '@/components/BackButton';
import Face from '@/components/Face';
import { Notice, PageHeader } from '@/components/Layout';
import ProgressBar from '@/components/ProgressBar';
import type { ExtractedClass } from '@/domain/types';

type Stage =
  | { name: 'picking' }
  | { name: 'cropping'; file: File }
  /** `progress` is 0–1 while the reader reports it, and null on a second try. */
  | { name: 'extracting'; progress: number | null; label: string }
  /** `file` is the screenshot the classes came from, to compare with. `picking` starts in the course list. */
  | { name: 'reviewing'; file: File | null; classes: ExtractedClass[]; warnings: string[]; picking?: boolean };

/** What to do about a screenshot that could not be read, by what was missing from it. */
const HELP: Record<NonNullable<OcrResult['problem']>, string> = {
  words: 'There was no schedule to read in that picture.',
  days: 'The names of the days are missing from that picture, or too small to read. Take it again with the days on top.',
  hours: 'The hours are missing from that picture, or too small to read. Take it again with the hours on the left.',
  classes: 'The days and hours are there, but no classes could be read.',
};

/** The list is nearly always here before the picture has been read. Nobody waits longer than this for it. */
const LIST_WAIT_MS = 2500;

/** What was read, finished from the college's course list if that is here in time. */
async function finishedFrom(list: Promise<CourseList | null> | null, read: OcrResult): Promise<OcrResult> {
  const known = await Promise.race([list, new Promise<null>((resolve) => setTimeout(resolve, LIST_WAIT_MS, null))]);
  if (!known) return read;
  const { classes, warnings } = repairFromList(read.classes, known);
  return { ...read, classes, warnings: [...read.warnings, ...warnings] };
}

const isWhole = (crop: CropRect) => crop.x === 0 && crop.y === 0 && crop.width === 1 && crop.height === 1;

export default function UploadPage() {
  const navigate = useNavigate();
  const { courses } = useCourseList();
  const [stage, setStage] = useState<Stage>({ name: 'picking' });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function startManual() {
    setError(null);
    setStage({ name: 'reviewing', file: null, classes: [], warnings: [], picking: courses !== null });
  }

  function handlePick(file: File) {
    setError(null);
    setStage({ name: 'cropping', file });
  }

  /**
   * Everything happens on the student's own device. The screenshot is not sent
   * anywhere, and the privacy policy (4.1) says so: a reader that sends it
   * somewhere cannot be added here without changing that first. The course list
   * comes to the device, whole. Nothing about the picture goes the other way.
   */
  async function handleCropConfirm(file: File, crop: CropRect) {
    setError(null);
    setStage({ name: 'extracting', progress: 0.02, label: 'Getting the reader ready…' });
    const list = courses?.load().catch(() => null) ?? null;

    /**
     * Tesseract counts each phase from zero, and can re-emit a phase it has
     * already passed, so the bar keeps the highest fraction it has seen. A bar
     * that slides backwards reads as "something broke".
     *
     * The guard also means a late callback — one that arrives after an error
     * has moved us on — cannot drag the page back to the extracting stage.
     */
    const report = (status: string, progress: number) => {
      const fraction = ocrProgressFraction(status, progress);
      setStage((current) =>
        current.name === 'extracting' && current.progress !== null
          ? {
              name: 'extracting',
              progress: Math.max(current.progress, fraction),
              label: ocrProgressLabel(status),
            }
          : current
      );
    };

    let canvas: HTMLCanvasElement;
    try {
      canvas = await prepareCanvas(file, crop);
    } catch {
      setError('That file isn’t a picture this browser can open. Try a screenshot.');
      setStage({ name: 'picking' });
      return;
    }

    try {
      let read = await extractScheduleByOcr(canvas, report);
      if (read.problem && !isWhole(crop)) {
        // The days or the hours may be in the part that was trimmed away.
        setStage({ name: 'extracting', progress: null, label: 'Looking at the whole picture…' });
        read = await extractScheduleByOcr(await prepareCanvas(file, undefined));
      }
      read = await finishedFrom(list, read);
      if (read.problem) setError(HELP[read.problem]);
      setStage({ name: 'reviewing', file, classes: mergeAcrossDays(read.classes), warnings: read.warnings });
    } catch (caught) {
      console.error('reading the screenshot failed:', caught);
      setError('The screenshot reader didn’t start. Check your connection and try again, or type your classes in.');
      setStage({ name: 'reviewing', file, classes: [], warnings: [] });
    }
  }

  async function handleSave(classes: ExtractedClass[]) {
    setSaving(true);
    try {
      await saveSchedule(classes);
      // Straight to the classes, even on a break: a schedule that was just
      // saved must not look lost.
      navigate('/schedule', { replace: true, state: { showClasses: true } });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save your schedule.');
    } finally {
      setSaving(false);
    }
  }

  if (stage.name === 'extracting') {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-6" aria-busy="true">
        <Face mood="busy" />
        <div>
          <p className="text-title font-medium" aria-live="polite">
            {stage.label}
          </p>
          <p className="mt-2 text-base text-muted">A few seconds. Keep this open.</p>
        </div>
        <ProgressBar value={stage.progress} label={stage.label} />
      </main>
    );
  }

  if (stage.name === 'cropping') {
    return (
      <ImageCropper
        file={stage.file}
        onConfirm={(crop) => handleCropConfirm(stage.file, crop)}
        onCancel={() => setStage({ name: 'picking' })}
      />
    );
  }

  const picking = stage.name === 'picking';

  return (
    <main className="mx-auto max-w-2xl p-4 pt-[max(1rem,env(safe-area-inset-top))]">
      <BackButton to="/schedule" />

      <div className="mt-5">
        <PageHeader
          title={picking || stage.classes.length === 0 ? 'Add your classes' : 'Check your classes'}
          subtitle={
            picking
              ? 'Screenshot your schedule in Omnivox. It is read right here on your device, and the picture is never sent anywhere.'
              : stage.classes.length === 0
                ? courses
                  ? `Find each one in ${courses.college}’s course list and tap your section.`
                  : 'Type them in. It takes about two minutes.'
                : stage.file
                  ? 'Fix anything that was misread, then save.'
                  : 'Look them over, then save.'
          }
        />
      </div>

      {error && (
        <Notice tone="error" className="mt-4">
          {error}
        </Notice>
      )}

      {picking ? (
        <div className="mt-6 flex flex-col gap-2">
          <ImagePicker onPick={handlePick} />
          <Button variant={courses ? 'secondary' : 'ghost'} onClick={startManual} className="w-full">
            {courses ? `Pick them from ${courses.college}’s course list` : 'Type them in instead'}
          </Button>
        </div>
      ) : (
        <div className="mt-6">
          {stage.file && (
            <Screenshot
              file={stage.file}
              open={stage.classes.length === 0}
              onRetry={() => {
                setError(null);
                setStage({ name: 'picking' });
              }}
            />
          )}
          <ReviewForm
            value={stage.classes}
            onChange={(next) => setStage({ ...stage, classes: next })}
            warnings={stage.warnings}
            saving={saving}
            onSave={handleSave}
            picking={stage.picking}
          />
        </div>
      )}
    </main>
  );
}
