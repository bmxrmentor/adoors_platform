import { SetMetadata } from '@nestjs/common';
import { SKIP_CSRF_KEY } from '../../constants/key-decorators';

/**
 * Solo para webhooks que traen su propia firma (Cloudflare Stream).
 * Todo lo demás que escribe exige el header X-Requested-With: adoors.
 */
export const SkipCsrf = () => SetMetadata(SKIP_CSRF_KEY, true);
