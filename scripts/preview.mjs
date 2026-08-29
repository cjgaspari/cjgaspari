// Live GitHub-styled preview server for the profile README.
// Renders README.md with GitHub-Flavored Markdown and github-markdown-css,
// and auto-reloads the browser when the file changes on disk.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { Marked } from "marked";
import { gfmHeadingId } from "marked-gfm-heading-id";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, "..");
const readmePath = join(repoRoot, "README.md");
const cssPath = join(
  repoRoot,
  "node_modules",
  "github-markdown-css",
  "github-markdown.css",
);

const HOST = process.env.HOST ?? "0.0.0.0";
const PORT = Number(process.env.PORT ?? 4321);

const marked = new Marked({ gfm: true, breaks: false });
marked.use(gfmHeadingId());

async function readmeMtime() {
  return (await stat(readmePath)).mtimeMs;
}

function page(bodyHtml, mtime) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>README preview</title>
<link rel="stylesheet" href="/github-markdown.css" />
<style>
  body { margin: 0; background: #0d1117; }
  .markdown-body {
    box-sizing: border-box;
    min-width: 200px;
    max-width: 980px;
    margin: 0 auto;
    padding: 45px;
  }
</style>
</head>
<body>
<article class="markdown-body" data-color-mode="dark" data-dark-theme="dark">
${bodyHtml}
</article>
<script>
  const initial = ${JSON.stringify(String(mtime))};
  async function poll() {
    try {
      const res = await fetch("/status");
      const { mtime } = await res.json();
      if (String(mtime) !== initial) location.reload();
    } catch (_) {}
    setTimeout(poll, 1000);
  }
  poll();
</script>
</body>
</html>`;
}

const server = createServer(async (req, res) => {
  try {
    if (req.url === "/status") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ mtime: await readmeMtime() }));
      return;
    }
    if (req.url === "/github-markdown.css") {
      const css = await readFile(cssPath, "utf8");
      res.writeHead(200, { "content-type": "text/css" });
      res.end(css);
      return;
    }
    if (req.url === "/healthz") {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("ok");
      return;
    }
    const source = await readFile(readmePath, "utf8");
    const html = marked.parse(source);
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(page(html, await readmeMtime()));
  } catch (err) {
    res.writeHead(500, { "content-type": "text/plain" });
    res.end(`Preview error: ${err.message}`);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`README preview running at http://localhost:${PORT}`);
});
