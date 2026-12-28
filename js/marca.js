// MARCA BLANCA: nombre, logo, colores, tipografía y tema salen de un archivo marca.json.
// Si el archivo falta o viene incompleto queda el neutro. En localhost, `?marca=<id>` usa
// marcas-locales/<id>/marca.json (carpeta que no se publica) para mostrarle a una firma su portal.
// Las de MARCAS_PUBLICAS son firmas inventadas (carpeta marcas/) y se abren desde cualquier lado.

// Los colores aceptan "#rrggbb" o { "claro": "#…", "oscuro": "#…" } (uno por tema, para que haya contraste).
// `secciones`: qué ve el asesor en el menú (null = todas). Las demás siguen accesibles por su dirección.
// `portada`: { titulo: "logo" } pone el logo en lugar del nombre escrito; { estilo: "marca" } suma
// la estética de la firma a la apertura (lavado del color, títulos y botones con su tipografía).
// { simple: true } reemplaza la portada y el ingreso por una sola pantalla sobria: el logo, un botón y «Soy asesor»;
// el cliente ve su ficha sin menú.
// `planilla`: { json, xlsx, archivo } — la ficha abre esa planilla «Detalle de resultados».
// `clientes` (solo marcas locales): archivo { clientes, usuarios } que se suma adelante de los simulados.
// `fondos` (solo marcas locales): archivo { fondos: [{ id, nombre, moneda, fuente, fechas, vcp }] } con los fondos
// contra los que la firma compara las carteras; se suman a «Comparado con el mercado».
// `powered`: false saca el «Powered by La Pizarra» (por defecto se muestra).
// `inicio`: la sección donde arranca el asesor (por defecto, el panel).
// `abrirCliente`: "ficha" hace que la lista de clientes abra la ficha simple (por defecto, la ficha completa).
const NEUTRA = {
  id: null, nombre: "Tu marca", nombreCorto: "Portal", logo: null, logoOscuro: null, logoIncluyeNombre: false,
  colorPrimario: null, colorAcento: null, colores: null, tipografiaTitulos: null, tema: "dark", secciones: null,
  portada: null, planilla: null, clientes: null, fondos: null, powered: true, inicio: null, abrirCliente: null,
};

/** Marcas que se publican, siempre con clientes ficticios. «simple» es la firma verde con el acceso simple. */
const MARCAS_PUBLICAS = ["verde", "simple", "izco-demo"];
// La que se ve al entrar a la web sin pedir ninguna. En localhost no hay marca de entrada, y ?marca=izco abre la local.
const MARCA_DE_LA_WEB = "izco-demo";
const enLocalhost = (ubicacion) => ["localhost", "127.0.0.1"].includes(ubicacion.hostname);

let marca = NEUTRA;
export const obtenerMarca = () => marca;
/** La marca pidió el acceso simple: una pantalla de ingreso y el cliente directo a su ficha, sin menú. */
export const accesoSimple = () => marca.portada?.simple === true;

/** Id de la marca local pedida por la dirección (solo en la computadora propia). */
export function marcaLocalPedida(ubicacion) {
  if (!enLocalhost(ubicacion)) return null;
  const id = new URLSearchParams(ubicacion.search).get("marca");
  return /^[a-z0-9-]+$/.test(id || "") ? id : null;
}

/** Id de la marca publicada que corresponde a la dirección, o null. */
export function marcaPublicaPedida(ubicacion) {
  const id = new URLSearchParams(ubicacion.search).get("marca");
  if (!enLocalhost(ubicacion) && (!id || id === "izco")) return MARCA_DE_LA_WEB;
  return MARCAS_PUBLICAS.includes(id) ? id : null;
}

async function leer(ruta) {
  try {
    const resp = await fetch(ruta);
    return resp.ok ? await resp.json() : null;
  } catch (e) {
    return null;
  }
}

export async function cargarMarca() {
  const publica = marcaPublicaPedida(location);
  const id = publica || marcaLocalPedida(location);
  const carpeta = publica ? `marcas/${id}/` : `marcas-locales/${id}/`;
  const propia = id ? await leer(`${carpeta}marca.json`) : null;
  const datos = propia || (await leer("marca.json")) || {};
  marca = { ...NEUTRA, ...datos, id: propia ? id : null };
  if (propia) ["logo", "logoOscuro"].forEach((k) => { if (marca[k]) marca[k] = carpeta + marca[k]; });
  // Planilla y clientes propios: solo desde la carpeta de la marca, nunca desde el marca.json general.
  if (propia && marca.planilla) marca.planilla = { ...marca.planilla, json: carpeta + marca.planilla.json, xlsx: carpeta + marca.planilla.xlsx };
  else marca.planilla = null;
  marca.clientes = propia && !publica && marca.clientes ? carpeta + marca.clientes : null;
  marca.fondos = propia && !publica && marca.fondos ? carpeta + marca.fondos : null;
  aplicar(marca);
  return marca;
}

// ---------- Aplicación a la página ----------

const COLOR = /^#[0-9a-f]{6}$/i;

/** Texto que se lee sobre un color: blanco u oscuro según su luminancia. */
export function textoSobre(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? "#111111" : "#FFFFFF";
}

/** { claro, oscuro } a partir de un color o un par; null si no es válido. */
export function parDeColor(valor) {
  const par = typeof valor === "string" ? { claro: valor, oscuro: valor } : valor;
  return par && COLOR.test(par.claro || "") && COLOR.test(par.oscuro || "") ? par : null;
}

const porTema = ({ claro, oscuro }) => `light-dark(${claro}, ${oscuro})`;

function variablesDe(m) {
  const v = {};
  const acento = parDeColor(m.colorAcento);
  const primario = parDeColor(m.colorPrimario);
  if (acento) {
    const tono = porTema(acento);
    Object.assign(v, {
      "--amber": tono, "--on-amber": porTema({ claro: textoSobre(acento.claro), oscuro: textoSobre(acento.oscuro) }),
      "--amber-suave": `color-mix(in srgb, ${tono} 10%, transparent)`,
      "--banner-halo": `color-mix(in srgb, ${tono} 16%, transparent)`,
    });
  }
  if (primario) v["--marca-primario"] = porTema(primario);
  // Colores del tema claro (el oscuro conserva los de la casa).
  const c = m.colores || {};
  if (COLOR.test(c.fondo || "")) {
    v["--bg"] = `light-dark(${c.fondo}, #080909)`;
    v["--banner-fondo"] = `light-dark(${c.fondo}, #0E0E0D)`;
  }
  if (COLOR.test(c.texto || "")) v["--text"] = `light-dark(${c.texto}, #F2F1ED)`;
  if (COLOR.test(c.gris || "")) {
    Object.assign(v, { "--text-dim": `light-dark(${c.gris}, #BDBDB6)`, "--text-mute": `light-dark(${c.gris}, #92948F)`, "--crema": `light-dark(${c.gris}, #DED3BE)` });
  }
  return v;
}

function cargarTipografia(nombre) {
  if (!/^[A-Za-z0-9 ]+$/.test(nombre || "")) return;
  const enlace = document.createElement("link");
  enlace.rel = "stylesheet";
  enlace.href = `https://fonts.googleapis.com/css2?family=${nombre.replace(/ /g, "+")}:wght@300;400;500;600;700&display=swap`;
  document.head.append(enlace);
  document.documentElement.style.setProperty("--titulos", `"${nombre}", var(--sans)`);
  document.documentElement.dataset.titulos = "marca";
}

/** El manifiesto de la app instalada toma el nombre de la marca (solo si no es la neutra). */
async function ajustarManifiesto(m) {
  const enlace = document.querySelector('link[rel="manifest"]');
  const base = await leer("manifest.webmanifest");
  if (!enlace || !base) return;
  const absoluta = (ruta) => new URL(ruta, location.href).href;
  const nuevo = {
    ...base, id: absoluta("./"), name: m.nombre, short_name: m.nombreCorto, start_url: absoluta(location.search || "./"),
    scope: absoluta("./"), icons: base.icons.map((i) => ({ ...i, src: absoluta(i.src) })),
  };
  enlace.href = URL.createObjectURL(new Blob([JSON.stringify(nuevo)], { type: "application/manifest+json" }));
}

/** El ícono de la pestaña, con el color de la marca. */
function ponerFavicon(color) {
  const enlace = document.querySelector('link[rel="icon"]');
  if (enlace) enlace.href = enlace.getAttribute("href").replace(/%23ed913f/i, `%23${color.slice(1)}`);
}

function aplicar(m) {
  const raiz = document.documentElement;
  const variables = variablesDe(m);
  Object.entries(variables).forEach(([k, v]) => raiz.style.setProperty(k, v));
  const acento = parDeColor(m.colorAcento);
  if (acento) ponerFavicon(acento.oscuro);
  if (variables["--amber"]) raiz.dataset.marca = "propia"; // apaga los tonos cálidos de la casa
  cargarTipografia(m.tipografiaTitulos);
  if (m.portada?.estilo === "marca") raiz.dataset.portada = "marca";
  if (m.tema === "light" || !raiz.dataset.theme) raiz.dataset.theme = m.tema === "light" ? "light" : "dark";
  if (m.nombre !== NEUTRA.nombre) {
    document.title = `${m.nombre} · ${document.title}`;
    ajustarManifiesto(m);
  }
}
