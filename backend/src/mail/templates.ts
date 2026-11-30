import { MailMessage } from './mailer';

const escapeHtml = (value: string) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

/** Plantilla única: un título, un párrafo y un botón. Colores del Manual de identidad de Adoors. */
const layout = (title: string, paragraph: string, cta: { label: string; url: string }, footer: string) => `
<!doctype html>
<html lang="es"><body style="margin:0;background:#F2EFE9;font-family:Arial,Helvetica,sans-serif;color:#0A1A5C">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:520px;background:#FFFFFF;border-radius:12px;padding:32px">
        <tr><td style="font-size:13px;letter-spacing:.08em;font-weight:700;color:#2D438F">ADOORS</td></tr>
        <tr><td style="padding-top:16px;font-size:24px;font-weight:700;line-height:30px">${escapeHtml(title)}</td></tr>
        <tr><td style="padding-top:12px;font-size:16px;line-height:24px;color:#13287E">${escapeHtml(paragraph)}</td></tr>
        <tr><td style="padding-top:24px">
          <a href="${escapeHtml(cta.url)}" style="display:inline-block;background:#2D438F;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:16px;padding:14px 24px;border-radius:10px">${escapeHtml(cta.label)}</a>
        </td></tr>
        <tr><td style="padding-top:24px;font-size:13px;line-height:20px;color:#5A6482">${escapeHtml(footer)}</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

const message = (
  to: string,
  subject: string,
  title: string,
  paragraph: string,
  cta: { label: string; url: string },
  footer: string,
): MailMessage => ({
  to,
  subject,
  html: layout(title, paragraph, cta, footer),
  text: `${title}\n\n${paragraph}\n\n${cta.label}: ${cta.url}\n\n${footer}`,
});

export const resetPasswordEmail = (to: string, fullName: string, url: string) =>
  message(
    to,
    'Cambia tu contraseña',
    `Hola, ${fullName}`,
    'Pediste cambiar tu contraseña. El enlace sirve una sola vez durante la próxima hora.',
    { label: 'Crear contraseña nueva', url },
    'Si no fuiste tú, ignora este correo: tu contraseña sigue igual.',
  );

export const inviteEmail = (to: string, fullName: string, url: string, roleLabel: string) =>
  message(
    to,
    'Tu acceso a la plataforma de Adoors',
    `Hola, ${fullName}`,
    `Te dieron acceso como ${roleLabel}. Crea tu contraseña para entrar. El enlace vence en 72 horas.`,
    { label: 'Crear mi contraseña', url },
    'Si no esperabas este correo, ignóralo.',
  );
