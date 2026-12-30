// src/lib/__tests__/remembered.test.ts
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askedNow, changedBy, fetchAndForget, forget, recall, remember, rememberFor } from '../remembered';

beforeEach(() => rememberFor('riley'));
afterEach(() => {
  rememberFor(null);
  vi.unstubAllGlobals();
});

describe('what the screens remember', () => {
  it('belongs to one student', () => {
    remember('tasks:mine', ['essay']);
    expect(recall('tasks:mine')).toEqual(['essay']);
    rememberFor('noah');
    expect(recall('tasks:mine')).toBeUndefined();
  });

  it('is nothing while nobody is signed in', () => {
    rememberFor(null);
    remember('tasks:mine', ['essay']);
    rememberFor('noah');
    expect(recall('tasks:mine')).toBeUndefined();
  });

  it('does not keep an answer that was asked for by the student before', () => {
    const asked = askedNow();
    rememberFor('noah');
    remember('tasks:mine', ['riley’s essay'], asked);
    expect(recall('tasks:mine')).toBeUndefined();
  });

  it('does not keep an answer from before a change', () => {
    const asked = askedNow();
    forget(['tasks']);
    remember('tasks:mine', ['old'], asked);
    remember('events:next', ['lab'], asked);
    expect(recall('tasks:mine')).toBeUndefined();
    expect(recall('events:next')).toEqual(['lab']);
  });
});

describe('a write', () => {
  const REST = 'https://x.supabase.co/rest/v1';
  const send = (path: string, method: string) => fetchAndForget(`${REST}/${path}`, { method });

  it('forgets what it changed and keeps the rest, even when it fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    remember('tasks:mine', []);
    remember('friends:mine', []);
    await expect(send('space_tasks?id=eq.1', 'PATCH')).rejects.toThrow('offline');
    expect(recall('tasks:mine')).toBeUndefined();
    expect(recall('friends:mine')).toEqual([]);
  });

  it('forgets nothing when it only read', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('[]')));
    remember('spaces:mine', []);
    await send('spaces?select=id', 'GET');
    await send('rpc/my_spaces', 'POST');
    expect(recall('spaces:mine')).toEqual([]);
  });

  it('forgets everything when nobody said what it changes', () => {
    expect(changedBy(`${REST}/rpc/brand_new`, 'POST')).toBe('everything');
    expect(changedBy(`${REST}/constructor`, 'POST')).toBe('everything');
    expect(changedBy('https://x.supabase.co/auth/v1/token', 'POST')).toBeNull();
  });

  it('is accounted for, wherever the app makes one', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__'))
      .map((f) => readFileSync(join('src', f), 'utf8'));
    const names = files.flatMap((text) => [
      ...[...text.matchAll(/\.rpc\('(\w+)'/g)].map((m) => m[1]),
      ...[...text.matchAll(/\.from\('(\w+)'\)\s*\.(?:insert|update|upsert|delete)\(/g)].map((m) => m[1]),
      // lib/analytics hands the table's name to a function of its own.
      ...[...text.matchAll(/\binsert\('(\w+)'/g)].map((m) => m[1]),
    ]);
    expect(names.length).toBeGreaterThan(40);
    // Deleting the account signs out, which forgets everything anyway.
    const missing = names.filter((n) => changedBy(`${REST}/${n}`, 'POST') === 'everything' && n !== 'delete_account');
    expect([...new Set(missing)]).toEqual([]);
  });
});
