// Roles, permisos y secciones visibles. Toda la lógica de "quién ve qué" vive acá.
import { obtenerClientes, obtenerCarterasImportadas, esCarteraImportada } from "./datos.js";
import { accesoSimple, obtenerMarca } from "./marca.js";

export const ROLES = ["admin", "operador", "contador", "cliente"];
export const PERMISOS = ["verTodas", "verAsignadas", "editarClientes", "gestionarUsuarios", "armarReportes"];

/** Matriz rol × permiso (1 = tiene). */
export const MATRIZ = {
  admin: { verTodas: 1, verAsignadas: 1, editarClientes: 1, gestionarUsuarios: 1, armarReportes: 1 },
  operador: { verTodas: 1, verAsignadas: 1, editarClientes: 1, gestionarUsuarios: 0, armarReportes: 1 },
  contador: { verTodas: 0, verAsignadas: 1, editarClientes: 0, gestionarUsuarios: 0, armarReportes: 1 },
  cliente: { verTodas: 0, verAsignadas: 1, editarClientes: 0, gestionarUsuarios: 0, armarReportes: 1 },
};

/** Vistas que puede abrir cada rol. */
const VISTAS_POR_ROL = {
  admin: ["panel", "clientes", "cliente", "resumen", "trimestre", "enlaces", "revisar", "ficha", "fichas", "guion", "pizarra", "cruces", "limites", "usuarios", "importar", "reportes", "fuentes", "cuenta"],
  operador: ["panel", "clientes", "cliente", "resumen", "trimestre", "enlaces", "revisar", "ficha", "fichas", "guion", "pizarra", "cruces", "limites", "usuarios", "importar", "reportes", "fuentes", "cuenta"],
  contador: ["panel", "clientes", "cliente", "resumen", "ficha", "fichas", "cruces", "reportes", "fuentes", "cuenta"],
  cliente: ["resumen", "ficha", "reportes", "cuenta"],
};

export const puede = (usuario, permiso) => !!(usuario && MATRIZ[usuario.rol]?.[permiso]);
export const puedeVista = (usuario, vista) => !!(usuario && VISTAS_POR_ROL[usuario.rol]?.includes(vista));

/** Clientes que el usuario tiene permitido ver. */
export function clientesVisibles(usuario) {
  if (!usuario) return [];
  const todos = obtenerClientes();
  if (usuario.clientes === "todos") return todos;
  return todos.filter((c) => usuario.clientes.includes(c.id));
}

/** Las carteras que el usuario importó en esta sesión (solo las ven quienes ven todas las carteras). */
export const importadasVisibles = (usuario) => (puede(usuario, "verTodas") ? obtenerCarterasImportadas() : []);

/** Carteras del estudio más las importadas, para los selectores de reportes. */
export const carterasAccesibles = (usuario) => [...clientesVisibles(usuario), ...importadasVisibles(usuario)];

export const puedeVerCliente = (usuario, id) =>
  clientesVisibles(usuario).some((c) => c.id === id) || (esCarteraImportada(id) && puede(usuario, "verTodas"));

/** Dónde arranca cada uno. Con acceso simple (`simple`, por defecto el de la marca) el cliente va directo a su ficha. */
export function inicioDe(usuario, simple = accesoSimple()) {
  if (usuario.rol === "cliente") return `${simple ? "ficha" : "resumen"}-${usuario.clientes[0]}`;
  const { inicio } = obtenerMarca();
  return inicio && puedeVista(usuario, inicio) ? inicio : "panel";
}

/** Ítems del menú para el rol (el cliente ve "Mi cartera" apuntando a su ficha). */
export function itemsMenu(usuario) {
  const base = ["panel", "clientes", "ficha", "pizarra", "enlaces", "trimestre", "revisar", "cruces", "limites", "usuarios", "importar", "reportes", "fuentes", "cuenta"];
  if (usuario.rol === "cliente") {
    return [
      { id: "cartera", ruta: `resumen-${usuario.clientes[0]}`, clave: "nav.micartera", activo: "resumen" },
      { id: "ficha", ruta: `ficha-${usuario.clientes[0]}`, clave: "nav.ficha", activo: "ficha" },
      { id: "reportes", ruta: "reportes", clave: "nav.reportes", activo: "reportes" },
      { id: "cuenta", ruta: "cuenta", clave: "nav.cuenta", activo: "cuenta" },
    ];
  }
  const { secciones } = obtenerMarca(); // la marca puede simplificar el menú; las direcciones siguen andando
  return base
    .filter((v) => puedeVista(usuario, v) && (!secciones || secciones.includes(v)))
    .map((v) => ({ id: v, ruta: v, clave: `nav.${v}`, activo: v === "clientes" ? "clientes" : v }));
}
