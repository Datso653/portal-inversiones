"""Pruebas del puente de importación con Python común (es el mismo código que corre en Pyodide).

    python -m unittest discover -s tests -v
"""

import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "py"))
import puente  # noqa: E402

DATOS = json.loads((RAIZ / "datos.json").read_text(encoding="utf-8"))
BASE = str(RAIZ / "ejemplos" / "estandar")


def calcular(archivos: dict[str, bytes | Path], **plan) -> dict:
    """Deja los archivos en una carpeta de entrada temporal y corre el puente."""
    with tempfile.TemporaryDirectory() as carpeta:
        for nombre, origen in archivos.items():
            destino = Path(carpeta) / nombre
            if isinstance(origen, Path):
                shutil.copy(origen, destino)
            else:
                destino.write_bytes(origen)
        pedido = {"fechas_demo": DATOS["fechas"], "carpeta_entrada": carpeta, "carpeta_base": BASE, **plan}
        return json.loads(puente.calcular(json.dumps(pedido)))


class ImportarExcel(unittest.TestCase):
    def test_el_excel_de_ejemplo_reproduce_al_cliente_c03_de_la_demo(self):
        r = calcular({"estado.xlsx": RAIZ / "ejemplos" / "ejemplo_estado_de_cuenta.xlsx"})
        self.assertTrue(r["ok"], r["errores"])
        demo = next(c for c in DATOS["clientes"] if c["id"] == "c03")
        c = r["carteras"][0]
        self.assertEqual((c["id"], c["perfil"]), ("c03", "moderado"))
        self.assertEqual(c["rend_twr_ars"], demo["rend_twr_ars"])
        self.assertEqual(c["valor_ars"], demo["valor_ars"])
        self.assertIn("impositivo", c)

    def test_cliente_nuevo_con_nombre_y_perfil_elegidos(self):
        r = calcular({"estado.xlsx": RAIZ / "ejemplos" / "ejemplo_estado_de_cuenta.xlsx"},
                     excel={"cliente_id": "z9", "nombre": "Cliente Nuevo", "perfil": "agresivo"})
        self.assertTrue(r["ok"], r["errores"])
        self.assertEqual((r["carteras"][0]["id"], r["carteras"][0]["nombre"], r["carteras"][0]["perfil"]), ("z9", "Cliente Nuevo", "agresivo"))

    def test_excel_roto_da_un_error_legible(self):
        r = calcular({"estado.xlsx": b"esto no es un excel"})
        self.assertFalse(r["ok"])
        self.assertEqual(r["errores"][0]["codigo"], "EXCEL_ILEGIBLE")


class ImportarFormatoEstandar(unittest.TestCase):
    def test_el_zip_completo_trae_los_doce_clientes_y_coinciden_con_la_demo(self):
        r = calcular({"formato_estandar.zip": RAIZ / "ejemplos" / "formato_estandar.zip"})
        self.assertTrue(r["ok"], r["errores"])
        self.assertEqual(len(r["carteras"]), 12)
        for c in r["carteras"]:
            demo = next(x for x in DATOS["clientes"] if x["id"] == c["id"])
            self.assertEqual(c["rend_twr_ars"], demo["rend_twr_ars"], c["id"])

    def test_csv_sueltos_usan_el_mercado_de_la_base(self):
        sobre = RAIZ / "ejemplos" / "estandar"
        r = calcular({n: sobre / n for n in ("clientes.csv", "movimientos.csv", "tenencias_iniciales.csv")})
        self.assertTrue(r["ok"], r["errores"])
        self.assertEqual(len(r["carteras"]), 12)

    def test_errores_por_fila_y_en_los_dos_idiomas(self):
        sobre = RAIZ / "ejemplos" / "estandar"
        lineas = (sobre / "movimientos.csv").read_text(encoding="utf-8").splitlines()
        def con(linea, columna, valor):
            campos = linea.split(",")
            campos[columna] = valor
            return ",".join(campos)

        lineas[1] = con(lineas[1], 1, "2026-13-45")   # fecha imposible en la primera fila
        lineas[2] = con(lineas[2], 3, "ZZZ")          # ticker inventado en la segunda
        r = calcular({"clientes.csv": sobre / "clientes.csv", "movimientos.csv": "\n".join(lineas).encode()})
        self.assertFalse(r["ok"])
        filas = {(e["archivo"], e["fila"]) for e in r["errores"]}
        self.assertIn(("movimientos", 2), filas)
        self.assertIn(("movimientos", 3), filas)
        self.assertTrue(all(e["es"] and e["en"] for e in r["errores"]))
        self.assertTrue(any("no es una fecha válida" in e["es"] for e in r["errores"]))

    def test_csv_con_acentos_de_windows_se_lee(self):
        sobre = RAIZ / "ejemplos" / "estandar"
        clientes = (sobre / "clientes.csv").read_text(encoding="utf-8").encode("cp1252")
        r = calcular({"clientes.csv": clientes, "movimientos.csv": sobre / "movimientos.csv", "tenencias_iniciales.csv": sobre / "tenencias_iniciales.csv"})
        self.assertTrue(r["ok"], r["errores"])
        self.assertIn("Julián Paredes", [c["nombre"] for c in r["carteras"]])

    def test_mep_con_otras_fechas_se_rechaza_con_un_mensaje_claro(self):
        sobre = RAIZ / "ejemplos" / "estandar"
        mep = "fecha,mep\n2026-01-02,1500\n2026-01-09,1510\n".encode()
        r = calcular({"clientes.csv": sobre / "clientes.csv", "movimientos.csv": sobre / "movimientos.csv", "mep.csv": mep,
                      "precios.csv": sobre / "precios.csv"})
        self.assertFalse(r["ok"])
        self.assertIn("GRILLA_DISTINTA", {e["codigo"] for e in r["errores"]})


class EntradasInvalidas(unittest.TestCase):
    def test_mezclar_excel_y_formato_estandar(self):
        sobre = RAIZ / "ejemplos"
        r = calcular({"a.xlsx": sobre / "ejemplo_estado_de_cuenta.xlsx", "movimientos.csv": sobre / "estandar" / "movimientos.csv"})
        self.assertEqual([e["codigo"] for e in r["errores"]], ["FORMATOS_MEZCLADOS"])

    def test_sin_archivos(self):
        self.assertEqual(calcular({})["errores"][0]["codigo"], "SIN_ARCHIVOS")

    def test_archivos_que_no_se_conocen_avisan_pero_no_rompen(self):
        sobre = RAIZ / "ejemplos" / "estandar"
        r = calcular({"clientes.csv": sobre / "clientes.csv", "movimientos.csv": sobre / "movimientos.csv",
                      "tenencias_iniciales.csv": sobre / "tenencias_iniciales.csv", "foto.png": b"x", "ventas.csv": b"a,b\n1,2\n"})
        self.assertTrue(r["ok"], r["errores"])
        self.assertEqual(sum(a["codigo"] == "ARCHIVO_NO_RECONOCIDO" for a in r["avisos"]), 2)

    def test_dos_archivos_para_lo_mismo(self):
        sobre = RAIZ / "ejemplos" / "estandar"
        r = calcular({"clientes.csv": sobre / "clientes.csv", "Clientes 2.csv": sobre / "clientes.csv", "movimientos.csv": sobre / "movimientos.csv"})
        self.assertIn("ARCHIVO_REPETIDO", {e["codigo"] for e in r["errores"]})


if __name__ == "__main__":
    unittest.main()
