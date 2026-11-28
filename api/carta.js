/* GET /api/carta
   La carta que guardó el panel. La web la carga como script antes de app.js:
   window.CHARLYS_REMOTO = {...} (o null si todavía no se guardó ninguna).
   ?formato=json devuelve { carta } para el panel, siempre fresca. */
import { leerJSON } from '../lib/almacen.js';

export async function GET(request) {
  const url = new URL(request.url);
  const paraPanel = url.searchParams.get('formato') === 'json';
  let carta = null, fallo = false;
  try {
    carta = await leerJSON('carta.json');
  } catch (e) {
    console.error('No se pudo leer la carta', e);
    fallo = true;
  }

  if (paraPanel) {
    return new Response(JSON.stringify({ carta }), {
      status: fallo ? 503 : 200,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
    });
  }
  /* Para la web: si falla la lectura, la web sigue con la carta de assets/menu.js. */
  const js = 'window.CHARLYS_REMOTO=' + JSON.stringify(carta).replace(/</g, '\\u003c') + ';';
  return new Response(js, {
    status: 200,
    headers: fallo ? {
      'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store'
    } : {
      'content-type': 'application/javascript; charset=utf-8',
      /* El navegador siempre pregunta de nuevo (si no, mostraría una carta vieja hasta 5 min).
         El CDN de Vercel la guarda 30 s: los cambios del panel se ven en menos de un minuto. */
      'cache-control': 'public, max-age=0, must-revalidate',
      'vercel-cdn-cache-control': 'max-age=30, stale-while-revalidate=300'
    }
  });
}
