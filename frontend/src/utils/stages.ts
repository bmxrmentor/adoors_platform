import { Ban, Check, CircleCheck, Clock, FileText, Receipt, RefreshCw, Truck, UserPlus, Wrench } from '@lucide/vue';
import type { Component } from 'vue';

/** Etapas de la orden (mismo enum que el backend: `ORDER_STATUS`). */
export type StageKey =
  | 'NEW_CONTACT'
  | 'WAITING_QUOTE'
  | 'QUOTE_SENT'
  | 'APPROVED'
  | 'ON_ROUTE'
  | 'INSTALLED'
  | 'TO_COLLECT'
  | 'PAID'
  | 'CANCELLED'
  | 'REJECTED';

export interface StageMeta {
  label: string;
  icon: Component;
  /** Fondo y texto. El color de etapa es el mismo en el Kanban y en las listas de todos los portales */
  classes: string;
}

/**
 * Etiquetas e identidad visual de cada etapa. "Cotización rechazada / Recuperar" va en índigo suave
 * para no confundirse con las alertas rojas ni con los cierres verdes.
 */
export const STAGES: Record<StageKey, StageMeta> = {
  NEW_CONTACT: { label: 'Nuevo contacto', icon: UserPlus, classes: 'bg-steel text-foreground' },
  WAITING_QUOTE: { label: 'Esperando cotización', icon: Clock, classes: 'bg-primary text-primary-foreground' },
  QUOTE_SENT: { label: 'Cotización enviada', icon: FileText, classes: 'bg-whatsapp text-foreground' },
  APPROVED: { label: 'Aprobada', icon: CircleCheck, classes: 'bg-steel text-foreground' },
  ON_ROUTE: { label: 'En ruta / proceso', icon: Truck, classes: 'bg-primary text-primary-foreground' },
  INSTALLED: { label: 'Instalado', icon: Wrench, classes: 'bg-whatsapp text-foreground' },
  TO_COLLECT: { label: 'Por cobrar', icon: Receipt, classes: 'bg-whatsapp text-foreground' },
  PAID: { label: 'Pagado', icon: Check, classes: 'bg-stage-complete text-foreground' },
  CANCELLED: { label: 'Cancelada', icon: Ban, classes: 'bg-destructive text-destructive-foreground' },
  REJECTED: { label: 'Cotización rechazada / Recuperar', icon: RefreshCw, classes: 'bg-rechazada-soft text-rechazada-ink ring-1 ring-rechazada-ink/20' },
};

/** Orden de las columnas del Kanban (rechazada al final del flujo). */
export const PIPELINE_ORDER: StageKey[] = [
  'NEW_CONTACT',
  'WAITING_QUOTE',
  'QUOTE_SENT',
  'APPROVED',
  'ON_ROUTE',
  'INSTALLED',
  'TO_COLLECT',
  'PAID',
  'REJECTED',
];


const ALL_STAGES = Object.keys(STAGES) as StageKey[];
const SELLER_STAGES: StageKey[] = ['NEW_CONTACT', 'WAITING_QUOTE', 'QUOTE_SENT', 'REJECTED'];

/**
 * A qué etapas se ofrece mover una orden. Es comodidad de la interfaz (no ofrecer lo que se va a rechazar):
 * la matriz real vive en el backend (`orders/utils/order-transitions.ts`) y manda siempre.
 */
export const moveTargetsFor = (role: string | null | undefined, from: StageKey): StageKey[] => {
  if (role === 'SUPERADMIN' || role === 'DIRECTOR' || role === 'ADMIN') return ALL_STAGES.filter((s) => s !== from);
  if (role === 'SELLER') return SELLER_STAGES.includes(from) ? SELLER_STAGES.filter((s) => s !== from) : [];
  return [];
};
