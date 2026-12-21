// Ruteo por hash. Solo ASCII, dígitos y guiones: #panel, #cliente-c02, #reportes-c06.

export const VISTAS = ["inicio", "ingreso", "panel", "clientes", "cliente", "cruces", "limites", "usuarios", "reportes", "fuentes", "importar", "cuenta"];

/** "#cliente-c02" → { vista: "cliente", id: "c02" } */
export function parsearHash(hash) {
  const limpio = (hash || "").replace(/^#/, "").toLowerCase();
  if (!limpio) return { vista: "inicio", id: null };
  const m = limpio.match(/^(cliente|reportes)-([a-z0-9]+)$/);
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
