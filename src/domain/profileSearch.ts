// src/domain/profileSearch.ts

export interface ProfileSearch {
  /** For `ilike` on the username, or null when no username could match. */
  usernamePattern: string | null;
  /** For a case-insensitive regular expression on the display name, or null to skip names. */
  namePattern: string | null;
}

const MIN_LENGTH = 2;

/** Each way a letter is written in names here, so "zoe" finds Zoé and "Zoé" finds Zoe. */
const SPELLINGS: Record<string, string> = {
  a: 'aàáâãäåAÀÁÂÃÄÅ',
  c: 'cçCÇ',
  e: 'eèéêëEÈÉÊË',
  i: 'iìíîïIÌÍÎÏ',
  n: 'nñNÑ',
  o: 'oòóôõöøOÒÓÔÕÖØ',
  u: 'uùúûüUÙÚÛÜ',
  y: 'yýÿYÝŸ',
};

/** The start of a word: "luc" finds Jean-Luc, but "ucas" does not find Lucas. */
const WORD_START = "(^|[\\s'’.(-])";

/**
 * What someone typed to find a friend, as the two things to look for. An @ in
 * front means a username and nothing else. The name pattern keeps to syntax
 * that Postgres and JavaScript read the same way, and holds only letters and
 * digits of what was typed, so nothing typed can act as an operator.
 */
export function parseProfileSearch(query: string): ProfileSearch {
  const typed = query.trim();
  const onlyUsername = typed.startsWith('@');
  const plain = typed
    .replace(/^@/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase();

  const usernamePattern =
    plain.length >= MIN_LENGTH && /^[a-z0-9_]+$/.test(plain) ? `${plain.replace(/_/g, '\\_')}%` : null;

  const words = plain.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  const namePattern =
    onlyUsername || words.join('').length < MIN_LENGTH
      ? null
      : words
          .map((word) => WORD_START + [...word].map((letter) => (SPELLINGS[letter] ? `[${SPELLINGS[letter]}]` : letter)).join(''))
          .join('.*');

  return { usernamePattern, namePattern };
}
