import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { FILE_PURPOSES, FilePurpose } from '../utils/file-rules';

export class SignUploadDto {
  @ApiProperty({ enum: FILE_PURPOSES }) @IsIn(FILE_PURPOSES) purpose: FilePurpose;
  @ApiProperty({ description: 'Orden (abonos), usuario (documentos) o cliente (cotizaciones)' }) @IsUUID() ownerId: string;
  @ApiProperty({ description: 'application/pdf, image/jpeg, image/png o image/webp' }) @IsString() @MaxLength(100) mime: string;
  @ApiPropertyOptional({ description: 'Solo documentos: CATALOGS permite hasta 50 MB' }) @IsOptional() @IsString() @MaxLength(20) category?: string;
}

export class FileUrlQuery {
  @ApiProperty() @IsString() @MaxLength(400) key: string;
}
