/* =====================================================================
   CHARLY'S — panel de la carta (/admin)
   Edita productos, precios, fotos, agregados, envío y las secciones
   especiales (promos, burgers de temporada). Guarda en /api/admin/carta;
   la web lo toma de /api/carta.
   ===================================================================== */
(function () {
  'use strict';

  var BASE = window.CHARLYS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var nf = new Intl.NumberFormat('es-AR');
  var money = function (n) { return '$' + nf.format(Math.round(+n || 0)); };
  var icon = function (id) { return '<svg class="ico" aria-hidden="true"><use href="#i-' + id + '"/></svg>'; };
  var rand = function () { return Math.random().toString(36).slice(2, 7); };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };

  var CATS = [
    { id: 'burgers', titulo: 'Hamburguesas', nuevo: 'Agregar hamburguesa', burger: true },
    { id: 'papas', titulo: 'Porciones de papas', nuevo: 'Agregar porción de papas' },
    { id: 'sueltos', titulo: 'Bebidas y potes', nuevo: 'Agregar bebida o pote' }
  ];
  var FIJAS = CATS.map(function (c) { return c.id; });

  /* Ingredientes que sabe dibujar el armador, en el orden en que se apilan (de abajo hacia arriba). */
  var INGREDIENTES = [
    ['mayonesa', 'mayonesa'], ['ketchup', 'ketchup'], ['barbacoa', 'salsa barbacoa'], ['salsa', 'salsa especial'],
    ['lechuga', 'lechuga'], ['tomate', 'tomate'], ['CARNES', 'carne y queso'],
    ['panceta', 'bacon'], ['cebolla', 'cebolla crunchy'], ['caramelizada', 'cebolla caramelizada'], ['morada', 'cebolla morada'],
    ['pepinillos', 'pepinillos'], ['criolla', 'salsa criolla'], ['huevo', 'huevo frito']
  ];
  var ING_NOMBRE = {};
  INGREDIENTES.forEach(function (i) { ING_NOMBRE[i[0]] = i[1]; });
  var ING_ORDEN = INGREDIENTES.map(function (i) { return i[0]; });

  var carta = null, guardada = '', tab = 'carta', abiertos = {}, ocupado = false, subiendo = {};

  /* ------------------------------------------------------------ fechas */
  var TZ = (BASE && BASE.local && BASE.local.zonaHoraria) || 'America/Argentina/Tucuman';
  function hoy() {
    var d = new Date(Date.now() - 6 * 3600 * 1000);   // igual que la web: el día comercial arranca a las 6
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); }
    catch (e) { return d.toISOString().slice(0, 10); }
  }
  var fechaCorta = function (iso) { var a = iso.split('-'); return +a[2] + '/' + +a[1] + '/' + a[0].slice(2); };

  function estado(s) {
    var h = hoy();
    var vacia = !s.imagen && !carta.productos.some(function (p) { return p.categoria === s.id && !p.oculto; });
    if (s.activo === false) return { cls: 'is-off', txt: 'Apagada' };
    if (s.hasta && s.hasta < h) return { cls: 'is-done', txt: 'Terminó el ' + fechaCorta(s.hasta) };
    if (s.desde && s.desde > h) return { cls: 'is-soon', txt: 'Empieza el ' + fechaCorta(s.desde) };
    if (vacia) return { cls: 'is-off', txt: 'Vacía: no se muestra' };
    return { cls: 'is-live', txt: 'En la web' + (s.hasta ? ' hasta el ' + fechaCorta(s.hasta) : '') };
  }

  /* ------------------------------------------------------------ datos */
  /* La primera vez (sin carta guardada) se parte de assets/menu.js. */
  function desdeMenu() {
    return {
      version: 1,
      entrega: { delivery: { activo: BASE.entrega.delivery.activo, costo: BASE.entrega.delivery.costo, minimo: BASE.entrega.delivery.minimo || 0 } },
      agregados: clone(BASE.agregados),
      secciones: clone(BASE.secciones || []),
      productos: clone(BASE.productos)
    };
  }

  function normalizar(c) {
    c.secciones = c.secciones || [];
    c.productos.forEach(function (p) {
      if (p.flyer && p.flyer.foto) {
        if (!p.foto) { p.foto = p.flyer.foto; p.fotoAlto = p.flyer.alto; }
        p.flyer = { titulo: p.flyer.titulo };
      }
    });
    return c;
  }

  var buscar = function (lista, id) { return lista.filter(function (x) { return x.id === id; })[0]; };
  /* data-ref="p:id" (producto), "s:id" (sección), "x:id" (agregado), "e" (envío) */
  function objeto(ref) {
    var t = ref.slice(0, 1), id = ref.slice(2);
    if (t === 'p') return buscar(carta.productos, id);
    if (t === 's') return buscar(carta.secciones, id);
    if (t === 'x') return buscar(carta.agregados, id);
    if (t === 'e') return carta.entrega.delivery;
    return null;
  }

  /* ------------------------------------------------------------ combos */
  /* Un combo es una promo armada con productos de la carta: [{ id, tamano, qty, extras }] + precio. */
  var deCarta = function () { return carta.productos.filter(function (p) { return FIJAS.indexOf(p.categoria) > -1 && !p.combo; }); };
  var cortoDe = function (b) {
    var t = (b.corto || b.nombre).replace(/^Charly['’]s\s+/i, '').replace(/^con\s+/i, '');
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  var agregadoDe = function (id) { return buscar(carta.agregados, id); };

  function comboSuelto(p) {
    return (p.combo || []).reduce(function (t, c) {
      var b = buscar(carta.productos, c.id);
      if (!b) return t;
      var u = b.tamanos ? (b.tamanos[c.tamano || 'simple'] || 0) : (b.precio || 0);
      (c.extras || []).forEach(function (x) { var a = agregadoDe(x); if (a) u += a.precio; });
      return t + u * (c.qty || 1);
    }, 0);
  }

  function comboNombre(p) {
    var partes = (p.combo || []).map(function (c) {
      var b = buscar(carta.productos, c.id);
      if (!b) return '';
      var tam = b.tamanos ? ' ' + (c.tamano || 'simple') + (c.qty > 1 ? 's' : '') : '';
      return (c.qty > 1 ? c.qty + ' ' : '') + cortoDe(b) + tam;
    }).filter(Boolean);
    return ('Promo ' + partes.join(' + ')).slice(0, 60);
  }

  function comboDesc(p) {
    var conBurger = false;
    var partes = (p.combo || []).map(function (c) {
      var b = buscar(carta.productos, c.id);
      if (!b) return '';
      if (b.categoria === 'burgers') conBurger = true;
      var extras = (c.extras || []).map(agregadoDe).filter(Boolean).map(function (a) { return a.nombre.toLowerCase(); });
      return c.qty + '× ' + b.nombre + (b.tamanos ? ' ' + (c.tamano || 'simple') : '') + (extras.length ? ' con ' + extras.join(' y ') : '');
    }).filter(Boolean);
    return (partes.join(', ') + '.' + (conBurger ? ' Cada burger sale con sus papas.' : '')).slice(0, 240);
  }

  function ahorroTexto(p) {
    var suelto = comboSuelto(p);
    if (!p.precio) return 'Por separado sale ' + money(suelto) + '. Poné el precio de la promo.';
    if (p.precio < suelto) return 'Por separado sale ' + money(suelto) + ': el cliente ahorra ' + money(suelto - p.precio) + '.';
    return 'Ojo: por separado sale ' + money(suelto) + ', igual o menos que la promo.';
  }

  /* Nombre y descripción siguen a lo que lleva el combo mientras no los hayas escrito a mano. */
  function sugerencias(p) { return { nombre: comboNombre(p), descripcion: comboDesc(p) }; }
  function aplicarSugerencias(p, antes) {
    var ahora = sugerencias(p);
    if (!p.nombre || p.nombre === antes.nombre || p.nombre === 'Nuevo producto') p.nombre = ahora.nombre;
    if (!p.descripcion || p.descripcion === antes.descripcion) p.descripcion = ahora.descripcion;
  }

  /* Foto para mostrar: la propia o, en un combo, la de lo primero que tenga foto. */
  function fotoDe(p) {
    if (p.foto || !p.combo) return p.foto || '';
    var b = p.combo.map(function (c) { return buscar(carta.productos, c.id); }).filter(function (x) { return x && x.foto; })[0];
    return b ? b.foto : '';
  }

  function comboEditor(p) {
    var opciones = function (sel) {
      return CATS.map(function (c) {
        var items = deCarta().filter(function (b) { return b.categoria === c.id; });
        if (!items.length) return '';
        return '<optgroup label="' + esc(c.titulo) + '">' + items.map(function (b) {
          return '<option value="' + esc(b.id) + '"' + (b.id === sel ? ' selected' : '') + '>' + esc(b.nombre) + (b.oculto ? ' (oculto)' : '') + '</option>';
        }).join('') + '</optgroup>';
      }).join('');
    };
    var filas = p.combo.map(function (c, i) {
      var b = buscar(carta.productos, c.id) || {};
      var extras = (b.extras || []).map(agregadoDe).filter(Boolean);
      return '<div class="combo-row">' +
        '<div class="combo-top">' +
          '<label class="visually-hidden" for="cq-' + p.id + '-' + i + '">Cantidad</label>' +
          '<input class="inp combo-qty" id="cq-' + p.id + '-' + i + '" type="number" inputmode="numeric" min="1" max="20" data-combo="qty" data-i="' + i + '" value="' + c.qty + '">' +
          '<span class="combo-x" aria-hidden="true">×</span>' +
          '<label class="visually-hidden" for="cp-' + p.id + '-' + i + '">Producto</label>' +
          '<select class="inp" id="cp-' + p.id + '-' + i + '" data-combo="id" data-i="' + i + '">' + opciones(c.id) + '</select>' +
          (p.combo.length > 1 ? '<button class="icon-btn" type="button" data-accion="combo-quitar" data-i="' + i + '" aria-label="Sacar del combo">' + icon('trash') + '</button>' : '') +
        '</div>' +
        (b.tamanos ? '<div class="seg" role="group" aria-label="Tamaño">' + ['simple', 'doble'].map(function (t) {
          var on = (c.tamano || 'simple') === t;
          return '<button type="button" class="seg-btn' + (on ? ' is-on' : '') + '" data-accion="combo-tamano" data-i="' + i + '" data-valor="' + t + '" aria-pressed="' + on + '">' + (t === 'simple' ? 'Simple' : 'Doble') + ' <small>' + money(b.tamanos[t]) + '</small></button>';
        }).join('') + '</div>' : '') +
        (extras.length ? '<div class="ings">' + extras.map(function (a) {
          var on = (c.extras || []).indexOf(a.id) > -1;
          return '<button type="button" class="ing' + (on ? ' is-on' : '') + '" data-accion="combo-extra" data-i="' + i + '" data-extra="' + a.id + '" aria-pressed="' + on + '">+ ' + esc(a.nombre) + '</button>';
        }).join('') + '</div>' : '') +
      '</div>';
    }).join('');
    return '<div class="fld"><span class="fld-label">Qué lleva</span>' +
      '<span class="fld-help">Productos de la carta. Si ocultás alguno, la promo también deja de mostrarse.</span>' +
      '<div class="combo-rows">' + filas + '</div>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-accion="combo-sumar">' + icon('plus') + 'Sumar otro producto de la carta</button></div>';
  }

  var hayCambios = function () { return !!carta && JSON.stringify(carta) !== guardada; };

  /* ------------------------------------------------------------ servidor */
  function api(path, opts) {
    opts = opts || {};
    var headers = { 'x-charlys-admin': '1' };
    var body = opts.body;
    if (body && !(body instanceof Blob)) { headers['content-type'] = 'application/json'; body = JSON.stringify(body); }
    else if (body) headers['content-type'] = body.type || 'application/octet-stream';
    return fetch(path, { method: opts.method || 'GET', headers: headers, body: body, credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (data) {
          if (r.status === 401 && !opts.esLogin) { mostrarLogin('Tu sesión venció. Volvé a entrar' + (hayCambios() ? ': los cambios siguen acá y podés guardarlos después.' : '.')); }
          if (!r.ok) { var e = new Error(data.error || 'Algo falló (' + r.status + '). Probá de nuevo.'); e.status = r.status; throw e; }
          return data;
        });
      });
  }

  /* ------------------------------------------------------------ toast */
  var toastTimer;
  function toast(msg) {
    var t = $('#toast');
    t.innerHTML = icon('check') + '<span>' + esc(msg) + '</span>';
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 3600);
  }

  /* ------------------------------------------------------------ entrada */
  function mostrarLogin(msg) {
    $('#login').hidden = false;
    $('#app').hidden = !carta;   // si había una carta cargada, queda debajo para no perder cambios
    if (carta) $('#app').setAttribute('inert', '');
    var e = $('#loginError');
    e.hidden = !msg;
    e.textContent = msg || '';
    setTimeout(function () { $('#loginPass').focus(); }, 30);
  }

  $('#loginForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var btn = $('#loginBtn');
    btn.disabled = true;
    api('/api/admin/login', { method: 'POST', esLogin: true, body: { password: $('#loginPass').value } })
      .then(function () {
        $('#loginPass').value = '';
        $('#login').hidden = true;
        $('#app').removeAttribute('inert');
        if (carta) { $('#app').hidden = false; return; }
        return cargar();
      })
      .catch(function (e) {
        var el = $('#loginError');
        el.hidden = false;
        el.textContent = e.message;
        $('#loginPass').select();
      })
      .then(function () { btn.disabled = false; });
  });

  $('#logoutBtn').addEventListener('click', function () {
    if (hayCambios() && !confirm('Tenés cambios sin guardar. ¿Salir igual?')) return;
    api('/api/admin/logout', { method: 'POST' }).catch(function () {}).then(function () {
      carta = null; guardada = '';
      $('#app').hidden = true;
      mostrarLogin('');
    });
  });

  function cargar() {
    $('#panel').innerHTML = '<p class="adm-loading">Cargando la carta…</p>';
    $('#app').hidden = false;
    return api('/api/carta?formato=json').then(function (data) {
      carta = normalizar(data.carta ? data.carta : desdeMenu());
      guardada = JSON.stringify(carta);
      render();
    }).catch(function (e) {
      if (e.status === 401) return;
      $('#panel').innerHTML = '<p class="adm-loading">' + esc(e.message) + '</p>';
    });
  }

  /* ------------------------------------------------------------ pantallas */
  function render() {
    $$('.adm-tab').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.tab === tab);
      b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false');
    });
    var panel = $('#panel'), y = window.scrollY;
    if (tab === 'carta') panel.innerHTML = pantallaCarta();
    else if (tab === 'especiales') panel.innerHTML = pantallaEspeciales();
    else panel.innerHTML = pantallaExtras();
    window.scrollTo(0, y);
    actualizarBarra();
  }

  function pantallaCarta() {
    return '<p class="adm-intro">Tocá un producto para cambiar nombre, precios o foto. Lo que ocultes deja de verse en la web y en el asistente, pero queda guardado acá.</p>' +
      CATS.map(function (c) {
        var items = carta.productos.filter(function (p) { return p.categoria === c.id; });
        return '<section class="adm-sec">' +
          '<h2 class="adm-h2">' + esc(c.titulo) + '</h2>' +
          '<div class="cards">' + items.map(function (p, i) { return productoCard(p, { burger: c.burger, flyer: c.burger, primero: i === 0, ultimo: i === items.length - 1 }); }).join('') + '</div>' +
          '<button class="btn btn-ghost btn-add" type="button" data-accion="nuevo-producto" data-cat="' + c.id + '">' + icon('plus') + esc(c.nuevo) + '</button>' +
        '</section>';
      }).join('');
  }

  function pantallaEspeciales() {
    var h = hoy();
    var orden = carta.secciones.slice().sort(function (a, b) {
      var ea = estado(a).cls, eb = estado(b).cls, peso = { 'is-live': 0, 'is-soon': 1, 'is-off': 2, 'is-done': 3 };
      return (peso[ea] - peso[eb]) || String(b.desde || '').localeCompare(String(a.desde || ''));
    });
    return '<p class="adm-intro">Cada sección aparece arriba de la carta y en el asistente <strong>solo entre las fechas que pongas</strong>. Cuando termina se esconde sola y queda guardada acá: para repetirla, duplicala o cambiale las fechas.</p>' +
      '<div class="cards">' + orden.map(seccionCard).join('') + '</div>' +
      '<div class="adm-add-row">' +
        '<button class="btn btn-blue btn-add" type="button" data-accion="nueva-seccion" data-titulo="PROMO">' + icon('plus') + 'Nueva promo</button>' +
        '<button class="btn btn-ghost btn-add" type="button" data-accion="nueva-seccion" data-titulo="">' + icon('plus') + 'Nueva sección especial</button>' +
      '</div>' +
      (orden.length ? '' : '<p class="adm-empty">Todavía no hay promos. Ejemplo: una "PROMO" de 2 burgers con papas del ' + fechaCorta(h) + ' al domingo, o unas "Especiales de Halloween" del 25/10 al 31/10.</p>');
  }

  function pantallaExtras() {
    var d = carta.entrega.delivery;
    return '<section class="adm-sec">' +
        '<h2 class="adm-h2">Agregados</h2>' +
        '<p class="adm-intro">Se suman al armar una burger. Carne y huevo se dibujan en el armador; los nuevos solo suman el precio.</p>' +
        '<div class="rows">' + carta.agregados.map(function (x) {
          return '<div class="row-edit" data-ref="x:' + x.id + '">' +
            campoTexto('nombre', 'Nombre', x.nombre, 50) +
            campoPrecio('precio', 'Precio', x.precio) +
            '<button class="icon-btn" type="button" data-accion="borrar-agregado" aria-label="Eliminar ' + esc(x.nombre) + '">' + icon('trash') + '</button>' +
          '</div>';
        }).join('') + '</div>' +
        '<button class="btn btn-ghost btn-add" type="button" data-accion="nuevo-agregado">' + icon('plus') + 'Agregar un agregado</button>' +
      '</section>' +
      '<section class="adm-sec" data-ref="e">' +
        '<h2 class="adm-h2">Delivery</h2>' +
        interruptor('activo', 'Hacemos delivery', d.activo !== false) +
        '<div class="grid2">' + campoPrecio('costo', 'Costo del envío', d.costo) + campoPrecio('minimo', 'Pedido mínimo', d.minimo, 'sin contar el envío; 0 = sin mínimo') + '</div>' +
      '</section>' +
      '<p class="adm-foot">Horarios, alias de pago y WhatsApp no se cambian desde el panel. Si cambian, avisale a quien mantiene la web.</p>';
  }

  /* ------------------------------------------------------------ piezas */
  function campoTexto(campo, label, valor, max, opts) {
    opts = opts || {};
    var input = opts.area
      ? '<textarea class="inp" data-campo="' + campo + '" maxlength="' + max + '" rows="3">' + esc(valor) + '</textarea>'
      : '<input class="inp" type="text" data-campo="' + campo + '" maxlength="' + max + '" value="' + esc(valor) + '"' + (opts.ph ? ' placeholder="' + esc(opts.ph) + '"' : '') + '>';
    return '<label class="fld' + (opts.cls ? ' ' + opts.cls : '') + '"><span class="fld-label">' + esc(label) + '</span>' + input +
      (opts.ayuda ? '<span class="fld-help">' + esc(opts.ayuda) + '</span>' : '') + '</label>';
  }

  function campoPrecio(campo, label, valor, ayuda) {
    return '<label class="fld fld-precio"><span class="fld-label">' + esc(label) + '</span>' +
      '<span class="inp-money"><span aria-hidden="true">$</span><input class="inp" type="number" inputmode="numeric" min="0" step="50" data-campo="' + campo + '" data-tipo="num" value="' + esc(valor == null ? '' : valor) + '"></span>' +
      (ayuda ? '<span class="fld-help">' + esc(ayuda) + '</span>' : '') + '</label>';
  }

  function campoFecha(campo, label, valor) {
    return '<label class="fld"><span class="fld-label">' + esc(label) + '</span>' +
      /* sin data-render: Chrome avisa "change" a mitad de escribir el año y redibujar cortaría lo que se está tecleando */
      '<input class="inp" type="date" data-campo="' + campo + '" value="' + esc(valor || '') + '"></label>';
  }

  function interruptor(campo, label, on, opts) {
    opts = opts || {};
    return '<label class="switch"><input type="checkbox" data-campo="' + campo + '" data-tipo="' + (opts.invertido ? 'noBool' : 'bool') + '"' +
      (opts.render ? ' data-render' : '') + (on ? ' checked' : '') + '><span class="switch-ui" aria-hidden="true"></span><span>' + esc(label) +
      (opts.ayuda ? '<small>' + esc(opts.ayuda) + '</small>' : '') + '</span></label>';
  }

  function fotoBloque(url, opts) {
    var cargando = subiendo[opts.clave];
    return '<div class="fld"><span class="fld-label">' + esc(opts.label) + '</span>' +
      '<div class="foto' + (opts.poster ? ' is-poster' : '') + '">' +
        '<div class="foto-prev' + (!url && opts.previa ? ' is-previa' : '') + '">' + (url || opts.previa ? '<img src="' + esc(url || opts.previa) + '" alt="">' : icon('photo')) + (cargando ? '<span class="foto-busy">Subiendo…</span>' : '') + '</div>' +
        '<div class="foto-btns">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-accion="foto" data-campo="' + opts.campo + '"' + (cargando ? ' disabled' : '') + '>' + icon('photo') + (url ? 'Cambiar' : 'Subir foto') + '</button>' +
          (url ? '<button class="btn btn-ghost btn-sm" type="button" data-accion="quitar-foto" data-campo="' + opts.campo + '">Quitar</button>' : '') +
          '<span class="fld-help">' + esc(opts.ayuda) + '</span>' +
        '</div>' +
      '</div></div>';
  }

  function preciosTexto(p) {
    return p.tamanos ? money(p.tamanos.simple) + ' · ' + money(p.tamanos.doble) : money(p.precio);
  }

  function resumenProducto(p) {
    var foto = fotoDe(p);
    return '<span class="card-thumb">' + (foto ? '<img src="' + esc(foto) + '" alt="">' : '') + '</span>' +
      '<span class="card-main"><b>' + esc(p.nombre || 'Sin nombre') + '</b>' +
        '<span class="card-sub">' + esc(preciosTexto(p)) +
          (p.combo ? ' <span class="pill is-soon">Combo</span>' : '') +
          (p.oculto ? ' <span class="pill is-off">Oculto</span>' : '') +
          (p.flyer && FIJAS.indexOf(p.categoria) > -1 ? ' <span class="pill is-soon">Flyer</span>' : '') + '</span></span>' +
      '<span class="card-chev">' + icon('chev') + '</span>';
  }

  function comboCard(p, ctx) {
    var ref = 'p:' + p.id;
    var parts = [
      comboEditor(p),
      '<div class="grid2">' + campoTexto('nombre', 'Nombre', p.nombre, 60) + '</div>',
      campoTexto('descripcion', 'Descripción', p.descripcion || '', 240, { area: true, ayuda: 'Se completa solo con lo que lleva. Podés cambiarla.' }),
      '<label class="fld fld-precio"><span class="fld-label">Precio de la promo</span>' +
        '<span class="inp-money"><span aria-hidden="true">$</span><input class="inp" type="number" inputmode="numeric" min="0" step="50" data-campo="precio" data-tipo="num" value="' + esc(p.precio || '') + '"></span>' +
        '<span class="fld-help" data-ahorro>' + esc(ahorroTexto(p)) + '</span></label>',
      interruptor('oculto', 'Mostrar en la web', !p.oculto, { invertido: true, render: true }),
      fotoBloque(p.foto, { label: 'Foto', campo: 'foto', clave: ref, previa: fotoDe(p),
        ayuda: p.foto ? 'Foto propia de la promo.' : 'Usa la foto de la burger. Podés subir una propia, por ejemplo el flyer de la promo.' }),
      '<div class="card-actions">' +
        '<button class="btn btn-ghost btn-sm" type="button" data-accion="subir"' + (ctx.primero ? ' disabled' : '') + ' aria-label="Subir">' + icon('up') + '</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-accion="bajar"' + (ctx.ultimo ? ' disabled' : '') + ' aria-label="Bajar">' + icon('down') + '</button>' +
        '<span class="spacer"></span>' +
        '<button class="btn btn-ghost btn-sm btn-danger" type="button" data-accion="borrar-producto">' + icon('trash') + 'Eliminar</button>' +
      '</div>'
    ];
    return '<details class="card" data-ref="' + ref + '"' + (abiertos[ref] ? ' open' : '') + '>' +
      '<summary class="card-sum">' + resumenProducto(p) + '</summary>' +
      '<div class="card-body">' + parts.join('') + '</div></details>';
  }

  function productoCard(p, ctx) {
    if (p.combo) return comboCard(p, ctx);
    var ref = 'p:' + p.id, abierto = abiertos[ref];
    var especial = FIJAS.indexOf(p.categoria) === -1;
    var conTamanos = !!p.tamanos;
    var parts = [];
    parts.push('<div class="grid2">' + campoTexto('nombre', 'Nombre', p.nombre, 60) +
      (ctx.burger || conTamanos ? campoTexto('corto', 'Nombre corto', p.corto || '', 30, { ph: 'Opcional', ayuda: 'Para el WhatsApp. Ej: Crunchy' }) : '') + '</div>');
    parts.push(campoTexto('descripcion', 'Descripción', p.descripcion || '', 240, { area: true }));

    if (especial) {
      parts.push('<div class="seg" role="group" aria-label="Precio">' +
        '<button type="button" class="seg-btn' + (conTamanos ? '' : ' is-on') + '" data-accion="tipo-precio" data-valor="unico" aria-pressed="' + !conTamanos + '">Un precio</button>' +
        '<button type="button" class="seg-btn' + (conTamanos ? ' is-on' : '') + '" data-accion="tipo-precio" data-valor="tamanos" aria-pressed="' + conTamanos + '">Simple y doble</button>' +
      '</div>');
    }
    parts.push(conTamanos
      ? '<div class="grid2">' + campoPrecio('tamanos.simple', 'Simple', p.tamanos.simple) + campoPrecio('tamanos.doble', 'Doble', p.tamanos.doble) + '</div>'
      : '<div class="grid2">' + campoPrecio('precio', 'Precio', p.precio) + '</div>');

    parts.push(interruptor('oculto', 'Mostrar en la web', !p.oculto, { invertido: true, render: true, ayuda: 'Apagalo si se terminó o no lo hacen por un tiempo.' }));

    parts.push(fotoBloque(p.foto, {
      label: 'Foto', campo: 'foto', clave: ref,
      ayuda: ctx.burger || especial ? 'Ideal: el producto recortado, sin fondo (PNG o WebP), como en los flyers.' : 'Opcional: se ve en el asistente.'
    }));

    if (ctx.flyer) {
      parts.push(interruptor('flyer', 'Destacar como flyer grande', !!p.flyer, { render: true, ayuda: 'Se muestra arriba de la carta con su foto. Necesita foto.' }));
      if (p.flyer) parts.push(campoTexto('flyer.titulo', 'Título del flyer', p.flyer.titulo, 20, { ayuda: 'Corto, va gigante: QUESO, BBQ…' }));
    }

    if (conTamanos) {
      var capas = p.capas || [];
      parts.push('<div class="fld"><span class="fld-label">Ingredientes</span>' +
        '<span class="fld-help">Con esto se dibuja la burger en el armador. Lo que marques también se puede sacar al pedir.</span>' +
        '<div class="ings">' + INGREDIENTES.map(function (ing) {
          var on = capas.indexOf(ing[0]) > -1;
          return '<button type="button" class="ing' + (on ? ' is-on' : '') + '" data-accion="ingrediente" data-capa="' + ing[0] + '" aria-pressed="' + on + '">' + esc(ing[1]) + '</button>';
        }).join('') + '</div></div>');
      if (capas.indexOf('CARNES') > -1) {
        parts.push('<div class="fld"><span class="fld-label">Queso de cada carne</span><div class="seg" role="group" aria-label="Queso">' +
          ['cheddar', 'tybo'].map(function (q) {
            var on = (p.queso || 'cheddar') === q;
            return '<button type="button" class="seg-btn' + (on ? ' is-on' : '') + '" data-accion="queso" data-valor="' + q + '" aria-pressed="' + on + '">' + (q === 'tybo' ? 'Tybo' : 'Cheddar') + '</button>';
          }).join('') + '</div></div>');
      }
    }

    if (ctx.burger || especial) {
      parts.push('<div class="fld"><span class="fld-label">Agregados que se le pueden sumar</span><div class="checks">' +
        carta.agregados.map(function (x) {
          var on = (p.extras || []).indexOf(x.id) > -1;
          return '<label class="chk"><input type="checkbox" data-accion-cambio="extra" value="' + x.id + '"' + (on ? ' checked' : '') + '><span>' + esc(x.nombre) + ' <small>+' + money(x.precio) + '</small></span></label>';
        }).join('') + '</div></div>');
    }
    if (especial) parts.push(interruptor('conPapas', 'Sale con papas', p.conPapas !== false));

    parts.push('<div class="card-actions">' +
      '<button class="btn btn-ghost btn-sm" type="button" data-accion="subir"' + (ctx.primero ? ' disabled' : '') + ' aria-label="Subir">' + icon('up') + '</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-accion="bajar"' + (ctx.ultimo ? ' disabled' : '') + ' aria-label="Bajar">' + icon('down') + '</button>' +
      '<span class="spacer"></span>' +
      '<button class="btn btn-ghost btn-sm btn-danger" type="button" data-accion="borrar-producto">' + icon('trash') + 'Eliminar</button>' +
    '</div>');

    return '<details class="card" data-ref="' + ref + '"' + (abierto ? ' open' : '') + '>' +
      '<summary class="card-sum">' + resumenProducto(p) + '</summary>' +
      '<div class="card-body">' + parts.join('') + '</div></details>';
  }

  function resumenSeccion(s) {
    var e = estado(s), n = carta.productos.filter(function (p) { return p.categoria === s.id; }).length;
    return '<span class="card-thumb is-poster">' + (s.imagen ? '<img src="' + esc(s.imagen) + '" alt="">' : '') + '</span>' +
      '<span class="card-main"><b>' + esc(s.titulo || 'Sin título') + '</b>' +
        '<span class="card-sub"><span class="pill ' + e.cls + '">' + esc(e.txt) + '</span> ' + n + (n === 1 ? ' producto' : ' productos') + '</span></span>' +
      '<span class="card-chev">' + icon('chev') + '</span>';
  }

  function seccionCard(s) {
    var ref = 's:' + s.id;
    var items = carta.productos.filter(function (p) { return p.categoria === s.id; });
    var body = [
      '<div class="grid2">' + campoTexto('titulo', 'Título', s.titulo, 40, { ayuda: 'Ej: PROMO, Especiales de Halloween' }) + '</div>',
      campoTexto('texto', 'Texto corto', s.texto || '', 200, { area: true, ph: 'Opcional. Ej: Solo este finde, 2 burgers simples con papas.' }),
      '<div class="grid2">' + campoFecha('desde', 'Desde', s.desde) + campoFecha('hasta', 'Hasta (incluido)', s.hasta) + '</div>',
      '<p class="fld-help">Sin fechas se muestra siempre mientras esté encendida. El día cuenta hasta el cierre: el viernes sigue siendo viernes a la 01:30.</p>',
      interruptor('activo', 'Encendida', s.activo !== false, { render: true }),
      fotoBloque(s.imagen, { label: 'Imagen de la promo', campo: 'imagen', clave: ref, poster: true, ayuda: 'El flyer como lo subís a Instagram (vertical 4:5). Opcional.' }),
      '<h3 class="adm-h3">Productos de esta sección</h3>',
      '<p class="fld-help">Se piden desde la web y el asistente como cualquier producto. Un <strong>combo</strong> usa lo que ya está en la carta (ej. 2 Cheese simples con cheddar en las papas) a un precio de promo; un <strong>producto nuevo</strong> es algo que no está en la carta, como una burger de Halloween.</p>',
      '<div class="cards">' + items.map(function (p, i) { return productoCard(p, { primero: i === 0, ultimo: i === items.length - 1 }); }).join('') + '</div>',
      '<div class="adm-add-row">' +
        '<button class="btn btn-blue btn-add" type="button" data-accion="nuevo-combo" data-cat="' + s.id + '">' + icon('plus') + 'Combo con productos de la carta</button>' +
        '<button class="btn btn-ghost btn-add" type="button" data-accion="nuevo-producto" data-cat="' + s.id + '">' + icon('plus') + 'Producto nuevo (ej. burger especial)</button>' +
      '</div>',
      '<div class="card-actions">' +
        '<button class="btn btn-ghost btn-sm" type="button" data-accion="duplicar-seccion">' + icon('copy') + 'Duplicar</button>' +
        '<span class="spacer"></span>' +
        '<button class="btn btn-ghost btn-sm btn-danger" type="button" data-accion="borrar-seccion">' + icon('trash') + 'Eliminar sección</button>' +
      '</div>'
    ];
    return '<details class="card card-seccion" data-ref="' + ref + '"' + (abiertos[ref] ? ' open' : '') + '>' +
      '<summary class="card-sum">' + resumenSeccion(s) + '</summary>' +
      '<div class="card-body">' + body.join('') + '</div></details>';
  }

  /* ------------------------------------------------------------ barra de guardar */
  function actualizarBarra(msg) {
    var dirty = hayCambios();
    $('#saveBtn').disabled = !dirty || ocupado;
    $('#discardBtn').hidden = !dirty || ocupado;
    $('#savebar').classList.toggle('is-dirty', dirty);
    $('#saveText').textContent = msg || (ocupado ? 'Guardando…' : dirty ? 'Tenés cambios sin guardar' : 'Todo guardado');
  }

  $('#saveBtn').addEventListener('click', function () {
    if (ocupado || !hayCambios()) return;
    ocupado = true;
    actualizarBarra();
    api('/api/admin/carta', { method: 'PUT', body: { carta: carta } }).then(function (data) {
      carta = normalizar(data.carta);
      guardada = JSON.stringify(carta);
      ocupado = false;
      render();
      actualizarBarra('Guardado. La web se actualiza en menos de un minuto.');
      toast('Cambios guardados');
    }).catch(function (e) {
      ocupado = false;
      actualizarBarra();
      if (e.status !== 401) alerta(e.message);
    });
  });

  $('#discardBtn').addEventListener('click', function () {
    if (!confirm('¿Descartar todos los cambios sin guardar?')) return;
    carta = JSON.parse(guardada);
    render();
  });

  function alerta(msg) {
    $('#saveText').textContent = msg;
    $('#savebar').classList.add('is-error');
    setTimeout(function () { $('#savebar').classList.remove('is-error'); }, 6000);
  }

  window.addEventListener('beforeunload', function (e) {
    if (hayCambios()) { e.preventDefault(); e.returnValue = ''; }
  });

  /* ------------------------------------------------------------ edición */
  function setCampo(obj, campo, valor) {
    var partes = campo.split('.');
    var o = obj;
    for (var i = 0; i < partes.length - 1; i++) o = o[partes[i]] = o[partes[i]] || {};
    o[partes[partes.length - 1]] = valor;
  }

  function refrescarResumen(card) {
    if (!card) return;
    var obj = objeto(card.dataset.ref), sum = $(':scope > .card-sum', card);
    if (!obj || !sum) return;
    sum.innerHTML = card.dataset.ref.charAt(0) === 's' ? resumenSeccion(obj) : resumenProducto(obj);
  }

  function onCampo(ev) {
    var el = ev.target;
    if (!el.dataset || !el.dataset.campo || !carta) return;
    if (ev.type === 'input' && (el.type === 'checkbox' || el.type === 'date')) return;   // esos van por "change"
    var holder = el.closest('[data-ref]');
    var obj = holder && objeto(holder.dataset.ref);
    if (!obj) return;
    var campo = el.dataset.campo, tipo = el.dataset.tipo, v;
    if (tipo === 'bool') v = el.checked;
    else if (tipo === 'noBool') v = !el.checked;
    else if (tipo === 'num') v = el.value === '' ? 0 : Math.max(0, Math.round(+el.value || 0));
    else v = el.value;

    if (campo === 'flyer') {
      if (v) obj.flyer = { titulo: (obj.corto || obj.nombre || '').replace(/^Charly's\s*/i, '').toUpperCase().slice(0, 20) };
      else delete obj.flyer;
    } else if (campo === 'oculto') {
      if (v) obj.oculto = true; else delete obj.oculto;
    } else if (campo === 'conPapas') {
      if (v) delete obj.conPapas; else obj.conPapas = false;
    } else {
      setCampo(obj, campo, v);
    }
    if (obj.combo && campo === 'precio') { var ah = $('[data-ahorro]', holder); if (ah) ah.textContent = ahorroTexto(obj); }
    if (ev.type === 'change' && el.hasAttribute('data-render')) render();
    else { refrescarResumen(holder.closest('.card')); actualizarBarra(); }
  }
  $('#panel').addEventListener('input', onCampo);
  $('#panel').addEventListener('change', function (ev) {
    var el = ev.target;
    if (el.dataset.combo) {
      var cp = objeto(el.closest('[data-ref]').dataset.ref), i = +el.dataset.i, c = cp.combo[i], antes = sugerencias(cp);
      if (el.dataset.combo === 'qty') c.qty = Math.max(1, Math.min(20, Math.round(+el.value || 1)));
      else {
        var b = buscar(carta.productos, el.value);
        c.id = b.id;
        if (b.tamanos) c.tamano = c.tamano || 'simple'; else delete c.tamano;
        if (c.extras) { c.extras = c.extras.filter(function (x) { return (b.extras || []).indexOf(x) > -1; }); if (!c.extras.length) delete c.extras; }
      }
      aplicarSugerencias(cp, antes);
      render();
      return;
    }
    if (el.dataset.accionCambio === 'extra') {
      var p = objeto(el.closest('[data-ref]').dataset.ref);
      p.extras = $$('input[data-accion-cambio="extra"]:checked', el.closest('.checks')).map(function (i) { return i.value; });
      if (!p.extras.length) delete p.extras;
      actualizarBarra();
      return;
    }
    if (el.type === 'checkbox' || el.type === 'date') onCampo(ev);
  });

  /* recordar qué tarjetas están abiertas entre redibujos */
  $('#panel').addEventListener('toggle', function (ev) {
    var d = ev.target;
    if (d.tagName === 'DETAILS' && d.dataset.ref) {
      if (d.open) abiertos[d.dataset.ref] = true; else delete abiertos[d.dataset.ref];
    }
  }, true);

  function mover(lista, item, dir, mismoGrupo) {
    var grupo = lista.filter(mismoGrupo);
    var i = grupo.indexOf(item), otro = grupo[i + dir];
    if (!otro) return;
    var a = lista.indexOf(item), b = lista.indexOf(otro);
    lista[a] = otro; lista[b] = item;
  }

  function idUnico(base, lista) {
    var id;
    do { id = (base || 'item').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) + '-' + rand(); }
    while (buscar(lista, id));
    return id.replace(/^-/, 'x');
  }

  function nuevoProducto(cat) {
    var fija = FIJAS.indexOf(cat) > -1;
    var p = { id: idUnico(cat === 'burgers' ? 'burger' : fija ? cat : 'promo', carta.productos), categoria: cat };
    if (cat === 'burgers') {
      Object.assign(p, {
        nombre: 'Nueva hamburguesa', descripcion: 'Pan de papa, carne y cheddar.', tamanos: { simple: 0, doble: 0 }, queso: 'cheddar',
        capas: ['CARNES'], extras: carta.agregados.map(function (x) { return x.id; })
      });
    } else if (fija) {
      Object.assign(p, { nombre: cat === 'papas' ? 'Papas nuevas' : 'Nuevo producto', descripcion: '', precio: 0 });
    } else {
      Object.assign(p, { nombre: 'Nuevo producto', descripcion: '', precio: 0 });
    }
    /* va al final de su grupo */
    var ultimo = -1;
    carta.productos.forEach(function (x, i) { if (x.categoria === cat) ultimo = i; });
    carta.productos.splice(ultimo > -1 ? ultimo + 1 : carta.productos.length, 0, p);
    abiertos['p:' + p.id] = true;
    return p;
  }

  function nuevoCombo(cat) {
    var burger = deCarta().filter(function (x) { return x.categoria === 'burgers' && !x.oculto; })[0] || deCarta()[0];
    var p = { id: idUnico('promo', carta.productos), categoria: cat, combo: [{ id: burger.id, qty: 2, tamano: burger.tamanos ? 'simple' : undefined }], precio: 0 };
    aplicarSugerencias(p, { nombre: '', descripcion: '' });
    var ultimo = -1;
    carta.productos.forEach(function (x, i) { if (x.categoria === cat) ultimo = i; });
    carta.productos.splice(ultimo > -1 ? ultimo + 1 : carta.productos.length, 0, p);
    abiertos['p:' + p.id] = true;
    return p;
  }

  /* Al marcar o desmarcar un ingrediente: se respeta el orden de apilado y lo que se puede sacar. */
  function toggleIngrediente(p, capa) {
    var capas = (p.capas || []).slice(), i = capas.indexOf(capa);
    if (i > -1) capas = capas.filter(function (c) { return c !== capa; });
    else {
      var pos = ING_ORDEN.indexOf(capa), at = capas.length;
      for (var k = 0; k < capas.length; k++) { if (ING_ORDEN.indexOf(capas[k]) > pos) { at = k; break; } }
      capas.splice(at, 0, capa);
    }
    p.capas = capas;
    if (!capas.length) delete p.capas;
    var quitar = (p.quitar || []).filter(function (q) { return capas.indexOf(q.id) > -1; });
    if (i === -1 && capa !== 'CARNES') quitar.push({ id: capa, nombre: ING_NOMBRE[capa] });
    if (quitar.length) p.quitar = quitar; else delete p.quitar;
    if (capas.indexOf('CARNES') > -1 && !p.queso) p.queso = 'cheddar';
  }

  $('#panel').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-accion]');
    if (!b || !carta) return;
    var accion = b.dataset.accion;
    var holder = b.closest('[data-ref]'), ref = holder && holder.dataset.ref, obj = ref && objeto(ref);

    switch (accion) {
      case 'nuevo-producto': nuevoProducto(b.dataset.cat); break;
      case 'nueva-seccion': {
        var titulo = b.dataset.titulo || 'Especiales';
        var s = { id: idUnico(titulo === 'PROMO' ? 'promo' : 'especial', carta.secciones), titulo: titulo, texto: '', imagen: '', desde: hoy(), hasta: '', activo: true };
        carta.secciones.push(s);
        abiertos['s:' + s.id] = true;
        if (titulo === 'PROMO') nuevoCombo(s.id);
        break;
      }
      case 'nuevo-combo': nuevoCombo(b.dataset.cat); break;
      case 'combo-sumar': case 'combo-quitar': case 'combo-tamano': case 'combo-extra': {
        var antes = sugerencias(obj), ci = +b.dataset.i, comp = obj.combo[ci];
        if (accion === 'combo-sumar') {
          var primero = deCarta().filter(function (x) { return !x.oculto; })[0];
          obj.combo.push({ id: primero.id, qty: 1, tamano: primero.tamanos ? 'simple' : undefined });
        } else if (accion === 'combo-quitar') obj.combo.splice(ci, 1);
        else if (accion === 'combo-tamano') comp.tamano = b.dataset.valor;
        else {
          comp.extras = (comp.extras || []).filter(function (x) { return x !== b.dataset.extra; });
          if (b.getAttribute('aria-pressed') !== 'true') comp.extras.push(b.dataset.extra);
          if (!comp.extras.length) delete comp.extras;
        }
        aplicarSugerencias(obj, antes);
        break;
      }
      case 'duplicar-seccion': {
        var copia = clone(obj);
        copia.id = idUnico(obj.id.replace(/-[a-z0-9]{5}$/, ''), carta.secciones);
        copia.titulo = (obj.titulo + ' (copia)').slice(0, 40);
        copia.activo = false;
        carta.secciones.push(copia);
        carta.productos.filter(function (p) { return p.categoria === obj.id; }).forEach(function (p) {
          var np = clone(p);
          np.id = idUnico(p.id.replace(/-[a-z0-9]{5}$/, ''), carta.productos);
          np.categoria = copia.id;
          carta.productos.push(np);
        });
        abiertos['s:' + copia.id] = true;
        toast('Copia creada, apagada. Poné las fechas y encendela.');
        break;
      }
      case 'borrar-seccion': {
        if (!confirm('¿Eliminar la sección "' + obj.titulo + '" y sus productos? Si la querés repetir más adelante, mejor apagala.')) return;
        carta.secciones = carta.secciones.filter(function (x) { return x !== obj; });
        carta.productos = carta.productos.filter(function (p) { return p.categoria !== obj.id; });
        break;
      }
      case 'borrar-producto': {
        var enCombos = carta.productos.filter(function (x) { return x.combo && x.combo.some(function (c) { return c.id === obj.id; }); });
        var aviso = enCombos.length ? '\n\nEstá en: ' + enCombos.map(function (x) { return x.nombre; }).join(', ') + '. Se saca de esas promos (y las que queden vacías se eliminan).' : '';
        if (!confirm('¿Eliminar "' + obj.nombre + '"? Si es por un tiempo, mejor apagá "Mostrar en la web".' + aviso)) return;
        carta.productos = carta.productos.filter(function (x) { return x !== obj; });
        enCombos.forEach(function (x) { x.combo = x.combo.filter(function (c) { return c.id !== obj.id; }); });
        carta.productos = carta.productos.filter(function (x) { return !x.combo || x.combo.length; });
        break;
      }
      case 'subir': case 'bajar':
        mover(carta.productos, obj, accion === 'subir' ? -1 : 1, function (x) { return x.categoria === obj.categoria; });
        break;
      case 'tipo-precio':
        if (b.dataset.valor === 'tamanos' && !obj.tamanos) {
          obj.tamanos = { simple: obj.precio || 0, doble: obj.precio || 0 };
          delete obj.precio;
          if (!obj.capas) { obj.capas = ['CARNES']; obj.queso = obj.queso || 'cheddar'; }
        } else if (b.dataset.valor === 'unico' && obj.tamanos) {
          obj.precio = obj.tamanos.simple || 0;
          delete obj.tamanos; delete obj.capas; delete obj.queso; delete obj.quitar;
        }
        break;
      case 'ingrediente': toggleIngrediente(obj, b.dataset.capa); break;
      case 'queso': obj.queso = b.dataset.valor; break;
      case 'nuevo-agregado':
        carta.agregados.push({ id: idUnico('agregado', carta.agregados), nombre: 'Nuevo agregado', precio: 0 });
        break;
      case 'borrar-agregado':
        if (!confirm('¿Eliminar "' + obj.nombre + '"? Se quita de todas las burgers.')) return;
        carta.agregados = carta.agregados.filter(function (x) { return x !== obj; });
        carta.productos.forEach(function (p) {
          if (p.extras) { p.extras = p.extras.filter(function (x) { return x !== obj.id; }); if (!p.extras.length) delete p.extras; }
          (p.combo || []).forEach(function (c) {
            if (c.extras) { c.extras = c.extras.filter(function (x) { return x !== obj.id; }); if (!c.extras.length) delete c.extras; }
          });
        });
        break;
      case 'foto': elegirFoto(ref, b.dataset.campo); return;
      case 'quitar-foto':
        delete obj[b.dataset.campo];
        delete obj[b.dataset.campo === 'imagen' ? 'imagenAlto' : 'fotoAlto'];
        if (b.dataset.campo === 'foto' && obj.flyer) { delete obj.flyer; toast('También se quitó del flyer: necesita foto.'); }
        break;
      default: return;
    }
    render();
  });

  $$('.adm-tab').forEach(function (b) {
    b.addEventListener('click', function () { tab = b.dataset.tab; render(); window.scrollTo(0, 0); });
  });

  /* ------------------------------------------------------------ fotos */
  var fotoDestino = null;
  function elegirFoto(ref, campo) {
    fotoDestino = { ref: ref, campo: campo };
    var input = $('#fileInput');
    input.value = '';
    input.click();
  }

  function aBlob(canvas, tipo, calidad) {
    return new Promise(function (res) { canvas.toBlob(res, tipo, calidad); });
  }

  /* Se achica en el teléfono antes de subir: fotos livianas y dentro del límite de Vercel. */
  function procesarImagen(file, maxLado) {
    if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic)$/i.test(file.name)) return Promise.reject(new Error('Elegí una foto (JPG, PNG o WebP).'));
    return createImageBitmap(file).catch(function () {
      throw new Error('No se pudo leer esa foto. Probá con un JPG o PNG.');
    }).then(function (bmp) {
      var k = Math.min(1, maxLado / Math.max(bmp.width, bmp.height));
      var w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(bmp, 0, 0, w, h);
      var conAlfa = /png|webp/.test(file.type);
      return aBlob(c, 'image/webp', 0.85).then(function (b) {
        if (b && b.type === 'image/webp') return b;
        return aBlob(c, conAlfa ? 'image/png' : 'image/jpeg', 0.86);   // Safari viejo no genera WebP
      }).then(function (b) {
        if (b.size > 3.8 * 1024 * 1024) return aBlob(c, 'image/jpeg', 0.8);
        return b;
      }).then(function (b) { return { blob: b, w: w, h: h }; });
    });
  }

  $('#fileInput').addEventListener('change', function () {
    var file = this.files && this.files[0], dest = fotoDestino;
    if (!file || !dest) return;
    var obj = objeto(dest.ref);
    if (!obj) return;
    subiendo[dest.ref] = true;
    render();
    procesarImagen(file, 1400).then(function (r) {
      return api('/api/admin/foto', { method: 'POST', body: r.blob }).then(function (data) {
        obj[dest.campo] = data.url;
        if (dest.campo === 'imagen') obj.imagenAlto = Math.round(r.h * 1080 / r.w);
        else obj.fotoAlto = Math.round(r.h * 1100 / r.w);
        toast('Foto subida. Acordate de guardar los cambios.');
      });
    }).catch(function (e) {
      if (e.status !== 401) alerta(e.message);
    }).then(function () {
      delete subiendo[dest.ref];
      render();
    });
  });

  /* ------------------------------------------------------------ inicio */
  if (!BASE) { document.body.textContent = 'Falta assets/menu.js'; return; }
  api('/api/admin/sesion').then(function (s) {
    if (!s.configurado) return mostrarLogin('Falta configurar la contraseña del panel (ADMIN_PASSWORD) en Vercel.');
    if (s.ok) return cargar();
    mostrarLogin('');
  }).catch(function () {
    mostrarLogin('No se pudo conectar con el servidor. Este panel funciona en la web publicada o con "npm run dev".');
  });
})();
