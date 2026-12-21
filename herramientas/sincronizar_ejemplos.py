"""Copia a app/ejemplos/ los archivos de ejemplo que se descargan desde la pantalla "Importar".

Salen de producto/formato_export/ (el formato estándar de importación) y se publican tal cual, salvo un
reemplazo de nombre: el cliente simulado c02 tenía el nombre de una firma real y en la copia pública figura con el nuevo.

    python herramientas/sincronizar_ejemplos.py              # copia y arma el zip
    python herramientas/sincronizar_ejemplos.py --verificar  # no escribe: falla si las copias quedaron viejas
"""

from __future__ import annotations

import argparse
import re
import shutil
import sys
import zipfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ORIGEN = RAIZ.parent / "producto" / "formato_export"
DESTINO = RAIZ / "ejemplos"
CARPETA_ESTANDAR = DESTINO / "estandar"

CSV = ("clientes", "instrumentos", "tenencias_iniciales", "movimientos", "precios", "mep")
CONFIGURACION = ("perfiles_limites.json", "benchmarks_config.json")
# Patrones armados con \s para que el nombre viejo no quede escrito en el repositorio.
REEMPLAZOS = ((re.compile(r"Los\s+Tilos"), "La Ventisca"), (re.compile(r"los\.tilos"), "la.ventisca"))
FECHA_FIJA = (2026, 12, 18, 0, 0, 0)  # para que el zip sea idéntico cada vez


def limpiar(texto: str) -> str:
    for patron, nuevo in REEMPLAZOS:
        texto = patron.sub(nuevo, texto)
    return texto


def texto_de(origen: Path) -> str:
    return limpiar(origen.read_text(encoding="utf-8-sig"))


def archivos_de_texto() -> dict[Path, str]:
    """Destino -> contenido de cada archivo de texto que se publica."""
    pedidos = {CARPETA_ESTANDAR / f"{n}.csv": ORIGEN / "ejemplo" / f"{n}.csv" for n in CSV}
    pedidos.update({CARPETA_ESTANDAR / n: ORIGEN / "ejemplo" / n for n in CONFIGURACION})
    pedidos[DESTINO / "LEEME-formato.md"] = ORIGEN / "FORMATO.md"
    return {destino: texto_de(origen) for destino, origen in pedidos.items()}


def armar_zip(textos: dict[Path, str]) -> bytes:
    import io
    memoria = io.BytesIO()
    with zipfile.ZipFile(memoria, "w", zipfile.ZIP_DEFLATED) as z:
        for destino, contenido in sorted(textos.items()):
            if destino.parent != CARPETA_ESTANDAR:
                continue
            info = zipfile.ZipInfo(destino.name, FECHA_FIJA)
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, contenido.encode("utf-8"))
    return memoria.getvalue()


def pendientes(textos: dict[Path, str], zip_bytes: bytes, xlsx: bytes) -> list[Path]:
    """Archivos del destino que no existen o difieren de lo que se publicaría."""
    esperados = {d: c.encode("utf-8") for d, c in textos.items()}
    esperados[DESTINO / "formato_estandar.zip"] = zip_bytes
    esperados[DESTINO / "ejemplo_estado_de_cuenta.xlsx"] = xlsx
    return [d for d, c in esperados.items() if not d.exists() or d.read_bytes() != c]


def sincronizar(solo_verificar: bool) -> int:
    if not ORIGEN.exists():
        print(f"No encuentro {ORIGEN}", file=sys.stderr)
        return 2
    textos = archivos_de_texto()
    zip_bytes = armar_zip(textos)
    xlsx = (ORIGEN / "ejemplo_estado_de_cuenta.xlsx").read_bytes()
    faltan = pendientes(textos, zip_bytes, xlsx)
    if solo_verificar:
        for d in faltan:
            print(f"desactualizado: {d.relative_to(RAIZ)}")
        return 1 if faltan else 0
    CARPETA_ESTANDAR.mkdir(parents=True, exist_ok=True)
    for destino, contenido in textos.items():
        destino.write_text(contenido, encoding="utf-8", newline="\n")
    (DESTINO / "formato_estandar.zip").write_bytes(zip_bytes)
    (DESTINO / "ejemplo_estado_de_cuenta.xlsx").write_bytes(xlsx)
    print(f"ejemplos: {len(textos)} archivos de texto, formato_estandar.zip ({len(zip_bytes)} bytes) y el Excel en ejemplos/")
    return 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--verificar", action="store_true", help="no escribe nada; sale con error si las copias están viejas")
    sys.exit(sincronizar(ap.parse_args().verificar))
