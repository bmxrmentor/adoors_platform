import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from './entities/user.entity';
import { PasswordTokenEntity } from './entities/password_token.entity';
import { UsersService } from './services/users.service';
import { PasswordTokensService } from './services/password-tokens.service';
import { SuperadminBootstrapService } from './services/superadmin-bootstrap.service';
import { UsersController } from './controllers/users.controller';

@Module({
  imports: [TypeOrmModule.forFeature([UserEntity, PasswordTokenEntity])],
  controllers: [UsersController],
  providers: [UsersService, PasswordTokensService, SuperadminBootstrapService],
  exports: [UsersService, PasswordTokensService, TypeOrmModule],
})
export class UsersModule {}
