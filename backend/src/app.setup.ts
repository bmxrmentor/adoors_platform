import { ClassSerializerInterceptor, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { mountWellKnown } from './mcp/oauth/metadata';
import { CORS } from './constants';

/** Configuración común a main.ts y a las pruebas e2e. */
export const configureApp = (app: NestExpressApplication, isProduction = false) => {
  // Conector de Claude: descubrimiento OAuth en la raíz del dominio (fuera de /api y antes de la SPA)
  if (process.env.APP_URL) mountWellKnown(app.getHttpAdapter().getInstance(), process.env.APP_URL);

  // Con S3 el navegador sube y lee directo del bucket: solo ese origen se agrega a la CSP.
  const s3 = process.env.FILE_DRIVER === 's3' && process.env.AWS_S3_BUCKET && process.env.AWS_REGION
    ? [`https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com`]
    : [];
  // Mapa de ubicación (spec contactos-y-ubicacion): solo Nominatim (buscar direcciones) y los mosaicos de OpenStreetMap
  const maps = { connect: ['https://nominatim.openstreetmap.org'], img: ['https://*.tile.openstreetmap.org'] };
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          // Tailwind compila a CSS estático: no hace falta 'unsafe-inline' (Naive UI sí lo pedía en BMX)
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:', ...maps.img, ...s3],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'", ...maps.connect, ...s3],
          frameSrc: ["'none'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
    }),
  );
  // La sesión viaja en la cookie httpOnly adoors_session
  app.use(cookieParser());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
  app.setGlobalPrefix('api');
  // La SPA y la API comparten dominio: en producción no hace falta CORS (y es más seguro sin él)
  if (!isProduction) app.enableCors(CORS);
  return app;
};
