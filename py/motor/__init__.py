# COPIA GENERADA por herramientas/sincronizar_motor.py a partir de producto/motor/__init__.py.
# No editar acá: cambiá el original y volvé a correr el script.
"""Motor de cálculo del portal del asesor.

Núcleo (solo biblioteca estándar, corre también en el navegador con Pyodide):
  importar     lee y valida el formato estándar de importación (CSV)
  cliente      calcula el resultado de un cliente (TWR, ganancia, atribución, límites)
  benchmarks   índices de comparación en pesos y en dólares
Bloques adaptados de Proyecto_lol_2.0 (cada archivo dice de cuál):
  libro, rendimiento, movimientos, mep, inflacion, calendario, cer, tir, bonos, renta_fija
Informativos (no cambian el rendimiento: los precios ya son de retorno total):
  eventos      cobros del año (cupones, amortizaciones, dividendos) con fecha y monto en pesos
  impositivo   resumen para el contador: tenencias, rentas por tipo y resultado de las ventas por lotes FIFO

Uso mínimo:
    from motor import importar_carpeta, Opciones, calcular_cliente
    imp = importar_carpeta("formato_export/ejemplo")
    if imp.ok:
        opciones = Opciones(imp.mercado(), limites_por_perfil=imp.limites_por_perfil)
        resultado = calcular_cliente(imp.entradas()[0], opciones)
"""

from .benchmarks import calcular_benchmarks
from .cliente import Opciones, calcular_cliente, calcular_cliente_detallado, calcular_todos
from .importar import ErrorImport, Importacion, importar_carpeta, importar_tablas, importar_textos
from .modelo import Cliente, EntradaCliente, ErrorDeCalculo, Instrumento, Movimiento, Tenencia

VERSION = "0.2.0"

__all__ = [
    "VERSION", "Opciones", "calcular_cliente", "calcular_cliente_detallado", "calcular_todos",
    "calcular_benchmarks", "importar_carpeta", "importar_textos", "importar_tablas", "Importacion",
    "ErrorImport", "Cliente", "EntradaCliente", "ErrorDeCalculo", "Instrumento", "Movimiento", "Tenencia",
]
