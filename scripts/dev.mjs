/* =====================================================================
   Servidor local: npm run dev → http://localhost:3000
   Sirve la web y el panel (/admin) igual que Vercel, y corre las funciones
   de /api. Sin BLOB_READ_WRITE_TOKEN guarda la carta y las fotos en
   .local-blob/ (no toca los datos reales de la web).
   La contraseña del panel sale de ADMIN_PASSWORD en .env.local.
   ===================================================================== */
import http from 'node:http';
import { promises as fs, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
process.chdir(ROOT);

try {
  for (const linea of readFileSync(path.join(ROOT, '.env.local'), 'utf8').split('\n')) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch { /* sin .env.local */ }

const { LOCAL_BLOB_DIR } = await import('../lib/almacen.js');
const PORT = +process.env.PORT || 3000;
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8'
};
const PRIVADO = /^\/(\.|node_modules\/|lib\/|scripts\/|test\/|api\/|package)/;

async function servirArchivo(res, base, rel) {
  const file = path.resolve(base, '.' + rel);
  if (!file.startsWith(base + path.sep) && file !== base) return false;
  try {
    let f = file;
    if ((await fs.stat(f)).isDirectory()) f = path.join(f, 'index.html');
    const data = await fs.readFile(f);
    res.writeHead(200, { 'content-type': TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(data);
    return true;
  } catch { return false; }
}

async function correrApi(req, res, ruta) {
  const archivo = path.join(ROOT, ruta + '.js');
  if (!archivo.startsWith(path.join(ROOT, 'api') + path.sep)) return false;
  let mod;
  try { mod = await import(pathToFileURL(archivo).href + '?t=' + (await fs.stat(archivo)).mtimeMs); } catch { return false; }
  const handler = mod[req.method];
  if (typeof handler !== 'function') { res.writeHead(405).end(); return true; }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
  const request = new Request('http://localhost:' + PORT + req.url, {
    method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks)
  });
  const r = await handler(request);
  const out = {};
  r.headers.forEach((v, k) => { out[k] = v; });
  res.writeHead(r.status, out);
  res.end(Buffer.from(await r.arrayBuffer()));
  return true;
}

http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://x');
    const ruta = decodeURIComponent(pathname);
    if (ruta.startsWith('/api/')) {
      if (await correrApi(req, res, ruta.replace(/\/$/, ''))) return;
    } else if (ruta.startsWith('/_blob/')) {
      if (await servirArchivo(res, LOCAL_BLOB_DIR, ruta.slice(6))) return;
    } else if (!PRIVADO.test(ruta)) {
      /* /admin → admin.html, como cleanUrls en vercel.json */
      if (ruta === '/admin' && await servirArchivo(res, ROOT, '/admin.html')) return;
      if (await servirArchivo(res, ROOT, ruta === '/' ? '/index.html' : ruta)) return;
    }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('No encontrado');
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500);
    res.end('Error');
  }
}).listen(PORT, () => {
  console.log(`Charly's en http://localhost:${PORT}  ·  panel en http://localhost:${PORT}/admin`);
  console.log(process.env.BLOB_READ_WRITE_TOKEN ? '⚠ Usando Vercel Blob (datos reales)' : 'Guardando en .local-blob/ (datos de prueba)');
  if (!process.env.ADMIN_PASSWORD) console.log('⚠ Falta ADMIN_PASSWORD en .env.local: el panel no va a dejar entrar.');
});
