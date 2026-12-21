# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/valuacion.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Cuánto vale una cartera en pesos a una fecha: cada posición a su precio, más el efectivo.

Reglas:
- Los instrumentos en dólares se pasan a pesos con el MEP de esa fecha.
- Un futuro vale cero: se liquida por diferencia todos los días (el ajuste llega como movimiento
  `ajuste_futuro`, que entra al efectivo). Lo que sí tiene es "nocional" (ver `nocional_ars`).
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .cartera import Cartera
from .datos_mercado import DatosMercado
from .modelo import CLAVE_EFECTIVO


@dataclass
class Valuacion:
    total: float = 0.0
    por_clave: dict[str, float] = field(default_factory=dict)      # ticker o efectivo_ars / efectivo_usd


def valuar(cartera: Cartera, mercado: DatosMercado, fecha: str) -> Valuacion:
    v = Valuacion()
    for ticker, cantidad in cartera.posiciones.items():
        if abs(cantidad) < 1e-12 or mercado.instrumentos[ticker].es_futuro:
            continue
        v.por_clave[ticker] = cantidad * mercado.precio_ars(ticker, fecha)
    for moneda, saldo in cartera.efectivo.items():
        if abs(saldo) >= 1e-12:
            v.por_clave[CLAVE_EFECTIVO[moneda]] = saldo * mercado.fx(moneda, fecha)
    v.total = sum(v.por_clave.values())
    return v


def nocional_ars(cartera: Cartera, mercado: DatosMercado, fecha: str) -> float:
    """Valor de referencia de las posiciones en futuros (cantidad x precio x dólar), en valor absoluto."""
    return sum(abs(q) * mercado.precio_ars(t, fecha) for t, q in cartera.posiciones.items()
               if mercado.instrumentos[t].es_futuro and abs(q) > 1e-12)
