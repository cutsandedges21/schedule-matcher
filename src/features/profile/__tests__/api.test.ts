// src/features/profile/__tests__/api.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Every call in the order it happened, which is most of what matters here. */
let log: string[];
let files: string[];
/** What they shared in their spaces. */
let shared: string[];
let broken: Partial<Record<'upload' | 'list' | 'remove' | 'update' | 'refused' | 'rpc', { message: string }>>;

vi.mock('@/features/compare/lastGroup', () => ({ rememberGroup: () => {} }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    storage: {
      from: () => ({
        upload: async (path: string) => {
          log.push('upload');
          if (broken.upload) return { data: null, error: broken.upload };
          files.push(path);
          return { data: { path }, error: null };
        },
        list: async (folder: string) => {
          log.push('list');
          if (broken.list) return { data: null, error: broken.list };
          return { data: files.map((path) => ({ name: path.slice(folder.length + 1) })), error: null };
        },
        remove: async (paths: string[]) => {
          log.push('remove');
          if (broken.remove) return { data: null, error: broken.remove };
          if (broken.refused) return { data: [], error: null };
          files = files.filter((path) => !paths.includes(path));
          shared = shared.filter((path) => !paths.includes(path));
          return { data: paths, error: null };
        },
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://x/${path}` } }),
      }),
    },
    from: () => ({
      update: ({ avatar_url }: { avatar_url: string | null }) => ({
        eq: async () => {
          log.push(avatar_url === null ? 'clear' : 'update');
          return { error: broken.update ?? null };
        },
      }),
    }),
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'me' } } } }),
      signOut: async () => log.push('signOut'),
    },
    rpc: async (name: string) => {
      log.push(name);
      return { data: name === 'my_space_files' ? shared : null, error: broken.rpc ?? null };
    },
  },
}));

const { removePhoto, savePhoto } = await import('../api');
const { deleteAccount } = await import('@/features/auth/deleteAccount');
const photo = new Blob(['x'], { type: 'image/jpeg' });

beforeEach(() => {
  log = [];
  files = ['me/old.jpg'];
  shared = [];
  broken = {};
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('savePhoto', () => {
  it('stores the new file under a new name, then deletes the old one', async () => {
    const first = await savePhoto('me', photo);
    expect(first).toMatch(/^https:\/\/x\/me\/[0-9a-f-]{36}\.jpg$/);
    expect(log).toEqual(['upload', 'update', 'list', 'remove']);
    expect(files.map((path) => `https://x/${path}`)).toEqual([first]);
    expect(await savePhoto('me', photo)).not.toBe(first);
  });

  it('leaves the old photo alone when the upload fails', async () => {
    broken.upload = { message: 'Failed to fetch' };
    await expect(savePhoto('me', photo)).rejects.toThrow('Could not upload your photo');
    expect(log).toEqual(['upload']);
  });

  it('takes the new file back when the profile cannot be changed', async () => {
    broken.update = { message: 'nope' };
    await expect(savePhoto('me', photo)).rejects.toThrow('Could not upload your photo');
    expect(files).toEqual(['me/old.jpg']);
  });

  it('still counts as saved when only the old file would not go', async () => {
    broken.remove = { message: 'nope' };
    await expect(savePhoto('me', photo)).resolves.toContain('https://x/me/');
  });

  it('says the server is behind when 0025 has not been run', async () => {
    broken.upload = { message: 'Bucket not found' };
    await expect(savePhoto('me', photo)).rejects.toThrow('not switched on yet');
  });
});

describe('removePhoto', () => {
  it('deletes the file, then clears the address', async () => {
    await removePhoto('me');
    expect(log).toEqual(['list', 'remove', 'clear']);
    expect(files).toEqual([]);
  });

  it.each(['list', 'remove', 'refused'] as const)('says so when the file is still there (%s)', async (step) => {
    broken[step] = { message: 'nope' };
    await expect(removePhoto('me')).rejects.toThrow('Could not remove your photo');
    expect(log).not.toContain('clear');
  });
});

describe('deleteAccount', () => {
  it('deletes the photo and the files in spaces while the student still exists', async () => {
    shared = ['space/one.pdf', 'space/two.docx'];
    await deleteAccount();
    expect(log).toEqual(['list', 'remove', 'my_space_files', 'remove', 'delete_account', 'signOut']);
    expect([...files, ...shared]).toEqual([]);
  });

  it('keeps the account when the photo cannot be deleted', async () => {
    broken.remove = { message: 'nope' };
    await expect(deleteAccount()).rejects.toThrow('We could not delete your account');
    expect(log).not.toContain('delete_account');
  });

  it('works where 0025 has not been run', async () => {
    broken.list = { message: 'Bucket not found' };
    await deleteAccount();
    expect(log).toEqual(['list', 'my_space_files', 'delete_account', 'signOut']);
  });
});
