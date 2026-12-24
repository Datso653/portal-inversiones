"""Recorrido de la foto simple, el trimestre y el enlace firmado (Playwright, Chrome real).

    python -m http.server 8765 --bind 127.0.0.1     (desde app/, en otra terminal)
    python tests/e2e_v4.py [--fixture]              (--fixture fuerza la historia de prueba)

Si datos.json todavía no trae `historia`, usa la de tests/fixture_historia.py (en memoria).
Deja las capturas en ../capturas/v4/ y sale con código 1 si algo falló.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fixture_historia import con_historia  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8")
RAIZ = Path(__file__).resolve().parents[1]
SALIDA = RAIZ.parent / "capturas" / "v4"
URL = "http://127.0.0.1:8765/"

fallas: list[str] = []
errores: list[str] = []


def verificar(condicion: bool, texto: str) -> None:
    print(f"  {'✓' if condicion else '✗'} {texto}")
    if not condicion:
        fallas.append(texto)


def abrir(navegador, datos: str, ancho=1440, idioma="es", tema="dark"):
    ctx = navegador.new_context(viewport={"width": ancho, "height": 900 if ancho > 800 else 844}, service_workers="block",
                                accept_downloads=True, permissions=["clipboard-read", "clipboard-write"])
    ctx.add_init_script(f"if (!localStorage.getItem('portal-asesor:idioma')) {{ localStorage.setItem('portal-asesor:idioma','{idioma}'); localStorage.setItem('portal-asesor:tema','{tema}'); }}")
    ctx.route("**/datos.json", lambda r: r.fulfill(status=200, content_type="application/json", body=datos))
    pagina = ctx.new_page()
    pagina.on("console", lambda m: errores.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") and "blocked by Playwright" not in m.text else None)
    pagina.on("pageerror", lambda e: errores.append(f"pageerror: {e}"))
    return ctx, pagina


def sin_desborde(p, donde: str) -> None:
    sobra = p.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    verificar(sobra <= 0, f"sin scroll horizontal: {donde}" + (f" (sobran {sobra}px)" if sobra > 0 else ""))


def foto(p, nombre: str, completa=True) -> None:
    p.evaluate("window.scrollTo(0,0)")
    p.wait_for_timeout(250)
    p.screenshot(path=str(SALIDA / f"{nombre}.png"), full_page=completa)


def como_cliente(p, cliente="c02"):
    p.goto(URL)
    p.wait_for_function("!document.querySelector('.cargando')")
    p.goto(URL + "#ingreso")
    p.select_option("#ingreso-cliente", cliente)
    p.click("#entrar-cliente")
    p.wait_for_selector("#foto-valor")


def como_asesor(p):
    p.goto(URL + "#ingreso")
    p.click("#entrar-asesor")
    p.wait_for_selector("#nav-trimestre", state="attached")


def recorrer_foto(p, etiqueta: str) -> None:
    textos = set()
    for periodo in ("inicio", "anio12", "ytd", "trim"):
        p.click(f"#periodo-{periodo}")
        verificar(p.get_attribute(f"#periodo-{periodo}", "aria-pressed") == "true", f"{etiqueta}: período {periodo}")
        textos.add(p.inner_text("#foto-relato"))
    verificar(len(textos) >= 3, f"{etiqueta}: la frase cambia con el período")
    antes = p.inner_text("#rango-desde")
    p.focus("#barra-desde")
    for _ in range(3):
        p.keyboard.press("ArrowLeft")
    verificar(p.inner_text("#rango-desde") != antes, f"{etiqueta}: la barra mueve el comienzo")
    p.focus("#barra-hasta")
    p.keyboard.press("ArrowLeft")
    p.click("#periodo-inicio")
    for chip in p.locator(".foto-comparar button").all():
        if chip.is_enabled() and chip.get_attribute("aria-pressed") != "true":
            chip.click()
    fondos = p.locator(".foto-comparar button[id^=comparar-fci][aria-pressed=true]").count()
    verificar(fondos <= 3, f"{etiqueta}: como mucho 3 fondos ({fondos})")
    verificar(p.locator("#foto-grafico path.serie").count() >= 1, f"{etiqueta}: hay gráfico")
    p.click("#pestana-valor")
    verificar(p.locator("#foto-grafico path.marca").count() > 0, f"{etiqueta}: marcas de ingresos y retiros")
    p.click("#pestana-cuota")
    for preg in ("gane", "saldo", "contra", "sp500", "baja", "fondo"):
        p.click(f"#preg-{preg}")
        r = p.inner_text("#foto-respuesta")
        verificar(len(r) > 40 and not re.search(r"\{\w+\}|NaN|undefined|Infinity", r), f"{etiqueta}: respuesta {preg}")
    p.click("#foto-moneda-ARS")
    en_pesos = p.inner_text("#foto-valor")
    p.click("#foto-moneda-USD")
    verificar(en_pesos != p.inner_text("#foto-valor") and "US$" in p.inner_text("#foto-valor"), f"{etiqueta}: pesos / dólares")
    cuerpo = p.inner_text("#vista")
    verificar(not re.search(r"NaN|undefined|Infinity|\bnull\b", cuerpo), f"{etiqueta}: sin NaN ni undefined")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--fixture", action="store_true")
    args = ap.parse_args()
    SALIDA.mkdir(parents=True, exist_ok=True)
    crudo = json.loads((RAIZ / "datos.json").read_text(encoding="utf-8"))
    real = bool(crudo.get("historia")) and not args.fixture
    if args.fixture:
        crudo.pop("historia", None)
    datos = json.dumps(crudo if real else con_historia(crudo))
    print("datos:", "datos.json real" if real else "historia de prueba")

    with sync_playwright() as pw:
        navegador = pw.chromium.launch(channel="chrome")
        for idioma, tema, ancho in [("es", "dark", 1440), ("es", "light", 1440), ("en", "dark", 1440), ("es", "dark", 390), ("en", "light", 390)]:
            marca = f"{idioma}-{tema}-{ancho}"
            print(f"== {marca}")
            ctx, p = abrir(navegador, datos, ancho, idioma, tema)
            p.goto(URL)
            p.wait_for_selector("h1", state="attached", timeout=60000)
            sin_desborde(p, "portada")
            como_cliente(p)
            menu = p.locator("#lateral .item").evaluate_all("els => els.map(e => e.id)")
            verificar(menu == ["nav-cartera", "nav-ficha", "nav-reportes", "nav-cuenta"], f"menú del cliente: {menu}")
            verificar(p.locator("#ver-detalle").count() == 0, "el cliente no ve el detalle")
            verificar("US$" in p.inner_text("#foto-valor"), "arranca en dólares")
            foto(p, f"foto-{marca}")
            foto(p, f"foto-{marca}-arriba", completa=False)
            recorrer_foto(p, marca)
            sin_desborde(p, "foto")
            foto(p, f"foto-comparada-{marca}")
            p.goto(URL + "#cliente-c02")
            p.wait_for_selector("#foto-valor")
            verificar(p.evaluate("location.hash") == "#resumen-c02", "el cliente no entra a la ficha completa")
            p.goto(URL + "#resumen-c03")
            p.wait_for_timeout(300)
            verificar(p.evaluate("location.hash") == "#resumen-c02", "el cliente no ve a otro cliente")
            ctx.close()

            ctx, p = abrir(navegador, datos, ancho, idioma, tema)
            como_asesor(p)
            p.goto(URL + "#cliente-c02")
            p.click("#ver-como-cliente")
            p.wait_for_selector("#ver-detalle")
            verificar(True, "el asesor abre la foto y tiene 'Ver el detalle'")
            p.click("#ver-detalle")
            p.wait_for_selector("#kpi-twr")
            p.goto(URL + "#trimestre")
            p.wait_for_selector("#copiar-c02")
            verificar(p.input_value("#tri-elegir") == "2026q4", "trimestre por defecto: oct–dic 2026")
            sin_desborde(p, "trimestre")
            foto(p, f"trimestre-{marca}")
            p.click("#copiar-c02")
            enlace = p.evaluate("navigator.clipboard.readText()")
            verificar("#t-c02-2026q4-" in enlace, "copia el enlace")
            p.wait_for_function("document.querySelector('#estado-c02').classList.contains('chip-warn')")
            p.click("#tri-copiar-todos")
            verificar(p.evaluate("navigator.clipboard.readText()").count("#t-") == p.locator("a[id^=abrir-]").count(), "copiar todos")
            with p.expect_download() as d:
                p.click("#tri-csv")
            verificar(Path(d.value.path()).read_text(encoding="utf-8-sig").count("#t-") > 5, "CSV con los enlaces")
            p.select_option("#tri-elegir", "2026q2")
            p.wait_for_selector("#copiar-c02")
            verificar("2026q2" in p.get_attribute("#abrir-c02", "href"), "cambia de trimestre")
            ctx.close()

            # El enlace se abre en un navegador sin sesión.
            ctx, p = abrir(navegador, datos, ancho, idioma, tema)
            p.goto(enlace)
            p.wait_for_selector("#enlace-aviso")
            verificar(p.locator("#lateral .item").count() == 0 and not p.is_visible("#encabezado"), "enlace sin menú ni barra")
            verificar(p.locator("#ver-detalle").count() == 0, "enlace sin detalle")
            sin_desborde(p, "enlace")
            foto(p, f"enlace-{marca}")
            if ancho > 800 and tema == "dark" and idioma == "es":
                p.emulate_media(media="print")
                pdf = p.pdf(prefer_css_page_size=True, print_background=True)
                (SALIDA / "foto.pdf").write_bytes(pdf)
                hojas = len(re.findall(rb"/Type\s*/Page\b", pdf))
                verificar(hojas == 1, f"el PDF es de una hoja ({hojas})")
                p.emulate_media(media="screen")
            p.goto(enlace[:-1] + ("0" if enlace[-1] != "0" else "1"))
            p.wait_for_selector("#enlace-alterado")
            foto(p, f"enlace-alterado-{marca}", completa=False)
            verificar(p.locator("#foto-valor").count() == 0, "enlace alterado: no muestra datos")
            vencido = p.evaluate("async () => (await import('./js/enlaces.js')).crearToken('c02', '2026q4', '20260101')")
            p.goto(URL + "#t-" + vencido)
            p.wait_for_selector("#enlace-vencido")
            verificar(p.locator("#foto-valor").count() == 0, "enlace vencido: no muestra datos")
            ctx.close()

        # Datos viejos (sin historia): la foto cae a los datos del año.
        viejo = json.loads((RAIZ / "datos.json").read_text(encoding="utf-8"))
        for clave in ("historia", "comparables_fci", "promedio_renta_dolar"):
            viejo.pop(clave, None)
        for c in viejo["clientes"]:
            c.pop("historia", None)
        ctx, p = abrir(navegador, json.dumps(viejo))
        como_cliente(p)
        p.click("#periodo-trim")
        verificar("US$" in p.inner_text("#foto-valor") and not re.search(r"NaN|undefined", p.inner_text("#vista")), "datos sin historia: la foto anda")
        foto(p, "foto-datos-viejos")
        ctx.close()
        navegador.close()

    verificar(not errores, "sin errores ni avisos de consola: " + "; ".join(sorted(set(errores))[:6]))
    print(f"\n{len(fallas)} fallas")
    return 1 if fallas else 0


if __name__ == "__main__":
    sys.exit(main())
