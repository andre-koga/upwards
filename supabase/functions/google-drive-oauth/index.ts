import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SCOPE = "https://www.googleapis.com/auth/drive.file";
const SETTINGS = "https://app.upwards.live/settings";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, apikey, x-client-info, content-type",
  "Cache-Control": "no-store",
};
const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
const finish = (success: boolean) =>
  new Response(null, {
    status: 303,
    headers: {
      ...cors,
      Location:
        SETTINGS +
        (success ? "?drive=connected" : "?drive=failed") +
        "#google-drive",
    },
  });
const encode = (v: Uint8Array) => btoa(String.fromCharCode(...v));
const decode = (v: string) => Uint8Array.from(atob(v), (c) => c.charCodeAt(0));
const random = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

function settings() {
  const names = [
    "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_ANON_KEY",
    "GOOGLE_DRIVE_CLIENT_ID",
    "GOOGLE_DRIVE_CLIENT_SECRET",
    "GOOGLE_DRIVE_REDIRECT_URI",
    "GOOGLE_DRIVE_OWNER_ID",
    "GOOGLE_DRIVE_TOKEN_KEY",
  ];
  const values = names.map((n) => Deno.env.get(n) ?? "");
  if (values.some((v) => !v)) throw new Error("missing configuration");
  const [
    url,
    serviceKey,
    anonKey,
    clientId,
    clientSecret,
    redirectUri,
    owner,
    tokenKey,
  ] = values;
  if (!redirectUri.startsWith("https://") || decode(tokenKey).length !== 32)
    throw new Error("invalid configuration");
  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const auth = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { admin, auth, clientId, clientSecret, redirectUri, owner, tokenKey };
}
type Config = ReturnType<typeof settings>;
async function cipher(
  config: Config,
  user: string,
  value: string,
  encrypt: boolean,
) {
  const key = await crypto.subtle.importKey(
    "raw",
    decode(config.tokenKey),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  const additionalData = new TextEncoder().encode(user);
  if (encrypt) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData },
      key,
      new TextEncoder().encode(value),
    );
    return encode(iv) + "." + encode(new Uint8Array(ciphertext));
  }
  const [iv, data] = value.split(".");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: decode(iv), additionalData },
    key,
    decode(data),
  );
  return new TextDecoder().decode(plain);
}
async function token(config: Config, params: Record<string, string>) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      ...params,
    }),
  });
  if (!response.ok) throw new Error("Google authorization failed");
  const data = await response.json();
  if (
    typeof data.access_token !== "string" ||
    !Number.isFinite(data.expires_in) ||
    data.expires_in <= 0
  )
    throw new Error("Missing Google token");
  // Do not leak access or refresh tokens in error messages or logs.
  return data as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
    scope?: string;
  };
}

async function callback(request: Request, config: Config) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code") ?? "";
  if (!/^[a-f0-9]{64}$/.test(state) || !code) return finish(false);
  const { data: row, error } = await config.admin
    .from("google_drive_oauth_states")
    .delete()
    .eq("state", state)
    .select("user_id,expires_at,code_verifier")
    .maybeSingle();
  if (
    error ||
    !row ||
    row.user_id !== config.owner ||
    Date.parse(row.expires_at) <= Date.now()
  )
    return finish(false);
  const result = await token(config, {
    code,
    redirect_uri: config.redirectUri,
    code_verifier: row.code_verifier,
    grant_type: "authorization_code",
  });
  if (!result.scope?.split(" ").includes(SCOPE)) return finish(false);
  const about = await fetch(
    "https://www.googleapis.com/drive/v3/about?fields=user(permissionId)",
    {
      headers: { Authorization: "Bearer " + result.access_token },
    },
  );
  if (!about.ok) return finish(false);
  const account = (await about.json())?.user?.permissionId;
  if (typeof account !== "string" || !account) return finish(false);
  const { data: previous, error: previousError } = await config.admin
    .from("google_drive_connections")
    .select("google_account_id,encrypted_refresh_token")
    .eq("user_id", row.user_id)
    .maybeSingle();
  if (previousError || (previous && previous.google_account_id !== account))
    return finish(false);
  const encrypted = result.refresh_token
    ? await cipher(config, row.user_id, result.refresh_token, true)
    : previous?.encrypted_refresh_token;
  if (!encrypted) return finish(false);
  const values = {
    google_account_id: account,
    encrypted_refresh_token: encrypted,
    updated_at: new Date().toISOString(),
  };
  // Reconnection must never reset the live provider flag.
  const connections = config.admin.from("google_drive_connections");
  const { error: saveError } = previous
    ? await connections.update(values).eq("user_id", row.user_id)
    : await connections.insert({ user_id: row.user_id, ...values });
  return finish(!saveError);
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers: cors });
  try {
    const config = settings();
    if (request.method === "GET") return await callback(request, config);
    if (request.method !== "POST")
      return json(405, { error: "Method not allowed" });
    const bearer = request.headers
      .get("Authorization")
      ?.match(/^Bearer (\S+)$/i)?.[1];
    if (!bearer) return json(401, { error: "Sign in required" });
    const {
      data: { user },
      error: authError,
    } = await config.auth.auth.getUser(bearer);
    if (authError || !user || user.id !== config.owner)
      return json(403, { error: "Not authorized" });
    const { action } = await request.json();
    if (action === "start") {
      const state = random();
      const verifier = random();
      const hash = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(verifier),
      );
      const challenge = encode(new Uint8Array(hash))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
      await config.admin
        .from("google_drive_oauth_states")
        .delete()
        .eq("user_id", user.id)
        .lt("expires_at", new Date().toISOString());
      const { error } = await config.admin
        .from("google_drive_oauth_states")
        .insert({
          state,
          code_verifier: verifier,
          user_id: user.id,
          expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
        });
      if (error) throw new Error("Could not start OAuth");
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      url.search = new URLSearchParams({
        client_id: config.clientId,
        redirect_uri: config.redirectUri,
        response_type: "code",
        scope: SCOPE,
        access_type: "offline",
        prompt: "consent",
        code_challenge: challenge,
        code_challenge_method: "S256",
        state,
      }).toString();
      return json(200, { url: url.href });
    }
    const { data: connection, error } = await config.admin
      .from("google_drive_connections")
      .select("encrypted_refresh_token,media_enabled")
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) throw new Error("Could not read connection");
    if (action === "status")
      return json(200, { connected: Boolean(connection), enabled: connection?.media_enabled === true });
    if (action === "enable-media") {
      if (!connection) return json(409, { error: "Connect Google Drive first" });
      const { error: enableError } = await config.admin
        .from("google_drive_connections")
        .update({ media_enabled: true })
        .eq("user_id", user.id);
      if (enableError) throw new Error("Could not enable media");
      return json(200, { enabled: true });
    }
    if (action === "token") {
      if (!connection)
        return json(409, { error: "Connect Google Drive first" });
      const refresh = await cipher(
        config,
        user.id,
        connection.encrypted_refresh_token,
        false,
      );
      const result = await token(config, {
        refresh_token: refresh,
        grant_type: "refresh_token",
      });
      if (result.scope && !result.scope.split(" ").includes(SCOPE))
        return json(403, { error: "Drive permission missing" });
      // Only the explicitly configured owner may obtain the short-lived,
      // per-file-scoped token. Never return the refresh token or client secret.
      return json(200, {
        accessToken: result.access_token,
        expiresIn: result.expires_in,
      });
    }
    return json(400, { error: "Unknown action" });
  } catch {
    if (request.method === "GET") return finish(false);
    return json(503, {
      error:
        "Google Drive request failed. Check the connection and server configuration.",
    });
  }
});
