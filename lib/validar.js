/* =====================================================================
   Limpia y valida la carta que manda el panel antes de guardarla.
   Todo lo que no está acá se descarta: la web solo recibe datos con la
   forma que espera assets/app.js.
   ===================================================================== */

export const CATEGORIAS_FIJAS = ['burgers', 'papas', 'sueltos'];
/* Capas que sabe dibujar el armador (LAYERS en assets/app.js). */
export const CAPAS = ['CARNES', 'carne', 'cheddar', 'tybo', 'mayonesa', 'ketchup', 'barbacoa', 'salsa', 'lechuga', 'tomate',
  'panceta', 'cebolla', 'caramelizada', 'morada', 'pepinillos', 'criolla', 'huevo'];
const QUESOS = ['cheddar', 'tybo'];

const MAX = { productos: 200, secciones: 30, agregados: 30, bytes: 300_000 };

class Invalido extends Error {}
const fallar = (msg) => { throw new Invalido(msg); };

const esObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const texto = (v, max, campo, requerido) => {
  const s = String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (requerido && !s) fallar(`Falta ${campo}.`);
  if (s.length > max) fallar(`${campo} es demasiado largo (máximo ${max} letras).`);
  return s;
};
const precio = (v, campo) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) fallar(`El precio de ${campo} no es válido.`);
  return Math.round(n);
};
const ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
const id = (v, campo) => (typeof v === 'string' && ID.test(v) ? v : fallar(`Identificador inválido en ${campo}.`));
const FECHA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const fecha = (v, campo) => {
  if (v == null || v === '') return '';
  if (typeof v !== 'string' || !FECHA.test(v)) fallar(`La fecha de ${campo} no es válida.`);
  return v;
};

/* Fotos: las del propio sitio (img/…), las subidas a Vercel Blob o las del modo local. */
const FOTO = [
  /^img\/[\w./-]+\.(webp|png|jpe?g|svg)$/i,
  /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/[\w./%-]+$/i,
  /^\/_blob\/[\w./-]+$/
];
const foto = (v, campo) => {
  if (v == null || v === '') return '';
  if (typeof v !== 'string' || v.includes('..') || !FOTO.some((r) => r.test(v))) fallar(`La foto de ${campo} no es válida.`);
  return v;
};
const alto = (v) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 50 && n <= 6000 ? n : undefined;
};

function limpiarProducto(p, categorias, agregados) {
  if (!esObj(p)) fallar('Hay un producto vacío.');
  const nombre = texto(p.nombre, 60, 'el nombre de un producto', true);
  const donde = `"${nombre}"`;
  const out = { id: id(p.id, donde), categoria: p.categoria, nombre };
  if (!categorias.has(p.categoria)) fallar(`${donde} está en una sección que no existe.`);
  const corto = texto(p.corto, 30, `el nombre corto de ${donde}`);
  if (corto) out.corto = corto;
  out.descripcion = texto(p.descripcion, 240, `la descripción de ${donde}`);

  if (Array.isArray(p.combo)) {
    /* Combo: productos de la carta a un precio de promo. Lo que lleva se revisa en limpiarCarta,
       cuando ya se conocen todos los productos. */
    if (!p.combo.length) fallar(`${donde} no lleva ningún producto.`);
    if (p.combo.length > 10) fallar(`${donde} lleva demasiados productos (máximo 10).`);
    out.combo = p.combo.map((c) => {
      if (!esObj(c)) fallar(`Lo que lleva ${donde} no es válido.`);
      const qty = Math.round(Number(c.qty));
      if (!Number.isFinite(qty) || qty < 1 || qty > 20) fallar(`Las cantidades de ${donde} van de 1 a 20.`);
      const item = { id: id(c.id, donde), qty };
      if (c.tamano != null && c.tamano !== '') {
        if (!['simple', 'doble'].includes(c.tamano)) fallar(`El tamaño en ${donde} no es válido.`);
        item.tamano = c.tamano;
      }
      if (Array.isArray(c.extras) && c.extras.length) item.extras = [...new Set(c.extras)].filter((x) => agregados.has(x));
      if (item.extras && !item.extras.length) delete item.extras;
      return item;
    });
    out.precio = precio(p.precio, donde);
  } else if (esObj(p.tamanos)) {
    out.tamanos = { simple: precio(p.tamanos.simple, donde), doble: precio(p.tamanos.doble, donde) };
  } else {
    out.precio = precio(p.precio, donde);
  }
  if (!out.combo && p.queso != null) {
    if (!QUESOS.includes(p.queso)) fallar(`El queso de ${donde} no es válido.`);
    out.queso = p.queso;
  }
  if (!out.combo && Array.isArray(p.capas) && p.capas.length) {
    if (p.capas.length > 30 || p.capas.some((c) => !CAPAS.includes(c))) fallar(`Los ingredientes de ${donde} no son válidos.`);
    if (p.capas.includes('CARNES') && !out.tamanos) fallar(`${donde} lleva carne pero no tiene precio simple y doble.`);
    out.capas = p.capas.slice();
    if (out.capas.includes('CARNES') && !out.queso) out.queso = 'cheddar';
  }
  if (!out.combo && Array.isArray(p.quitar) && p.quitar.length) {
    out.quitar = p.quitar.slice(0, 20).map((q) => {
      if (!esObj(q) || !CAPAS.includes(q.id)) fallar(`Lo que se puede sacar de ${donde} no es válido.`);
      return { id: q.id, nombre: texto(q.nombre, 40, `un ingrediente de ${donde}`, true) };
    });
  }
  if (Array.isArray(p.extras) && p.extras.length) {
    out.extras = [...new Set(p.extras)].filter((x) => agregados.has(x));
  }
  const f = foto(p.foto, donde);
  if (f) {
    out.foto = f;
    const a = alto(p.fotoAlto);
    if (a) out.fotoAlto = a;
  }
  if (esObj(p.flyer)) {
    const titulo = texto(p.flyer.titulo, 20, `el título del flyer de ${donde}`, true);
    const ff = foto(p.flyer.foto, donde);
    out.flyer = { titulo };
    if (ff) { out.flyer.foto = ff; const a = alto(p.flyer.alto); if (a) out.flyer.alto = a; }
    if (!out.foto && !out.flyer.foto) fallar(`${donde} está destacado como flyer pero no tiene foto.`);
  }
  if (out.combo) { delete out.capas; delete out.queso; delete out.quitar; delete out.extras; }
  if (p.oculto === true) out.oculto = true;
  if (p.conPapas === false) out.conPapas = false;
  /* Un producto visible a $0 se podría pedir gratis: o tiene precio, o queda oculto como borrador. */
  const sinPrecio = out.tamanos ? (!out.tamanos.simple || !out.tamanos.doble) : !out.precio;
  if (sinPrecio && !out.oculto) {
    fallar(`${donde} no tiene precio. Ponéselo, o apagá "Mostrar en la web" si todavía es un borrador.`);
  }
  return out;
}

function limpiarSeccion(s) {
  if (!esObj(s)) fallar('Hay una sección especial vacía.');
  const titulo = texto(s.titulo, 40, 'el título de una sección especial', true);
  const out = {
    id: id(s.id, `la sección "${titulo}"`),
    titulo,
    texto: texto(s.texto, 200, `el texto de "${titulo}"`),
    imagen: foto(s.imagen, `la sección "${titulo}"`),
    desde: fecha(s.desde, `inicio de "${titulo}"`),
    hasta: fecha(s.hasta, `fin de "${titulo}"`),
    activo: s.activo !== false
  };
  const a = alto(s.imagenAlto);
  if (out.imagen && a) out.imagenAlto = a;
  if (out.desde && out.hasta && out.desde > out.hasta) fallar(`En "${titulo}" la fecha de inicio es posterior a la de fin.`);
  if (CATEGORIAS_FIJAS.includes(out.id)) fallar(`La sección "${titulo}" usa un identificador reservado.`);
  return out;
}

function limpiarAgregado(x) {
  if (!esObj(x)) fallar('Hay un agregado vacío.');
  const nombre = texto(x.nombre, 50, 'el nombre de un agregado', true);
  const out = { id: id(x.id, `el agregado "${nombre}"`), nombre, precio: precio(x.precio, `"${nombre}"`) };
  if (x.capa != null) {
    const capas = [].concat(x.capa);
    if (capas.some((c) => !CAPAS.includes(c) || c === 'CARNES')) fallar(`El dibujo de "${nombre}" no es válido.`);
    out.capa = capas.length === 1 ? capas[0] : capas;
  }
  return out;
}

/** Devuelve { carta } lista para guardar, o { error } con un mensaje para mostrar en el panel. */
export function limpiarCarta(raw) {
  try {
    if (!esObj(raw)) fallar('La carta llegó vacía.');
    if (JSON.stringify(raw).length > MAX.bytes) fallar('La carta es demasiado grande.');
    const lista = (v, max, nombre) => {
      if (!Array.isArray(v)) fallar(`Faltan ${nombre}.`);
      if (v.length > max) fallar(`Hay demasiados ${nombre} (máximo ${max}).`);
      return v;
    };

    const secciones = lista(raw.secciones || [], MAX.secciones, 'secciones especiales').map(limpiarSeccion);
    const agregados = lista(raw.agregados, MAX.agregados, 'agregados').map(limpiarAgregado);
    const categorias = new Set([...CATEGORIAS_FIJAS, ...secciones.map((s) => s.id)]);
    const idsAgregados = new Set(agregados.map((x) => x.id));
    const productos = lista(raw.productos, MAX.productos, 'productos').map((p) => limpiarProducto(p, categorias, idsAgregados));

    const repetido = (arr, que) => {
      const vistos = new Set();
      arr.forEach((x) => { if (vistos.has(x.id)) fallar(`Hay dos ${que} con el mismo identificador (${x.id}).`); vistos.add(x.id); });
    };
    repetido(productos, 'productos');

    /* Cada combo tiene que usar productos fijos de la carta (no otros combos) con opciones que existen. */
    const porId = new Map(productos.map((p) => [p.id, p]));
    productos.filter((p) => p.combo).forEach((p) => {
      p.combo.forEach((c) => {
        const b = porId.get(c.id);
        if (!b || b.combo || !CATEGORIAS_FIJAS.includes(b.categoria)) fallar(`"${p.nombre}" usa un producto que ya no está en la carta. Elegí otro.`);
        if (b.tamanos) c.tamano = c.tamano || 'simple'; else delete c.tamano;
        if (c.extras) {
          c.extras = c.extras.filter((x) => (b.extras || []).includes(x));
          if (!c.extras.length) delete c.extras;
        }
      });
    });
    repetido(secciones, 'secciones');
    repetido(agregados, 'agregados');

    const d = esObj(raw.entrega) && esObj(raw.entrega.delivery) ? raw.entrega.delivery : {};
    const entrega = {
      delivery: {
        activo: d.activo !== false,
        costo: precio(d.costo ?? 0, 'el envío'),
        minimo: precio(d.minimo ?? 0, 'el pedido mínimo')
      }
    };

    return {
      carta: { version: 1, actualizado: new Date().toISOString(), entrega, agregados, secciones, productos }
    };
  } catch (e) {
    if (e instanceof Invalido) return { error: e.message };
    throw e;
  }
}
