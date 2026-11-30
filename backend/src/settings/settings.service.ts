import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppSettingEntity } from './entities/app_setting.entity';

/** Claves conocidas y su valor inicial (si no hay fila, se usa el default). */
export const SETTING_DEFAULTS = {
  /** Meta mensual de ventas (MXN). En la plataforma anterior estaba fija en el código: $50,000. */
  monthlySalesGoal: 50000,
} as const;
export type SettingKey = keyof typeof SETTING_DEFAULTS;

/** Claves de texto opcionales (sin valor por omisión: `null` = no configurado). */
export type TextSettingKey = 'followUpSince';

@Injectable()
export class SettingsService {
  constructor(@InjectRepository(AppSettingEntity) private readonly repo: Repository<AppSettingEntity>) {}

  async getNumber(key: SettingKey): Promise<number> {
    const row = await this.repo.findOne({ where: { key } });
    const value = Number(row?.value);
    return row && Number.isFinite(value) ? value : SETTING_DEFAULTS[key];
  }

  async setNumber(key: SettingKey, value: number): Promise<number> {
    const row = await this.repo.findOne({ where: { key } });
    await this.repo.save(row ? { ...row, value } : this.repo.create({ key, value }));
    return value;
  }

  async getText(key: TextSettingKey): Promise<string | null> {
    const row = await this.repo.findOne({ where: { key } });
    return typeof row?.value === 'string' && row.value ? row.value : null;
  }

  /** `null` borra el valor (vuelve a "no configurado"). */
  async setText(key: TextSettingKey, value: string | null): Promise<string | null> {
    const row = await this.repo.findOne({ where: { key } });
    if (value === null) {
      if (row) await this.repo.remove(row);
      return null;
    }
    await this.repo.save(row ? { ...row, value } : this.repo.create({ key, value }));
    return value;
  }
}
