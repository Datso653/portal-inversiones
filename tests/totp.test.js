// Pruebas del TOTP con los vectores de los RFC. Se corren con:  node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import {
  base32Codificar, base32Decodificar, hotp, totp, verificarTotp, generarSecreto, uriOtpauth,
  generarCodigosRecuperacion, normalizarRecuperacion, huella, secretoEnGrupos, pasoDe,
} from "../js/seguridad/totp.js";

const SECRETO_ASCII = "12345678901234567890"; // la clave de prueba de los RFC 4226 y 6238
const SECRETO_B32 = base32Codificar(new TextEncoder().encode(SECRETO_ASCII));

test("base32: ida y vuelta y vector del RFC 4648", () => {
  assert.equal(base32Codificar(new TextEncoder().encode("foobar")), "MZXW6YTBOI");
  assert.deepEqual([...base32Decodificar("mzxw 6ytb-oi==")], [...new TextEncoder().encode("foobar")]);
  assert.equal(SECRETO_B32, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  const al_azar = crypto.getRandomValues(new Uint8Array(33));
  assert.deepEqual([...base32Decodificar(base32Codificar(al_azar))], [...al_azar]);
  assert.throws(() => base32Decodificar("ABC1"), /inválido/);
});

test("HOTP: los diez valores del RFC 4226 (apéndice D)", async () => {
  const esperados = ["755224", "287082", "359152", "969429", "338314", "254676", "287922", "162583", "399871", "520489"];
  for (const [contador, esperado] of esperados.entries()) {
    assert.equal(await hotp(new TextEncoder().encode(SECRETO_ASCII), contador), esperado);
  }
});

// RFC 6238, apéndice B (HMAC-SHA1). Los vectores son de 8 dígitos; con 6 dígitos queda su cola.
const VECTORES = [
  [59, "94287082"], [1111111109, "07081804"], [1111111111, "14050471"],
  [1234567890, "89005924"], [2000000000, "69279037"], [20000000000, "65353130"],
];

test("TOTP: vectores del RFC 6238 con 8 dígitos", async () => {
  for (const [segundos, esperado] of VECTORES) {
    assert.equal(await totp(SECRETO_B32, { ms: segundos * 1000, digitos: 8 }), esperado, `t = ${segundos}`);
  }
});

test("TOTP: los mismos vectores en modo de 6 dígitos", async () => {
  for (const [segundos, esperado] of VECTORES) {
    assert.equal(await totp(SECRETO_B32, { ms: segundos * 1000 }), esperado.slice(-6), `t = ${segundos}`);
  }
});

test("verificación: acepta ±1 paso, rechaza más lejos, formato inválido y reuso", async () => {
  const ms = 1111111109 * 1000;
  const codigo = await totp(SECRETO_B32, { ms });
  assert.equal(await verificarTotp(SECRETO_B32, codigo, { ms }), pasoDe(ms));
  assert.equal(await verificarTotp(SECRETO_B32, codigo, { ms: ms + 30000 }), pasoDe(ms));
  assert.equal(await verificarTotp(SECRETO_B32, codigo, { ms: ms - 30000 }), pasoDe(ms));
  assert.equal(await verificarTotp(SECRETO_B32, codigo, { ms: ms + 90000 }), null);
  assert.equal(await verificarTotp(SECRETO_B32, "12345", { ms }), null);
  assert.equal(await verificarTotp(SECRETO_B32, "abcdef", { ms }), null);
  assert.equal(await verificarTotp(SECRETO_B32, ` ${codigo.slice(0, 3)} ${codigo.slice(3)} `, { ms }), pasoDe(ms), "tolera espacios");
  assert.equal(await verificarTotp(SECRETO_B32, codigo, { ms, despuesDe: pasoDe(ms) }), null, "un paso ya usado no vale otra vez");
});

test("secreto nuevo: 160 bits, base32 válido y distinto cada vez", () => {
  const a = generarSecreto();
  const b = generarSecreto();
  assert.match(a, /^[A-Z2-7]{32}$/);
  assert.equal(base32Decodificar(a).length, 20);
  assert.notEqual(a, b);
  assert.equal(secretoEnGrupos("ABCDEFGHIJ"), "ABCD EFGH IJ");
});

test("URI otpauth: lleva emisor, cuenta, SHA1, 6 dígitos y 30 s", () => {
  const uri = uriOtpauth({ secreto: "JBSWY3DPEHPK3PXP", cuenta: "asesor@tumarca.com.ar", emisor: "Portal de inversiones" });
  const url = new URL(uri);
  assert.equal(url.protocol, "otpauth:");
  assert.equal(url.host, "totp");
  assert.equal(decodeURIComponent(url.pathname), "/Portal de inversiones:asesor@tumarca.com.ar");
  assert.equal(url.searchParams.get("secret"), "JBSWY3DPEHPK3PXP");
  assert.equal(url.searchParams.get("issuer"), "Portal de inversiones");
  assert.equal(url.searchParams.get("algorithm"), "SHA1");
  assert.equal(url.searchParams.get("digits"), "6");
  assert.equal(url.searchParams.get("period"), "30");
});

test("códigos de recuperación: diez, únicos, con forma abcd-efgh y comparables", async () => {
  const codigos = generarCodigosRecuperacion(10);
  assert.equal(codigos.length, 10);
  assert.equal(new Set(codigos).size, 10);
  for (const c of codigos) {
    assert.match(c, /^[a-z2-9]{4}-[a-z2-9]{4}$/);
    assert.doesNotMatch(c, /[ilo01]/);
  }
  assert.equal(normalizarRecuperacion(" ABCD efgh "), "abcd-efgh");
  assert.equal(normalizarRecuperacion("abcd-efgh"), "abcd-efgh");
  assert.equal(await huella("abcd-efgh"), await huella("abcd-efgh"));
  assert.notEqual(await huella("abcd-efgh"), await huella("abcd-efgi"));
  assert.match(await huella("x"), /^[0-9a-f]{64}$/);
});
