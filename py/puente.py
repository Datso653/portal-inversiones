"""Puente entre la pantalla "Importar" y el motor de cálculo del producto.

Corre en el navegador (Pyodide) y también con Python común, que es como se prueba. El JavaScript deja
en /entrada lo que subió la persona (CSV del formato estándar, un ZIP con ellos o el Excel de un ALyC) y en /base
el mercado de la demostración (instrumentos, precios, dólar MEP y límites). Acá se arma el formato estándar,
se valida con el importador del motor y se calcula cada cartera con el mismo `calcular_cliente_detallado` que usa el producto.

Reglas de la mezcla: clientes, tenencias iniciales y movimientos salen de lo que subió la persona;
instrumentos, precios y MEP salen de lo que subió o, si faltan, de la base. Nada de esto sale del navegador.
"""

from __future__ import annotations

import io
import json
import re
import unicodedata
import zipfile
from dataclasses import dataclass, field
from pathlib import Path

from motor import VERSION, Opciones, calcular_cliente_detallado, importar_tablas
from motor.estado_de_cuenta import movimientos_desde_hoja, tenencias_desde_hoja
from motor.eventos import eventos_del_cliente
from motor.impositivo import resumen_impositivo
from motor.importar import ARCHIVOS, ErrorImport, leer_csv
from motor.modelo import ErrorDeCalculo
from motor.xlsx_simple import leer_xlsx
from motor.detalle_resultados import leer_planilla

DE_MERCADO = ("instrumentos", "precios", "mep")
ALIAS_DE_ARCHIVOS = {"tenencias": "tenencias_iniciales", "tenencia_inicial": "tenencias_iniciales"}
COLUMNAS_DE_CLIENTE = ("comitente", "nro de comitente", "cuenta", "cliente")
PERFIL_POR_DEFECTO = "moderado"


# ---------------------------------------------------------------------------------------------
# Problemas propios del puente (los del motor traen su propio texto)
# ---------------------------------------------------------------------------------------------

def problema(codigo: str, es: str, en: str, archivo: str = "", severidad: str = "error") -> ErrorImport:
    return ErrorImport(codigo, archivo, None, es, en, severidad)


# ---------------------------------------------------------------------------------------------
# Leer lo que subió la persona
# ---------------------------------------------------------------------------------------------

@dataclass
class Entradas:
    csv: dict[str, str] = field(default_factory=dict)            # archivo estándar -> texto
    limites: dict | None = None                                  # perfiles_limites.json, si lo subió
    excel: list[tuple[str, bytes]] = field(default_factory=list)  # (nombre, contenido)
    leidos: list[str] = field(default_factory=list)
    avisos: list[ErrorImport] = field(default_factory=list)
    errores: list[ErrorImport] = field(default_factory=list)


def sin_tildes(texto: str) -> str:
    return unicodedata.normalize("NFD", texto).encode("ascii", "ignore").decode()


def clave_de(nombre: str) -> str:
    """'Movimientos 2026.CSV' -> 'movimientos_2026'."""
    return re.sub(r"[^a-z0-9]+", "_", sin_tildes(Path(nombre).stem.lower())).strip("_")


def archivo_estandar(nombre: str) -> str | None:
    """A cuál de los seis archivos del formato corresponde un CSV (por su nombre), o None."""
    clave = clave_de(nombre)
    candidatos = sorted((*ARCHIVOS, *ALIAS_DE_ARCHIVOS), key=len, reverse=True)
    for candidato in candidatos:
        if clave == candidato or clave.startswith(candidato + "_"):
            return ALIAS_DE_ARCHIVOS.get(candidato, candidato)
    return None


def decodificar(contenido: bytes) -> str:
    """UTF-8 (con o sin BOM); si no, Windows-1252, que es lo que guarda Excel en muchas PC argentinas."""
    try:
        return contenido.decode("utf-8-sig")
    except UnicodeDecodeError:
        return contenido.decode("cp1252", errors="replace")


def incorporar(entradas: Entradas, nombre: str, contenido: bytes, dentro_de_zip: bool = False) -> None:
    """Clasifica un archivo por su extensión y su nombre y lo suma a las entradas."""
    nombre = Path(nombre).name
    extension = Path(nombre).suffix.lower()
    if extension == ".zip":
        return desempaquetar(entradas, nombre, contenido, dentro_de_zip)
    if extension == ".xlsx":
        entradas.excel.append((nombre, contenido))
    elif extension == ".csv":
        return incorporar_csv(entradas, nombre, contenido)
    elif extension == ".json" and clave_de(nombre) == "perfiles_limites":
        return incorporar_limites(entradas, nombre, contenido)
    elif extension == ".json" and clave_de(nombre) == "benchmarks_config":
        return None  # viene en el zip de ejemplo; el cálculo de la cartera no lo usa
    else:
        entradas.avisos.append(problema(
            "ARCHIVO_NO_RECONOCIDO", f"{nombre}: no sé qué es este archivo y lo ignoré (acepto .csv, .xlsx y .zip).",
            f"{nombre}: I don't know what this file is and ignored it (I accept .csv, .xlsx and .zip).", nombre, "aviso"))
        return None
    entradas.leidos.append(nombre)
    return None


def incorporar_csv(entradas: Entradas, nombre: str, contenido: bytes) -> None:
    archivo = archivo_estandar(nombre)
    if archivo is None:
        entradas.avisos.append(problema(
            "ARCHIVO_NO_RECONOCIDO",
            f"{nombre}: no sé a cuál archivo del formato corresponde. Renombralo como clientes.csv, tenencias_iniciales.csv, "
            "movimientos.csv, instrumentos.csv, precios.csv o mep.csv.",
            f"{nombre}: I can't tell which file of the format it is. Rename it clientes.csv, tenencias_iniciales.csv, "
            "movimientos.csv, instrumentos.csv, precios.csv or mep.csv.", nombre, "aviso"))
        return
    if archivo in entradas.csv:
        entradas.errores.append(problema(
            "ARCHIVO_REPETIDO", f"{nombre}: ya subiste otro archivo que hace de {archivo}.csv. Dejá uno solo.",
            f"{nombre}: you already uploaded another file for {archivo}.csv. Keep just one.", nombre))
        return
    entradas.csv[archivo] = decodificar(contenido)
    entradas.leidos.append(nombre)


def incorporar_limites(entradas: Entradas, nombre: str, contenido: bytes) -> None:
    try:
        entradas.limites = json.loads(decodificar(contenido))
        entradas.leidos.append(nombre)
    except ValueError:
        entradas.errores.append(problema(
            "LIMITES_ILEGIBLES", f"{nombre}: no se pudo leer como JSON.", f"{nombre}: could not be read as JSON.", nombre))


def desempaquetar(entradas: Entradas, nombre: str, contenido: bytes, anidado: bool) -> None:
    if anidado:
        entradas.avisos.append(problema(
            "ZIP_ANIDADO", f"{nombre}: un ZIP dentro de otro ZIP no se abre.", f"{nombre}: a ZIP inside another ZIP is not opened.",
            nombre, "aviso"))
        return
    try:
        with zipfile.ZipFile(io.BytesIO(contenido)) as z:
            miembros = [i for i in z.infolist() if not i.is_dir() and not Path(i.filename).name.startswith((".", "~"))
                        and "__MACOSX" not in i.filename]
            for info in miembros:
                incorporar(entradas, info.filename, z.read(info), dentro_de_zip=True)
    except zipfile.BadZipFile:
        entradas.errores.append(problema(
            "ZIP_ILEGIBLE", f"{nombre}: no se pudo abrir el ZIP.", f"{nombre}: the ZIP could not be opened.", nombre))
        return
    entradas.leidos.append(nombre)


def leer_entradas(carpeta: str) -> Entradas:
    entradas = Entradas()
    for ruta in sorted(Path(carpeta).glob("*")):
        if ruta.is_file():
            incorporar(entradas, ruta.name, ruta.read_bytes())
    return entradas


# ---------------------------------------------------------------------------------------------
# Base de mercado de la demostración
# ---------------------------------------------------------------------------------------------

@dataclass
class Base:
    csv: dict[str, str] = field(default_factory=dict)
    limites: dict | None = None


def leer_base(carpeta: str) -> Base:
    base = Base()
    for archivo in ARCHIVOS:
        ruta = Path(carpeta) / f"{archivo}.csv"
        if ruta.exists():
            base.csv[archivo] = decodificar(ruta.read_bytes())
    limites = Path(carpeta) / "perfiles_limites.json"
    if limites.exists():
        base.limites = json.loads(decodificar(limites.read_bytes()))
    return base


def clientes_de_la_base(base: Base) -> dict[str, dict]:
    _, filas = leer_csv(base.csv.get("clientes", ""))
    return {f["cliente_id"]: f for _, f in filas}


# ---------------------------------------------------------------------------------------------
# Excel de un ALyC: qué cliente es y desde cuándo
# ---------------------------------------------------------------------------------------------

def textos_de(hoja: list[list], primeras: int = 6) -> list[str]:
    return [c for fila in hoja[:primeras] for c in fila if isinstance(c, str)]


def detectar_cliente(hojas: dict[str, list[list]]) -> str | None:
    """El código de comitente: de la columna «Comitente» o de un título tipo «Comitente c03 - posición al …»."""
    for hoja in hojas.values():
        for k, fila in enumerate(hoja):
            for j, celda in enumerate(fila):
                if sin_tildes(str(celda or "")).strip().lower() in COLUMNAS_DE_CLIENTE:
                    valores = [f[j] for f in hoja[k + 1:] if j < len(f) and f[j] not in (None, "")]
                    if valores:
                        return str(valores[0]).strip()
        for texto in textos_de(hoja):
            m = re.search(r"comitente\s+([A-Za-z0-9_-]+)", sin_tildes(texto), re.I)
            if m:
                return m.group(1)
    return None


def detectar_inicio(hojas: dict[str, list[list]]) -> str | None:
    """La fecha de la posición inicial, si el título de la hoja Tenencias la dice."""
    for texto in textos_de(hojas.get("Tenencias", [])):
        m = re.search(r"(\d{4})-(\d{2})-(\d{2})", texto)
        if m:
            return m.group(0)
        m = re.search(r"(\d{1,2})/(\d{1,2})/(\d{4})", texto)
        if m:
            return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}"
    return None


def tablas_de_un_excel(nombre: str, contenido: bytes, plan_excel: dict, base_clientes: dict, fecha_base: str,
                       acumulado: dict, errores: list[ErrorImport]) -> None:
    """Traduce un Excel al formato estándar y lo suma a `acumulado` ({'clientes': [...], 'movimientos': [...], ...})."""
    try:
        hojas = leer_xlsx(io.BytesIO(contenido))
    except (zipfile.BadZipFile, KeyError, ValueError) as error:
        errores.append(problema("EXCEL_ILEGIBLE", f"{nombre}: no se pudo leer el Excel ({error}).",
                                f"{nombre}: the Excel could not be read ({error}).", nombre))
        return
    cliente_id = (plan_excel.get("cliente_id") or detectar_cliente(hojas) or "").strip()
    if not cliente_id:
        errores.append(problema(
            "EXCEL_SIN_CLIENTE", f"{nombre}: no encuentro el código de cliente (columna «Comitente»). Escribilo en el campo «Código de cliente».",
            f"{nombre}: I can't find the client code (the «Comitente» column). Type it in the «Client code» field.", nombre))
        return
    conocido = base_clientes.get(cliente_id, {})
    inicio = plan_excel.get("inicio") or detectar_inicio(hojas) or fecha_base
    acumulado["clientes"].append({
        "cliente_id": cliente_id, "email": conocido.get("email", ""),
        "nombre": (plan_excel.get("nombre") or conocido.get("nombre") or f"Cliente {cliente_id}").strip(),
        "perfil": (plan_excel.get("perfil") or conocido.get("perfil") or PERFIL_POR_DEFECTO).strip().lower()})
    mov = movimientos_desde_hoja(hojas.get("Movimientos", []), cliente_id, errores)
    ten = tenencias_desde_hoja(hojas.get("Tenencias", []), cliente_id, inicio)
    if not mov[1]:
        errores.append(problema(
            "EXCEL_SIN_MOVIMIENTOS", f"{nombre}: no encuentro filas en la hoja «Movimientos» (busco una fila de encabezados con Fecha, Concepto, Importe…).",
            f"{nombre}: I can't find rows in the «Movimientos» sheet (I look for a header row with Fecha, Concepto, Importe…).", nombre))
    acumulado["movimientos"] += [f for _, f in mov[1]]
    acumulado["tenencias_iniciales"] += [f for _, f in ten[1]]


def tabla_de_filas(encabezados: list[str], filas: list[dict]) -> tuple[list[str], list[tuple[int, dict]]]:
    return encabezados, [(n, {e: str(f.get(e, "")) for e in encabezados}) for n, f in enumerate(filas, start=2)]


def tablas_desde_excel(entradas: Entradas, base: Base, plan: dict, errores: list[ErrorImport]) -> dict:
    """Junta los Excel subidos en tablas estándar; instrumentos, precios y MEP vienen de la base (o de lo subido)."""
    acumulado = {"clientes": [], "movimientos": [], "tenencias_iniciales": []}
    unico = len(entradas.excel) == 1
    fecha_base = (plan.get("fechas_demo") or [""])[0]
    for nombre, contenido in entradas.excel:
        tablas_de_un_excel(nombre, contenido, plan.get("excel", {}) if unico else {}, clientes_de_la_base(base),
                           fecha_base, acumulado, errores)
    columnas = {"clientes": ["cliente_id", "nombre", "perfil", "email"],
                "tenencias_iniciales": ["cliente_id", "fecha", "ticker", "cantidad"],
                "movimientos": ["cliente_id", "fecha", "tipo", "ticker", "cantidad", "precio", "monto", "moneda"]}
    return {a: tabla_de_filas(columnas[a], acumulado[a]) for a in columnas}


def rotular_excel(errores: list[ErrorImport], excel: list[tuple[str, bytes]]) -> list[ErrorImport]:
    """Los mensajes del importador hablan de «movimientos.csv»; para un Excel dicen de dónde viene la fila."""
    donde = excel[0][0] if len(excel) == 1 else "Excel"
    cambios = (("movimientos.csv", f"{donde} (hoja Movimientos)"), ("tenencias_iniciales.csv", f"{donde} (hoja Tenencias)"))

    def reescribir(texto: str) -> str:
        for viejo, nuevo in cambios:
            texto = texto.replace(viejo, nuevo)
        return texto
    return [ErrorImport(e.codigo, e.archivo, e.fila, reescribir(e.es), reescribir(e.en), e.severidad) for e in errores]


# ---------------------------------------------------------------------------------------------
# Armar las tablas, validar y calcular
# ---------------------------------------------------------------------------------------------

def tablas_estandar(entradas: Entradas, base: Base) -> dict:
    tablas = {}
    for archivo in ARCHIVOS:
        texto = entradas.csv.get(archivo)
        if texto is None and archivo in DE_MERCADO:
            texto = base.csv.get(archivo)
        if texto is not None:
            tabla = leer_csv(texto)
            if tabla[0]:
                tablas[archivo] = tabla
    return tablas


def completar_con_la_base(tablas: dict, base: Base) -> dict:
    """En el flujo de Excel, el mercado (instrumentos, precios, MEP) sale de la base."""
    for archivo in DE_MERCADO:
        if archivo not in tablas and archivo in base.csv:
            tablas[archivo] = leer_csv(base.csv[archivo])
    return tablas


def cobros_e_impuestos(entrada, mercado, resultado: dict, grilla: list[str]) -> tuple[list[dict], dict | None, list[ErrorImport]]:
    """Cobros del año y resumen para el contador, con los mismos módulos del motor que usa el producto.
    En una importación los cobros son los que informa el ALyC (movimientos renta, amortizacion y dividendo)."""
    inicio, fin = grilla[0], grilla[-1]
    eventos = eventos_del_cliente(entrada, mercado, [], inicio, fin, inicio)
    try:
        impositivo = resumen_impositivo(entrada, mercado, eventos, resultado["tenencias"], int(fin[:4]), fin, inicio)
    except (ErrorDeCalculo, KeyError, ValueError) as error:
        return eventos, None, [problema("SIN_RESUMEN_IMPOSITIVO", f"No se pudo armar el resumen para el contador: {error}.",
                                        f"The accountant's summary could not be built: {error}.", "movimientos", "aviso")]
    return eventos, impositivo, []


def revisar_grilla(mercado, fechas_demo: list[str]) -> ErrorImport | None:
    """La demostración grafica sobre su grilla semanal: un mep.csv con otras fechas no se podría comparar con los benchmarks."""
    grilla = mercado.grilla_por_defecto()
    if not fechas_demo or grilla == fechas_demo:
        return None
    return problema(
        "GRILLA_DISTINTA",
        f"mep.csv tiene {len(grilla)} fechas ({grilla[0]} a {grilla[-1]}) y la demostración valúa en {len(fechas_demo)} viernes "
        f"({fechas_demo[0]} a {fechas_demo[-1]}). Usá esas fechas o no subas mep.csv ni precios.csv: se usa el mercado de la demostración.",
        f"mep.csv has {len(grilla)} dates ({grilla[0]} to {grilla[-1]}) and the demo values on {len(fechas_demo)} Fridays "
        f"({fechas_demo[0]} to {fechas_demo[-1]}). Use those dates, or leave mep.csv and precios.csv out: the demo market is used.",
        "mep.csv")


def calcular_carteras(imp, fechas_demo: list[str]) -> tuple[list[dict], list[ErrorImport], list[ErrorImport]]:
    """(carteras, errores, avisos) de cada cliente importado."""
    mercado = imp.mercado()
    error_grilla = revisar_grilla(mercado, fechas_demo)
    if error_grilla:
        return [], [error_grilla], []
    opciones = Opciones(mercado, limites_por_perfil=imp.limites_por_perfil)
    carteras, errores, avisos = [], [], []
    for entrada in imp.entradas():
        try:
            resultado, av = calcular_cliente_detallado(entrada, opciones)
        except ErrorDeCalculo as error:
            errores.append(problema("SIN_PRECIO", f"Cliente {entrada.cliente.cliente_id}: {error.es}",
                                    f"Client {entrada.cliente.cliente_id}: {error.en}"))
            continue
        resultado["eventos"], impositivo, avisos_impositivo = cobros_e_impuestos(entrada, mercado, resultado, mercado.grilla_por_defecto())
        if impositivo:
            resultado["impositivo"] = impositivo
        carteras.append(resultado)
        avisos += avisos_impositivo + [problema(a["codigo"].upper(), a["es"], a["en"], "movimientos", "aviso") for a in av]
    return carteras, errores, avisos


def como_dicts(problemas: list[ErrorImport]) -> list[dict]:
    return [p.como_dict() for p in problemas]


def importar_y_calcular(entradas: Entradas, base: Base, plan: dict) -> dict:
    errores, avisos = list(entradas.errores), list(entradas.avisos)
    hay_estandar = bool(entradas.csv.keys() & {"clientes", "movimientos", "tenencias_iniciales"})
    if entradas.excel and hay_estandar:
        errores.append(problema(
            "FORMATOS_MEZCLADOS", "Subiste un Excel y también archivos del formato estándar. Subí una cosa o la otra.",
            "You uploaded an Excel and also standard-format files. Upload one or the other."))
    elif not entradas.excel and not entradas.csv:
        errores.append(problema(
            "SIN_ARCHIVOS", "No hay nada para importar: subí el Excel de tu ALyC, un ZIP o los CSV del formato estándar.",
            "There is nothing to import: upload your broker's Excel, a ZIP or the standard-format CSVs."))
    if errores:
        return {"ok": False, "errores": como_dicts(errores), "avisos": como_dicts(avisos), "carteras": []}

    modo = "excel" if entradas.excel else "estandar"
    previos: list[ErrorImport] = []
    if modo == "excel":
        tablas = completar_con_la_base(tablas_desde_excel(entradas, base, plan, previos), base)
    else:
        tablas = tablas_estandar(entradas, base)
    if previos and any(p.severidad == "error" for p in previos):
        return {"ok": False, "modo": modo, "errores": como_dicts(previos), "avisos": como_dicts(avisos), "carteras": []}

    imp = importar_tablas(tablas, entradas.limites or base.limites)
    problemas = rotular_excel(previos + imp.errores, entradas.excel) if modo == "excel" else imp.errores
    avisos += imp.avisos
    carteras: list[dict] = []
    if not problemas:
        carteras, errores_calculo, avisos_calculo = calcular_carteras(imp, plan.get("fechas_demo") or [])
        problemas += errores_calculo
        avisos += avisos_calculo
    return {"ok": not problemas and bool(carteras), "modo": modo, "version_motor": VERSION, "leidos": entradas.leidos,
            "errores": como_dicts(problemas), "avisos": como_dicts(avisos), "carteras": carteras}


def calcular(plan_json: str) -> str:
    """Punto de entrada desde JavaScript. `plan`: idioma, fechas_demo, excel{cliente_id,nombre,perfil,inicio} y,
    solo para pruebas, carpeta_entrada / carpeta_base. Devuelve un JSON con errores (en es y en), avisos y carteras."""
    plan = json.loads(plan_json)
    entradas = leer_entradas(plan.get("carpeta_entrada", "/entrada"))
    base = leer_base(plan.get("carpeta_base", "/base"))
    return json.dumps(importar_y_calcular(entradas, base, plan), ensure_ascii=False)


def detalle(plan_json: str) -> str:
    """Detalle de resultados desde la planilla del asesor. `plan`: archivo (ruta en /entrada) y ajustes
    {"AAAA-MM": monto en pesos} para anotar un ingreso (o egreso, negativo) que faltaba. Nada sale del navegador."""
    plan = json.loads(plan_json)
    try:
        informe = leer_planilla(plan["archivo"], {k: float(v) for k, v in (plan.get("ajustes") or {}).items()})
    except (zipfile.BadZipFile, KeyError, ValueError, TypeError) as error:
        return json.dumps({"ok": False, "error": "ilegible", "detalle": str(error)[:200]}, ensure_ascii=False)
    if not informe["anios"]:
        return json.dumps({"ok": False, "error": "formato"}, ensure_ascii=False)
    return json.dumps({"ok": True, "version_motor": VERSION, **informe}, ensure_ascii=False)
