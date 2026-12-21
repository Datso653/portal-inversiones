// Roles, permisos y secciones visibles. Toda la lógica de "quién ve qué" vive acá.
import { obtenerClientes } from "./datos.js";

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
  admin: ["panel", "clientes", "cliente", "cruces", "limites", "usuarios", "reportes", "fuentes"],
  operador: ["panel", "clientes", "cliente", "cruces", "limites", "usuarios", "reportes", "fuentes"],
  contador: ["panel", "clientes", "cliente", "cruces", "reportes", "fuentes"],
  cliente: ["cliente", "reportes"],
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

export const puedeVerCliente = (usuario, id) => clientesVisibles(usuario).some((c) => c.id === id);

/** Ruta de inicio según el rol. */
export function inicioDe(usuario) {
  if (usuario.rol === "cliente") return `cliente-${usuario.clientes[0]}`;
  return "panel";
}

/** Ítems del menú para el rol (el cliente ve "Mi cartera" apuntando a su ficha). */
export function itemsMenu(usuario) {
  const base = ["panel", "clientes", "cruces", "limites", "usuarios", "reportes", "fuentes"];
  if (usuario.rol === "cliente") {
    return [
      { id: "cartera", ruta: `cliente-${usuario.clientes[0]}`, clave: "nav.micartera", activo: "cliente" },
      { id: "reportes", ruta: "reportes", clave: "nav.reportes", activo: "reportes" },
    ];
  }
  return base
    .filter((v) => puedeVista(usuario, v))
    .map((v) => ({ id: v, ruta: v, clave: `nav.${v}`, activo: v === "clientes" ? "clientes" : v }));
}
