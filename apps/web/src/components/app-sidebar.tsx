import { Moon, Settings2, Sun } from 'lucide-react';
import type { AppItem, StatusResponse } from '../../../../shared/api';
import { fmtDay, fmtNum } from '@/lib/format';
import type { Theme } from '@/lib/theme';
import { AppIcon } from '@/components/rank';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  useSidebar,
} from '@/components/ui/sidebar';

function Snapshot({ status }: { status: StatusResponse | null }) {
  if (!status) return null;
  const pct = status.total ? (status.complete / status.total) * 100 : 0;
  const collecting = status.pending > 0;
  return (
    <div className="rounded-md border bg-background px-3 py-2.5 text-xs" aria-live="polite">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 font-medium">
          <span className={collecting ? 'size-1.5 animate-pulse rounded-full bg-warning' : 'size-1.5 rounded-full bg-success'} />
          {status.total === 0 ? 'Waiting for setup' : collecting ? 'Collecting' : 'Snapshot ready'}
        </span>
        <span className="num text-muted-foreground">
          {fmtNum(status.complete)}/{fmtNum(status.total)}
        </span>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-foreground/70" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1.5 text-muted-foreground">
        {status.date ? `${fmtDay(status.date)} · UTC · ${status.rpm} req/min` : 'No snapshot yet'}
      </div>
    </div>
  );
}

export function AppSidebar({
  apps,
  loading,
  selectedId,
  onSelect,
  status,
  theme,
  onToggleTheme,
  onOpenSettings,
}: {
  apps: AppItem[];
  loading: boolean;
  selectedId: string;
  onSelect: (id: string) => void;
  status: StatusResponse | null;
  theme: Theme;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}) {
  const { setOpenMobile } = useSidebar();
  return (
    <Sidebar>
      <SidebarHeader className="h-14 flex-row items-center gap-2 px-4">
        <img src={`${import.meta.env.BASE_URL}logo-mark.svg`} width={24} height={24} alt="" />
        <span className="font-heading text-lg font-semibold tracking-tight">
          rank<span className="text-brand">.</span>
          <span className="font-normal text-muted-foreground">lens</span>
        </span>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Your apps</SidebarGroupLabel>
          <SidebarMenu>
            {loading
              ? Array.from({ length: 3 }, (_, i) => (
                  <SidebarMenuItem key={i}>
                    <SidebarMenuSkeleton showIcon />
                  </SidebarMenuItem>
                ))
              : apps.map((app) => (
                  <SidebarMenuItem key={app.id}>
                    <SidebarMenuButton
                      size="lg"
                      isActive={app.id === selectedId}
                      tooltip={app.name}
                      onClick={() => {
                        onSelect(app.id);
                        setOpenMobile(false);
                      }}
                    >
                      <AppIcon src={app.icon} name={app.name} />
                      <span className="truncate">{app.name}</span>
                    </SidebarMenuButton>
                    <SidebarMenuBadge className="num" title={`${app.keywords} keywords`}>
                      {app.keywords}
                    </SidebarMenuBadge>
                  </SidebarMenuItem>
                ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="gap-2 p-3">
        <Snapshot status={status} />
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={onOpenSettings}>
              <Settings2 /> Settings
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={onToggleTheme}>
              {theme === 'dark' ? <Sun /> : <Moon />}
              {theme === 'dark' ? 'Light theme' : 'Dark theme'}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
