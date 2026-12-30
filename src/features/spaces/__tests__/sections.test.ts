import { describe, expect, it } from 'vitest';
import { SPACE_SECTIONS, spacePlace } from '../sections';

describe('spacePlace', () => {
  it('is null on the front page of a space', () => {
    expect(spacePlace('')).toBeNull();
    expect(spacePlace('/')).toBeNull();
  });

  it('titles every section and goes back to the space', () => {
    for (const section of SPACE_SECTIONS) {
      expect(spacePlace(section.to)).toEqual({ title: section.label, back: '', backLabel: null });
    }
  });

  it('goes back from an event to the calendar, and from editing it to the event', () => {
    expect(spacePlace('events/new')).toEqual({ title: null, back: 'calendar', backLabel: 'Calendar' });
    expect(spacePlace('events/abc')).toEqual({ title: null, back: 'calendar', backLabel: 'Calendar' });
    expect(spacePlace('events/abc/edit')).toEqual({ title: null, back: 'events/abc', backLabel: 'Event' });
  });

  it('goes back from a poll to the polls', () => {
    expect(spacePlace('polls/new')).toEqual({ title: null, back: 'polls', backLabel: 'Polls' });
    expect(spacePlace('polls/abc')).toEqual({ title: null, back: 'polls', backLabel: 'Polls' });
  });
});
