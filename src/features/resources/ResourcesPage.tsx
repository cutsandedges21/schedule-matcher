// src/features/resources/ResourcesPage.tsx
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { nowMs } from '@/lib/pretend';
import { useAsyncData } from '@/lib/useAsyncData';
import { useBusyAction } from '@/lib/useBusyAction';
import { messageOf } from '@/lib/supabaseErrors';
import { isWebUrl } from '@/domain/events';
import { relativeTime } from '@/domain/relativeTime';
import { FILE_ACCEPT, fileProblem, fileSize, titleOfFile } from '@/domain/spaceFiles';
import type { ResourceCategory, SpaceResource } from '@/domain/planMappers';
import Button from '@/components/Button';
import Icon from '@/components/Icon';
import Chips from '@/components/Chips';
import { TextField } from '@/components/Field';
import { Card, InlineEmpty, Notice } from '@/components/Layout';
import Spinner from '@/components/Spinner';
import { useConfirm } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import { useSpace } from '@/features/spaces/SpaceLayout';
import { addFile, addResource, deleteResource, listResources, updateResource, type ResourceInput } from './api';
import { fileLinks, NEW_LINKS_MS } from './files';

const CATEGORIES: { value: ResourceCategory; label: string }[] = [
  { value: 'course', label: 'Class' },
  { value: 'document', label: 'Doc' },
  { value: 'study', label: 'Study' },
  { value: 'project', label: 'Project' },
  { value: 'reference', label: 'Reference' },
  { value: 'link', label: 'Other' },
];

const EMPTY: ResourceInput = { title: '', url: '', category: 'course', description: '' };

function validate(input: ResourceInput, isFile: boolean): Partial<Record<keyof ResourceInput, string>> {
  const errors: Partial<Record<keyof ResourceInput, string>> = {};
  if (!input.title.trim()) errors.title = 'Give it a name.';
  else if (input.title.trim().length > 120) errors.title = 'At most 120 characters.';
  if (!isFile && !isWebUrl(input.url)) errors.url = 'Paste a full link starting with https://';
  if (input.description.length > 500) errors.description = 'At most 500 characters.';
  return errors;
}

/** What the group keeps asking for: links, and the files themselves for a group project. */
export default function ResourcesPage() {
  const { space, members, me } = useSpace();
  const toast = useToast();
  const confirm = useConfirm();
  const { busy, run } = useBusyAction();
  const list = useAsyncData(() => listResources(space.id), [space.id], 'Could not load the saved links.', `links:${space.id}`);
  const files = (list.data ?? []).flatMap((resource) => resource.file ?? []);
  const links = useAsyncData(() => fileLinks(files), [files.map((file) => file.path).join()], 'Could not open the files.');
  const [form, setForm] = useState<ResourceInput | null>(null);
  const [editing, setEditing] = useState<SpaceResource | null>(null);
  /** Picked on this device, not uploaded yet. */
  const [picked, setPicked] = useState<File | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const chooser = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof ResourceInput, string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const manager = me.role === 'owner' || me.role === 'admin';
  const labelOf = (id: string | null) =>
    !id ? 'Someone' : id === me.userId ? 'You' : `@${members.find((m) => m.userId === id)?.profile.username ?? 'a former member'}`;

  // The addresses stop working after an hour, and this page can stay open longer.
  const newLinks = links.reload;
  useEffect(() => {
    const timer = setInterval(() => void newLinks(), NEW_LINKS_MS);
    return () => clearInterval(timer);
  }, [newLinks]);

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // So that the same file can be picked again after Cancel.
    event.target.value = '';
    if (!file) return;
    const problem = fileProblem(file);
    setPickError(problem);
    if (problem) return;
    open();
    setPicked(file);
    setForm({ ...EMPTY, title: titleOfFile(file.name), category: 'project' });
  }

  function open(resource?: SpaceResource) {
    setErrors({});
    setServerError(null);
    setPickError(null);
    setPicked(null);
    setEditing(resource ?? null);
    setForm(resource ? { title: resource.title, url: resource.url ?? '', category: resource.category, description: resource.description ?? '' } : { ...EMPTY });
  }

  /** The one in the form. */
  const shownFile = picked ?? editing?.file ?? null;
  const isFile = shownFile !== null;

  function save(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    const found = validate(form, isFile);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    void run(async () => {
      setServerError(null);
      try {
        if (editing) await updateResource(editing, form);
        else if (picked) await addFile(space.id, me.userId, picked, form);
        else await addResource(space.id, me.userId, form);
        setForm(null);
        setEditing(null);
        await list.reload();
        const what = isFile ? 'File' : 'Link';
        toast(editing ? `${what} updated.` : `${what} saved for the group.`);
      } catch (caught) {
        setServerError(messageOf(caught, `Could not save that ${isFile ? 'file' : 'link'}.`));
      }
    });
  }

  async function remove(resource: SpaceResource) {
    const body = resource.file ? 'The file is deleted for everyone in this space.' : undefined;
    if (!(await confirm({ title: `Remove “${resource.title}”?`, body, confirmLabel: 'Remove', destructive: true }))) return;
    void run(async () => {
      try {
        await deleteResource(resource);
        await list.reload();
      } catch (caught) {
        toast(messageOf(caught, `Could not remove that ${resource.file ? 'file' : 'link'}.`), 'error');
      }
    });
  }

  if (list.loading && !list.data) return <Spinner inline label="Loading links and files" />;
  const items = list.data ?? [];
  const now = nowMs();

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      {form ? (
        <Card className="p-4">
          <form onSubmit={save} className="flex flex-col gap-4" noValidate>
            {shownFile ? (
              <p className="flex items-center gap-3">
                <Icon name="file" className="h-6 w-6 shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate text-base">{shownFile.name}</span>
                <span className="shrink-0 text-sm text-muted">{fileSize(shownFile.size)}</span>
              </p>
            ) : (
              <TextField label="Link" type="url" inputMode="url" placeholder="https://" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} error={errors.url} autoFocus />
            )}
            <TextField label="Name" placeholder="Week 6 slides" maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} error={errors.title} />
            <div>
              <p className="mb-2 text-sm text-muted">What is it?</p>
              <Chips label={isFile ? 'Kind of file' : 'Kind of link'} options={CATEGORIES} value={form.category} onChange={(category) => setForm({ ...form, category })} />
            </div>
            <TextField label="Note" placeholder="Optional" maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} error={errors.description} />
            {picked && (
              <p className="text-sm text-muted">
                {space.visibility === 'public' ? 'Anyone can join this space, and everyone in it can open this file.' : 'Everyone in this space can open this file.'} Only upload what you are allowed to share, and nothing private.
              </p>
            )}
            {serverError && <Notice tone="error">{serverError}</Notice>}
            <div className="flex gap-2">
              <Button variant="ghost" disabled={busy} onClick={() => setForm(null)}>
                Cancel
              </Button>
              <Button type="submit" className="flex-1" disabled={busy}>
                {picked ? (busy ? 'Uploading…' : 'Upload file') : busy ? 'Saving…' : editing ? 'Save' : 'Save link'}
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          <div data-tour="add-link" className="grid grid-cols-2 gap-2">
            <Button onClick={() => chooser.current?.click()} className="gap-1.5 px-3">
              <Icon name="upload" className="h-5 w-5 shrink-0" /> Upload a file
            </Button>
            <Button variant="secondary" onClick={() => open()} className="gap-1.5 px-3">
              <Icon name="plus" className="h-5 w-5 shrink-0" /> Save a link
            </Button>
          </div>
          <p className="text-center text-sm text-muted">PDF, Office, photos or text. Up to 10 MB.</p>
          <input ref={chooser} type="file" accept={FILE_ACCEPT} onChange={pick} aria-label="Choose a file" className="hidden" />
          {pickError && <Notice tone="error">{pickError}</Notice>}
        </div>
      )}

      {(list.error ?? links.error) && <Notice tone="warning">{list.error ?? links.error}</Notice>}

      {items.length === 0 ? (
        <InlineEmpty>Slides, shared docs, study guides: what the group keeps asking for.</InlineEmpty>
      ) : (
        <ul data-tour="links" className="flex flex-col gap-2">
          {items.map((resource) => (
            <li key={resource.id} className="rounded-xl bg-surface">
              <a href={resource.file ? links.data?.[resource.file.path] : (resource.url ?? undefined)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-5 pb-2 pt-4">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-lg font-medium leading-tight">{resource.title}</span>
                  <span className="block truncate text-sm text-muted">
                    {resource.file ? `${fileSize(resource.file.size)}, ${resource.file.name}` : resource.url?.replace(/^https?:\/\//, '')}
                  </span>
                </span>
                <Icon name={resource.file ? 'file' : 'external'} className="h-5 w-5 shrink-0 text-muted" />
              </a>
              {resource.description && <p className="px-5 text-base">{resource.description}</p>}
              <div className="flex items-center justify-between gap-2 pb-2 pl-5 pr-2">
                <p className="min-w-0 truncate py-2 text-sm text-muted">
                  {labelOf(resource.createdBy)}, {relativeTime(Date.parse(resource.createdAt), now)}
                </p>
                {(resource.createdBy === me.userId || manager) && (
                  <span className="flex shrink-0">
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => open(resource)}>
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" className="text-coral" disabled={busy} onClick={() => void remove(resource)}>
                      Remove
                    </Button>
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
