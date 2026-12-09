import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import type { Role } from '@/api/types';
import { useSessionStore } from '@/stores/session';
import { HOME } from './nav';

const OPERATIONS: Role[] = ['SUPERADMIN', 'DIRECTOR', 'ADMIN'];
const DIRECTION: Role[] = ['SUPERADMIN', 'DIRECTOR'];

/** Una pantalla que todavía no se construye: apunta al spec que la define. */
const pending = (title: string, spec: string) => ({ title, spec });

const routes: RouteRecordRaw[] = [
  // Sitio público de Adoors (adoors.com.mx): se ve con o sin sesión. El portal del personal entra por /portal.
  { path: '/', name: 'landing', component: () => import('@/views/public/Landing.vue'), meta: { public: true } },

  // El portal va ANTES que el de acceso: ambos layouts cuelgan de '/', y si el de acceso fuera primero, una ruta
  // sin hijo mostraría su tarjeta vacía en vez de mandar a cada rol a su inicio.
  {
    path: '/',
    component: () => import('@/layouts/PortalLayout.vue'),
    children: [
      // Entrada del portal (la usan la app instalada y "Acceso del personal"): cada rol va a su inicio
      // El destino lo decide el guard (no un `redirect` de la ruta): así, sin sesión, el login no recibe un `next`
      // de otro rol y, con sesión, cada uno cae en SU inicio sin avisos de "no tienes acceso".
      { path: 'portal', name: 'home', component: { render: () => null } },

      // Detalle de una orden como página: es lo que se abre en celular en lugar del modal. El permiso de
      // cada orden lo valida el backend (lo ajeno responde 404); aquí solo quien opera o vende.
      { path: 'orders/:id', name: 'order-detail', component: () => import('@/views/orders/OrderDetailView.vue'), meta: { roles: [...OPERATIONS, 'SELLER'] } },

      // Dirección y Superadmin (el administrador operativo no entra a finanzas globales)
      { path: 'director/finance', component: () => import('@/views/director/Finance.vue'), meta: { roles: DIRECTION } },
      { path: 'director/sellers', component: () => import('@/views/director/Sellers.vue'), meta: { roles: DIRECTION } },
      { path: 'director/sellers/:id', component: () => import('@/views/director/SellerBoard.vue'), meta: { roles: DIRECTION } },
      { path: 'director/installers', component: () => import('@/views/director/Installers.vue'), meta: { roles: DIRECTION } },

      // Administración, Dirección y Superadmin
      { path: 'admin/summary', component: () => import('@/views/admin/Overview.vue'), meta: { roles: OPERATIONS } },
      { path: 'admin/weekly-report', component: () => import('@/views/admin/WeeklyReport.vue'), meta: { roles: OPERATIONS } },
      { path: 'admin/pipeline', component: () => import('@/views/orders/Board.vue'), meta: { roles: OPERATIONS, scope: 'all' } },
      { path: 'admin/clients', component: () => import('@/views/orders/Clients.vue'), meta: { roles: OPERATIONS } },
      { path: 'admin/collections', component: () => import('@/views/admin/Collections.vue'), meta: { roles: OPERATIONS } },
      { path: 'admin/commissions', component: () => import('@/views/shared/Commissions.vue'), meta: { roles: OPERATIONS } },
      { path: 'admin/follow-up', component: () => import('@/views/shared/FollowUp.vue'), meta: { roles: OPERATIONS } },
      { path: 'admin/documents', component: () => import('@/views/shared/Documents.vue'), meta: { roles: OPERATIONS } },
      { path: 'admin/staff', component: () => import('@/views/admin/Staff.vue'), meta: { roles: OPERATIONS } },

      // Trabajo personal de quien opera y también vende
      { path: 'me/board', component: () => import('@/views/orders/Board.vue'), meta: { roles: OPERATIONS, scope: 'mine' } },
      { path: 'me/dashboard', component: () => import('@/views/shared/SellerDashboard.vue'), meta: { roles: OPERATIONS, scope: 'mine' } },

      // Vendedor
      { path: 'seller/dashboard', component: () => import('@/views/shared/SellerDashboard.vue'), meta: { roles: ['SELLER'], scope: 'mine' } },
      { path: 'seller/board', component: () => import('@/views/orders/Board.vue'), meta: { roles: ['SELLER'], scope: 'mine' } },
      { path: 'seller/clients', component: () => import('@/views/orders/Clients.vue'), meta: { roles: ['SELLER'] } },
      { path: 'seller/commissions', component: () => import('@/views/shared/Commissions.vue'), meta: { roles: ['SELLER'] } },
      { path: 'seller/follow-up', component: () => import('@/views/shared/FollowUp.vue'), meta: { roles: ['SELLER'] } },
      { path: 'seller/documents', component: () => import('@/views/shared/Documents.vue'), meta: { roles: ['SELLER'] } },

      // Instalador
      { path: 'installer/agenda', component: () => import('@/views/installer/Agenda.vue'), meta: { roles: ['INSTALLER'] } },
      { path: 'installer/history', component: () => import('@/views/installer/History.vue'), meta: { roles: ['INSTALLER'] } },
      { path: 'installer/documents', component: () => import('@/views/shared/Documents.vue'), meta: { roles: ['INSTALLER'] } },
    ],
  },
  {
    path: '/',
    component: () => import('@/layouts/AuthLayout.vue'),
    meta: { public: true },
    children: [
      { path: 'login', name: 'login', component: () => import('@/views/auth/Login.vue') },
      { path: 'forgot-password', name: 'forgot', component: () => import('@/views/auth/ForgotPassword.vue') },
      { path: 'reset-password', name: 'reset', component: () => import('@/views/auth/ResetPassword.vue') },
    ],
  },
  // Direcciones de Lovable (accesos directos guardados en los celulares)
  { path: '/auth', redirect: '/login' },
  { path: '/admin', redirect: '/portal' },
  { path: '/director', redirect: '/portal' },
  { path: '/vendedor', redirect: '/portal' },
  { path: '/portal-instalador', redirect: '/portal' },
  { path: '/historial-instalador', redirect: '/installer/history' },
  { path: '/catalogos', redirect: '/portal' },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/shared/NotFound.vue'), meta: { public: true } },
];

export const router = createRouter({ history: createWebHistory(), routes });

/**
 * Guards: sesión por cookie (GET /auth/me) y rol por ruta.
 * Si un rol abre una pantalla que no es suya, se le lleva a su inicio con un aviso.
 * (La regla real vive en el backend: esto es comodidad, no seguridad.)
 */
router.beforeEach(async (to) => {
  const session = useSessionStore();
  await session.load();

  // `to.meta` ya trae la meta de la ruta padre mezclada; `matched[i].meta` no (el hijo no la hereda)
  const isPublic = !!to.meta.public;
  if (!session.isAuthenticated) {
    return isPublic ? true : { name: 'login', query: to.fullPath !== '/portal' ? { next: to.fullPath } : {} };
  }
  if (to.name === 'login' || to.name === 'forgot' || to.name === 'home') return HOME[session.role!];

  const roles = to.meta.roles as Role[] | undefined;
  if (roles && !roles.includes(session.role!)) return { path: HOME[session.role!], query: { denied: '1' } };
  return true;
});

/** Solo se permiten rutas internas al volver del login (evita redirecciones abiertas). */
export const safeNext = (next: unknown): string | null =>
  typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : null;
