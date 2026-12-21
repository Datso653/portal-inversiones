// El flujo completo del doble factor sin navegador: alta, ingreso, reuso, recuperación y baja.
import test from "node:test";
import assert from "node:assert/strict";
import { totp } from "../js/seguridad/totp.js";
import {
  prepararActivacion, activar, tieneDobleFactor, verificarSegundoFactor, desactivar, regenerarCodigos,
  codigosDisponibles, olvidarTodos,
} from "../js/seguridad/doble-factor.js";

const AHORA = Date.UTC(2026, 11, 18, 15, 0, 0);

test("activar, ingresar, no reusar el código, usar y gastar un código de recuperación", async () => {
  olvidarTodos();
  const { secreto, uri } = prepararActivacion({ cuenta: "asesor@tumarca.com.ar", emisor: "Portal de inversiones" });
  assert.match(uri, /^otpauth:\/\/totp\//);
  assert.equal(tieneDobleFactor("u01"), false);

  assert.equal((await activar("u01", secreto, "000000", { ms: AHORA })).ok, false, "un código malo no activa");
  assert.equal(tieneDobleFactor("u01"), false);

  const alta = await activar("u01", secreto, await totp(secreto, { ms: AHORA }), { ms: AHORA });
  assert.equal(alta.ok, true);
  assert.equal(alta.codigos.length, 10);
  assert.equal(tieneDobleFactor("u01"), true);
  assert.equal(codigosDisponibles("u01"), 10);

  // El código con el que se activó ya está usado: no sirve para ingresar enseguida.
  assert.equal((await verificarSegundoFactor("u01", await totp(secreto, { ms: AHORA }), { ms: AHORA })).ok, false);
  // El del paso siguiente sí, y una sola vez.
  const siguiente = await totp(secreto, { ms: AHORA + 30000 });
  assert.deepEqual(await verificarSegundoFactor("u01", siguiente, { ms: AHORA + 30000 }), { ok: true, via: "totp" });
  assert.equal((await verificarSegundoFactor("u01", siguiente, { ms: AHORA + 30000 })).ok, false);

  // Código de recuperación: sirve una vez.
  const [primero] = alta.codigos;
  assert.deepEqual(await verificarSegundoFactor("u01", primero.toUpperCase()), { ok: true, via: "recuperacion" });
  assert.equal((await verificarSegundoFactor("u01", primero)).ok, false);
  assert.equal(codigosDisponibles("u01"), 9);
  assert.equal((await verificarSegundoFactor("u99", "123456")).ok, false, "otro usuario no tiene doble factor");
});

test("regenerar códigos y desactivar piden un código válido", async () => {
  olvidarTodos();
  const { secreto } = prepararActivacion({ cuenta: "x", emisor: "y" });
  const alta = await activar("u02", secreto, await totp(secreto, { ms: AHORA }), { ms: AHORA });
  assert.equal(await regenerarCodigos("u02", "000000", { ms: AHORA + 30000 }), null);
  const nuevos = await regenerarCodigos("u02", alta.codigos[0]);
  assert.equal(nuevos.length, 10);
  assert.equal((await verificarSegundoFactor("u02", alta.codigos[1])).ok, false, "los códigos viejos dejan de servir");
  assert.equal(await desactivar("u02", "000000"), false);
  assert.equal(tieneDobleFactor("u02"), true);
  assert.equal(await desactivar("u02", nuevos[0]), true);
  assert.equal(tieneDobleFactor("u02"), false);
});
