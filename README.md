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
- Español e inglés, pesos y dólares MEP, tema oscuro y claro.

## Cómo correrlo

No necesita instalación ni build. Desde esta carpeta:

    python -m http.server 8000

y abrir http://localhost:8000.

## Cómo está organizado

- `js/datos.js` es la única puerta a los datos: para conectar otra fuente alcanza con cambiar ese archivo.
- `js/vistas/` tiene una pantalla por archivo; `js/textos/`, los textos en los dos idiomas.
- `marco.css` es el menú, la barra y los encabezados; `portada.css`, la portada y el ingreso.
