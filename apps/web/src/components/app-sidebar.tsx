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
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  useSidebar,
} from '@/components/ui/sidebar';

const ITEM = 'h-7 px-2 data-[active=true]:font-medium [&>svg]:opacity-75';

function Snapshot({ status }: { status: StatusResponse | null }) {
  if (!status) return null;
  const collecting = status.pending > 0;
  return (
    <div className="border-t px-2 pt-2 text-xs text-muted-foreground" aria-live="polite">
      <div className="flex items-center gap-1.5">
        <span className={cn('size-1.5 rounded-full', collecting ? 'bg-warning' : 'bg-success')} />
        <span className="text-foreground">{status.total === 0 ? 'Waiting for setup' : collecting ? 'Collecting' : 'Snapshot ready'}</span>
        <span className="num ml-auto">
          {fmtNum(status.complete)}/{fmtNum(status.total)}
        </span>
      </div>
      <div className="mt-0.5">{status.date ? `${fmtDay(status.date)} UTC · ${status.rpm} req/min` : 'No snapshot yet'}</div>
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
      <SidebarHeader className="h-11 flex-row items-center gap-2 px-4 py-0">
        <img src={`${import.meta.env.BASE_URL}logo-mark.svg`} width={16} height={16} alt="" />
        <span className="text-[14px] font-semibold">
          rank<span className="text-brand">.</span>
          <span className="font-normal text-muted-foreground">lens</span>
        </span>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup className="px-2 py-0">
          <SidebarGroupLabel className="h-auto px-2 pt-3 pb-1 text-[11px] font-normal text-muted-foreground">Apps</SidebarGroupLabel>
          <SidebarMenu className="gap-px">
            {loading
              ? Array.from({ length: 3 }, (_, i) => (
                  <SidebarMenuItem key={i}>
                    <SidebarMenuSkeleton showIcon className="h-7" />
                  </SidebarMenuItem>
                ))
              : apps.map((app) => (
                  <SidebarMenuItem key={app.id}>
                    <SidebarMenuButton
                      className={ITEM}
                      isActive={app.id === selectedId}
                      onClick={() => {
                        onSelect(app.id);
                        setOpenMobile(false);
                      }}
                    >
                      <AppIcon src={app.icon} name={app.name} />
                      <span className="truncate">{app.name}</span>
                    </SidebarMenuButton>
                    <SidebarMenuBadge className="num top-1! font-normal text-muted-foreground!" title={`${app.keywords} keywords`}>
                      {app.keywords}
                    </SidebarMenuBadge>
                  </SidebarMenuItem>
                ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="gap-2 px-2 pt-0 pb-2.5">
        <SidebarMenu className="gap-px">
          <SidebarMenuItem>
            <SidebarMenuButton className={ITEM} onClick={onOpenSettings}>
              <Settings2 /> Settings
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton className={ITEM} onClick={onToggleTheme}>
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
