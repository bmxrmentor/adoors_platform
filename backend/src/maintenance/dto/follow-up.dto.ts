import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { Transform } from 'class-transformer';

export class FollowUpQuery {
  @ApiPropertyOptional({ enum: ['PENDING', 'HISTORY'] }) @IsOptional() @IsIn(['PENDING', 'HISTORY']) tab?: 'PENDING' | 'HISTORY';
  @IsOptional() @IsInt() @Min(1) page?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) limit?: number;
}

export class ContactDto {
  @ApiPropertyOptional() @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MaxLength(1000) note?: string;
}

export class SinceDto {
  /** `YYYY-MM-DD` o `null` para quitar el corte. */
  @ApiPropertyOptional({ example: '2026-06-01', nullable: true })
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha debe ser AAAA-MM-DD' })
  since: string | null;
}
