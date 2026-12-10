import nodemailer from "nodemailer";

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

export async function sendMail(mail) {
  const provider = mailProvider();
  if (!provider) throw new EmailNotConfigured();
  try {
    return await deliver(provider, mail);
  } catch (err) {
    console.error(`[mail] ${provider} delivery failed:`, err.message);
    throw err;
  }
}
