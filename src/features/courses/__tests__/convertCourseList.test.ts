// src/features/courses/__tests__/convertCourseList.test.ts
//
// Made-up files, written the way the two colleges’ files are.
import { describe, expect, it } from 'vitest';
import { convertCourseList, fileText } from '../../../../scripts/convertCourseList';

const slot = (day: string, time: string, room: string, teacher: string) => ({ day, time, room, teacher });
const vanier = (...sections: object[]) => convertCourseList('vanier', '20271', { '101': sections });
const entry = (section: string, title: string, classes: object[], courseId = '101-SN1-RE') => ({ section, title, courseId, classes });

const dawson = (sections: object[], courseName = 'Modelling I', code = '574-2A1-DW') => convertCourseList('dawson', '20271', { [code]: { courseName, sections } });
const one = (over: object) => ({ ID: '00001', teacher: 'Nora Castell', schedule: [['F', '830', '1130']], ...over });

describe('Vanier’s file', () => {
  it('becomes courses with sections, teachers by first name first', () => {
    const { list } = vanier(entry('00001', 'Cellular  Biology ', [slot('Tue', '8:00 - 10:00', 'A-401', 'Castell, Nora Anne'), slot('Sat', '10:30 - 12:00', 'A-401', 'Castell, Nora Anne')]));
    expect(list).toEqual({
      school: 'vanier',
      term: '20271',
      courses: [
        {
          code: '101-SN1-RE',
          name: 'Cellular Biology',
          sections: [
            {
              id: '00001',
              meetings: [
                { day: 2, start: 480, end: 600, room: 'A-401', teacher: 'Nora Anne Castell' },
                { day: 6, start: 630, end: 720, room: 'A-401', teacher: 'Nora Anne Castell' },
              ],
            },
          ],
        },
      ],
    });
  });

  it('takes a section that is listed twice once', () => {
    const same = entry('00001', 'Cellular Biology', [slot('Tue', '8:00 - 10:00', 'A-401', 'Castell, Nora')]);
    const { list, counts } = vanier(same, { ...same });
    expect(list.courses[0].sections).toHaveLength(1);
    expect(list.courses[0].sections[0].meetings).toHaveLength(1);
    expect(counts.sections).toBe(1);
  });

  it('puts two rooms or two teachers of one hour together, so the class is not there twice', () => {
    const { list } = vanier(
      entry('00001', 'Cellular Biology', [
        slot('Tue', '8:00 - 10:00', 'A-401', 'Castell, Nora'),
        slot('Tue', '8:00 - 10:00', 'A-402', 'Castell, Nora'),
        slot('Tue', '8:00 - 10:00', 'A-402', 'Haddad, Omar'),
      ])
    );
    expect(list.courses[0].sections[0].meetings).toEqual([{ day: 2, start: 480, end: 600, room: 'A-401, A-402', teacher: 'Nora Castell, Omar Haddad' }]);
  });

  it('leaves out a room that is not known yet', () => {
    const { list } = vanier(entry('00001', 'Cellular Biology', [slot('Tue', '8:00 - 10:00', 'TBD', 'Castell, Nora')]));
    expect(list.courses[0].sections[0].meetings[0]).not.toHaveProperty('room');
  });

  it('calls a course what most of its sections are called, and keeps the others’ own titles', () => {
    const at = [slot('Tue', '8:00 - 10:00', 'A-401', 'Castell, Nora')];
    const { list } = vanier(entry('00001', 'Mechanics', at), entry('00002', 'Honours - Mechanics', at), entry('00003', 'Mechanics', at));
    expect(list.courses[0].name).toBe('Mechanics');
    expect(list.courses[0].sections.map((s) => s.title)).toEqual([undefined, 'Honours - Mechanics', undefined]);
  });

  it('calls one whose sections all have their own title by its subject, or else its number', () => {
    const at = [slot('Tue', '8:00 - 10:00', 'A-401', 'Castell, Nora')];
    const { list } = vanier(
      entry('00001', 'The Art of Logic', at, '345-101-MQ'),
      entry('00002', 'Mythbusters', at, '345-101-MQ'),
      entry('00001', 'Male Choir', at, '550-HTG-VF'),
      entry('00002', 'Female Choir', at, '550-HTG-VF')
    );
    expect(list.courses.map((c) => c.name)).toEqual(['Humanities', '550-HTG-VF']);
    expect(list.courses[1].sections.map((s) => s.title)).toEqual(['Male Choir', 'Female Choir']);
  });
});

describe('Dawson’s file', () => {
  it('reads its days and hours, R being Thursday', () => {
    const { list } = dawson([one({ schedule: [['R', '830', '1130'], ['M', '1430', '1600']] })]);
    expect(list.courses[0]).toEqual({
      code: '574-2A1-DW',
      name: 'Modelling I',
      sections: [
        {
          id: '00001',
          meetings: [
            { day: 1, start: 870, end: 960, teacher: 'Nora Castell' },
            { day: 4, start: 510, end: 690, teacher: 'Nora Castell' },
          ],
        },
      ],
    });
  });

  it('keeps a section’s title when it is not the course’s name, and tidies both', () => {
    const { list } = dawson([one({ title: 'Loves &amp;  Lais' }), one({ ID: '00002', title: 'Modelling I' })], ' Modelling  I');
    expect(list.courses[0].name).toBe('Modelling I');
    expect(list.courses[0].sections.map((s) => s.title)).toEqual(['Loves & Lais', undefined]);
  });

  it('leaves out a teacher who is not known yet', () => {
    const { list } = dawson([one({ teacher: 'TBA-221-A, Nora Castell' }), one({ ID: '00002', teacher: 'TBA-381-A' })]);
    expect(list.courses[0].sections[0].meetings[0].teacher).toBe('Nora Castell');
    expect(list.courses[0].sections[1].meetings[0]).not.toHaveProperty('teacher');
  });

  it('cuts a very long row of teachers after a whole name', () => {
    const names = Array.from({ length: 12 }, (_, i) => `Teacher Number${i}`);
    const { teacher } = dawson([one({ teacher: names.join(',') })]).list.courses[0].sections[0].meetings[0];
    expect(teacher!.length).toBeLessThanOrEqual(120);
    expect(teacher!.split(', ')).toEqual(names.slice(0, teacher!.split(', ').length));
  });

  it('never takes a date, or no day at all, for a weekly class', () => {
    const { list, counts } = dawson([
      one({ schedule: [['Thursday May 27, 2027', '9:00 AM - 5:00 PM', 'Hospital']], intensive: true }),
      one({ ID: '00002', schedule: [[null, '1200', '1200']] }),
      one({ ID: '00003', schedule: [['M', '800', '2200'], [null, '1200', '1200']] }),
    ]);
    expect(list.courses[0].sections.map((s) => s.meetings.length)).toEqual([0, 0, 1]);
    expect(counts).toMatchObject({ courses: 1, sections: 3, meetings: 1, withoutTimes: 2 });
  });

  it('says when a class runs for part of the semester, in the year of the semester', () => {
    const { list } = dawson([
      one({ note: 'Lab Tech<br>COMPRESSED: January 20 to April 26, 2027. Plus 1 hour on-line.' }),
      one({ ID: '00002', note: 'COMPRESSED: Jan.22 to Mar. 12, 2026' }),
      one({ ID: '00003', note: 'Students may not drop this section.' }),
      one({ ID: '00004', note: 'COMPRESSED: Week 1 to Week 7.5' }),
    ]);
    expect(list.courses[0].sections.map((s) => s.only)).toEqual([['2027-01-20', '2027-04-26'], ['2027-01-22', '2027-03-12'], undefined, undefined]);
  });
});

describe('a file that is not right', () => {
  it('is refused, with the place where it went wrong', () => {
    expect(() => vanier(entry('00001', 'Biology', [slot('Tues', '8:00 - 10:00', 'A-401', 'Castell, Nora')]))).toThrow(/101-SN1-RE 00001.*Tues/);
    expect(() => vanier(entry('00001', 'Biology', [slot('Tue', '8 to 10', 'A-401', 'Castell, Nora')]))).toThrow(/101-SN1-RE 00001.*8 to 10/);
    expect(() => vanier(entry('00001', 'Biology', [slot('Tue', '10:00 - 8:00', 'A-401', 'Castell, Nora')]))).toThrow(/101-SN1-RE 00001/);
    expect(() => dawson([one({ schedule: [['X', '830', '1130']] })])).toThrow(/574-2A1-DW 00001.*X/);
    expect(() => dawson([one({ schedule: [['F', '875', '1130']] })])).toThrow(/574-2A1-DW 00001.*875/);
    expect(() => dawson([one({ title: 'x'.repeat(121) })])).toThrow(/574-2A1-DW 00001.*long/);
  });

  it('is refused when there is nothing in it, or it is the other college’s', () => {
    for (const empty of [{}, [], null, 'x']) {
      expect(() => convertCourseList('vanier', '20271', empty)).toThrow(/no sections|not .*Vanier/i);
      expect(() => convertCourseList('dawson', '20271', empty)).toThrow(/no sections|not .*Dawson/i);
    }
    expect(() => convertCourseList('dawson', '20271', { '101': [entry('00001', 'Biology', [])] })).toThrow(/Dawson/);
    expect(() => convertCourseList('vanier', '20271', { '574-2A1-DW': { courseName: 'x', sections: [one({})] } })).toThrow(/Vanier/);
  });

  it('is refused when its dates are another semester’s', () => {
    const dated = { '574-2A1-DW': { courseName: 'Modelling I', sections: [one({}), one({ ID: '00002', schedule: [['Thursday May 27, 2027', '9:00 AM - 5:00 PM', 'Hospital']] })] } };
    expect(() => convertCourseList('dawson', '20273', dated)).toThrow(/Fall 2027/);
    expect(() => convertCourseList('dawson', '20281', dated)).toThrow(/Winter 2028/);
    expect(() => convertCourseList('dawson', '20271', dated)).not.toThrow();
  });

  it('is refused for a college or a term nobody knows', () => {
    expect(() => convertCourseList('mcgill', '20271', {})).toThrow(/vanier or dawson/i);
    expect(() => convertCourseList('dawson', 'winter', {})).toThrow(/20271/);
  });
});

it('is written with a course on each line, in order, so two semesters can be compared', () => {
  const { list } = convertCourseList('dawson', '20271', {
    'B-2': { courseName: 'Second', sections: [one({ ID: '00002' }), one({ ID: '00001' })] },
    'A-1': { courseName: 'First', sections: [one({})] },
  });
  const text = fileText(list);
  expect(JSON.parse(text)).toEqual(list);
  const lines = text.trimEnd().split('\n');
  expect(lines).toHaveLength(4);
  expect(lines[1]).toContain('First');
  expect(list.courses[1].sections.map((s) => s.id)).toEqual(['00001', '00002']);
});
