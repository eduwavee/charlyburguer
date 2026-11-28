/* npm test — validación de la carta, sesión del panel y funciones de /api (con almacenamiento local). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

/* Cada corrida usa una carpeta temporal propia: no toca .local-blob/ ni el Blob real. */
const tmp = mkdtempSync(path.join(os.tmpdir(), 'charlys-test-'));
process.chdir(tmp);
delete process.env.BLOB_READ_WRITE_TOKEN;
process.env.ADMIN_PASSWORD = 'clave-de-prueba-123';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { limpiarCarta } = await import(path.join(ROOT, 'lib/validar.js'));
const sesion = await import(path.join(ROOT, 'lib/sesion.js'));
const apiCarta = await import(path.join(ROOT, 'api/carta.js'));
const apiLogin = await import(path.join(ROOT, 'api/admin/login.js'));
const apiGuardar = await import(path.join(ROOT, 'api/admin/carta.js'));
const apiFoto = await import(path.join(ROOT, 'api/admin/foto.js'));

/* La carta de assets/menu.js, tal cual la manda el panel la primera vez. */
function cartaBase() {
  const ctx = { window: {} };
  vm.runInNewContext(readFileSync(path.join(ROOT, 'assets/menu.js'), 'utf8'), ctx);
  const C = ctx.window.CHARLYS;
  const c = JSON.parse(JSON.stringify({ version: 1, entrega: { delivery: C.entrega.delivery }, agregados: C.agregados, secciones: C.secciones, productos: C.productos }));
  c.productos.forEach((p) => { if (p.flyer) { p.foto = p.flyer.foto; p.fotoAlto = p.flyer.alto; p.flyer = { titulo: p.flyer.titulo }; } });
  return c;
}

const req = (url, init = {}) => new Request('http://localhost' + url, init);

test('la carta de menu.js pasa la validación sin perder productos', () => {
  const base = cartaBase();
  const { carta, error } = limpiarCarta(base);
  assert.equal(error, undefined);
  assert.equal(carta.productos.length, base.productos.length);
  assert.deepEqual(carta.productos.find((p) => p.id === 'bbq').tamanos, { simple: 8500, doble: 9500 });
  assert.equal(carta.productos.find((p) => p.id === 'bbq').flyer.titulo, 'BBQ');
});

test('una promo con fechas y un producto propio se valida', () => {
  const c = cartaBase();
  c.secciones.push({ id: 'promo-ab12c', titulo: 'PROMO', texto: '2 burgers con papas', desde: '2026-11-27', hasta: '2026-11-30', activo: true });
  c.productos.push({ id: 'promo-dos', categoria: 'promo-ab12c', nombre: 'Promo 2 Crunchy', descripcion: 'Dos crunchy simples con papas', precio: 15000 });
  const { carta, error } = limpiarCarta(c);
  assert.equal(error, undefined);
  assert.equal(carta.secciones[0].hasta, '2026-11-30');
  assert.equal(carta.productos.at(-1).precio, 15000);
});

test('rechaza datos peligrosos o rotos con un mensaje claro', () => {
  const casos = [
    [(c) => { c.productos[0].foto = 'javascript:alert(1)'; }, /foto/],
    [(c) => { c.productos[0].foto = 'https://otro-sitio.com/x.png'; }, /foto/],
    [(c) => { c.productos[0].tamanos.simple = -5; }, /precio/],
    [(c) => { c.productos[0].capas = ['<script>']; }, /ingredientes/],
    [(c) => { c.productos[0].categoria = 'no-existe'; }, /sección que no existe/],
    [(c) => { c.productos[1].id = c.productos[0].id; }, /mismo identificador/],
    [(c) => { c.secciones.push({ id: 'x', titulo: 'X', desde: '2026-12-10', hasta: '2026-12-01' }); }, /posterior/],
    [(c) => { c.productos[0].flyer = { titulo: 'X' }; delete c.productos[0].foto; }, /no tiene foto/],
    [(c) => { c.productos[0].tamanos.doble = 0; }, /no tiene precio/],
    [(c) => { c.productos.push({ id: 'nuevo-x', categoria: 'papas', nombre: 'Nuevo producto', precio: 0 }); }, /"Nuevo producto" no tiene precio/]
  ];
  for (const [romper, msg] of casos) {
    const c = cartaBase();
    romper(c);
    const r = limpiarCarta(c);
    assert.match(r.error || '', msg);
  }
});

test('combos: productos de la carta a precio de promo', () => {
  const c = cartaBase();
  c.secciones.push({ id: 'promo-c1', titulo: 'PROMO' });
  c.productos.push({ id: 'promo-cheese', categoria: 'promo-c1', nombre: 'Promo 2 Queso simples', precio: 16000,
    combo: [{ id: 'queso', tamano: 'simple', qty: 2, extras: ['cheddar-papas', 'inventado'] }, { id: 'pepsi', tamano: 'doble', qty: 1 }],
    tamanos: { simple: 1, doble: 2 }, capas: ['CARNES'] });
  const { carta, error } = limpiarCarta(c);
  assert.equal(error, undefined);
  const p = carta.productos.at(-1);
  assert.deepEqual(p.combo, [{ id: 'queso', tamano: 'simple', qty: 2, extras: ['cheddar-papas'] }, { id: 'pepsi', qty: 1 }]);
  assert.equal(p.precio, 16000);
  assert.equal(p.tamanos, undefined);
  assert.equal(p.capas, undefined);

  const roto = cartaBase();
  roto.secciones.push({ id: 'promo-c1', titulo: 'PROMO' });
  roto.productos.push({ id: 'promo-x', categoria: 'promo-c1', nombre: 'Promo vieja', precio: 9000, combo: [{ id: 'lomo', qty: 1 }] });
  assert.match(limpiarCarta(roto).error, /ya no está en la carta/);

  const sinNada = cartaBase();
  sinNada.secciones.push({ id: 'promo-c1', titulo: 'PROMO' });
  sinNada.productos.push({ id: 'promo-y', categoria: 'promo-c1', nombre: 'Promo vacía', precio: 9000, combo: [] });
  assert.match(limpiarCarta(sinNada).error, /no lleva ningún producto/);
});

test('un producto oculto sin precio se puede guardar como borrador', () => {
  const c = cartaBase();
  c.productos.push({ id: 'borrador-x', categoria: 'papas', nombre: 'Papas nuevas', precio: 0, oculto: true });
  assert.equal(limpiarCarta(c).error, undefined);
});

test('el texto se limpia y los campos desconocidos se descartan', () => {
  const c = cartaBase();
  c.productos[0].nombre = '  Charly\'s\n con   Queso ';
  c.productos[0].hackeo = 'x';
  const { carta } = limpiarCarta(c);
  assert.equal(carta.productos[0].nombre, "Charly's con Queso");
  assert.equal('hackeo' in carta.productos[0], false);
});

test('login, guardar y leer la carta de punta a punta', async () => {
  const mal = await apiLogin.POST(req('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: 'otra' }) }));
  assert.equal(mal.status, 401);

  const ok = await apiLogin.POST(req('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: 'clave-de-prueba-123' }) }));
  assert.equal(ok.status, 200);
  const cookie = ok.headers.get('set-cookie').split(';')[0];
  assert.match(ok.headers.get('set-cookie'), /HttpOnly/);

  /* sin el encabezado del panel no deja guardar, aunque tenga la cookie */
  const sinHeader = await apiGuardar.PUT(req('/api/admin/carta', { method: 'PUT', headers: { cookie }, body: JSON.stringify({ carta: cartaBase() }) }));
  assert.equal(sinHeader.status, 401);
  const sinCookie = await apiGuardar.PUT(req('/api/admin/carta', { method: 'PUT', headers: { 'x-charlys-admin': '1' }, body: JSON.stringify({ carta: cartaBase() }) }));
  assert.equal(sinCookie.status, 401);

  const vacia = await apiCarta.GET(req('/api/carta'));
  assert.equal(await vacia.text(), 'window.CHARLYS_REMOTO=null;');

  const c = cartaBase();
  c.productos[0].tamanos.simple = 7900;
  const guardar = await apiGuardar.PUT(req('/api/admin/carta', { method: 'PUT', headers: { cookie, 'x-charlys-admin': '1' }, body: JSON.stringify({ carta: c }) }));
  assert.equal(guardar.status, 200);

  const js = await (await apiCarta.GET(req('/api/carta'))).text();
  const ctx = { window: {} };
  vm.runInNewContext(js, ctx);
  assert.equal(ctx.window.CHARLYS_REMOTO.productos[0].tamanos.simple, 7900);

  /* el segundo guardado deja una copia del anterior en historial/ */
  c.productos[0].tamanos.simple = 8100;
  await apiGuardar.PUT(req('/api/admin/carta', { method: 'PUT', headers: { cookie, 'x-charlys-admin': '1' }, body: JSON.stringify({ carta: c }) }));
  const json = await (await apiCarta.GET(req('/api/carta?formato=json'))).json();
  assert.equal(json.carta.productos[0].tamanos.simple, 8100);
  const { readdirSync } = await import('node:fs');
  assert.equal(readdirSync(path.join(tmp, '.local-blob/historial')).length, 1);

  /* un "</script>" en un nombre no rompe el script de la web */
  c.productos[0].nombre = '</script><b>';
  await apiGuardar.PUT(req('/api/admin/carta', { method: 'PUT', headers: { cookie, 'x-charlys-admin': '1' }, body: JSON.stringify({ carta: c }) }));
  assert.doesNotMatch(await (await apiCarta.GET(req('/api/carta'))).text(), /<\/script>/);
});

test('fotos: acepta imágenes reales y rechaza otros archivos', async () => {
  const ok = await apiLogin.POST(req('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: 'clave-de-prueba-123' }) }));
  const headers = { cookie: ok.headers.get('set-cookie').split(';')[0], 'x-charlys-admin': '1' };
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a0c0b7a60000000049454e44ae426082', 'hex');
  const r = await apiFoto.POST(req('/api/admin/foto', { method: 'POST', headers: { ...headers, 'content-type': 'image/png' }, body: png }));
  assert.equal(r.status, 200);
  const { url } = await r.json();
  assert.match(url, /^\/_blob\/fotos\/foto-[a-z0-9]+\.png$/);
  assert.equal(limpiarCarta({ ...cartaBase(), productos: [{ ...cartaBase().productos[0], foto: url }] }).error, undefined);

  const html = await apiFoto.POST(req('/api/admin/foto', { method: 'POST', headers: { ...headers, 'content-type': 'image/png' }, body: '<html>hola</html>' }));
  assert.equal(html.status, 415);
});

test('la cookie no se puede falsificar ni sirve con otra contraseña', () => {
  const token = sesion.cookieSesion().split(';')[0];
  const r = (cookie) => req('/', { headers: { cookie } });
  assert.equal(sesion.sesionValida(r(token)), true);
  assert.equal(sesion.sesionValida(r(token.replace(/\.\w/, '.x'))), false);
  assert.equal(sesion.sesionValida(r('charlys_admin=9999999999.firmafalsa')), false);
  process.env.ADMIN_PASSWORD = 'otra-clave-distinta';
  assert.equal(sesion.sesionValida(r(token)), false);
  process.env.ADMIN_PASSWORD = 'clave-de-prueba-123';
});

test.after(() => rmSync(tmp, { recursive: true, force: true }));
