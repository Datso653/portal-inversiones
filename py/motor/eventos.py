# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/eventos.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Cobros del año de un cliente: cupones, amortizaciones y dividendos, con fecha y monto en pesos.

Hay dos fuentes y nunca se mezclan para un mismo instrumento:

1. REALES: los movimientos `renta`, `amortizacion` y `dividendo` que informa el ALyC (es lo que pasa en producción).
2. ESTIMADOS: el cronograma de pagos de un instrumento (fechas y monto por unidad) cruzado con la cantidad que el
   cliente tenía ese día. Es lo que se usa en la demo: sus precios ya son de retorno total, así que el libro no trae
   cobros, y el cronograma permite mostrarlos igual.

Los cobros son INFORMATIVOS. Si el precio de un instrumento ya incluye el cupón (retorno total), este módulo NO lo
suma de nuevo a nada: el rendimiento, la atribución y los límites se calculan en `cliente.py` y no dependen de acá.

Una fecha de cobro vale para quien tenía el instrumento ANTES de las operaciones de ese día (igual que en el motor:
primero se aplican los cobros y después las compras, ventas, aportes y retiros). Es una aproximación de la fecha de
registro: el cupón se paga en la fecha del contrato aunque caiga en feriado, el efectivo llega al día hábil siguiente.

Unidades: la `cantidad` del formato estándar es la que multiplica al precio. Un bono que cotiza cada 100 VN
(GD35D, una ON) trae una `cantidad` que equivale a `nominal_por_unidad` = 100 VN: el cupón por unidad es
100 x tasa / pagos por año.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Callable

from .cartera import efecto_cantidad
from .modelo import Instrumento, Movimiento, Tenencia

TIPOS = ("cupon", "amortizacion", "dividendo")
ORIGENES = ("real", "aprox.", "simulado")
# Cómo se llama en el libro de movimientos cada tipo de cobro.
TIPO_DE_MOVIMIENTO = {"renta": "cupon", "amortizacion": "amortizacion", "dividendo": "dividendo"}
RENDIMIENTO_ANUAL_SPY = 0.012          # aproximación (≈ 1,2 % anual) para cuando no hay dividendos reales


# ---------------------------------------------------------------------------------------------
# El cronograma de pagos de un instrumento
# ---------------------------------------------------------------------------------------------

@dataclass(frozen=True)
class Pago:
    """Un pago programado: `por_unidad` está en la moneda del pago, por cada unidad de la `cantidad`."""
    fecha: str
    tipo: str
    por_unidad: float


@dataclass(frozen=True)
class Cronograma:
    ticker: str
    moneda: str                        # moneda en que se cobra: ARS o USD
    origen: str                        # real | aprox. | simulado: qué tan confiable es la regla de pago
    pagos: tuple[Pago, ...] = field(default_factory=tuple)

    def con_pagos(self, *extra: Pago) -> "Cronograma":
        """Una copia con más pagos (por ejemplo, una amortización de capital)."""
        return Cronograma(self.ticker, self.moneda, self.origen, tuple(sorted(self.pagos + extra, key=lambda p: p.fecha)))


def _fecha_valida(anio: int, mes: int, dia: int) -> date:
    """El `dia` del mes, o el último día si el mes no llega (30 de febrero -> 28/29)."""
    siguiente = date(anio + (mes == 12), mes % 12 + 1, 1)
    return date(anio, mes, min(dia, (siguiente - timedelta(days=1)).day))


def cupones_semestrales(ticker: str, moneda: str, origen: str, tasa_anual: float, meses: tuple[int, int], dia: int,
                        anios: range, nominal_por_unidad: float = 100.0) -> Cronograma:
    """Cupón fijo dos veces por año sobre el valor nominal. Sin amortización en el período (un bono bullet o que
    todavía no empezó a amortizar): si la hubiera, se suma con `con_pagos`."""
    por_unidad = round(nominal_por_unidad * tasa_anual / 2, 8)      # sin el ruido de coma flotante (3,5999999 -> 3,6)
    pagos = tuple(Pago(_fecha_valida(a, m, dia).isoformat(), "cupon", por_unidad) for a in anios for m in sorted(meses))
    return Cronograma(ticker, moneda, origen, pagos)


def dividendos_de_lista(ticker: str, moneda: str, origen: str, dividendos: list[tuple[str, float]]) -> Cronograma:
    """Dividendos conocidos: [(fecha, monto por unidad)], por ejemplo los del SPY que baja Yahoo."""
    return Cronograma(ticker, moneda, origen, tuple(Pago(f, "dividendo", m) for f, m in sorted(dividendos)))


def _tercer_viernes(anio: int, mes: int) -> date:
    primero = date(anio, mes, 1)
    return primero + timedelta(days=(4 - primero.weekday()) % 7 + 14)


def dividendos_trimestrales_aproximados(ticker: str, moneda: str, anios: range, precio_en: Callable[[str], float],
                                        rendimiento_anual: float = RENDIMIENTO_ANUAL_SPY) -> Cronograma:
    """Plan B cuando no hay dividendos reales: uno por trimestre (tercer viernes de mar, jun, sep y dic) por el
    rendimiento anual sobre el precio de ese día. Siempre queda marcado como "aprox."."""
    pagos = []
    for anio in anios:
        for mes in (3, 6, 9, 12):
            fecha = _tercer_viernes(anio, mes).isoformat()
            pagos.append(Pago(fecha, "dividendo", precio_en(fecha) * rendimiento_anual / 4))
    return Cronograma(ticker, moneda, "aprox.", tuple(pagos))


# ---------------------------------------------------------------------------------------------
# Qué tenía el cliente cada día
# ---------------------------------------------------------------------------------------------

class Posiciones:
    """Cantidad de cada ticker a cualquier fecha, a partir de la tenencia inicial y los movimientos."""

    def __init__(self, tenencias: list[Tenencia], movimientos: list[Movimiento], inicio: str):
        ultima = max((t.fecha for t in tenencias if t.fecha <= inicio), default=None)
        self._base: dict[str, float] = {}
        for t in tenencias:
            if t.fecha == ultima:
                self._base[t.ticker] = self._base.get(t.ticker, 0.0) + t.cantidad
        self._cambios: dict[str, list[tuple[str, float]]] = {}
        for m in sorted(movimientos, key=lambda x: x.fecha):
            if m.ticker and m.fecha >= inicio and efecto_cantidad(m):
                self._cambios.setdefault(m.ticker, []).append((m.fecha, efecto_cantidad(m)))

    def cantidad(self, ticker: str, fecha: str) -> float:
        """Lo que tenía al empezar ese día (antes de lo que operó ese mismo día)."""
        total = self._base.get(ticker, 0.0)
        for f, delta in self._cambios.get(ticker, []):
            if f >= fecha:
                break
            total += delta
        return total


# ---------------------------------------------------------------------------------------------
# Armar los cobros
# ---------------------------------------------------------------------------------------------

def _evento(fecha: str, tipo: str, ticker: str, nombre: str, moneda: str, monto: float, mep: Callable[[str], float],
            origen: str) -> dict:
    en_pesos = monto * mep(fecha) if moneda == "USD" else monto
    return {"fecha": fecha, "tipo": tipo, "instrumento": ticker.lower(), "nombre": nombre, "moneda_origen": moneda,
            "monto_origen": round(monto, 2), "monto_ars": round(en_pesos), "origen": origen}


def cobros_reales(movimientos: list[Movimiento], instrumentos: dict[str, Instrumento], mep: Callable[[str], float],
                  desde: str, hasta: str) -> list[dict]:
    """Los cobros que informó el ALyC (movimientos renta, amortizacion y dividendo) entre `desde` (excluida) y `hasta`."""
    eventos = []
    for m in movimientos:
        if m.tipo not in TIPO_DE_MOVIMIENTO or not m.ticker or not desde < m.fecha <= hasta or not m.monto:
            continue
        instrumento = instrumentos.get(m.ticker)
        moneda = m.moneda or (instrumento.moneda if instrumento else "ARS")
        nombre = instrumento.nombre if instrumento else m.ticker
        eventos.append(_evento(m.fecha, TIPO_DE_MOVIMIENTO[m.tipo], m.ticker, nombre, moneda, m.monto, mep, "real"))
    return eventos


def cobros_estimados(cronogramas: list[Cronograma], posiciones: Posiciones, instrumentos: dict[str, Instrumento],
                     mep: Callable[[str], float], desde: str, hasta: str) -> list[dict]:
    """Cobros que surgen de cruzar cada cronograma con lo que el cliente tenía ese día (entre `desde` y `hasta`)."""
    eventos = []
    for crono in cronogramas:
        instrumento = instrumentos.get(crono.ticker)
        nombre = instrumento.nombre if instrumento else crono.ticker
        for pago in crono.pagos:
            if not desde < pago.fecha <= hasta:
                continue
            cantidad = posiciones.cantidad(crono.ticker, pago.fecha)
            if cantidad > 1e-9:
                eventos.append(_evento(pago.fecha, pago.tipo, crono.ticker, nombre, crono.moneda,
                                       cantidad * pago.por_unidad, mep, crono.origen))
    return eventos


def eventos_del_cliente(entrada, mercado, cronogramas: list[Cronograma], desde: str, hasta: str,
                        inicio: str | None = None) -> list[dict]:
    """Todos los cobros del período, ordenados por fecha. Si el ALyC ya informó cobros de un instrumento, esos son
    los que valen y no se estima nada para él (para no contarlo dos veces).
    `inicio` es el primer día calculado (la foto de tenencias de la que se parte); por defecto, `desde`."""
    reales = cobros_reales(entrada.movimientos, mercado.instrumentos, mercado.mep, desde, hasta)
    ya_informados = {e["instrumento"] for e in reales}
    pendientes = [c for c in cronogramas if c.ticker.lower() not in ya_informados]
    posiciones = Posiciones(entrada.tenencias, entrada.movimientos, inicio or desde)
    estimados = cobros_estimados(pendientes, posiciones, mercado.instrumentos, mercado.mep, desde, hasta)
    return sorted(reales + estimados, key=lambda e: (e["fecha"], e["instrumento"]))
