export enum USER_STATUS {
  ACTIVE = 'ACTIVE',
  DISABLED = 'DISABLED',
}

export enum PASSWORD_TOKEN_PURPOSE {
  /** "Olvidé mi contraseña": vence en 1 h */
  RESET = 'RESET',
  /** Alta de coach/admin: vence en 72 h */
  INVITE = 'INVITE',
}

export const RESET_TOKEN_HOURS = 1;
export const INVITE_TOKEN_HOURS = 72;

/** Costo de bcrypt (spec: 12). */
export const BCRYPT_COST = 12;
