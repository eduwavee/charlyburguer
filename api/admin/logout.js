/* POST /api/admin/logout → cierra la sesión del panel */
import { cookieCerrar, json } from '../../lib/sesion.js';

export function POST() {
  return json({ ok: true }, 200, { 'set-cookie': cookieCerrar() });
}
