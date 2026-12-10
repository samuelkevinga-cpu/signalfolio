import nodemailer from "nodemailer";
import { redact } from "./redact.js";

// One server-wide email configuration, set by the developer. The first one set wins:
//   BREVO_API_KEY=xkeysib-...        (Brevo HTTPS API; works with one verified sender address, no domain)
//   RESEND_API_KEY=re_...            (Resend HTTPS API; needs a verified domain to email other people)
//   SMTP_URL=smtps://user:pass@host:465  (any SMTP provider; blocked on hosts that block outbound SMTP, e.g. Render free)
//   MAIL_FROM="SignalFolio <alerts@yourdomain.com>"
const brevoKey = () => process.env.BREVO_API_KEY?.trim() || "";
const resendKey = () => process.env.RESEND_API_KEY?.trim() || "";
const smtpUrl = () => process.env.SMTP_URL?.trim() || "";

export class EmailNotConfigured extends Error {
  constructor() {
    super("Email delivery is not configured on this server");
  }
}

export function mailProvider() {
  if (brevoKey()) return "brevo";
  if (resendKey()) return "resend";
  if (smtpUrl()) return "smtp";
  return null;
}

function fromAddress() {
  if (process.env.MAIL_FROM?.trim()) return process.env.MAIL_FROM.trim();
  if (mailProvider() === "smtp") {
    try {
      const user = decodeURIComponent(new URL(smtpUrl()).username);
      if (user.includes("@")) return `SignalFolio <${user}>`;
    } catch {}
  }
  return "SignalFolio <onboarding@resend.dev>";
}

function parseAddress(value) {
  const m = value.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].trim() || undefined, email: m[2].trim() } : { email: value.trim() };
}

async function postJson(provider, url, headers, payload) {
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", ...headers },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    throw new Error(`${provider} request failed: ${err.message}`);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = [body?.code, body?.message || body?.name].filter(Boolean).join(": ");
    throw new Error(`${provider} responded ${res.status}${detail ? ` (${detail})` : ""}`);
  }
  return body;
}

let transport;

async function deliver(provider, { to, subject, html, text }) {
  if (provider === "brevo") {
    const body = await postJson("Brevo", "https://api.brevo.com/v3/smtp/email", { "api-key": brevoKey() }, {
      sender: parseAddress(fromAddress()),
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    });
    return body.messageId;
  }
  if (provider === "resend") {
    const body = await postJson("Resend", "https://api.resend.com/emails", { authorization: `Bearer ${resendKey()}` }, {
      from: fromAddress(), to: [to], subject, html, text,
    });
    return body.id;
  }
  transport ??= nodemailer.createTransport(smtpUrl());
  try {
    const info = await transport.sendMail({ from: fromAddress(), to, subject, html, text });
    return info.messageId;
  } catch (err) {
    throw new Error(`SMTP send failed: ${err.message}`);
  }
}

// Full document so clients that support it (Apple Mail, Outlook, iOS) render a matching dark theme.
export function emailDocument(inner) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
body{margin:0;padding:24px 12px;background:#f3f3f5}
.sf-mail{background:#fbfbfc;border:1px solid #e2e2e7;border-radius:12px;padding:24px}
@media (prefers-color-scheme: dark){
body{background:#18191c!important}
.sf-mail{background:#202125!important;border-color:#37383f!important;color:#e6e6ea!important}
.sf-mail h1,.sf-mail p,.sf-mail td{color:#e6e6ea!important;border-color:#37383f!important}
.sf-mail .sf-muted{color:#9fa0aa!important}
.sf-mail .sf-pass{color:#74c4a3!important}
.sf-mail .sf-fail{color:#ec94a3!important}
.sf-mail .sf-btn{background:#e6e6ea!important;color:#202125!important}
}
</style></head><body>${inner}</body></html>`;
}

export async function sendMail(mail) {
  const provider = mailProvider();
  if (!provider) throw new EmailNotConfigured();
  try {
    return await deliver(provider, { ...mail, html: emailDocument(mail.html) });
  } catch (err) {
    console.error(`[mail] ${provider} delivery failed: ${redact(err.message)}`);
    throw err;
  }
}
