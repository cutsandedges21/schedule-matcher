// src/features/sponsors/api.ts
import { supabase } from '@/lib/supabase';
import { throwIfError } from '@/lib/supabaseErrors';
import { rowToSponsor, SPONSOR_COLUMNS, type Campus, type Sponsor, type SponsorRow } from '@/domain/sponsors';

/** The live ones at a campus. Paused, ended and future sponsors never leave the server (RLS, 0022). */
export async function listSponsors(campus: Campus): Promise<Sponsor[]> {
  const { data, error } = await supabase
    .from('sponsors')
    .select(SPONSOR_COLUMNS)
    .eq('campus', campus)
    .order('created_at');
  throwIfError(error, 'Could not load places to meet.');
  return ((data ?? []) as SponsorRow[]).map(rowToSponsor);
}
