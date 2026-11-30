import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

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
