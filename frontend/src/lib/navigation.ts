import { type TextKey } from '@/lib/i18n';
import {
  History,
  LayoutDashboard,
  LayoutTemplate,
  Plug,
  Settings,
  Users,
  Workflow,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: TextKey;
  icon: LucideIcon;
}

/** Menu sidebar. */
export const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/workflows', label: 'Workflows', icon: Workflow },
  { to: '/runs', label: 'Runs', icon: History },
  { to: '/templates', label: 'Templates', icon: LayoutTemplate },
  { to: '/connections', label: 'Connections', icon: Plug },
  { to: '/team', label: 'Team', icon: Users },
  { to: '/settings', label: 'Settings', icon: Settings },
];
