import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
import { DOCUMENT_CATEGORY } from '../../constants/orders';

const trim = ({ value }) => (typeof value === 'string' ? value.trim() : value);

export class CreateDocumentDto {
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 200) title: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(1000) description?: string;
  @ApiPropertyOptional({ enum: DOCUMENT_CATEGORY }) @IsOptional() @IsEnum(DOCUMENT_CATEGORY) category?: DOCUMENT_CATEGORY;
  @ApiProperty({ description: 'Clave devuelta por POST /files/sign (propósito DOCUMENT)' }) @IsString() @MaxLength(400) fileKey: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(1, 255) fileName: string;
}

export class ListDocumentsQuery {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsEnum(DOCUMENT_CATEGORY) category?: DOCUMENT_CATEGORY;
}

export class CreateQuoteDto {
  @ApiProperty({ description: 'Clave devuelta por POST /files/sign (propósito CLIENT_QUOTE)' }) @IsString() @MaxLength(400) fileKey: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(1, 255) fileName: string;
}

export class ShareQuoteDto {
  @ApiPropertyOptional({ description: 'Días de vigencia (30 por defecto)' }) @IsOptional() @IsInt() @Min(1) @Max(90) days?: number;
}
