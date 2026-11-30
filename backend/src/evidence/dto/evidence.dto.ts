import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }) => (typeof value === 'string' ? value.trim() : value);

export class CreateEvidenceDto {
  @ApiProperty({ description: 'Fotos de evidencia (obligatorias). Claves de POST /files/sign con propósito EVIDENCE_PHOTO' })
  @IsArray() @ArrayMinSize(1, { message: 'Agrega al menos una foto de evidencia.' }) @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(400, { each: true })
  photoKeys: string[];

  @ApiPropertyOptional({ description: 'Fotos de antes (opcionales)' })
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(400, { each: true })
  beforePhotoKeys?: string[];

  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(2000) closingComments?: string;
}
