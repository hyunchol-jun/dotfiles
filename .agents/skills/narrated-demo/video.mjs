import { chromium } from "playwright-core";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const CACHE = join(homedir(), ".cache", "narrated-demo");
const VOICE = process.env.DEMO_VOICE ?? "fnYMz3F5gMEDGMWcH1ex";
const MODEL = process.env.DEMO_VOICE_MODEL ?? "eleven_v4";

// The pacing a viewer can follow: every number that shapes it lives here.
const PACE = {
  glide: 650,
  ringRest: 700,
  afterClick: 600,
  voiceLead: 0.2,
  voiceTail: 0.35,
  fastKeep: 1.2,
  deadAir: 4,
};

const CURSOR_JS = `(() => {
  let dot;
  const ensure = () => {
    if (dot || !document.documentElement) return;
    dot = document.createElement('div');
    Object.assign(dot.style, { position: 'fixed', width: '26px', height: '26px', borderRadius: '50%', border: '2.5px solid rgba(15,23,42,0.85)', background: 'rgba(255,255,255,0.55)', boxShadow: '0 1px 6px rgba(0,0,0,0.35)', zIndex: 2147483647, pointerEvents: 'none', transform: 'translate(-50%,-50%)', transition: 'width .12s, height .12s, background .12s', left: '-50px', top: '-50px' });
    document.documentElement.appendChild(dot);
  };
  const pos = JSON.parse(sessionStorage.getItem('__cur') || 'null');
  if (pos) addEventListener('DOMContentLoaded', () => { ensure(); dot.style.left = pos[0] + 'px'; dot.style.top = pos[1] + 'px'; });
  addEventListener('mousemove', (e) => {
    if (e.clientX === 0 && e.clientY === 0) return;
    ensure(); dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px';
    sessionStorage.setItem('__cur', JSON.stringify([e.clientX, e.clientY]));
  }, true);
  addEventListener('mousedown', (e) => {
    ensure(); dot.style.width = '18px'; dot.style.height = '18px'; dot.style.background = 'rgba(59,130,246,0.6)';
    const r = document.createElement('div');
    Object.assign(r.style, { position: 'fixed', left: e.clientX + 'px', top: e.clientY + 'px', width: '20px', height: '20px', borderRadius: '50%', border: '3px solid rgba(37,99,235,0.9)', transform: 'translate(-50%,-50%) scale(1)', opacity: '1', zIndex: 2147483646, pointerEvents: 'none', transition: 'transform .55s ease-out, opacity .55s ease-out' });
    document.documentElement.appendChild(r);
    requestAnimationFrame(() => { r.style.transform = 'translate(-50%,-50%) scale(4)'; r.style.opacity = '0'; });
    setTimeout(() => r.remove(), 700);
  }, true);
  addEventListener('mouseup', () => { if (dot) { dot.style.width = '26px'; dot.style.height = '26px'; dot.style.background = 'rgba(255,255,255,0.55)'; } }, true);
})();`;

function apiKey() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY;
  const file = join(homedir(), "secrets", ".env");
  const found = existsSync(file) && readFileSync(file, "utf8").match(/^ELEVENLABS_API_KEY=(.+)$/m);
  if (!found) throw new Error("No ELEVENLABS_API_KEY in the environment or ~/secrets/.env");
  return found[1].trim();
}

const seconds = (file) =>
  Number(execFileSync("ffprobe", ["-v", "0", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString());

// One clip per scene, cached by its text and neighbours, so a re-record costs no credits.
async function speak(scenes) {
  const dir = join(CACHE, "voice");
  mkdirSync(dir, { recursive: true });
  let credits = 0;
  for (const [i, s] of scenes.entries()) {
    const body = { text: s.say, model_id: MODEL, previous_text: scenes[i - 1]?.say, next_text: scenes[i + 1]?.say };
    s.audio = join(dir, createHash("sha256").update(VOICE + JSON.stringify(body)).digest("hex").slice(0, 24) + ".mp3");
    if (!existsSync(s.audio)) {
      const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`, {
        method: "POST",
        headers: { "xi-api-key": apiKey(), "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 200)}`);
      credits += Number(r.headers.get("character-cost")) || 0;
      writeFileSync(s.audio, Buffer.from(await r.arrayBuffer()));
    }
    s.dur = seconds(s.audio);
  }
  return credits;
}

export function video({ name, viewport = { width: 1440, height: 900 } }) {
  const scenes = [];
  let setupFn = async () => {};
  let p, T0;
  const fast = [];
  const now = () => (Date.now() - T0) / 1000;
  const until = (t) => p.waitForTimeout(Math.max(0, (t - now()) * 1000));

  const v = {
    setup(fn) { setupFn = fn; },
    scene(say, fn) { scenes.push({ say, fn }); },

    // Scroll smoothly until the target sits clear of sticky headers; a jump loses the viewer.
    async reveal(loc) {
      const b = await loc.boundingBox();
      if (!b) return;
      const top = 140, bottom = viewport.height - 90;
      if (b.y >= top && b.y + b.height <= bottom) return;
      await v.scrollBy(Math.round(b.y + b.height / 2 - viewport.height / 2));
      await p.waitForTimeout(250);
    },
    async glideTo(loc, ms = PACE.glide) {
      await v.reveal(loc);
      const b = await loc.boundingBox();
      if (!b) return;
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: Math.round(ms / 16) });
      await p.waitForTimeout(120);
    },
    // Ring the target, rest on it, click, then let the result land.
    async click(loc) {
      await v.glideTo(loc);
      await loc.evaluate((el) => { el.dataset.pv = el.style.boxShadow; el.style.transition = "box-shadow .2s"; el.style.boxShadow = "0 0 0 4px rgba(37,99,235,0.55)"; }).catch(() => {});
      await p.waitForTimeout(PACE.ringRest);
      await loc.evaluate((el) => { el.style.boxShadow = el.dataset.pv ?? ""; }).catch(() => {});
      await loc.click();
      await p.waitForTimeout(PACE.afterClick);
    },
    // Replaces what the field holds. Long text is typed faster, so no field takes much over a second.
    async type(loc, text) {
      await v.glideTo(loc);
      await loc.click();
      await loc.press("ControlOrMeta+a");
      await loc.pressSequentially(text, { delay: Math.min(45, Math.round(1300 / text.length)) });
      await p.waitForTimeout(350);
    },
    // A native dropdown's list is not drawn in the recording, so ring it and let the new value show.
    async choose(loc, label) {
      await v.click(loc);
      await loc.selectOption({ label });
      await p.waitForTimeout(PACE.afterClick);
    },
    async scrollBy(total, step = 70, ms = 22) {
      const left = Math.abs(total);
      for (let done = 0; done < left; done += step) {
        await p.mouse.wheel(0, Math.sign(total) * Math.min(step, left - done));
        await p.waitForTimeout(ms);
      }
    },
    hold: (ms) => p.waitForTimeout(ms),
    // A wait the viewer should not sit through (a model answering, a job running): played back in about a second.
    async fastForward(fn) {
      if (v.current) await until(v.current.voEnd + 0.3);
      const start = now();
      await fn();
      fast.push({ start, end: now(), keep: PACE.fastKeep });
    },
    // Left out of the video entirely: switching site or person, waiting for a sync.
    async cut(fn) {
      const start = now();
      await fn();
      await p.waitForTimeout(400);
      fast.push({ start, end: now(), keep: 0 });
      if (v.current) v.current.voEnd += now() - start;
    },

    async render() {
      const dir = join(CACHE, name);
      mkdirSync(dir, { recursive: true });
      const credits = await speak(scenes);
      const browser = await chromium.launch({ channel: "chrome", headless: true });
      const context = await browser.newContext({ viewport, deviceScaleFactor: 1, recordVideo: { dir, size: viewport } });
      await context.addInitScript(CURSOR_JS);
      p = await context.newPage();
      T0 = Date.now();
      p.setDefaultTimeout(15000);
      v.page = p;
      let failed = null;
      let trim = 0;
      try {
        await setupFn(p);
        await p.mouse.move(viewport.width / 2, 120);
        await p.waitForTimeout(1200);
        trim = now();
        for (const s of scenes) {
          s.start = now();
          s.voEnd = s.start + PACE.voiceLead + s.dur;
          v.current = s;
          await s.fn(p, s);
          await until(s.voEnd + PACE.voiceTail);
          s.end = now();
        }
        await p.waitForTimeout(800);
      } catch (error) {
        failed = error;
        await p.screenshot({ path: join(dir, "failed.png") }).catch(() => {});
      }
      const end = now();
      const recorded = p.video();
      console.error(failed ? `scene ${scenes.indexOf(v.current) + 1} failed after ${end.toFixed(1)} s` : `recorded ${end.toFixed(1)} s, assembling`);
      await context.close();
      const raw = join(dir, "raw.webm");
      renameSync(await recorded.path(), raw);
      // A browser that will not close must not hold up the render.
      await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]);
      if (failed) {
        console.error(`Scene ${scenes.indexOf(v.current) + 1} ("${v.current?.say ?? "setup"}") failed, see ${join(dir, "failed.png")}: ${failed.message.split("\n")[0]}`);
        process.exit(1);
      }

      const out = join(dir, `${name}.mp4`);
      const report = assemble({ raw, out, trim, end, scenes, fast });
      execFileSync("ffmpeg", ["-nostdin", "-y", "-v", "error", "-i", out, "-vf", `fps=1/${Math.max(1, report.total / 20).toFixed(2)},scale=720:-1,tile=5x4`, "-frames:v", "1", join(dir, "frames.jpg")]);
      console.log(`\n${out}\n${report.total.toFixed(1)} s, ${credits} ElevenLabs credits (cached clips cost 0)`);
      for (const line of report.lines) console.log(line);
      console.log(`frames: ${join(dir, "frames.jpg")}`);
      // Headless Chrome can outlive close() and keep Node alive; the render is the script's last act.
      setImmediate(() => process.exit(0));
      return { out, ...report, credits };
    },
  };
  return v;
}

function assemble({ raw, out, trim, end, scenes, fast }) {
  const cuts = fast
    .map((f) => ({ start: f.start - trim, end: f.end - trim, keep: f.keep }))
    .filter((f) => f.keep === 0 || f.end - f.start > f.keep + 1);
  const saved = (t) => cuts.reduce((sum, f) => sum + (t >= f.end ? f.end - f.start - f.keep : t > f.start ? (t - f.start) * (1 - f.keep / (f.end - f.start)) : 0), 0);
  const length = end - trim;
  const parts = [];
  let at = 0;
  for (const f of cuts) {
    if (f.start - at > 0.05) parts.push(`[0:v]trim=${at}:${f.start},setpts=PTS-STARTPTS[v${parts.length}]`);
    if (f.keep) parts.push(`[0:v]trim=${f.start}:${f.end},setpts=(PTS-STARTPTS)/${(f.end - f.start) / f.keep}[v${parts.length}]`);
    at = f.end;
  }
  parts.push(`[0:v]trim=${at}:${length},setpts=PTS-STARTPTS[v${parts.length}]`);
  const filters = [...parts, `${parts.map((_, i) => `[v${i}]`).join("")}concat=n=${parts.length}:v=1,fps=30[v]`];
  const inputs = [];
  const lines = [];
  for (const [i, s] of scenes.entries()) {
    inputs.push("-i", s.audio);
    const start = s.start - trim;
    const at = start + PACE.voiceLead - saved(start);
    filters.push(`[${i + 1}:a]adelay=${Math.round(at * 1000)}:all=1[a${i}]`);
    const shown = s.end - trim - saved(s.end - trim) - (start - saved(start));
    const quiet = shown - s.dur;
    lines.push(`${quiet > PACE.deadAir ? "DEAD AIR" : "ok      "} scene ${i + 1}: voice ${s.dur.toFixed(1)} s, on screen ${shown.toFixed(1)} s  "${s.say.slice(0, 50)}"`);
  }
  filters.push(`${scenes.map((_, i) => `[a${i}]`).join("")}amix=inputs=${scenes.length}:normalize=0,apad[a]`);
  const total = length - saved(length);
  execFileSync("ffmpeg", ["-nostdin", "-y", "-v", "error", "-ss", String(trim), "-i", raw, ...inputs, "-filter_complex", filters.join(";"), "-map", "[v]", "-map", "[a]", "-t", String(total), "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-c:a", "aac", "-b:a", "128k", out]);
  return { total, lines };
}
