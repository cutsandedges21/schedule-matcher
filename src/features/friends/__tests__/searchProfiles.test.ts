import { beforeEach, describe, expect, it, vi } from 'vitest';

type Answer = { data: { id: string; username: string; display_name: string }[] | null; error: unknown };
let byUsername: Answer;
let byName: Answer;
let asked: { column: string; not: unknown }[];

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => {
        const ask = { column: '', not: null as unknown };
        const chain = {
          ilike: (column: string) => ((ask.column = column), chain),
          regexIMatch: (column: string) => ((ask.column = column), chain),
          neq: (_column: string, id: unknown) => ((ask.not = id), chain),
          order: () => chain,
          limit: async () => {
            asked.push(ask);
            return ask.column === 'username' ? byUsername : byName;
          },
        };
        return chain;
      },
    }),
  },
}));

const { searchProfiles } = await import('../useFriends');
const row = (id: string, username: string, display_name: string) => ({ id, username, display_name });
const found = async (query: string) => (await searchProfiles(query, 'me')).map((p) => p.username);

beforeEach(() => {
  asked = [];
  byUsername = { data: [], error: null };
  byName = { data: [], error: null };
});

describe('searchProfiles', () => {
  it('finds a friend by the name on their profile', async () => {
    byName.data = [row('1', 'sirlucasf', 'Lucas Ferland')];
    expect(await found('Lucas')).toEqual(['sirlucasf']);
    expect(asked.map((a) => a.not)).toEqual(['me', 'me']);
  });

  it('puts username matches first and lists nobody twice', async () => {
    byUsername.data = [row('2', 'lucas99', 'Lucas Roy')];
    byName.data = [row('1', 'sirlucasf', 'Lucas Ferland'), row('2', 'lucas99', 'Lucas Roy')];
    expect(await found('lucas')).toEqual(['lucas99', 'sirlucasf']);
  });

  it('asks only about usernames after an @', async () => {
    byUsername.data = [row('1', 'sirlucasf', 'Lucas Ferland')];
    expect(await found('@sirlucasf')).toEqual(['sirlucasf']);
    expect(asked.map((a) => a.column)).toEqual(['username']);
  });

  it('asks nothing for a single letter', async () => {
    expect(await found('l')).toEqual([]);
    expect(asked).toEqual([]);
  });

  it('says so when either search fails', async () => {
    byName = { data: null, error: { message: 'no' } };
    await expect(searchProfiles('lucas', 'me')).rejects.toThrow('Could not search right now.');
  });
});
