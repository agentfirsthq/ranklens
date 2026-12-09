import { Moon, Settings2, Sun } from 'lucide-react';
import type { AppItem, StatusResponse } from '../../../../shared/api';
import { cn } from '@/lib/utils';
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
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  useSidebar,
} from '@/components/ui/sidebar';

// 4px grid: 32px rows, 8px inset, labels start at 46px (20px icon box + 10px gap). App names read as content (foreground), utility rows stay muted.
const ROW =
  'h-8 gap-2.5 rounded-md px-2 hover:bg-sidebar-accent hover:text-foreground data-active:bg-card data-active:font-medium data-active:text-foreground data-active:shadow-card dark:data-active:shadow-[inset_0_0_0_1px_var(--border)] [&>svg]:size-4';
const APP_ROW = `${ROW} text-foreground`;
const UTIL_ROW = `${ROW} text-muted-foreground [&>svg]:mx-0.5`;

function Snapshot({ status }: { status: StatusResponse | null }) {
  if (!status) return null;
  const collecting = status.pending > 0;
  return (
    <div className="rounded-lg border bg-card px-3 py-2.5 shadow-card" aria-live="polite">
      <div className="flex items-center gap-2 text-xs leading-4">
        <span className={cn('size-2 rounded-full', collecting ? 'bg-warning' : 'bg-success')} />
        <span className="font-medium">{status.total === 0 ? 'Waiting for setup' : collecting ? 'Collecting' : 'Snapshot ready'}</span>
        <span className="num ml-auto text-muted-foreground">
          {fmtNum(status.complete)}/{fmtNum(status.total)}
        </span>
      </div>
      <div className="mt-1 pl-4 text-2xs leading-4 text-muted-foreground">
        {status.date ? `${fmtDay(status.date)} UTC · ${status.rpm} req/min` : 'No snapshot yet'}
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
      <SidebarHeader className="h-16 flex-row items-center gap-2.5 px-4 py-0">
        <img src={`${import.meta.env.BASE_URL}logo-mark.svg`} width={24} height={24} alt="" className="rounded-sm" />
        <span className="text-[15px] font-semibold tracking-[-0.01em]">
          rank<span className="text-brand">.</span>
          <span className="font-normal text-muted-foreground">lens</span>
        </span>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup className="px-2 py-0">
          <SidebarGroupLabel className="h-7 items-end px-2 pb-1.5 text-2xs font-medium tracking-[0.01em] text-muted-foreground">
            Apps
          </SidebarGroupLabel>
          <SidebarMenu className="gap-0.5">
            {loading
              ? Array.from({ length: 3 }, (_, i) => (
                  <SidebarMenuItem key={i}>
                    <SidebarMenuSkeleton showIcon className="h-8" />
                  </SidebarMenuItem>
                ))
              : apps.map((app) => (
                  <SidebarMenuItem key={app.id}>
                    <SidebarMenuButton
                      className={APP_ROW}
                      isActive={app.id === selectedId}
                      onClick={() => {
                        onSelect(app.id);
                        setOpenMobile(false);
                      }}
                    >
                      <AppIcon src={app.icon} name={app.name} className="size-5" />
                      <span className="min-w-0 flex-1 truncate" title={app.name}>
                        {app.name}
                      </span>
                      <span
                        className="num shrink-0 text-2xs font-normal text-muted-foreground group-data-[collapsible=icon]:hidden"
                        title={`${app.keywords} keywords`}
                      >
                        {app.keywords}
                      </span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="gap-3 px-2 pt-2 pb-3">
        <SidebarMenu className="gap-0.5">
          <SidebarMenuItem>
            <SidebarMenuButton className={UTIL_ROW} onClick={onOpenSettings}>
              <Settings2 /> Settings
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton className={UTIL_ROW} onClick={onToggleTheme}>
              {theme === 'dark' ? <Sun /> : <Moon />}
              {theme === 'dark' ? 'Light theme' : 'Dark theme'}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <Snapshot status={status} />
      </SidebarFooter>
    </Sidebar>
  );
}
