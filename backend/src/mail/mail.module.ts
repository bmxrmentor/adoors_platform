import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MAILER } from './mailer';
import { ConsoleMailer } from './console.mailer';
import { ResendMailer } from './resend.mailer';

@Global()
@Module({
  providers: [
    {
      provide: MAILER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        if (config.get('MAIL_DRIVER') === 'resend') {
          return new ResendMailer(config.get('RESEND_API_KEY'), config.get('MAIL_FROM'));
        }
        const env = config.get('NODE_ENV');
        if (['prod', 'production'].includes(env)) {
          new Logger('Mail').warn('MAIL_DRIVER=console en producción: los correos NO se envían');
        }
        return new ConsoleMailer(env === 'test');
      },
    },
  ],
  exports: [MAILER],
})
export class MailModule {}
