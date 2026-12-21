# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/precios.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Series de precios por fecha y el dólar MEP.

Adaptado de Z:\\Inversiones\\Proyecto_lol_2.0\\src\\libro.py (clase Mep) y de
Z:\\Inversiones\\Proyecto_lol_2.0\\src\\mep_historico.py (idea: una fuente principal y otra de respaldo).

Regla común a todas las series: para una fecha sin dato se usa el último valor anterior
("forward fill"). Es lo que se hace con un fin de semana o un feriado.
"""

from __future__ import annotations

from bisect import bisect_right
from datetime import date


def _iso(fecha) -> str:
    return fecha.isoformat() if isinstance(fecha, date) else str(fecha)[:10]


class Serie:
    """Una serie ordenada de (fecha, valor)."""

    def __init__(self, pares=()):
        ordenados = sorted((_iso(f), float(v)) for f, v in pares)
        self.fechas = [f for f, _ in ordenados]
        self.valores = [v for _, v in ordenados]

    def __len__(self):
        return len(self.fechas)

    def en(self, fecha) -> float | None:
        """Último valor disponible a esa fecha; None si la serie todavía no había empezado."""
        i = bisect_right(self.fechas, _iso(fecha)) - 1
        return self.valores[i] if i >= 0 else None

    def primera_fecha(self) -> str | None:
        return self.fechas[0] if self.fechas else None

    def ultima_fecha(self) -> str | None:
        return self.fechas[-1] if self.fechas else None


class Mep(Serie):
    """Dólar MEP de cierre por fecha; un día sin dato usa el último anterior (y antes del primero, el primero)."""

    def __call__(self, fecha) -> float:
        i = bisect_right(self.fechas, _iso(fecha)) - 1
        return self.valores[max(i, 0)]

    @classmethod
    def combinar(cls, principal: dict[str, float], respaldo: dict[str, float]) -> "Mep":
        """Usa la fuente principal y completa con la de respaldo solo los días que la principal no cubre."""
        return cls({**respaldo, **principal}.items())

    @classmethod
    def desde_pares_de_bonos(cls, en_pesos: dict[str, float], en_dolares: dict[str, float]) -> "Mep":
        """MEP implícito = precio del bono en pesos / precio del mismo bono en dólares (AL30 / AL30D)."""
        return cls({f: en_pesos[f] / en_dolares[f] for f in en_pesos if en_dolares.get(f)}.items())


class TablaPrecios:
    """Los precios de muchos tickers: {ticker: Serie}. Los precios van en la moneda propia del instrumento."""

    def __init__(self):
        self._series: dict[str, list[tuple[str, float]]] = {}
        self._listas: dict[str, Serie] = {}

    def agregar(self, ticker: str, fecha, precio: float) -> None:
        self._series.setdefault(ticker, []).append((_iso(fecha), precio))
        self._listas.pop(ticker, None)             # se reconstruye perezosamente

    def serie(self, ticker: str) -> Serie | None:
        if ticker not in self._series:
            return None
        if ticker not in self._listas:
            self._listas[ticker] = Serie(self._series[ticker])
        return self._listas[ticker]

    def en(self, ticker: str, fecha) -> float | None:
        serie = self.serie(ticker)
        return serie.en(fecha) if serie else None

    def tickers(self) -> list[str]:
        return sorted(self._series)

    @classmethod
    def desde_filas(cls, filas) -> "TablaPrecios":
        """filas: iterable de (fecha, ticker, precio)."""
        tabla = cls()
        for fecha, ticker, precio in filas:
            tabla.agregar(ticker, fecha, precio)
        return tabla
