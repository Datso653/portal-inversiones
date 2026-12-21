# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/impositivo.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Resumen del año para el contador: qué tenía el cliente, qué cobró y qué resultado dejaron las ventas.

Es INFORMACIÓN, no una liquidación de impuestos. Este módulo solo CLASIFICA por tipo (intereses de títulos públicos,
dividendos del exterior, etc.): NO dice si algo está exento o gravado, ni a qué alícuota, ni qué se puede deducir.
Eso lo decide el contador, que además trabaja con la normativa vigente y la situación de cada cliente.

Qué trae el resumen (ver `resumen_impositivo`):
- `tenencias`: lo que tiene a la fecha de valuación, con cantidad y valor en pesos.
- `rentas`: los cobros del año (cupones, dividendos) agrupados por tipo e instrumento, en pesos al MEP de cada cobro.
  La devolución de capital (amortización) no es renta: queda aparte, en `totales`.
- `resultados_venta`: cada venta con su costo, calculado por lotes FIFO (el primero que entra es el primero que sale)
  con `libro.py`. Las tenencias con que arranca el período entran al costo que valían ese día: no se conoce lo que
  costaron antes. Las puntas de dólar MEP (AL30 / AL30D) son cambio de moneda y no figuran.
- `resultados_futuros`: lo liquidado por diferencia en futuros durante el año.

Los precios de la demo ya incluyen los cobros (retorno total); acá se muestran para el contador y no se suman de nuevo.
"""

from __future__ import annotations

from collections import defaultdict

from . import libro
from .datos_mercado import DatosMercado
from .eventos import Posiciones
from .modelo import CLAVE_EFECTIVO, EntradaCliente

TIPOS_DE_RENTA = ("intereses_titulos_publicos", "intereses_obligaciones_negociables", "dividendos_exterior",
                  "dividendos_locales", "rendimientos_fci")
CATEGORIAS_DE_VENTA = ("inversion", "vencimiento")      # "cambio" (la pata MEP) no es una venta de inversión

AVISO_ES = ("Información para el contador, valuada al {asof}. Clasifica los cobros y ventas por tipo y no afirma ningún "
            "tratamiento impositivo (exento o gravado). El 31 de diciembre se recalcula con los precios de cierre del año.")
AVISO_EN = ("Information for the accountant, valued as of {asof}. It classifies income and sales by type and makes no "
            "tax-treatment claim (exempt or taxable). On December 31 it is recalculated with the year-end closing prices.")


# ---------------------------------------------------------------------------------------------
# Clasificar
# ---------------------------------------------------------------------------------------------

def tipo_de_renta(evento: dict, instrumentos: dict) -> str | None:
    """Tipo de renta de un cobro, o None si no es renta (una amortización es devolución de capital).
    Se decide por lo que ES el instrumento, no por cómo tributa."""
    instrumento = instrumentos.get(evento["instrumento"].upper())
    tipo = instrumento.tipo if instrumento else None
    if evento["tipo"] == "cupon":
        return "intereses_obligaciones_negociables" if tipo == "on" else "intereses_titulos_publicos"
    if evento["tipo"] == "dividendo":
        return "dividendos_exterior" if tipo == "cedear" or (instrumento and instrumento.clase == "acciones_ext") \
            else "dividendos_locales"
    return None


def rentas_del_anio(eventos: list[dict], instrumentos: dict) -> tuple[list[dict], float]:
    """(rentas por tipo e instrumento, devolución de capital en pesos). Los FCI no traen cobros en la demo."""
    por_clave: dict[tuple[str, str], dict] = {}
    capital = 0.0
    for e in eventos:
        tipo = tipo_de_renta(e, instrumentos)
        if tipo is None:
            capital += e["monto_ars"]
            continue
        fila = por_clave.setdefault((tipo, e["instrumento"]), {"tipo": tipo, "instrumento": e["instrumento"],
                                                                 "nombre": e["nombre"], "monto_ars": 0})
        fila["monto_ars"] += e["monto_ars"]
    return sorted(por_clave.values(), key=lambda f: (TIPOS_DE_RENTA.index(f["tipo"]), f["instrumento"])), capital


# ---------------------------------------------------------------------------------------------
# Ventas por lotes FIFO
# ---------------------------------------------------------------------------------------------

def libro_fifo(entrada: EntradaCliente, mercado: DatosMercado, inicio: str) -> libro.Libro:
    """Construye el libro FIFO del cliente con `libro.py`: lo que tenía al empezar entra como aporte en especie, al
    valor de ese día. Los movimientos anteriores al inicio no cuentan (igual que en el motor)."""
    fotos = [t for t in entrada.tenencias if t.fecha <= inicio]
    ultima = max((t.fecha for t in fotos), default=None)
    previas = [(t.fecha, t.ticker, t.cantidad, t.cantidad * mercado.precio_ars(t.ticker, t.fecha))
               for t in fotos if t.fecha == ultima]
    movimientos = [m for m in entrada.movimientos if m.fecha >= inicio]
    return libro.construir(movimientos, mercado.mep, previas)


def resultados_de_venta(lb: libro.Libro, instrumentos: dict) -> list[dict]:
    """Una fila por venta: cuánto se cobró, cuánto costó (FIFO) y la diferencia, todo en pesos."""
    filas = []
    for r in lb.realizados:
        if r["categoria"] not in CATEGORIAS_DE_VENTA:
            continue
        instrumento = instrumentos.get(r["ticker"])
        costo, venta = round(r["costo_ars"]), round(r["venta_ars"])         # el resultado sale de los importes ya redondeados
        filas.append({"instrumento": r["ticker"].lower(), "nombre": instrumento.nombre if instrumento else r["ticker"],
                      "fecha": r["fecha"], "cantidad": round(r["cantidad"], 4), "costo_ars": costo,
                      "venta_ars": venta, "resultado_ars": venta - costo})
    return sorted(filas, key=lambda f: (f["fecha"], f["instrumento"]))


def resultados_de_futuros(lb: libro.Libro, posiciones: Posiciones, instrumentos: dict, fin: str) -> list[dict]:
    """Lo liquidado por diferencia en cada futuro (suma de los ajustes diarios, en dólares y en pesos de cada día)."""
    por_ticker: dict[str, list[float]] = defaultdict(lambda: [0.0, 0.0])
    for op in lb.operaciones:
        if op["tipo"] == "ajuste_futuro":
            por_ticker[op["ticker"]][0] += op["valor_usd"]
            por_ticker[op["ticker"]][1] += op["valor_ars"]
    filas = []
    for ticker, (usd, ars) in por_ticker.items():
        instrumento = instrumentos.get(ticker)
        filas.append({"instrumento": ticker.lower(), "nombre": instrumento.nombre if instrumento else ticker,
                      "posicion": posiciones.cantidad(ticker, fin), "resultado_usd": round(usd),
                      "resultado_ars": round(ars)})
    return sorted(filas, key=lambda f: f["instrumento"])


# ---------------------------------------------------------------------------------------------
# Tenencias a la fecha de valuación
# ---------------------------------------------------------------------------------------------

def _cantidad_de_tenencia(t: dict, posiciones: Posiciones, mercado: DatosMercado, asof: str) -> float:
    """Cantidad del instrumento; para el efectivo, el saldo en su moneda."""
    ticker = t["id"].upper()
    if ticker in mercado.instrumentos:
        return round(posiciones.cantidad(ticker, "9999-12-31"), 4)
    if t["id"] == CLAVE_EFECTIVO["USD"]:
        return round(t["valor_ars"] / mercado.mep(asof), 2)
    return float(t["valor_ars"])


def tenencias_del_resumen(tenencias: list[dict], posiciones: Posiciones, mercado: DatosMercado, asof: str) -> list[dict]:
    return [{"instrumento": t["id"], "nombre": t["nombre"], "clase": t["clase"], "moneda": t["moneda"],
             "cantidad": _cantidad_de_tenencia(t, posiciones, mercado, asof), "valuacion_ars": t["valor_ars"]}
            for t in tenencias]


# ---------------------------------------------------------------------------------------------
# El resumen completo
# ---------------------------------------------------------------------------------------------

def _totales(tenencias: list[dict], rentas: list[dict], capital: float, ventas: list[dict], futuros: list[dict]) -> dict:
    por_tipo = {tipo: sum(r["monto_ars"] for r in rentas if r["tipo"] == tipo) for tipo in TIPOS_DE_RENTA}
    return {
        "valuacion_ars": sum(t["valuacion_ars"] for t in tenencias),
        "rentas_por_tipo_ars": por_tipo, "rentas_ars": sum(por_tipo.values()),
        "devolucion_de_capital_ars": round(capital),
        "ventas_ars": sum(v["venta_ars"] for v in ventas), "costo_de_ventas_ars": sum(v["costo_ars"] for v in ventas),
        "resultado_ventas_ars": sum(v["resultado_ars"] for v in ventas),
        "resultado_futuros_ars": sum(f["resultado_ars"] for f in futuros),
    }


def resumen_impositivo(entrada: EntradaCliente, mercado: DatosMercado, eventos: list[dict], tenencias: list[dict],
                       anio: int, asof: str, inicio: str) -> dict:
    """El bloque `impositivo` de un cliente.

    `eventos`: los cobros del año (salida de `eventos.eventos_del_cliente`).
    `tenencias`: las tenencias finales del resultado del cliente (`id`, `nombre`, `clase`, `moneda`, `valor_ars`).
    `inicio`: primer día calculado (la foto de tenencias con la que arranca el libro FIFO)."""
    lb = libro_fifo(entrada, mercado, inicio)
    posiciones = Posiciones(entrada.tenencias, entrada.movimientos, inicio)
    rentas, capital = rentas_del_anio(eventos, mercado.instrumentos)
    ventas = resultados_de_venta(lb, mercado.instrumentos)
    futuros = resultados_de_futuros(lb, posiciones, mercado.instrumentos, asof)
    tenencias_finales = tenencias_del_resumen(tenencias, posiciones, mercado, asof)
    return {
        "anio": anio, "fecha_valuacion": asof,
        "aviso_es": AVISO_ES.format(asof=asof), "aviso_en": AVISO_EN.format(asof=asof),
        "tenencias": tenencias_finales, "rentas": rentas, "resultados_venta": ventas, "resultados_futuros": futuros,
        "totales": _totales(tenencias_finales, rentas, capital, ventas, futuros),
        "avisos": list(lb.avisos),
    }
