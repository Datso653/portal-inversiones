"""Historia y fondos de prueba que cumplen el contrato de datos.json. Se inyectan en memoria: no toca ningún archivo."""

import datetime as dt
import math

INICIO = dt.date(2021, 1, 1)


def _viernes(hasta: str) -> list[str]:
    fin, dia, salida = dt.date.fromisoformat(hasta), INICIO, []
    while dia <= fin:
        salida.append(dia.isoformat())
        dia += dt.timedelta(days=7)
    return salida


def _indice(n: int, deriva: float, onda: float, fase: float = 0.0) -> list[float]:
    valor, salida = 100.0, []
    for i in range(n):
        salida.append(round(valor, 4))
        valor *= 1 + deriva + onda * math.sin(i / 7 + fase) + onda * 0.6 * math.sin(i / 2.3 + fase)
    return salida


def _cuenta(fechas, mep, desde: int, semilla: int) -> dict:
    n = len(fechas) - desde
    cuota = _indice(n, 0.0011, 0.004, semilla)
    aportes, retiros, valor, cuotapartes = [], [], [], 0.0
    for i in range(n):
        aporte = 100_000 + semilla * 5_000 if i == 0 else (4_000 if (i + semilla) % 9 == 0 else 0)
        retiro = 3_000 if i and (i + semilla) % 17 == 0 else 0
        cuotapartes += (aporte - retiro) / cuota[i]
        aportes.append(aporte)
        retiros.append(retiro)
        valor.append(round(cuotapartes * cuota[i], 2))
    ars = lambda serie: [round(v * mep[desde + i], 2) for i, v in enumerate(serie)]  # noqa: E731
    cuota_ars = [round(100 * v * mep[desde + i] / (cuota[0] * mep[desde]), 4) for i, v in enumerate(cuota)]
    return {
        "desde_indice": desde, "valor_usd": valor, "valor_ars": ars(valor), "cuota_usd": cuota, "cuota_ars": cuota_ars,
        "aportes_usd": aportes, "aportes_ars": ars(aportes), "retiros_usd": retiros, "retiros_ars": ars(retiros),
    }


def con_historia(datos: dict) -> dict:
    if datos.get("historia"):
        return datos
    fechas = _viernes(datos["meta"]["asof"])
    n = len(fechas)
    mep = [round(150 * (1550 / 150) ** (i / (n - 1)), 2) for i in range(n)]
    referencias = {"inflacion": (0.012, 0.001), "plazo_fijo": (0.009, 0.0005), "dolar_mep": (0.008, 0.01), "sp500": (0.0024, 0.018),
                   "bonos_usd": (0.0014, 0.01), "bonos_ars": (0.012, 0.012), "acciones_arg": (0.016, 0.03)}
    benchmarks = {}
    for k, (id_, (deriva, onda)) in enumerate(referencias.items()):
        base = datos["benchmarks"][id_]
        serie = _indice(n, deriva, onda, k)
        benchmarks[id_] = {"es": base["es"], "en": base["en"], "fuente": base["fuente"], "origen": "simulado", "ars": serie, "usd": serie}
    datos["historia"] = {"fechas": fechas, "mep": mep, "benchmarks": benchmarks}
    for k, c in enumerate(datos["clientes"]):
        desde = (k * 23) % 130
        c["alta"] = fechas[desde]
        c["historia"] = _cuenta(fechas, mep, desde, k + 1)
    rend = lambda f: {"unMes": .6 * f, "noventaDias": 1.7 * f, "cientoOchentaDias": 3.3 * f, "enElAnio": 6.5 * f, "doceMeses": 6.8 * f}  # noqa: E731
    fondo = lambda i, historia: {  # noqa: E731
        "nombre": f"Fondo de prueba {i} Renta Dólar", "administradora": "Prueba", "moneda": "USD", "origen": "simulado", "fuente": "prueba",
        "rendimientos": rend(1 + i / 10), **({"historia": {"fechas": fechas, "vcp": _indice(n, .0008 + i * .0002, .002, i)}} if historia else {}),
    }
    datos["comparables_fci"] = [fondo(i, i <= 4) for i in range(1, 7)]
    datos["promedio_renta_dolar"] = {**rend(1.0), "fecha": datos["meta"]["asof"]}
    return datos
