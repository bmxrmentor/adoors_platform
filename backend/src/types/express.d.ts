// Campos que deja el AuthGuard en el request
declare global {
  namespace Express {
    interface Request {
      idUser?: string;
      roleUser?: string;
      /** exp del JWT (segundos epoch), para la renovación deslizante */
      tokenExp?: number;
    }
  }
}

export {};
