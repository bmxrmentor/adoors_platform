import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsOptional, IsString, Length, MaxLength, ValidateNested } from 'class-validator';
import { SERVICE_TYPE } from '../../constants/orders';

const trim = ({ value }) => (typeof value === 'string' ? value.trim() : value);

export class MeasurementDto {
  @ApiProperty({ description: 'Texto libre: "3.20", "2 m 50"' }) @IsString() @MaxLength(30) width: string;
  @ApiProperty() @IsString() @MaxLength(30) height: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) equipment?: string;
}

export class UpsertSurveyDto {
  @ApiPropertyOptional({ enum: SERVICE_TYPE, description: 'El vendedor puede cambiar equipo ↔ accesorios dentro del levantamiento' })
  @IsOptional() @IsEnum(SERVICE_TYPE) serviceType?: SERVICE_TYPE;

  @ApiProperty({ description: 'Equipos, o piezas "2 × Control remoto" en venta de accesorios' })
  @IsArray() @ArrayMinSize(1, { message: 'Agrega al menos un equipo o pieza.' }) @ArrayMaxSize(30) @IsString({ each: true }) @Length(1, 160, { each: true })
  equipmentTypes: string[];

  @ApiPropertyOptional() @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => MeasurementDto)
  measurements?: MeasurementDto[];

  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(4000) sellerNotes?: string;

  @ApiPropertyOptional({ description: 'Claves de POST /files/sign (propósito SURVEY_PHOTO)' })
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(400, { each: true })
  photoKeys?: string[];
}
