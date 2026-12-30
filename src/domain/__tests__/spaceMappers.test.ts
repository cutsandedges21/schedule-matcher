// src/domain/__tests__/spaceMappers.test.ts
import { describe, expect, it } from 'vitest';
import { rowToPublicSpace, rowToSpace } from '../spaceMappers';

const row = {
  id: 's1',
  name: 'Calc 2 crew',
  description: null,
  kind: 'study',
  timezone: 'America/Toronto',
  members_can_invite: true,
  created_at: '2027-01-01T00:00:00Z',
  updated_at: '2027-01-01T00:00:00Z',
};

describe('rowToSpace', () => {
  it('treats a space as private until the database says public', () => {
    // Before migration 0023 neither column exists.
    expect(rowToSpace(row)).toMatchObject({ visibility: 'private', school: null });
    expect(rowToSpace({ ...row, visibility: 'something new' })).toMatchObject({ visibility: 'private' });
    expect(rowToSpace({ ...row, visibility: 'public', school: 'dawson' })).toMatchObject({ visibility: 'public', school: 'dawson' });
  });
});

describe('rowToPublicSpace', () => {
  it('reads counts and times, and keeps "nobody can say" apart from "no"', () => {
    const listed = { id: 'p', name: 'P', description: null, kind: 'club', school: null, member_count: '12', next_start: null, free: null, joined: false };
    expect(rowToPublicSpace(listed)).toMatchObject({ memberCount: 12, nextStart: null, free: null });
    expect(rowToPublicSpace({ ...listed, next_start: '2027-02-04T22:00:00Z', free: false })).toMatchObject({
      nextStart: Date.parse('2027-02-04T22:00:00Z'),
      free: false,
    });
  });
});
