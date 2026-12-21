# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/datos_mercado.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Lo que el motor necesita saber del mercado: qué instrumentos existen, a qué precio y a qué dólar."""

from __future__ import annotations

from dataclasses import dataclass

from .modelo import ErrorDeCalculo, Instrumento
from .precios import Mep, TablaPrecios


@dataclass
class DatosMercado:
    instrumentos: dict[str, Instrumento]
    precios: TablaPrecios
    mep: Mep

    def grilla_por_defecto(self) -> list[str]:
        """Las fechas en que se valúa: todas las del MEP (un día hábil por fila)."""
        return list(self.mep.fechas)

    def fx(self, moneda: str, fecha: str) -> float:
        """Cuántos pesos vale una unidad de esa moneda ese día."""
        return 1.0 if moneda == "ARS" else self.mep(fecha)

    def precio(self, ticker: str, fecha: str) -> float:
        """Precio en la moneda propia del instrumento (último disponible hasta esa fecha)."""
        valor = self.precios.en(ticker, fecha)
        if valor is None:
            raise ErrorDeCalculo(f"No hay precio de {ticker} a la fecha {fecha} (ni antes).",
                                 f"No price for {ticker} on {fecha} (or earlier).")
        return valor

    def precio_ars(self, ticker: str, fecha: str) -> float:
        """Precio de una unidad del instrumento expresado en pesos de ese día."""
        return self.precio(ticker, fecha) * self.fx(self.instrumentos[ticker].moneda, fecha)
