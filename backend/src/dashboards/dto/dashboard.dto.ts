import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

const UUID_OR_NONE = /^(none|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export class OverviewQuery {
  @ApiPropertyOptional({ example: '2026-11-01' })
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha inicial debe ser AAAA-MM-DD' }) from?: string;

  @ApiPropertyOptional({ example: '2026-11-30' })
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha final debe ser AAAA-MM-DD' }) to?: string;
}

export class UpdateGoalDto {
  @ApiPropertyOptional({ description: 'Meta mensual de ventas en MXN' })
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false }) @Min(0) @Max(999_999_999) monthlySalesGoal: number;
}

export class WeeklyQuery {
  @ApiPropertyOptional({ example: '2026-11-25', description: 'Cualquier día de la semana (por omisión, hoy)' })
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La semana debe ser una fecha AAAA-MM-DD' }) week?: string;

  @ApiPropertyOptional({ description: 'Un vendedor, o "none" para las órdenes sin vendedor' })
  @IsOptional() @IsString() @Matches(UUID_OR_NONE, { message: 'Vendedor no válido' }) sellerId?: string;
}
