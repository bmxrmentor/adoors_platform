export interface PayloadToken {
  sub: string;
  /** sessionVersion del usuario al emitir el token; si cambia, el token deja de servir */
  ver: number;
}

export interface AuthTokenResult extends PayloadToken {
  iat: number;
  exp: number;
}

export interface SessionUser {
  id: string;
  role: string;
}
