// Contraseña de un solo uso por tiempo (TOTP, RFC 6238) con WebCrypto: HMAC-SHA1, pasos de 30 s y 6 dígitos,
// lo mismo que entienden Google Authenticator, Authy o 1Password. No toca el DOM: se prueba con `node --test`.

const ALFABETO_BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const ALFABETO_RECUPERACION = "abcdefghjkmnpqrstuvwxyz23456789"; // sin letras que se confunden (i, l, o, 0, 1)
const cripto = () => globalThis.crypto;
const codificador = new TextEncoder();

// ---------- Base32 (RFC 4648) ----------

export function base32Codificar(bytes) {
  let bits = 0;
  let acumulado = 0;
  let salida = "";
  for (const byte of bytes) {
    acumulado = (acumulado << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      salida += ALFABETO_BASE32[(acumulado >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) salida += ALFABETO_BASE32[(acumulado << (5 - bits)) & 31];
  return salida;
}

/** Decodifica base32 tolerando minúsculas, espacios, guiones y el relleno "=". Lanza si hay un carácter inválido. */
export function base32Decodificar(texto) {
  const limpio = texto.toUpperCase().replace(/[\s=-]/g, "");
  const bytes = [];
  let bits = 0;
  let acumulado = 0;
  for (const letra of limpio) {
    const valor = ALFABETO_BASE32.indexOf(letra);
    if (valor < 0) throw new Error(`Carácter inválido en base32: ${letra}`);
    acumulado = (acumulado << 5) | valor;
    bits += 5;
    if (bits >= 8) {
      bytes.push((acumulado >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes);
}

// ---------- HOTP y TOTP ----------

const aBytes = (contador) => {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, BigInt(contador));
  return bytes;
};

/** HOTP (RFC 4226): HMAC-SHA1 del contador, truncado a `digitos` cifras. `clave` son los bytes del secreto. */
export async function hotp(clave, contador, digitos = 6) {
  const llave = await cripto().subtle.importKey("raw", clave, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const mac = new Uint8Array(await cripto().subtle.sign("HMAC", llave, aBytes(contador)));
  const desde = mac[mac.length - 1] & 15;
  const entero = ((mac[desde] & 127) << 24) | (mac[desde + 1] << 16) | (mac[desde + 2] << 8) | mac[desde + 3];
  return String(entero % 10 ** digitos).padStart(digitos, "0");
}

/** Número de paso de 30 s al que corresponde un instante (milisegundos desde 1970). */
export const pasoDe = (ms = Date.now(), segundos = 30) => Math.floor(ms / 1000 / segundos);

/** Código vigente para un secreto en base32. */
export function totp(secretoBase32, { ms = Date.now(), segundos = 30, digitos = 6 } = {}) {
  return hotp(base32Decodificar(secretoBase32), pasoDe(ms, segundos), digitos);
}

/**
 * Comprueba un código admitiendo `ventana` pasos de diferencia de reloj (±30 s por defecto).
 * Devuelve el número de paso que coincidió o null. Con `despuesDe` rechaza pasos ya usados (RFC 6238, 5.2).
 */
export async function verificarTotp(secretoBase32, codigo, { ms = Date.now(), segundos = 30, digitos = 6, ventana = 1, despuesDe = -1 } = {}) {
  const limpio = String(codigo).replace(/\s/g, "");
  if (!new RegExp(`^\\d{${digitos}}$`).test(limpio)) return null;
  const clave = base32Decodificar(secretoBase32);
  const actual = pasoDe(ms, segundos);
  for (let desfase = -ventana; desfase <= ventana; desfase += 1) {
    const paso = actual + desfase;
    if (paso <= despuesDe) continue;
    if (igualesEnTiempoConstante(await hotp(clave, paso, digitos), limpio)) return paso;
  }
  return null;
}

function igualesEnTiempoConstante(a, b) {
  if (a.length !== b.length) return false;
  let diferencia = 0;
  for (let i = 0; i < a.length; i += 1) diferencia |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferencia === 0;
}

// ---------- Alta de un secreto ----------

/** Secreto nuevo de 160 bits (20 bytes, el tamaño que recomienda el RFC 4226), en base32. */
export function generarSecreto(bytes = 20) {
  return base32Codificar(cripto().getRandomValues(new Uint8Array(bytes)));
}

/** Dirección otpauth:// que leen las apps autenticadoras al escanear el QR. */
export function uriOtpauth({ secreto, cuenta, emisor, digitos = 6, segundos = 30 }) {
  const etiqueta = `${encodeURIComponent(emisor)}:${encodeURIComponent(cuenta)}`;
  const params = new URLSearchParams({ secret: secreto, issuer: emisor, algorithm: "SHA1", digits: String(digitos), period: String(segundos) });
  return `otpauth://totp/${etiqueta}?${params}`;
}

/** La clave en grupos de cuatro para que se lea y se tipee mejor: "ABCD EFGH …". */
export const secretoEnGrupos = (secreto) => secreto.replace(/(.{4})(?=.)/g, "$1 ");

// ---------- Códigos de recuperación ----------

function letraAlAzar() {
  // Rechazo de los valores que sesgarían el reparto (256 no es múltiplo del largo del alfabeto).
  const limite = 256 - (256 % ALFABETO_RECUPERACION.length);
  for (;;) {
    const [byte] = cripto().getRandomValues(new Uint8Array(1));
    if (byte < limite) return ALFABETO_RECUPERACION[byte % ALFABETO_RECUPERACION.length];
  }
}

/** Códigos de un solo uso con forma "abcd-efgh". Se muestran una vez; después solo se guarda su huella. */
export function generarCodigosRecuperacion(cantidad = 10) {
  const grupo = () => Array.from({ length: 4 }, letraAlAzar).join("");
  return Array.from({ length: cantidad }, () => `${grupo()}-${grupo()}`);
}

/** Forma canónica para comparar lo que tipeó la persona (sin espacios, en minúscula, con un guion en el medio). */
export function normalizarRecuperacion(texto) {
  const limpio = String(texto).toLowerCase().replace(/[^a-z0-9]/g, "");
  return limpio.length === 8 ? `${limpio.slice(0, 4)}-${limpio.slice(4)}` : limpio;
}

/** Huella SHA-256 en hexadecimal (para guardar los códigos de recuperación sin dejarlos a la vista). */
export async function huella(texto) {
  const resumen = new Uint8Array(await cripto().subtle.digest("SHA-256", codificador.encode(texto)));
  return [...resumen].map((b) => b.toString(16).padStart(2, "0")).join("");
}
