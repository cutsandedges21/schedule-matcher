// src/domain/__tests__/courseList.test.ts
import { describe, expect, it } from 'vitest';
import { courseSearch, findSection, hasSection, narrowSections, readCourseList, sectionClasses, timesOf, type CourseList, type Meeting } from '../courseList';
import type { ExtractedClass } from '../types';

const at = (day: number, start: number, end: number, more: Partial<Meeting> = {}): Meeting => ({ day, start, end, ...more });

/** Made up, in the two ways the real lists look. */
const LIST: CourseList = {
  school: 'dawson',
  term: '20271',
  courses: [
    { code: '201-SN3-RE', name: 'Calculus II', sections: [{ id: '00001', meetings: [at(5, 480, 600)] }] },
    { code: '201-SN2-RE', name: 'Calculus I', sections: [{ id: '00001', meetings: [at(2, 480, 600)] }] },
    {
      code: '101-SN1-RE',
      name: 'Cellular Biology',
      sections: [
        { id: '00001', meetings: [at(3, 480, 600, { teacher: 'Nora Castell' }), at(1, 480, 600, { teacher: 'Nora Castell' })] },
        { id: '00002', meetings: [at(2, 600, 720, { room: 'D-210' }), at(4, 840, 960, { room: 'D-210' })] },
        { id: '00003', meetings: [at(1, 600, 720, { room: 'D-210' }), at(3, 600, 720, { room: 'A-101' })] },
      ],
    },
    {
      code: '109-102-MQ',
      name: 'Physical Activity and Effectiveness',
      sections: [
        { id: '00041', title: 'Basketball', meetings: [at(1, 480, 600)] },
        { id: '00042', title: 'Yoga', meetings: [at(2, 480, 600)] },
        { id: '00043', title: 'Basketball', meetings: [at(3, 480, 600)] },
      ],
    },
    { code: '345-101-MQ', name: 'Knowledge', sections: [{ id: '00001', title: 'L’art de penser', meetings: [at(1, 480, 600)] }, { id: '00002', title: 'That’s Just a Theory', meetings: [at(2, 480, 600)] }] },
    { code: '602-UF0-MQ', name: 'Œuvres narratives et écriture', sections: [{ id: '00001', meetings: [] }] },
    { code: '603-101-MQ', name: 'I.C.E.', sections: [{ id: '00001', title: 'Writing about Sport', meetings: [at(1, 480, 600)] }] },
    { code: '300-101-DW', name: 'Introduction to Bioethics', sections: [{ id: '00001', meetings: [at(1, 480, 600)] }] },
  ],
};

const search = courseSearch(LIST);
const codes = (query: string) => search(query).map((found) => found.course.code);
const course = (code: string) => LIST.courses.find((c) => c.code === code)!;
const mine = (over: Partial<ExtractedClass>): ExtractedClass => ({ name: 'x', instructor: null, room: null, courseCode: null, section: null, days: [1], startMinute: 480, endMinute: 600, ...over });

describe('readCourseList', () => {
  it('takes the list that was asked for', () => {
    expect(readCourseList(LIST, 'dawson', '20271')).toBe(LIST);
  });

  it('takes nothing else: not the home page, not another college or term, not an empty list', () => {
    for (const other of ['<!doctype html>', null, {}, { ...LIST, courses: [] }, { ...LIST, courses: 'none' }]) {
      expect(readCourseList(other, 'dawson', '20271')).toBeNull();
    }
    expect(readCourseList(LIST, 'vanier', '20271')).toBeNull();
    expect(readCourseList(LIST, 'dawson', '20263')).toBeNull();
  });
});

describe('courseSearch', () => {
  it('finds a course by the start of any word in its name', () => {
    expect(codes('biol')).toEqual(['101-SN1-RE']);
    expect(codes('cellular bio')).toEqual(['101-SN1-RE']);
  });

  it('finds it by its number, however that is typed', () => {
    for (const typed of ['101-SN1-RE', '101-sn1', '101 sn1', '101sn1', ' 101-SN1- ']) expect(codes(typed)[0], typed).toBe('101-SN1-RE');
    expect(codes('sn2')).toEqual(['201-SN2-RE']);
  });

  it('puts the course whose number starts that way first', () => {
    expect(codes('101')[0]).toBe('101-SN1-RE');
    expect(codes('101')).toContain('603-101-MQ');
  });

  it('does not mind accents or joined letters', () => {
    expect(codes('oeuvres')).toEqual(['602-UF0-MQ']);
    expect(codes('ecriture')).toEqual(['602-UF0-MQ']);
    expect(codes('Écriture')).toEqual(['602-UF0-MQ']);
  });

  it('knows that 2 is II', () => {
    expect(codes('calculus 2')).toEqual(['201-SN3-RE']);
    expect(codes('calculus ii')).toEqual(['201-SN3-RE']);
    expect(codes('calculus 1')).toEqual(['201-SN2-RE']);
  });

  it('keeps finding it while the next word is being typed', () => {
    for (const typed of ['introduction t', 'introduction to b', 'cellular b']) expect(search(typed), typed).toHaveLength(1);
    for (const typed of ['101-S', '101-SN1-R']) expect(codes(typed)[0], typed).toBe('101-SN1-RE');
  });

  it('lists a few that match in a steady order, by name', () => {
    expect(codes('calculus')).toEqual(['201-SN2-RE', '201-SN3-RE']);
  });

  it('finds the title some sections have of their own, and only those sections', () => {
    const found = search('basket');
    expect(found).toHaveLength(1);
    expect(found[0].title).toBe('Basketball');
    expect(found[0].course.code).toBe('109-102-MQ');
    expect(found[0].sections.map((s) => s.id)).toEqual(['00041', '00043']);
  });

  it('does not list a course title by title when the course itself matches', () => {
    const found = search('physical');
    expect(found).toHaveLength(1);
    expect(found[0].title).toBeNull();
    expect(found[0].sections).toHaveLength(3);
  });

  it('finds the subjects everyone takes by what students call them', () => {
    expect(codes('humanities')).toEqual(['345-101-MQ']);
    expect(codes('english')).toEqual(['603-101-MQ']);
    expect(codes('french')).toEqual(['602-UF0-MQ']);
    expect(codes('gym')).toEqual(['109-102-MQ']);
  });

  it('puts words of the course, its title and its subject together', () => {
    expect(search('english sport').map((f) => f.title)).toEqual(['Writing about Sport']);
  });

  it('reads an apostrophe both ways', () => {
    for (const typed of ['l’art', "l'art", 'art de penser', 'penser']) expect(search(typed).map((f) => f.title), typed).toEqual(['L’art de penser']);
    for (const typed of ['thats just', "that's", 'that’s']) expect(search(typed).map((f) => f.title), typed).toEqual(['That’s Just a Theory']);
  });

  it('takes any word a title can have', () => {
    const odd = courseSearch({ ...LIST, courses: [{ code: '520-ART-DW', name: 'The Constructor’s Eye', sections: [] }] });
    expect(odd('constructor').map((f) => f.course.code)).toEqual(['520-ART-DW']);
    expect(odd('biology')).toEqual([]);
  });

  it('waits for two letters', () => {
    for (const typed of ['', ' ', 'c', '-', '’']) expect(search(typed), typed).toEqual([]);
  });

  it('does not look teachers up', () => {
    expect(search('castell')).toEqual([]);
    expect(search('nora')).toEqual([]);
  });
});

describe('sectionClasses', () => {
  const classesOf = (code: string, id: string) => sectionClasses(course(code), course(code).sections.find((s) => s.id === id)!);

  it('makes one class of the days that share a time, a room and a teacher', () => {
    expect(classesOf('101-SN1-RE', '00001')).toEqual([
      { name: 'Cellular Biology', instructor: 'Nora Castell', room: null, courseCode: '101-SN1-RE', section: '00001', days: [1, 3], startMinute: 480, endMinute: 600 },
    ]);
  });

  it('makes one for each time, in the order of the week', () => {
    expect(classesOf('101-SN1-RE', '00002').map((c) => [c.days, c.startMinute, c.room])).toEqual([
      [[2], 600, 'D-210'],
      [[4], 840, 'D-210'],
    ]);
  });

  it('keeps two rooms apart, even at the same hour', () => {
    expect(classesOf('101-SN1-RE', '00003').map((c) => [c.days, c.room])).toEqual([
      [[1], 'D-210'],
      [[3], 'A-101'],
    ]);
  });

  it('goes by the section’s own title, as Omnivox does', () => {
    expect(classesOf('109-102-MQ', '00041')[0].name).toBe('Basketball');
    expect(classesOf('201-SN2-RE', '00001')[0].name).toBe('Calculus I');
  });
});

describe('finding a section again', () => {
  it('does not mind how the number is written', () => {
    for (const [code, id] of [['101-SN1-RE', '00002'], ['101SN1RE', '2'], ['101-sn1-re', '002']]) {
      expect(findSection(LIST, code, id)?.section.id, `${code} ${id}`).toBe('00002');
    }
  });

  it('finds nothing without both', () => {
    for (const [code, id] of [[null, '00002'], ['101-SN1-RE', null], ['101-SN1-RE', ''], ['101-SN1-RE', '00009'], ['999-ZZZ-ZZ', '00001']] as const) {
      expect(findSection(LIST, code, id), `${code} ${id}`).toBeNull();
    }
  });

  it('says whether a section is in the schedule already', () => {
    const biology = course('101-SN1-RE');
    expect(hasSection([mine({ courseCode: '101SN1RE', section: '1' })], biology, biology.sections[0])).toBe(true);
    expect(hasSection([mine({ courseCode: '101-SN1-RE', section: '00002' })], biology, biology.sections[0])).toBe(false);
    expect(hasSection([mine({ name: 'Cellular Biology' })], biology, biology.sections[0])).toBe(false);
  });
});

describe('narrowSections', () => {
  const of = (typed: string) => narrowSections(course('109-102-MQ').sections, typed).map((s) => s.id);

  it('goes by the number, with its zeros or without', () => {
    expect(of('42')).toEqual(['00042']);
    expect(of('00042')).toEqual(['00042']);
    expect(of(' 4 ')).toEqual(['00041', '00042', '00043']);
  });

  it('keeps them in sight while the zeros are typed, and ends with the one', () => {
    const many = ['00001', '00010', '00012'].map((id) => ({ id, meetings: [] }));
    const left = (typed: string) => narrowSections(many, typed).map((s) => s.id);
    expect(left('0')).toEqual(['00001', '00010', '00012']);
    expect(left('000')).toEqual(['00001', '00010', '00012']);
    expect(left('00001')).toEqual(['00001']);
    expect(left('01')).toEqual(['00001']);
    expect(left('1')).toEqual(['00001', '00010', '00012']);
  });

  it('goes by the title some sections have', () => {
    expect(of('bask')).toEqual(['00041', '00043']);
    expect(of('yoga pilates')).toEqual([]);
  });

  it('leaves them all when nothing is typed, and never goes by teacher', () => {
    expect(of('')).toEqual(['00041', '00042', '00043']);
    expect(narrowSections(course('101-SN1-RE').sections, 'castell')).toEqual([]);
  });
});

it('says when a section meets, days together where the hours are the same', () => {
  expect(timesOf(course('101-SN1-RE').sections[0].meetings)).toEqual(['Mon, Wed 8:00 – 10:00 AM']);
  expect(timesOf(course('101-SN1-RE').sections[1].meetings)).toEqual(['Tue 10:00 AM – 12:00 PM', 'Thu 2:00 – 4:00 PM']);
  expect(timesOf([])).toEqual([]);
});
