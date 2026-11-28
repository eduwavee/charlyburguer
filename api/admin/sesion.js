/* GET /api/admin/sesion → { ok } si la sesión del panel sigue abierta */
import { sesionValida, passwordConfigurada, json } from '../../lib/sesion.js';

export function GET(request) {
  return json({ ok: sesionValida(request), configurado: passwordConfigurada() });
}
