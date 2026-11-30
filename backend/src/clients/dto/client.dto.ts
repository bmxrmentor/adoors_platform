import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min } from 'class-validator';

const trim = ({ value }) => (typeof value === 'string' ? value.trim() : value);

export class CreateClientDto {
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 200, { message: 'El nombre debe tener de 2 a 200 caracteres' }) businessName: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(30) phone?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(160) email?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(500) address?: string;
  /** Solo Administración: a qué vendedor se asigna. */
  @ApiPropertyOptional() @IsOptional() @IsUUID() sellerId?: string;
}

export class UpdateClientDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @Length(2, 200) businessName?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(30) phone?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(160) email?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(500) address?: string;
  /** Solo Administración. */
  @ApiPropertyOptional() @IsOptional() @IsUUID() sellerId?: string;
}

export class ListClientsQuery {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsUUID() sellerId?: string;
  @IsOptional() @IsInt() @Min(1) page?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) limit?: number;
}
