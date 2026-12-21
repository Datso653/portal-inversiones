# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/xlsx_simple.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Lector mínimo de archivos .xlsx con la biblioteca estándar (zip + XML).

Alcanza para los estados de cuenta que bajan los ALyC: lee todas las hojas como tablas de celdas
(texto o número). No interpreta estilos: las fechas de Excel llegan como números de serie, y de
convertirlas se ocupa `estado_de_cuenta.py`. Para fórmulas devuelve el último valor calculado.
Corre también en el navegador (Pyodide).
"""

from __future__ import annotations

import re
import zipfile
from xml.etree import ElementTree as ET

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
      "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
      "rel": "http://schemas.openxmlformats.org/package/2006/relationships"}


def _columna(ref: str) -> int:
    """'C7' -> 2 (índice de columna base 0)."""
    letras = re.match(r"[A-Z]+", ref).group(0)
    n = 0
    for c in letras:
        n = n * 26 + ord(c) - 64
    return n - 1


def _textos_compartidos(z: zipfile.ZipFile) -> list[str]:
    if "xl/sharedStrings.xml" not in z.namelist():
        return []
    raiz = ET.fromstring(z.read("xl/sharedStrings.xml"))
    return ["".join(t.text or "" for t in si.iter(f"{{{NS['m']}}}t")) for si in raiz.findall("m:si", NS)]


def _valor_de_celda(c: ET.Element, compartidos: list[str]):
    tipo, v = c.get("t"), c.find("m:v", NS)
    if tipo == "inlineStr":
        return "".join(t.text or "" for t in c.iter(f"{{{NS['m']}}}t"))
    if v is None or v.text is None:
        return None
    if tipo == "s":
        return compartidos[int(v.text)]
    if tipo in ("str", "e"):
        return v.text
    if tipo == "b":
        return v.text == "1"
    return float(v.text)


def _leer_hoja(z: zipfile.ZipFile, ruta: str, compartidos: list[str]) -> list[list]:
    filas = []
    for fila in ET.fromstring(z.read(ruta)).iter(f"{{{NS['m']}}}row"):
        celdas: list = []
        for c in fila.findall("m:c", NS):
            i = _columna(c.get("r"))
            celdas += [None] * (i + 1 - len(celdas))
            celdas[i] = _valor_de_celda(c, compartidos)
        filas.append(celdas)
    return filas


def leer_xlsx(origen) -> dict[str, list[list]]:
    """origen: ruta o archivo binario. Devuelve {nombre de hoja: filas de celdas}."""
    with zipfile.ZipFile(origen) as z:
        compartidos = _textos_compartidos(z)
        relaciones = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
        libro = ET.fromstring(z.read("xl/workbook.xml"))
        hojas = {}
        for h in libro.find("m:sheets", NS):
            destino = relaciones[h.get(f"{{{NS['r']}}}id")].lstrip("/")
            destino = destino if destino.startswith("xl/") else f"xl/{destino}"
            hojas[h.get("name")] = _leer_hoja(z, destino, compartidos)
        return hojas
