export interface MailAttachment {
  filename: string;
  /** Texto plano (ej. un .ics); el mailer lo codifica como haga falta */
  content: string;
}

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: MailAttachment[];
}

/** Interfaz para poder cambiar de proveedor (Resend hoy) sin tocar los servicios. */
export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

export const MAILER = Symbol('MAILER');
