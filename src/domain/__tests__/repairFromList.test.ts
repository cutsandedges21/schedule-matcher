// src/domain/__tests__/repairFromList.test.ts
import { describe, expect, it } from 'vitest';
import { repairFromList } from '../repairFromList';
import type { CourseList } from '../courseList';
import type { ExtractedClass } from '../types';

const LIST: CourseList = {
  school: 'vanier',
  term: '20271',
  courses: [
    {
      code: '420-SF3-RE',
      name: 'Program Development in a Graphical Environment',
      sections: [
        {
          id: '00001',
          meetings: [
            { day: 1, start: 480, end: 570, room: 'D-210', teacher: 'Hélène Côté' },
            { day: 5, start: 780, end: 960, room: 'D-118', teacher: 'Hélène Côté' },
          ],
        },
        { id: '00002', meetings: [{ day: 2, start: 480, end: 570, room: 'D-210', teacher: 'Omar Haddad' }] },
      ],
    },
    {
      code: '109-102-MQ',
      name: 'Physical Activity and Effectiveness',
      sections: [
        { id: '00041', title: 'Basketball', meetings: [{ day: 2, start: 960, end: 1050, teacher: 'Sam Oliveira, Ines Moreau' }] },
        { id: '00050', title: 'Hiking', meetings: [] },
      ],
    },
    { code: '345-101-MQ', name: 'Humanities', sections: [{ id: '00007', title: 'Français, langue et pensée', meetings: [{ day: 3, start: 600, end: 720, teacher: 'Marc Gagnon' }] }] },
  ],
};

const program = (over: Partial<ExtractedClass> = {}): ExtractedClass => ({
  name: 'Program Development', instructor: null, room: null, courseCode: '420-SF3-RE', section: '00001', days: [1], startMinute: 480, endMinute: 570, ...over,
});
/** The same section on its other day, so that nothing is missing from the picture. */
const friday = program({ days: [5], startMinute: 780, endMinute: 960 });
const gym = (over: Partial<ExtractedClass> = {}): ExtractedClass => ({
  name: 'Basketball', instructor: null, room: null, courseCode: '109-102-MQ', section: '00041', days: [2], startMinute: 960, endMinute: 1050, ...over,
});
const fixed = (one: ExtractedClass) => repairFromList([one], LIST).classes[0];

describe('repairFromList', () => {
  it('finishes a name that was cut off, and fills in the teacher and the room', () => {
    const { classes, warnings } = repairFromList([program(), friday], LIST);
    expect(classes).toEqual([
      program({ name: 'Program Development in a Graphical Environment', instructor: 'Hélène Côté', room: 'D-210' }),
      { ...friday, name: 'Program Development in a Graphical Environment', instructor: 'Hélène Côté', room: 'D-118' },
    ]);
    expect(warnings).toEqual([]);
  });

  it('takes the list’s spelling of the same name, so friends in a class get the same colour', () => {
    expect(fixed({ ...gym(), name: 'Francais langue et pensee', courseCode: '345-101-MQ', section: '00007', days: [3], startMinute: 600, endMinute: 720 }).name).toBe('Français, langue et pensée');
  });

  it('sees the same name where the reader took letters for numbers', () => {
    const one = { code: '201-MA2-DW', name: 'Calculus II: Integral Calculus', sections: [{ id: '00004', meetings: [{ day: 1, start: 480, end: 570, teacher: 'Olivia Ilic' }] }] };
    const read = program({ name: 'Calculus 11 Integr', instructor: '0livia l1ic', courseCode: '201-MA2-DW', section: '00004' });
    expect(repairFromList([read], { ...LIST, courses: [one] }).classes[0]).toMatchObject({ name: 'Calculus II: Integral Calculus', instructor: 'Olivia Ilic' });
  });

  it('leaves a name that starts another way', () => {
    expect(fixed(program({ name: 'Coding with Hélène' })).name).toBe('Coding with Hélène');
    expect(fixed(program({ name: 'Development in a Graphical' })).name).toBe('Development in a Graphical');
  });

  it('goes by the course’s name when that is what the picture says', () => {
    expect(fixed(gym({ name: 'Physical Activity and Eff' })).name).toBe('Physical Activity and Effectiveness');
    expect(fixed(gym({ name: 'Basket' })).name).toBe('Basketball');
  });

  it('names a class of which only the number could be read', () => {
    expect(fixed(gym({ name: '109-102-MQ' })).name).toBe('Basketball');
  });

  it('finishes a teacher’s name, and adds nobody', () => {
    expect(fixed(program({ instructor: 'Helene Co' })).instructor).toBe('Hélène Côté');
    expect(fixed(gym({ instructor: 'Sam Oliveira' })).instructor).toBe('Sam Oliveira');
    expect(fixed(gym({ instructor: 'Sam Oliveira, Ines Mor' })).instructor).toBe('Sam Oliveira, Ines Moreau');
    expect(fixed(gym({ instructor: null })).instructor).toBe('Sam Oliveira, Ines Moreau');
  });

  it('leaves another teacher, and a room that was read: the picture is newer than the list', () => {
    expect(fixed(program({ instructor: 'Peter Vance', room: 'A-404' }))).toMatchObject({ instructor: 'Peter Vance', room: 'A-404' });
  });

  it('writes the number and the section the way the college does, so friends are matched', () => {
    expect(fixed(program({ courseCode: '420SF3RE', section: '1' }))).toMatchObject({ courseCode: '420-SF3-RE', section: '00001' });
  });

  it('fills in a room only when every day of the class has the same one', () => {
    const twice: CourseList = { ...LIST, courses: [{ code: '201-SN2-RE', name: 'Calculus I', sections: [{ id: '00001', meetings: [{ day: 1, start: 480, end: 570, room: 'A-101', teacher: 'Omar Haddad' }, { day: 3, start: 480, end: 570, room: 'B-202', teacher: 'Omar Haddad' }] }] }] };
    const both = program({ name: 'Calc', courseCode: '201-SN2-RE', days: [1, 3] });
    expect(repairFromList([both], twice).classes[0]).toMatchObject({ name: 'Calculus I', room: null, instructor: 'Omar Haddad', days: [1, 3] });
  });

  it('does not touch what it cannot be sure of', () => {
    for (const other of [
      program({ courseCode: '420-ZZZ-RE' }),
      program({ courseCode: null }),
      program({ section: null }),
      program({ section: '00009' }),
      program({ days: [] }),
      program({ days: [3] }),
      program({ startMinute: 510 }),
    ]) {
      expect(fixed(other), JSON.stringify(other)).toEqual(other);
    }
  });

  it('keeps the times that were read, and says what the list has instead', () => {
    const late = program({ startMinute: 510, endMinute: 600 });
    const { classes, warnings } = repairFromList([late, friday, gym()], LIST);
    expect(classes[0]).toEqual(late);
    expect(warnings).toEqual(['“Program Development” is Mon 8:00 – 9:30 AM and Fri 1:00 – 4:00 PM in the course list. Check its times.']);
  });

  it('says so when a class ends at another time, and repairs the rest of it', () => {
    const { classes, warnings } = repairFromList([gym({ name: 'Basket', endMinute: 1080 }), program(), friday], LIST);
    expect(classes[0]).toMatchObject({ name: 'Basketball', endMinute: 1080 });
    expect(warnings).toEqual(['“Basketball” is Tue 4:00 – 5:30 PM in the course list. Check its times.']);
  });

  it('says so when a day of a class is not in the picture', () => {
    expect(repairFromList([program(), gym()], LIST).warnings).toEqual([
      '“Program Development in a Graphical Environment” is Mon 8:00 – 9:30 AM and Fri 1:00 – 4:00 PM in the course list. Check its times.',
    ]);
  });

  it('asks about the semester when most of the times are others', () => {
    const { warnings } = repairFromList([program({ days: [4] }), gym({ days: [3] })], LIST);
    expect(warnings).toEqual(['Most of these times are not the ones in the course list for Winter 2027. Is this the right schedule?']);
  });

  it('has nothing to say about a section without weekly times', () => {
    const hike = gym({ name: 'Hik', section: '00050' });
    expect(repairFromList([hike], LIST)).toEqual({ classes: [hike], warnings: [] });
  });

  it('leaves what it was given alone', () => {
    const read = [program(), friday];
    const before = structuredClone(read);
    repairFromList(read, LIST);
    expect(read).toEqual(before);
  });
});
