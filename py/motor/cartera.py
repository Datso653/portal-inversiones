# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/cartera.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""La cartera de un cliente en un momento: cuánto tiene de cada instrumento y cuánto efectivo.

El efectivo se lleva por moneda (ARS y USD). Cada movimiento tiene UN efecto sobre el efectivo y,
si es compra o venta, otro sobre las cantidades. Nada más: el resto (TWR, atribución) se calcula
mirando cómo cambia esta cartera de una fecha a la siguiente.
"""

from __future__ import annotations

from .modelo import Instrumento, Movimiento, Tenencia

TOLERANCIA = 0.01          # un centavo: por debajo de esto un saldo se considera cero


def monto_de(mov: Movimiento) -> float:
    """El importe del movimiento: el informado o, si falta, cantidad x precio."""
    if mov.monto is not None:
        return mov.monto
    return (mov.cantidad or 0.0) * (mov.precio or 0.0)


def efecto_efectivo(mov: Movimiento, instrumentos: dict[str, Instrumento]) -> tuple[str, float]:
    """(moneda, variación del efectivo). Los futuros no mueven plata al abrirse: se liquidan por diferencia."""
    instrumento = instrumentos.get(mov.ticker) if mov.ticker else None
    moneda = mov.moneda or (instrumento.moneda if instrumento else "ARS")
    monto = monto_de(mov)
    if mov.tipo == "transferencia_interna":
        return moneda, 0.0
    if mov.tipo in ("aporte", "renta", "amortizacion", "dividendo", "ajuste_futuro", "caucion"):
        return moneda, monto
    if mov.tipo in ("retiro", "comision"):
        return moneda, -monto
    if instrumento is not None and instrumento.es_futuro:
        return moneda, 0.0
    return moneda, monto if mov.tipo == "venta" else -monto


def efecto_cantidad(mov: Movimiento) -> float:
    """Variación de la cantidad del ticker. Una amortización con cantidad es el rescate final del bono:
    da de baja esos nominales (sin cantidad es solo plata que devuelve el bono y los nominales no cambian)."""
    if mov.tipo == "compra":
        return mov.cantidad or 0.0
    if mov.tipo in ("venta", "amortizacion"):
        return -(mov.cantidad or 0.0)
    return 0.0


class Cartera:
    def __init__(self, tenencias: list[Tenencia] = ()):
        self.posiciones: dict[str, float] = {}
        self.efectivo: dict[str, float] = {"ARS": 0.0, "USD": 0.0}
        for t in tenencias:
            self.posiciones[t.ticker] = self.posiciones.get(t.ticker, 0.0) + t.cantidad

    def aplicar(self, mov: Movimiento, instrumentos: dict[str, Instrumento]) -> None:
        moneda, delta = efecto_efectivo(mov, instrumentos)
        self.efectivo[moneda] = self.efectivo.get(moneda, 0.0) + delta
        if mov.ticker and efecto_cantidad(mov):
            self.posiciones[mov.ticker] = self.posiciones.get(mov.ticker, 0.0) + efecto_cantidad(mov)

    def saldos_negativos(self, instrumentos: dict[str, Instrumento]) -> list[tuple[str, str, float]]:
        """[(tipo, clave, saldo)] de lo que quedó en negativo: efectivo por moneda y cantidades por ticker.
        Un futuro puede ser negativo (posición vendida), por eso no se marca."""
        malos = [("efectivo", m, v) for m, v in self.efectivo.items() if v < -TOLERANCIA]
        malos += [("posicion", t, q) for t, q in self.posiciones.items()
                  if q < -1e-6 and not (t in instrumentos and instrumentos[t].es_futuro)]
        return malos


def ordenar_operaciones(movs: list[Movimiento], instrumentos: dict[str, Instrumento]) -> list[Movimiento]:
    """Dentro de un mismo día, primero entra la plata (aportes, ventas) y después sale (compras, retiros).
    Así un aporte seguido de las compras que financia nunca deja el efectivo en negativo a mitad de día."""
    return sorted(movs, key=lambda m: -efecto_efectivo(m, instrumentos)[1])
