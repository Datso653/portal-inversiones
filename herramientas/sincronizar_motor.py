"""Copia a app/py/motor/ los módulos del motor de cálculo que corren en el navegador (Pyodide).

El motor vive en producto/motor/ y es el mismo que usa el producto: acá no se reescribe nada. Este script
sigue los `import` relativos a partir de los puntos de entrada, copia solo lo necesario con un encabezado
"copia generada, no editar" y arma py/manifest.json con la lista de archivos (el navegador los carga de ahí).

    python herramientas/sincronizar_motor.py              # copia y escribe el manifiesto
    python herramientas/sincronizar_motor.py --verificar  # no escribe: falla si las copias quedaron viejas
"""

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ORIGEN = RAIZ.parent / "producto" / "motor"
PY = RAIZ / "py"
DESTINO = PY / "motor"
# El resto sale de seguir los import: __init__ trae el cálculo y la validación; estado_de_cuenta, el Excel;
# eventos e impositivo, los cobros del año y el resumen para el contador; detalle_resultados, la planilla mes a mes.
PUNTOS_DE_ENTRADA = ("__init__", "estado_de_cuenta", "eventos", "impositivo", "detalle_resultados")
PROPIOS = ("puente.py",)  # archivos escritos a mano que viven en py/ y también se cargan en el navegador
ENCABEZADO = ("# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/{nombre}.py.\n"
              "# No editar acá: cambiá el original y volvé a correr el script.\n")


def dependencias(nombre: str) -> set[str]:
    """Módulos hermanos que importa `nombre` con imports relativos (también los que están dentro de una función)."""
    arbol = ast.parse((ORIGEN / f"{nombre}.py").read_text(encoding="utf-8"))
    hallados: set[str] = set()
    for nodo in ast.walk(arbol):
        if not isinstance(nodo, ast.ImportFrom) or nodo.level != 1:
            continue
        if nodo.module:
            hallados.add(nodo.module.split(".")[0])
        else:
            hallados.update(alias.name for alias in nodo.names)
    return {m for m in hallados if (ORIGEN / f"{m}.py").exists()}


def modulos_necesarios() -> list[str]:
    pendientes, vistos = list(PUNTOS_DE_ENTRADA), set()
    while pendientes:
        actual = pendientes.pop()
        if actual in vistos:
            continue
        vistos.add(actual)
        pendientes.extend(dependencias(actual) - vistos)
    return sorted(vistos)


def contenido_de_copia(nombre: str) -> str:
    return ENCABEZADO.format(nombre=nombre) + (ORIGEN / f"{nombre}.py").read_text(encoding="utf-8")


def huella(contenido: bytes) -> str:
    return hashlib.sha256(contenido).hexdigest()[:16]


def version_del_motor() -> str:
    coincidencia = re.search(r'^VERSION\s*=\s*"([^"]+)"', (ORIGEN / "__init__.py").read_text(encoding="utf-8"), re.M)
    return coincidencia.group(1) if coincidencia else "desconocida"


def entrada_de_manifiesto(ruta: str, contenido: bytes) -> dict:
    return {"ruta": ruta, "bytes": len(contenido), "sha": huella(contenido)}


def armar_manifiesto(copias: dict[str, str]) -> dict:
    archivos = [entrada_de_manifiesto(f"motor/{n}.py", c.encode("utf-8")) for n, c in sorted(copias.items())]
    for propio in PROPIOS:
        archivos.append(entrada_de_manifiesto(propio, (PY / propio).read_bytes()))
    return {
        "nota": "Generado por herramientas/sincronizar_motor.py. Lista los .py que el navegador carga en Pyodide.",
        "version_motor": version_del_motor(),
        "archivos": archivos,
    }


def texto_json(datos: dict) -> str:
    return json.dumps(datos, ensure_ascii=False, indent=2) + "\n"


def sincronizar(solo_verificar: bool) -> int:
    if not ORIGEN.exists():
        print(f"No encuentro el motor en {ORIGEN}", file=sys.stderr)
        return 2
    copias = {nombre: contenido_de_copia(nombre) for nombre in modulos_necesarios()}
    manifiesto = texto_json(armar_manifiesto(copias))
    viejos = sorted(p.name for p in DESTINO.glob("*.py") if p.stem not in copias) if DESTINO.exists() else []

    desactualizados = [n for n, c in copias.items()
                       if not (DESTINO / f"{n}.py").exists() or (DESTINO / f"{n}.py").read_text(encoding="utf-8") != c]
    manifiesto_viejo = not (PY / "manifest.json").exists() or (PY / "manifest.json").read_text(encoding="utf-8") != manifiesto
    if solo_verificar:
        for n in desactualizados:
            print(f"desactualizado: py/motor/{n}.py")
        for n in viejos:
            print(f"sobra: py/motor/{n}")
        if manifiesto_viejo:
            print("desactualizado: py/manifest.json")
        return 1 if (desactualizados or viejos or manifiesto_viejo) else 0

    DESTINO.mkdir(parents=True, exist_ok=True)
    for nombre, contenido in copias.items():
        (DESTINO / f"{nombre}.py").write_text(contenido, encoding="utf-8", newline="\n")
    for sobrante in viejos:
        (DESTINO / sobrante).unlink()
    (PY / "manifest.json").write_text(manifiesto, encoding="utf-8", newline="\n")
    print(f"motor {version_del_motor()}: {len(copias)} módulos copiados a py/motor/ ({', '.join(sorted(copias))})")
    return 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--verificar", action="store_true", help="no escribe nada; sale con error si las copias están viejas")
    sys.exit(sincronizar(ap.parse_args().verificar))
