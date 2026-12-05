import type { ReactNode } from 'react';
import type { StatusResponse } from '../../../../shared/api';
import type { Density, Preferences } from '@/lib/prefs';
import type { Theme } from '@/lib/theme';
import { StoreChip } from '@/components/store-chips';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <div className="text-sm font-medium">{label}</div>
        {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
      </div>
      {children}
    </div>
  );
}

function Choice<T extends string>({ value, options, onChange, label }: {
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      aria-label={label}
      value={value}
      onValueChange={(next) => next && onChange(next as T)}
    >
      {options.map(([v, text]) => (
        <ToggleGroupItem
          key={v}
          value={v}
          className="px-3 data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:text-background data-[state=on]:hover:bg-foreground/90 data-[state=on]:hover:text-background"
        >
          {text}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function SettingsSheet({
  open,
  onOpenChange,
  theme,
  onTheme,
  prefs,
  onPrefs,
  storefronts,
  enabledStores,
  onToggleStore,
  status,
  onReset,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  theme: Theme;
  onTheme: (theme: Theme) => void;
  prefs: Preferences;
  onPrefs: (prefs: Preferences) => void;
  storefronts: string[];
  enabledStores: string[];
  onToggleStore: (code: string) => void;
  status: StatusResponse | null;
  onReset: () => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0 overflow-y-auto">
        <SheetHeader className="border-b">
          <SheetTitle>Settings</SheetTitle>
          <SheetDescription>Display preferences are saved in this browser.</SheetDescription>
        </SheetHeader>
        <div className="px-[18px] pb-6">
          <h3 className="pt-4 text-xs text-muted-foreground">Display</h3>
          <Row label="Theme">
            <Choice label="Theme" value={theme} onChange={onTheme} options={[['light', 'Light'], ['dark', 'Dark']]} />
          </Row>
          <Row label="Row density" hint="Compact fits more keywords on screen.">
            <Choice<Density>
              label="Row density"
              value={prefs.density}
              onChange={(density) => onPrefs({ ...prefs, density })}
              options={[['comfortable', 'Comfortable'], ['compact', 'Compact']]}
            />
          </Row>

          <Separator className="my-3" />
          <div className="flex items-baseline justify-between">
            <h3 className="text-xs text-muted-foreground">Storefronts</h3>
            <span className="text-xs text-muted-foreground">
              {enabledStores.length} of {storefronts.length} shown
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 py-3">
            {storefronts.map((code) => (
              <StoreChip key={code} code={code} on={enabledStores.includes(code)} onClick={() => onToggleStore(code)} />
            ))}
          </div>
          {enabledStores.length < storefronts.length ? (
            <Button variant="outline" size="sm" onClick={() => onPrefs({ ...prefs, stores: [] })}>
              Show all storefronts
            </Button>
          ) : null}

          <Separator className="my-3" />
          <h3 className="text-xs text-muted-foreground">Collection</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Set by the Worker’s <code>RPM</code> and <code>RETENTION_DAYS</code> vars in <code>wrangler.jsonc</code>.
          </p>
          <Row label="Requests per minute">
            <span className="num text-sm">{status?.rpm ?? '—'}</span>
          </Row>
          <Row label="Retention" hint="Daily for 90 days, then Mondays only.">
            <span className="num text-sm">{status ? `${status.retentionDays} days` : '—'}</span>
          </Row>
          <Row label="Agent access" hint="JSON-RPC for MCP clients.">
            <code className="text-sm">POST /mcp</code>
          </Row>

          <Separator className="my-3" />
          <Row label="Reset preferences" hint="Theme, density and storefronts.">
            <Button variant="outline" size="sm" onClick={onReset}>
              Reset
            </Button>
          </Row>
        </div>
      </SheetContent>
    </Sheet>
  );
}
