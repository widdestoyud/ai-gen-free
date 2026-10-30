import crypto from "node:crypto";
import nodemailer from "nodemailer";

function smtpSecure(): boolean {
  const raw = (process.env.SMTP_SECURE ?? "").toLowerCase();
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return Number(process.env.SMTP_PORT ?? 1025) === 465;
}

export interface DkimConfig {
  domainName: string;
  keySelector: string;
  privateKey: string;
}

export function resolveDkimConfig(): DkimConfig | undefined {
  const domainName = process.env.DKIM_DOMAIN_NAME?.trim();
  const keySelector = process.env.DKIM_KEY_SELECTOR?.trim() ?? "mail";
  const rawKey = process.env.DKIM_PRIVATE_KEY?.trim();

  if (!domainName || !rawKey) return undefined;

  const privateKey = rawKey.includes("\\n") ? rawKey.replace(/\\n/g, "\n").trim() : rawKey.trim();
  return {
    domainName,
    keySelector,
    privateKey,
  };
}

export interface LegalMailer {
  sendLegalUpdateEmail(
    to: string,
    displayName: string | null,
    documentTitle: string,
    changeSummary: string,
    slug: string,
  ): Promise<void>;
}

export function createLegalMailer(customTransporter?: nodemailer.Transporter): LegalMailer {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const dkim = resolveDkimConfig();
  const transporter = customTransporter ?? nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? "127.0.0.1",
    port: Number(process.env.SMTP_PORT ?? 1025),
    secure: smtpSecure(),
    auth: user && pass ? { user, pass } : undefined,
    ...(dkim ? { dkim } : {}),
  });
  const from = process.env.SMTP_FROM ?? '"SatuLabs" <noreply@satulabs.id>';
  const replyTo = process.env.SMTP_REPLY_TO ?? "support@satulabs.id";
  const publicUrl = process.env.APP_PUBLIC_URL ?? "https://satulabs.id";

  return {
    async sendLegalUpdateEmail(to, displayName, documentTitle, changeSummary, slug) {
      const recipientName = displayName || "Pengguna SatuLabs";
      const docUrl = `${publicUrl}/${slug === "upload-policy" ? "app/generate" : slug}`;
      const unsubscribeUrl = `${publicUrl}/terms`;

      const subject = `Pemberitahuan Pembaruan: ${documentTitle} - SatuLabs`;
      const text = `${subject}\n\nHalo ${recipientName},\n\nKami memberitahukan bahwa terdapat pembaruan klausul resmi pada dokumen ${documentTitle} di SatuLabs.\n\nRingkasan Perubahan:\n${changeSummary}\n\nBaca dokumen lengkap di: ${docUrl}\n\nJika Anda ingin berhenti menerima notifikasi pembaruan hukum, silakan akses: ${unsubscribeUrl}\n\nTerima kasih,\nTim Legal & Operasional SatuLabs`;

      const messageId = `<legal-${slug}-${Date.now()}-${crypto.randomUUID().slice(0, 12)}@satulabs.id>`;
      const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 32px 16px; background-color: #0d0f14; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f1f5f9;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 540px; margin: 0 auto; background-color: #151821; border: 1px solid #23293a; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.5);">
    <tr>
      <td style="padding: 36px 32px 28px 32px;">
        <table border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 24px;">
          <tr>
            <td style="vertical-align: middle;">
              <div style="width: 36px; height: 36px; background: linear-gradient(135deg, #0284c7 0%, #38bdf8 100%); border-radius: 10px; text-align: center; line-height: 36px; font-weight: 900; font-size: 20px; color: #ffffff;">S</div>
            </td>
            <td style="vertical-align: middle; padding-left: 12px;">
              <span style="font-size: 20px; font-weight: 800; color: #ffffff; letter-spacing: -0.02em;">Satu<span style="color: #38bdf8;">Labs</span></span>
            </td>
          </tr>
        </table>

        <h1 style="color: #38bdf8; font-size: 22px; font-weight: 700; margin: 0 0 16px 0;">Pembaruan Dokumen: ${documentTitle}</h1>
        <p style="margin: 0 0 16px 0; font-size: 15px; color: #cbd5e1; line-height: 1.6;">
          Halo <strong>${recipientName}</strong>,
        </p>
        <p style="margin: 0 0 16px 0; font-size: 14px; color: #94a3b8; line-height: 1.6;">
          Kami memberitahukan bahwa terdapat pembaruan klausul resmi pada dokumen <strong>${documentTitle}</strong> di SatuLabs.
        </p>

        <div style="margin: 20px 0; padding: 16px; background-color: #0d0f14; border: 1px solid #23293a; border-radius: 8px;">
          <div style="font-size: 12px; font-weight: 700; color: #38bdf8; text-transform: uppercase; margin-bottom: 8px;">Ringkasan Perubahan:</div>
          <div style="font-size: 14px; color: #f1f5f9; line-height: 1.5;">${changeSummary}</div>
        </div>

        <div style="margin: 28px 0; text-align: center;">
          <a href="${docUrl}" style="display: inline-block; background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%); color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px;">
            Baca Klausul Lengkap
          </a>
        </div>

        <div style="margin-top: 32px; border-top: 1px solid #23293a; padding-top: 20px;">
          <p style="margin: 0; font-size: 13px; color: #64748b; line-height: 1.5;">
            Terima kasih atas kepercayaan Anda berkarya bersama SatuLabs.<br>
            <strong style="color: #94a3b8;">Tim Legal & Operasional SatuLabs</strong>
          </p>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding: 16px 32px; background-color: #0f121a; text-align: center; border-top: 1px solid #1c2230;">
        <p style="margin: 0; font-size: 11px; color: #64748b;">
          Email ini dikirim otomatis ke akun terdaftar di <a href="${publicUrl}" style="color: #38bdf8; text-decoration: none;">satulabs.id</a>.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

      await transporter.sendMail({
        from,
        to,
        replyTo,
        messageId,
        subject,
        text,
        html,
        headers: {
          "List-Unsubscribe": `<${unsubscribeUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          "Precedence": "bulk",
        },
      });
    },
  };
}
