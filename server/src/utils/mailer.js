/**
 * Sends email. Works on free hosting where SMTP ports are blocked.
 *
 * Option 1 (recommended, works on Render free): Brevo HTTP API
 *    BREVO_API_KEY=...            (Brevo > SMTP & API > API keys)
 *    MAIL_FROM_EMAIL=tamaulateam@gmail.com   (verify this sender inside Brevo)
 *    MAIL_FROM_NAME=TAMAULA
 *
 * Option 2: any SMTP server (paid hosting / local development)
 *    SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS
 *
 * With neither configured, emails are only written to the server log.
 */

function fromAddress() {
  return {
    email: process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || 'tamaulateam@gmail.com',
    name: process.env.MAIL_FROM_NAME || 'TAMAULA'
  };
}

export function mailProvider() {
  if (process.env.BREVO_API_KEY) return 'brevo';
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) return 'smtp';
  return 'none';
}

let smtpTransport = null;

async function sendViaSmtp({ to, subject, text, html }) {
  if (!smtpTransport) {
    const { default: nodemailer } = await import('nodemailer');
    const port = Number(process.env.SMTP_PORT || 465);

    smtpTransport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    });
  }

  const from = fromAddress();

  await smtpTransport.sendMail({
    from: `"${from.name}" <${from.email}>`,
    to,
    subject,
    text,
    html
  });
}

async function sendViaBrevo({ to, subject, text, html }) {
  const from = fromAddress();

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'content-type': 'application/json',
      accept: 'application/json'
    },
    body: JSON.stringify({
      sender: { name: from.name, email: from.email },
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html
    }),
    signal: AbortSignal.timeout(15000)
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Brevo rejected the email (${response.status}): ${detail.slice(0, 200)}`);
  }
}

/** Never throws: a failed email must not break the request that triggered it. */
export async function sendMail(message) {
  const provider = mailProvider();

  try {
    if (provider === 'brevo') {
      await sendViaBrevo(message);
      return { sent: true, provider };
    }

    if (provider === 'smtp') {
      await sendViaSmtp(message);
      return { sent: true, provider };
    }

    console.warn(
      `[mail] No email provider configured, so this email was NOT sent.\n` +
        `       To: ${message.to}\n       Subject: ${message.subject}\n       ${message.text.split('\n').find(l => l.startsWith('http')) || ''}`
    );

    return { sent: false, provider };
  } catch (error) {
    console.error('[mail] Sending failed:', error.message);
    return { sent: false, provider, error: error.message };
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/** Branded email layout (navy header, orange button). */
export function brandedEmail({ title, paragraphs = [], buttonLabel, buttonUrl, footer }) {
  const site = String(process.env.CLIENT_URL || '').split(',')[0].trim().replace(/\/+$/, '');
  const logo = site ? `${site}/brand.png` : '';

  const body = paragraphs
    .map(p => `<p style="margin:0 0 14px;color:#33415c;font-size:15px;line-height:1.65">${escapeHtml(p)}</p>`)
    .join('');

  const button =
    buttonLabel && buttonUrl
      ? `<p style="margin:24px 0"><a href="${escapeHtml(buttonUrl)}" style="background:#f0a53a;color:#0a1533;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:8px;display:inline-block">${escapeHtml(buttonLabel)}</a></p>
         <p style="margin:0 0 14px;color:#6b7a99;font-size:12px;line-height:1.6">If the button does not work, copy this link into your browser:<br><span style="word-break:break-all">${escapeHtml(buttonUrl)}</span></p>`
      : '';

  const html = `<!doctype html><html><body style="margin:0;background:#f4f7fb;font-family:Arial,Helvetica,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden">
      <tr><td style="background:#08153a;padding:20px 28px">
        ${logo ? `<img src="${escapeHtml(logo)}" width="40" height="40" alt="" style="vertical-align:middle;border-radius:50%;margin-right:10px">` : ''}
        <span style="color:#ffffff;font-size:20px;font-weight:800;letter-spacing:2px;vertical-align:middle">TAMAULA</span>
      </td></tr>
      <tr><td style="padding:30px 28px 22px">
        <h1 style="margin:0 0 16px;font-size:22px;color:#0a1533">${escapeHtml(title)}</h1>
        ${body}${button}
        <p style="margin:18px 0 0;color:#8a96b0;font-size:12px;line-height:1.6">${escapeHtml(footer || 'Questions? Write to tamaulateam@gmail.com')}</p>
      </td></tr>
    </table>
  </td></tr></table></body></html>`;

  const text = [title, '', ...paragraphs, '', buttonUrl || '', '', footer || 'Questions? Write to tamaulateam@gmail.com']
    .filter(line => line !== undefined)
    .join('\n');

  return { html, text };
}
