import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { SortKey } from '@/lib/prefs';
import { sortDirection } from '@/lib/ranks';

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
  const cellBase = (col: Column<T>, i: number) =>
    cn('px-3 first:pl-4 last:pr-4', col.numeric && 'text-right', col.wide && 'hidden md:table-cell', i === 0 && 'w-full');
  return (
    <table className="w-full border-separate border-spacing-0 whitespace-nowrap">
      <thead className="sticky top-0 z-10 bg-card">
        <tr>
          {columns.map((col, i) => (
            <th
              key={col.id}
              aria-sort={col.sort === sort ? sortDirection(sort) : undefined}
              className={cn(cellBase(col, i), 'h-9 border-b text-left text-xs font-medium text-muted-foreground', col.numeric && 'text-right')}
            >
              {col.sort ? (
                <button
                  type="button"
                  onClick={() => onSort(col.sort!)}
                  className={cn('hover:text-foreground', col.sort === sort && 'text-foreground')}
                >
                  {col.header}
                  {col.sort === sort ? ' ↓' : null}
                </button>
              ) : (
                col.header
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={`${row.term}\u0000${row.storefront}`}
            className="cursor-pointer hover:bg-muted [&:last-child>td]:border-b-0"
            onClick={() => onOpen(row)}
          >
            {columns.map((col, i) => (
              <td key={col.id} className={cn(cellBase(col, i), 'border-b', dense ? 'h-7' : 'h-8')}>
                {i === 0 ? (
                  <span className="flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      aria-label={`${row.term}, ${row.storefront}: open top 200`}
                      className="min-w-0 truncate text-left font-medium"
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpen(row);
                      }}
                    >
                      {col.cell(row)}
                    </button>
                    {/* The Store column is hidden below md; the tag keeps rows distinguishable. */}
                    <span className="md:hidden">
                      <StoreTag code={row.storefront} />
                    </span>
                  </span>
                ) : (
                  col.cell(row)
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function StoreTag({ code }: { code: string }) {
  return <span className="rounded bg-chip px-1.5 py-px text-[11px] font-medium text-muted-foreground">{code}</span>;
}
