// @vitest-environment jsdom
// src/features/courses/__tests__/CoursePicker.test.tsx
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sectionClasses } from '@/domain/courseList';
import type { ExtractedClass } from '@/domain/types';
import CoursePicker from '../CoursePicker';
import { MADE_UP } from './madeUpList';

const [biology, calculus] = MADE_UP.courses;
const load = vi.fn();
const changed = vi.fn();
const typedIn = vi.fn();

/** The form behind it: a button that opens it, and the schedule it puts classes in. */
function Form({ start }: { start: ExtractedClass[] }) {
  const [value, setValue] = useState(start);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      {open && (
        <CoursePicker
          courses={{ college: 'Dawson', term: 'Winter 2027', load }}
          value={value}
          onChange={(next) => {
            changed(next);
            setValue(next);
          }}
          onType={typedIn}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => act(async () => void fireEvent.click(button(name)));
const field = () => screen.getByLabelText('Name or course number') as HTMLInputElement;
const type = (text: string) => fireEvent.change(field(), { target: { value: text } });
const names = () => screen.queryAllByRole('button').map((b) => b.textContent ?? '');

async function open(start: ExtractedClass[] = []) {
  render(<Form start={start} />);
  button('Open').focus();
  await press('Open');
}

beforeEach(() => {
  load.mockReset().mockResolvedValue(MADE_UP);
  changed.mockReset();
  typedIn.mockReset();
});
afterEach(cleanup);

describe('CoursePicker', () => {
  it('fills in every meeting of the section that is tapped, then is ready for the next class', async () => {
    await open();
    expect(screen.getByRole('dialog', { name: 'Add a class' })).toBeDefined();
    expect(screen.getByText('Dawson, Winter 2027')).toBeDefined();
    type('biol');
    await press(/Marine Biology/);
    const section = button(/Section 00001/);
    for (const part of ['Mon, Wed 8:00 – 9:30 AM', 'Fri 1:00 – 4:00 PM', 'Nora Castell', 'D-210, D-310']) expect(section.textContent).toContain(part);
    await press(/Section 00001/);

    expect(changed.mock.calls).toEqual([[sectionClasses(biology, biology.sections[0])]]);
    expect(field().value).toBe('');
    expect(document.activeElement).toBe(field());
    type('calc');
    await press(/Calculus I/);
    await press(/Section 00001/);
    expect(changed.mock.lastCall![0].map((c: ExtractedClass) => c.name)).toEqual(['Marine Biology', 'Marine Biology', 'Calculus I']);
  });

  it('shows what was added, and takes it back out', async () => {
    const own: ExtractedClass = { ...sectionClasses(calculus, calculus.sections[0])[0], name: 'Band practice', courseCode: null, section: null };
    await open([own]);
    type('biol');
    await press(/Marine Biology/);
    await press(/Section 00001/);
    const added = within(screen.getByRole('list', { name: 'Added' }));
    expect(added.getByText('Marine Biology')).toBeDefined();
    // A line for each, so that none is cut in two at the edge of a phone.
    expect(added.getByText('Mon, Wed 8:00 – 9:30 AM')).toBeDefined();
    expect(added.getByText('Fri 1:00 – 4:00 PM')).toBeDefined();

    await press('Remove Marine Biology');
    expect(changed.mock.lastCall![0]).toEqual([own]);
    expect(screen.queryByRole('list', { name: 'Added' })).toBeNull();
  });

  it('finds a class by its number, by the title some sections have, and on Enter when it is the only one', async () => {
    await open();
    type('101-sn1');
    expect(names().filter((n) => n.includes('101-SN1-RE'))).toHaveLength(1);
    type('basketball');
    const found = button(/Basketball/);
    expect(found.textContent).toContain('Physical Activity');
    expect(found.textContent).toContain('2 sections');
    await act(async () => void fireEvent.keyDown(field(), { key: 'Enter' }));
    expect(names().filter((n) => n.startsWith('Section'))).toHaveLength(2);
    await press(/Section 00023/);
    expect(changed.mock.lastCall![0][0]).toMatchObject({ name: 'Basketball', courseCode: '109-102-MQ', section: '00023' });
  });

  it('goes back to what was found', async () => {
    await open();
    type('biol');
    await press(/Marine Biology/);
    expect(screen.queryByLabelText('Name or course number')).toBeNull();
    await press('Back');
    expect(field().value).toBe('biol');
    expect(document.activeElement).toBe(button(/Marine Biology/));
  });

  it('does not add what is there already, or what has no times', async () => {
    await open(sectionClasses(biology, biology.sections[0]).map((c) => ({ ...c, courseCode: '101SN1RE', section: '1' })));
    type('biol');
    await press(/Marine Biology/);
    const there = button(/Section 00001/) as HTMLButtonElement;
    expect(there.disabled).toBe(true);
    expect(there.textContent).toContain('In your schedule');
    expect((button(/Section 00002/) as HTMLButtonElement).disabled).toBe(false);

    await press('Back');
    type('ecriture');
    await press(/Écriture créative/);
    expect(button(/Section 00001/).textContent).toContain('Only Wed, Jan 20 – Mon, Mar 15');
    const none = button(/Section 00002/) as HTMLButtonElement;
    expect(none.disabled).toBe(true);
    expect(none.textContent).toContain('no weekly times');
  });

  it('narrows down a long list of sections, and leaves a short one alone', async () => {
    await open();
    type('physical');
    await press(/Physical Activity/);
    const narrow = screen.getByLabelText('Section number or name');
    fireEvent.change(narrow, { target: { value: '27' } });
    expect(names().filter((n) => n.startsWith('Section'))).toHaveLength(1);
    fireEvent.change(narrow, { target: { value: 'curling' } });
    expect(names().filter((n) => n.startsWith('Section'))).toHaveLength(0);
    expect(screen.getByText('No section like that.')).toBeDefined();
    await press('Back');
    type('biol');
    await press(/Marine Biology/);
    expect(screen.queryByLabelText('Section number or name')).toBeNull();
  });

  it('can always be typed in instead, with what is known already', async () => {
    await open();
    await press('Type it in instead');
    expect(typedIn).toHaveBeenLastCalledWith({});
    type('  Band practice ');
    expect(screen.getByText(/Nothing like that/)).toBeDefined();
    await press('Type it in instead');
    expect(typedIn).toHaveBeenLastCalledWith({ name: 'Band practice' });
    type('101-XYZ');
    await press('Type it in instead');
    expect(typedIn).toHaveBeenLastCalledWith({ courseCode: '101-XYZ' });
    type('ecriture');
    await press(/Écriture créative/);
    await press('Type it in instead');
    expect(typedIn).toHaveBeenLastCalledWith({ name: 'Écriture créative', courseCode: '602-D01-DW' });
  });

  it('says when the list did not load, and asks again', async () => {
    load.mockRejectedValue(new Error('offline'));
    await open();
    expect(screen.getByRole('alert').textContent).toContain('Dawson’s course list did not load');
    expect(button('Type it in instead')).toBeDefined();
    load.mockResolvedValue(MADE_UP);
    await press('Try again');
    expect(screen.queryByRole('alert')).toBeNull();
    type('biol');
    expect(button(/Marine Biology/)).toBeDefined();
  });

  it('says that times can change, and links to nobody', async () => {
    await open();
    expect(screen.getByText('Times can still change, so check them against Omnivox.')).toBeDefined();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('is a dialog: it takes the focus, keeps Tab inside, and gives the focus back', async () => {
    await open();
    expect(document.activeElement).toBe(field());
    const dialog = screen.getByRole('dialog');
    const inside = [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input, a')];
    inside.at(-1)!.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(inside[0]);
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(inside.at(-1));

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button('Open'));
    await press('Open');
    fireEvent.click(screen.getByTestId('sheet-backdrop'));
    expect(screen.queryByRole('dialog')).toBeNull();
    await press('Open');
    await press('Done');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(changed).not.toHaveBeenCalled();
  });
});
