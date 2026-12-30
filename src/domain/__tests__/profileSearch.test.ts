import { describe, expect, it } from 'vitest';
import { parseProfileSearch } from '../profileSearch';

const finds = (query: string, name: string) => {
  const { namePattern } = parseProfileSearch(query);
  return namePattern !== null && new RegExp(namePattern, 'i').test(name);
};

describe('parseProfileSearch', () => {
  it('looks for a plain word in both usernames and names', () => {
    const search = parseProfileSearch('  Lucas ');
    expect(search.usernamePattern).toBe('lucas%');
    expect(search.namePattern).not.toBeNull();
  });

  it('looks only at usernames after an @', () => {
    expect(parseProfileSearch('@SirLucasF')).toEqual({ usernamePattern: 'sirlucasf%', namePattern: null });
  });

  it('takes an underscore literally, not as "any letter"', () => {
    expect(parseProfileSearch('big_l').usernamePattern).toBe('big\\_l%');
  });

  it('skips usernames for something no username can hold', () => {
    expect(parseProfileSearch('Lucas F').usernamePattern).toBeNull();
    expect(parseProfileSearch('lu%').usernamePattern).toBeNull();
  });

  it.each(['', ' ', 'l', '@', '@l', '%%', '.*', '((('])('asks for nothing with %j', (query) => {
    expect(parseProfileSearch(query)).toEqual({ usernamePattern: null, namePattern: null });
  });

  it.each([
    ['lucas', 'Lucas Ferland'],
    ['LUC', 'Lucas Ferland'],
    ['ferl', 'Lucas Ferland'],
    ['lucas f', 'Lucas Ferland'],
    ['lucas ferland', 'Lucas James Ferland'],
    ['zoe', 'Zoé Tremblay'],
    ['Zoé', 'Zoe Tremblay'],
    ['elodie', 'Élodie Roy'],
    ['francois', 'François Roy'],
    ['luc', 'Jean-Luc Roy'],
    ['jean luc', 'Jean-Luc Roy'],
    ["o'brien", "Sam O'Brien"],
    ['李明', '李明'],
  ])('%j finds %j', (query, name) => expect(finds(query, name)).toBe(true));

  it.each([
    ['ucas', 'Lucas Ferland'],
    ['lucas g', 'Lucas Ferland'],
    ['lucas', 'Luca Ferland'],
  ])('%j does not find %j', (query, name) => expect(finds(query, name)).toBe(false));
});
