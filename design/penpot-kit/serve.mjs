import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'screens');

const indexPage = async () => {
  const files = (await readdir(dir)).filter(f => f.endsWith('.svg')).sort();
  const cards = files.map(f =>
    `<a class="card" href="/${encodeURIComponent(f)}"><img loading="lazy" src="/${encodeURIComponent(f)}"><span>${f.replace(/\.svg$/, '')}</span></a>`
  ).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Getnayi — GN-2 kit preview</title><style>
  body{background:#000;color:#fff;font-family:system-ui,sans-serif;margin:0;padding:24px}
  h1{font-size:20px;margin:0 0 4px} p{color:#888;margin:0 0 20px;font-size:13px}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:16px}
  .card{display:block;color:#ccc;font-size:12px;text-decoration:none;background:#101114;border:1px solid #26282f;border-radius:14px;overflow:hidden}
  .card img{width:100%;display:block;background:#000}
  .card span{display:block;padding:8px 10px}
  .card:hover{border-color:#E8491D}
  </style></head><body><h1>Getnayi — GN-2 Penpot kit (${files.length} boards)</h1>
  <p>Preview only. Import the SVGs from design/penpot-kit/screens/ into Penpot (design.penpot.app).</p>
  <div class="grid">${cards}</div></body></html>`;
};

createServer(async (req, res) => {
  try {
    const name = decodeURIComponent(req.url.split('?')[0].replace(/^\//, ''));
    if (!name || name === 'index' || name === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(await indexPage());
    }
    const data = await readFile(join(dir, name));
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Access-Control-Allow-Origin': '*' });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('nf');
  }
}).listen(4173, () => console.log('kit on :4173'));
