// Almacén de usuarios del estudio. Persiste en localStorage; si el almacenamiento falla
// (iframe con sandbox, modo privado) sigue funcionando en memoria.
import { estado } from "./estado.js";
import { obtenerUsuarios, obtenerMeta } from "./datos.js";

const CLAVE = "portal-asesor:usuarios:v1";

let usuarios = [];
let actividad = [];

const copiar = (x) => JSON.parse(JSON.stringify(x));

/** Registros de ejemplo para que el log no arranque vacío (son simulados, como el resto). */
function actividadInicial() {
  return [
    { ts: "2026-12-17T16:42", quien: "Back office", clave: "act.reporte", params: { nombre: "Hnos. Gaitán" } },
    { ts: "2026-12-17T11:05", quien: "Asesor principal", clave: "act.invito", params: { nombre: "Diego Arana" } },
    { ts: "2026-12-16T09:30", quien: "Asesor principal", clave: "act.suspendio", params: { nombre: "Tomás Bianchi" } },
  ];
}

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ usuarios }));
  } catch (e) {
    /* sin almacenamiento: los cambios viven en memoria hasta recargar */
  }
}

/** Carga lo guardado o, si no hay nada válido, los usuarios de demostración. */
export function iniciarUsuarios() {
  usuarios = copiar(obtenerUsuarios());
  try {
    const crudo = localStorage.getItem(CLAVE);
    if (crudo) {
      const guardado = JSON.parse(crudo);
      if (Array.isArray(guardado.usuarios) && guardado.usuarios.length) usuarios = guardado.usuarios;
    }
  } catch (e) {
    /* JSON dañado o almacenamiento bloqueado: se usan los de demostración */
  }
  actividad = actividadInicial();
}

export const listarUsuarios = () => usuarios;
export const obtenerUsuario = (id) => usuarios.find((u) => u.id === id) || null;
export const listarActividad = () => actividad;
/** Lo que hizo una persona en esta sesión (el registro anota el nombre de quien actuó). */
export const listarActividadDe = (nombre) => actividad.filter((a) => a.quien === nombre);

/** Usuario del almacén que corresponde a un cliente (rol cliente con esa cartera). */
export const usuarioDeCliente = (clienteId) =>
  usuarios.find((u) => u.rol === "cliente" && Array.isArray(u.clientes) && u.clientes.includes(clienteId)) || null;

/** Anota una acción en el registro de la sesión (hora simulada: 18-dic-2026 + hora local). */
export function registrar(clave, params = {}) {
  const ahora = new Date();
  const hh = String(ahora.getHours()).padStart(2, "0");
  const mm = String(ahora.getMinutes()).padStart(2, "0");
  actividad.unshift({
    ts: `${obtenerMeta().asof}T${hh}:${mm}`,
    quien: estado.usuario ? estado.usuario.nombre : "—",
    clave,
    params,
  });
  actividad = actividad.slice(0, 30);
}

export const emailValido = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
export const emailExiste = (email) => usuarios.some((u) => u.email.toLowerCase() === email.trim().toLowerCase());

export function invitar({ nombre, email, rol, clientes }) {
  const numero = usuarios.reduce((max, u) => Math.max(max, parseInt(u.id.slice(1), 10) || 0), 0) + 1;
  const nuevo = {
    id: `u${String(numero).padStart(2, "0")}`,
    nombre: nombre.trim(),
    email: email.trim(),
    rol,
    estado: "invitado",
    ultimo: null,
    clientes: rol === "admin" || rol === "operador" ? "todos" : clientes,
  };
  usuarios.push(nuevo);
  guardar();
  registrar("act.invito", { nombre: nuevo.nombre });
  return nuevo;
}

export function cambiarRol(id, rol) {
  const u = obtenerUsuario(id);
  if (!u || u.rol === rol) return;
  u.rol = rol;
  if (rol === "admin" || rol === "operador") u.clientes = "todos";
  else if (u.clientes === "todos") u.clientes = [];
  else if (rol === "cliente") u.clientes = u.clientes.slice(0, 1);
  guardar();
  registrar("act.rol", { nombre: u.nombre, rol });
}

/** Suspende a un usuario activo/invitado o reactiva a uno suspendido. */
export function alternarSuspension(id) {
  const u = obtenerUsuario(id);
  if (!u) return null;
  if (u.estado === "suspendido") {
    u.estado = u.ultimo ? "activo" : "invitado";
    registrar("act.reactivo", { nombre: u.nombre });
  } else {
    u.estado = "suspendido";
    registrar("act.suspendio", { nombre: u.nombre });
  }
  guardar();
  return u;
}

export function reenviarInvitacion(id) {
  const u = obtenerUsuario(id);
  if (!u) return;
  registrar("act.reenvio", { nombre: u.nombre });
}

/** Vuelve a los usuarios de demostración y borra lo guardado. */
export function restablecerUsuarios() {
  usuarios = copiar(obtenerUsuarios());
  actividad = actividadInicial();
  try {
    localStorage.removeItem(CLAVE);
  } catch (e) {
    /* nada que borrar */
  }
  registrar("act.restablecio");
}
