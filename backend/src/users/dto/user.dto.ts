import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsEnum, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';
import { ROLES } from '../../constants/roles';
import { USER_STATUS } from '../../constants/users';
import { E164_REGEX, PASSWORD_MESSAGE, PASSWORD_REGEX, normalizeEmail, normalizeName, normalizePhone } from '../../utils/identity';

const toEmail = ({ value }) => (typeof value === 'string' ? normalizeEmail(value) : value);
const toName = ({ value }) => (typeof value === 'string' ? normalizeName(value) : value);
const toPhone = ({ value }) => (typeof value === 'string' ? normalizePhone(value) : value);

export class CreateStaffDto {
  @ApiProperty({ example: 'Marcia Gómez' })
  @Transform(toName)
  @IsString()
  @Length(2, 120, { message: 'El nombre debe tener de 2 a 120 caracteres' })
  fullName: string;

  @ApiProperty({ example: 'marcia@adoors.mx' })
  @Transform(toEmail)
  @IsEmail({}, { message: 'Correo inválido' })
  @MaxLength(160)
  email: string;

  @ApiPropertyOptional({ example: '+526141234567' })
  @IsOptional()
  @Transform(toPhone)
  @Matches(E164_REGEX, { message: 'Teléfono inválido. Incluye la lada del país, por ejemplo +52' })
  phone?: string;

  @ApiProperty({ enum: ROLES })
  @IsEnum(ROLES)
  role: ROLES;

  @ApiPropertyOptional({ description: 'Contraseña inicial fijada por Administración. Sin ella se manda la invitación por correo.' })
  @IsOptional()
  @IsString()
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  password?: string;
}

export class UpdateStaffDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(toName)
  @IsString()
  @Length(2, 120)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(toPhone)
  @Matches(E164_REGEX, { message: 'Teléfono inválido. Incluye la lada del país, por ejemplo +52' })
  phone?: string;

  @ApiPropertyOptional({ enum: ROLES })
  @IsOptional()
  @IsEnum(ROLES)
  role?: ROLES;

  @ApiPropertyOptional({ enum: USER_STATUS })
  @IsOptional()
  @IsEnum(USER_STATUS)
  status?: USER_STATUS;

  @ApiPropertyOptional({ description: 'Contraseña nueva fijada por Administración: cierra sus sesiones y quita el bloqueo.' })
  @IsOptional()
  @IsString()
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  password?: string;
}

export class UpdateMeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(toName)
  @IsString()
  @Length(2, 120)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(toPhone)
  @Matches(E164_REGEX, { message: 'Teléfono inválido. Incluye la lada del país, por ejemplo +52' })
  phone?: string;
}

export class ListUsersQuery {
  @IsOptional() @IsEnum(ROLES) role?: ROLES;
  @IsOptional() @IsEnum(USER_STATUS) status?: USER_STATUS;
  @IsOptional() @IsString() @MaxLength(80) search?: string;
  /** `true`: solo los eliminados (para restaurarlos). Por omisión no aparecen. */
  // Se lee `obj[key]` (el texto original): con enableImplicitConversion `value` ya llega convertido y "false" sería true
  @IsOptional() @Transform(({ obj, key }) => obj[key] === 'true' || obj[key] === true) @IsBoolean() deleted?: boolean;
  @IsOptional() @IsInt() @Min(1) page?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) limit?: number;
}
