import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";

const ROOT = join(homedir(), ".cache", "narrated-demo", "pub");
const TYPES = { ".mp4": "video/mp4", ".jpg": "image/jpeg" };
// iOS plays a video only from a server that answers byte-range requests.
createServer((req, res) => {
  const file = normalize(join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname)));
  let st;
  try {
    if (!file.startsWith(ROOT + "/")) throw 0;
    st = statSync(file);
    if (!st.isFile()) throw 0;
  } catch {
    res.writeHead(404).end();
    return;
  }
  const type = TYPES[extname(file)] ?? "application/octet-stream";
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
  if (!m) {
    res.writeHead(200, { "content-type": type, "accept-ranges": "bytes", "content-length": st.size });
    createReadStream(file).pipe(res);
    return;
  }
  const start = m[1] ? Number(m[1]) : st.size - Number(m[2]);
  const end = m[1] && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
  res.writeHead(206, { "content-type": type, "accept-ranges": "bytes", "content-range": `bytes ${start}-${end}/${st.size}`, "content-length": end - start + 1 });
  createReadStream(file, { start, end }).pipe(res);
}).listen(Number(process.env.PORT ?? 18990), "127.0.0.1");
