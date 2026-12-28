// Marca blanca: las marcas locales solo se activan en la computadora propia.
import test from "node:test";
import assert from "node:assert/strict";
import { marcaLocalPedida, marcaPublicaPedida, textoSobre, parDeColor } from "../js/marca.js";

test("?marca= solo vale en localhost y con un id simple", () => {
  assert.equal(marcaLocalPedida({ hostname: "localhost", search: "?marca=demo" }), "demo");
  assert.equal(marcaLocalPedida({ hostname: "datso653.github.io", search: "?marca=demo" }), null);
  assert.equal(marcaLocalPedida({ hostname: "127.0.0.1", search: "?marca=../x" }), null);
});

test("en la web solo se abren las marcas de muestra, no las locales", () => {
  const web = (marca) => ({ hostname: "datso653.github.io", search: `?marca=${marca}` });
  assert.equal(marcaPublicaPedida(web("verde")), "verde");
  assert.equal(marcaPublicaPedida(web("otra")), null);
  assert.equal(marcaPublicaPedida({ hostname: "localhost", search: "" }), null);
});

test("la web abre con Izco de muestra; en localhost ?marca=izco sigue siendo la marca local", () => {
  const web = (search) => ({ hostname: "datso653.github.io", search });
  assert.equal(marcaPublicaPedida(web("")), "izco-demo");
  assert.equal(marcaPublicaPedida(web("?intro=force")), "izco-demo");
  assert.equal(marcaPublicaPedida(web("?marca=izco")), "izco-demo");
  assert.equal(marcaPublicaPedida({ hostname: "127.0.0.1", search: "?marca=izco" }), null);
  assert.equal(marcaLocalPedida({ hostname: "127.0.0.1", search: "?marca=izco" }), "izco");
});

test("el texto sobre el color de la marca se lee", () => {
  assert.equal(textoSobre("#378F39"), "#FFFFFF");
  assert.equal(textoSobre("#ED913F"), "#111111");
});

/** Contraste WCAG entre dos colores. */
function contraste(a, b) {
  const lum = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

test("un color inválido no se aplica, y el verde de prueba tiene contraste de texto en los dos temas", () => {
  assert.equal(parDeColor("verde"), null);
  const verde = parDeColor({ claro: "#2E7D32", oscuro: "#5CC84A" });
  assert.ok(contraste(verde.claro, "#FAF7F1") >= 4.5);
  assert.ok(contraste(verde.oscuro, "#080909") >= 4.5);
  assert.ok(contraste(verde.claro, textoSobre(verde.claro)) >= 4.5);
  assert.ok(contraste(verde.oscuro, textoSobre(verde.oscuro)) >= 4.5);
});
