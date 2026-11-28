/* =====================================================================
   Dónde se guardan la carta y las fotos que carga el panel.

   En Vercel: Vercel Blob (necesita BLOB_READ_WRITE_TOKEN, que Vercel
   agrega solo al conectar un Blob store al proyecto).
   En la compu (npm run dev): la carpeta .local-blob/, servida en /_blob/.
   ===================================================================== */
import { promises as fs } from 'node:fs';
import { createHash } from 'node:crypto';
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

/* ---------------------------------------------------------------------
   Por qué hay "versiones/": el CDN de los Blob públicos guarda cada URL en
   caché, ignora los parámetros (?v=…) y get(…, { useCache: false }) solo
   saltea la caché en los Blob privados. Leer carta.json directo devolvía la
   versión anterior durante varios minutos (y el panel podía pisar lo nuevo).

   Solución: cada versión también se guarda en versiones/<nombre>-<md5>.json,
   una URL que nunca cambia de contenido. Para leer, head() (que va al origen,
   sin caché) dice el md5 de la versión actual de carta.json (el etag del Blob
   es el md5 del contenido) y se lee ese archivo.
   --------------------------------------------------------------------- */
const md5 = (texto) => createHash('md5').update(texto).digest('hex');
const limpiarEtag = (e) => String(e || '').replace(/^W\//, '').replace(/"/g, '');
const rutaVersion = (pathname, hash) => 'versiones/' + pathname.replace(/\.json$/, '') + '-' + hash + '.json';
const INMUTABLE = 31536000;

/** Lee un JSON guardado. Devuelve null si no existe. Siempre la última versión. */
export async function leerJSON(pathname) {
  if (enVercel()) {
    const { head, copy, BlobNotFoundError } = await blob();
    const existe = async (p) => {
      try { return await head(p); } catch (e) { if (e instanceof BlobNotFoundError) return null; throw e; }
    };
    const meta = await existe(pathname);
    if (!meta) return null;
    const hash = limpiarEtag(meta.etag);
    if (!/^[a-f0-9]{32}$/.test(hash)) throw new Error('Etag inesperado del Blob: ' + meta.etag);
    const ver = rutaVersion(pathname, hash);
    /* Guardados de antes de este arreglo: se crea la versión copiando dentro del Blob (desde el origen). */
    if (!(await existe(ver))) {
      await copy(meta.url, ver, { access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType: meta.contentType, cacheControlMaxAge: INMUTABLE });
    }
    const r = await fetch(new URL(meta.url).origin + '/' + ver);
    if (!r.ok) throw new Error('Blob respondió ' + r.status + ' al leer ' + ver);
    const texto = await r.text();
    if (md5(texto) !== hash) throw new Error('La versión leída de ' + pathname + ' no coincide con la actual');
    return JSON.parse(texto);
  }
  try {
    return JSON.parse(await fs.readFile(localPath(pathname), 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

/** Guarda un JSON en una ruta fija (pisa el anterior).
 *  versionado: false para archivos que nunca se leen con leerJSON (las copias de historial/). */
export async function guardarJSON(pathname, data, { versionado = true } = {}) {
  const body = JSON.stringify(data);
  if (enVercel()) {
    const { put } = await blob();
    const opciones = { access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json; charset=utf-8' };
    /* primero la versión inmutable, después el puntero: quien lea carta.json siempre encuentra su versión */
    if (versionado) await put(rutaVersion(pathname, md5(body)), body, { ...opciones, cacheControlMaxAge: INMUTABLE });
    await put(pathname, body, { ...opciones, cacheControlMaxAge: 60 });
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
