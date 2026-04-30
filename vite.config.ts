import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';

// ── Shared nodemailer helper ──────────────────────────────────────────────────

async function sendContactEmail(opts: {
  adminEmail: string;
  gmailUser:  string;
  gmailPass:  string;
  senderName:  string;
  senderEmail: string;
  type?:    string;
  subject?: string;
  message:  string;
}) {
  const nodemailer = await import('nodemailer');

  // Normalize the App Password — strip whitespace Google adds for readability
  const cleanPass = opts.gmailPass.replace(/\s+/g, '');

  // Explicit Gmail SMTP — rejectUnauthorized:false lets the connection work in
  // sandboxed runtimes (Cloud Run, AI Studio) where the CA chain is incomplete.
  const transporter = nodemailer.default.createTransport({
    host:   'smtp.gmail.com',
    port:   587,
    secure: false,
    auth:   { user: opts.gmailUser, pass: cleanPass },
    tls:    { rejectUnauthorized: false },
  });

  const info = await transporter.sendMail({
    from:    `"شجرة العائلة" <${opts.gmailUser}>`,
    to:      opts.adminEmail,
    replyTo: opts.senderEmail,
    subject: `[شجرة العائلة – ${opts.type ?? 'رسالة'}] ${opts.subject ?? ''}`.trim(),
    html:    buildEmailHtml(opts),
  });

  console.log('[contact-api] Email sent → messageId:', info.messageId, '| to:', opts.adminEmail);
  return info;
}

// ── Contact-form API plugin ───────────────────────────────────────────────────
// Runs POST /api/send-contact inside the Vite dev server — no separate process.
function contactApiPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'contact-api',
    configureServer(server) {
      server.middlewares.use(async (req: any, res: any, next: any) => {
        if (req.url !== '/api/send-contact' || req.method !== 'POST') {
          return next();
        }

        const send = (status: number, body: object) => {
          res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(body));
        };

        // Collect body
        const chunks: Buffer[] = [];
        try {
          await new Promise<void>((resolve, reject) => {
            req.on('data', (c: Buffer) => chunks.push(c));
            req.on('end',  resolve);
            req.on('error', reject);
          });
        } catch {
          return send(500, { error: 'خطأ في قراءة البيانات' });
        }

        let parsed: any;
        try {
          parsed = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
        } catch {
          return send(400, { error: 'بيانات غير صالحة' });
        }

        const { senderName, senderEmail, type, subject, message } = parsed;

        if (!senderName?.trim() || !senderEmail?.trim() || !message?.trim()) {
          return send(400, { error: 'حقول مطلوبة مفقودة' });
        }

        const adminEmail = env.CONTACT_ADMIN_EMAIL?.trim();
        const gmailUser  = env.GMAIL_USER?.trim();
        const gmailPass  = env.GMAIL_APP_PASSWORD?.trim();

        if (!adminEmail || !gmailUser || !gmailPass) {
          console.warn('[contact-api] Email env vars missing — message in Firestore only.');
          return send(200, { success: true });
        }

        try {
          await sendContactEmail({
            adminEmail, gmailUser, gmailPass,
            senderName, senderEmail, type, subject, message,
          });
          send(200, { success: true });
        } catch (err: any) {
          // Log the full error so the developer can see what went wrong
          console.error('[contact-api] ✗ Send failed:', err.message ?? err);
          if (err.code === 'EAUTH') {
            console.error('[contact-api]   → Authentication failed. Check GMAIL_USER and GMAIL_APP_PASSWORD.');
          } else if (err.code === 'EENVELOPE') {
            console.error('[contact-api]   → Invalid recipient address. Check CONTACT_ADMIN_EMAIL.');
          }
          send(500, { error: 'فشل إرسال البريد. يرجى المحاولة لاحقاً.' });
        }
      });
    },
  };
}

// ── Email HTML template ───────────────────────────────────────────────────────
function buildEmailHtml(d: {
  senderName: string; senderEmail: string;
  type?: string; subject?: string; message: string;
}) {
  const row = (label: string, value: string, shade = false) =>
    `<tr style="background:${shade ? '#fdf6e3' : '#ffffff'}">
       <td style="padding:9px 14px;font-weight:700;color:#8B6914;width:110px;">${label}</td>
       <td style="padding:9px 14px;color:#1e293b;">${esc(value)}</td>
     </tr>`;

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#f5ede0;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0"
         style="max-width:600px;margin:32px auto;border-radius:14px;overflow:hidden;
                border:1px solid #e8d5a3;box-shadow:0 4px 24px rgba(0,0,0,.1);">
    <tr>
      <td style="background:linear-gradient(135deg,#1a1208,#2a1e0a);padding:28px 24px;text-align:center;">
        <div style="font-size:30px;font-weight:900;color:#b8860b;font-family:serif;">ش</div>
        <h1 style="color:#f5d87e;font-size:19px;margin:6px 0 0;font-family:serif;">
          رسالة جديدة – شجرة العائلة
        </h1>
      </td>
    </tr>
    <tr>
      <td style="padding:0;background:#fff;">
        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
          ${row('المرسل:',   d.senderName)}
          ${row('البريد:',   d.senderEmail, true)}
          ${d.type    ? row('النوع:',    d.type)         : ''}
          ${d.subject ? row('الموضوع:', d.subject, true) : ''}
        </table>
      </td>
    </tr>
    <tr>
      <td style="background:#fff;padding:4px 20px 24px;">
        <div style="background:#fdf6e3;border-right:4px solid #b8860b;
                    border-radius:8px;padding:16px 20px;">
          <p style="margin:0;line-height:1.85;color:#1e293b;white-space:pre-wrap;">${esc(d.message)}</p>
        </div>
      </td>
    </tr>
    <tr>
      <td style="background:#1a1208;padding:14px;text-align:center;">
        <p style="color:#8B6914;font-size:12px;margin:0;">
          رسالة تلقائية من نظام شجرة العائلة
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function esc(s = '') {
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── Vite config ───────────────────────────────────────────────────────────────
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react(), tailwindcss(), contactApiPlugin(env)],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
