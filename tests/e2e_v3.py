"""Recorrido completo de la demostración con Playwright (Chrome real): portada, ingreso, todas las vistas en ES/EN,
oscuro/claro y 1440/390 px; importación de punta a punta con Pyodide; doble factor con un código calculado por nuestro
propio módulo TOTP; PWA (manifiesto, service worker, sin conexión); impresión a PDF; y el portal dentro de un iframe con sandbox.

    python -m http.server 8765 --bind 127.0.0.1     (desde app/, en otra terminal)
    python tests/e2e_v3.py [--solo importar,2fa,pwa,pdf,sandbox,vistas]

Deja las capturas y los PDF en ../capturas/v3/ y sale con código 1 si algo falló.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding="utf-8")

RAIZ = Path(__file__).resolve().parents[1]
SALIDA = RAIZ.parent / "capturas" / "v3"
URL = "http://127.0.0.1:8765/"
ESPERA_PYODIDE_MS = 180_000
VISTAS_ADMIN = ["panel", "clientes", "cliente-c02", "cruces", "limites", "usuarios", "importar", "reportes-c02", "fuentes", "cuenta"]
VISTAS_NUEVAS = {"importar", "cuenta", "reportes-c02", "cliente-c02"}
COMBINACIONES = [(idioma, tema, ancho) for idioma in ("es", "en") for tema in ("dark", "light") for ancho in (1440, 390)]

fallas: list[str] = []
informe: list[str] = []


def falla(texto: str) -> None:
    fallas.append(texto)
    print(f"  ✗ {texto}")


def ok(texto: str) -> None:
    informe.append(texto)
    print(f"  ✓ {texto}")


def verificar(condicion: bool, bien: str, mal: str) -> None:
    ok(bien) if condicion else falla(mal)


# ---------------------------------------------------------------------------------------------
# Datos de prueba: si datos.json todavía no trae cobros, se inyectan en memoria (el archivo no se toca)
# ---------------------------------------------------------------------------------------------

def _con_cobros_de_prueba(datos: dict) -> dict:
    if any(c.get("eventos") for c in datos["clientes"]):
        return datos
    c02 = next(c for c in datos["clientes"] if c["id"] == "c02")
    ev = lambda f, t, i, n, m, mo, ma, o: {"fecha": f, "tipo": t, "instrumento": i, "nombre": n, "moneda_origen": m, "monto_origen": mo, "monto_ars": ma, "origen": o}  # noqa: E731
    c02["eventos"] = [
        ev("2026-01-09", "cupon", "gd35", "Global 2035 (GD35)", "USD", 1650.0, 2480000, "real"),
        ev("2026-03-15", "cupon", "on_usd", "ON corporativa energía USD 2031", "USD", 2160.0, 3270000, "simulado"),
        ev("2026-03-27", "dividendo", "spy", "CEDEAR SPY (S&P 500)", "USD", 410.5, 620000, "real"),
        ev("2026-06-26", "dividendo", "spy", "CEDEAR SPY (S&P 500)", "USD", 432.0, 650000, "aprox."),
        ev("2026-07-09", "cupon", "gd35", "Global 2035 (GD35)", "USD", 1650.0, 2475000, "real"),
        ev("2026-09-15", "cupon", "on_usd", "ON corporativa energía USD 2031", "USD", 2160.0, 3280000, "simulado"),
        ev("2026-11-30", "amortizacion", "lecap", "LECAP / BONCAP tasa fija", "ARS", 15000000, 15000000, "aprox."),
    ]
    c02["impositivo"] = {
        "anio": 2026, "fecha_valuacion": datos["meta"]["asof"],
        "aviso_es": "Información para el contador, valuada al 2026-12-18. Clasifica los cobros y ventas por tipo y no afirma ningún tratamiento impositivo. (dato de prueba)",
        "aviso_en": "Information for the accountant, valued as of 2026-12-18. It classifies income and sales by type and makes no tax-treatment claim. (test data)",
        "tenencias": [{"instrumento": t["id"], "nombre": t["nombre"], "clase": t["clase"], "moneda": t["moneda"], "cantidad": 1000.5, "valuacion_ars": t["valor_ars"]} for t in c02["tenencias"]],
        "rentas": [
            {"tipo": "intereses_titulos_publicos", "instrumento": "gd35", "nombre": "Global 2035 (GD35)", "monto_ars": 4955000},
            {"tipo": "intereses_obligaciones_negociables", "instrumento": "on_usd", "nombre": "ON corporativa energía USD 2031", "monto_ars": 6550000},
            {"tipo": "dividendos_exterior", "instrumento": "spy", "nombre": "CEDEAR SPY (S&P 500)", "monto_ars": 1270000},
        ],
        "resultados_venta": [
            {"instrumento": "ggal", "nombre": "GGAL · Grupo Galicia", "fecha": "2026-05-08", "cantidad": 820, "costo_ars": 4100000, "venta_ars": 5330000, "resultado_ars": 1230000},
            {"instrumento": "ypfd", "nombre": "YPFD · YPF", "fecha": "2026-09-18", "cantidad": 310.25, "costo_ars": 9800000, "venta_ars": 9100000, "resultado_ars": -700000},
        ],
        "resultados_futuros": [{"instrumento": "soja", "nombre": "Soja CBOT", "posicion": 900, "resultado_usd": 51092, "resultado_ars": 78300534}],
        "totales": {"valuacion_ars": c02["valor_ars"][-1], "rentas_ars": 12775000, "devolucion_de_capital_ars": 15000000, "resultado_ventas_ars": 530000, "resultado_futuros_ars": 78300534},
    }
    return datos


def preparar_contexto(navegador, idioma="es", tema="dark", ancho=1440, bloquear_sw=True, **extra):
    alto = 900 if ancho > 800 else 844
    ctx = navegador.new_context(viewport={"width": ancho, "height": alto}, service_workers="block" if bloquear_sw else "allow", **extra)
    ctx.add_init_script(f"try{{localStorage.setItem('portal-asesor:idioma','{idioma}');localStorage.setItem('portal-asesor:tema','{tema}');}}catch(e){{}}")

    def servir_datos(ruta):
        respuesta = ruta.fetch()
        ruta.fulfill(response=respuesta, body=json.dumps(_con_cobros_de_prueba(respuesta.json()), ensure_ascii=False))
    ctx.route("**/datos.json", servir_datos)
    return ctx


class Vigia:
    """Junta los errores de consola, las excepciones y los pedidos fallidos de una página."""

    def __init__(self, pagina, etiqueta):
        self.etiqueta, self.eventos, self.ignorar = etiqueta, [], None
        pagina.on("console", lambda m: self.eventos.append(f"{m.type}: {m.text}")
                  if m.type in ("error", "warning") and "blocked by Playwright" not in m.text else None)
        pagina.on("pageerror", lambda e: self.eventos.append(f"pageerror: {e}"))
        pagina.on("requestfailed", lambda r: self.eventos.append(f"requestfailed: {r.url} {r.failure}") if "fonts.g" not in r.url else None)

    def revisar(self, donde):
        self.eventos = [e for e in self.eventos if not (self.ignorar and self.ignorar in e)]
        if self.eventos:
            falla(f"{self.etiqueta} · {donde}: {self.eventos[:3]}")
            self.eventos.clear()
            return False
        return True


def sin_scroll_horizontal(pagina) -> bool:
    return pagina.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")


def entrar_como(pagina, quien="asesor"):
    pagina.goto(URL + "#ingreso")
    boton = {"asesor": "#entrar-asesor", "backoffice": "#entrar-backoffice", "contable": "#entrar-contable", "cliente": "#entrar-cliente"}[quien]
    pagina.wait_for_selector(boton)
    pagina.click(boton)
    pagina.wait_for_selector(".lateral-pie", state="attached")


def ir(pagina, ruta, esperar="main#vista h1, main#vista .banner"):
    pagina.evaluate(f"location.hash = '#{ruta}'")
    pagina.wait_for_selector(esperar)
    pagina.wait_for_timeout(250)


def codigo_totp(secreto: str, desfase_ms: int = 0) -> str:
    """El código que daría la app autenticadora, calculado con js/seguridad/totp.js (el mismo módulo del portal)."""
    programa = "import {totp} from './js/seguridad/totp.js'; console.log(await totp(process.argv[1], {ms: Date.now() + Number(process.argv[2])}));"
    salida = subprocess.run(["node", "--input-type=module", "-e", programa, secreto, str(desfase_ms)], cwd=RAIZ, capture_output=True, text=True, check=True)
    return salida.stdout.strip()


# ---------------------------------------------------------------------------------------------
# 1. Todas las vistas: ES/EN, oscuro/claro, 1440 y 390
# ---------------------------------------------------------------------------------------------

def prueba_vistas(p):
    print("\n[vistas] portada, ingreso y las diez vistas del asesor en 8 combinaciones")
    nav = p.chromium.launch(channel="chrome")
    for idioma, tema, ancho in COMBINACIONES:
        etiqueta = f"{idioma}/{tema}/{ancho}"
        ctx = preparar_contexto(nav, idioma, tema, ancho)
        pg = ctx.new_page()
        vigia = Vigia(pg, etiqueta)
        pg.goto(URL + "#inicio")
        pg.wait_for_selector(".portada-apertura")
        pg.wait_for_timeout(900)
        pg.screenshot(path=SALIDA / f"portada_{idioma}_{ancho}_{tema}.png")
        verificar(sin_scroll_horizontal(pg), f"{etiqueta} portada sin scroll horizontal", f"{etiqueta} portada con scroll horizontal")
        vigia.revisar("portada")
        pg.goto(URL + "#ingreso")
        pg.wait_for_selector("#entrar-asesor")
        pg.screenshot(path=SALIDA / f"ingreso_{idioma}_{ancho}_{tema}.png")
        verificar(sin_scroll_horizontal(pg), f"{etiqueta} ingreso sin scroll horizontal", f"{etiqueta} ingreso con scroll horizontal")
        vigia.revisar("ingreso")
        entrar_como(pg, "asesor")
        for ruta in VISTAS_ADMIN:
            ir(pg, ruta)
            if ruta == "cuenta":
                pg.wait_for_selector("#cuenta-2fa")
            if ruta in VISTAS_NUEVAS:
                pg.screenshot(path=SALIDA / f"{ruta}_{idioma}_{ancho}_{tema}.png", full_page=True)
            if not sin_scroll_horizontal(pg):
                falla(f"{etiqueta} · {ruta}: scroll horizontal")
            error_vista = pg.query_selector(".error-vista")
            if error_vista:
                falla(f"{etiqueta} · {ruta}: la vista mostró un error")
            vigia.revisar(ruta)
        ir(pg, "reportes-c02")
        pg.click("#hoja-contador")
        pg.wait_for_selector("article.hoja-contador")
        pg.screenshot(path=SALIDA / f"reportes-contador_{idioma}_{ancho}_{tema}.png", full_page=True)
        verificar(sin_scroll_horizontal(pg), f"{etiqueta} resumen contador sin scroll horizontal", f"{etiqueta} resumen contador con scroll horizontal")
        vigia.revisar("resumen contador")
        ctx.close()
        ok(f"{etiqueta}: portada, ingreso y {len(VISTAS_ADMIN)} vistas recorridas")
    nav.close()


def prueba_roles(p):
    print("\n[roles] operador, contador y cliente")
    nav = p.chromium.launch(channel="chrome")
    for ancho in (1440, 390):
        ctx = preparar_contexto(nav, "es", "dark", ancho)
        pg = ctx.new_page()
        vigia = Vigia(pg, f"roles/{ancho}")
        entrar_como(pg, "backoffice")
        ir(pg, "importar")
        verificar(pg.query_selector("#zona-subida") is not None, f"{ancho}: el operador abre Importar", f"{ancho}: el operador no pudo abrir Importar")
        ir(pg, "cuenta")
        entrar_como(pg, "contable")
        ir(pg, "importar")
        pg.wait_for_timeout(400)
        verificar("importar" not in pg.evaluate("location.hash"), f"{ancho}: el contador no entra a Importar (lo devuelve al inicio)", f"{ancho}: el contador llegó a Importar")
        ir(pg, "reportes-c02")
        verificar(pg.query_selector("#hoja-contador") is not None and pg.query_selector("article.hoja-contador") is not None,
                  f"{ancho}: el contador ve primero su resumen", f"{ancho}: el contador no arrancó en el resumen")
        pg.screenshot(path=SALIDA / f"contador_reportes_{ancho}.png", full_page=True)
        ir(pg, "cuenta")
        entrar_como(pg, "cliente")
        ir(pg, "cuenta")
        verificar(pg.inner_text("#cuenta-rol").startswith("Cliente"), f"{ancho}: Mi cuenta del cliente", f"{ancho}: Mi cuenta del cliente mal")
        pg.click("#nav-cartera") if ancho > 800 else None
        ir(pg, "cliente-c02")
        verificar(pg.query_selector("#cliente-cobros") is not None, f"{ancho}: la ficha del cliente muestra Cobros del año", f"{ancho}: falta Cobros del año en la ficha")
        pg.screenshot(path=SALIDA / f"cliente-cobros_{ancho}.png", full_page=True)
        ir(pg, "importar")
        pg.wait_for_timeout(400)
        verificar("importar" not in pg.evaluate("location.hash"), f"{ancho}: el cliente no entra a Importar", f"{ancho}: el cliente llegó a Importar")
        vigia.revisar("roles")
        ctx.close()
    nav.close()


# ---------------------------------------------------------------------------------------------
# 2. Importar de punta a punta
# ---------------------------------------------------------------------------------------------

def prueba_importar(p):
    print("\n[importar] Excel de ejemplo, ZIP completo, errores por fila, arrastrar y soltar")
    nav = p.chromium.launch(channel="chrome")
    ctx = preparar_contexto(nav, "es", "dark", 1440)
    pg = ctx.new_page()
    vigia = Vigia(pg, "importar")
    entrar_como(pg, "asesor")
    ir(pg, "importar")
    pg.evaluate("""() => { window.__progreso = []; new MutationObserver(() => {
        const n = document.getElementById('progreso-texto'); if (n) window.__progreso.push(n.textContent);
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true }); }""")

    pg.set_input_files("#archivo-entrada", str(RAIZ / "ejemplos" / "ejemplo_estado_de_cuenta.xlsx"))
    pg.wait_for_selector("#lista-archivos li")
    pg.wait_for_selector("#campos-excel")
    verificar(pg.query_selector("#campos-excel") is not None, "al elegir un Excel aparecen los campos del Excel", "no aparecieron los campos del Excel")
    pg.screenshot(path=SALIDA / "importar_1_excel_elegido.png", full_page=True)
    t0 = time.time()
    pg.click("#btn-calcular")
    vistos = set()
    while time.time() - t0 < ESPERA_PYODIDE_MS / 1000 and not pg.query_selector("#importar-resultado, #importar-errores, #importar-fallo"):
        texto = pg.evaluate("document.getElementById('progreso-texto')?.textContent || ''")
        if texto and texto not in vistos:
            vistos.add(texto)
            if "Bajando" in texto and len(vistos) == 4:
                pg.screenshot(path=SALIDA / "importar_2_progreso.png")
        pg.wait_for_timeout(120)
    historial = pg.evaluate("window.__progreso")
    porcentajes = sorted({int(t.split(" %")[0]) for t in historial if " % ·" in t})
    verificar(pg.query_selector("#importar-resultado") is not None, f"el Excel de ejemplo se calcula ({time.time() - t0:.1f} s en total)", "el Excel de ejemplo no llegó a resultado")
    verificar(len(porcentajes) >= 8 and porcentajes[0] <= 5 and porcentajes[-1] >= 95,
              f"el progreso es real: {len(porcentajes)} valores distintos de {porcentajes[0]} % a {porcentajes[-1]} %", f"progreso sospechoso: {porcentajes}")
    etapas = {t.split(" · ", 1)[1].split(" · ")[0] for t in historial if " % ·" in t}
    ok("etapas vistas: " + "; ".join(sorted(e[:42] for e in etapas)))
    pg.screenshot(path=SALIDA / "importar_3_resultado.png", full_page=True)

    texto = pg.inner_text("#importar-resultado")
    c03 = next(c for c in json.loads((RAIZ / "datos.json").read_text(encoding="utf-8"))["clientes"] if c["id"] == "c03")
    rend = f"{c03['rend_twr_ars'] * 100:.1f}".replace(".", ",")
    verificar("Julián Paredes" in texto and f"+{rend}" in texto, f"la cartera calculada es la de c03 (+{rend} %), igual que la demo", f"resultado inesperado: {texto[:200]}")
    pg.click("text=Abrir ficha")
    pg.wait_for_selector("#chip-importada")
    verificar(pg.query_selector("#aviso-importada") is not None, "la ficha avisa «Cartera importada · solo en tu navegador»", "falta el aviso en la ficha")
    verificar(f"+{rend}" in pg.inner_text("#kpi-twr"), "la ficha muestra el mismo rendimiento neto que la demo", "rendimiento distinto en la ficha")
    pg.screenshot(path=SALIDA / "importar_4_ficha.png", full_page=True)
    ir(pg, "reportes-imp1")
    pg.click("#hoja-contador")
    pg.wait_for_selector("article.hoja-contador")
    verificar("Resumen para el contador" in pg.inner_text("article.hoja-contador") and "Tenencia valuada" in pg.inner_text("article.hoja-contador"),
              "el reporte de la cartera importada trae su resumen para el contador (calculado por el motor)", "el resumen del contador de la importada está vacío")
    pg.screenshot(path=SALIDA / "importar_5_contador_importada.png", full_page=True)

    ir(pg, "importar")
    pg.set_input_files("#archivo-entrada", str(RAIZ / "ejemplos" / "formato_estandar.zip"))
    pg.click("#btn-limpiar")
    pg.set_input_files("#archivo-entrada", str(RAIZ / "ejemplos" / "formato_estandar.zip"))
    pg.click("#btn-calcular")
    pg.wait_for_function("document.querySelectorAll('#importar-resultado tbody tr').length === 12", timeout=ESPERA_PYODIDE_MS)
    filas = pg.locator("#importar-resultado tbody tr").count()
    verificar(filas == 12, "el ZIP del formato estándar trae las 12 carteras", f"el ZIP trajo {filas} filas")
    pg.screenshot(path=SALIDA / "importar_6_zip_12.png", full_page=True)

    with tempfile.TemporaryDirectory() as carpeta:
        sobre = RAIZ / "ejemplos" / "estandar"
        lineas = (sobre / "movimientos.csv").read_text(encoding="utf-8").splitlines()
        lineas[1] = lineas[1].replace("2026-01-09", "2026-13-45")
        lineas[2] = lineas[2].replace("SOJA", "ZZZ")
        lineas[3] = lineas[3].replace("ajuste_futuro", "inventado")
        malo = Path(carpeta) / "movimientos.csv"
        malo.write_text("\n".join(lineas), encoding="utf-8")
        pg.click("#btn-limpiar")
        pg.set_input_files("#archivo-entrada", [str(sobre / "clientes.csv"), str(sobre / "tenencias_iniciales.csv"), str(malo)])
        pg.click("#btn-calcular")
        pg.wait_for_selector("#importar-errores, #importar-fallo", timeout=ESPERA_PYODIDE_MS)
        errores = pg.inner_text("#lista-errores") if pg.query_selector("#lista-errores") else ""
        verificar("movimientos.csv · fila 2" in errores and "fecha válida" in errores and "ZZZ" in errores,
                  "los errores dicen archivo, fila y qué hacer", f"errores poco claros: {errores[:300]}")
        pg.screenshot(path=SALIDA / "importar_7_errores.png", full_page=True)
        pg.click("#idioma-en")
        pg.wait_for_selector("#lista-errores")
        verificar("is not a valid date" in pg.inner_text("#lista-errores"), "al cambiar de idioma, los errores se muestran en inglés sin recalcular", "los errores no cambiaron de idioma")
        pg.click("#idioma-es")

        pg.click("#btn-limpiar")
        pg.evaluate("""() => {
            const dt = new DataTransfer(); dt.items.add(new File(['x'], 'ventas.csv', { type: 'text/csv' }));
            document.getElementById('zona-subida').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
        }""")
        pg.wait_for_selector("#lista-archivos li")
        verificar("No lo reconozco" in pg.inner_text("#lista-archivos"), "arrastrar y soltar agrega archivos y marca los que no reconoce", "el drop no funcionó")
    vigia.revisar("importar")
    ctx.close()
    nav.close()


# ---------------------------------------------------------------------------------------------
# 3. Doble factor
# ---------------------------------------------------------------------------------------------

def prueba_2fa(p):
    print("\n[2fa] alta con QR, ingreso con código, código de recuperación y baja")
    nav = p.chromium.launch(channel="chrome")
    ctx = preparar_contexto(nav, "es", "dark", 1440)
    pg = ctx.new_page()
    vigia = Vigia(pg, "2fa")
    entrar_como(pg, "asesor")
    ir(pg, "cuenta")
    pg.click("#activar-2fa")
    pg.wait_for_selector("#qr-lugar svg.qr, #qr-falla", timeout=20000)
    verificar(pg.query_selector("svg.qr") is not None, "se dibuja el código QR", "no se dibujó el QR")
    secreto = pg.inner_text("#clave-2fa").replace(" ", "")
    verificar(len(secreto) == 32, f"la clave de texto tiene 32 caracteres base32 ({secreto[:4]}…)", f"clave rara: {secreto}")
    pg.screenshot(path=SALIDA / "cuenta_1_alta.png", full_page=True)
    try:
        import cv2
        import numpy as np
        png = pg.locator("svg.qr").screenshot()
        imagen = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_COLOR)
        imagen = cv2.resize(imagen, None, fx=2, fy=2, interpolation=cv2.INTER_NEAREST)
        leido, _, _ = cv2.QRCodeDetector().detectAndDecode(imagen)
        verificar(leido.startswith("otpauth://totp/") and f"secret={secreto}" in leido and "digits=6" in leido and "period=30" in leido,
                  f"el QR decodificado es la URI otpauth con la misma clave ({leido[:48]}…)", f"el QR dice otra cosa: {leido!r}")
    except ImportError:
        ok("(sin OpenCV: no se decodificó el QR)")

    pg.fill("#codigo-activacion", "000000")
    pg.click("#confirmar-2fa")
    verificar("no coincide" in pg.inner_text("#codigo-activacion-error"), "un código incorrecto no activa nada", "un código malo no dio error")
    pg.fill("#codigo-activacion", codigo_totp(secreto))
    pg.click("#confirmar-2fa")
    pg.wait_for_selector("#codigos-recuperacion")
    codigos = [c.strip() for c in pg.locator("#codigos-recuperacion code").all_inner_texts()]
    verificar(len(codigos) == 10 and len(set(codigos)) == 10, "entrega 10 códigos de recuperación distintos", f"códigos: {codigos}")
    pg.screenshot(path=SALIDA / "cuenta_2_codigos.png", full_page=True)
    pg.click("#codigos-guardados")
    pg.wait_for_selector("#estado-2fa-activo")
    verificar("Activada" in pg.inner_text("#chip-2fa"), "la cuenta queda con la verificación activada", "el chip no dice Activada")
    pg.screenshot(path=SALIDA / "cuenta_3_activa.png", full_page=True)

    # Ingreso nuevo: pide el código. El de la ventana actual ya se usó al activar, así que va el del paso siguiente.
    pg.click("#cambiar-usuario")
    pg.wait_for_selector("#entrar-asesor")
    pg.click("#entrar-asesor")
    pg.wait_for_selector("#modal-codigo")
    verificar(pg.query_selector(".lateral-pie") is None or not pg.is_visible(".lateral-pie"), "al volver a entrar pide el código antes de dejar pasar", "entró sin pedir código")
    pg.screenshot(path=SALIDA / "cuenta_4_pide_codigo.png")
    pg.fill("#codigo-segundo", "123456")
    pg.click("#modal-codigo-ok")
    verificar("no es válido" in pg.inner_text("#codigo-segundo-error"), "un código incorrecto no deja entrar", "un código malo dejó pasar")
    pg.fill("#codigo-segundo", codigo_totp(secreto, 30_000))
    pg.click("#modal-codigo-ok")
    pg.wait_for_selector(".lateral-pie", state="visible")
    verificar("panel" in pg.evaluate("location.hash"), "con el código correcto entra al panel", "no entró con el código correcto")

    # Un código de recuperación sirve una vez.
    pg.click("#cambiar-usuario")
    pg.click("#entrar-asesor")
    pg.wait_for_selector("#modal-codigo")
    pg.fill("#codigo-segundo", codigos[0].upper())
    pg.click("#modal-codigo-ok")
    pg.wait_for_selector(".lateral-pie", state="visible")
    ir(pg, "cuenta")
    verificar("9 de 10" in pg.inner_text("#estado-2fa-activo"), "el código de recuperación se gastó (quedan 9 de 10)", "no se gastó el código de recuperación")
    pg.click("#cambiar-usuario")
    pg.click("#entrar-asesor")
    pg.wait_for_selector("#modal-codigo")
    pg.fill("#codigo-segundo", codigos[0])
    pg.click("#modal-codigo-ok")
    verificar("no es válido" in pg.inner_text("#codigo-segundo-error"), "el mismo código de recuperación no sirve dos veces", "se reusó un código de recuperación")
    pg.keyboard.press("Escape")
    pg.wait_for_selector("#modal-codigo", state="detached")
    verificar(pg.is_enabled("#entrar-asesor"), "cerrar la ventana con Esc no deja la pantalla trabada", "la pantalla quedó trabada")
    pg.click("#entrar-asesor")
    pg.fill("#codigo-segundo", codigos[1])
    pg.click("#modal-codigo-ok")
    pg.wait_for_selector(".lateral-pie", state="visible")

    ir(pg, "cuenta")
    pg.screenshot(path=SALIDA / "cuenta_5_actividad.png", full_page=True)
    pg.click("#desactivar-2fa")
    pg.fill("#codigo-segundo", codigos[2])
    pg.click("#modal-codigo-ok")
    pg.wait_for_selector("#activar-2fa")
    verificar("Desactivada" in pg.inner_text("#chip-2fa"), "se puede desactivar con un código", "no se desactivó")
    verificar("verificación en dos pasos" in pg.inner_text("#cuenta-actividad").lower(), "el registro de actividad anota el alta y la baja", "falta la actividad en el registro")
    vigia.revisar("2fa")
    ctx.close()
    nav.close()


# ---------------------------------------------------------------------------------------------
# 4. PWA
# ---------------------------------------------------------------------------------------------

def prueba_pwa(p):
    print("\n[pwa] manifiesto, íconos, service worker, sin conexión, botón de instalar")
    nav = p.chromium.launch(channel="chrome")
    ctx = nav.new_context(viewport={"width": 1440, "height": 900}, service_workers="allow")
    pg = ctx.new_page()
    vigia = Vigia(pg, "pwa")
    pg.goto(URL + "#inicio")
    pg.wait_for_selector(".portada-apertura")
    pg.evaluate("navigator.serviceWorker.ready.then(() => true)")
    pg.wait_for_function("navigator.serviceWorker.controller !== null || true")
    pg.reload()
    pg.wait_for_selector(".portada-apertura")
    pg.wait_for_function("navigator.serviceWorker.controller !== null", timeout=15000)
    registro = pg.evaluate("navigator.serviceWorker.getRegistration().then(r => r && r.active && r.active.state)")
    verificar(registro == "activated", "el service worker quedó registrado y activo en localhost", f"service worker: {registro}")
    caches = pg.evaluate("caches.keys()")
    guardados = pg.evaluate("caches.open(%s).then(c => c.keys()).then(k => k.length)" % json.dumps(next((c for c in caches if c.endswith("armazon")), "")))
    verificar(any(c.endswith("armazon") for c in caches) and guardados >= 60, f"guarda el armazón: {guardados} archivos en la caché {caches}", f"caché inesperada: {caches} / {guardados}")

    manifiesto = json.loads(pg.evaluate("fetch(document.querySelector('link[rel=manifest]').href).then(r => r.text())"))
    verificar(manifiesto["display"] == "standalone" and manifiesto["name"] == "Portal de inversiones" and manifiesto["theme_color"] == "#080909",
              "el manifiesto: nombre, standalone y colores de la casa", f"manifiesto: {manifiesto}")
    from PIL import Image
    import io
    for icono in manifiesto["icons"]:
        cuerpo = pg.evaluate("src => fetch(src).then(r => r.arrayBuffer()).then(b => Array.from(new Uint8Array(b)))", icono["src"])
        ancho, alto = Image.open(io.BytesIO(bytes(cuerpo))).size
        verificar(f"{ancho}x{alto}" == icono["sizes"], f"ícono {icono['src']} ({icono['purpose']}) mide {ancho}×{alto}", f"ícono {icono['src']} mide {ancho}x{alto}, el manifiesto dice {icono['sizes']}")
    cdp = ctx.new_cdp_session(pg)
    instalable = cdp.send("Page.getInstallabilityErrors")["installabilityErrors"]
    # "in-incognito" es de la prueba: los contextos de Playwright son de incógnito y ahí Chrome nunca ofrece instalar.
    instalable = [e for e in instalable if e["errorId"] != "in-incognito"]
    verificar(not instalable, "Chrome no encuentra problemas de instalación (manifiesto, íconos, service worker)", f"Chrome dice que no es instalable: {instalable}")

    pg.context.set_offline(True)
    pg.reload()
    pg.wait_for_selector(".portada-apertura", timeout=15000)
    verificar(pg.inner_text(".portada-titulo h1").startswith("Tu marca"), "sin conexión la portada carga desde la caché", "sin conexión no cargó la portada")
    pg.click("#entrar-barra")
    pg.wait_for_selector("#entrar-asesor")
    pg.click("#entrar-asesor")
    pg.wait_for_selector("#vista .banner")
    verificar(pg.query_selector(".error-carga") is None, "sin conexión también entra al panel con los datos guardados", "sin conexión falló el panel")
    pg.context.set_offline(False)

    # Botón de instalar: aparece cuando el navegador manda beforeinstallprompt (acá, uno simulado) y vuelve a ocultarse.
    pg.goto(URL + "#inicio")
    pg.wait_for_selector(".portada-apertura")
    verificar(pg.query_selector("#btn-instalar") is None, "sin el aviso del navegador no se ofrece instalar", "apareció el botón sin aviso")
    pg.evaluate("""() => { const e = new Event('beforeinstallprompt', { cancelable: true });
        e.prompt = () => { window.__prompt = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); }""")
    pg.wait_for_selector("#btn-instalar")
    pg.screenshot(path=SALIDA / "pwa_1_boton_instalar.png")
    pg.click("#btn-instalar")
    pg.wait_for_function("window.__prompt === true")
    ok("«Instalar app» dispara el aviso de instalación del navegador")
    vigia.revisar("pwa")
    ctx.close()

    # iPhone: no hay aviso, se explican los pasos de Safari.
    iphone = nav.new_context(**p.devices["iPhone 13"], service_workers="block")
    pi = iphone.new_page()
    vigia_i = Vigia(pi, "iphone")
    pi.goto(URL + "#inicio")
    pi.wait_for_selector("#btn-instalar")
    pi.click("#btn-instalar")
    pi.wait_for_selector("#modal-instalar")
    verificar("Compartir" in pi.inner_text("#modal-instalar") and "Agregar a inicio" in pi.inner_text("#modal-instalar"), "en iPhone explica «Compartir → Agregar a inicio»", "faltan las instrucciones de iPhone")
    pi.screenshot(path=SALIDA / "pwa_2_instrucciones_iphone.png")
    vigia_i.revisar("iphone")
    iphone.close()
    nav.close()


# ---------------------------------------------------------------------------------------------
# 5. Impresión a PDF
# ---------------------------------------------------------------------------------------------

def prueba_pdf(p):
    print("\n[pdf] reporte mensual y resumen para el contador")
    import fitz
    nav = p.chromium.launch(channel="chrome")
    for idioma in ("es", "en"):
        ctx = preparar_contexto(nav, idioma, "dark", 1440)
        pg = ctx.new_page()
        vigia = Vigia(pg, f"pdf/{idioma}")
        entrar_como(pg, "asesor")
        for hoja in ("mensual", "contador"):
            ir(pg, "reportes-c02")
            pg.click(f"#hoja-{hoja}")
            pg.wait_for_selector("article.hoja")
            pg.evaluate("() => { window.__imprimio = 0; window.print = () => { window.__imprimio += 1; }; }")  # sin pantalla no hay diálogo real
            pg.click("#descargar-pdf")
            verificar(pg.evaluate("window.__imprimio") == 1, f"«Descargar PDF» ({hoja}/{idioma}) llama a la impresión", f"«Descargar PDF» ({hoja}/{idioma}) no imprimió")
            pg.emulate_media(media="print")
            destino = SALIDA / f"reporte_{hoja}_{idioma}.pdf"
            pg.pdf(path=str(destino), format="A4", print_background=True, prefer_css_page_size=True)
            pg.emulate_media(media="screen")
            documento = fitz.open(destino)
            texto = " ".join(pagina.get_text() for pagina in documento)
            esperado = ("Resumen para el contador" if idioma == "es" else "Summary for the accountant") if hoja == "contador" else ("Reporte mensual" if idioma == "es" else "Monthly report")
            verificar(esperado in texto, f"PDF {hoja}/{idioma}: {len(documento)} página(s), trae «{esperado}»", f"PDF {hoja}/{idioma}: falta «{esperado}»")
            verificar("Panel" not in texto.split("\n")[0] and "Cambiar usuario" not in texto, f"PDF {hoja}/{idioma}: sin menú ni barra", f"PDF {hoja}/{idioma}: se coló el menú")
            if idioma == "es":
                for k in range(min(len(documento), 3)):
                    documento[k].get_pixmap(dpi=70).save(SALIDA / f"reporte_{hoja}_{idioma}_p{k + 1}.png")
            documento.close()
        vigia.revisar("pdf")
        ctx.close()
    nav.close()


# ---------------------------------------------------------------------------------------------
# 6. Dentro de un iframe con sandbox (como el visor de claude.ai)
# ---------------------------------------------------------------------------------------------

def prueba_sandbox(p):
    print("\n[sandbox] el portal dentro de un iframe sin allow-modals ni service worker")
    nav = p.chromium.launch(channel="chrome")
    for atributo in ("allow-scripts allow-same-origin", "allow-scripts allow-same-origin allow-forms allow-popups"):
        ctx = preparar_contexto(nav, "es", "dark", 1440)
        pg = ctx.new_page()
        vigia = Vigia(pg, f"sandbox[{atributo}]")
        vigia.ignorar = "Ignored call to 'print()'"  # lo explica Chrome cuando bloquea la impresión; la app lo atiende con un aviso
        pg.set_content(f'<body style="margin:0"><iframe id="f" src="{URL}#inicio" sandbox="{atributo}" style="width:100%;height:900px;border:0"></iframe></body>')
        marco = pg.frame_locator("#f")
        marco.locator(".portada-apertura").wait_for()
        verificar(marco.locator("#btn-instalar").count() == 0, "dentro de un marco no se ofrece instalar", "se ofreció instalar dentro del marco")
        marco.locator("#entrar-barra").click()
        marco.locator("#entrar-asesor").click()
        marco.locator("#vista .banner").wait_for()
        marco.locator("a#nav-reportes").click()
        marco.locator("#descargar-pdf").click()
        marco.locator(".toast-neg").wait_for(timeout=4000)
        verificar("bloquea la impresión" in marco.locator(".toast-neg").inner_text(), "con la impresión bloqueada avisa qué hacer en lugar de fallar en silencio", "no avisó que la impresión está bloqueada")
        pg.screenshot(path=SALIDA / "sandbox_impresion_bloqueada.png")
        marco.locator("a#nav-cuenta").click()
        marco.locator("#activar-2fa").click()
        marco.locator("#clave-2fa").wait_for()
        marco.locator("#nav-importar").click()
        marco.locator("#zona-subida").wait_for()
        vigia.revisar(atributo)
        ctx.close()
    nav.close()


PRUEBAS = {"vistas": prueba_vistas, "roles": prueba_roles, "importar": prueba_importar, "2fa": prueba_2fa, "pwa": prueba_pwa, "pdf": prueba_pdf, "sandbox": prueba_sandbox}

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--solo", default=",".join(PRUEBAS))
    elegidas = ap.parse_args().solo.split(",")
    SALIDA.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        for nombre in elegidas:
            try:
                PRUEBAS[nombre](playwright)
            except Exception as error:  # noqa: BLE001 - se informa y se sigue con las demás pruebas
                falla(f"{nombre}: se cortó con {type(error).__name__}: {str(error)[:400]}")
    print(f"\n{len(informe)} comprobaciones bien, {len(fallas)} fallas")
    for f in fallas:
        print(" ✗", f)
    sys.exit(1 if fallas else 0)
