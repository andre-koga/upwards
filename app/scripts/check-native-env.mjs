import { loadEnv } from "vite";

// Native builds must point to the hosted project; a release that bundles a
// localhost URL or a privileged service key must never be published.
const env = loadEnv("native", process.cwd(), "VITE_");
const url = env.VITE_SUPABASE_URL;
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
let hosted = false;
try {
  const parsed = new URL(url);
  hosted =
    parsed.protocol === "https:" &&
    !["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname) &&
    !parsed.username &&
    !parsed.password;
} catch {
  /* invalid or missing URL */
}
let publishable = Boolean(key?.startsWith("sb_publishable_"));
if (!publishable && key?.split(".").length === 3) {
  try {
    publishable =
      JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString())
        .role === "anon";
  } catch {
    /* invalid JWT */
  }
}
if (!hosted || !publishable) {
  console.error(
    "Configure a hosted HTTPS VITE_SUPABASE_URL and public anon/publishable key before building. Never use a service-role key."
  );
  process.exitCode = 1;
}
