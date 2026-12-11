import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { CONTACT_MEDIUM, ORDER_STATUS, PROSPECT_CHANNEL, PROSPECT_ORIGIN, REJECTION_REASON, SERVICE_TYPE } from '../../constants/orders';

const trim = ({ value }) => (typeof value === 'string' ? value.trim() : value);
/** numeric(12,2): hasta 9,999,999,999.99 MXN, máximo 2 decimales. */
const MAX_MONEY = 9_999_999_999.99;
const money = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false } as const;
const MSG_MONEY = 'El monto debe ser un número positivo con máximo 2 decimales';

export class NewClientDto {
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 200) businessName: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(30) phone?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(160) email?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(500) address?: string;
}

export class CreateOrderDto {
  @ApiPropertyOptional({ description: 'Cliente existente (propio, si eres vendedor)' }) @IsOptional() @IsUUID() clientId?: string;
  @ApiPropertyOptional({ description: 'O un cliente nuevo, que se crea junto con la orden' })
  @IsOptional() @ValidateNested() @Type(() => NewClientDto) client?: NewClientDto;

  @ApiProperty() @Transform(trim) @IsString() @Length(2, 4000) requiredService: string;
  @ApiPropertyOptional({ enum: SERVICE_TYPE }) @IsOptional() @IsEnum(SERVICE_TYPE) serviceType?: SERVICE_TYPE;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(4000) notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isMerik?: boolean;
  @ApiPropertyOptional({ enum: PROSPECT_CHANNEL, description: 'Canal del prospecto: obligatorio si no es mantenimiento' })
  @IsOptional() @IsEnum(PROSPECT_CHANNEL, { message: 'Canal no válido' }) prospectChannel?: PROSPECT_CHANNEL;

  // Solo Administración (para el vendedor, 403 con el nombre del campo)
  @ApiPropertyOptional() @IsOptional() @IsUUID() sellerId?: string;
  @ApiPropertyOptional({ enum: PROSPECT_ORIGIN }) @IsOptional() @IsEnum(PROSPECT_ORIGIN) prospectOrigin?: PROSPECT_ORIGIN;
  @ApiPropertyOptional() @IsOptional() @IsNumber(money, { message: MSG_MONEY }) @Min(0, { message: MSG_MONEY }) @Max(MAX_MONEY) quotedAmount?: number;
}

/** Todos los campos editables; `forbiddenFields()` decide por rol cuáles se aceptan (403 con el nombre del campo). */
export class UpdateOrderDto {
  // Vendedor (y Administración)
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @Length(2, 4000) requiredService?: string;
  @ApiPropertyOptional({ enum: SERVICE_TYPE }) @IsOptional() @IsEnum(SERVICE_TYPE) serviceType?: SERVICE_TYPE;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(4000) notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isMerik?: boolean;
  @ApiPropertyOptional({ enum: PROSPECT_CHANNEL }) @IsOptional() @IsEnum(PROSPECT_CHANNEL, { message: 'Canal no válido' }) prospectChannel?: PROSPECT_CHANNEL;

  // Instalador (y Administración)
  @ApiPropertyOptional() @IsOptional() @IsDateString() arrivedAt?: string;

  // Solo Administración
  @ApiPropertyOptional() @IsOptional() @IsUUID() sellerId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() installerId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsNumber(money, { message: MSG_MONEY }) @Min(0, { message: MSG_MONEY }) @Max(MAX_MONEY) quotedAmount?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber(money, { message: MSG_MONEY }) @Min(0, { message: MSG_MONEY }) @Max(MAX_MONEY) downPayment?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber(money, { message: MSG_MONEY }) @Min(0, { message: MSG_MONEY }) @Max(MAX_MONEY) sellerCommission?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() commissionPaid?: boolean;
  @ApiPropertyOptional({ enum: PROSPECT_ORIGIN }) @IsOptional() @IsEnum(PROSPECT_ORIGIN) prospectOrigin?: PROSPECT_ORIGIN;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isWarranty?: boolean;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(4000) assignmentNotes?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(4000) installerNotes?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() scheduledAt?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsDateString() quoteSentAt?: string | null;
}

/** "Cotizar" (Administración): PDF + monto + fecha de envío; la orden pasa a Cotización enviada. */
export class SendQuoteDto {
  @ApiProperty({ description: 'Clave de POST /files/sign (propósito ORDER_QUOTE, dueño = la orden)' }) @IsString() @MaxLength(400) quotePdfKey: string;
  @ApiProperty({ description: 'Monto total cotizado (MXN)' }) @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) quotedAmount: number;
  @ApiPropertyOptional({ description: 'Fecha real de envío; por defecto ahora' }) @IsOptional() @IsDateString() quoteSentAt?: string;
}

export class ChangeStageDto {
  @ApiProperty({ enum: ORDER_STATUS }) @IsEnum(ORDER_STATUS) status: ORDER_STATUS;
  @ApiPropertyOptional({ enum: REJECTION_REASON }) @IsOptional() @IsEnum(REJECTION_REASON) rejectionReason?: REJECTION_REASON;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(2000) rejectionNote?: string;
}

/** "Registré contacto". La fecha y quién lo hizo los pone el servidor. */
export class ContactDto {
  @ApiPropertyOptional({ enum: CONTACT_MEDIUM, default: CONTACT_MEDIUM.CALL }) @IsOptional() @IsEnum(CONTACT_MEDIUM, { message: 'Medio no válido' }) medium?: CONTACT_MEDIUM;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(2000) note?: string;
}

export class ListOrdersQuery {
  @IsOptional() @IsEnum(ORDER_STATUS) status?: ORDER_STATUS;
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsUUID() sellerId?: string;
  @IsOptional() @IsUUID() installerId?: string;
  @IsOptional() @IsUUID() clientId?: string;
  @IsOptional() @IsInt() @Min(1) page?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) limit?: number;
}
