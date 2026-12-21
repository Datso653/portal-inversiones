# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/twr.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Rendimiento "neto de aportes" (TWR, rendimiento ponderado por tiempo).

Misma lógica que datos/armar_datos.py (prototipo): en cada fecha se mide
    valor ANTES del flujo de hoy / valor DESPUÉS del flujo anterior
y se encadena. Así un aporte grande no se confunde con ganancia ni un retiro con pérdida.

Rendimiento simple (el del Excel): (valor final - capital inicial) / capital inicial, sin netear flujos.
"""

from __future__ import annotations


def paso(valor_antes: float, valor_post_anterior: float) -> float:
    """Rendimiento de un período. Si la cartera estaba vacía (retiro total) no hay nada que rendir: 1."""
    return valor_antes / valor_post_anterior if valor_post_anterior > 1e-9 else 1.0


def encadenar(valores_antes: list[float], valores_post: list[float]) -> list[float]:
    """Índice TWR en base 1. `valores_antes[i]`: valor a la fecha i antes de aportes/retiros;
    `valores_post[i]`: valor después. La fecha 0 es la base (no rinde nada)."""
    indice = [1.0]
    for i in range(1, len(valores_antes)):
        indice.append(indice[-1] * paso(valores_antes[i], valores_post[i - 1]))
    return indice


def a_usd(indice_ars: list[float], mep: list[float]) -> list[float]:
    """El mismo índice medido en dólares MEP: lo que rindió en dólares, no en pesos."""
    return [t * mep[0] / m for t, m in zip(indice_ars, mep)]


def rendimiento_simple(capital_inicial: float, valor_final: float) -> float:
    return valor_final / capital_inicial - 1 if capital_inicial > 1e-9 else 0.0


def ganancia(valor_final: float, capital_inicial: float, aportes_netos: float) -> float:
    """Ganancia en pesos: lo que hay hoy menos lo que se puso (capital inicial más aportes netos)."""
    return valor_final - capital_inicial - aportes_netos
