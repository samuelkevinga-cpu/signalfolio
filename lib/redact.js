const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

// Log and error text keep the failure and drop addresses, tokens, and secrets.
export function redact(value) {
  return String(value ?? "")
    .replace(EMAIL, "[email]")
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/(api[-_]?key|password|token|secret)=([^&\s]+)/gi, "$1=[redacted]")
    .slice(0, 400);
}
