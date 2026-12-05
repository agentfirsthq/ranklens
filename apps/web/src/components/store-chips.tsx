import { useState } from 'react';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

export function StoreChip({ code, on, onClick, disabled }: {
  code: string;
  on: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'h-7 rounded-md border px-2.5 text-xs font-medium transition-colors disabled:opacity-50',
        on ? 'border-foreground bg-foreground text-background' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {code}
    </button>
  );
}

// Toggle chips for every known storefront plus a two-letter box that adds a new one, selected.
export function StorePicker({ pool, value, onChange, disabled, label }: {
  pool: string[];
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  label: string;
}) {
  const [draft, setDraft] = useState('');
  const codes = [...new Set([...pool, ...value])].sort();
  const toggle = (code: string) =>
    onChange(value.includes(code) ? value.filter((c) => c !== code) : [...value, code].sort());

  const addDraft = () => {
    const code = draft.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) return;
    if (!value.includes(code)) onChange([...value, code].sort());
    setDraft('');
  };

  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      {codes.map((code) => (
        <StoreChip key={code} code={code} on={value.includes(code)} onClick={() => toggle(code)} disabled={disabled} />
      ))}
      <label className="relative flex h-7 items-center rounded-md border border-dashed text-muted-foreground focus-within:border-ring focus-within:text-foreground">
        <Plus className="pointer-events-none absolute left-1.5 size-3" aria-hidden />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/[^a-z]/gi, '').slice(0, 2).toUpperCase())}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addDraft();
            }
          }}
          onBlur={addDraft}
          disabled={disabled}
          placeholder="US"
          aria-label="Add storefront by country code"
          className="h-full w-12 bg-transparent pr-1.5 pl-5 text-xs font-medium uppercase outline-none placeholder:text-muted-foreground/60"
        />
      </label>
    </div>
  );
}
