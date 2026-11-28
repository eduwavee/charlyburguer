/* PUT /api/admin/carta  { carta } → valida y guarda la carta.
   Antes de pisarla deja una copia en historial/ por si hay que volver atrás. */
import { autorizado, json } from '../../lib/sesion.js';
import { leerJSON, guardarJSON } from '../../lib/almacen.js';
import { limpiarCarta } from '../../lib/validar.js';

export async function PUT(request) {
  if (!autorizado(request)) return json({ error: 'La sesión venció. Volvé a entrar.' }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'No llegaron los datos.' }, 400); }
  const { carta, error } = limpiarCarta(body && body.carta);
  if (error) return json({ error }, 422);

  try {
    const anterior = await leerJSON('carta.json');
    if (anterior) await guardarJSON('historial/carta-' + (anterior.actualizado || new Date().toISOString()).replace(/[:.]/g, '-') + '.json', anterior, { versionado: false });
    await guardarJSON('carta.json', carta);
  } catch (e) {
    console.error('No se pudo guardar la carta', e);
    return json({ error: 'No se pudo guardar. Probá de nuevo en un rato.' }, 503);
  }
  return json({ ok: true, carta });
}
