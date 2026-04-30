/**
 * Express API server — runs alongside (dev) or instead of (prod) Vite.
 *
 * Dev:  run `npm run server` in a second terminal while `npm run dev` is open.
 *       Vite proxies /api/* → http://localhost:3001 automatically.
 *
 * Prod: `npm run start` — Express serves the built React app AND the /api routes.
 *
 * Required env vars (add to .env):
 *   CONTACT_ADMIN_EMAIL   recipient address (never sent to the browser)
 *   GMAIL_USER            Gmail address used as the sender
 *   GMAIL_APP_PASSWORD    Gmail App Password (not your regular password)
 *                         Enable at https://myaccount.google.com/apppasswords
 *
 * The PORT env var is set automatically by Cloud Run.
 */

import express, { Request, Response, NextFunction } from 'express';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '512kb' }));

// ── CORS (dev: allow Vite on :3000) ──────────────────────────────────────────
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Access-Control-Allow-Origin',  '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  next();
});
app.options('/api/*', (_req, res) => res.sendStatus(204));

// ── /api/send-contact ─────────────────────────────────────────────────────────
app.post('/api/send-contact', async (req: Request, res: Response) => {
  const { senderName, senderEmail, type, subject, message } = req.body ?? {};

  // Basic validation
  if (!senderName?.trim() || !senderEmail?.trim() || !message?.trim()) {
    res.status(400).json({ error: 'حقول مطلوبة مفقودة' });
    return;
  }

  const adminEmail = process.env.CONTACT_ADMIN_EMAIL;
  const gmailUser  = process.env.GMAIL_USER;
  const gmailPass  = process.env.GMAIL_APP_PASSWORD;

  // Graceful degradation: if credentials are not set, still acknowledge the
  // submission (Firestore already saved it client-side).
  if (!adminEmail || !gmailUser || !gmailPass) {
    console.warn('[contact] Email env vars not configured — message stored in Firestore only.');
    res.json({ success: true });
    return;
  }

  try {
    // Normalize App Password (strip display spaces Google adds)
    const cleanPass = gmailPass.replace(/\s+/g, '');

    const transporter = nodemailer.createTransport({
      host:   'smtp.gmail.com',
      port:   465,
      secure: true,
      auth:   { user: gmailUser, pass: cleanPass },
      tls:    { rejectUnauthorized: false },
    });

    const info = await transporter.sendMail({
      from:    `"شجرة العائلة" <${gmailUser}>`,
      to:      adminEmail,
      replyTo: senderEmail,
      subject: `[شجرة العائلة – ${type ?? 'رسالة'}] ${subject ?? ''}`.trim(),
      html:    buildHtml({ senderName, senderEmail, type, subject, message }),
    });

    console.log('[contact] Email sent → messageId:', info.messageId, '| to:', adminEmail);
    res.json({ success: true });
  } catch (err: any) {
    console.error('[contact] ✗ Send failed:', err.message);
    if (err.code === 'EAUTH')     console.error('[contact]   → Check GMAIL_USER / GMAIL_APP_PASSWORD');
    if (err.code === 'EENVELOPE') console.error('[contact]   → Check CONTACT_ADMIN_EMAIL');
    res.status(500).json({ error: 'فشل إرسال البريد. يرجى المحاولة لاحقاً.' });
  }
});

// ── HTML email template ───────────────────────────────────────────────────────
function buildHtml(d: {
  senderName: string; senderEmail: string;
  type?: string; subject?: string; message: string;
}) {
  const row = (label: string, value: string, shade = false) =>
    `<tr style="background:${shade ? '#fdf6e3' : '#fff'}">
       <td style="padding:9px 14px;font-weight:700;color:#8B6914;width:110px;white-space:nowrap;">${label}</td>
       <td style="padding:9px 14px;color:#1e293b;">${esc(value)}</td>
     </tr>`;

  return `
  <!DOCTYPE html>
  <html dir="rtl" lang="ar">
  <head><meta charset="UTF-8"/></head>
  <body style="margin:0;padding:0;background:#f5ede0;font-family:Arial,sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0"
           style="max-width:600px;margin:32px auto;border-radius:14px;overflow:hidden;
                  border:1px solid #e8d5a3;box-shadow:0 4px 24px rgba(0,0,0,.1);">
      <!-- Header -->
      <tr>
        <td style="background:linear-gradient(135deg,#1a1208,#2a1e0a);padding:28px 24px;text-align:center;">
          <div style="font-size:28px;font-weight:900;color:#b8860b;
                      font-family:'Times New Roman',serif;margin-bottom:6px;">ش</div>
          <h1 style="color:#f5d87e;font-size:20px;margin:0;
                     font-family:'Times New Roman',serif;">رسالة جديدة – شجرة العائلة</h1>
        </td>
      </tr>
      <!-- Fields -->
      <tr>
        <td style="background:#fff;padding:0;">
          <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
            ${row('المرسل:',   d.senderName)}
            ${row('البريد:',   d.senderEmail, true)}
            ${d.type    ? row('النوع:',    d.type)    : ''}
            ${d.subject ? row('الموضوع:', d.subject, true) : ''}
          </table>
        </td>
      </tr>
      <!-- Message body -->
      <tr>
        <td style="background:#fff;padding:0 24px 24px;">
          <div style="background:#fdf6e3;border-right:4px solid #b8860b;
                      border-radius:8px;padding:16px 20px;margin-top:8px;">
            <p style="margin:0;line-height:1.85;color:#1e293b;
                      white-space:pre-wrap;">${esc(d.message)}</p>
          </div>
        </td>
      </tr>
      <!-- Footer -->
      <tr>
        <td style="background:#1a1208;padding:14px;text-align:center;">
          <p style="color:#8B6914;font-size:12px;margin:0;">
            هذه الرسالة تلقائية من نظام شجرة العائلة
          </p>
        </td>
      </tr>
    </table>
  </body>
  </html>`;
}

function esc(s: string = '') {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ── Serve React build in production ──────────────────────────────────────────
const distPath = path.join(__dirname, 'dist');
app.use(express.static(distPath));
app.get('*', (_req: Request, res: Response) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

// ── Start ─────────────────────────────────────────────────────────────────────
const PORT = Number(process.env.PORT ?? 3001);
app.listen(PORT, '0.0.0.0', () => {
  console.log(`[server] listening on http://localhost:${PORT}`);
});
