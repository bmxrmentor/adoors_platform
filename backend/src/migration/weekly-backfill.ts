import { EntityManager, In } from 'typeorm';
import { OrderEntity } from '../orders/entities/order.entity';
import { ProspectContactEntity } from '../orders/entities/prospect_contact.entity';
import { UserEntity } from '../users/entities/user.entity';
import { LegacyExport } from './legacy';
import { channelOf, Collector, mapProspectContacts, Warn } from './mappers';

export interface WeeklyBackfillReport {
  channels: number;
  lastContacts: number;
  contacts: number;
  skippedContacts: number;
  warnings: Warn[];
}

/**
 * Trae del `export.json` del corte lo del Reporte Semanal a una base YA migrada (`pnpm migrate:weekly`): el corte del
 * 2026-12-03 corrió con el código anterior a estas columnas. Es idempotente y nunca pisa lo capturado en la plataforma
 * nueva: solo llena canal y último contacto donde están vacíos, y agrega los contactos que aún no existen (por id).
 */
export const backfillWeekly = async (m: EntityManager, src: LegacyExport): Promise<WeeklyBackfillReport> => {
  const c = new Collector();
  const orders = await m.getRepository(OrderEntity).find({ where: { id: In(src.ordenes.map((o) => o.id)) } });
  const byId = new Map(orders.map((o) => [o.id, o]));
  let channels = 0;
  let lastContacts = 0;

  for (const o of src.ordenes) {
    const current = byId.get(o.id);
    if (!current) continue;
    const patch: Partial<OrderEntity> = {};
    const channel = channelOf(o, c);
    if (!current.prospectChannel && channel) { patch.prospectChannel = channel; channels++; }
    if (!current.lastContactAt && o.ultimo_contacto) { patch.lastContactAt = new Date(o.ultimo_contacto); lastContacts++; }
    // `update` no toca `updatedAt` de otra forma que la de TypeORM; se conserva la fecha original
    if (Object.keys(patch).length) await m.getRepository(OrderEntity).update({ id: o.id }, { ...patch, updatedAt: current.updatedAt });
  }

  const userIds = new Set((await m.getRepository(UserEntity).find({ select: { id: true } })).map((u) => u.id));
  const rows = mapProspectContacts(src, new Set(byId.keys()), userIds, c);
  const existing = new Set(
    rows.length ? (await m.getRepository(ProspectContactEntity).find({ select: { id: true }, where: { id: In(rows.map((r) => r.id)) } })).map((r) => r.id) : [],
  );
  const fresh = rows.filter((r) => !existing.has(r.id));
  if (fresh.length) await m.getRepository(ProspectContactEntity).insert(fresh as never);

  // El último contacto real es el más reciente entre el de la orden y sus contactos migrados
  for (const r of fresh) {
    const o = await m.getRepository(OrderEntity).findOne({ where: { id: r.order.id } });
    if (o && (!o.lastContactAt || o.lastContactAt < r.createdAt)) await m.getRepository(OrderEntity).update({ id: o.id }, { lastContactAt: r.createdAt, updatedAt: o.updatedAt });
  }

  return { channels, lastContacts, contacts: fresh.length, skippedContacts: rows.length - fresh.length, warnings: c.warnings };
};
