import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const [action, version, folder] = process.argv.slice(2);
if (!/^0\.2\.[1-9]\d*$/.test(version ?? ""))
  throw new Error("Expected release version 0.2.<workflow run number>");
const repo = "andre-koga/upwards";
const tag = "native-v" + version;
if (action === "config") {
  const key = process.env.UPWARDS_UPDATE_PUBLIC_KEY?.trim();
  if (!key || key.includes("PRIVATE KEY"))
    throw new Error("Set the public updater key repository variable");
  const config = {
    version,
    bundle: { createUpdaterArtifacts: true, macOS: { signingIdentity: "-" } },
    plugins: {
      updater: {
        pubkey: key,
        endpoints: [
          `https://github.com/${repo}/releases/latest/download/latest.json`,
        ],
      },
    },
  };
  writeFileSync(folder, JSON.stringify(config, null, 2));
} else if (action === "manifest") {
  const bundle = join(folder, "macos");
  const archives = readdirSync(bundle).filter((name) =>
    name.endsWith(".app.tar.gz")
  );
  if (archives.length !== 1)
    throw new Error("Expected one universal updater archive");
  const archive = archives[0];
  const signature = readFileSync(join(bundle, archive + ".sig"), "utf8").trim();
  if (!signature) throw new Error("Updater signature is missing");
  const update = {
    signature,
    url: `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(archive)}`,
  };
  const manifest = {
    version,
    notes: "Upwards native release",
    pub_date: new Date().toISOString(),
    platforms: { "darwin-aarch64": update, "darwin-x86_64": update },
  };
  writeFileSync(join(folder, "latest.json"), JSON.stringify(manifest, null, 2));
} else {
  throw new Error("Expected config or manifest");
}
