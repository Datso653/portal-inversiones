# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/importar.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Importador del formato estándar (ver formato_export/FORMATO.md).

Lee los seis CSV, valida cada fila y devuelve TODOS los problemas juntos (no se frena en el primero),
con mensajes en español y en inglés que dicen archivo, fila y qué hacer. Valida:
  columnas, tipos de dato, fechas, valores permitidos, duplicados, tickers y clientes desconocidos,
  moneda coherente con el instrumento, campos obligatorios según el tipo de movimiento,
  precios disponibles y saldos negativos (efectivo o posiciones) al recorrer los movimientos.
Solo usa la biblioteca estándar: corre igual en el servidor, en GitHub Actions y en el navegador (Pyodide).
"""

from __future__ import annotations

import csv
import io
import json
import re
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

from .datos_mercado import DatosMercado
from .mensajes import texto
from .modelo import (CLASES, CON_SIGNO, MONEDAS, SERIES_DE_REFERENCIA, SINONIMOS_DE_TIPO, TIPOS_INSTRUMENTO, TIPOS_MOVIMIENTO, Cliente,
                     EntradaCliente, ErrorDeCalculo, Instrumento, Movimiento, Tenencia)
from .precios import Mep, TablaPrecios

ARCHIVOS = ("clientes", "instrumentos", "tenencias_iniciales", "movimientos", "precios", "mep")
OPCIONALES = frozenset({"tenencias_iniciales"})


# ---------------------------------------------------------------------------------------------
# Errores
# ---------------------------------------------------------------------------------------------

@dataclass(frozen=True)
class ErrorImport:
    codigo: str
    archivo: str
    fila: int | None
    es: str
    en: str
    severidad: str = "error"                  # "error" impide calcular; "aviso" solo informa

    def mensaje(self, idioma: str = "es") -> str:
        return self.en if idioma == "en" else self.es

    def como_dict(self) -> dict:
        return {"codigo": self.codigo, "archivo": self.archivo, "fila": self.fila, "es": self.es, "en": self.en,
                "severidad": self.severidad}


def _nuevo(codigo: str, archivo: str, fila: int | None, severidad: str = "error", **datos) -> ErrorImport:
    datos = {"archivo": archivo + ".csv", "fila": fila, **datos}
    return ErrorImport(codigo, archivo, fila, texto(codigo, "es", **datos), texto(codigo, "en", **datos), severidad)


# ---------------------------------------------------------------------------------------------
# Leer CSV
# ---------------------------------------------------------------------------------------------

Tabla = tuple[list[str], list[tuple[int, dict[str, str]]]]       # (encabezados, [(nº de fila, valores)])


def leer_csv(contenido: str) -> Tabla:
    """Lee un CSV con coma o punto y coma, con o sin BOM. Las filas vacías se saltean."""
    limpio = contenido.lstrip("﻿")
    primera = limpio.split("\n", 1)[0]
    delimitador = ";" if primera.count(";") > primera.count(",") else ","
    lector = csv.reader(io.StringIO(limpio), delimiter=delimitador)
    filas = list(lector)
    if not filas:
        return [], []
    encabezados = [h.strip().lower() for h in filas[0]]
    datos = []
    for n, celdas in enumerate(filas[1:], start=2):
        if not any(c.strip() for c in celdas):
            continue
        datos.append((n, {h: (celdas[i].strip() if i < len(celdas) else "") for i, h in enumerate(encabezados)}))
    return encabezados, datos


# ---------------------------------------------------------------------------------------------
# Parsers de celdas: cada uno devuelve (valor, None) o (None, (codigo, datos_extra))
# ---------------------------------------------------------------------------------------------

_FECHA = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_TICKER = re.compile(r"^[A-Za-z0-9._\-]+$")


def _p_texto(v):
    return v, None


def _p_fecha(v):
    try:
        if _FECHA.match(v):
            return date.fromisoformat(v).isoformat(), None
    except ValueError:
        pass
    return None, ("FECHA_INVALIDA", {})


def _p_ticker(v):
    return (v.upper(), None) if _TICKER.match(v) else (None, ("TICKER_INVALIDO", {}))


def _numero(v: str):
    try:
        return float(v), None
    except ValueError:
        return None, ("NUMERO_INVALIDO", {})


def _p_numero_libre(v):
    return _numero(v)


def _p_numero_no_negativo(v):
    n, e = _numero(v)
    return (n, e) if e or n >= 0 else (None, ("NUMERO_NEGATIVO", {}))


def _p_numero_positivo(v):
    n, e = _numero(v)
    return (n, e) if e or n > 0 else (None, ("NUMERO_NO_POSITIVO", {}))


def _p_opciones(permitidas):
    canonicas = {p.lower(): p for p in permitidas}

    def parser(v):
        valor = canonicas.get(v.lower())
        return (valor, None) if valor else (None, ("VALOR_NO_PERMITIDO", {"permitidos": ", ".join(permitidas)}))
    return parser


# Cada archivo: lista de (columna, parser, obligatoria)
ESPECIFICACION = {
    "clientes": [("cliente_id", _p_texto, True), ("nombre", _p_texto, True), ("perfil", _p_texto, True),
                 ("email", _p_texto, False)],
    "instrumentos": [("ticker", _p_ticker, True), ("nombre", _p_texto, True),
                     ("clase", _p_opciones(CLASES), True), ("moneda", _p_opciones(MONEDAS), True),
                     ("tipo", _p_opciones(TIPOS_INSTRUMENTO), True), ("fuente_precio", _p_texto, False)],
    "tenencias_iniciales": [("cliente_id", _p_texto, True), ("fecha", _p_fecha, True), ("ticker", _p_ticker, True),
                            ("cantidad", _p_numero_libre, True)],
    "movimientos": [("cliente_id", _p_texto, True), ("fecha", _p_fecha, True),
                    ("tipo", _p_opciones(TIPOS_MOVIMIENTO), True), ("ticker", _p_ticker, False),
                    ("cantidad", _p_numero_positivo, False), ("precio", _p_numero_positivo, False),
                    ("monto", _p_numero_libre, False), ("moneda", _p_opciones(MONEDAS), False)],
    "precios": [("fecha", _p_fecha, True), ("ticker", _p_ticker, True), ("precio", _p_numero_positivo, True),
                ("moneda", _p_opciones(MONEDAS), False)],
    "mep": [("fecha", _p_fecha, True), ("mep", _p_numero_positivo, True)],
}

# Qué necesita cada tipo de movimiento además de cliente, fecha y tipo.
REQUISITOS = {
    "aporte": ("monto", "moneda"), "retiro": ("monto", "moneda"),
    "compra": ("ticker", "cantidad", "precio"), "venta": ("ticker", "cantidad", "precio"),
    "renta": ("ticker", "monto"), "dividendo": ("ticker", "monto"), "amortizacion": ("ticker", "monto"),
    "comision": ("monto", "moneda"), "ajuste_futuro": ("ticker", "monto"),
    "resultado_futuros": ("ticker", "monto"), "caucion": ("monto", "moneda"),
    "transferencia_interna": ("monto", "moneda"),
}


# ---------------------------------------------------------------------------------------------
# Validar un archivo
# ---------------------------------------------------------------------------------------------

def _columnas_faltantes(archivo: str, encabezados: list[str], errores: list[ErrorImport]) -> None:
    for columna, _, obligatoria in ESPECIFICACION[archivo]:
        if obligatoria and columna not in encabezados:
            errores.append(_nuevo("COLUMNA_FALTANTE", archivo, None, columna=columna))


def _leer_fila(archivo: str, nro: int, crudo: dict[str, str], errores: list[ErrorImport]) -> dict | None:
    """Convierte una fila de texto a valores tipados; None si algo está mal (el error queda registrado)."""
    valores, bien = {}, True
    for columna, parser, obligatoria in ESPECIFICACION[archivo]:
        celda = crudo.get(columna, "")
        if celda == "":
            valores[columna] = None
            if obligatoria:
                errores.append(_nuevo("CAMPO_VACIO", archivo, nro, columna=columna))
                bien = False
            continue
        valor, problema = parser(celda)
        if problema:
            codigo, extra = problema
            errores.append(_nuevo(codigo, archivo, nro, columna=columna, valor=celda, **extra))
            bien = False
        valores[columna] = valor
    return {**valores, "_fila": nro} if bien else None


def _cargar_archivo(archivo: str, tabla: Tabla, errores: list[ErrorImport]) -> list[dict]:
    encabezados, filas = tabla
    _columnas_faltantes(archivo, encabezados, errores)
    if any(e.codigo == "COLUMNA_FALTANTE" and e.archivo == archivo for e in errores):
        return []
    leidas = [_leer_fila(archivo, nro, crudo, errores) for nro, crudo in filas]
    return [f for f in leidas if f is not None]


def _marcar_duplicados(archivo: str, filas: list[dict], clave, errores: list[ErrorImport]) -> list[dict]:
    vistas: dict = {}
    unicas = []
    for f in filas:
        k = clave(f)
        if k in vistas:
            errores.append(_nuevo("DUPLICADO", archivo, f["_fila"], primera=vistas[k]))
        else:
            vistas[k] = f["_fila"]
            unicas.append(f)
    return unicas


# ---------------------------------------------------------------------------------------------
# Reglas entre archivos
# ---------------------------------------------------------------------------------------------

def _validar_movimiento(f: dict, instrumentos: dict[str, Instrumento], errores: list[ErrorImport]) -> bool:
    bien = True
    for columna in REQUISITOS[f["tipo"]]:
        if f[columna] is None:
            errores.append(_nuevo("FALTA_PARA_TIPO", "movimientos", f["_fila"], tipo=f["tipo"], columna=columna))
            bien = False
    if f["monto"] is not None and f["monto"] < 0 and f["tipo"] not in CON_SIGNO:
        errores.append(_nuevo("NUMERO_NEGATIVO", "movimientos", f["_fila"], columna="monto", valor=f["monto"]))
        bien = False
    instrumento = instrumentos.get(f["ticker"]) if f["ticker"] else None
    if f["ticker"] and instrumento is None:
        errores.append(_nuevo("TICKER_DESCONOCIDO", "movimientos", f["_fila"], valor=f["ticker"]))
        bien = False
    elif instrumento and f["moneda"] and f["moneda"] != instrumento.moneda:
        errores.append(_nuevo("MONEDA_DISTINTA", "movimientos", f["_fila"], moneda=f["moneda"],
                              ticker=f["ticker"], esperada=instrumento.moneda))
        bien = False
    return bien


def _movimiento(f: dict) -> Movimiento:
    return Movimiento(f["cliente_id"], f["fecha"], SINONIMOS_DE_TIPO.get(f["tipo"], f["tipo"]), f["ticker"], f["cantidad"], f["precio"], f["monto"],
                      f["moneda"], f["_fila"])


def _con_cliente_conocido(archivo: str, filas: list[dict], ids: set[str], errores: list[ErrorImport]) -> list[dict]:
    buenas = []
    for f in filas:
        if f["cliente_id"] in ids:
            buenas.append(f)
        else:
            errores.append(_nuevo("CLIENTE_DESCONOCIDO", archivo, f["_fila"], valor=f["cliente_id"]))
    return buenas


# ---------------------------------------------------------------------------------------------
# Resultado de importar
# ---------------------------------------------------------------------------------------------

@dataclass
class Importacion:
    clientes: list[Cliente] = field(default_factory=list)
    instrumentos: dict[str, Instrumento] = field(default_factory=dict)
    tenencias: list[Tenencia] = field(default_factory=list)
    movimientos: list[Movimiento] = field(default_factory=list)
    precios: TablaPrecios = field(default_factory=TablaPrecios)
    mep: Mep = field(default_factory=Mep)
    errores: list[ErrorImport] = field(default_factory=list)
    avisos: list[ErrorImport] = field(default_factory=list)
    limites_por_perfil: dict = field(default_factory=dict)

    @property
    def ok(self) -> bool:
        return not self.errores

    def mensajes(self, idioma: str = "es") -> list[str]:
        return [e.mensaje(idioma) for e in self.errores + self.avisos]

    def mercado(self) -> DatosMercado:
        return DatosMercado(self.instrumentos, self.precios, self.mep)

    def entradas(self) -> list[EntradaCliente]:
        return [EntradaCliente(c, [t for t in self.tenencias if t.cliente_id == c.cliente_id],
                               [m for m in self.movimientos if m.cliente_id == c.cliente_id]) for c in self.clientes]


def _cargar_todo(tablas: dict[str, Tabla], imp: Importacion) -> None:
    """Lee y valida cada archivo y cruza las referencias. Llena `imp` y deja los problemas en imp.errores."""
    errores = imp.errores
    crudo = {a: _cargar_archivo(a, tablas[a], errores) for a in ARCHIVOS if a in tablas}
    clientes = _marcar_duplicados("clientes", crudo.get("clientes", []), lambda f: f["cliente_id"], errores)
    instr = _marcar_duplicados("instrumentos", crudo.get("instrumentos", []), lambda f: f["ticker"], errores)
    imp.clientes = [Cliente(f["cliente_id"], f["nombre"], f["perfil"], f["email"] or "") for f in clientes]
    imp.instrumentos = {f["ticker"]: Instrumento(f["ticker"], f["nombre"], f["clase"], f["moneda"], f["tipo"],
                                                 f["fuente_precio"] or "") for f in instr}
    ids = {c.cliente_id for c in imp.clientes}

    tenencias = _marcar_duplicados("tenencias_iniciales", crudo.get("tenencias_iniciales", []),
                                   lambda f: (f["cliente_id"], f["fecha"], f["ticker"]), errores)
    for f in _con_cliente_conocido("tenencias_iniciales", tenencias, ids, errores):
        if f["ticker"] in imp.instrumentos:
            imp.tenencias.append(Tenencia(f["cliente_id"], f["fecha"], f["ticker"], f["cantidad"]))
        else:
            errores.append(_nuevo("TICKER_DESCONOCIDO", "tenencias_iniciales", f["_fila"], valor=f["ticker"]))

    for f in _con_cliente_conocido("movimientos", crudo.get("movimientos", []), ids, errores):
        if _validar_movimiento(f, imp.instrumentos, errores):
            imp.movimientos.append(_movimiento(f))

    _cargar_mercado(crudo, imp)


def _cargar_mercado(crudo: dict[str, list[dict]], imp: Importacion) -> None:
    precios = _marcar_duplicados("precios", crudo.get("precios", []), lambda f: (f["fecha"], f["ticker"]), imp.errores)
    for f in precios:
        imp.precios.agregar(f["ticker"], f["fecha"], f["precio"])
    for ticker in imp.precios.tickers():
        if ticker not in imp.instrumentos and ticker not in SERIES_DE_REFERENCIA:
            imp.avisos.append(_nuevo("PRECIO_SIN_INSTRUMENTO", "precios", None, "aviso", ticker=ticker))
    mep = _marcar_duplicados("mep", crudo.get("mep", []), lambda f: f["fecha"], imp.errores)
    imp.mep = Mep((f["fecha"], f["mep"]) for f in mep)
    if not len(imp.mep) and "mep" in crudo and not any(e.archivo == "mep" for e in imp.errores):
        imp.errores.append(_nuevo("SIN_MEP", "mep", None))


def _verificar_con_calculo(imp: Importacion) -> None:
    """Recorre cada cliente con el motor: detecta precios que faltan y saldos negativos."""
    from .cliente import Opciones, calcular_cliente_detallado     # import tardío: cliente usa este módulo de tipos
    opciones = Opciones(imp.mercado())
    for entrada in imp.entradas():
        cid = entrada.cliente.cliente_id
        try:
            _, avisos = calcular_cliente_detallado(entrada, opciones)
        except ErrorDeCalculo as err:
            imp.errores.append(ErrorImport("SIN_PRECIO", "precios", None, f"Cliente {cid}: {err.es}",
                                           f"Client {cid}: {err.en}"))
            continue
        for a in avisos:
            if a["codigo"] == "saldo_negativo":
                imp.errores.append(ErrorImport("SALDO_NEGATIVO", "movimientos", None,
                                               f"Cliente {cid}: {a['es']}", f"Client {cid}: {a['en']}"))
            else:
                imp.avisos.append(ErrorImport(a["codigo"].upper(), "movimientos", None, a["es"], a["en"], "aviso"))


def _avisar_perfiles_sin_limites(imp: Importacion) -> None:
    if not imp.limites_por_perfil:
        return
    for c in imp.clientes:
        if c.perfil not in imp.limites_por_perfil:
            imp.avisos.append(_nuevo("PERFIL_SIN_LIMITES", "clientes", None, "aviso", perfil=c.perfil, cliente=c.cliente_id))


# ---------------------------------------------------------------------------------------------
# Puertas de entrada
# ---------------------------------------------------------------------------------------------

def importar_tablas(tablas: dict[str, Tabla], limites_por_perfil: dict | None = None) -> Importacion:
    """Núcleo: recibe las tablas ya leídas ({'clientes': (encabezados, filas), ...})."""
    imp = Importacion(limites_por_perfil=limites_por_perfil or {})
    for archivo in ARCHIVOS:
        if archivo not in tablas and archivo not in OPCIONALES:
            imp.errores.append(_nuevo("ARCHIVO_FALTANTE", archivo, None))
    _cargar_todo(tablas, imp)
    if imp.ok:
        _verificar_con_calculo(imp)
    _avisar_perfiles_sin_limites(imp)
    return imp


def importar_textos(textos: dict[str, str], limites_por_perfil: dict | None = None) -> Importacion:
    """textos: {'clientes': contenido del CSV, ...}. Es lo que se usa en el navegador (Pyodide) o con archivos subidos."""
    tablas = {}
    for archivo, contenido in textos.items():
        tabla = leer_csv(contenido)
        if not tabla[0]:
            continue                                     # archivo vacío: se informa como faltante
        tablas[archivo] = tabla
    return importar_tablas(tablas, limites_por_perfil)


def leer_tablas_de_carpeta(ruta: str | Path) -> dict[str, Tabla]:
    """Lee los CSV de una carpeta como tablas (los que no existen o están vacíos no aparecen)."""
    ruta = Path(ruta)
    tablas = {}
    for archivo in ARCHIVOS:
        if (ruta / f"{archivo}.csv").exists():
            tabla = leer_csv((ruta / f"{archivo}.csv").read_text(encoding="utf-8"))
            if tabla[0]:
                tablas[archivo] = tabla
    return tablas


def leer_limites_de_carpeta(ruta: str | Path) -> dict | None:
    archivo = Path(ruta) / "perfiles_limites.json"
    return json.loads(archivo.read_text(encoding="utf-8")) if archivo.exists() else None


def importar_carpeta(ruta: str | Path) -> Importacion:
    """Lee los CSV de una carpeta (y perfiles_limites.json si está)."""
    return importar_tablas(leer_tablas_de_carpeta(ruta), leer_limites_de_carpeta(ruta))
