// Ruteo por hash. Solo ASCII, dígitos y guiones: #panel, #cliente-c02, #reportes-c06.

export const VISTAS = ["inicio", "ingreso", "panel", "clientes", "cliente", "resumen", "trimestre", "enlaces", "revisar", "ficha", "fichas", "guion", "pizarra", "cruces", "limites", "usuarios", "reportes", "fuentes", "importar", "cuenta"];

/** "#cliente-c02" → { vista: "cliente", id: "c02" } */
export function parsearHash(hash) {
  const crudo = (hash || "").replace(/^#/, "");
  // Los tokens (trimestre "t-", cliente "c-") se validan enteros, firma incluida: no se tocan.
  if (crudo.startsWith("t-")) return { vista: "enlace", id: crudo.slice(2) };
  if (crudo.startsWith("c-")) return { vista: "enlace", tipo: "cliente", id: crudo.slice(2) };
  const limpio = crudo.toLowerCase();
  if (!limpio) return { vista: "inicio", id: null };
  const m = limpio.match(/^(cliente|resumen|reportes|revisar|ficha|guion)-([a-z0-9]+)$/);
  if (m) return { vista: m[1], id: m[2] };
  return { vista: VISTAS.includes(limpio) ? limpio : "desconocida", id: null };
}

export const hashDe = (vista, id) => `#${vista}${id ? `-${id}` : ""}`;

/** Navega a una ruta ("panel", "cliente-c02"). */
export function irA(ruta) {
  const destino = `#${ruta}`;
  if (location.hash === destino) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else location.hash = destino;
}
