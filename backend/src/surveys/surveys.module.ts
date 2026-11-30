import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SurveyEntity } from './entities/survey.entity';
import { AuditModule } from '../audit/audit.module';
import { SurveysService } from './surveys.service';
import { SurveysController } from './surveys.controller';

@Module({
  imports: [TypeOrmModule.forFeature([SurveyEntity]), AuditModule],
  controllers: [SurveysController],
  providers: [SurveysService],
})
export class SurveysModule {}
