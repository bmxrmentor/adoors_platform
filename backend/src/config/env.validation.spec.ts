import { EnvValidationSchema } from './env.validation';

const base = {
  APP_URL: 'http://localhost:5173', DB_HOST: 'localhost', DB_USER: 'u', DB_PASSWORD: 'p', DB_NAME: 'd',
  JWT_SECRET: 'x'.repeat(32), MAIL_FROM: 'Adoors <a@b.c>',
};

describe('validación de variables de entorno', () => {
  it('en local los AWS_* pueden ir vacíos (el .env.example los trae así)', () => {
    const { error } = EnvValidationSchema.validate({ ...base, FILE_DRIVER: 'local', AWS_REGION: '', AWS_S3_BUCKET: '', AWS_ACCESS_KEY_ID: '', AWS_SECRET_ACCESS_KEY: '' });
    expect(error).toBeUndefined();
  });

  it('con FILE_DRIVER=s3 los cuatro AWS_* son obligatorios y no pueden ir vacíos', () => {
    const empty = EnvValidationSchema.validate({ ...base, FILE_DRIVER: 's3', AWS_REGION: 'us-east-2', AWS_S3_BUCKET: '', AWS_ACCESS_KEY_ID: 'k', AWS_SECRET_ACCESS_KEY: 's' });
    expect(empty.error?.message).toMatch(/AWS_S3_BUCKET/);
    const missing = EnvValidationSchema.validate({ ...base, FILE_DRIVER: 's3' });
    expect(missing.error).toBeDefined();
    const ok = EnvValidationSchema.validate({ ...base, FILE_DRIVER: 's3', AWS_REGION: 'us-east-2', AWS_S3_BUCKET: 'b', AWS_ACCESS_KEY_ID: 'k', AWS_SECRET_ACCESS_KEY: 's' });
    expect(ok.error).toBeUndefined();
  });
});

describe('validación en producción', () => {
  const prod = { ...base, NODE_ENV: 'prod', APP_URL: 'https://adoors.com.mx' };
  it('acepta una configuración segura', () => {
    expect(EnvValidationSchema.validate(prod).error).toBeUndefined();
    expect(EnvValidationSchema.validate({ ...prod, NODE_ENV: 'production', COOKIE_SECURE: 'true', DB_SYNC: 'false' }).error).toBeUndefined();
  });
  it('rechaza APP_URL sin HTTPS', () => {
    expect(EnvValidationSchema.validate({ ...prod, APP_URL: 'http://adoors.com.mx' }).error?.message).toMatch(/https/);
  });
  it('rechaza COOKIE_SECURE=false y DB_SYNC=true', () => {
    expect(EnvValidationSchema.validate({ ...prod, COOKIE_SECURE: 'false' }).error?.message).toMatch(/COOKIE_SECURE/);
    expect(EnvValidationSchema.validate({ ...prod, DB_SYNC: 'true' }).error?.message).toMatch(/DB_SYNC/);
  });
  it('fuera de producción siguen permitidos (local y pruebas)', () => {
    expect(EnvValidationSchema.validate({ ...base, COOKIE_SECURE: 'false', DB_SYNC: 'true' }).error).toBeUndefined();
  });
});
