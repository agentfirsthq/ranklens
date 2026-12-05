import type { ReactNode } from 'react';
import { ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SortKey } from '@/lib/prefs';
import { sortDirection } from '@/lib/ranks';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export interface Column<T> {
  id: string;
  header: string;
  sort?: SortKey;
  numeric?: boolean;
  /** Hidden below the md breakpoint. */
  wide?: boolean;
  cell: (row: T) => ReactNode;
}

export interface KeywordRowBase {
  term: string;
  storefront: string;
}

export function KeywordTable<T extends KeywordRowBase>({
  rows,
  columns,
  sort,
  onSort,
  onOpen,
  dense,
}: {
  rows: T[];
  columns: Column<T>[];
  sort: SortKey;
  onSort: (sort: SortKey) => void;
  onOpen: (row: T) => void;
  dense: boolean;
}) {
  return (
    <Table>
      <TableHeader className="sticky top-0 z-10 bg-card">
        <TableRow className="hover:bg-transparent">
          {columns.map((col) => (
            <TableHead
              key={col.id}
              aria-sort={col.sort === sort ? sortDirection(sort) : undefined}
              className={cn('h-9 px-3 text-xs md:px-4 font-medium text-muted-foreground', col.numeric && 'text-right', col.wide && 'hidden md:table-cell')}
            >
              {col.sort ? (
                <button
                  type="button"
                  onClick={() => onSort(col.sort!)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-sm hover:text-foreground',
                    col.sort === sort && 'text-foreground',
                  )}
                >
                  {col.header}
                  <ArrowDown className={cn('size-3', col.sort !== sort && 'invisible')} aria-hidden />
                </button>
              ) : (
                col.header
              )}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow
            key={`${row.term}\u0000${row.storefront}`}
            className="cursor-pointer"
            onClick={() => onOpen(row)}
          >
            {columns.map((col, i) => (
              <TableCell
                key={col.id}
                className={cn('px-3 md:px-4', i === 0 && 'whitespace-normal md:whitespace-nowrap', dense ? 'py-1.5' : 'py-2.5', col.numeric && 'text-right', col.wide && 'hidden md:table-cell')}
              >
                {i === 0 ? (
                  <>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={`${row.term}, ${row.storefront}: open top 200`}
                    className="max-w-full truncate rounded-sm text-left font-medium hover:underline hover:underline-offset-4"
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpen(row);
                    }}
                  >
                    {col.cell(row)}
                  </button>
                  {/* The Store column is hidden below md; the tag keeps rows distinguishable. */}
                  <span className="ml-2 align-middle md:hidden">
                    <StoreTag code={row.storefront} />
                  </span>
                  </>
                ) : (
                  col.cell(row)
                )}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function StoreTag({ code }: { code: string }) {
  return (
    <span className="rounded border px-1.5 py-0.5 text-[11px] font-medium tracking-wide text-muted-foreground">
      {code}
    </span>
  );
}
