// Carga de scripts externos con versión fija y huella (SRI), una sola vez cada uno.
const cargados = new Map();

/** Agrega un <script> y espera a que cargue. Si falla, la próxima vez se vuelve a intentar. */
export function cargarScript(url, integridad) {
  if (!cargados.has(url)) {
    const promesa = new Promise((resolver, rechazar) => {
      const nodo = document.createElement("script");
      nodo.src = url;
      nodo.integrity = integridad;
      nodo.crossOrigin = "anonymous";
      nodo.onload = () => resolver();
      nodo.onerror = () => { nodo.remove(); rechazar(new Error(`No se pudo cargar ${url}`)); };
      document.head.append(nodo);
    });
    cargados.set(url, promesa.catch((error) => { cargados.delete(url); throw error; }));
  }
  return cargados.get(url);
}
