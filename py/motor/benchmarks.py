# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/benchmarks.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Benchmarks para comparar contra una cartera: índices base 100, en pesos y en dólares MEP.

Misma lógica que datos/armar_datos.py (sección 3). Las series de entrada son tickers de referencia
dentro de la tabla de precios estándar:
  CER      índice CER del BCRA (nivel)
  BADLAR   tasa BADLAR, TNA en %
  SP500    S&P 500 (o SPY) en dólares
  <bono>   un bono en dólares que no amortiza (GD35); sus cupones cobrados se suman aparte, ver `cupones_bonos_usd`
  <panel>  las acciones argentinas del panel líder (precios ya ajustados por splits)
Si falta alguna serie, ese benchmark se omite y se informa (el resto se calcula igual).
"""

from __future__ import annotations

from datetime import date
from math import prod

from .precios import Mep, Serie, TablaPrecios

CONFIG_DEFECTO = {
    "bono_usd": "GD35",                       # bono en dólares que no amortiza
    # Cupones del bono (USD cada 100 VN) por fecha ex-cupón. El precio de BYMA es "sucio" y cae el día previo
    # al pago: el retorno total es (precio + cupones ya cobrados) / precio inicial. 2026: 4,125 % anual en dos pagos.
    "cupones_bonos_usd": (("2026-01-08", 2.0625), ("2026-07-08", 2.0625)),
    "panel_acciones": ["GGAL", "YPFD", "PAMP", "BMA", "CEPU", "TXAR"],
    "tasa_real_cer": 0.025,                   # el "bono CER" del benchmark rinde CER + 2,5 % real
    "spread_tasa_fija": 2.0,                  # la "tasa fija" del benchmark rinde BADLAR + 2 puntos
}

# Etiquetas: clave -> (es, en, fuente, origen)
ETIQUETAS = {
    "inflacion": ("Inflación (CER)", "Inflation (CER)", "BCRA · CER", "real"),
    "plazo_fijo": ("Plazo fijo (BADLAR)", "Fixed-term deposit (BADLAR)", "BCRA · BADLAR", "real"),
    "dolar_mep": ("Dólar MEP", "MEP dollar", "ArgentinaDatos", "real"),
    "sp500": ("S&P 500", "S&P 500", "Yahoo Finance", "real"),
    "bonos_usd": ("Bonos en dólares (GD35)", "Dollar bonds (GD35)", "data912 · precio + cupones cobrados", "real"),
    "bonos_ars": ("Bonos en pesos (CER + tasa fija)", "Peso bonds (CER + fixed rate)", "Canasta aprox. sobre BCRA", "aprox."),
    "acciones_arg": ("Panel líder (6 acciones)", "Argentine blue chips (6 stocks)", "data912", "real"),
}


def _alinear(serie: Serie, grilla: list[str]) -> list[float]:
    """Último valor disponible a cada fecha; antes de la primera observación, la primera."""
    return [serie.en(f) if serie.en(f) is not None else serie.valores[0] for f in grilla]


def _normalizar(valores: list[float]) -> list[float]:
    return [v / valores[0] for v in valores]


def _devengar(tna_pct, dias: list[int]) -> list[float]:
    """Índice que devenga una TNA (en %) con capitalización diaria. `tna_pct(i)` da la tasa de la fecha i."""
    indice = [1.0]
    for i in range(1, len(dias)):
        indice.append(indice[-1] * (1 + tna_pct(i) / 100 / 365) ** dias[i])
    return indice


def _devengar_anual(tasa: float, dias: list[int]) -> list[float]:
    indice = [1.0]
    for i in range(1, len(dias)):
        indice.append(indice[-1] * (1 + tasa) ** (dias[i] / 365))
    return indice


def _dias_entre_fechas(grilla: list[str]) -> list[int]:
    fechas = [date.fromisoformat(f) for f in grilla]
    return [(fechas[i] - fechas[i - 1]).days if i else 0 for i in range(len(fechas))]


def _retorno_total_bono(precios: list[float], grilla: list[str], cupones) -> list[float]:
    """(precio + cupones cobrados hasta la fecha) / precio inicial, sin reinvertir los cupones."""
    cobrado = [sum(c for f, c in cupones if f <= fecha) for fecha in grilla]
    return [(p + c) / precios[0] for p, c in zip(precios, cobrado)]


def _producto(*series: list[float]) -> list[float]:
    return [prod(x) for x in zip(*series)]


def _como_benchmark(clave: str, ars: list[float], mep_n: list[float]) -> dict:
    es, en, fuente, origen = ETIQUETAS[clave]
    return {"es": es, "en": en, "fuente": fuente, "origen": origen,
            "ars": [round(100 * v, 3) for v in ars],
            "usd": [round(100 * v / m, 3) for v, m in zip(ars, mep_n)]}


def calcular_benchmarks(precios: TablaPrecios, mep: Mep, grilla: list[str], config: dict | None = None):
    """Devuelve (benchmarks, omitidos). `omitidos` = [(clave, motivo)] de los que no se pudieron armar."""
    cfg = {**CONFIG_DEFECTO, **(config or {})}
    dias = _dias_entre_fechas(grilla)
    mep_n = _normalizar([mep(f) for f in grilla])

    def serie(ticker):
        s = precios.serie(ticker)
        return _alinear(s, grilla) if s else None

    cer, badlar, sp, bono = serie("CER"), serie("BADLAR"), serie("SP500"), serie(cfg["bono_usd"])
    acciones = {t: serie(t) for t in cfg["panel_acciones"]}
    ars: dict[str, list[float]] = {}
    omitidos: list[tuple[str, str]] = []

    def agregar(clave, necesita: dict, armar):
        faltan = [n for n, s in necesita.items() if s is None]
        if faltan:
            omitidos.append((clave, "faltan las series: " + ", ".join(faltan)))
        else:
            ars[clave] = armar()

    agregar("inflacion", {"CER": cer}, lambda: _normalizar(cer))
    agregar("plazo_fijo", {"BADLAR": badlar}, lambda: _devengar(lambda i: badlar[i], dias))
    ars["dolar_mep"] = mep_n
    agregar("sp500", {"SP500": sp}, lambda: _producto(_normalizar(sp), mep_n))
    agregar("bonos_usd", {cfg["bono_usd"]: bono}, lambda: _producto(
        _retorno_total_bono(bono, grilla, cfg["cupones_bonos_usd"]), mep_n))
    agregar("bonos_ars", {"CER": cer, "BADLAR": badlar}, lambda: [
        0.5 * a + 0.5 * b for a, b in zip(
            _producto(_normalizar(cer), _devengar_anual(cfg["tasa_real_cer"], dias)),
            _devengar(lambda i: badlar[i] + cfg["spread_tasa_fija"], dias))])
    def promedio_del_panel():
        normalizadas = [_normalizar(s) for s in acciones.values()]
        return [sum(n[i] for n in normalizadas) / len(normalizadas) for i in range(len(grilla))]

    agregar("acciones_arg", acciones, promedio_del_panel)

    return {k: _como_benchmark(k, v, mep_n) for k, v in ars.items()}, omitidos
