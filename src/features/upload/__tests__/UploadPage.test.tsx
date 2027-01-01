// @vitest-environment jsdom
// src/features/upload/__tests__/UploadPage.test.tsx
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { CourseList } from '@/domain/courseList';
import type { OcrResult } from '@/domain/ocrSchedule';
import { MADE_UP } from '@/features/courses/__tests__/madeUpList';
import type { CourseListNow } from '@/features/courses/useCourseList';
import UploadPage from '../UploadPage';

const TRIMMED = { x: 0.2, y: 0, width: 0.8, height: 1 };
const { prepareCanvas, extractScheduleByOcr, crop } = vi.hoisted(() => ({
  prepareCanvas: vi.fn(),
  extractScheduleByOcr: vi.fn(),
  crop: { now: { x: 0, y: 0, width: 1, height: 1 } },
}));
vi.mock('@/domain/image', () => ({ prepareCanvas }));
vi.mock('@/domain/ocrSchedule', async () => ({ ...(await vi.importActual<object>('@/domain/mergeDays')), extractScheduleByOcr }));
vi.mock('@/features/schedule/useSchedule', () => ({ saveSchedule: vi.fn() }));
let list: CourseListNow;
vi.mock('@/features/courses/useCourseList', () => ({ useCourseList: () => list }));
vi.mock('../ImageCropper', () => ({ default: ({ onConfirm }: { onConfirm: (c: typeof crop.now) => void }) => <button onClick={() => onConfirm(crop.now)}>Read this</button> }));

const nothing = (problem: OcrResult['problem']): OcrResult => ({ classes: [], warnings: [], problem });
const found: OcrResult = {
  classes: [1, 3].map((day) => ({ name: 'Marine Biology', courseCode: '101-SN1-RE', section: '00004', room: 'D-210', instructor: null, days: [day], startMinute: 480, endMinute: 570 })),
  warnings: ['“Studio Drawing” has no clear start and end. Add it below.'],
  problem: null,
};

const dawson = (load: () => Promise<CourseList>): CourseListNow => ({ courses: { college: 'Dawson', term: 'Winter 2027', load }, why: null });

const fetched = vi.fn();
beforeEach(() => {
  list = { courses: null, why: 'There is no list, so type this one in.' };
  crop.now = { x: 0, y: 0, width: 1, height: 1 };
  prepareCanvas.mockReset().mockResolvedValue(document.createElement('canvas'));
  extractScheduleByOcr.mockReset().mockResolvedValue(found);
  URL.createObjectURL = () => 'blob:mine';
  URL.revokeObjectURL = () => {};
  vi.stubGlobal('fetch', fetched.mockReset());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function choose() {
  const { container } = render(
    <MemoryRouter>
      <UploadPage />
    </MemoryRouter>
  );
  fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'week.png', { type: 'image/png' })] } });
  fireEvent.click(await screen.findByText('Read this'));
}

describe('UploadPage', () => {
  it('says the picture stays here', () => {
    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/never sent anywhere/)).toBeTruthy();
  });

  it('shows the classes, once for the days they share, with what to check and the screenshot at hand', async () => {
    await choose();
    expect(await screen.findAllByDisplayValue('Marine Biology')).toHaveLength(1);
    expect(screen.getByText(/Studio Drawing/)).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    fireEvent.click(screen.getByText('Show picture'));
    expect(await screen.findByAltText('The screenshot you chose')).toBeTruthy();
    expect(fetched).not.toHaveBeenCalled();
  });

  it('looks at the whole picture when the trimmed one is missing something', async () => {
    crop.now = TRIMMED;
    extractScheduleByOcr.mockResolvedValueOnce(nothing('hours'));
    await choose();
    await screen.findByDisplayValue('Marine Biology');
    expect(prepareCanvas.mock.calls.map(([, c]) => c)).toEqual([TRIMMED, undefined]);
  });

  it('keeps the screenshot next to the form when it cannot be read, says why, and sends it nowhere', async () => {
    extractScheduleByOcr.mockResolvedValue(nothing('hours'));
    await choose();
    expect((await screen.findByRole('alert')).textContent).toContain('hours');
    expect(await screen.findByAltText('The screenshot you chose')).toBeTruthy();
    expect(screen.getByText('Add a class')).toBeTruthy();
    expect(extractScheduleByOcr).toHaveBeenCalledTimes(1);
    expect(fetched).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Try another'));
    expect(screen.getByText('Choose a screenshot')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says so when the reader does not start, and when the file is no picture', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    extractScheduleByOcr.mockRejectedValue(new Error('offline'));
    await choose();
    expect((await screen.findByRole('alert')).textContent).toContain('Check your connection');
    cleanup();

    prepareCanvas.mockRejectedValue(new Error('not a picture'));
    await choose();
    expect((await screen.findByRole('alert')).textContent).toContain('isn’t a picture');
    expect(screen.getByText('Choose a screenshot')).toBeTruthy();
  });

  it('goes to the college’s course list when there is one, and to a form when there is not', async () => {
    const page = () =>
      render(
        <MemoryRouter>
          <UploadPage />
        </MemoryRouter>
      );
    page();
    fireEvent.click(screen.getByText('Type them in instead'));
    expect(screen.getByText(/Type them in/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();

    list = dawson(async () => MADE_UP);
    page();
    await act(async () => void fireEvent.click(screen.getByText('Pick them from Dawson’s course list')));
    expect(screen.getByRole('dialog', { name: 'Add a class' })).toBeTruthy();
  });

  describe('with the course list', () => {
    const cutOff: OcrResult = {
      ...found,
      classes: [1, 3].map((day) => ({ name: 'Marine Bio', courseCode: '101-SN1-RE', section: '1', room: null, instructor: 'Nora C', days: [day], startMinute: 480, endMinute: 570 })),
    };
    beforeEach(() => void extractScheduleByOcr.mockResolvedValue(cutOff));

    it('finishes what was cut off in the picture, and says what the picture is missing', async () => {
      list = dawson(async () => MADE_UP);
      await choose();
      expect(await screen.findAllByDisplayValue('Marine Biology')).toHaveLength(1);
      expect(screen.getByDisplayValue('D-210')).toBeTruthy();
      expect(screen.getByDisplayValue('Nora Castell')).toBeTruthy();
      expect(screen.getByText(/Studio Drawing/)).toBeTruthy();
      expect(screen.getByText(/“Marine Biology” is .*Fri 1:00 – 4:00 PM in the course list/)).toBeTruthy();
    });

    it('shows what was read when the list does not arrive', async () => {
      list = dawson(() => Promise.reject(new Error('offline')));
      await choose();
      expect(await screen.findAllByDisplayValue('Marine Bio')).toHaveLength(1);
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('does not keep anybody waiting for it', async () => {
      list = dawson(() => new Promise(() => {}));
      // Still moving on their own, for the waiting the test library does.
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
      await choose();
      await act(() => vi.advanceTimersByTimeAsync(2500));
      expect(screen.getAllByDisplayValue('Marine Bio')).toHaveLength(1);
    });
  });
});
