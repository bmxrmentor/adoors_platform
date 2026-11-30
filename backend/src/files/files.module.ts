import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrderEntity } from '../orders/entities/order.entity';
import { FILE_STORAGE } from './file-storage';
import { LocalStorage } from './local.storage';
import { S3Storage } from './s3.storage';
import { FilesService } from './files.service';
import { FilesController, LocalFilesController } from './files.controller';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([OrderEntity])],
  controllers: [FilesController, LocalFilesController],
  providers: [
    {
      provide: FILE_STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        config.get('FILE_DRIVER') === 's3'
          ? new S3Storage({
              region: config.get('AWS_REGION'),
              bucket: config.get('AWS_S3_BUCKET'),
              accessKeyId: config.get('AWS_ACCESS_KEY_ID'),
              secretAccessKey: config.get('AWS_SECRET_ACCESS_KEY'),
            })
          : new LocalStorage(config.get('LOCAL_UPLOADS_DIR') ?? 'uploads', config.get('JWT_SECRET')),
    },
    FilesService,
  ],
  exports: [FILE_STORAGE, FilesService],
})
export class FilesModule {}
