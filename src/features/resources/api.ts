// src/features/resources/api.ts
import { supabase } from '@/lib/supabase';
import { throwIfError } from '@/lib/supabaseErrors';
import {
  RESOURCE_COLUMNS,
  rowToResource,
  type ResourceCategory,
  type ResourceRow,
  type SpaceResource,
} from '@/domain/planMappers';
import { removeFiles, uploadFile } from './files';

export async function listResources(spaceId: string): Promise<SpaceResource[]> {
  const { data, error } = await supabase
    .from('space_resources')
    .select(RESOURCE_COLUMNS)
    .eq('space_id', spaceId)
    .order('created_at', { ascending: false });
  throwIfError(error, 'Could not load the saved links.');
  return ((data ?? []) as ResourceRow[]).map(rowToResource);
}

export interface ResourceInput {
  title: string;
  /** Left empty for a file. */
  url: string;
  category: ResourceCategory;
  description: string;
}

export async function addResource(spaceId: string, userId: string, input: ResourceInput): Promise<void> {
  const { error } = await supabase.from('space_resources').insert({
    space_id: spaceId,
    created_by: userId,
    title: input.title.trim(),
    url: input.url.trim(),
    category: input.category,
    description: input.description.trim() || null,
  });
  throwIfError(error, 'Could not save that link.');
}

/** The file first, then its row. If the row is refused, the file is taken back. */
export async function addFile(spaceId: string, userId: string, file: File, input: ResourceInput): Promise<void> {
  const stored = await uploadFile(spaceId, file);
  const { error } = await supabase.from('space_resources').insert({
    space_id: spaceId,
    created_by: userId,
    title: input.title.trim(),
    file_path: stored.path,
    file_name: stored.name,
    file_size: stored.size,
    category: input.category,
    description: input.description.trim() || null,
  });
  if (error) await removeFiles([stored.path]).catch(() => {});
  throwIfError(error, 'Could not save that file.');
}

export async function updateResource(resource: SpaceResource, input: ResourceInput): Promise<void> {
  const what = resource.file ? 'file' : 'link';
  const { data, error } = await supabase
    .from('space_resources')
    .update({
      title: input.title.trim(),
      ...(resource.file ? {} : { url: input.url.trim() }),
      category: input.category,
      description: input.description.trim() || null,
    })
    .eq('id', resource.id)
    .select('id');
  throwIfError(error, `Could not save that ${what}.`);
  if (!data || data.length === 0) throw new Error(`Only whoever shared it, or an admin, can change this ${what}.`);
}

/** A file goes before its row: a file that is said to be gone has to be gone. */
export async function deleteResource(resource: SpaceResource): Promise<void> {
  const what = resource.file ? 'file' : 'link';
  if (resource.file) await removeFiles([resource.file.path]);
  const { data, error } = await supabase.from('space_resources').delete().eq('id', resource.id).select('id');
  throwIfError(error, `Could not remove that ${what}.`);
  if (!data || data.length === 0) throw new Error(`Only whoever shared it, or an admin, can remove this ${what}.`);
}
