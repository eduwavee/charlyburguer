/* =====================================================================
   Dónde se guardan la carta y las fotos que carga el panel.

   En Vercel: Vercel Blob (necesita BLOB_READ_WRITE_TOKEN, que Vercel
   agrega solo al conectar un Blob store al proyecto).
   En la compu (npm run dev): la carpeta .local-blob/, servida en /_blob/.
   ===================================================================== */
import { promises as fs } from 'node:fs';
import path from 'node:path';

const LOCAL_DIR = path.resolve(process.cwd(), '.local-blob');
const enVercel = () => {
  if (process.env.BLOB_READ_WRITE_TOKEN) return true;
  /* En Vercel el disco es de solo lectura: sin Blob conectado no hay dónde guardar. */
  if (process.env.VERCEL) throw new Error('Falta conectar un Blob store al proyecto en Vercel (Storage → Blob).');
  return false;
};

let blobMod;
async function blob() {
  if (!blobMod) blobMod = await import('@vercel/blob');
  return blobMod;
}

function localPath(pathname) {
  const p = path.resolve(LOCAL_DIR, pathname);
  if (!p.startsWith(LOCAL_DIR + path.sep)) throw new Error('Ruta inválida');
  return p;
}

/** Lee un JSON guardado. Devuelve null si no existe. Siempre la última versión (sin caché). */
export async function leerJSON(pathname) {
  if (enVercel()) {
    const { get } = await blob();
    const r = await get(pathname, { access: 'public', useCache: false });
    if (!r || r.statusCode !== 200) return null;
    return JSON.parse(await new Response(r.stream).text());
  }
  try {
    return JSON.parse(await fs.readFile(localPath(pathname), 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

/** Guarda un JSON en una ruta fija (pisa el anterior). */
export async function guardarJSON(pathname, data) {
  const body = JSON.stringify(data);
  if (enVercel()) {
    const { put } = await blob();
    await put(pathname, body, {
      access: 'public', addRandomSuffix: false, allowOverwrite: true,
      contentType: 'application/json; charset=utf-8', cacheControlMaxAge: 60
    });
    return;
  }
  const p = localPath(pathname);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, body);
}

/** Sube un archivo con nombre único y devuelve su URL pública. */
export async function subirArchivo(pathname, bytes, contentType) {
  if (enVercel()) {
    const { put } = await blob();
    const r = await put(pathname, bytes, {
      access: 'public', addRandomSuffix: true, contentType, cacheControlMaxAge: 31536000
    });
    return r.url;
  }
  const ext = path.extname(pathname);
  const unico = pathname.slice(0, pathname.length - ext.length) + '-' + Math.random().toString(36).slice(2, 10) + ext;
  const p = localPath(unico);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, bytes);
  return '/_blob/' + unico;
}

export const LOCAL_BLOB_DIR = LOCAL_DIR;
