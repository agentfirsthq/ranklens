import { useCallback } from 'react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useRequest } from '@/hooks/use-request';
import { AppIcon, Delta, Position } from '@/components/rank';
import { PanelEmpty, PanelError, RowsSkeleton } from '@/components/states';
import { StoreTag } from '@/components/keyword-table';
import { Badge } from '@/components/ui/badge';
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
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        {target ? <Board target={target} myAppId={myAppId} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function Board({ target, myAppId }: { target: BoardTarget; myAppId: string }) {
  const { keyword, country, position } = target;
  const load = useCallback(
    () => Promise.all([api.board(keyword, country), api.movers(keyword, country)]),
    [keyword, country],
  );
  const result = useRequest(load, 0);
  const [rows, movers] = result?.data ?? [];

  return (
    <>
      <SheetHeader className="border-b p-4 pr-12">
        <SheetTitle className="font-heading text-xl">{keyword}</SheetTitle>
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
      {rows && rows.length > 0 ? (
        <Tabs defaultValue="top" className="min-h-0 flex-1 gap-0">
          <TabsList variant="line" className="w-full justify-start border-b px-4">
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
                      'grid grid-cols-[2.5rem_1.75rem_1fr_auto] items-center gap-3 border-b px-4 py-2 text-sm',
                      mine && 'bg-brand/8 shadow-[inset_0_0_0_1px_var(--brand)]',
                    )}
                  >
                    <Position value={row.position} className="text-right" />
                    <AppIcon src={row.icon} name={row.name} />
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate">{row.name}</span>
                      {mine ? <Badge className="bg-brand text-white">You</Badge> : null}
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
                  <li key={m.id} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 border-b px-4 py-2 text-sm">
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
