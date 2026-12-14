import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

// Joins clips in the order given (a person's intro, then the demo) into one MP4 at the last clip's size.
const [out, ...clips] = process.argv.slice(2);
if (!out || clips.length < 2 || clips.some((c) => !existsSync(c))) throw new Error("usage: node join.mjs <out.mp4> <first.mp4|mov> <second.mp4> [...]");
const probe = (file, entry) => execFileSync("ffprobe", ["-v", "0", "-select_streams", "v:0", "-show_entries", entry, "-of", "csv=p=0", file]).toString().trim();
const [w, h] = probe(clips.at(-1), "stream=width,height").split(",").map(Number);
const hasAudio = (file) => execFileSync("ffprobe", ["-v", "0", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file]).toString().trim() !== "";
const inputs = clips.flatMap((c) => ["-i", c]);
const filters = clips.map((c, i) => {
  const video = `[${i}:v]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=30,format=yuv420p[v${i}]`;
  const audio = hasAudio(c) ? `[${i}:a]aresample=44100,aformat=channel_layouts=stereo[a${i}]` : `anullsrc=r=44100:cl=stereo,atrim=0:${probe(c, "format=duration")}[a${i}]`;
  return `${video};${audio}`;
});
filters.push(`${clips.map((_, i) => `[v${i}][a${i}]`).join("")}concat=n=${clips.length}:v=1:a=1[v][a]`);
execFileSync("ffmpeg", ["-nostdin", "-y", "-v", "error", ...inputs, "-filter_complex", filters.join(";"), "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "20", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out]);
console.log(out);
