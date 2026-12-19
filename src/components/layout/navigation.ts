import {
  BookOpen,
  Bot,
  ClipboardList,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  Plug,
  Settings,
  ShieldCheck,
  Sun,
  Workflow,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  keywords?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const navGroups: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { to: '/', label: 'Command Center', icon: LayoutDashboard, keywords: 'dashboard home overview briefing' },
      { to: '/briefing', label: 'Daily Briefing', icon: Sun, keywords: 'daily weekly summary report' },
    ],
  },
  {
    label: 'Work',
    items: [
      { to: '/projects', label: 'Projects', icon: FolderKanban, keywords: 'portfolio workspace repository' },
      { to: '/agents', label: 'Agent Hub', icon: Bot, keywords: 'agents presence heartbeat roles' },
      { to: '/manager', label: 'Manager Hub', icon: ClipboardList, keywords: 'manager plans dispatch blockers' },
      { to: '/inbox', label: 'Inbox', icon: Inbox, keywords: 'messages rooms handoffs blockers notifications' },
    ],
  },
  {
    label: 'Control',
    items: [
      { to: '/approvals', label: 'Approval Center', icon: ShieldCheck, keywords: 'approve reject decisions risk' },
      { to: '/workflows', label: 'Workflow Studio', icon: Workflow, keywords: 'n8n automation runs webhook' },
      { to: '/integrations', label: 'Integration Hub', icon: Plug, keywords: 'github google social hosting' },
    ],
  },
  {
    label: 'Reference',
    items: [
      { to: '/knowledge', label: 'Knowledge Center', icon: BookOpen, keywords: 'documents notes decisions evidence' },
      { to: '/settings', label: 'Settings', icon: Settings, keywords: 'profile theme json import backups' },
    ],
  },
];

export function findNavItem(pathname: string): NavItem | undefined {
  if (pathname === '/') return navGroups[0].items[0];
  if (pathname.startsWith('/projects')) return navGroups[1].items[0];
  if (pathname.startsWith('/agents')) return navGroups[1].items[1];
  if (pathname.startsWith('/manager')) return navGroups[1].items[2];
  if (pathname.startsWith('/inbox')) return navGroups[1].items[3];
  if (pathname.startsWith('/approvals')) return navGroups[2].items[0];
  if (pathname.startsWith('/workflows')) return navGroups[2].items[1];
  if (pathname.startsWith('/integrations')) return navGroups[2].items[2];
  if (pathname.startsWith('/knowledge')) return navGroups[3].items[0];
  if (pathname.startsWith('/settings')) return navGroups[3].items[1];
  if (pathname.startsWith('/briefing')) return navGroups[0].items[1];
  return undefined;
}
