// src/features/courses/AddClass.tsx
import { useState } from 'react';
import Button from '@/components/Button';
import { DAY_START_MINUTE } from '@/domain/constants';
import type { ExtractedClass } from '@/domain/types';
import CoursePicker from './CoursePicker';
import { useCourseList } from './useCourseList';

const BLANK: ExtractedClass = {
  name: '', instructor: null, room: null, courseCode: null, section: null,
  days: [], startMinute: DAY_START_MINUTE, endMinute: DAY_START_MINUTE + 50,
};

interface Props {
  /** The schedule being put together. */
  value: ExtractedClass[];
  onChange: (next: ExtractedClass[]) => void;
  /** A class to fill in by hand. `why` there was no list to pick it from, the first time only. */
  onType: (one: ExtractedClass, why: string | null) => void;
  /** Start in the course list, for a student who just asked for it. */
  picking?: boolean;
  className?: string;
}

/** "Add a class": from the college's course list when there is one, by hand when there is not. */
export default function AddClass({ value, onChange, onType, picking = false, className }: Props) {
  const { courses, why } = useCourseList();
  const [open, setOpen] = useState(picking);
  const [told, setTold] = useState(false);

  function add() {
    if (courses) {
      setOpen(true);
      return;
    }
    onType({ ...BLANK }, told ? null : why);
    setTold(true);
  }

  return (
    <>
      <Button variant="secondary" onClick={add} className={className}>
        Add a class
      </Button>
      {open && courses && (
        <CoursePicker
          courses={courses}
          value={value}
          onChange={onChange}
          onType={(known) => {
            setOpen(false);
            onType({ ...BLANK, ...known }, null);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
