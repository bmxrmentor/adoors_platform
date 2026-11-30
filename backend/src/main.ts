import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';
import morgan from 'morgan';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { SESSION_COOKIE } from './constants/session';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  const configService = app.get(ConfigService);
  const isProduction = ['prod', 'production'].includes(configService.get('NODE_ENV'));

  if (String(configService.get('TRUST_PROXY')) === 'true') {
    // Detrás de Railway / Nginx: para que el límite de intentos vea la IP real
    app.set('trust proxy', 1);
  }

  configureApp(app, isProduction);

  const config = new DocumentBuilder()
    .addCookieAuth(SESSION_COOKIE)
    .setTitle('Adoors API')
    .setDescription(
      'Sesión en la cookie httpOnly `adoors_session`. Todo POST/PUT/PATCH/DELETE exige el header `X-Requested-With: adoors`.',
    )
    .setVersion('1.0')
    .build();
  const document = SwaggerModule.createDocument(app, config);

  if (!isProduction) {
    app.use('/api-json', (req, res) => res.json(document));
    app.use('/docs', apiReference({ content: document }));
  }

  app.use(morgan(isProduction ? 'combined' : 'dev'));

  await app.listen(configService.get('PORT') ?? 3000);
  console.log(`Adoors corriendo en ${await app.getUrl()}`);
}
bootstrap();
