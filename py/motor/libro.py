# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/libro.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Libro contable de un cliente: de los movimientos a cuánto se ganó y cuánto se perdió, por lotes FIFO.

Adaptado de Z:\\Inversiones\\Proyecto_lol_2.0\\src\\libro.py. Qué cambió:
- Entra el formato estándar (`Movimiento`), no los JSON de IOL: una fila = una operación, así que no hace
  falta juntar patas ni deduplicar tickets.
- Todo se mide dos veces: en pesos (nominal) y en dólares MEP del día de cada movimiento.
- Se mantienen las trampas que valen para cualquier ALyC:
  1. La "pata MEP" (comprar AL30 en pesos y vender AL30D en dólares) es cambio de moneda, no inversión:
     la venta de AL30D descuenta del lote de AL30 y queda como categoría "cambio".
  2. Un cambio de ratio de CEDEAR multiplica las cantidades de los lotes sin tocar el costo (`registrar_split`).
  3. Una amortización con cantidad es el rescate final del bono: cierra el lote. Sin cantidad es plata
     que devuelve el bono (cobro) y la cantidad nominal no cambia.
- Lo que no usa la nueva versión: `cargar_actividad` y `agrupar` (formato de IOL), la clasificación por
  nombres fijos (ahora cada instrumento trae su clase) y `resultado_diario` (usaba snapshots de IOL).
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field

from .modelo import Movimiento
from .precios import Mep

COBROS = {"renta", "dividendo", "amortizacion"}


@dataclass
class Lote:
    fecha: str
    cantidad: float
    costo_ars: float
    costo_usd: float


@dataclass
class Libro:
    lotes: dict[str, list[Lote]] = field(default_factory=lambda: defaultdict(list))
    realizados: list[dict] = field(default_factory=list)
    cobros: list[dict] = field(default_factory=list)
    aportes: list[dict] = field(default_factory=list)
    operaciones: list[dict] = field(default_factory=list)
    avisos: list[str] = field(default_factory=list)
    inicio: str | None = None                  # primer día con datos: fecha de los aportes en especie


def _alias(ticker: str, abiertos: dict[str, list[Lote]]) -> tuple[str, bool]:
    """AL30D -> AL30 si hay lote de AL30 (la especie en dólares del mismo bono): es cambio de moneda."""
    if ticker.endswith("D"):
        for base in (ticker[:-1], ticker[:-1] + "O"):
            if abiertos.get(base):
                return base, True
    return ticker, False


def _valores(mov: Movimiento, mep: Mep) -> tuple[float, float, float]:
    """(valor en pesos, valor en dólares, MEP del día) del importe del movimiento."""
    tc = mep(mov.fecha)
    monto = mov.monto if mov.monto is not None else (mov.cantidad or 0) * (mov.precio or 0)
    return (monto * tc, monto, tc) if mov.moneda == "USD" else (monto, monto / tc, tc)


def construir(movs: list[Movimiento], mep: Mep, tenencias_previas=()) -> Libro:
    """`tenencias_previas`: [(fecha, ticker, cantidad, valor_ars)] de lo que ya había al empezar. Entran como
    aporte en especie valuado a ese valor (resultado 0 hasta el primer movimiento)."""
    lb = Libro(inicio=min((m.fecha for m in movs), default=None))
    for fecha, ticker, cantidad, valor_ars in tenencias_previas:
        tc = mep(fecha)
        lb.lotes[ticker].append(Lote(fecha, cantidad, valor_ars, valor_ars / tc))
        lb.aportes.append({"fecha": fecha, "tipo": "tenencia previa", "moneda": "especie", "monto": valor_ars, "mep": tc,
                           "monto_ars": valor_ars, "monto_usd": valor_ars / tc, "detalle": f"{cantidad:g} {ticker}"})
    for mov in sorted(movs, key=lambda m: m.fecha):
        _registrar(lb, mov, mep)
    return lb


def _registrar(lb: Libro, mov: Movimiento, mep: Mep) -> None:
    valor_ars, valor_usd, tc = _valores(mov, mep)
    fila = {"fecha": mov.fecha, "tipo": mov.tipo, "ticker": mov.ticker, "cantidad": mov.cantidad or 0.0,
            "monto_ars": valor_ars if mov.moneda != "USD" else 0.0, "monto_usd": valor_usd if mov.moneda == "USD" else 0.0,
            "mep": tc, "valor_ars": valor_ars, "valor_usd": valor_usd, "categoria": "otro"}
    firma = 1 if mov.tipo == "aporte" else -1
    if mov.tipo in ("aporte", "retiro"):
        fila["categoria"] = "aporte"
        lb.aportes.append({"fecha": mov.fecha, "tipo": mov.tipo, "moneda": mov.moneda, "monto": firma * (mov.monto or 0.0),
                           "mep": tc, "monto_ars": firma * valor_ars, "monto_usd": firma * valor_usd})
    elif mov.tipo == "compra" and mov.ticker and mov.monto is not None:
        fila["categoria"] = "inversion"
        lb.lotes[mov.ticker].append(Lote(mov.fecha, abs(mov.cantidad or 0), valor_ars, valor_usd))
    elif mov.tipo == "venta" and mov.ticker:
        ticker, es_cambio = _alias(mov.ticker, lb.lotes)
        fila["categoria"] = "cambio" if es_cambio else "inversion"
        _vender(lb, ticker, abs(mov.cantidad or 0), valor_ars, valor_usd, mov.fecha, fila["categoria"])
    elif mov.tipo == "amortizacion" and mov.cantidad and mov.ticker:
        fila["categoria"] = "vencimiento"           # rescate final: da de baja los nominales y cobra
        _vender(lb, mov.ticker, abs(mov.cantidad), valor_ars, valor_usd, mov.fecha, "vencimiento")
    elif mov.tipo in COBROS and mov.ticker:
        fila["categoria"] = "cobro"
        lb.cobros.append({"fecha": mov.fecha, "ticker": mov.ticker, "tipo": mov.tipo, "monto_ars": fila["monto_ars"],
                          "monto_usd": fila["monto_usd"], "valor_ars": valor_ars, "valor_usd": valor_usd})
    lb.operaciones.append(fila)


def _vender(lb: Libro, ticker: str, cantidad: float, venta_ars: float, venta_usd: float, fecha: str, categoria: str):
    resto, costo_ars, costo_usd = cantidad, 0.0, 0.0
    lotes = lb.lotes[ticker]
    while resto > 1e-9 and lotes:
        lote = lotes[0]
        usa = min(resto, lote.cantidad)
        parte = usa / lote.cantidad
        costo_ars += lote.costo_ars * parte
        costo_usd += lote.costo_usd * parte
        lote.costo_ars -= lote.costo_ars * parte
        lote.costo_usd -= lote.costo_usd * parte
        lote.cantidad -= usa
        resto -= usa
        if lote.cantidad <= 1e-9:
            lotes.pop(0)
    nota = ""
    if resto > 1e-9:
        # Se vendió más de lo que muestra el historial: esa parte ya estaba en la cuenta antes de que
        # empiecen los datos. No se sabe cuánto costó, así que entra como APORTE EN ESPECIE valuado a lo
        # que se cobró por ella: resultado 0 sobre esa parte y el balance (aportes vs patrimonio) cierra.
        parte = resto / cantidad
        previo_ars, previo_usd = venta_ars * parte, venta_usd * parte
        costo_ars += previo_ars
        costo_usd += previo_usd
        lb.aportes.append({"fecha": lb.inicio or fecha, "tipo": "tenencia previa", "moneda": "especie",
                           "monto": previo_ars, "mep": previo_ars / previo_usd if previo_usd else None,
                           "monto_ars": previo_ars, "monto_usd": previo_usd, "detalle": f"{resto:g} {ticker}"})
        nota = f"{resto:g} ya estaban antes del historial: entran como aporte en especie (resultado 0 sobre esa parte)"
        lb.avisos.append(f"{fecha} {ticker}: {nota}")
    lb.realizados.append({"fecha": fecha, "ticker": ticker, "cantidad": cantidad, "categoria": categoria,
                          "venta_ars": venta_ars, "costo_ars": costo_ars, "resultado_ars": venta_ars - costo_ars,
                          "venta_usd": venta_usd, "costo_usd": costo_usd, "resultado_usd": venta_usd - costo_usd,
                          "nota": nota})


def registrar_split(lb: Libro, ticker: str, extra: float, fecha: str) -> None:
    """Un cambio de ratio multiplica solo lo comprado ANTES de que rija, pero el crédito llega días
    después: si en el medio se compró al ratio nuevo, esos lotes no se tocan. Se busca el tramo más viejo
    de lotes cuya cantidad, multiplicada por un entero, da exactamente lo acreditado
    (SPY 01/06/2026: 1 CEDEAR viejo -> 3, y las 7 del 29/05 ya eran al ratio nuevo)."""
    lotes = lb.lotes.get(ticker) or []
    if not lotes:
        lb.lotes[ticker].append(Lote(fecha, extra, 0.0, 0.0))
        lb.avisos.append(f"{fecha} {ticker}: {extra:g} títulos acreditados sin tenencia previa (costo 0)")
        return
    acumulado = 0.0
    for n, lote in enumerate(lotes, start=1):
        acumulado += lote.cantidad
        multiplo = extra / acumulado
        if multiplo >= 1 - 1e-9 and abs(multiplo - round(multiplo)) < 1e-6:
            for viejo in lotes[:n]:
                viejo.cantidad *= 1 + round(multiplo)
            return
    total = sum(lote.cantidad for lote in lotes)
    for lote in lotes:
        lote.cantidad *= (total + extra) / total
    lb.avisos.append(f"{fecha} {ticker}: cambio de ratio repartido en proporción (no se encontró un múltiplo entero)")


def posiciones(lb: Libro, tenencias: list[dict], mep_hoy: float) -> list[dict]:
    """Cruza los lotes con la cartera viva. `tenencias` = [{ticker, nombre, clase, cantidad, valor_ars}].
    El valor en dólares usa el MEP de hoy."""
    cobrado = defaultdict(lambda: [0.0, 0.0])
    for c in lb.cobros:
        cobrado[c["ticker"]][0] += c["valor_ars"]
        cobrado[c["ticker"]][1] += c["valor_usd"]
    salida = []
    for t in tenencias:
        lotes = lb.lotes.get(t["ticker"], [])
        cant_libro = sum(lote.cantidad for lote in lotes)
        costo_ars = sum(lote.costo_ars for lote in lotes)
        costo_usd = sum(lote.costo_usd for lote in lotes)
        valor_usd = t["valor_ars"] / mep_hoy
        res_ars, res_usd = t["valor_ars"] - costo_ars, valor_usd - costo_usd
        salida.append({**t, "costo_ars": costo_ars, "costo_usd": costo_usd, "valor_usd": valor_usd,
                       "resultado_ars": res_ars, "resultado_usd": res_usd,
                       "pct_ars": res_ars / costo_ars if costo_ars else None,
                       "pct_usd": res_usd / costo_usd if costo_usd else None,
                       "cobrado_usd": cobrado[t["ticker"]][1], "cantidad_libro": cant_libro,
                       "primera_compra": min((lote.fecha for lote in lotes), default=None),
                       "cuadra": abs(cant_libro - t["cantidad"]) < 1e-4})
    return sorted(salida, key=lambda p: -p["valor_ars"])


def balance(lb: Libro, patrimonio_ars: float, mep_hoy: float) -> dict:
    """Lo que pusiste contra lo que vale hoy. En dólares, cada aporte al MEP de su día."""
    aportado_ars = sum(a["monto_ars"] for a in lb.aportes)
    aportado_usd = sum(a["monto_usd"] for a in lb.aportes)
    patrimonio_usd = patrimonio_ars / mep_hoy
    inversion = [r for r in lb.realizados if r["categoria"] in ("inversion", "vencimiento")]
    return {
        "tenencia_previa_usd": sum(a["monto_usd"] for a in lb.aportes if a["tipo"] == "tenencia previa"),
        "depositado_ars": sum(a["monto_ars"] for a in lb.aportes if a["tipo"] == "aporte"),
        "retirado_ars": -sum(a["monto_ars"] for a in lb.aportes if a["tipo"] == "retiro"),
        "aporte_neto_ars": aportado_ars, "aporte_neto_usd": aportado_usd,
        "patrimonio_ars": patrimonio_ars, "patrimonio_usd": patrimonio_usd, "mep_hoy": mep_hoy,
        "ganancia_ars": patrimonio_ars - aportado_ars, "ganancia_usd": patrimonio_usd - aportado_usd,
        "ganancia_pct_ars": (patrimonio_ars - aportado_ars) / aportado_ars if aportado_ars else None,
        "ganancia_pct_usd": (patrimonio_usd - aportado_usd) / aportado_usd if aportado_usd else None,
        "realizado_ars": sum(r["resultado_ars"] for r in inversion),
        "realizado_usd": sum(r["resultado_usd"] for r in inversion),
        "cobrado_usd": sum(c["valor_usd"] for c in lb.cobros),
    }
