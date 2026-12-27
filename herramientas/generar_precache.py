"""Escribe en sw.js la lista de archivos del armazón y una versión que cambia cuando cambia cualquiera de ellos.

Hay que correrlo antes de publicar: si no, el service worker no se entera de que hay archivos nuevos.

    python herramientas/generar_precache.py              # actualiza sw.js
    python herramientas/generar_precache.py --verificar  # no escribe: falla si sw.js quedó viejo
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
SW = RAIZ / "sw.js"
# Se guarda para andar sin conexión. Los .py del motor, los ejemplos y datos.json no van acá:
# datos.json lo maneja el service worker aparte y lo demás se guarda al usarse.
# marcas-locales/ queda afuera a propósito: no se publica.
PATRONES = ("index.html", "manifest.webmanifest", "marca.json", "marcas/*/marca.json", "*.css", "js/**/*.js", "iconos/*.png")
MARCAS = re.compile(r"// <generado>\n.*?// </generado>", re.S)


def archivos_del_armazon() -> list[Path]:
    encontrados = {p for patron in PATRONES for p in RAIZ.glob(patron) if p.is_file()}
    return sorted(encontrados)


def version_de(archivos: list[Path]) -> str:
    resumen = hashlib.sha256()
    for ruta in archivos:
        resumen.update(ruta.relative_to(RAIZ).as_posix().encode())
        # Los fines de línea no cuentan: Windows y Mac tienen que dar la misma versión.
        resumen.update(ruta.read_bytes().replace(b"\r\n", b"\n"))
    return f"portal-{resumen.hexdigest()[:10]}"


def bloque_generado() -> str:
    archivos = archivos_del_armazon()
    rutas = ["./"] + [p.relative_to(RAIZ).as_posix() for p in archivos]
    lineas = ",\n".join(f"  {json.dumps(r)}" for r in rutas)
    return f'// <generado>\nconst VERSION = "{version_de(archivos)}";\nconst PRECACHE = [\n{lineas},\n];\n// </generado>'


def actualizar(solo_verificar: bool) -> int:
    actual = SW.read_text(encoding="utf-8")
    nuevo = MARCAS.sub(lambda _: bloque_generado(), actual, count=1)
    if solo_verificar:
        if nuevo != actual:
            print("sw.js desactualizado: corré herramientas/generar_precache.py")
        return 1 if nuevo != actual else 0
    SW.write_text(nuevo, encoding="utf-8", newline="\n")
    print(f"sw.js: {len(archivos_del_armazon())} archivos en el armazón, versión {re.search(r'VERSION = \"(.+?)\"', nuevo).group(1)}")
    return 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--verificar", action="store_true")
    sys.exit(actualizar(ap.parse_args().verificar))
