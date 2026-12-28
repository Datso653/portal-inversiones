# Portal de inversiones (demostración)

Portal de marca blanca para que un asesor financiero les muestre a sus clientes cuánto rindió su cartera y por qué.

**Demo:** https://datso653.github.io/portal-inversiones/

- **Mercado:** datos reales de 2026, al 18 de diciembre (BCRA, INDEC, ArgentinaDatos, data912 y Yahoo Finance).
- **Clientes, tenencias, movimientos y usuarios:** simulados.
- El portal muestra información: no opera, no custodia fondos y no recomienda inversiones.

## Qué tiene

- Portada, ingreso por rol (asesor, back office, estudio contable, cliente) y menú según permisos.
- Panel del asesor: qué cambió en la semana, alertas, agenda y ranking de carteras.
- Ficha de cada cliente: rendimiento neto de aportes y retiros contra la inflación, el S&P 500, los bonos y el plazo fijo; cuánto sumó cada activo; renta fija; futuros de soja; límites del perfil.
- Cruces de la cartera contra indicadores del mercado, usuarios y permisos, y reporte mensual.
- **Importar:** se sube el Excel de un ALyC (o los CSV del formato estándar, o un ZIP) y la cartera se calcula en el navegador con el mismo motor Python del producto (Pyodide). No se sube nada a ningún servidor.
- **Cobros del año** en la ficha (cupones, amortizaciones, dividendos y próximo cobro) y **resumen para el contador** en Reportes (tenencia valuada, rentas por tipo, resultados de venta), los dos con descarga en PDF.
- **Mi cuenta:** verificación en dos pasos de verdad (TOTP, RFC 6238) con código QR y códigos de recuperación, y registro de actividad.
- **App para el celular (PWA):** se instala desde el navegador, anda sin conexión y se actualiza sola.
- Español e inglés, pesos y dólares MEP, tema oscuro y claro.

## Cómo correrlo

No necesita instalación ni build. Desde esta carpeta:

    python -m http.server 8000

y abrir http://localhost:8000.

## Cómo está organizado

- `js/datos.js` es la única puerta a los datos: para conectar otra fuente alcanza con cambiar ese archivo.
- `js/vistas/` tiene una pantalla por archivo; `js/textos/`, los textos en los dos idiomas.
- `marco.css` es el menú, la barra y los encabezados; `portada.css`, la portada y el ingreso.

## Importar, motor y ejemplos

- `py/motor/` es una **copia generada** del motor de `producto/motor/` (no se edita): `python herramientas/sincronizar_motor.py` la rehace y escribe `py/manifest.json`. `py/puente.py` es lo único escrito a mano: arma el formato estándar, valida y calcula.
- `ejemplos/` (zip del formato estándar, Excel de ejemplo, guía y CSV) sale de `producto/formato_export/` con `python herramientas/sincronizar_ejemplos.py`. Los instrumentos, precios y MEP de esa carpeta son el mercado base de la demostración.
- Pyodide 0.29.5 se baja de jsDelivr solo al abrir "Importar" (versión fija, con huella SRI y progreso real). Hace falta conexión la primera vez.
- Después de tocar el motor o los ejemplos, correr los dos scripts; `--verificar` en cualquiera de ellos sale con error si las copias quedaron viejas.

## App instalable

- `manifest.webmanifest`, `sw.js` e `iconos/` (generados con `python herramientas/generar_iconos.py`, necesita Pillow).
- **Antes de publicar** correr `python herramientas/generar_precache.py`: escribe en `sw.js` la lista de archivos y una versión nueva. Sin eso, el celular no se entera de que hay cambios.
- El service worker solo se registra por https o en localhost, y no hace nada dentro de un iframe con sandbox (por ejemplo, el visor de claude.ai). En localhost va todo por la red para no ver versiones viejas al editar.

## Foto del cliente, trimestre y marca

- `#resumen-<id>`: la vista simple del cliente (valor en dólares, período a elección, comparación y preguntas). `#trimestre`: enlaces para mandar; `#t-<token>`: lo que abre el cliente (en la demo la firma es de prueba y no protege nada).
- `marca.json`: nombre, logo, color de acento, tipografía, tema y secciones del menú del asesor. Para probar otra marca sin publicarla: `marcas-locales/<id>/marca.json` y abrir en localhost con `?marca=<id>`. La web abre con `marcas/izco-demo` (Izco con clientes ficticios).

## Pruebas

    node --test                                 # TOTP (vectores de los RFC), doble factor, textos es/en, cobros, importación
    python -m unittest discover -s tests        # puente de importación con Python común
    python tests/e2e_v3.py                      # recorrido completo con Playwright (servidor en el puerto 8765)

`package.json` solo existe para que Node trate los `.js` como módulos; la demostración sigue sin build.

## Datos de cobros y del contador

`datos.json` trae por cliente `eventos` (cobros) e `impositivo` (resumen para el contador); `js/datos.js` los expone con `obtenerEventos` y `obtenerImpositivo`, que devuelven vacío si faltan. El resumen para el contador **no dice** qué está exento o gravado: ordena la información por tipo y deja esa decisión al contador.
