import { useCallback, useEffect, useMemo, useState } from 'react';
import { ListPlus, RefreshCw } from 'lucide-react';
import type { AppItem, OppRow, RankRow } from '../../../shared/api';
import { api } from '@/lib/api';
import { fmtDay } from '@/lib/format';
import { DEFAULT_PREFS, loadPrefs, savePrefs, type Preferences, type Tab } from '@/lib/prefs';
import { filterAndSort, summarize, type BucketId } from '@/lib/ranks';
import { currentTheme, resetTheme, setTheme, type Theme } from '@/lib/theme';
import { useRequest } from '@/hooks/use-request';
import { AppSidebar } from '@/components/app-sidebar';
import { BoardSheet, type BoardTarget } from '@/components/board-sheet';
import { KeywordTable, StoreTag, type Column } from '@/components/keyword-table';
import { KeywordsSheet } from '@/components/keywords-sheet';
import { AppIcon, Delta, Position } from '@/components/rank';
import { SettingsSheet } from '@/components/settings-sheet';
import { SignIn } from '@/components/sign-in';
import { PanelEmpty, PanelError, RowsSkeleton } from '@/components/states';
import { SummaryStrip } from '@/components/summary-strip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';

const ALL = 'all';

const RANK_COLUMNS: Column<RankRow>[] = [
  { id: 'kw', header: 'Keyword', sort: 'keyword', cell: (r) => r.term },
  { id: 'store', header: 'Store', sort: 'store', wide: true, cell: (r) => <StoreTag code={r.storefront} /> },
  { id: 'pos', header: 'Position', sort: 'position', numeric: true, cell: (r) => <Position value={r.position} /> },
  { id: 'delta', header: '7d change', sort: 'delta', numeric: true, cell: (r) => <Delta prev={r.prev7} position={r.position} /> },
  { id: 'above', header: 'Apps above', numeric: true, wide: true, cell: (r) => <span className="num text-muted-foreground">{r.above ?? '—'}</span> },
  { id: 'date', header: 'Collected', numeric: true, wide: true, cell: (r) => <span className="num text-muted-foreground">{fmtDay(r.date)}</span> },
];

const OPP_COLUMNS: Column<OppRow>[] = [
  { id: 'kw', header: 'Keyword', sort: 'keyword', cell: (r) => r.term },
  { id: 'store', header: 'Store', sort: 'store', wide: true, cell: (r) => <StoreTag code={r.storefront} /> },
  { id: 'pos', header: 'Your position', sort: 'position', numeric: true, cell: (r) => <Position value={r.position} /> },
  { id: 'top5', header: 'Competitors in top 5', sort: 'top5', numeric: true, cell: (r) => <span className="num">{r.top5}</span> },
];

const TABS: [Tab, string][] = [
  ['rankings', 'Rankings'],
  ['opportunities', 'Opportunities'],
];

const loadWorkspace = () => Promise.all([api.apps(), api.storefronts(), api.status()]);

export function App() {
  const [prefs, setPrefs] = useState<Preferences>(loadPrefs);
  const [theme, setThemeState] = useState<Theme>(currentTheme);
  const [requestedApp, setRequestedApp] = useState('');
  const [requestedCountry, setRequestedCountry] = useState(ALL);
  const [tab, setTab] = useState<Tab>('rankings');
  const [search, setSearch] = useState('');
  const [bucket, setBucket] = useState<BucketId | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [board, setBoard] = useState<BoardTarget | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Held apart from `selected`, which is briefly empty while the workspace reloads after each edit.
  const [keywordsFor, setKeywordsFor] = useState<AppItem | null>(null);

  useEffect(() => savePrefs(prefs), [prefs]);

  const workspace = useRequest(loadWorkspace, refresh);
  const [apps, storefronts, status] = workspace?.data ?? [[], [], null];
  const selected = apps.find((app) => app.id === requestedApp) ?? apps[0];
  const appId = selected?.id ?? '';
  const storeCodes = useMemo(() => storefronts.map((s) => s.code), [storefronts]);
  const visibleStores = useMemo(() => {
    const saved = storeCodes.filter((code) => prefs.stores.includes(code));
    return saved.length ? saved : storeCodes;
  }, [storeCodes, prefs.stores]);
  // Hiding every storefront the selected app tracks would leave an empty screen, so fall back to all of its own.
  const enabledStores = useMemo(() => {
    const own = (selected?.storefronts ?? []).map((s) => s.code);
    const shown = own.filter((code) => visibleStores.includes(code));
    return shown.length ? shown : own;
  }, [selected, visibleStores]);
  const country = enabledStores.includes(requestedCountry) ? requestedCountry : ALL;
  const countryParam = country === ALL ? undefined : country;

  const rankings = useRequest(
    useCallback(() => (appId ? api.rankings(appId, countryParam) : null), [appId, countryParam]),
    refresh,
  );
  const opportunities = useRequest(
    useCallback(
      () => (appId && tab === 'opportunities' ? api.opportunities(appId, countryParam) : null),
      [appId, countryParam, tab],
    ),
    refresh,
  );

  const rankRows = useMemo(
    () => (rankings?.data ?? []).filter((r) => enabledStores.includes(r.storefront)),
    [rankings, enabledStores],
  );
  const oppRows = useMemo(
    () => (opportunities?.data ?? []).filter((r) => enabledStores.includes(r.storefront)),
    [opportunities, enabledStores],
  );
  const summary = useMemo(() => (rankings?.data ? summarize(rankRows) : null), [rankings, rankRows]);
  const sort = prefs.sort[tab];
  const shownRanks = useMemo(() => filterAndSort(rankRows, search, prefs.sort.rankings, bucket), [rankRows, search, prefs.sort.rankings, bucket]);
  const shownOpps = useMemo(() => filterAndSort(oppRows, search, prefs.sort.opportunities, bucket), [oppRows, search, prefs.sort.opportunities, bucket]);

  const active = tab === 'rankings' ? rankings : opportunities;
  const sourceCount = tab === 'rankings' ? rankRows.length : oppRows.length;
  const shownCount = tab === 'rankings' ? shownRanks.length : shownOpps.length;
  const configured = (selected?.storefronts ?? [])
    .filter((s) => (countryParam ? s.code === countryParam : enabledStores.includes(s.code)))
    .reduce((sum, s) => sum + s.keywords, 0);
  const retry = () => setRefresh((n) => n + 1);

  const applyTheme = (next: Theme) => {
    setTheme(next);
    setThemeState(next);
  };

  const toggleStore = (code: string) => {
    const next = visibleStores.includes(code)
      ? visibleStores.filter((c) => c !== code)
      : [...visibleStores, code];
    if (next.length) setPrefs({ ...prefs, stores: next });
  };

  const clearFilters = () => {
    setSearch('');
    setBucket(null);
  };

  const openBoard = (row: { term: string; storefront: string; position: number | null }) =>
    setBoard({ keyword: row.term, country: row.storefront, position: row.position });

  const noApps = workspace?.data && apps.length === 0;

  if (workspace?.status === 401) return <SignIn onSignedIn={retry} />;

  return (
    <SidebarProvider>
      <AppSidebar
        apps={apps}
        loading={!workspace}
        selectedId={appId}
        onSelect={(id) => {
          setRequestedApp(id);
          setBucket(null);
        }}
        status={status}
        theme={theme}
        onToggleTheme={() => applyTheme(theme === 'dark' ? 'light' : 'dark')}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      <SidebarInset className="min-w-0 md:h-svh md:overflow-hidden">
        <header className="flex h-11 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1.5 md:hidden" />
          {selected ? <AppIcon src={selected.icon} name={selected.name} className="size-5" /> : null}
          <h1 className="truncate text-[14px] font-semibold">{selected?.name ?? 'RankLens'}</h1>
          {selected ? <span className="hidden truncate text-muted-foreground sm:inline">{selected.developer}</span> : null}
          <div className="ml-auto flex items-center gap-1.5">
            <Select value={country} onValueChange={setRequestedCountry} disabled={!enabledStores.length}>
              <SelectTrigger size="sm" className="w-[9rem]" aria-label="Storefront">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value={ALL}>All storefronts</SelectItem>
                {enabledStores.map((code) => (
                  <SelectItem key={code} value={code}>
                    {code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={() => setKeywordsFor(selected ?? null)} disabled={!selected} aria-label="Edit keywords">
              <ListPlus />
              <span className="hidden sm:inline">Keywords</span>
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={retry} aria-label="Refresh data">
              <RefreshCw className={!workspace || (appId && !active) ? 'animate-spin' : undefined} />
            </Button>
          </div>
        </header>

        {workspace?.error ? (
          <PanelError what="your workspace" message={workspace.error} onRetry={retry} />
        ) : noApps ? (
          <section className="max-w-2xl p-4">
            <h2 className="text-[14px] font-semibold">Add your first app</h2>
            <p className="mt-1 text-muted-foreground">
              POST your apps, keywords and storefronts to <code>/admin/seed</code>. The cron job then collects the top
              200 for every keyword × storefront, a few requests per minute.
            </p>
            <pre className="mt-3 overflow-x-auto rounded-lg border bg-card p-3 text-xs leading-relaxed">{`curl -X POST https://<worker>.workers.dev/admin/seed \\
  -H "Authorization: Bearer $ADMIN_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d @config.json`}</pre>
          </section>
        ) : (
          <>
            <div className="shrink-0 px-4 py-3">
              <SummaryStrip
                summary={summary}
                positions={rankRows.map((r) => r.position)}
                configured={configured}
                bucket={bucket}
                onBucket={setBucket}
              />
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-1 border-y px-3 py-1.5">
              <div role="tablist" aria-label="View" className="flex gap-0.5">
                {TABS.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={tab === id}
                    onClick={() => setTab(id)}
                    className={
                      tab === id
                        ? 'rounded-md bg-accent px-2 py-1 font-medium'
                        : 'rounded-md px-2 py-1 text-muted-foreground hover:bg-accent hover:text-foreground'
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="num px-1 text-xs text-muted-foreground">
                {active?.data ? (shownCount === sourceCount ? sourceCount : `${shownCount} of ${sourceCount}`) : null}
              </span>
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter keywords or stores"
                aria-label="Filter keywords or stores"
                className="h-7 w-full text-sm sm:ml-auto sm:w-56 md:text-sm"
              />
            </div>
            {tab === 'opportunities' ? (
              <p className="shrink-0 border-b px-4 py-1.5 text-xs text-muted-foreground">
                Keywords where you sit outside the top 10 while competitors hold the top 5.
              </p>
            ) : null}

            <div className="min-h-0 flex-1 md:overflow-auto">
              {active?.error ? (
                <PanelError what={tab} message={active.error} onRetry={retry} />
              ) : !active ? (
                <RowsSkeleton />
              ) : sourceCount === 0 ? (
                tab === 'rankings' ? (
                  <PanelEmpty title="No positions collected yet">
                    The cron job fills today’s snapshot a few keywords per minute. Check back soon.
                  </PanelEmpty>
                ) : (
                  <PanelEmpty title="No open opportunities">
                    Wherever competitors hold the top 5, you are already in the top 10.
                  </PanelEmpty>
                )
              ) : shownCount === 0 ? (
                <PanelEmpty title="Nothing matches these filters">
                  <Button variant="outline" size="sm" className="mt-2" onClick={clearFilters}>
                    Clear filters
                  </Button>
                </PanelEmpty>
              ) : tab === 'rankings' ? (
                <KeywordTable
                  rows={shownRanks}
                  columns={RANK_COLUMNS}
                  sort={sort}
                  onSort={(s) => setPrefs({ ...prefs, sort: { ...prefs.sort, rankings: s } })}
                  onOpen={openBoard}
                  dense={prefs.density === 'compact'}
                />
              ) : (
                <KeywordTable
                  rows={shownOpps}
                  columns={OPP_COLUMNS}
                  sort={sort}
                  onSort={(s) => setPrefs({ ...prefs, sort: { ...prefs.sort, opportunities: s } })}
                  onOpen={openBoard}
                  dense={prefs.density === 'compact'}
                />
              )}
            </div>
          </>
        )}
      </SidebarInset>

      <BoardSheet target={board} myAppId={appId} onClose={() => setBoard(null)} />
      <KeywordsSheet
        open={keywordsFor !== null}
        onOpenChange={(open) => !open && setKeywordsFor(null)}
        app={keywordsFor ?? undefined}
        pool={storeCodes}
        onChanged={retry}
      />
      <SettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        theme={theme}
        onTheme={applyTheme}
        prefs={prefs}
        onPrefs={setPrefs}
        storefronts={storeCodes}
        enabledStores={visibleStores}
        onToggleStore={toggleStore}
        status={status}
        onReset={() => {
          setThemeState(resetTheme());
          setPrefs(DEFAULT_PREFS);
        }}
      />
    </SidebarProvider>
  );
}
