// pg 8.13+ parses sslmode=require as verify-full, and that parsed ssl object
// overwrites an explicit ssl: { rejectUnauthorized: false } passed beside
// connectionString. Strip sslmode so our ssl option is the one that sticks.
export function pgConfig(connectionString) {
  const raw = String(connectionString ?? "").trim();
  let sslmode = "";
  const stripped = raw
    .replace(/([?&])sslmode=([^&]*)/i, (match, sep, mode) => {
      sslmode = decodeURIComponent(mode);
      return sep === "?" ? "?" : "";
    })
    .replace(/\?&/, "?")
    .replace(/[?&]$/, "");
  const wantSsl = (sslmode !== "" && sslmode !== "disable") || /neon|render\.com|supabase/i.test(raw);
  return {
    connectionString: stripped,
    ssl: wantSsl ? { rejectUnauthorized: false } : undefined,
  };
}
