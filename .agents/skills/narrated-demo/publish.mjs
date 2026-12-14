import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = 18990;
const HTTPS = 8443;
const ROOT = join(homedir(), ".cache", "narrated-demo", "pub");
const run = (cmd, args) => execFileSync(cmd, args, { stdio: ["ignore", "pipe", "pipe"] }).toString();

if (process.argv[2] === "--off") {
  try { run("tailscale", ["serve", `--https=${HTTPS}`, "off"]); } catch {}
  try { run("pkill", ["-f", "narrated-demo/serve.mjs"]); } catch {}
  console.log("off");
  process.exit(0);
}

const file = process.argv[2];
if (!file || !existsSync(file)) throw new Error("usage: node publish.mjs <video.mp4> | --off");
mkdirSync(ROOT, { recursive: true });
const tokenFile = join(ROOT, ".token");
if (!existsSync(tokenFile)) writeFileSync(tokenFile, randomBytes(8).toString("hex"));
const token = readFileSync(tokenFile, "utf8").trim();
mkdirSync(join(ROOT, token), { recursive: true });
const stamp = new Date().toISOString().slice(5, 16).replace(/[-:T]/g, "");
const name = `${basename(file, ".mp4")}-${stamp}`;
copyFileSync(file, join(ROOT, token, `${name}.mp4`));
const length = Number(run("ffprobe", ["-v", "0", "-show_entries", "format=duration", "-of", "csv=p=0", file]));
run("ffmpeg", ["-nostdin", "-y", "-v", "error", "-ss", String(length * 0.4), "-i", file, "-frames:v", "1", "-vf", "scale=960:-1", join(ROOT, token, `${name}.jpg`)]);

const up = async () => (await fetch(`http://127.0.0.1:${PORT}/${token}/${name}.jpg`).catch(() => null))?.ok;
if (!(await up())) {
  spawn(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), "serve.mjs")], { detached: true, stdio: "ignore", env: { ...process.env, PORT: String(PORT) } }).unref();
  for (let i = 0; i < 20 && !(await up()); i++) await new Promise((r) => setTimeout(r, 250));
  if (!(await up())) throw new Error(`Nothing serves ${ROOT} on port ${PORT}: another process may hold the port`);
}
run("tailscale", ["serve", "--bg", `--https=${HTTPS}`, `http://127.0.0.1:${PORT}`]);
const host = JSON.parse(run("tailscale", ["status", "--json"])).Self.DNSName.replace(/\.$/, "");
const base = `https://${host}:${HTTPS}/${token}/${name}`;
console.log(`video ${base}.mp4\nposter ${base}.jpg\nlength ${Math.round(length)} s`);
