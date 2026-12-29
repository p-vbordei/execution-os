/**
 * Cloudflare Workers Native SMTP Client (TCP + STARTTLS)
 * Ported from email-engine architecture with full MIME RFC 5322 support.
 */

import type { Env } from '../types';
import { escapeHtml } from '../utils/security';

export interface EmailOptions {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  fromName?: string;
  fromAddr?: string;
}

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  fromName: string;
  fromAddr: string;
  secure?: boolean;
}

export function getSmtpConfig(env: Env): SmtpConfig {
  return {
    host: String(env.SMTP_HOST || 'localhost').trim(),
    port: Number(env.SMTP_PORT || 587),
    user: String(env.SMTP_USER || '').trim(),
    pass: String(env.SMTP_PASS || '').trim(),
    fromName: String(env.SMTP_FROM_NAME || 'PMTool Vollko').trim(),
    fromAddr: String(env.SMTP_FROM_ADDR || (env.SMTP_USER || 'noreply@vollko.example')).trim(),
    secure: String(env.SMTP_SECURE) === 'true',
  };
}

/**
 * Builds RFC 5322 MIME message payload with proper UTF-8 Base64 encoding.
 */
export function buildMimeMessage(options: EmailOptions, config: SmtpConfig): string {
  const recipients = Array.isArray(options.to) ? options.to : [options.to];
  const dateStr = new Date().toUTCString();
  const messageId = `<${Date.now()}.${Math.random().toString(36).substring(2, 10)}@vollko.example>`;
  const boundary = `boundary_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
  
  const fromHeader = `"${config.fromName}" <${config.fromAddr}>`;
  const toHeader = recipients.join(', ');
  const subjectEncoded = `=?UTF-8?B?${btoa(unescape(encodeURIComponent(options.subject)))}?=`;

  const lines: string[] = [
    `From: ${fromHeader}`,
    `To: ${toHeader}`,
    `Subject: ${subjectEncoded}`,
    `Date: ${dateStr}`,
    `Message-ID: ${messageId}`,
    `MIME-Version: 1.0`,
  ];

  if (options.html) {
    lines.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
    lines.push(``);
    
    if (options.text) {
      lines.push(`--${boundary}`);
      lines.push(`Content-Type: text/plain; charset=UTF-8`);
      lines.push(`Content-Transfer-Encoding: base64`);
      lines.push(``);
      lines.push(btoa(unescape(encodeURIComponent(options.text))));
    }

    lines.push(`--${boundary}`);
    lines.push(`Content-Type: text/html; charset=UTF-8`);
    lines.push(`Content-Transfer-Encoding: base64`);
    lines.push(``);
    lines.push(btoa(unescape(encodeURIComponent(options.html))));
    lines.push(`--${boundary}--`);
  } else {
    lines.push(`Content-Type: text/plain; charset=UTF-8`);
    lines.push(`Content-Transfer-Encoding: base64`);
    lines.push(``);
    lines.push(btoa(unescape(encodeURIComponent(options.text || ''))));
  }

  // Dot-stuffing for SMTP DATA transmission
  return lines.join('\r\n').replace(/\r\n\./g, '\r\n..');
}

/**
 * Sends an email using Cloudflare native TCP sockets with STARTTLS and AUTH LOGIN.
 */
export async function sendEmail(options: EmailOptions, env: Env): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const config = getSmtpConfig(env);
  const recipients = Array.isArray(options.to) ? options.to : [options.to];

  // If in local test / node environment without cloudflare:sockets, mock success
  let connect: any = null;
  try {
    const sockets = await import('cloudflare:sockets');
    connect = sockets.connect;
  } catch {
    console.log(`[SMTP-Mock] Sent email "${options.subject}" to ${recipients.join(', ')}`);
    return { success: true, messageId: `mock_${Date.now()}` };
  }

  if (!connect) {
    console.log(`[SMTP-Mock] Sent email "${options.subject}" to ${recipients.join(', ')}`);
    return { success: true, messageId: `mock_${Date.now()}` };
  }

  if (!config.user || !config.pass) {
    console.warn('[SMTP] Missing SMTP credentials (SMTP_USER or SMTP_PASS not configured)');
    return { success: false, error: 'SMTP credentials not configured (SMTP_USER or SMTP_PASS missing)' };
  }

  let socket: any = null;
  try {
    socket = connect(
      { hostname: config.host, port: config.port },
      { secureTransport: config.port === 465 || config.secure ? 'on' : 'starttls' }
    );
    let reader = socket.readable.getReader();
    let writer = socket.writable.getWriter();
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    let leftover = '';

    async function readReply(): Promise<{ code: number; text: string }> {
      let buffer = leftover;
      leftover = '';
      while (true) {
        const lines = buffer.split('\r\n');
        let finalCode: number | null = null;
        let consumedUpTo = 0;

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (line.length >= 4) {
            const code = parseInt(line.substring(0, 3), 10);
            const sep = line[3];
            if (!isNaN(code) && sep === ' ') {
              finalCode = code;
              consumedUpTo = i + 1;
              break;
            }
          }
        }

        if (finalCode !== null && buffer.endsWith('\r\n')) {
          const consumed = lines.slice(0, consumedUpTo).join('\r\n');
          leftover = lines.slice(consumedUpTo).join('\r\n');
          return { code: finalCode, text: consumed };
        }

        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
      }
      throw new Error(`SMTP connection closed prematurely. Received: ${buffer}`);
    }

    async function writeCmd(cmd: string): Promise<void> {
      await writer.write(encoder.encode(cmd + '\r\n'));
    }

    async function executeCmd(cmd: string, expectedPrefix: number): Promise<{ code: number; text: string }> {
      await writeCmd(cmd);
      const reply = await readReply();
      const codeStr = reply.code.toString();
      const expStr = expectedPrefix.toString();
      if (!codeStr.startsWith(expStr)) {
        throw new Error(`SMTP Error on "${cmd}": expected ${expectedPrefix}xx, got ${reply.code} (${reply.text.trim()})`);
      }
      return reply;
    }

    // 1. Initial Greeting
    const greeting = await readReply();
    if (!greeting.code.toString().startsWith('220')) {
      throw new Error(`Unexpected SMTP greeting: ${greeting.code}`);
    }

    // 2. Initial EHLO
    await executeCmd('EHLO execution-os.example.com', 250);

    // 3. STARTTLS Upgrade (for port 587)
    if (config.port === 587 || !config.secure) {
      await executeCmd('STARTTLS', 220);
      reader.releaseLock();
      writer.releaseLock();
      leftover = '';

      socket = socket.startTls({ expectedServerHostname: config.host });
      reader = socket.readable.getReader();
      writer = socket.writable.getWriter();

      // Repeat EHLO inside TLS tunnel
      await executeCmd('EHLO execution-os.example.com', 250);
    }

    // 4. AUTH LOGIN
    await executeCmd('AUTH LOGIN', 334);
    await executeCmd(btoa(config.user), 334);
    await executeCmd(btoa(config.pass), 235);

    // 5. MAIL FROM (try fromAddr, fallback to user account if rejected)
    try {
      await executeCmd(`MAIL FROM:<${config.fromAddr}>`, 250);
    } catch {
      await executeCmd(`MAIL FROM:<${config.user}>`, 250);
    }

    // 6. RCPT TO for each recipient
    for (const recipient of recipients) {
      await executeCmd(`RCPT TO:<${recipient.trim()}>`, 250);
    }

    // 7. DATA
    await executeCmd('DATA', 354);

    // 8. Message Body + End marker
    const mimeBody = buildMimeMessage(options, config);
    await writeCmd(mimeBody);
    await executeCmd('.', 250);

    // 9. QUIT
    try {
      await executeCmd('QUIT', 221);
    } catch {}

    reader.releaseLock();
    writer.releaseLock();
    await socket.close().catch(() => {});

    return { success: true };
  } catch (err: any) {
    console.error('SMTP Delivery Error:', err);
    if (socket) {
      try { await socket.close(); } catch {}
    }
    return { success: false, error: err.message || String(err) };
  }
}

interface TransactionalEmail {
  heading: string;
  /** Trusted, pre-escaped HTML paragraphs. */
  paragraphsHtml: string[];
  ctaLabel: string;
  url: string;
  footnote?: string;
}

/** One layout for every transactional mail; all dynamic values must be escaped by the caller. */
function renderTransactionalEmail(m: TransactionalEmail): string {
  const url = escapeHtml(m.url);
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0f172a; color: #f8fafc; margin: 0; padding: 32px 16px; }
    .card { max-width: 520px; margin: 0 auto; background: #1e293b; border-radius: 12px; border: 1px solid #334155; padding: 32px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); }
    .logo { font-size: 20px; font-weight: 800; color: #f59e0b; letter-spacing: -0.5px; margin-bottom: 24px; display: inline-block; }
    h1 { font-size: 20px; font-weight: 700; color: #ffffff; margin: 0 0 16px 0; }
    p { font-size: 14.5px; line-height: 1.6; color: #94a3b8; margin: 0 0 20px 0; }
    .btn { display: inline-block; background: #f59e0b; color: #000000; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 24px; border-radius: 8px; box-shadow: 0 4px 14px rgba(245,158,11,0.4); }
    .footer { font-size: 11.5px; color: #64748b; margin-top: 32px; border-top: 1px solid #334155; padding-top: 16px; }
    .code-box { background: #0f172a; border: 1px solid #334155; padding: 10px 14px; border-radius: 6px; font-family: monospace; font-size: 12px; color: #cbd5e1; word-break: break-all; margin-top: 12px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo">PMTool Vollko</div>
    <h1>${escapeHtml(m.heading)}</h1>
    ${m.paragraphsHtml.map((p) => `<p>${p}</p>`).join('\n    ')}
    <div style="text-align: center; margin: 28px 0;">
      <a href="${url}" class="btn" style="color:#000000;">${escapeHtml(m.ctaLabel)}</a>
    </div>
    ${m.footnote ? `<p style="font-size: 12px; color: #64748b;">${escapeHtml(m.footnote)}</p>` : ''}
    <div class="footer">
      <div>Or copy the link directly into your browser:</div>
      <div class="code-box">${url}</div>
      <div style="margin-top:12px;">VOLLKO Enterprise · Secured at the Cloudflare Edge</div>
    </div>
  </div>
</body>
</html>
  `;
}

/**
 * Sends a password reset email with 15-minute token link.
 */
export async function sendPasswordResetEmail(email: string, token: string, env: Env): Promise<{ success: boolean; error?: string }> {
  const domain = env.APP_DOMAIN || 'execution-os.example.com';
  const resetUrl = `https://${domain}/#reset-password=${token}`;

  const html = renderTransactionalEmail({
    heading: 'Account Password Reset',
    paragraphsHtml: [
      `You requested a password reset for the account associated with <strong>${escapeHtml(email)}</strong> on the PMTool platform.`,
      'Click the button below to set a new password. This link is valid for <strong>15 minutes</strong>:',
    ],
    ctaLabel: 'Reset password',
    url: resetUrl,
    footnote: 'If you did not request this reset, you can safely ignore this email — your password will remain unchanged.',
  });

  const text = `PMTool Vollko Password Reset\n\nYou requested a password reset for the account ${email}.\n\nUse the following link (valid 15 minutes):\n${resetUrl}\n\nIf you did not request this, ignore this message.`;

  return sendEmail({
    to: email,
    subject: '⚡ Account Password Reset — PMTool Vollko',
    html,
    text,
  }, env);
}

/**
 * Sends a one-time sign-in link (valid 15 minutes).
 */
export async function sendMagicLinkEmail(email: string, token: string, env: Env): Promise<{ success: boolean; error?: string }> {
  const domain = env.APP_DOMAIN || 'execution-os.example.com';
  const magicUrl = `https://${domain}/#magic=${token}`;

  const html = renderTransactionalEmail({
    heading: 'Your sign-in link',
    paragraphsHtml: [
      `Use the button below to sign in to PMTool as <strong>${escapeHtml(email)}</strong>. The link works once and stays valid for <strong>15 minutes</strong>.`,
    ],
    ctaLabel: 'Sign in to PMTool',
    url: magicUrl,
    footnote: 'If you did not ask for this link, you can ignore this email. Nobody can sign in without it.',
  });

  const text = `PMTool sign-in link\n\nUse this one-time link to sign in as ${email} (valid 15 minutes):\n${magicUrl}\n\nIf you did not request it, ignore this message.`;

  return sendEmail({
    to: email,
    subject: 'Your PMTool sign-in link',
    html,
    text,
  }, env);
}

/**
 * Sends a team workspace invitation email.
 */
export async function sendInviteEmail(email: string, token: string, role: string, invitedByName: string, env: Env): Promise<{ success: boolean; error?: string }> {
  const domain = env.APP_DOMAIN || 'execution-os.example.com';
  const inviteUrl = `https://${domain}/#invite=${token}`;

  const html = renderTransactionalEmail({
    heading: 'Team Invitation',
    paragraphsHtml: [
      `You were invited by <strong>${escapeHtml(invitedByName)}</strong> to join the project workspace on the <strong>PMTool Vollko</strong> platform with the role <strong>${escapeHtml(role)}</strong>.`,
      'Click the button below to activate your account and set your password:',
    ],
    ctaLabel: 'Activate invitation',
    url: inviteUrl,
  });

  const text = `PMTool Vollko Invitation\n\nYou were invited by ${invitedByName} to join with the role ${role}.\n\nUse the following link to activate:\n${inviteUrl}`;

  return sendEmail({
    to: email,
    subject: `⚡ Team Invitation — PMTool Vollko`,
    html,
    text,
  }, env);
}
