import { Logger } from '@nestjs/common';
import { MailMessage, Mailer } from './mailer';

/** Resend por su API HTTP (sin SDK). https://resend.com/docs/api-reference/emails/send-email */
export class ResendMailer implements Mailer {
  private readonly logger = new Logger('Mail');

  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  async send(message: MailMessage): Promise<void> {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: this.from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...(message.attachments?.length
          ? {
              attachments: message.attachments.map((a) => ({
                filename: a.filename,
                content: Buffer.from(a.content, 'utf8').toString('base64'),
              })),
            }
          : {}),
      }),
    });
    if (!res.ok) {
      // No se truena el request del usuario por un correo; se registra para revisarlo
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      this.logger.error(`Resend respondió ${res.status} al mandar "${message.subject}"${detail ? `: ${detail}` : ''}`);
    }
  }
}
