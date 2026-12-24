// Enlace del trimestre (DEMOSTRACIÓN): token = cliente-trimestre-vencimiento-firma.
// La clave está en el código a propósito, para poder mostrar la mecánica sin servidor.
// En la versión real firma y valida el servidor, y además pide un código que llega por mail.

const CLAVE_DEMO = "clave-de-demostracion-no-usar-en-produccion";
export const DIAS_VIGENCIA = 30;

async function firma(texto) {
  const datos = new TextEncoder();
  const clave = await crypto.subtle.importKey("raw", datos.encode(CLAVE_DEMO), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", clave, datos.encode(texto)));
  return [...bytes.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const compacta = (fecha) => fecha.toISOString().slice(0, 10).replace(/-/g, "");
export const aIso = (compactada) => `${compactada.slice(0, 4)}-${compactada.slice(4, 6)}-${compactada.slice(6)}`;

/** Fecha de vencimiento (AAAAMMDD) de un enlace generado `hoy`. */
export function vencimiento(hoy = new Date()) {
  return compacta(new Date(hoy.getTime() + DIAS_VIGENCIA * 864e5));
}

export async function crearToken(cliente, trimestre, vence = vencimiento()) {
  const cuerpo = `${cliente}-${trimestre}-${vence}`;
  return `${cuerpo}-${await firma(cuerpo)}`;
}

/** { ok, cliente, trimestre, vence } o { ok: false, motivo: "alterado" | "vencido" }. */
export async function leerToken(token, hoy = new Date()) {
  const m = /^([a-z0-9]+)-(\d{4}q[1-4])-(\d{8})-([0-9a-f]{32})$/.exec(token || "");
  if (!m) return { ok: false, motivo: "alterado" };
  const [, cliente, trimestre, vence, recibida] = m;
  if ((await firma(`${cliente}-${trimestre}-${vence}`)) !== recibida) return { ok: false, motivo: "alterado" };
  if (compacta(hoy) > vence) return { ok: false, motivo: "vencido", vence: aIso(vence) };
  return { ok: true, cliente, trimestre, vence: aIso(vence) };
}
