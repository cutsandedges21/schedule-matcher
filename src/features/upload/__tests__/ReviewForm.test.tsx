// @vitest-environment jsdom
// src/features/upload/__tests__/ReviewForm.test.tsx
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { useState } from 'react';
import { act, render, screen, cleanup, fireEvent } from '@testing-library/react';
import ReviewForm from '../ReviewForm';
import { MADE_UP } from '@/features/courses/__tests__/madeUpList';
import type { CourseListNow } from '@/features/courses/useCourseList';
import type { ExtractedClass } from '@/domain/types';

let list: CourseListNow;
vi.mock('@/features/courses/useCourseList', () => ({ useCourseList: () => list }));

beforeEach(() => {
  list = { courses: null, why: 'There is no list, so type this one in.' };
});
afterEach(cleanup);

function draft(over: Partial<ExtractedClass> = {}): ExtractedClass {
  return {
    name: 'BIO 101',
    instructor: null,
    room: null,
    courseCode: null,
    section: null,
    days: [1, 3],
    startMinute: 600,
    endMinute: 650,
    ...over,
  };
}

describe('ReviewForm', () => {
  it('renders one card per class in `value`', () => {
    render(
      <ReviewForm
        value={[draft(), draft({ name: 'MATH 220' })]}
        onChange={vi.fn()}
        warnings={[]}
        saving={false}
        onSave={vi.fn()}
      />
    );
    expect((screen.getByDisplayValue('BIO 101') as HTMLInputElement).value).toBe('BIO 101');
    expect((screen.getByDisplayValue('MATH 220') as HTMLInputElement).value).toBe('MATH 220');
  });

  it('reports an edited name through onChange instead of holding it internally', () => {
    const onChange = vi.fn();
    render(
      <ReviewForm value={[draft()]} onChange={onChange} warnings={[]} saving={false} onSave={vi.fn()} />
    );

    fireEvent.change(screen.getByDisplayValue('BIO 101'), { target: { value: 'BIO 102' } });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0][0].name).toBe('BIO 102');
  });

  it('keeps a class name one line of text, however long it is on screen', () => {
    const onChange = vi.fn();
    render(
      <ReviewForm value={[draft()]} onChange={onChange} warnings={[]} saving={false} onSave={vi.fn()} />
    );
    const name = screen.getByLabelText('Class');

    // fireEvent returns false when the key was stopped.
    expect(fireEvent.keyDown(name, { key: 'Enter' })).toBe(false);
    fireEvent.change(name, { target: { value: 'Program Development \n in a Graphical\nEnvironment' } });

    expect(onChange.mock.calls[0][0][0].name).toBe('Program Development in a Graphical Environment');
  });

  it('reports an added class through onChange', () => {
    const onChange = vi.fn();
    render(
      <ReviewForm value={[draft()]} onChange={onChange} warnings={[]} saving={false} onSave={vi.fn()} />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add a class' }));

    expect(onChange.mock.calls[0][0]).toHaveLength(2);
  });

  it('says on that card why there is no course list to pick from, once', () => {
    function Form() {
      const [value, setValue] = useState([draft()]);
      return <ReviewForm value={value} onChange={setValue} warnings={[]} saving={false} onSave={vi.fn()} />;
    }
    render(<Form />);
    expect(screen.queryByText(/There is no list/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add a class' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add a class' }));
    const cards = screen.getAllByRole('listitem');
    expect(cards.map((card) => /There is no list/.test(card.textContent ?? ''))).toEqual([false, true, false]);
    // Not on the card that takes the place of one that was removed.
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove class' })[1]);
    expect(screen.queryByText(/There is no list/)).toBeNull();
  });

  it('adds a class from the course list when there is one', async () => {
    list = { courses: { college: 'Dawson', term: 'Winter 2027', load: async () => MADE_UP }, why: null };
    const onChange = vi.fn();
    render(<ReviewForm value={[draft()]} onChange={onChange} warnings={[]} saving={false} onSave={vi.fn()} />);
    const press = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole('button', { name })));

    await press('Add a class');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Name or course number'), { target: { value: 'calculus' } });
    await press(/Calculus I/);
    await press(/Section 00001/);
    expect(onChange.mock.lastCall![0]).toEqual([
      draft(),
      draft({ name: 'Calculus I', courseCode: '201-SN2-RE', section: '00001', days: [4], startMinute: 480, endMinute: 600 }),
    ]);

    fireEvent.change(screen.getByLabelText('Name or course number'), { target: { value: 'Band practice' } });
    await press('Type it in instead');
    expect(onChange.mock.lastCall![0][1]).toMatchObject({ name: 'Band practice', days: [] });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens on the course list for a student who asked for it', async () => {
    list = { courses: { college: 'Dawson', term: 'Winter 2027', load: async () => MADE_UP }, why: null };
    render(<ReviewForm value={[]} onChange={vi.fn()} warnings={[]} saving={false} onSave={vi.fn()} picking />);
    await act(async () => {});
    expect(screen.getByRole('dialog', { name: 'Add a class' })).toBeDefined();
  });

  it('reports a removed class through onChange', () => {
    const onChange = vi.fn();
    render(
      <ReviewForm value={[draft()]} onChange={onChange} warnings={[]} saving={false} onSave={vi.fn()} />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove class' }));

    expect(onChange.mock.calls[0][0]).toHaveLength(0);
  });

  it('passes the current value to onSave', () => {
    const onSave = vi.fn();
    const value = [draft()];
    render(
      <ReviewForm value={value} onChange={vi.fn()} warnings={[]} saving={false} onSave={onSave} />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Save schedule' }));

    expect(onSave).toHaveBeenCalledWith(value);
  });

  it('disables save when a class has no day selected', () => {
    render(
      <ReviewForm value={[draft({ days: [] })]} onChange={vi.fn()} warnings={[]} saving={false} onSave={vi.fn()} />
    );
    expect((screen.getByRole('button', { name: 'Save schedule' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('disables save when the list is empty', () => {
    render(<ReviewForm value={[]} onChange={vi.fn()} warnings={[]} saving={false} onSave={vi.fn()} />);
    expect((screen.getByRole('button', { name: 'Save schedule' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('uses a custom save label when given one', () => {
    render(
      <ReviewForm
        value={[draft()]}
        onChange={vi.fn()}
        warnings={[]}
        saving={false}
        onSave={vi.fn()}
        saveLabel="Save changes"
      />
    );
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDefined();
  });
});
