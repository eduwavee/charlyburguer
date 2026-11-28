/* =====================================================================
   Sesión del panel de admin: una sola contraseña (ADMIN_PASSWORD en las
   variables de entorno de Vercel) y una cookie firmada que dura 30 días.
   Si se cambia la contraseña, todas las sesiones abiertas se cierran.
   ===================================================================== */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE = 'charlys_admin';
const DURACION = 30 * 24 * 60 * 60; // segundos

const sha = (s) => createHash('sha256').update(String(s)).digest();
const clave = () => sha('charlys-admin|' + process.env.ADMIN_PASSWORD);
const firmar = (payload) => createHmac('sha256', clave()).update(payload).digest('base64url');

export const passwordConfigurada = () => !!(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length >= 8);

export function passwordCorrecta(intento) {
  if (!passwordConfigurada() || typeof intento !== 'string') return false;
  return timingSafeEqual(sha(intento), sha(process.env.ADMIN_PASSWORD));
}

export function cookieSesion() {
  const exp = Math.floor(Date.now() / 1000) + DURACION;
  const payload = String(exp);
  const token = payload + '.' + firmar(payload);
  return `${COOKIE}=${token}; Path=/; Max-Age=${DURACION}; HttpOnly; Secure; SameSite=Strict`;
}

export function cookieCerrar() {
  return `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
}

function leerCookie(request) {
  const raw = request.headers.get('cookie') || '';
  for (const parte of raw.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === COOKIE) return v.join('=');
  }
  return '';
}

export function sesionValida(request) {
  if (!passwordConfigurada()) return false;
  const token = leerCookie(request);
  const i = token.lastIndexOf('.');
  if (i < 1) return false;
  const payload = token.slice(0, i), firma = Buffer.from(token.slice(i + 1));
  const esperada = Buffer.from(firmar(payload));
  if (firma.length !== esperada.length || !timingSafeEqual(firma, esperada)) return false;
  return +payload > Date.now() / 1000;
}

/** Para pedidos que cambian datos: sesión válida y pedido hecho desde el propio panel. */
export function autorizado(request) {
  return sesionValida(request) && request.headers.get('x-charlys-admin') === '1';
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }
  });
}
