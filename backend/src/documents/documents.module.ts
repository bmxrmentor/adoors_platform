import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentEntity } from './entities/document.entity';
import { ClientQuoteEntity } from './entities/client_quote.entity';
import { AuditModule } from '../audit/audit.module';
import { DocumentsService } from './documents.service';
import { DocumentsController, PublicQuotesController } from './documents.controller';

@Module({
  imports: [TypeOrmModule.forFeature([DocumentEntity, ClientQuoteEntity]), AuditModule],
  controllers: [DocumentsController, PublicQuotesController],
  providers: [DocumentsService],
})
export class DocumentsModule {}
