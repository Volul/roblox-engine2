// Tiny static server for dist/ (WebCodecs & OfflineAudio need http://localhost, a secure context)
import http from "node:http"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url"; import path from "node:path";
export function serve(port = 0) {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist/index.html");
  const srv = http.createServer((_, res) => { res.writeHead(200, { "content-type": "text/html" }); res.end(readFileSync(file)); });
  return new Promise((r) => srv.listen(port, "127.0.0.1", () => r({ srv, url: `http://127.0.0.1:${srv.address().port}/?headless` })));
}
