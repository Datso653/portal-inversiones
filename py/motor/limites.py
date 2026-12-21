# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/limites.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Límites por perfil: ¿la cartera respeta lo que su perfil permite?

Cada regla es (nombre, tipo, valor): tipo "max" = no puede superar el valor; "min" = no puede quedar
por debajo. Las reglas por perfil las define el asesor (tabla `perfiles_limites` / perfiles_limites.json).
Reglas conocidas:
  renta_variable   acciones argentinas + exterior / patrimonio
  bonos_usd        bonos y ONs en dólares / patrimonio
  liquidez         efectivo + FCI / patrimonio
  pesos            todo lo que está en pesos / patrimonio
  futuros_nocional nocional de futuros / patrimonio
"""

from __future__ import annotations

REGLAS_CONOCIDAS = ("renta_variable", "bonos_usd", "liquidez", "pesos", "futuros_nocional")


def exposiciones(por_clase: dict[str, float], peso_en_pesos: float, nocional_pct: float) -> dict[str, float]:
    """Las exposiciones actuales de la cartera, una por regla conocida."""
    return {
        "renta_variable": por_clase.get("acciones_arg", 0) + por_clase.get("acciones_ext", 0),
        "bonos_usd": por_clase.get("bonos_usd", 0),
        "liquidez": por_clase.get("liquidez", 0),
        "pesos": peso_en_pesos,
        "futuros_nocional": nocional_pct,
    }


def evaluar(reglas, actuales: dict[str, float]) -> list[dict]:
    """reglas: [(regla, tipo, limite)] o [[...]] (así vienen del JSON). Devuelve una fila por regla."""
    filas = []
    for regla, tipo, limite in reglas:
        actual = actuales[regla]
        filas.append({"regla": regla, "tipo": tipo, "limite": limite, "actual": round(actual, 4),
                      "ok": actual <= limite if tipo == "max" else actual >= limite})
    return filas
