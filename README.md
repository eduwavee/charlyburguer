# Charly's · Burgers caseras en Famaillá

Sitio web móvil de **Charly's**, hamburguesería y sandwichería de Famaillá (Tucumán). Muestra la carta, deja armar cada burger a gusto y toma el pedido con un asistente guiado. Al final, el pedido completo llega al WhatsApp del local.

El diseño es la identidad nueva de [@charlyburgerfama](https://www.instagram.com/charlyburgerfama/) (octubre 2026): el logo con la burger, el gato mascota, los flyers cobalto con el nombre en amarillo y la carta blanca con cuadrillé y precios en cajas azules.

<p align="center">
  <img src="docs/celular-inicio.jpg" width="190" alt="Inicio en el celular: el gato de Charly's, la burger 3D y el botón Armá tu pedido">
  <img src="docs/celular-carta.jpg" width="190" alt="La carta: cada caja de precio arma esa burger en simple o doble">
  <img src="docs/celular-armador.jpg" width="190" alt="Armador: la pila dibujada crece con cada agregado">
  <img src="docs/celular-comanda.jpg" width="190" alt="Carrito con forma de comanda">
  <img src="docs/celular-asistente.jpg" width="190" alt="Asistente de pedidos con el resumen final y el botón Enviar por WhatsApp">
</p>

<p align="center">
  <img src="docs/foto-comanda.jpg" width="300" alt="Foto de la comanda que se comparte por WhatsApp (datos de ejemplo)"><br>
  <sub>Foto de la comanda que el cliente comparte por WhatsApp (datos de ejemplo).</sub>
</p>

---

## Qué hace

| | |
|---|---|
| **Burger 3D y mascota** | En el inicio, el gato de Charly's presenta un modelo 3D que gira solo y se puede girar con el dedo. Mientras carga se ve una foto fija. Si el teléfono tiene ahorro de datos, se queda con la foto. |
| **Flyers** | Queso, BBQ y Crunchy como en Instagram, con sus fotos y los precios simple y doble listos para tocar. Tocar la foto abre el armador en simple. |
| **Carta** | La carta del local con sus precios: hamburguesas (simple o doble), porciones de papas y agregados. Cada caja de precio es un botón: abre el armador con ese tamaño elegido. |
| **Armador** | Un dibujo de la burger que suma o quita capas a medida que sumás agregados (carne y cheddar, huevo, cheddar en las papas, papas extra) o sacás ingredientes. |
| **Carrito** | Tiene forma de comanda de cocina. Se guarda en el teléfono aunque cierres la página. |
| **Asistente de pedidos** | Te guía con botones o entiende texto simple (*"2 crunchy dobles"*, *"papas cheddar"*, *"terminar"*). Pregunta delivery o take away, dirección, nombre y forma de pago, y si pagás en efectivo calcula el vuelto. |
| **Envío por WhatsApp** | Abre WhatsApp con el pedido ya escrito: productos, cambios, total, entrega y pago. Cada pedido lleva un código corto (por ejemplo, #4YVH). |
| **Foto de la comanda** | Después de mandar el texto, el asistente arma una imagen de la comanda con el mismo código. En el celular se manda con el menú "Compartir" (se elige WhatsApp y el chat de Charly's); en la compu se copia para pegarla en WhatsApp Web o se descarga. WhatsApp no deja adjuntar imágenes desde un link, por eso va en un segundo paso. |
| **Horario en vivo** | Muestra "Abierto ahora" o "Cerrado · abrimos…" según la hora de Tucumán y el turno de cada día (martes a jueves hasta la 01:00, viernes a domingo hasta la 01:30). Si está cerrado, avisa, pero igual deja armar el pedido. |
| **¿Lo de siempre?** | Repite el último pedido con un toque (se guarda en el teléfono del cliente). |
| **Promos y especiales** | Secciones que carga el local desde el panel (una "PROMO", las burgers de Halloween…) con fechas desde/hasta. Aparecen arriba de la carta, en el menú y en el asistente, se pueden pedir, y se esconden solas cuando vencen. |
| **Panel de la carta** | En `/admin`, con contraseña: el local cambia productos, precios, fotos, agregados, envío y promos desde el celular, sin tocar código. |

## Estructura

```
index.html              página
admin.html              panel de la carta (/admin)
assets/
  menu.js               carta de respaldo, pagos, horarios por día y WhatsApp
  app.js                carrito, armador, asistente, horario, promos y envío del pedido
  admin.js, admin.css   panel de la carta
api/                    funciones de Vercel: /api/carta (pública) y /api/admin/* (con sesión)
lib/                    sesión del panel, validación de la carta y almacenamiento (Vercel Blob)
scripts/dev.mjs         servidor local que también corre /api (npm run dev)
test/                   npm test
  styles.css            estilos (colores de marca en :root)
  fonts/                tipografías alojadas en el sitio (Archivo, Lilita One, Pacifico)
  3d/burger.glb         modelo 3D optimizado (1,7 MB)
img/
  brand/                logo, gato, papas y lettering vectorizados de la marca (SVG), íconos del sitio
  food/                 burgers recortadas de los flyers nuevos
  cut/                  póster del 3D
docs/                   capturas para este README
PRODUCT.md, DESIGN.md   producto y sistema de diseño
```

No usa frameworks ni hace falta compilar nada: es HTML, CSS y JavaScript, más unas funciones chicas en `api/` para el panel. Lo único externo es el visor 3D ([`<model-viewer>`](https://modelviewer.dev/) de Google), que se carga desde jsDelivr después de que la página ya se mostró.

## Verlo en tu compu

```bash
npm install
cp .env.example .env.local   # y poné una contraseña en ADMIN_PASSWORD
npm run dev
```

Abrí <http://localhost:3000> (la web) y <http://localhost:3000/admin> (el panel). En la compu, lo que guardes en el panel va a la carpeta `.local-blob/` y no toca la web publicada.

Para ver solo la web alcanza con `python -m http.server 8000`: sin `/api` usa la carta de `menu.js`. Si abrís `index.html` con doble clic funciona todo, pero en lugar del 3D se ve la foto fija.

`npm test` prueba la validación de la carta, la sesión del panel y las funciones de `/api`.

## Panel de la carta (/admin)

El local entra a `https://<la-web>/admin` con una contraseña y cambia:

- **Carta:** nombre, descripción, precios (simple y doble), foto, si se muestra o no, si sale como flyer grande, ingredientes (con eso se dibuja la burger del armador) y qué agregados se le pueden sumar. También agregar, ordenar y eliminar productos.
- **Promos y especiales:** título, texto, imagen (el flyer de Instagram), fechas desde/hasta y sus productos, que se pueden pedir. Cada producto puede ser un **combo** armado con lo que ya está en la carta (ej. 2 Cheese simples con cheddar en las papas + 2 Pepsi, a precio de promo: el panel sugiere nombre y descripción y muestra cuánto saldría por separado; si se oculta algo de lo que lleva, la promo deja de mostrarse) o un **producto nuevo** (ej. una burger de Halloween, con sus ingredientes). Una sección sin fechas queda fija, por ejemplo unos "Combos" permanentes. Fuera de fecha se esconden solas y quedan guardadas para repetirlas (botón *Duplicar*). El día cuenta hasta el cierre: una promo "hasta el viernes" sigue el viernes a la 01:30.
- **Agregados y envío:** precios de los agregados, costo del delivery y pedido mínimo.

Horarios, pagos y WhatsApp siguen en `menu.js`.

Cómo funciona: al guardar, el panel manda la carta a `/api/admin/carta`, que la valida y la guarda en Vercel Blob (`carta.json`, con una copia de la anterior en `historial/`). La web la carga desde `/api/carta` antes de `app.js`; si no hay carta guardada o falla, usa la de `menu.js`. Los cambios se ven en menos de un minuto. Las fotos se achican en el celular antes de subirse (máx. 1400 px).

### Configurarlo en Vercel (una sola vez)

1. **Storage → Create → Blob** y conectarlo a este proyecto. Vercel agrega solo `BLOB_READ_WRITE_TOKEN`.
2. **Settings → Environment Variables:** `ADMIN_PASSWORD` con la contraseña del panel (mínimo 8 caracteres), para *Production*. Cambiarla cierra todas las sesiones abiertas.
3. Volver a publicar (*Deployments → Redeploy*) para que tome las variables.

Sin esos dos pasos la web sigue funcionando igual, con la carta de `menu.js`. Lo que no anda es el panel.

## Antes de publicar ✅

0. **Panel:** configurar Blob y `ADMIN_PASSWORD` en Vercel (ver arriba).
1. **Pagos:** transferencia y Mercado Pago van al alias `charlyburgerfama` (Naranja X, a nombre de Damian Hector Leal). Si cambia, se edita en `menu.js` (`pagos`).
2. **Precios, envío y horarios:** precios, agregados y envío se cambian desde el panel. Los horarios se editan en `menu.js` (`horario`).
3. **WhatsApp:** si cambia el número, editá `local.whatsapp` en `menu.js` y los links de `index.html` (buscá `5493813690561`).

## Publicar

Está en **Vercel**, conectado al repo: cada push a `main` se publica solo. El panel necesita Vercel (por las funciones de `api/` y Blob). La web sola, sin panel, sirve en cualquier hosting estático.

## El modelo 3D

El modelo original (Meshy AI) pesaba 32 MB, con unos 880 mil triángulos y texturas 4K. Se optimizó con [glTF-Transform](https://gltf-transform.dev/):

```bash
npx @gltf-transform/cli optimize original.glb assets/3d/burger.glb \
  --compress meshopt --texture-compress webp --texture-size 2048 \
  --simplify true --simplify-ratio 0.2 --simplify-error 0.0005
```

Si cambiás el modelo, regenerá también el póster (`img/cut/burger-3d-poster.webp`) con la misma cámara, para que el cambio de foto a 3D no se note.

## Próxima etapa: pedido directo al WhatsApp del local

Hoy el pedido se abre en el WhatsApp del cliente ya escrito, y el cliente toca "enviar" (y opcionalmente comparte la foto de la comanda). Para que entre solo al chat del local hace falta un pequeño servidor (o una función serverless) conectado a la **API de WhatsApp Business (Cloud API)**. En `assets/app.js`, la función `sendOrder()` es el único punto a reemplazar: ya recibe el pedido completo (productos, entrega, nombre y pago), y `drawComanda()` genera la imagen, que la API puede mandar como adjunto.

## Créditos

- Fotos, logo y flyers: © Charly's (@charlyburgerfama).
- Modelo 3D: generado con Meshy AI para Charly's.
- Tipografías: Archivo, League Spartan y Caveat Brush (SIL Open Font License).
- Visor 3D: [model-viewer](https://github.com/google/model-viewer) (Apache 2.0).
