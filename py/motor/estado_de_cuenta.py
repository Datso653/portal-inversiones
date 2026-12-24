# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/estado_de_cuenta.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Importa un "estado de cuenta" de ALyC (Excel con hojas Tenencias y Movimientos) al formato estándar.

Cada ALyC nombra las columnas y los conceptos a su manera; acá se traducen con diccionarios de alias
(ALIAS_COLUMNAS, ALIAS_CONCEPTOS, ALIAS_MONEDA). Si un ALyC nuevo usa otras palabras, se agregan ahí:
es el único lugar que hay que tocar. Se espera un estado por cliente. Las fechas pueden venir como fecha
de Excel, como DD/MM/AAAA o como AAAA-MM-DD. Los importes pueden venir con signo (compras negativas):
se usa el valor absoluto, salvo en el ajuste de futuros, que conserva el signo.
"""

from __future__ import annotations

import re
import unicodedata
from datetime import date, timedelta
from pathlib import Path

from .importar import Importacion, Tabla, _nuevo, importar_tablas, leer_tablas_de_carpeta
from .xlsx_simple import leer_xlsx

ALIAS_COLUMNAS = {
    "comitente": "cliente_id", "nro de comitente": "cliente_id", "cuenta": "cliente_id",
    "fecha": "fecha", "fecha de concertacion": "fecha", "fecha de liquidacion": "fecha", "fecha operacion": "fecha",
    "concepto": "tipo", "tipo": "tipo", "tipo de movimiento": "tipo", "operacion": "tipo",
    "especie": "ticker", "ticker": "ticker", "simbolo": "ticker", "instrumento": "ticker",
    "cantidad": "cantidad", "nominales": "cantidad", "cantidad nominal": "cantidad",
    "precio": "precio", "importe": "monto", "monto": "monto", "neto": "monto", "moneda": "moneda",
}
ALIAS_CONCEPTOS = {
    "deposito": "aporte", "depositos": "aporte", "ingreso de fondos": "aporte", "aporte": "aporte",
    "extraccion": "retiro", "retiro de fondos": "retiro", "retiro": "retiro",
    "compra": "compra", "venta": "venta",
    "pago de renta": "renta", "cobro de renta": "renta", "renta": "renta", "cupon": "renta",
    "pago de amortizacion": "amortizacion", "amortizacion": "amortizacion",
    "pago de dividendos": "dividendo", "dividendos": "dividendo", "dividendo": "dividendo",
    "comision": "comision", "comisiones": "comision", "derechos de mercado": "comision",
    "ajuste de futuros": "ajuste_futuro", "ajuste futuro": "ajuste_futuro", "diferencias futuros": "ajuste_futuro",
    "resultado de futuros": "resultado_futuros", "caucion": "caucion", "transferencia interna": "transferencia_interna",
    "transferencia entre cuentas propias": "transferencia_interna",
}
ALIAS_MONEDA = {"ars": "ARS", "$": "ARS", "peso": "ARS", "pesos": "ARS", "usd": "USD", "us$": "USD", "u$s": "USD",
                "dolar": "USD", "dolares": "USD"}


def _norm(valor) -> str:
    """Minúsculas, sin tildes y con espacios simples: 'Fecha de Liquidación ' -> 'fecha de liquidacion'."""
    sin_tildes = unicodedata.normalize("NFD", str(valor or "")).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", sin_tildes.strip().lower())


def _fecha_iso(valor) -> str:
    """Fecha de Excel (número de serie), DD/MM/AAAA o AAAA-MM-DD -> AAAA-MM-DD. Lo que no entiende lo devuelve igual."""
    if isinstance(valor, float):
        return (date(1899, 12, 30) + timedelta(days=int(valor))).isoformat()
    texto = str(valor or "").strip()
    m = re.match(r"^(\d{1,2})/(\d{1,2})/(\d{4})$", texto)
    return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}" if m else texto


def _numero(valor) -> str:
    return "" if valor in (None, "") else repr(float(valor)) if isinstance(valor, float) else str(valor).strip()


def _tabla_de_hoja(celdas: list[list]) -> list[dict]:
    """Busca la fila de encabezados (la primera con 2 o más columnas conocidas) y devuelve las filas como dicts."""
    for k, fila in enumerate(celdas):
        nombres = [ALIAS_COLUMNAS.get(_norm(c)) for c in fila]
        if sum(n is not None for n in nombres) >= 2:
            return [{n: c for n, c in zip(nombres, f) if n} for f in celdas[k + 1:] if any(c not in (None, "") for c in f)]
    return []


def _fila_estandar(crudo: dict, cliente_id: str, tipo: str | None = None) -> dict[str, str]:
    monto = crudo.get("monto")
    firma_libre = tipo == "ajuste_futuro"
    if isinstance(monto, float) and not firma_libre:
        monto = abs(monto)
    return {"cliente_id": cliente_id, "fecha": _fecha_iso(crudo.get("fecha")), "tipo": tipo or "",
            "ticker": str(crudo.get("ticker") or "").strip().upper(), "cantidad": _numero(crudo.get("cantidad")),
            "precio": _numero(crudo.get("precio")), "monto": _numero(monto),
            "moneda": ALIAS_MONEDA.get(_norm(crudo.get("moneda")), str(crudo.get("moneda") or "").strip())}


def movimientos_desde_hoja(celdas: list[list], cliente_id: str, errores: list) -> Tabla:
    filas = []
    for nro, crudo in enumerate(_tabla_de_hoja(celdas), start=2):
        tipo = ALIAS_CONCEPTOS.get(_norm(crudo.get("tipo")))
        if tipo is None:
            errores.append(_nuevo("CONCEPTO_DESCONOCIDO", "movimientos", nro, valor=crudo.get("tipo")))
            continue
        filas.append((nro, _fila_estandar(crudo, cliente_id, tipo)))
    return ["cliente_id", "fecha", "tipo", "ticker", "cantidad", "precio", "monto", "moneda"], filas


def tenencias_desde_hoja(celdas: list[list], cliente_id: str, fecha: str) -> Tabla:
    filas = [(nro, {"cliente_id": cliente_id, "fecha": fecha, "ticker": str(c.get("ticker") or "").strip().upper(),
                    "cantidad": _numero(c.get("cantidad"))})
             for nro, c in enumerate(_tabla_de_hoja(celdas), start=2)]
    return ["cliente_id", "fecha", "ticker", "cantidad"], filas


def importar_estado_de_cuenta(ruta_xlsx: str | Path, cliente_id: str, fecha_inicio: str,
                              carpeta_base: str | Path) -> Importacion:
    """Importa el Excel de UN cliente y lo suma al mercado/instrumentos/clientes de `carpeta_base`.

    Las hojas se llaman Tenencias (la posición con la que empieza el período, a `fecha_inicio`) y
    Movimientos. Lo que haya en tenencias_iniciales.csv y movimientos.csv de la carpeta base para ese
    cliente se reemplaza por lo del Excel."""
    hojas = leer_xlsx(ruta_xlsx)
    tablas = leer_tablas_de_carpeta(carpeta_base)
    errores_previos: list = []
    mov_enc, mov = movimientos_desde_hoja(hojas.get("Movimientos", []), cliente_id, errores_previos)
    ten_enc, ten = tenencias_desde_hoja(hojas.get("Tenencias", []), cliente_id, fecha_inicio)
    otros = lambda t: [(n, f) for n, f in t[1] if f.get("cliente_id") != cliente_id]          # noqa: E731
    tablas["movimientos"] = (mov_enc, otros(tablas.get("movimientos", ([], []))) + mov)
    tablas["tenencias_iniciales"] = (ten_enc, otros(tablas.get("tenencias_iniciales", ([], []))) + ten)
    imp = importar_tablas(tablas)
    imp.errores = errores_previos + imp.errores
    return imp
