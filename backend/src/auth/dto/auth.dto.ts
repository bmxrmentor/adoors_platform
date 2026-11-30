import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';
import { PASSWORD_MESSAGE, PASSWORD_REGEX, normalizeEmail } from '../../utils/identity';

const toEmail = ({ value }) => (typeof value === 'string' ? normalizeEmail(value) : value);

export class LoginDto {
  @ApiProperty({ example: 'director@adoors.mx' })
  @Transform(toEmail)
  @IsEmail({}, { message: 'Correo inválido' })
  email: string;

  @ApiProperty()
  @IsString()
  @MaxLength(72)
  password: string;
}

export class ForgotPasswordDto {
  @ApiProperty()
  @Transform(toEmail)
  @IsEmail({}, { message: 'Correo inválido' })
  email: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  @Length(20, 100)
  token: string;

  @ApiProperty()
  @IsString()
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  password: string;
}
