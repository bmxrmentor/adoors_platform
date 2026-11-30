import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { ClientEntity } from './entities/client.entity';
import { UserEntity } from '../users/entities/user.entity';
import { isOperations, ROLES } from '../constants/roles';
import { USER_STATUS } from '../constants/users';
import { CreateClientDto, ListClientsQuery, UpdateClientDto } from './dto/client.dto';
import { Actor } from '../users/services/users.service';

const isAdmin = isOperations;

const view = (c: ClientEntity) => ({
  id: c.id,
  businessName: c.businessName,
  phone: c.phone ?? null,
  email: c.email ?? null,
  address: c.address ?? null,
  seller: c.seller ? { id: c.seller.id, fullName: c.seller.fullName } : null,
  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
});

@Injectable()
export class ClientsService {
  constructor(
    @InjectRepository(ClientEntity) private readonly repo: Repository<ClientEntity>,
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
  ) {}

  async list(query: ListClientsQuery, actor: Actor) {
    const qb = this.repo.createQueryBuilder('c').leftJoinAndSelect('c.seller', 's');
    if (!isAdmin(actor.role)) qb.andWhere('s.id = :me', { me: actor.id });
    else if (query.sellerId) qb.andWhere('s.id = :sid', { sid: query.sellerId });
    if (query.q?.trim()) {
      const term = `%${query.q.trim().toLowerCase()}%`;
      qb.andWhere(
        new Brackets((w) =>
          w
            .where('LOWER(c.businessName) LIKE :term', { term })
            .orWhere('LOWER(c.phone) LIKE :term', { term })
            .orWhere('LOWER(c.email) LIKE :term', { term })
            .orWhere('LOWER(c.address) LIKE :term', { term }),
        ),
      );
    }
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const [items, total] = await qb.orderBy('c.businessName', 'ASC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items: items.map(view), total, page, limit };
  }

  /** Solo lo propio: un cliente ajeno es 404 (no 403). */
  private async findScoped(id: string, actor: Actor) {
    const client = await this.repo.findOne({ where: { id }, relations: { seller: true } });
    if (!client || (!isAdmin(actor.role) && client.seller?.id !== actor.id)) throw new NotFoundException('Cliente no encontrado');
    return client;
  }

  async get(id: string, actor: Actor) {
    return view(await this.findScoped(id, actor));
  }

  private async sellerRef(id: string | undefined) {
    if (!id) return null;
    const user = await this.users.findOne({ where: { id, status: USER_STATUS.ACTIVE } });
    if (!user || user.role === ROLES.INSTALLER) throw new NotFoundException('Vendedor no encontrado');
    return user;
  }

  async create(dto: CreateClientDto, actor: Actor) {
    if (dto.sellerId && !isAdmin(actor.role)) throw new ForbiddenException('No puedes modificar el campo "sellerId"');
    const seller = isAdmin(actor.role) ? await this.sellerRef(dto.sellerId) : ({ id: actor.id } as UserEntity);
    const saved = await this.repo.save(
      this.repo.create({
        businessName: dto.businessName,
        phone: dto.phone || null,
        email: dto.email || null,
        address: dto.address || null,
        seller,
      }),
    );
    return this.get(saved.id, actor);
  }

  async update(id: string, dto: UpdateClientDto, actor: Actor) {
    const client = await this.findScoped(id, actor);
    if (dto.sellerId !== undefined && !isAdmin(actor.role)) throw new ForbiddenException('No puedes modificar el campo "sellerId"');
    if (dto.businessName !== undefined) client.businessName = dto.businessName;
    if (dto.phone !== undefined) client.phone = dto.phone || null;
    if (dto.email !== undefined) client.email = dto.email || null;
    if (dto.address !== undefined) client.address = dto.address || null;
    if (dto.sellerId !== undefined) client.seller = await this.sellerRef(dto.sellerId);
    await this.repo.save(client);
    return this.get(id, actor);
  }
}
