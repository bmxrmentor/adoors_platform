import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { AuthService } from './services/auth.service';
import { AuthController } from './controllers/auth.controller';

@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [AuthService],
  // El conector de Claude (McpModule) reutiliza el login del panel (bcrypt + bloqueo por intentos)
  exports: [AuthService],
})
export class AuthModule {}
