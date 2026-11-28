/* POST /api/admin/login  { password }  → abre la sesión del panel */
import { passwordConfigurada, passwordCorrecta, cookieSesion, json } from '../../lib/sesion.js';

export async function POST(request) {
  if (!passwordConfigurada()) {
    return json({ error: 'Falta configurar ADMIN_PASSWORD (mínimo 8 caracteres) en las variables de entorno.' }, 500);
  }
  let body = {};
  try { body = await request.json(); } catch { /* cuerpo vacío o roto */ }
  if (!passwordCorrecta(body.password)) {
    await new Promise((r) => setTimeout(r, 700)); // frena los intentos al azar
    return json({ error: 'Contraseña incorrecta.' }, 401);
  }
  return json({ ok: true }, 200, { 'set-cookie': cookieSesion() });
}
