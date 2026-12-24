# Formato estándar de importación

Es el "idioma común" del portal: **todo lo que entra al motor** (el export de un ALyC, un Excel, la API de un
broker, los clientes simulados de la demo) se traduce a estos archivos. Con ellos el motor calcula el rendimiento
neto de aportes, la atribución y los límites de cada cliente. Se valida con `python -m motor validar CARPETA`.

Reglas generales para todos los archivos:

- CSV con encabezado en la primera fila, separado por coma (también se acepta `;`), UTF-8 (con o sin BOM).
- **Fechas** en `AAAA-MM-DD`. **Números** con punto decimal y sin separador de miles (`1234567.89`).
- Los nombres de columna van en minúscula y tal cual están acá. Se pueden agregar columnas extra: se ignoran.
- Los tickers se guardan en mayúscula (`ggal` se lee como `GGAL`).
- Monedas: `ARS` o `USD`. El motor convierte con el dólar MEP; el dólar con el que se **muestra** cada cuenta se
  declara en `clientes.csv` (`dolar_valuacion`).

## Los seis archivos

### `clientes.csv`
| columna | qué es |
|---|---|
| `cliente_id` | identificador único (número de comitente o el que use el asesor) |
| `nombre` | nombre del cliente |
| `perfil` | `conservador`, `moderado`, `agresivo`… (el asesor define los perfiles y sus límites) |
| `email` | mail del cliente (opcional) |
| `tipo` | `persona` o `empresa` (opcional) |
| `dolar_valuacion` | tipo de cambio de valuación: `oficial` o `mep` (opcional). Por defecto, persona → `oficial` (BNA vendedor minorista) y empresa → `mep`; se puede cambiar |

### `instrumentos.csv`
| columna | qué es |
|---|---|
| `ticker` | el que aparece en tenencias, movimientos y precios |
| `nombre` | nombre para mostrar |
| `clase` | `liquidez` · `bonos_ars` · `bonos_usd` · `acciones_arg` · `acciones_ext` · `futuros` |
| `moneda` | moneda en que cotiza el instrumento: `ARS` o `USD` |
| `tipo` | `fci` · `bono` · `on` · `accion` · `cedear` · `futuro` |
| `fuente_precio` | de dónde sale su precio: `proveedor:detalle` (`data912:bonds/GD35D`, `data912:stocks/GGAL`, `pizarra:etf_spy`, `yahoo:ZS=F`, `bcra:30`), o `simulado` / `aprox` si no es un precio de mercado. El pipeline `mercado/` usa esta columna para saber qué bajar. |

La clase `liquidez` incluye FCI de dinero (en pesos o en dólares). El efectivo suelto no se declara: se lleva solo.

### `tenencias_iniciales.csv`
Con qué empezó cada cliente: una fila por cliente, fecha y ticker.
| columna | qué es |
|---|---|
| `cliente_id`, `fecha`, `ticker` | |
| `cantidad` | cantidad (nominales, cuotapartes, acciones) |

La `fecha` es el día en que arranca el cálculo (la primera fecha de `mep.csv`). Si el cliente empieza de cero, no
lleva filas acá y su primer aporte va como movimiento ese mismo día.

### `movimientos.csv`
Una fila por operación del libro. Columnas: `cliente_id, fecha, tipo, ticker, cantidad, precio, monto, moneda`.

| `tipo` | qué es | obligatorios además de cliente/fecha | efecto |
|---|---|---|---|
| `aporte` | el cliente pone plata | `monto`, `moneda` | efectivo **sube**. **Flujo externo** |
| `retiro` | el cliente saca plata | `monto`, `moneda` | efectivo baja. **Flujo externo** |
| `compra` | compra un instrumento | `ticker`, `cantidad`, `precio` | cantidad sube, efectivo baja `monto` |
| `venta` | vende | `ticker`, `cantidad`, `precio` | cantidad baja, efectivo sube `monto` |
| `renta` | cupón de un bono u ON | `ticker`, `monto` | efectivo sube. Es rendimiento |
| `amortizacion` | devolución de capital | `ticker`, `monto` (+ `cantidad` si es el rescate final) | efectivo sube; con `cantidad`, da de baja esos nominales |
| `dividendo` | dividendo de una acción | `ticker`, `monto` | efectivo sube. Es rendimiento |
| `comision` | comisión o derechos | `monto`, `moneda` | efectivo baja. Es costo |
| `ajuste_futuro` | liquidación diaria de un futuro | `ticker`, `monto` (con signo) | efectivo sube o baja. Es rendimiento |
| `resultado_futuros` | lo mismo, con el nombre que usa el portal (se guarda como `ajuste_futuro`) | `ticker`, `monto` (con signo) | igual que el anterior |
| `caucion` | costo o resultado de una caución | `monto` (con signo), `moneda` | efectivo sube o baja. Es rendimiento (o costo) |
| `transferencia_interna` | plata entre cuentas propias (p. ej. el accionista cubre garantías y después vuelven) | `monto` (con signo), `moneda` | **queda registrada, no mueve el valor ni es flujo externo** |

**Clasificación original.** Columna opcional `clasificacion_original`: lo que decía el export del ALyC cuando se
corrigió el `tipo` (p. ej. `aporte` en una fila que en realidad es `transferencia_interna`). El motor la ignora; el
portal la usa para avisar y mostrar cómo daría la cuota sin corregir.

**Cauciones.** El capital tomado o colocado vuelve y no se carga como movimiento (el motor no lleva deudas): se
informan el costo (`caucion`) y lo que rindió lo comprado con esa plata (`renta`). Si la caución financia una letra
que se abre y se cierra entre fechas, ambos van en la fecha de cierre.

Convenciones que conviene saber:

- **`monto` siempre en positivo**, salvo `ajuste_futuro`, `resultado_futuros`, `caucion` y `transferencia_interna`, que llevan signo. Si en
  una compra o venta falta `monto`, se usa `cantidad x precio`.
- **`moneda`**: la del importe. Para un instrumento es la suya (`instrumentos.csv`); un movimiento en otra moneda se rechaza.
- **Solo `aporte` y `retiro` son flujos externos**: el rendimiento neto de aportes (TWR) los descuenta. Todo lo demás
  (renta, amortización, dividendo, comisión, ajuste de futuros, caución) es interno: cuenta como ganancia o costo.
- **Orden dentro de un día**: primero se aplican los movimientos internos y se valúa la cartera; después los aportes,
  retiros, compras y ventas del día (primero los que suman efectivo y después los que lo restan). Por eso un
  aporte seguido de las compras que financia nunca deja saldo negativo, aunque figuren al revés en el archivo.
- **Saldos negativos**: el efectivo (en cada moneda) y las cantidades no pueden quedar en negativo al final de un
  día. Si pasa, el importador lo marca: casi siempre falta un aporte, una venta o una tenencia inicial. (Una
  posición en futuros sí puede ser negativa: es una posición vendida.)
- **Futuros**: abrir la posición es una `compra` (o `venta`) con `cantidad` y `precio` y **sin** `monto`; no mueve
  plata. Cada día se liquida la diferencia con un `ajuste_futuro` en USD, y ese dinero se invierte (o se rescata
  de) el FCI en dólares con una `compra` o `venta`. El futuro vale cero en la cartera; su "nocional"
  (`cantidad x precio x MEP`) alimenta el límite `futuros_nocional`.
- **Movimientos fuera de fecha**: uno anterior al inicio o posterior a la última fecha calculada se ignora (con aviso).
  Uno que cae entre dos fechas calculadas se aplica en la siguiente.
- **Repeticiones**: si el ALyC registra cada cobro dos veces (una fila sin monto y otra con monto), `motor/movimientos.py`
  trae `deduplicar_cobros`. Para que importar dos veces el mismo export no duplique, la base guarda una huella por movimiento.

### `precios.csv`
| columna | qué es |
|---|---|
| `fecha`, `ticker` | |
| `precio` | en la moneda del instrumento, **sin ajustar por cupón** (el cupón entra como `renta`). Acciones: ajustadas por splits |
| `moneda` | `ARS` o `USD` (opcional: la del instrumento) |

Un día sin precio usa el último anterior. Además de los instrumentos, el archivo puede traer **series de
referencia** para los benchmarks: `CER` (índice del BCRA), `BADLAR` (TNA en %), `SP500` (USD).

### `mep.csv`
`fecha, mep`: dólar MEP de cierre en pesos. Columnas opcionales `oficial` (BNA vendedor minorista) y `mayorista`
(A3500), los otros tipos de cambio de valuación. **Define las fechas en que se valúa**: una fila por fecha de cálculo
(diaria en producción; semanal en el ejemplo de la demo).

## Archivos opcionales de configuración (no son parte del export del ALyC)

- `perfiles_limites.json`: los límites de cada perfil, `{"moderado": [["renta_variable", "max", 0.4], ...]}`.
  Reglas: `renta_variable`, `bonos_usd`, `liquidez`, `pesos`, `futuros_nocional` (tipo `max` o `min`). En producción
  viven en la tabla `portal_perfiles_limites`.
- `benchmarks_config.json`: ajustes de los benchmarks (`cupones_bonos_usd`: lista de [fecha ex-cupón, USD cada 100 VN], `bono_usd`, `panel_acciones`…). El ejemplo
  de la demo trae `cupones_bonos_usd = []` porque su serie del GD35 ya es de retorno total (precio + cupones cobrados).

## Estado de cuenta de un ALyC (Excel)

`ejemplo_estado_de_cuenta.xlsx` muestra el formato típico que baja un ALyC: hoja **Tenencias** (posición inicial) y
hoja **Movimientos** (fecha de Excel, concepto en español, importe con signo). `motor/estado_de_cuenta.py` lo traduce a los
archivos de arriba con los diccionarios `ALIAS_COLUMNAS`, `ALIAS_CONCEPTOS` y `ALIAS_MONEDA`: si el ALyC real usa otras
palabras, se agregan ahí (es el único lugar que hay que tocar). Probalo con:

    python -m motor estado formato_export/ejemplo_estado_de_cuenta.xlsx --cliente c03 --inicio 2025-12-30 --base formato_export/ejemplo

## De dónde sale el ejemplo

`ejemplo/` son los 12 clientes simulados de la demo, generados con `python formato_export/exportar_simulados.py`.
Ese script **ejecuta `datos/armar_datos.py` sin modificarlo** y traduce sus aportes, retiros y P&L de soja a movimientos:
cada aporte o retiro es un `aporte`/`retiro` más las `compra`/`venta` prorrata a precio de esa fecha (se parte en
pesos y en dólares porque el efectivo se lleva por moneda); el P&L de soja es un `ajuste_futuro` en USD más una
compra (o venta) de FCI en dólares por ese monto. `datos_referencia.json` es el `datos.json` de la demo, idéntico byte a byte
en contenido: es la respuesta contra la que se prueba el motor (`python -m unittest`).

`datos_referencia.json` (y el `datos.json` de la demo) trae además, al final de cada cliente, `eventos` (los cupones y dividendos
del año) e `impositivo` (el resumen para el contador). Son **informativos**: salen de `motor/eventos.py` y `motor/impositivo.py`
cruzando las tenencias de cada día con el cronograma de pagos de cada instrumento (`datos/cobros_demo.py`), y no cambian el
rendimiento, la atribución ni los límites. En producción, los cobros que informa la ALyC como movimientos `renta`,
`amortizacion` y `dividendo` son los que valen, y el cronograma solo se usa para los instrumentos que no informaron nada.

**Historia desde el alta.** Los seis CSV de `ejemplo/` cubren el año 2026 (tenencias al 30-dic-2025 y movimientos del
año). `datos_referencia.json` trae además `historia` (desde 2021) y, por cliente, `alta` e `historia`. El script arma los
CSV de una cuenta desde su alta con `armar_tablas_historia`, y `motor/tests/test_historia.py` verifica que el motor llegue
a los mismos valores. Como el formato no tiene un tipo «compra de dólar MEP», el cambio de moneda de un rebalanceo se anota
como un `retiro` en una moneda y un `aporte` en la otra por el mismo valor. Antes de correrlo una vez hace falta
`python datos/bajar_historia.py` (guarda el mercado y los fondos en `datos/`).

Cosas del ejemplo que **no** son de producción: los precios de FCI, LECAP, BONCER y la ON son simulados, y el GD35 trae
el cupón (4,125 % anual) devengado dentro del precio para que coincida con la demo.

## Errores frecuentes y cómo se leen

El importador junta **todos** los problemas y dice archivo, fila y qué hacer, en español (`--idioma es`) o inglés (`--idioma en`):

    movimientos.csv, fila 2: «2026-13-45» no es una fecha válida (usá AAAA-MM-DD).
    movimientos.csv, fila 3: el ticker ZZZ no está en instrumentos.csv. Agregalo o corregí el nombre.
    Cliente c1: El 2026-01-23 la posición en AAA quedó en negativo (-100.00): faltan movimientos.
