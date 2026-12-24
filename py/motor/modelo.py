# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/modelo.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Vocabulario común del motor: los tipos de movimiento, las clases de activo y las filas tipadas.

Todo lo que entra al motor (CSV del formato estándar, Excel de un ALyC, filas de la base) se
convierte a estas piezas. Las fechas viajan siempre como texto ISO (AAAA-MM-DD): ordenan bien
como texto y no dependen de la zona horaria.
"""

from __future__ import annotations

from dataclasses import dataclass, field

MONEDAS = ("ARS", "USD")
CLASES = ("liquidez", "bonos_ars", "bonos_usd", "acciones_arg", "acciones_ext", "futuros")
TIPOS_INSTRUMENTO = ("fci", "bono", "on", "accion", "cedear", "futuro")
TIPOS_MOVIMIENTO = ("aporte", "retiro", "compra", "venta", "renta", "amortizacion", "dividendo",
                    "comision", "ajuste_futuro", "resultado_futuros", "caucion", "transferencia_interna")
# Nombres que se aceptan en los archivos y se guardan con otro.
SINONIMOS_DE_TIPO = {"resultado_futuros": "ajuste_futuro"}
# Movimientos cuyo `monto` lleva signo (+ entra, - sale). En el resto va siempre en positivo.
CON_SIGNO = frozenset({"ajuste_futuro", "resultado_futuros", "caucion", "transferencia_interna"})

# Un flujo EXTERNO es plata que entra o sale del cliente: no es rendimiento (se netea en el TWR).
EXTERNOS = frozenset({"aporte", "retiro"})
# Un flujo INTERNO es un resultado de la cartera (cobros, costos, liquidación diaria de futuros):
# sí es rendimiento. Se aplican ANTES de valuar, para que el TWR los cuente como ganancia.
INTERNOS = frozenset({"renta", "amortizacion", "dividendo", "comision", "ajuste_futuro", "caucion",
                      "transferencia_interna"})
# `transferencia_interna` (plata entre cuentas propias: garantías, cuenta personal del accionista) queda registrada
# pero no mueve el valor ni cuenta como aporte o retiro.
# Las operaciones cambian la composición (o la plata puesta) y se aplican DESPUÉS de valuar.
OPERACIONES = frozenset({"aporte", "retiro", "compra", "venta"})

# Claves del efectivo en el valuador y en la atribución (no son tickers).
CLAVE_EFECTIVO = {"ARS": "efectivo_ars", "USD": "efectivo_usd"}

# Series que viajan en precios.csv pero no son instrumentos de cartera: sirven para los benchmarks.
SERIES_DE_REFERENCIA = frozenset({"CER", "BADLAR", "SP500"})

# Fuentes de precio que no vienen del mercado real (para marcar el origen en los resultados).
FUENTES_SIMULADAS = {"simulado": "simulado", "aprox": "aprox."}


@dataclass(frozen=True)
class Instrumento:
    ticker: str
    nombre: str
    clase: str
    moneda: str
    tipo: str
    fuente_precio: str = ""

    @property
    def origen(self) -> str:
        """'real' si el precio sale del mercado; 'simulado' o 'aprox.' si se inventó o se aproximó."""
        return FUENTES_SIMULADAS.get(self.fuente_precio, "real")

    @property
    def es_futuro(self) -> bool:
        return self.tipo == "futuro"


@dataclass(frozen=True)
class Movimiento:
    cliente_id: str
    fecha: str
    tipo: str
    ticker: str | None = None
    cantidad: float | None = None
    precio: float | None = None
    monto: float | None = None
    moneda: str | None = None
    fila: int = 0                      # número de fila en el archivo de origen (para los mensajes)


@dataclass(frozen=True)
class Tenencia:
    cliente_id: str
    fecha: str
    ticker: str
    cantidad: float


@dataclass(frozen=True)
class Cliente:
    cliente_id: str
    nombre: str
    perfil: str
    email: str = ""


@dataclass
class EntradaCliente:
    """Todo lo propio de un cliente: quién es, con qué empezó y qué hizo."""
    cliente: Cliente
    tenencias: list[Tenencia] = field(default_factory=list)
    movimientos: list[Movimiento] = field(default_factory=list)


class ErrorDeCalculo(Exception):
    """Datos que impiden calcular (por ejemplo, falta un precio). Trae mensaje en es/en."""

    def __init__(self, es: str, en: str):
        super().__init__(es)
        self.es, self.en = es, en

    def mensaje(self, idioma: str = "es") -> str:
        return self.en if idioma == "en" else self.es
