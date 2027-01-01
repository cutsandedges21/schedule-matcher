// src/features/courses/__tests__/madeUpList.ts
//
// A course list nobody keeps, for the tests of this folder. No real teacher is in it.
import type { CourseList } from '@/domain/courseList';

export const GYM = ['Basketball', 'Yoga', 'Badminton', 'Basketball', 'Swimming', 'Running', 'Yoga', 'Volleyball', 'Hiking', 'Fitness'];

export const MADE_UP: CourseList = {
  school: 'dawson',
  term: '20271',
  courses: [
    {
      code: '101-SN1-RE',
      name: 'Marine Biology',
      sections: [
        {
          id: '00001',
          meetings: [
            { day: 1, start: 480, end: 570, teacher: 'Nora Castell', room: 'D-210' },
            { day: 3, start: 480, end: 570, teacher: 'Nora Castell', room: 'D-210' },
            { day: 5, start: 780, end: 960, teacher: 'Nora Castell', room: 'D-310' },
          ],
        },
        { id: '00002', meetings: [{ day: 2, start: 600, end: 690, teacher: 'Theo Marchetti' }] },
      ],
    },
    { code: '201-SN2-RE', name: 'Calculus I', sections: [{ id: '00001', meetings: [{ day: 4, start: 480, end: 600 }] }] },
    { code: '109-102-MQ', name: 'Physical Activity', sections: GYM.map((title, i) => ({ id: `000${20 + i}`, title, meetings: [{ day: 2, start: 480 + i * 10, end: 600 + i * 10 }] })) },
    {
      code: '602-D01-DW',
      name: 'Écriture créative',
      sections: [
        { id: '00001', only: ['2027-01-20', '2027-03-15'], meetings: [{ day: 2, start: 840, end: 960 }] },
        { id: '00002', meetings: [] },
      ],
    },
  ],
};
