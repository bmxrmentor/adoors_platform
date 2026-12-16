import * as Joi from 'joi';

const PROD = ['prod', 'production'];
/** Solo en producción: ajustes que, mal puestos, dejan la app insegura o con enlaces rotos. */
const onlyInProd = (schema: Joi.Schema, rule: Joi.Schema) => Joi.when('NODE_ENV', { is: Joi.valid(...PROD), then: rule, otherwise: schema });

export const EnvValidationSchema = Joi.object({
  NODE_ENV: Joi.string().default('local'),
  PORT: Joi.number().default(3000),
  // En producción los enlaces de los correos y la cookie Secure exigen HTTPS
  APP_URL: onlyInProd(Joi.string().uri().required(), Joi.string().uri({ scheme: 'https' }).required().messages({ 'string.uriCustomScheme': 'APP_URL debe empezar con https:// en producción' })),
  DB_HOST: Joi.string().required(),
  DB_PORT: Joi.number().default(5432),
  DB_USER: Joi.string().required(),
  DB_PASSWORD: Joi.string().allow('').required(),
  DB_NAME: Joi.string().required(),
  DB_SSL: Joi.boolean().default(false),
  DB_SYNC: onlyInProd(Joi.boolean().default(false), Joi.boolean().valid(false).default(false).messages({ 'any.only': 'DB_SYNC no puede ser true en producción: usa migraciones' })),
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES: Joi.string().default('7d'),
  // La cookie de sesión solo viaja por HTTPS. Apagarlo solo en local.
  COOKIE_SECURE: onlyInProd(Joi.boolean().default(true), Joi.boolean().valid(true).default(true).messages({ 'any.only': 'COOKIE_SECURE no puede ser false en producción' })),
  TRUST_PROXY: Joi.boolean().default(false),
  THROTTLE_LIMIT: Joi.number().default(120),
  AUTH_THROTTLE_LIMIT: Joi.number().default(10),
  MAIL_DRIVER: Joi.string().valid('console', 'resend').default('console'),
  MAIL_FROM: Joi.string().required(),
  RESEND_API_KEY: Joi.string().allow('').when('MAIL_DRIVER', { is: 'resend', then: Joi.string().required() }),
  FILE_DRIVER: Joi.string().valid('local', 's3').default('local'),
  AWS_REGION: Joi.string().allow('').when('FILE_DRIVER', { is: 's3', then: Joi.string().required().invalid('') }),
  AWS_S3_BUCKET: Joi.string().allow('').when('FILE_DRIVER', { is: 's3', then: Joi.string().required().invalid('') }),
  AWS_ACCESS_KEY_ID: Joi.string().allow('').when('FILE_DRIVER', { is: 's3', then: Joi.string().required().invalid('') }),
  AWS_SECRET_ACCESS_KEY: Joi.string().allow('').when('FILE_DRIVER', { is: 's3', then: Joi.string().required().invalid('') }),
  // Conector de Claude (MCP, solo lectura): correos que pueden iniciar sesión y usuario de Postgres de solo lectura
  MCP_ALLOWED_EMAILS: Joi.string().allow('').default(''),
  MCP_DB_USER: Joi.string().allow('').optional(),
  MCP_DB_PASSWORD: Joi.string().allow('').when('MCP_DB_USER', { is: Joi.string().min(1), then: Joi.string().required().invalid('') }),
  SUPERADMIN_FULL_NAME: Joi.string().optional(),
  SUPERADMIN_EMAIL: Joi.string().email({ tlds: { allow: false } }).optional(),
  SUPERADMIN_PASSWORD: Joi.string().min(8).optional(),
});
