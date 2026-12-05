import { useEffect, useMemo, useRef, useState, type SubmitEvent } from 'react';
import { Pencil, Plus, Search, Trash2, Undo2 } from 'lucide-react';
import type { AppItem, AppKeyword } from '../../../../shared/api';
import { adminToken, api, ApiError } from '@/lib/api';
import { StoreTag } from '@/components/keyword-table';
import { PanelEmpty, PanelError, RowsSkeleton } from '@/components/states';
import { StorePicker } from '@/components/store-chips';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';

type Editing = { term: string; draft: string; stores: string[] };
type Notice = { text: string; restore?: AppKeyword };

const NOTICE_MS = 8000;

const splitTerms = (text: string) =>
  [...new Set(text.split(/[,;\n]/).map((t) => t.trim().toLowerCase().replace(/\s+/g, ' ')).filter(Boolean))];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Storefronts that carry at least half of the app's keywords: the app's own markets, not one-off localized ones.
function mainStores(app: AppItem | undefined): string[] {
  const stores = app?.storefronts ?? [];
  const top = Math.max(0, ...stores.map((s) => s.keywords));
  return stores.filter((s) => s.keywords * 2 >= top).map((s) => s.code);
}

export function KeywordsSheet({ open, onOpenChange, app, pool, onChanged }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  app: AppItem | undefined;
  pool: string[];
  onChanged: () => void;
}) {
  const appId = app?.id ?? '';
  const [list, setList] = useState<AppKeyword[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [addStores, setAddStores] = useState<string[]>([]);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const addRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || !appId) return;
    let live = true;
    setList(null);
    setLoadError(null);
    api.keywords(appId).then(
      (rows) => live && setList(rows),
      (e: Error) => live && setLoadError(e.message),
    );
    return () => {
      live = false;
    };
  }, [open, appId, reload]);

  // A fresh sheet starts clean, with the app's main storefronts preselected for new keywords.
  useEffect(() => {
    if (!open) return;
    setAddStores(mainStores(app));
    setEditing(null);
    setError(null);
    setNotice(null);
    setQuery('');
  }, [open, appId]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const allStores = useMemo(
    () => [...new Set([...pool, ...(list ?? []).flatMap((k) => k.storefronts)])].sort(),
    [pool, list],
  );
  const pairs = (list ?? []).reduce((sum, k) => sum + k.storefronts.length, 0);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (list ?? []).filter((k) => !q || k.term.includes(q) || k.storefronts.includes(q.toUpperCase()));
  }, [list, query]);

  const newTerms = splitTerms(draft);
  const existing = new Set((list ?? []).map((k) => k.term));
  const fresh = newTerms.filter((t) => !existing.has(t)).length;

  async function run(action: () => Promise<AppKeyword[]>, done: (next: AppKeyword[]) => void) {
    setBusy(true);
    setError(null);
    try {
      const next = await action();
      setList(next);
      done(next);
      onChanged();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        // The workspace reload then hits the same 401 and the app falls back to the sign-in screen.
        adminToken.set('');
        onChanged();
      } else {
        setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      setBusy(false);
    }
  }

  const add = (e?: SubmitEvent) => {
    e?.preventDefault();
    if (!newTerms.length) return addRef.current?.focus();
    if (!addStores.length) return setError('Pick at least one storefront for the new keywords.');
    void run(() => api.addKeywords(appId, newTerms, addStores), () => {
      setDraft('');
      setQuery('');
      setNotice({ text: fresh ? `Added ${plural(fresh, 'keyword')}` : 'Storefronts added to existing keywords' });
      addRef.current?.focus();
    });
  };

  const save = () => {
    if (!editing) return;
    const term = editing.draft.trim();
    if (!term) return setError('Keyword can’t be empty. Use Delete to stop tracking it.');
    if (!editing.stores.length) return setError('Pick at least one storefront, or delete the keyword.');
    const from = editing.term;
    void run(() => api.updateKeyword(appId, from, { term, storefronts: editing.stores }), () => {
      setEditing(null);
      setNotice({ text: `Saved “${term.toLowerCase().replace(/\s+/g, ' ')}”` });
    });
  };

  const remove = (keyword: AppKeyword) =>
    void run(() => api.removeKeyword(appId, keyword.term), () => {
      setEditing(null);
      setNotice({ text: `Deleted “${keyword.term}”`, restore: keyword });
    });

  const restore = (keyword: AppKeyword) =>
    void run(() => api.addKeywords(appId, [keyword.term], keyword.storefronts), () => {
      setNotice({ text: `Restored “${keyword.term}”` });
    });

  const startEdit = (k: AppKeyword) => {
    setError(null);
    setEditing({ term: k.term, draft: k.term, stores: k.storefronts });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="flex flex-col gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg"
        onEscapeKeyDown={(e) => {
          if (editing) {
            e.preventDefault();
            setEditing(null);
          }
        }}
      >
        <SheetHeader className="border-b">
          <SheetTitle className="font-heading text-xl">Keywords</SheetTitle>
          <SheetDescription>
            {app?.name ?? 'App'}
            {list ? ` · ${plural(list.length, 'keyword')} · ${plural(pairs, 'storefront pair')}` : null}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <form onSubmit={add} className="space-y-3 border-b px-4 py-4">
            <label htmlFor="kw-add" className="text-sm font-semibold">
              Add keywords
            </label>
            <div className="flex gap-2">
              <Input
                id="kw-add"
                ref={addRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onPaste={(e) => {
                  const text = e.clipboardData.getData('text');
                  if (!text.includes('\n')) return;
                  e.preventDefault();
                  setDraft((d) => [d, ...text.split('\n')].map((t) => t.trim()).filter(Boolean).join(', '));
                }}
                placeholder="mileage tracker, gps mileage log"
                autoComplete="off"
                disabled={busy}
              />
              <Button type="submit" disabled={busy || !newTerms.length || !addStores.length}>
                <Plus />
                Add
              </Button>
            </div>
            <StorePicker label="Storefronts for new keywords" pool={allStores} value={addStores} onChange={setAddStores} disabled={busy} />
            <p className="text-xs text-muted-foreground">
              {newTerms.length
                ? `${plural(newTerms.length, 'keyword')} × ${plural(addStores.length, 'storefront')}`
                  + (fresh < newTerms.length ? ` · ${newTerms.length - fresh} already tracked, storefronts get merged` : '')
                : 'Separate several with commas, or paste a list. Press Enter to add.'}
            </p>
          </form>

          {error ? (
            <p role="alert" className="border-b bg-destructive/10 px-4 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          {loadError ? (
            <PanelError what="keywords" message={loadError} onRetry={() => setReload((n) => n + 1)} />
          ) : !list ? (
            <RowsSkeleton rows={6} />
          ) : !list.length ? (
            <PanelEmpty title="No keywords yet">Add the searches people type to find this app.</PanelEmpty>
          ) : (
            <>
              {list.length > 8 ? (
                <div className="relative px-4 pt-3">
                  <Search className="pointer-events-none absolute top-1/2 left-6.5 mt-1.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={`Filter ${list.length} keywords or a country code`}
                    aria-label="Filter keywords"
                    className="pl-8"
                  />
                </div>
              ) : null}
              <ul className="divide-y px-1 py-2">
                {shown.map((k) =>
                  editing?.term === k.term ? (
                    <EditRow
                      key={k.term}
                      editing={editing}
                      pool={allStores}
                      busy={busy}
                      onChange={setEditing}
                      onSave={save}
                      onCancel={() => setEditing(null)}
                      onDelete={() => remove(k)}
                    />
                  ) : (
                    <li key={k.term} className="group flex items-center gap-2 rounded-md px-3 py-2 hover:bg-muted/50">
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 flex-col items-start gap-1 text-left"
                        onClick={() => startEdit(k)}
                        disabled={busy}
                      >
                        <span className="truncate text-sm font-medium">{k.term}</span>
                        <span className="flex flex-wrap gap-1">
                          {k.storefronts.map((code) => (
                            <StoreTag key={code} code={code} />
                          ))}
                        </span>
                      </button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${k.term}`} onClick={() => startEdit(k)} disabled={busy}>
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete ${k.term}`}
                        className="hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => remove(k)}
                        disabled={busy}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  ),
                )}
                {!shown.length ? (
                  <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nothing matches “{query}”.</li>
                ) : null}
              </ul>
            </>
          )}
        </div>

        <div className="border-t px-4 py-3">
          {notice ? (
            <div role="status" className="flex items-center justify-between gap-3 text-sm">
              <span className="truncate">{notice.text}</span>
              {notice.restore ? (
                <Button size="sm" variant="outline" onClick={() => restore(notice.restore!)} disabled={busy}>
                  <Undo2 />
                  Undo
                </Button>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Changes apply at once and join today’s collection. Rank history is kept when you rename or delete.
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function EditRow({ editing, pool, busy, onChange, onSave, onCancel, onDelete }: {
  editing: Editing;
  pool: string[];
  busy: boolean;
  onChange: (next: Editing) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  return (
    <li className="my-1 space-y-3 rounded-lg border bg-muted/40 p-3">
      <Input
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
        value={editing.draft}
        onChange={(e) => onChange({ ...editing, draft: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onSave();
          }
        }}
        aria-label="Keyword"
        disabled={busy}
        className="bg-background"
      />
      <StorePicker label="Storefronts" pool={pool} value={editing.stores} onChange={(stores) => onChange({ ...editing, stores })} disabled={busy} />
      <div className="flex items-center gap-2">
        <Button variant="destructive" size="sm" onClick={onDelete} disabled={busy}>
          <Trash2 />
          Delete
        </Button>
        <span className="ml-auto" />
        <Button variant="ghost" size="sm" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button size="sm" onClick={onSave} disabled={busy}>
          Save
        </Button>
      </div>
    </li>
  );
}
