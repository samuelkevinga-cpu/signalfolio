import nodemailer from "nodemailer";

// One server-wide email configuration, set by the developer:
//   RESEND_API_KEY=re_...            (Resend HTTP API), or
//   SMTP_URL=smtps://user:pass@host:465  (any SMTP provider, e.g. Gmail app password, Brevo, Mailgun)
//   MAIL_FROM="SignalFolio <alerts@yourdomain.com>"
const resendKey = () => process.env.RESEND_API_KEY?.trim() || "";
const smtpUrl = () => process.env.SMTP_URL?.trim() || "";

export class EmailNotConfigured extends Error {
  constructor() {
    super("Email delivery is not configured on this server");
  }
}

export function mailProvider() {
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

let transport;

export async function sendMail({ to, subject, html, text }) {
  const provider = mailProvider();
  if (!provider) throw new EmailNotConfigured();
  if (provider === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${resendKey()}`, "content-type": "application/json" },
      body: JSON.stringify({ from: fromAddress(), to: [to], subject, html, text }),
      signal: AbortSignal.timeout(15000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body?.message || `Resend responded ${res.status}`);
    return body.id;
  }
  transport ??= nodemailer.createTransport(smtpUrl());
  const info = await transport.sendMail({ from: fromAddress(), to, subject, html, text });
  return info.messageId;
}
