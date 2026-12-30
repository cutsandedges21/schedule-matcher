// The pattern is built in the browser but run by Postgres, whose regular
// expressions are not JavaScript's. This runs the real ones on the real table.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { parseProfileSearch } from '../../../src/domain/profileSearch';
import { createTestDb, query, type TestDb, type TestUser } from './harness';

let db: TestDb;
let viewer: TestUser;
beforeAll(async () => {
  db = await createTestDb();
  viewer = await db.createUser('viewer');
  for (const [prefix, name] of [
    ['sir', 'Lucas Ferland'],
    ['zo', 'Zoé Tremblay'],
    ['el', 'Élodie Roy'],
    ['jl', 'Jean-Luc O’Brien'],
  ]) {
    const { id } = await db.createUser(prefix);
    await db.admin(`update public.profiles set display_name = $1 where id = $2`, [name, id]);
  }
}, 60_000);
afterAll(() => db.close());

it.each([
  ['Lucas', ['Lucas Ferland']],
  ['lucas f', ['Lucas Ferland']],
  ['ferland', ['Lucas Ferland']],
  ['luc', ['Jean-Luc O’Brien', 'Lucas Ferland']],
  ['zoe', ['Zoé Tremblay']],
  ['elodie', ['Élodie Roy']],
  ['jean luc', ['Jean-Luc O’Brien']],
  ["o'brien", ['Jean-Luc O’Brien']],
  ['ucas', []],
])('a signed-in student searching %j sees %j', async (typed, names) => {
  const rows = await query<{ display_name: string }>(
    db,
    viewer.id,
    `select display_name from public.profiles where display_name ~* $1`,
    [parseProfileSearch(typed).namePattern]
  );
  expect(rows.map((r) => r.display_name).sort()).toEqual([...names].sort());
});
