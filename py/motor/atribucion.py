# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/atribucion.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Atribución: cuánto aportó cada instrumento al rendimiento total.

Misma lógica que datos/armar_datos.py: en cada período, contribución = peso al INICIO del período
(valor de la posición / valor total de la cartera) x rendimiento del instrumento en el período.
Los resultados que no son precio (cobros de renta, ajuste de futuros, comisiones) suman como
ingreso / valor total. Al final se escalan todas las contribuciones por un mismo factor para que
sumen exactamente el TWR (suavizado proporcional).
"""

from __future__ import annotations

from collections import defaultdict


class Atribucion:
    def __init__(self):
        self.contribuciones: dict[str, float] = defaultdict(float)

    def sumar_periodo(self, valor_previo_total: float, valores_previos: dict[str, float],
                      retornos: dict[str, float], ingresos_ars: dict[str, float]) -> None:
        """valores_previos: valor en pesos de cada clave al inicio del período (después de los flujos
        anteriores). retornos: rendimiento de cada clave en el período (0,02 = +2 %).
        ingresos_ars: resultados en efectivo del período, en pesos, por clave."""
        if valor_previo_total <= 1e-9:
            return                                   # cartera vacía: no hay peso que repartir
        for clave, valor in valores_previos.items():
            self.contribuciones[clave] += (valor / valor_previo_total) * retornos.get(clave, 0.0)
        for clave, monto in ingresos_ars.items():
            self.contribuciones[clave] += monto / valor_previo_total

    def escalar(self, twr_total: float) -> dict[str, float]:
        """Contribuciones que suman exactamente `twr_total` (rendimiento acumulado, 0,15 = 15 %)."""
        suma = sum(self.contribuciones.values())
        factor = twr_total / suma if suma else 1.0
        return {k: v * factor for k, v in self.contribuciones.items() if abs(v) > 1e-9}
