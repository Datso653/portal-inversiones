// Preferencias que el asesor fija por cliente en la demo (dólar, vara, períodos): se guardan en este navegador.
// Sin almacenamiento (o con el dato dañado) se recuerdan solo mientras dure la sesión.

/** { leer(id), fijar(id, valor) } sobre una clave de localStorage; fijar null borra la preferencia. */
export function preferenciaPorCliente(clave) {
  let memoria = null;
  const todas = () => {
    if (!memoria) {
      try {
        memoria = JSON.parse(localStorage.getItem(clave)) || {};
      } catch (e) {
        memoria = {};
      }
    }
    return memoria;
  };
  return {
    leer: (id) => todas()[id] ?? null,
    fijar: (id, valor) => {
      if (valor === null || valor === undefined) delete todas()[id];
      else todas()[id] = valor;
      try {
        localStorage.setItem(clave, JSON.stringify(memoria));
      } catch (e) {
        /* queda en memoria */
      }
    },
  };
}
