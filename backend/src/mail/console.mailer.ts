import { Logger } from '@nestjs/common';
import { MailMessage, Mailer } from './mailer';

/**
 * Para local y pruebas: imprime el correo en la terminal y guarda los últimos 50
 * en memoria (las pruebas e2e leen de aquí el link de "olvidé mi contraseña").
 */
export class ConsoleMailer implements Mailer {
  private readonly logger = new Logger('Mail');
  readonly sent: MailMessage[] = [];

  constructor(private readonly quiet = false) {}

  async send(message: MailMessage): Promise<void> {
    this.sent.push(message);
    if (this.sent.length > 50) this.sent.shift();
    if (!this.quiet) {
      this.logger.log(`→ ${message.to} · ${message.subject}\n${message.text}`);
    }
  }

  lastTo(email: string): MailMessage | undefined {
    return [...this.sent].reverse().find((m) => m.to === email);
  }
}
