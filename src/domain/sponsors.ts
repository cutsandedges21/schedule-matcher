// src/domain/sponsors.ts
//
// Local businesses that pay to be suggested when a group has found a time
// (migrations 0022 and 0024). Same contract as planMappers.ts: the select string
// and its Row interface change together.

/** The campuses the `sponsors_campus` check allows. */
export const CAMPUSES = ['vanier', 'dawson'] as const;
export type Campus = (typeof CAMPUSES)[number];

/** How many cards one "Where to meet" shows. */
export const MAX_SPONSORS = 3;

/** A priority sponsor is drawn this many times as often as the others. */
const PRIORITY_TICKETS = 3;

export interface Sponsor {
  id: string;
  name: string;
  /** Lower case in the database; the card capitalises it. */
  category: string;
  logoUrl: string;
  dealText: string | null;
  linkUrl: string;
  address: string;
  priority: boolean;
}

/**
 * Everything, not a list, for the same reason as SPACE_COLUMNS: asking for a
 * column the database does not have yet fails the whole request, and a deploy
 * ahead of migration 0024 would take every sponsor off the screen.
 */
export const SPONSOR_COLUMNS = '*';

export interface SponsorRow {
  id: string;
  name: string;
  category: string;
  logo_url: string;
  deal_text: string | null;
  link_url: string;
  address: string;
  /** Missing until migration 0024 is applied. */
  priority?: boolean;
}

export function rowToSponsor(row: SponsorRow): Sponsor {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    logoUrl: row.logo_url,
    dealText: row.deal_text,
    linkUrl: row.link_url,
    address: row.address,
    priority: row.priority ?? false,
  };
}

/**
 * Whose sponsors to show. Pass the viewer's school first, then the group's: the
 * first campus we have wins, and Vanier when nobody has picked one.
 */
export function campusFor(schools: readonly (string | null | undefined)[]): Campus {
  const known: readonly (string | null | undefined)[] = CAMPUSES;
  return (schools.find((school) => known.includes(school)) as Campus | undefined) ?? 'vanier';
}

/**
 * The cards for one page load: a draw, one card per category. Everybody has a
 * ticket and a priority sponsor has three, so in a category with two cafes the
 * priority one is on screen three times as often, and two cafes never sit side
 * by side.
 *
 * It draws from all the tickets left rather than one category at a time. That
 * only matters once there are more categories than cards: then priority also
 * makes a sponsor likelier to be on screen at all.
 */
export function pickSponsors(sponsors: readonly Sponsor[], random: () => number = Math.random): Sponsor[] {
  let tickets = sponsors.flatMap((sponsor) => Array<Sponsor>(sponsor.priority ? PRIORITY_TICKETS : 1).fill(sponsor));
  const picked: Sponsor[] = [];
  while (tickets.length > 0 && picked.length < MAX_SPONSORS) {
    const next = tickets[Math.floor(random() * tickets.length)];
    picked.push(next);
    tickets = tickets.filter((ticket) => ticket.category !== next.category);
  }
  // Priority in front. The rest stay in the order they were drawn, so the places
  // behind it go round too.
  return picked.sort((a, b) => Number(b.priority) - Number(a.priority));
}
