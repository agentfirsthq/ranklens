import { useCallback } from 'react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useRequest } from '@/hooks/use-request';
import { BoardChart } from '@/components/board-chart';
import { AppIcon, Delta, Position } from '@/components/rank';
import { PanelEmpty, PanelError, RowsSkeleton } from '@/components/states';
import { StoreTag } from '@/components/keyword-table';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export interface BoardTarget {
  keyword: string;
  country: string;
  position: number | null;
}

export function BoardSheet({
  target,
  myAppId,
  onClose,
}: {
  target: BoardTarget | null;
  myAppId: string;
  onClose: () => void;
}) {
  return (
    <Sheet open={!!target} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex flex-col gap-0 p-0">
        {target ? <Board target={target} myAppId={myAppId} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function Board({ target, myAppId }: { target: BoardTarget; myAppId: string }) {
  const { keyword, country, position } = target;
  const load = useCallback(
    () => Promise.all([api.board(keyword, country), api.movers(keyword, country), api.boardHistory(keyword, country, myAppId)]),
    [keyword, country, myAppId],
  );
  const result = useRequest(load, 0);
  const [rows, movers, history] = result?.data ?? [];
  const leftTop10 = (rows ?? []).filter((r) => r.prev7 != null && r.prev7 <= 10 && r.position > 10);

  return (
    <>
      <SheetHeader className="border-b pr-12">
        <SheetTitle>{keyword}</SheetTitle>
        <SheetDescription className="flex items-center gap-2">
          <StoreTag code={country} />
          {position != null ? (
            <span>
              You rank <span className="num font-medium text-foreground">#{position}</span>
            </span>
          ) : (
            <span>You are not in the top 200</span>
          )}
        </SheetDescription>
      </SheetHeader>
      {result?.error ? <PanelError what="this keyword" message={result.error} /> : null}
      {!result ? <RowsSkeleton rows={12} /> : null}
      {rows && rows.length === 0 ? <PanelEmpty title="No snapshot for this keyword yet" /> : null}
      {history ? <BoardChart history={history} myAppId={myAppId} /> : null}
      {leftTop10.length ? (
        <p className="border-b px-[18px] py-2 text-xs text-muted-foreground">
          <span className="font-medium text-destructive">Left top 10 this week:</span>{' '}
          {leftTop10.map((r) => `${r.name} (#${r.prev7} → #${r.position})`).join(', ')}
        </p>
      ) : null}
      {rows && rows.length > 0 ? (
        <Tabs defaultValue="top" className="min-h-0 flex-1 gap-0">
          <TabsList variant="line" className="w-full justify-start border-b px-3">
            <TabsTrigger value="top" className="flex-none">
              Top {rows.length}
            </TabsTrigger>
            <TabsTrigger value="movers" className="flex-none">
              Movers · 7d
            </TabsTrigger>
          </TabsList>
          <TabsContent value="top" className="overflow-y-auto">
            <ol>
              {rows.map((row) => {
                const mine = row.id === myAppId;
                return (
                  <li
                    key={row.id}
                    className={cn(
                      'grid h-8 grid-cols-[28px_20px_1fr_auto] items-center gap-3 border-b px-[18px]',
                      mine && 'bg-focus/8 shadow-[inset_2px_0_0_var(--focus)]',
                    )}
                  >
                    <Position value={row.position} className="text-right" />
                    <AppIcon src={row.icon} name={row.name} className="size-5" />
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate">{row.name}</span>
                      {mine ? <span className="rounded-md bg-chip px-1.5 text-xs text-muted-foreground">You</span> : null}
                      {row.prev7 == null ? <span className="rounded-sm bg-success/12 px-1.5 text-2xs font-medium text-success">New</span> : null}
                    </span>
                    <span className="w-10 text-right">
                      <Delta prev={row.prev7} position={row.position} />
                    </span>
                  </li>
                );
              })}
            </ol>
          </TabsContent>
          <TabsContent value="movers" className="overflow-y-auto">
            {movers && movers.length > 0 ? (
              <ul>
                {movers.slice(0, 30).map((m) => (
                  <li key={m.id} className="grid h-8 grid-cols-[1fr_auto_auto] items-center gap-3 border-b px-[18px]">
                    <span className="truncate">{m.name}</span>
                    <span className="num text-muted-foreground">
                      {m.prev} → {m.position}
                    </span>
                    <span className="w-10 text-right">
                      <Delta prev={m.prev} position={m.position} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <PanelEmpty title="No movement in the last 7 days" />
            )}
          </TabsContent>
        </Tabs>
      ) : null}
    </>
  );
}
