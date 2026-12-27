// Service worker del portal: deja la app andando sin conexión y se actualiza sola.
//  · datos.json: red primero (si no hay red, el último que se guardó).
//  · el resto (páginas, estilos, módulos, íconos): lo guardado primero y se refresca en segundo plano.
//  · en localhost va todo por la red, para no ver versiones viejas mientras se edita.
// VERSION y PRECACHE los escribe herramientas/generar_precache.py: no se editan a mano.

// <generado>
const VERSION = "portal-be1f504c31";
const PRECACHE = [
  "./",
  "cuenta.css",
  "ficha.css",
  "iconos/apple-touch-icon.png",
  "iconos/icono-192.png",
  "iconos/icono-512.png",
  "iconos/icono-maskable-512.png",
  "importar.css",
  "impresion.css",
  "index.html",
  "js/accesos.js",
  "js/alertas-libro.js",
  "js/app.js",
  "js/arte.js",
  "js/calculos-cobros.js",
  "js/calculos-cruces.js",
  "js/calculos-rf.js",
  "js/calculos.js",
  "js/catalogo-bonos.js",
  "js/componentes.js",
  "js/composicion.js",
  "js/datos.js",
  "js/dolar.js",
  "js/dom.js",
  "js/encabezado.js",
  "js/enlaces-clientes.js",
  "js/enlaces.js",
  "js/entrada.js",
  "js/envios-programados.js",
  "js/envios.js",
  "js/estado.js",
  "js/ficha.js",
  "js/financiamiento.js",
  "js/formato.js",
  "js/graficos-dispersion.js",
  "js/graficos.js",
  "js/hallazgo.js",
  "js/historia.js",
  "js/i18n.js",
  "js/importar/archivos.js",
  "js/importar/pyodide.js",
  "js/importar/sesion.js",
  "js/imprimir.js",
  "js/marca.js",
  "js/menu-simple.js",
  "js/movimientos.js",
  "js/overlay.js",
  "js/periodos-cliente.js",
  "js/portapapeles.js",
  "js/preferencias.js",
  "js/preguntas.js",
  "js/pwa.js",
  "js/reclasificaciones.js",
  "js/roles.js",
  "js/ruteo.js",
  "js/scripts-externos.js",
  "js/secciones.js",
  "js/seguridad/doble-factor.js",
  "js/seguridad/qr.js",
  "js/seguridad/totp.js",
  "js/tabla.js",
  "js/tablaClientes.js",
  "js/textos/cobros.js",
  "js/textos/cuenta.js",
  "js/textos/en.js",
  "js/textos/enlaces.js",
  "js/textos/es.js",
  "js/textos/ficha.js",
  "js/textos/guion.js",
  "js/textos/importar.js",
  "js/textos/libro.js",
  "js/textos/pizarra.js",
  "js/textos/portada.js",
  "js/textos/pwa.js",
  "js/textos/resumen.js",
  "js/textos/revisar.js",
  "js/textos/simple.js",
  "js/textos/tutorial.js",
  "js/transiciones.js",
  "js/tutorial.js",
  "js/usuarios-store.js",
  "js/vara.js",
  "js/vistas/accesos-lista.js",
  "js/vistas/cliente-cobros.js",
  "js/vistas/cliente-grafico.js",
  "js/vistas/cliente-renta-fija.js",
  "js/vistas/cliente-secciones.js",
  "js/vistas/cliente.js",
  "js/vistas/clientes.js",
  "js/vistas/cruces.js",
  "js/vistas/cuenta-doble-factor.js",
  "js/vistas/cuenta.js",
  "js/vistas/enlace-cliente.js",
  "js/vistas/enlace-ficha.js",
  "js/vistas/enlace-publico.js",
  "js/vistas/enlaces.js",
  "js/vistas/envio-automatico.js",
  "js/vistas/ficha-comparar.js",
  "js/vistas/ficha-dolares.js",
  "js/vistas/ficha-fondos.js",
  "js/vistas/ficha-graficos.js",
  "js/vistas/ficha-planilla.js",
  "js/vistas/ficha-preguntas.js",
  "js/vistas/ficha-simple.js",
  "js/vistas/ficha-sumo.js",
  "js/vistas/ficha.js",
  "js/vistas/fichas-lote.js",
  "js/vistas/fuentes.js",
  "js/vistas/guion-datos.js",
  "js/vistas/guion.js",
  "js/vistas/importar.js",
  "js/vistas/ingreso.js",
  "js/vistas/inicio.js",
  "js/vistas/limites.js",
  "js/vistas/panel-libro.js",
  "js/vistas/panel-listas.js",
  "js/vistas/panel-mercado.js",
  "js/vistas/panel-parte.js",
  "js/vistas/panel.js",
  "js/vistas/perfil-linea.js",
  "js/vistas/pizarra.js",
  "js/vistas/reporte-hoja.js",
  "js/vistas/reportes.js",
  "js/vistas/resumen-bloques.js",
  "js/vistas/resumen-contador.js",
  "js/vistas/resumen-fondos.js",
  "js/vistas/resumen-grafico.js",
  "js/vistas/resumen-periodo.js",
  "js/vistas/resumen-preguntas.js",
  "js/vistas/resumen-series.js",
  "js/vistas/resumen.js",
  "js/vistas/revisar-tablas.js",
  "js/vistas/revisar.js",
  "js/vistas/segundo-factor.js",
  "js/vistas/selector-dolar.js",
  "js/vistas/trimestre.js",
  "js/vistas/usuarios-invitar.js",
  "js/vistas/usuarios.js",
  "manifest.webmanifest",
  "marca.json",
  "marcas/simple/marca.json",
  "marcas/verde/marca.json",
  "marco.css",
  "pizarra.css",
  "portada.css",
  "resumen.css",
  "simple.css",
  "styles.css",
  "vistas.css",
];
// </generado>

const ARMAZON = `${VERSION}-armazon`;
const DATOS = `${VERSION}-datos`;
const ES_LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(self.location.hostname);
const PLAZO_RED_MS = 6000;

self.addEventListener("install", (evento) => {
  evento.waitUntil((async () => {
    const cache = await caches.open(ARMAZON);
    // Uno por uno: si un archivo falla, el resto igual queda guardado y la instalación no se cae.
    await Promise.allSettled(PRECACHE.map((ruta) => cache.add(new Request(ruta, { cache: "reload" }))));
    await self.skipWaiting(); // la versión nueva no espera a que se cierren todas las pestañas
  })());
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil((async () => {
    const vigentes = new Set([ARMAZON, DATOS]);
    for (const nombre of await caches.keys()) {
      if (nombre.startsWith("portal-") && !vigentes.has(nombre)) await caches.delete(nombre);
    }
    await self.clients.claim();
  })());
});

function conPlazo(promesa, ms) {
  return Promise.race([promesa, new Promise((_, rechazar) => setTimeout(() => rechazar(new Error("sin respuesta")), ms))]);
}

async function redPrimero(pedido, nombreCache, plazo = PLAZO_RED_MS) {
  const cache = await caches.open(nombreCache);
  try {
    const respuesta = await conPlazo(fetch(pedido, { cache: "no-cache" }), plazo);
    if (respuesta.ok) cache.put(pedido, respuesta.clone());
    return respuesta;
  } catch (error) {
    const guardada = await cache.match(pedido);
    if (guardada) return guardada;
    throw error;
  }
}

async function guardadoPrimero(pedido) {
  const cache = await caches.open(ARMAZON);
  const guardada = await cache.match(pedido);
  const actualizar = fetch(pedido).then((respuesta) => {
    if (respuesta.ok) cache.put(pedido, respuesta.clone());
    return respuesta;
  });
  if (guardada) {
    actualizar.catch(() => {}); // sin red no pasa nada: se sirve lo guardado
    return guardada;
  }
  return actualizar;
}

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  const url = new URL(pedido.url);
  if (pedido.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("/datos.json")) {
    evento.respondWith(redPrimero(pedido, DATOS));
  } else if (ES_LOCAL) {
    evento.respondWith(redPrimero(pedido, ARMAZON, 2500));
  } else if (pedido.mode === "navigate") {
    evento.respondWith(guardadoPrimero(new Request("./")).catch(() => caches.match("index.html")));
  } else {
    evento.respondWith(guardadoPrimero(pedido));
  }
});
