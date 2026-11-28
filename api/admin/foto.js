/* POST /api/admin/foto  (cuerpo: la imagen, ya achicada por el panel) → { url } */
import { autorizado, json } from '../../lib/sesion.js';
import { subirArchivo } from '../../lib/almacen.js';

const MAX_BYTES = 4 * 1024 * 1024; // las funciones de Vercel aceptan hasta 4,5 MB

/* Se mira el contenido real del archivo, no lo que dice el navegador. */
function tipoDeImagen(b) {
  if (b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return ['image/webp', 'webp'];
  if (b.length > 8 && b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG') return ['image/png', 'png'];
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['image/jpeg', 'jpg'];
  return null;
}

export async function POST(request) {
  if (!autorizado(request)) return json({ error: 'La sesión venció. Volvé a entrar.' }, 401);
  const largo = +request.headers.get('content-length') || 0;
  if (largo > MAX_BYTES) return json({ error: 'La foto es demasiado pesada (máximo 4 MB).' }, 413);
  const bytes = Buffer.from(await request.arrayBuffer());
  if (!bytes.length) return json({ error: 'No llegó la foto.' }, 400);
  if (bytes.length > MAX_BYTES) return json({ error: 'La foto es demasiado pesada (máximo 4 MB).' }, 413);
  const tipo = tipoDeImagen(bytes);
  if (!tipo) return json({ error: 'El archivo no es una foto WebP, PNG o JPG.' }, 415);
  try {
    const url = await subirArchivo('fotos/foto.' + tipo[1], bytes, tipo[0]);
    return json({ ok: true, url });
  } catch (e) {
    console.error('No se pudo subir la foto', e);
    return json({ error: 'No se pudo subir la foto. Probá de nuevo.' }, 503);
  }
}
