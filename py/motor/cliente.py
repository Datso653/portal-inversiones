# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/cliente.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Calcula el resultado completo de un cliente: la misma salida que el `datos.json` de la demo.

Recorre las fechas de la grilla una por una. En cada fecha:
  1. se aplican los movimientos INTERNOS (cobros, comisiones, ajuste de futuros): son rendimiento;
  2. se valúa la cartera ("antes del flujo");
  3. se mide el rendimiento del período (TWR) y la contribución de cada instrumento;
  4. se aplican las OPERACIONES (aportes, retiros, compras, ventas) y se valúa de nuevo ("después").
Con las dos series de valores salen el TWR, la ganancia y la atribución.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from . import limites, twr
from .atribucion import Atribucion
from .cartera import Cartera, efecto_efectivo, ordenar_operaciones
from .datos_mercado import DatosMercado
from .modelo import (CLAVE_EFECTIVO, EXTERNOS, INTERNOS, EntradaCliente, ErrorDeCalculo, Movimiento,
                     Tenencia)
from .valuacion import Valuacion, nocional_ars, valuar


@dataclass
class Opciones:
    mercado: DatosMercado
    grilla: list[str] | None = None                       # fechas de valuación; por defecto, las del MEP
    limites_por_perfil: dict = field(default_factory=dict)  # {perfil: [(regla, tipo, limite)]}


@dataclass
class Historia:
    """Lo que se va juntando al recorrer las fechas."""
    antes: list[float] = field(default_factory=list)       # valor antes de aportes/retiros de cada fecha
    post: list[float] = field(default_factory=list)        # valor después
    flujos: list[float] = field(default_factory=list)      # aportes (+) y retiros (-) en pesos
    atribucion: Atribucion = field(default_factory=Atribucion)
    avisos: list[dict] = field(default_factory=list)


def _aviso(codigo: str, es: str, en: str) -> dict:
    return {"codigo": codigo, "es": es, "en": en}


# ---------------------------------------------------------------------------------------------
# Preparar las entradas
# ---------------------------------------------------------------------------------------------

def _tenencias_iniciales(tenencias: list[Tenencia], inicio: str) -> list[Tenencia]:
    """La foto más reciente de tenencias hasta la fecha de inicio (las posteriores no se usan)."""
    previas = [t for t in tenencias if t.fecha <= inicio]
    if not previas:
        return []
    ultima = max(t.fecha for t in previas)
    return [t for t in previas if t.fecha == ultima]


def _indice_de_grilla(fecha: str, grilla: list[str]) -> int | None:
    """Primera fecha de la grilla igual o posterior al movimiento; None si cae fuera."""
    if fecha < grilla[0] or fecha > grilla[-1]:
        return None
    return next(i for i, g in enumerate(grilla) if g >= fecha)


def _repartir_movimientos(movs: list[Movimiento], grilla: list[str], avisos: list[dict]):
    """Para cada fecha de la grilla: (movimientos internos, operaciones). Lo que cae fuera de la grilla se avisa."""
    por_fecha = [([], []) for _ in grilla]
    for mov in movs:
        i = _indice_de_grilla(mov.fecha, grilla)
        if i is None:
            avisos.append(_aviso("movimiento_fuera_de_grilla",
                                 f"El movimiento del {mov.fecha} ({mov.tipo}) cae fuera del período calculado y se ignoró.",
                                 f"The {mov.fecha} movement ({mov.tipo}) is outside the calculated period and was ignored."))
            continue
        por_fecha[i][0 if mov.tipo in INTERNOS else 1].append(mov)
    return por_fecha


# ---------------------------------------------------------------------------------------------
# Recorrer las fechas
# ---------------------------------------------------------------------------------------------

def _retorno(clave: str, fecha_ant: str, fecha: str, m: DatosMercado) -> float:
    """Rendimiento de una clave (ticker o efectivo) entre dos fechas, medido en pesos."""
    if clave == CLAVE_EFECTIVO["ARS"]:
        return 0.0
    if clave == CLAVE_EFECTIVO["USD"]:
        return m.mep(fecha) / m.mep(fecha_ant) - 1
    return m.precio_ars(clave, fecha) / m.precio_ars(clave, fecha_ant) - 1


def _aplicar_internos(cartera: Cartera, internos: list[Movimiento], fecha: str, m: DatosMercado) -> dict[str, float]:
    """Aplica cobros/comisiones/ajustes y devuelve lo que aportaron al rendimiento, en pesos por clave."""
    ingresos: dict[str, float] = {}
    for mov in internos:
        moneda, delta = efecto_efectivo(mov, m.instrumentos)
        cartera.aplicar(mov, m.instrumentos)
        clave = mov.ticker or CLAVE_EFECTIVO[moneda]
        ingresos[clave] = ingresos.get(clave, 0.0) + delta * m.fx(moneda, fecha)
    return ingresos


def _aplicar_operaciones(cartera: Cartera, ops: list[Movimiento], fecha: str, m: DatosMercado) -> float:
    """Aplica aportes/retiros/compras/ventas y devuelve el flujo externo neto en pesos."""
    flujo = 0.0
    for mov in ordenar_operaciones(ops, m.instrumentos):
        moneda, delta = efecto_efectivo(mov, m.instrumentos)
        cartera.aplicar(mov, m.instrumentos)
        if mov.tipo in EXTERNOS:
            flujo += delta * m.fx(moneda, fecha)
    return flujo


def _avisar_saldos_negativos(cartera: Cartera, fecha: str, m: DatosMercado, avisos: list[dict]) -> None:
    for tipo, clave, saldo in cartera.saldos_negativos(m.instrumentos):
        que = f"el efectivo en {clave}" if tipo == "efectivo" else f"la posición en {clave}"
        what = f"{clave} cash" if tipo == "efectivo" else f"the {clave} position"
        avisos.append(_aviso("saldo_negativo", f"El {fecha} {que} quedó en negativo ({saldo:,.2f}): faltan movimientos.",
                             f"On {fecha} {what} went negative ({saldo:,.2f}): movements are missing."))


def _recorrer(cartera: Cartera, por_fecha, grilla: list[str], m: DatosMercado) -> Historia:
    h = Historia()
    previa: Valuacion | None = None
    for i, fecha in enumerate(grilla):
        internos, operaciones = por_fecha[i]
        ingresos = _aplicar_internos(cartera, internos, fecha, m)
        antes = valuar(cartera, m, fecha)
        if previa is not None:
            retornos = {k: _retorno(k, grilla[i - 1], fecha, m) for k in previa.por_clave}
            h.atribucion.sumar_periodo(previa.total, previa.por_clave, retornos, ingresos)
        flujo = _aplicar_operaciones(cartera, operaciones, fecha, m)
        _avisar_saldos_negativos(cartera, fecha, m, h.avisos)
        previa = valuar(cartera, m, fecha)
        h.antes.append(antes.total)
        h.post.append(previa.total)
        h.flujos.append(flujo)
    return h


# ---------------------------------------------------------------------------------------------
# Armar el resultado
# ---------------------------------------------------------------------------------------------

def _precio_base_ars(clave: str, grilla: list[str], m: DatosMercado) -> float:
    """Precio en pesos a la primera fecha; si el instrumento aún no cotizaba, su primer precio disponible."""
    if m.precios.en(clave, grilla[0]) is not None:
        return m.precio_ars(clave, grilla[0])
    primera = m.precios.serie(clave).primera_fecha()
    return m.precio_ars(clave, primera)


def _rend_ars(clave: str, grilla: list[str], m: DatosMercado) -> float:
    if clave == CLAVE_EFECTIVO["ARS"]:
        return 0.0
    if clave == CLAVE_EFECTIVO["USD"]:
        return m.mep(grilla[-1]) / m.mep(grilla[0]) - 1
    return m.precio_ars(clave, grilla[-1]) / _precio_base_ars(clave, grilla, m) - 1


def _ficha(clave: str, m: DatosMercado) -> tuple[str, str, str, str]:
    """(nombre, clase, moneda, origen) de una tenencia."""
    if clave in m.instrumentos:
        i = m.instrumentos[clave]
        return i.nombre, i.clase, i.moneda, i.origen
    if clave == CLAVE_EFECTIVO["USD"]:
        return "Efectivo en dólares", "liquidez", "USD", "real"
    return "Efectivo en pesos", "liquidez", "ARS", "real"


def _armar_tenencias(final: Valuacion, contrib: dict[str, float], grilla: list[str], m: DatosMercado) -> list[dict]:
    tenencias = []
    for clave, valor in sorted(final.por_clave.items(), key=lambda kv: -kv[1]):
        if round(valor) == 0:
            continue
        nombre, clase, moneda, origen = _ficha(clave, m)
        tenencias.append({
            "id": clave.lower(), "nombre": nombre, "clase": clase, "moneda": moneda, "origen": origen,
            "valor_ars": round(valor), "peso": round(valor / final.total, 4),
            "rend_ars": round(_rend_ars(clave, grilla, m), 4),
            "contrib": round(contrib.get(clave, 0.0), 4)})
    return tenencias


def _por_clase(tenencias: list[dict]) -> dict[str, float]:
    por_clase: dict[str, float] = {}
    for t in tenencias:
        por_clase[t["clase"]] = por_clase.get(t["clase"], 0) + t["peso"]
    return por_clase


def _posicion_en_futuros(entrada: EntradaCliente, cartera: Cartera, grilla: list[str], m: DatosMercado,
                         valor_final: float) -> dict | None:
    """Resumen de la posición abierta en futuros (el de mayor nocional), con el formato `soja` de la demo."""
    abiertos = [t for t, q in cartera.posiciones.items() if m.instrumentos[t].es_futuro and abs(q) > 1e-12]
    if not abiertos:
        return None
    fin = grilla[-1]
    ticker = max(abiertos, key=lambda t: abs(cartera.posiciones[t]) * m.precio_ars(t, fin))
    cantidad = cartera.posiciones[ticker]
    aperturas = sorted((x for x in entrada.movimientos if x.ticker == ticker and x.tipo in ("compra", "venta")),
                       key=lambda x: x.fecha)
    pnl_usd = sum(x.monto / (1 if x.moneda == "USD" else m.mep(x.fecha))
                  for x in entrada.movimientos if x.tipo == "ajuste_futuro" and x.ticker == ticker)
    return {"toneladas": int(cantidad) if cantidad == int(cantidad) else cantidad,
            "entrada_fecha": aperturas[0].fecha if aperturas else None,
            "precio_entrada": round(aperturas[0].precio, 1) if aperturas and aperturas[0].precio else None,
            "precio_actual": round(m.precio(ticker, fin), 1), "pnl_usd": round(pnl_usd),
            "nocional_pct": round(nocional_ars(cartera, m, fin) / valor_final, 4) if valor_final > 1e-9 else 0.0,
            "posicion": "comprado" if cantidad > 0 else "vendido"}


def calcular_cliente_detallado(entrada: EntradaCliente, opciones: Opciones) -> tuple[dict, list[dict]]:
    """Devuelve (resultado, avisos). El resultado tiene exactamente las claves del cliente de datos.json."""
    m = opciones.mercado
    grilla = opciones.grilla or m.grilla_por_defecto()
    if not grilla:
        raise ErrorDeCalculo("No hay fechas para calcular: falta el dólar MEP.", "No dates to calculate: MEP is missing.")
    avisos: list[dict] = []
    cartera = Cartera(_tenencias_iniciales(entrada.tenencias, grilla[0]))
    h = _recorrer(cartera, _repartir_movimientos(entrada.movimientos, grilla, avisos), grilla, m)

    indice = twr.encadenar(h.antes, h.post)
    indice_usd = twr.a_usd(indice, [m.mep(f) for f in grilla])
    capital, valor_final = h.post[0], h.post[-1]
    aportes = sum(h.flujos[1:])                    # lo aportado el primer día ya es parte del capital inicial
    contrib = h.atribucion.escalar(indice[-1] - 1)
    tenencias = _armar_tenencias(valuar(cartera, m, grilla[-1]), contrib, grilla, m)
    por_clase = _por_clase(tenencias)
    soja = _posicion_en_futuros(entrada, cartera, grilla, m, valor_final)
    actuales = limites.exposiciones(
        por_clase, sum(t["peso"] for t in tenencias if t["moneda"] == "ARS"),
        nocional_ars(cartera, m, grilla[-1]) / valor_final if valor_final > 1e-9 else 0.0)
    futuros = sum(v for k, v in contrib.items() if k in m.instrumentos and m.instrumentos[k].clase == "futuros")

    resultado = {
        "id": entrada.cliente.cliente_id, "nombre": entrada.cliente.nombre, "perfil": entrada.cliente.perfil,
        "valor_ars": [round(v) for v in h.post],
        "twr_ars": [round(100 * t, 3) for t in indice],
        "twr_usd": [round(100 * t, 3) for t in indice_usd],
        "capital_inicial": round(capital, 2), "aportes_netos": round(aportes, 2),
        "ganancia_ars": round(twr.ganancia(valor_final, capital, aportes)),
        "rend_simple": round(twr.rendimiento_simple(capital, valor_final), 4),
        "rend_twr_ars": round(indice[-1] - 1, 4), "rend_twr_usd": round(indice_usd[-1] - 1, 4),
        "movimientos": [{"fecha": grilla[i], "monto": round(f, 2), "tipo": "aporte" if f > 0 else "retiro"}
                        for i, f in enumerate(h.flujos) if i > 0 and abs(f) > 1e-9],
        "tenencias": tenencias, "contrib_futuros": round(futuros, 4),
        "por_clase": {k: round(v, 4) for k, v in por_clase.items()},
        "limites": limites.evaluar(opciones.limites_por_perfil.get(entrada.cliente.perfil, []), actuales),
        "soja": soja,
    }
    return resultado, avisos + h.avisos


def calcular_cliente(entrada: EntradaCliente, opciones: Opciones) -> dict:
    return calcular_cliente_detallado(entrada, opciones)[0]


def calcular_todos(entradas: list[EntradaCliente], opciones: Opciones) -> list[dict]:
    return [calcular_cliente(e, opciones) for e in entradas]
