// "Tu perfil: Conservador (85 % en el fondo en dólares, 15 % en el de pesos)", con la composición real.
import { h } from "../dom.js";
import { t, tieneClave } from "../i18n.js";
import { pct } from "../formato.js";
import { nombrePerfil } from "../componentes.js";
import { composicionDe } from "../composicion.js";

function detalle(c) {
  const { fondoUsd, fondoArs, usd, ars } = composicionDe(c);
  const entero = (v) => pct(v, 0);
  if (fondoUsd + fondoArs < 0.5) return t("perfil.en_monedas", { usd: entero(usd), ars: entero(ars) });
  const otros = 1 - fondoUsd - fondoArs;
  const clave = fondoUsd && fondoArs ? "perfil.en_fondos" : fondoUsd ? "perfil.en_fondo_usd" : "perfil.en_fondo_ars";
  const partes = t(clave, { usd: entero(fondoUsd), ars: entero(fondoArs) });
  return otros > 0.005 ? `${partes}${t("perfil.y_otros", { otros: entero(otros) })}` : partes;
}

export const lineaPerfil = (c) => h("div", { class: "foto-perfil" },
  h("p", { id: "foto-perfil" }, t("perfil.linea", { perfil: nombrePerfil(c.perfil), detalle: detalle(c) })),
  tieneClave(`perfil.desc.${c.perfil}`) ? h("p", { class: "nota" }, t(`perfil.desc.${c.perfil}`)) : null);
