# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/mensajes.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Mensajes de error y aviso del importador, en español y en inglés.

Cada mensaje dice DÓNDE (archivo y fila) y QUÉ hacer. Los {campos} se completan con los datos del error.
"""

from __future__ import annotations

MENSAJES: dict[str, tuple[str, str]] = {
    "ARCHIVO_FALTANTE": ("Falta el archivo {archivo}.", "The file {archivo} is missing."),
    "COLUMNA_FALTANTE": ("En {archivo} falta la columna «{columna}». Revisá el encabezado.",
                         "{archivo} is missing the «{columna}» column. Check the header row."),
    "CAMPO_VACIO": ("{archivo}, fila {fila}: «{columna}» está vacío.", "{archivo}, row {fila}: «{columna}» is empty."),
    "FECHA_INVALIDA": ("{archivo}, fila {fila}: «{valor}» no es una fecha válida (usá AAAA-MM-DD).",
                       "{archivo}, row {fila}: «{valor}» is not a valid date (use YYYY-MM-DD)."),
    "NUMERO_INVALIDO": ("{archivo}, fila {fila}: «{valor}» en «{columna}» no es un número (usá punto como decimal y sin separador de miles).",
                        "{archivo}, row {fila}: «{valor}» in «{columna}» is not a number (use a dot as decimal separator, no thousands separator)."),
    "NUMERO_NEGATIVO": ("{archivo}, fila {fila}: «{columna}» no puede ser negativo ({valor}).",
                        "{archivo}, row {fila}: «{columna}» cannot be negative ({valor})."),
    "NUMERO_NO_POSITIVO": ("{archivo}, fila {fila}: «{columna}» tiene que ser mayor que cero ({valor}).",
                           "{archivo}, row {fila}: «{columna}» must be greater than zero ({valor})."),
    "VALOR_NO_PERMITIDO": ("{archivo}, fila {fila}: «{valor}» no sirve para «{columna}». Valores posibles: {permitidos}.",
                           "{archivo}, row {fila}: «{valor}» is not valid for «{columna}». Allowed values: {permitidos}."),
    "TICKER_INVALIDO": ("{archivo}, fila {fila}: el ticker «{valor}» tiene caracteres no permitidos (solo letras, números, . _ -).",
                        "{archivo}, row {fila}: ticker «{valor}» has characters that are not allowed (letters, digits, . _ - only)."),
    "TICKER_DESCONOCIDO": ("{archivo}, fila {fila}: el ticker {valor} no está en instrumentos.csv. Agregalo o corregí el nombre.",
                           "{archivo}, row {fila}: ticker {valor} is not in instrumentos.csv. Add it or fix the name."),
    "CLIENTE_DESCONOCIDO": ("{archivo}, fila {fila}: el cliente {valor} no está en clientes.csv.",
                            "{archivo}, row {fila}: client {valor} is not in clientes.csv."),
    "DUPLICADO": ("{archivo}, fila {fila}: está repetido (ya figura en la fila {primera}).",
                  "{archivo}, row {fila}: duplicated (already in row {primera})."),
    "FALTA_PARA_TIPO": ("{archivo}, fila {fila}: un movimiento «{tipo}» necesita «{columna}».",
                        "{archivo}, row {fila}: a «{tipo}» movement needs «{columna}»."),
    "MONEDA_DISTINTA": ("{archivo}, fila {fila}: el movimiento está en {moneda} pero {ticker} cotiza en {esperada}.",
                        "{archivo}, row {fila}: the movement is in {moneda} but {ticker} is priced in {esperada}."),
    "SIN_PRECIO": ("Cliente {cliente}: no hay precios de {ticker} desde el {fecha}. Cargalos en precios.csv.",
                   "Client {cliente}: there are no prices for {ticker} from {fecha}. Add them to precios.csv."),
    "SIN_MEP": ("mep.csv no tiene ninguna fila: sin el dólar MEP no se puede valuar.",
                "mep.csv has no rows: the portfolio cannot be valued without the MEP rate."),
    "SALDO_NEGATIVO": ("Cliente {cliente}: {detalle}", "Client {cliente}: {detalle_en}"),
    "PRECIO_SIN_INSTRUMENTO": ("precios.csv: el ticker {ticker} no está en instrumentos.csv; se usa solo como serie de referencia.",
                               "precios.csv: ticker {ticker} is not in instrumentos.csv; it is used only as a reference series."),
    "PERFIL_SIN_LIMITES": ("El perfil «{perfil}» (cliente {cliente}) no tiene límites configurados: no se evalúan.",
                           "Profile «{perfil}» (client {cliente}) has no configured limits: none are evaluated."),
    "TENENCIA_POSTERIOR": ("tenencias_iniciales.csv, fila {fila}: la foto del {fecha} es posterior al inicio del cálculo y no se usa.",
                           "tenencias_iniciales.csv, row {fila}: the {fecha} snapshot is after the start of the calculation and is not used."),
    "ESTADO_SIN_COLUMNA": ("Hoja «{hoja}»: no encuentro una columna para «{columna}». Columnas que vi: {vistas}.",
                           "Sheet «{hoja}»: I cannot find a column for «{columna}». Columns found: {vistas}."),
    "CONCEPTO_DESCONOCIDO": ("Movimientos, fila {fila}: no sé qué tipo de movimiento es «{valor}». Agregalo a ALIAS_CONCEPTOS.",
                             "Movements, row {fila}: I do not know what «{valor}» is. Add it to ALIAS_CONCEPTOS."),
}


def texto(codigo: str, idioma: str = "es", **datos) -> str:
    es, en = MENSAJES[codigo]
    return (en if idioma == "en" else es).format(**datos)
