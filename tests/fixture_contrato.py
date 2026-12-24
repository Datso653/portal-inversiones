"""Datos de prueba con el contrato nuevo (dólar oficial, movimientos con detalle, renta mixta). Todo en memoria.

Solo completa lo que datos.json todavía no trae: si ya viene, lo deja como está.
"""

from __future__ import annotations

import copy

PLAZOS = ("unMes", "noventaDias", "cientoOchentaDias", "enElAnio", "doceMeses")


def _oficial(mep: list[float]) -> list[float]:
    return [round(m * (0.97 - 0.09 * i / len(mep)), 2) for i, m in enumerate(mep)]


def _cliente(c: dict, historia: dict, i: int) -> None:
    h = c["historia"]
    desde, n = h["desde_indice"], len(h["valor_ars"])
    fechas, tc = historia["fechas"][desde:desde + n], historia["oficial"][desde:desde + n]
    c.setdefault("tipo", "empresa" if c.get("soja") or " SA" in c["nombre"] else "persona")
    c.setdefault("dolar_valuacion", "mep" if c["tipo"] == "empresa" else "oficial")
    h["valor_usd_oficial"] = [round(v / t) for v, t in zip(h["valor_ars"], tc)]
    h["cuota_usd_oficial"] = [round(v * tc[0] / t, 4) for v, t in zip(h["cuota_ars"], tc)]
    h["aportes_usd_oficial"] = [round(v / t) for v, t in zip(h["aportes_ars"], tc)]
    h["retiros_usd_oficial"] = [round(v / t) for v, t in zip(h["retiros_ars"], tc)]
    movs = []
    for f, t, a, r in zip(fechas, tc, h["aportes_ars"], h["retiros_ars"]):
        for tipo, monto in (("aporte", a), ("retiro", -r)):
            if monto:
                movs.append({"fecha": f, "tipo": tipo, "instrumento": "", "monto_ars": monto,
                             "monto_usd": round(monto / t), "cuenta_externo": "externo"})
    # Un resultado de futuros que entró como aporte (el error que Nico detectó a ojo) y movimientos internos.
    if c.get("soja"):
        externos = [m for m in movs if m["tipo"] == "aporte" and m["fecha"] > "2026-01-01"]
        if externos:
            externos[-1].update(clasificacion_original="aporte", tipo="aporte", instrumento="Futuro soja MAY27")
        monto = -round(h["valor_ars"][-3] * 0.01)
        movs.append({"fecha": fechas[-3], "tipo": "resultado_futuros", "instrumento": "Futuro soja MAY27",
                     "monto_ars": monto, "monto_usd": round(monto / tc[-3]), "cuenta_externo": "cuenta",
                     "clasificacion_original": "retiro"})
    for k in (6, 11, 20):
        movs.append({"fecha": fechas[-k], "tipo": ("compra", "venta", "renta")[k % 3], "instrumento": "GD35",
                     "monto_ars": 150000 * k, "monto_usd": 100 * k, "cuenta_externo": "cuenta"})
    h.pop("movimientos", None)
    c["movimientos"] = sorted(movs, key=lambda m: m["fecha"])
    c["instrumentos_periodo"] = (
        [{"instrumento": t["id"], "nombre": t["nombre"], "desde": c["alta"], "hasta": fechas[-1]} for t in c["tenencias"]]
        + [{"instrumento": "lecap_vieja", "nombre": "LECAP que ya venció", "desde": c["alta"], "hasta": "2026-06-30"}])
    if i in (2, 6):
        c["perfil"] = "equilibrado"


def _mixtos(datos: dict) -> None:
    base = [f for f in datos.get("comparables_fci", []) if f.get("historia")]
    if not base or any(f.get("tipo_renta") for f in base):
        return
    for f in datos["comparables_fci"]:
        f["tipo_renta"] = "renta_fija"
    for k, moneda in enumerate(("USD", "ARS")):
        f = copy.deepcopy(base[k % len(base)])
        f.update(nombre=f"Renta mixta de prueba {moneda}", nombre_corto=f"Mixto {moneda}", tipo_renta="renta_mixta",
                 moneda=moneda)
        factor = 1.0 if moneda == "USD" else 1000.0
        f["historia"]["vcp"] = [v * factor * (1 + (0.0012 if moneda == "USD" else 0.006) * i)
                                for i, v in enumerate(f["historia"]["vcp"])]
        datos["comparables_fci"].append(f)
    promedio = datos.get("promedio_renta_dolar") or {p: 2.0 for p in PLAZOS}
    datos["promedios_fci"] = {
        "renta_dolar": promedio,
        "renta_mixta_usd": {p: round((promedio.get(p) or 1) * 1.4, 2) for p in PLAZOS},
        "renta_mixta_ars": {p: round((promedio.get(p) or 1) * 6, 2) for p in PLAZOS},
    }


def con_contrato(crudo: dict) -> dict:
    datos = copy.deepcopy(crudo)
    historia = datos["historia"]
    if not historia.get("oficial"):
        datos["oficial"], historia["oficial"] = _oficial(datos["mep"]), _oficial(historia["mep"])
        datos["mayorista"], historia["mayorista"] = _oficial(datos["mep"]), _oficial(historia["mep"])
        for i, c in enumerate(datos["clientes"]):
            _cliente(c, historia, i)
    _mixtos(datos)
    return datos
