import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { UserEntity } from '../entities/user.entity';
import { ROLES } from '../../constants/roles';
import { BCRYPT_COST } from '../../constants/users';
import { normalizeEmail, normalizeName } from '../../utils/identity';

/**
 * Crea al primer SUPERADMIN la primera vez que arranca el server
 * (SUPERADMIN_FULL_NAME / SUPERADMIN_EMAIL / SUPERADMIN_PASSWORD). No hace nada si ya hay un SUPERADMIN.
 * Si ya existe un usuario con ese correo (p. ej. migrado de Lovable) NO le toca el rol ni la contraseña:
 * un arranque nunca debe pisar una cuenta existente.
 */
@Injectable()
export class SuperadminBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SuperadminBootstrapService.name);

  constructor(
    @InjectRepository(UserEntity) private readonly userRepo: Repository<UserEntity>,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap() {
    const fullName = normalizeName(this.config.get<string>('SUPERADMIN_FULL_NAME') ?? '');
    const email = normalizeEmail(this.config.get<string>('SUPERADMIN_EMAIL') ?? '');
    const password = this.config.get<string>('SUPERADMIN_PASSWORD');
    if (!fullName || !email || !password) return;
    if (await this.userRepo.exist({ where: { role: ROLES.SUPERADMIN } })) return;
    if (await this.userRepo.exist({ where: { email } })) {
      this.logger.warn(`Ya existe ${email} y no es SUPERADMIN: no se modifica. Cámbiale el rol desde Personal o con la migración.`);
      return;
    }
    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    await this.userRepo.save(this.userRepo.create({ fullName, email, role: ROLES.SUPERADMIN, passwordHash }));
    this.logger.log(`Superadmin ${email} listo`);
  }
}
