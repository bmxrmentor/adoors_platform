import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ORDER_STATUS } from '../../constants/orders';

export const COLLECTION_STATUSES = [ORDER_STATUS.ON_ROUTE, ORDER_STATUS.INSTALLED, ORDER_STATUS.TO_COLLECT, ORDER_STATUS.PAID] as const;

export class CollectionsQuery {
  @ApiPropertyOptional({ enum: COLLECTION_STATUSES }) @IsOptional() @IsIn(COLLECTION_STATUSES) status?: ORDER_STATUS;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) q?: string;
}

export class CommissionsQuery {
  @ApiPropertyOptional({ enum: ['IN_PROGRESS', 'PENDING', 'PAID'] }) @IsOptional() @IsEnum(['IN_PROGRESS', 'PENDING', 'PAID']) state?: 'IN_PROGRESS' | 'PENDING' | 'PAID';
  /** Solo Administración. Un vendedor que manda el id de otro recibe 404. */
  @ApiPropertyOptional() @IsOptional() @IsUUID() sellerId?: string;
}
