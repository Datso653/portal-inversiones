# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/detalle_resultados.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Detalle de resultados mes a mes: el informe que el asesor hoy arma a mano en Excel para cada cartera.

Replica la cuenta de la planilla «Detalle de Resultados»: por mes, tenencia inicial, ingresos, egresos y
tenencia final que informa el ALyC. El rendimiento del mes descuenta ingresos y egresos:

    rendimiento del mes = (final − ingresos + egresos) / inicial − 1

y el del año encadena los meses. En dólares, la planilla pasa la tenencia inicial con el tipo de cambio del
comienzo del mes y los ingresos, egresos y la tenencia final con el del cierre; acá se hace igual.

Además revisa lo que la planilla no ve sola:
  - meses con un salto que ningún movimiento explica (suele ser una transferencia de títulos sin anotar);
  - celdas de la planilla que no dan lo que dicen: un rendimiento que mira otro mes, un «YTD» o un total
    que deja meses afuera, un inicial que no es el del primer mes, rótulos de período corridos y una tabla
    en dólares donde el inicial de un mes no coincide con el final del anterior.
La detección es por valores (no lee fórmulas): sirve para cualquier planilla con este formato.

Solo biblioteca estándar: corre también en el navegador (Pyodide). Los textos los pone la pantalla:
acá salen códigos y números.
"""

from __future__ import annotations

import math
import unicodedata
from dataclasses import dataclass
from datetime import date, timedelta
from statistics import median

from .xlsx_simple import leer_xlsx

UMBRAL_SALTO = 0.15       # un mes que se mueve más que esto en pesos y en dólares se marca para revisar
TOLERANCIA = 1e-4         # diferencia relativa a partir de la cual una celda de la planilla «no da»
ESCALA_REND = 0.01        # con rendimientos, diferencias de menos de 0,0001 puntos son redondeo
ORIGEN_EXCEL = date(1899, 12, 30)


# ---------------------------------------------------------------------------------------------
# Cálculo
# ---------------------------------------------------------------------------------------------

@dataclass
class MesPlanilla:
    """Un mes tal como lo informa el ALyC, en pesos. Los tipos de cambio son opcionales."""
    periodo: str                     # "AAAA-MM"
    inicial: float
    ingresos: float
    egresos: float
    final: float
    tc_inicio: float | None = None   # dólar del comienzo del mes (cierre del mes anterior)
    tc_fin: float | None = None      # dólar del cierre del mes
    fecha_fin: str | None = None     # día de cierre que se usó, si no es fin de mes
    fecha_inicio: str | None = None  # día del alta, si la cuenta abrió en este mes
    twr_ars: float | None = None     # rendimiento por cuotaparte (semana a semana), si se conoce
    twr_usd: float | None = None


def _redondear(v: float | None, dec: int) -> float | None:
    return None if v is None or not math.isfinite(v) else round(v, dec)


def _montos(inicial, ingresos, egresos, final, dec):
    resultado = final - inicial - ingresos + egresos
    rend = (final - ingresos + egresos) / inicial - 1 if inicial > 0 else None
    return {"inicial": _redondear(inicial, dec), "ingresos": _redondear(ingresos, dec), "egresos": _redondear(egresos, dec),
            "final": _redondear(final, dec), "resultado": _redondear(resultado, dec), "rend": _redondear(rend, 7)}


def calcular_mes(mes: MesPlanilla, ajuste: float = 0.0) -> dict:
    """Un mes en pesos y, si hay tipo de cambio, en dólares. `ajuste` suma un ingreso (o, negativo, un egreso)
    que la planilla no tenía: típicamente una transferencia de títulos."""
    ingresos = mes.ingresos + max(ajuste, 0.0)
    egresos = mes.egresos + max(-ajuste, 0.0)
    fila = {"periodo": mes.periodo, "fecha_fin": mes.fecha_fin, "ajuste": round(ajuste),
            **({"fecha_inicio": mes.fecha_inicio} if mes.fecha_inicio else {}),
            "ars": _montos(mes.inicial, ingresos, egresos, mes.final, 0),
            "tc_inicio": mes.tc_inicio, "tc_fin": mes.tc_fin, "var_tc": None, "usd": None}
    if mes.twr_ars is not None:
        fila["ars"]["twr"] = _redondear(mes.twr_ars, 7)
    if mes.tc_inicio and mes.tc_fin:
        fila["var_tc"] = _redondear(mes.tc_fin / mes.tc_inicio - 1, 7)
        fila["usd"] = _montos(mes.inicial / mes.tc_inicio, ingresos / mes.tc_fin, egresos / mes.tc_fin,
                              mes.final / mes.tc_fin, 2)
        if mes.twr_usd is not None:
            fila["usd"]["twr"] = _redondear(mes.twr_usd, 7)
    return fila


def encadenar(rendimientos) -> float | None:
    validos = [r for r in rendimientos if r is not None]
    return math.prod(1 + r for r in validos) - 1 if validos else None


def totales(filas: list[dict], moneda: str) -> dict | None:
    """Resumen del año como el de la planilla, más el rendimiento encadenado."""
    tramo = [f[moneda] for f in filas if f[moneda]]
    if not tramo:
        return None
    dec = 0 if moneda == "ars" else 2
    inicial, final = tramo[0]["inicial"], tramo[-1]["final"]
    ingresos = sum(m["ingresos"] for m in tramo)
    egresos = sum(m["egresos"] for m in tramo)
    resultado = final - (inicial + ingresos - egresos)
    total = {"inicial": inicial, "ingresos": _redondear(ingresos, dec), "egresos": _redondear(egresos, dec), "final": final,
             "resultado": _redondear(resultado, dec),
             "rend_simple": _redondear(resultado / inicial, 7) if inicial > 0 else None,  # lo que muestra la planilla
             "rend": _redondear(encadenar(m["rend"] for m in tramo), 7)}
    if all("twr" in m for m in tramo):
        total["twr"] = _redondear(encadenar(m["twr"] for m in tramo), 7)
    return total


def avisos_de_saltos(filas: list[dict]) -> list[dict]:
    """Meses que se mueven más del umbral en las dos monedas y para el mismo lado: no lo explica el dólar,
    falta un movimiento. (En una devaluación los pesos suben y los dólares bajan: eso no es un salto.)"""
    avisos = []
    for i, f in enumerate(filas):
        r_ars = f["ars"]["rend"]
        r_usd = f["usd"]["rend"] if f["usd"] else None
        if r_ars is None or abs(r_ars) <= UMBRAL_SALTO:
            continue
        if r_usd is not None and (abs(r_usd) <= UMBRAL_SALTO or (r_usd > 0) != (r_ars > 0)):
            continue
        # Con la cuotaparte semanal (valuada con las tenencias) se sabe si el salto es de mercado: si ella
        # también lo muestra, la cartera de verdad se movió y no falta ningún movimiento.
        twr = f["ars"].get("twr")
        if twr is not None and abs(r_ars - twr) < UMBRAL_SALTO / 3:
            continue
        otros = [g["ars"]["rend"] for j, g in enumerate(filas) if j != i and g["ars"]["rend"] is not None]
        tipico = median(otros) if otros else 0.0
        sin_explicar = f["ars"]["resultado"] - tipico * f["ars"]["inicial"]
        avisos.append({"codigo": "salto", "gravedad": "revisar", "periodo": f["periodo"], "rend_ars": r_ars, "rend_usd": r_usd,
                       "tipico": round(tipico, 7), "sin_explicar": round(sin_explicar, -3),
                       "movimiento": "ingreso" if sin_explicar > 0 else "egreso"})
    return avisos


def calcular_anio(meses: list[MesPlanilla], ajustes: dict[str, float] | None = None) -> dict:
    """Un año (o el tramo que haya): filas, totales en cada moneda y avisos de saltos."""
    ajustes = ajustes or {}
    filas = [calcular_mes(m, float(ajustes.get(m.periodo, 0) or 0)) for m in meses]
    con_dolar = all(f["usd"] for f in filas)
    var_tc = None
    if con_dolar and filas:
        var_tc = _redondear(filas[-1]["tc_fin"] / filas[0]["tc_inicio"] - 1, 7)
    return {"anio": meses[0].periodo[:4] if meses else None, "meses": filas,
            "totales": {"ars": totales(filas, "ars"), "usd": totales(filas, "usd") if con_dolar else None, "var_tc": var_tc},
            "avisos": avisos_de_saltos(filas), "ajustes": {k: round(v) for k, v in ajustes.items() if v}}


# ---------------------------------------------------------------------------------------------
# Lectura de la planilla
# ---------------------------------------------------------------------------------------------

def _norm(valor) -> str:
    if not isinstance(valor, str):
        return ""
    sin = unicodedata.normalize("NFD", valor).encode("ascii", "ignore").decode()
    return " ".join(sin.lower().split())


def _fecha(serial) -> date | None:
    return ORIGEN_EXCEL + timedelta(days=int(serial)) if isinstance(serial, (int, float)) and serial > 0 else None


def _num(valor) -> float | None:
    return float(valor) if isinstance(valor, (int, float)) and not isinstance(valor, bool) else None


def _celda(filas, r, c):
    return filas[r][c] if 0 <= r < len(filas) and c is not None and 0 <= c < len(filas[r]) else None


def _columnas(fila) -> dict[str, int]:
    return {_norm(v): c for c, v in enumerate(fila) if _norm(v)}


def _buscar(columnas: dict[str, int], *nombres, prefijo: bool = False) -> int | None:
    for nombre in nombres:
        if nombre in columnas:
            return columnas[nombre]
    if prefijo:
        for clave, c in columnas.items():
            if any(clave.startswith(n) for n in nombres):
                return c
    return None


def _periodo_siguiente(d: date) -> str:
    siguiente = d + timedelta(days=1)
    return f"{siguiente.year:04d}-{siguiente.month:02d}"


@dataclass
class _Seccion:
    encabezado: int
    columnas: dict[str, int]
    filas: list[int]


def _secciones(filas) -> list[_Seccion]:
    """Tablas de movimientos: arrancan en una fila con «Periodo» y siguen mientras haya fecha de inicio."""
    secciones = []
    for r, fila in enumerate(filas):
        columnas = _columnas(fila)
        if "periodo" not in columnas:
            continue
        c_fecha = _buscar(columnas, "fecha inicio")
        datos = []
        k = r + 1
        while c_fecha is not None and _fecha(_celda(filas, k, c_fecha)):
            datos.append(k)
            k += 1
        secciones.append(_Seccion(r, columnas, datos))
    return secciones


def _rendimientos_de_la_planilla(filas, etiqueta: str) -> dict | None:
    """La fila «Pesos»/«Dólares» de rendimientos mensuales: valores por mes, el YTD de la fila y el encadenado."""
    for r, fila in enumerate(filas):
        if _norm(_celda(filas, r, 0)) != etiqueta:
            continue
        columnas = _columnas(fila)
        c_ytd = _buscar(columnas, "ytd")
        meses = [c for c, v in enumerate(fila) if c and _fecha(v)]
        if c_ytd is None or not meses:
            continue
        valores = [_num(_celda(filas, r + 1, c)) for c in meses]
        debajo = [_num(_celda(filas, k, c_ytd)) for k in range(r + 2, r + 6)]
        return {"meses": valores, "ytd": _num(_celda(filas, r + 1, c_ytd)), "encadenado": next((v for v in debajo if v is not None), None)}
    return None


def _valor_a_la_derecha(filas, rotulo: str) -> float | None:
    for r, fila in enumerate(filas):
        for c, v in enumerate(fila):
            if _norm(v) == rotulo:
                return next((_num(x) for x in fila[c + 1:c + 4] if _num(x) is not None), None)
    return None


def _resumen(filas, seccion: _Seccion) -> dict:
    """Inicial, total de ingresos y de egresos y final del recuadro «Resumen» (fila debajo del encabezado)."""
    cols = seccion.columnas
    claves = {"inicial": "inicial", "ingresos": "total ingresos", "egresos": "total egresos", "final": "final"}
    return {k: _num(_celda(filas, seccion.encabezado + 1, cols.get(n))) for k, n in claves.items()}


def leer_hoja(filas) -> dict | None:
    """Lee una hoja con el formato del detalle de resultados. None si la hoja no tiene ese formato."""
    secciones = _secciones(filas)
    pesos = next((s for s in secciones if s.filas and _buscar(s.columnas, "tenencia inicial", "t. inicial", prefijo=True) is not None), None)
    if pesos is None:
        return None
    cp = pesos.columnas
    c_fecha = _buscar(cp, "fecha inicio")
    c_ini = _buscar(cp, "tenencia inicial", "t. inicial", prefijo=True)
    c_ing, c_egr = _buscar(cp, "ingresos"), _buscar(cp, "egresos")
    c_fin = _buscar(cp, "tenencia final", "tv", prefijo=True)
    c_per = _buscar(cp, "periodo")
    meses, rotulos = [], []
    for r in pesos.filas:
        inicio = _fecha(_celda(filas, r, c_fecha))
        meses.append(MesPlanilla(periodo=_periodo_siguiente(inicio), inicial=_num(_celda(filas, r, c_ini)) or 0.0,
                                 ingresos=_num(_celda(filas, r, c_ing)) or 0.0, egresos=_num(_celda(filas, r, c_egr)) or 0.0,
                                 final=_num(_celda(filas, r, c_fin)) or 0.0))
        rotulo = _fecha(_celda(filas, r, c_per))
        rotulos.append(f"{rotulo.year:04d}-{rotulo.month:02d}" if rotulo else None)

    dolares = next((s for s in secciones if s is not pesos and _buscar(s.columnas, "tc") is not None), None)
    tabla_usd = None
    if dolares:
        c_tc = _buscar(dolares.columnas, "tc")
        tcs, k = [], dolares.encabezado + 1
        while _num(_celda(filas, k, c_tc)):
            tcs.append(_num(_celda(filas, k, c_tc)))
            k += 1
        if len(tcs) >= len(meses) + 1:
            for i, m in enumerate(meses):
                m.tc_inicio, m.tc_fin = tcs[i], tcs[i + 1]
        cd = dolares.columnas
        c_ini_u = _buscar(cd, "t. inicial", "tenencia inicial", prefijo=True)
        c_fin_u = _buscar(cd, "tv", "tenencia final", prefijo=True)
        filas_u = range(dolares.encabezado + 1, dolares.encabezado + 1 + len(meses))
        tabla_usd = {"inicial": [_num(_celda(filas, r, c_ini_u)) for r in filas_u], "final": [_num(_celda(filas, r, c_fin_u)) for r in filas_u]}

    titulo = next((v.strip() for fila in filas[:4] for v in fila if isinstance(v, str) and v.strip()), "")
    return {"titulo": titulo, "meses": meses, "rotulos": rotulos, "tabla_usd": tabla_usd,
            "resumen_ars": _resumen(filas, pesos), "resumen_usd": _resumen(filas, dolares) if dolares else None,
            "rend_ars": _rendimientos_de_la_planilla(filas, "pesos"), "rend_usd": _rendimientos_de_la_planilla(filas, "dolares"),
            "rend_simple_ars": _valor_a_la_derecha(filas, "rendimiento en $"),
            "rend_simple_usd": _valor_a_la_derecha(filas, "rendimiento en u$d")}


# ---------------------------------------------------------------------------------------------
# Revisión de la planilla contra la cuenta
# ---------------------------------------------------------------------------------------------

def _distinto(a: float | None, b: float | None, escala: float = 1.0) -> bool:
    if a is None or b is None:
        return False
    return abs(a - b) > TOLERANCIA * max(abs(a), abs(b), escala)


def _tramo_que_da(valores: list[float], objetivo: float, combinar, escala: float) -> tuple[int, int] | None:
    """El tramo de meses seguidos que reproduce `objetivo` (el más largo si hay varios)."""
    mejor = None
    for i in range(len(valores)):
        for j in range(i, len(valores)):
            if not _distinto(combinar(valores[i:j + 1]), objetivo, escala) and (mejor is None or j - i > mejor[1] - mejor[0]):
                mejor = (i, j)
    return mejor


def _fuera_del_tramo(periodos, tramo, valores=None) -> list[str]:
    i, j = tramo
    return [p for k, p in enumerate(periodos) if (k < i or k > j) and (valores is None or valores[k])]


def revisar_planilla(hoja: dict, calculo: dict) -> list[dict]:
    """Compara lo que la planilla dice con lo que da la cuenta. Cada aviso trae los números para explicarlo."""
    avisos = []
    filas = calculo["meses"]
    periodos = [f["periodo"] for f in filas]
    for moneda in ("ars", "usd"):
        de_la_planilla = hoja[f"rend_{moneda}"]
        if not de_la_planilla or (moneda == "usd" and not calculo["totales"]["usd"]):
            continue
        calculados = [f[moneda]["rend"] for f in filas]
        # 1. Un mes que no da: se busca qué mes sí reproduce el número (la celda mira otra fila).
        for k, valor in enumerate(de_la_planilla["meses"][:len(filas)]):
            if not _distinto(valor, calculados[k], ESCALA_REND):
                continue
            mira = None
            for j, f in enumerate(filas):
                if moneda == "ars":
                    candidato = f["ars"]["rend"]
                else:  # datos de otro mes, dólar de este mes
                    candidato = (1 + f["ars"]["rend"]) * filas[k]["tc_inicio"] / filas[k]["tc_fin"] - 1 if f["ars"]["rend"] is not None else None
                if j != k and not _distinto(valor, candidato, ESCALA_REND):
                    mira = f["periodo"]
                    break
            avisos.append({"codigo": "planilla_rend_mes", "gravedad": "planilla", "moneda": moneda, "periodo": periodos[k],
                           "planilla": valor, "calculado": calculados[k], "mira_periodo": mira})
        # 2. El encadenado del año: si no da, qué tramo usa (primero con los meses de la propia planilla).
        objetivo, total = de_la_planilla["encadenado"], encadenar(calculados)
        if _distinto(objetivo, total, ESCALA_REND):
            propios = de_la_planilla["meses"][:len(filas)]
            tramo = (_tramo_que_da(propios, objetivo, encadenar, ESCALA_REND) if None not in propios else None) \
                or _tramo_que_da(calculados, objetivo, encadenar, ESCALA_REND)
            avisos.append({"codigo": "planilla_ytd", "gravedad": "planilla", "moneda": moneda, "planilla": objetivo, "calculado": total,
                           "desde": periodos[tramo[0]] if tramo else None, "hasta": periodos[tramo[1]] if tramo else None,
                           "fuera": _fuera_del_tramo(periodos, tramo) if tramo else []})
    # 3. El recuadro «Resumen»: inicial y totales.
    for moneda in ("ars", "usd"):
        resumen, tot = hoja[f"resumen_{moneda}"], calculo["totales"][moneda]
        if not resumen or not tot:
            continue
        escala = 1.0 if moneda == "usd" else 100.0
        if _distinto(resumen["inicial"], tot["inicial"], escala):
            toma = next((f["periodo"] for f in filas if not _distinto(f[moneda]["inicial"], resumen["inicial"], escala)), None)
            avisos.append({"codigo": "planilla_inicial", "gravedad": "planilla", "moneda": moneda, "planilla": resumen["inicial"],
                           "calculado": tot["inicial"], "toma_periodo": toma})
        for campo in ("ingresos", "egresos"):
            if not _distinto(resumen[campo], tot[campo], escala):
                continue
            valores = [f[moneda][campo] for f in filas]
            tramo = _tramo_que_da(valores, resumen[campo], sum, escala)
            avisos.append({"codigo": "planilla_total", "gravedad": "planilla", "moneda": moneda, "campo": campo,
                           "planilla": resumen[campo], "calculado": tot[campo],
                           "fuera": _fuera_del_tramo(periodos, tramo, valores) if tramo else []})
    # 4. Rótulos de período que no coinciden con la fecha de inicio.
    corridos = [(r, p) for r, p in zip(hoja["rotulos"], periodos) if r and r != p]
    if corridos:
        avisos.append({"codigo": "planilla_rotulos", "gravedad": "nota", "cantidad": len(corridos),
                       "rotulo": corridos[0][0], "periodo": corridos[0][1]})
    # 5. Tabla en dólares: el inicial de cada mes tiene que ser el final del anterior.
    tabla = hoja["tabla_usd"]
    if tabla:
        cortes = [periodos[k] for k in range(1, len(periodos))
                  if _distinto(tabla["inicial"][k], tabla["final"][k - 1], 1.0)]
        if cortes:
            avisos.append({"codigo": "planilla_continuidad_usd", "gravedad": "nota", "periodos": cortes})
    return avisos


def _resumen_de_la_planilla(hoja: dict) -> dict:
    return {"rend_simple_ars": hoja["rend_simple_ars"], "rend_simple_usd": hoja["rend_simple_usd"],
            "ytd_ars": (hoja["rend_ars"] or {}).get("encadenado"), "ytd_usd": (hoja["rend_usd"] or {}).get("encadenado")}


def leer_planilla(origen, ajustes: dict[str, float] | None = None) -> dict:
    """Lee un libro con una o más hojas «Detalle de resultados» (una por año) y devuelve el informe completo.
    `ajustes`: {"AAAA-MM": monto en pesos} para anotar un ingreso (o egreso, negativo) que faltaba."""
    anios = []
    for nombre, filas in leer_xlsx(origen).items():
        hoja = leer_hoja(filas)
        if not hoja or not hoja["meses"]:
            continue
        calculo = calcular_anio(hoja["meses"], ajustes)
        sin_ajustes = calcular_anio(hoja["meses"]) if calculo["ajustes"] else calculo
        calculo.update({"hoja": nombre, "titulo": hoja["titulo"], "planilla": _resumen_de_la_planilla(hoja),
                        "revision": revisar_planilla(hoja, sin_ajustes)})
        anios.append(calculo)
    anios.sort(key=lambda a: a["meses"][0]["periodo"], reverse=True)
    return {"origen": "planilla", "anios": anios}


# ---------------------------------------------------------------------------------------------
# Desde la historia semanal del portal
# ---------------------------------------------------------------------------------------------

def meses_desde_historia(fechas: list[str], valor: list[float], aportes: list[float], retiros: list[float],
                         dolar: list[float], anio: int, cuota_ars: list[float] | None = None,
                         cuota_usd: list[float] | None = None) -> list[MesPlanilla]:
    """Arma los meses de un año a partir de series semanales (todas alineadas con `fechas`).
    El cierre de cada mes es la última fecha disponible de ese mes; los meses sin cartera se saltean.
    El mes del alta se mide desde el alta: inicial = la tenencia ese día (con el primer depósito adentro)."""
    cierres: dict[str, int] = {}
    for i, f in enumerate(fechas):
        cierres[f[:7]] = i
    meses = []
    for m in range(1, 13):
        periodo = f"{anio:04d}-{m:02d}"
        anterior = f"{anio - 1:04d}-12" if m == 1 else f"{anio:04d}-{m - 1:02d}"
        if periodo not in cierres:
            continue
        alta = anterior not in cierres and fechas[0][:7] == periodo
        if anterior not in cierres and not alta:
            continue
        i0, i1 = (0, cierres[periodo]) if alta else (cierres[anterior], cierres[periodo])
        if i1 == i0:
            continue
        if not valor[i1]:
            continue
        twr = lambda cuota: cuota[i1] / cuota[i0] - 1 if cuota and cuota[i0] else None  # noqa: E731
        meses.append(MesPlanilla(periodo=periodo, inicial=valor[i0] or 0.0, ingresos=sum(aportes[i0 + 1:i1 + 1]),
                                 egresos=sum(retiros[i0 + 1:i1 + 1]), final=valor[i1], tc_inicio=dolar[i0], tc_fin=dolar[i1],
                                 fecha_fin=fechas[i1], twr_ars=twr(cuota_ars), twr_usd=twr(cuota_usd),
                                 fecha_inicio=fechas[0] if alta else None))
    return meses


# ---------------------------------------------------------------------------------------------
# Verificación contra la planilla, desde la terminal:  python -m motor.detalle_resultados <planilla.xlsx>
# ---------------------------------------------------------------------------------------------

def comparar_con_planilla(origen) -> list[dict]:
    """Mes a mes y en cada moneda, el rendimiento que dice la planilla contra el que da la cuenta del motor
    (con la fórmula de la planilla). No devuelve nombres: solo hoja, moneda, período y números."""
    filas = []
    for nombre, celdas in leer_xlsx(origen).items():
        hoja = leer_hoja(celdas)
        if not hoja or not hoja["meses"]:
            continue
        calculo = calcular_anio(hoja["meses"])
        for moneda in ("ars", "usd"):
            de_la_planilla = hoja[f"rend_{moneda}"]
            if not de_la_planilla or not calculo["totales"][moneda]:
                continue
            for f, valor in zip(calculo["meses"], de_la_planilla["meses"]):
                filas.append({"hoja": nombre, "moneda": moneda, "periodo": f["periodo"], "planilla": valor, "motor": f[moneda]["rend"]})
            filas.append({"hoja": nombre, "moneda": moneda, "periodo": "año", "planilla": de_la_planilla["encadenado"],
                          "motor": calculo["totales"][moneda]["rend"]})
    return filas


if __name__ == "__main__":
    import sys

    filas = comparar_con_planilla(sys.argv[1])
    iguales = 0
    for f in filas:
        igual = not _distinto(f["planilla"], f["motor"], ESCALA_REND)
        iguales += igual
        p = "—" if f["planilla"] is None else f"{f['planilla'] * 100:+.4f} %"
        print(f"{'✓' if igual else '✗'} {f['hoja'][-4:]} {f['moneda'].upper()} {f['periodo']:>8}  planilla {p:>12}  motor {f['motor'] * 100:+.4f} %")
    print(f"\n{iguales} de {len(filas)} iguales (diferencia menor a 0,0001 puntos)")
