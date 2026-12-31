// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ResourceRow } from '@/domain/planMappers';

/** What the server was asked, in order. */
let log: string[];
let rows: ResourceRow[];
let refuse: Partial<Record<'upload' | 'insert' | 'remove', { message: string; code?: string }>>;
let visibility: 'private' | 'public';

vi.mock('@/lib/supabase', () => ({
  supabase: {
    storage: {
      from: () => ({
        upload: async (path: string, _file: File, options: { contentType: string }) => {
          log.push(`upload ${path.split('/')[0]} ${options.contentType}`);
          return refuse.upload ? { data: null, error: refuse.upload } : { data: { path }, error: null };
        },
        remove: async (paths: string[]) => {
          log.push(`remove ${paths.length}`);
          return refuse.remove ? { data: null, error: refuse.remove } : { data: paths, error: null };
        },
        createSignedUrls: async (paths: string[]) => ({
          data: paths.map((path) => ({ path, signedUrl: `https://files.example/${path}?token=t`, error: null })),
          error: null,
        }),
      }),
    },
    from: () => ({
      select: () => ({ eq: () => ({ order: async () => ({ data: rows, error: null }) }) }),
      insert: async (row: Partial<ResourceRow>) => {
        log.push(`insert ${row.title} | ${row.file_name ?? row.url}`);
        if (refuse.insert) return { error: refuse.insert };
        rows = [{ ...base, ...row } as ResourceRow, ...rows];
        return { error: null };
      },
      update: (row: Record<string, unknown>) => ({
        eq: () => ({ select: async () => (log.push(`update ${Object.keys(row).join()}`), { data: [{ id: 'x' }], error: null }) }),
      }),
      delete: () => ({ eq: () => ({ select: async () => (log.push('delete row'), (rows = []), { data: [{ id: 'x' }], error: null }) }) }),
    }),
  },
}));
vi.mock('@/features/spaces/SpaceLayout', () => ({
  useSpace: () => ({ space: { id: 'space-1', visibility }, members: [], me: { userId: 'me', role: 'member' } }),
}));

const { default: ResourcesPage } = await import('../ResourcesPage');
const { ToastProvider } = await import('@/components/Toast');
const { ConfirmProvider } = await import('@/components/ConfirmDialog');

const base: ResourceRow = {
  id: 'r1', space_id: 'space-1', title: 'Report', description: null, url: null, file_path: null, file_name: null, file_size: null,
  category: 'project', created_by: 'me', created_at: '2026-12-30T12:00:00Z',
};
const aFile = (over: Partial<ResourceRow> = {}): ResourceRow => ({ ...base, file_path: 'space-1/f1.docx', file_name: 'Rapport final.docx', file_size: 2048, ...over });

const show = async () => {
  render(
    <ToastProvider>
      <ConfirmProvider>
        <ResourcesPage />
      </ConfirmProvider>
    </ToastProvider>
  );
  await act(async () => {});
};
const pick = (file: File) => act(async () => void fireEvent.change(screen.getByLabelText('Choose a file'), { target: { files: [file] } }));
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole('button', { name })));
const doc = (name = 'Lab_report.docx', text = 'hello') => new File([text], name);

beforeEach(() => {
  log = [];
  rows = [];
  refuse = {};
  visibility = 'private';
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(cleanup);

it('uploads a file and shows it to the group', async () => {
  await show();
  await pick(doc());
  expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Lab report');
  expect(screen.queryByLabelText('Link')).toBeNull();
  expect(screen.getByText(/Everyone in this space can open this file.*Only upload what you are allowed to share/)).toBeDefined();
  expect(log).toEqual([]);

  await press('Upload file');
  expect(log).toEqual([
    'upload space-1 application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'insert Lab report | Lab_report.docx',
  ]);
  expect(await screen.findByText('Lab report')).toBeDefined();
});

it('says who can open it in a public space', async () => {
  visibility = 'public';
  await show();
  await pick(doc());
  expect(screen.getByText(/Anyone can join this space/)).toBeDefined();
});

it('explains what cannot be uploaded, and sends nothing', async () => {
  await show();
  await pick(doc('virus.exe'));
  expect(screen.getByText(/Choose a PDF/)).toBeDefined();
  expect(screen.queryByLabelText('Name')).toBeNull();
  expect(log).toEqual([]);
});

it('says when there is no room, and keeps what was typed', async () => {
  refuse.upload = { message: 'new row violates row-level security policy' };
  await show();
  await pick(doc());
  await press('Upload file');
  expect(screen.getByText(/no room for more files/)).toBeDefined();
  expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Lab report');
});

it('takes the file back when its row is refused', async () => {
  refuse.insert = { code: 'P0001', message: 'This space has 500 saved links and files, the most allowed. Remove some first.' };
  await show();
  await pick(doc());
  await press('Upload file');
  expect(log.at(-1)).toBe('remove 1');
  expect(screen.getByText(/500 saved links and files/)).toBeDefined();
});

it('opens a photo or PDF, and downloads the rest under its real name', async () => {
  rows = [aFile(), aFile({ id: 'r2', title: 'Slides', file_path: 'space-1/f2.pdf', file_name: 'Slides.pdf' }), { ...base, id: 'r3', title: 'Doc', url: 'https://docs.example/x' }];
  await show();
  const href = (name: RegExp) => screen.getByRole('link', { name }).getAttribute('href');
  expect(href(/Report/)).toBe('https://files.example/space-1/f1.docx?token=t&download=Rapport%20final.docx');
  expect(href(/Slides/)).toBe('https://files.example/space-1/f2.pdf?token=t');
  expect(href(/Doc/)).toBe('https://docs.example/x');
});

it('changes the words of a file, never its address', async () => {
  rows = [aFile()];
  await show();
  await press('Edit');
  expect(screen.getByText('Rapport final.docx')).toBeDefined();
  await press('Save');
  expect(log).toEqual(['update title,category,description']);
});

it('deletes the file before its row, and keeps the row when the file stays', async () => {
  rows = [aFile()];
  refuse.remove = { message: 'offline' };
  await show();
  const remove = async () => {
    await press('Remove');
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(/deleted for everyone/)).toBeDefined();
    await act(async () => void fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' })));
  };
  await remove();
  expect(log).toEqual(['remove 1']);
  expect(screen.getByText('Report')).toBeDefined();

  refuse = {};
  log = [];
  await remove();
  expect(log).toEqual(['remove 1', 'delete row']);
});
