import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PAYMENT_METHOD, PAYMENT_REPORT_STATUS } from '../../constants/orders';

const trim = ({ value }) => (typeof value === 'string' ? value.trim() : value);
const MSG_AMOUNT = 'El monto debe ser mayor a 0, con máximo 2 decimales';

export class CreatePaymentReportDto {
  @ApiProperty() @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false }, { message: MSG_AMOUNT }) @Min(0.01, { message: MSG_AMOUNT }) @Max(9_999_999_999.99) amount: number;
  @ApiPropertyOptional({ enum: PAYMENT_METHOD }) @IsOptional() @IsEnum(PAYMENT_METHOD) method?: PAYMENT_METHOD;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(1000) note?: string;
  @ApiPropertyOptional({ description: 'Clave devuelta por POST /files/sign (propósito PAYMENT_RECEIPT)' }) @IsOptional() @IsString() @MaxLength(400) receiptKey?: string;
}

export class ReviewPaymentReportDto {
  @ApiProperty({ enum: ['CONFIRM', 'REJECT'] }) @IsIn(['CONFIRM', 'REJECT']) action: 'CONFIRM' | 'REJECT';
  @ApiPropertyOptional({ description: 'Obligatorio al rechazar' }) @IsOptional() @Transform(trim) @IsString() @MaxLength(1000) reason?: string;
}

export class ListPaymentReportsQuery {
  @IsOptional() @IsIn([...Object.values(PAYMENT_REPORT_STATUS), 'ALL']) status?: PAYMENT_REPORT_STATUS | 'ALL';
}
