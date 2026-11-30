import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, Max, Min } from 'class-validator';

const MSG = 'Captura costos válidos';
const money = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false } as const;

/** Costos de una orden: ≥ 0, 2 decimales, números finitos. Se reemplazan los tres a la vez. */
export class UpsertCostsDto {
  @ApiProperty() @IsNumber(money, { message: MSG }) @Min(0, { message: MSG }) @Max(9_999_999_999.99, { message: MSG }) materials: number;
  @ApiProperty() @IsNumber(money, { message: MSG }) @Min(0, { message: MSG }) @Max(9_999_999_999.99, { message: MSG }) labor: number;
  /** Costo de comisión de la orden; NO es la comisión pactada del vendedor (`orders.sellerCommission`). */
  @ApiProperty() @IsNumber(money, { message: MSG }) @Min(0, { message: MSG }) @Max(9_999_999_999.99, { message: MSG }) commission: number;
}
