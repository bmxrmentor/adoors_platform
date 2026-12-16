import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { UserEntity } from '../users/entities/user.entity';
import { McpController } from './mcp.controller';
import { OAuthController } from './oauth/oauth.controller';
import { ReadonlyDb } from './readonly';

/** Conector de Claude (MCP) de solo lectura: OAuth propio + consultas sobre una conexión read-only. */
@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([UserEntity])],
  controllers: [OAuthController, McpController],
  providers: [{ provide: ReadonlyDb, useFactory: (config: ConfigService) => new ReadonlyDb(config), inject: [ConfigService] }],
})
export class McpModule {}
