import {
  Banknote, CalendarClock, CalendarRange, CalendarDays, ChartColumn, FileText, FolderOpen, HandCoins, HardHat, History, Briefcase, KanbanSquare, Landmark, LayoutDashboard, Settings, TrendingUp, Users,
} from '@lucide/vue';
import type { Component } from 'vue';
import type { Role } from '@/api/types';

/** Globo rojo de pendientes (`stores/navCounts.ts`): lo calcula el servidor, el front solo pinta el número. */
export type NavBadge = 'pipeline' | 'mine';

export interface NavItem {
  to: string;
  label: string;
  icon: Component;
  badge?: NavBadge;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

/**
 * La navegación se define UNA sola vez por rol y la comparten el sidebar de escritorio y el drawer
 * móvil, para que opciones y permisos no se desincronicen. Los grupos son los del sistema anterior.
 * Superadmin, Dirección y Administración también venden: tienen su "Trabajo personal".
 */
const operations = (direction: boolean): NavGroup[] => [
  {
    title: 'Tableros de Control',
    items: [
      { to: '/admin/summary', label: 'Resumen Gerencial', icon: ChartColumn },
      { to: '/admin/weekly-report', label: 'Reporte Semanal', icon: CalendarRange },
      ...(direction
        ? [
            { to: '/director/finance', label: 'Dashboard Financiero Global', icon: Landmark },
            { to: '/director/sellers', label: 'Panel de Vendedores', icon: TrendingUp },
            { to: '/director/installers', label: 'Rendimiento Técnico', icon: HardHat },
          ]
        : []),
    ],
  },
  {
    title: 'Operación Global',
    items: [
      { to: '/admin/pipeline', label: 'Pipeline General', icon: KanbanSquare, badge: 'pipeline' },
      { to: '/admin/clients', label: 'Clientes', icon: Briefcase },
      { to: '/admin/collections', label: 'Cobranza', icon: Banknote },
      { to: '/admin/commissions', label: 'Comisiones', icon: HandCoins },
      { to: '/admin/follow-up', label: 'Seguimiento 6 Meses', icon: CalendarClock },
    ],
  },
  {
    title: 'Trabajo Personal',
    items: [
      { to: '/me/board', label: 'Mi Tablero Comercial', icon: KanbanSquare, badge: 'mine' },
      { to: '/me/dashboard', label: 'Mi Dashboard Personal', icon: LayoutDashboard },
    ],
  },
  {
    title: 'Configuración',
    items: [
      { to: '/admin/staff', label: 'Usuarios / Personal', icon: Users },
      { to: '/admin/documents', label: 'Documentos', icon: FolderOpen },
    ],
  },
];

export const NAV: Record<Role, NavGroup[]> = {
  SUPERADMIN: operations(true),
  DIRECTOR: operations(true),
  ADMIN: operations(false),
  SELLER: [
    {
      title: 'Mi trabajo',
      items: [
        { to: '/seller/dashboard', label: 'Dashboard Personal', icon: LayoutDashboard },
        { to: '/seller/board', label: 'Pipeline Personal', icon: KanbanSquare, badge: 'mine' },
        { to: '/seller/clients', label: 'Mis Clientes', icon: Briefcase },
        { to: '/seller/commissions', label: 'Comisiones y Cobranza', icon: Banknote },
        { to: '/seller/follow-up', label: 'Seguimiento 6 Meses', icon: CalendarClock },
        { to: '/seller/documents', label: 'Documentos', icon: FileText },
      ],
    },
  ],
  INSTALLER: [
    {
      title: 'Mi trabajo',
      items: [
        { to: '/installer/agenda', label: 'Mi Agenda', icon: CalendarDays },
        { to: '/installer/history', label: 'Historial', icon: History },
        { to: '/installer/documents', label: 'Documentos', icon: FileText },
      ],
    },
  ],
};

/** Inicio de cada rol. */
export const HOME: Record<Role, string> = {
  SUPERADMIN: '/director/finance',
  DIRECTOR: '/director/finance',
  ADMIN: '/admin/summary',
  SELLER: '/seller/dashboard',
  INSTALLER: '/installer/agenda',
};

export const ROLE_LABEL: Record<Role, string> = {
  SUPERADMIN: 'Superadministrador',
  DIRECTOR: 'Dirección',
  ADMIN: 'Administración',
  SELLER: 'Vendedor',
  INSTALLER: 'Instalador',
};

export { Settings };
