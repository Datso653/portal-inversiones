"""La Ficha de punta a punta (Playwright, Chrome real). Levanta su propio servidor.

    python tests/e2e_ficha.py <carpeta_capturas> [--marca <id>] [--motor]

--marca <id>  entra con la marca local (si trae `planilla`, la ficha del asesor arranca con esa planilla).
--motor       además prueba «anotar» un ingreso de títulos, que carga el motor en el navegador (baja Pyodide).
Sale con código 1 si algo falló.
"""

from __future__ import annotations

import argparse
import functools
import http.server
import re
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

APP = Path(__file__).resolve().parents[1]
BASURA = re.compile(r"NaN|undefined|Infinity|\bnull\b|\{\w+\}|ficha\.[a-z]")
fallas: list[str] = []
errores: list[str] = []


class Servidor(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def log_message(self, *a):
        pass


def verificar(condicion: bool, texto: str) -> None:
    print(f"  {'✓' if condicion else '✗'} {texto}")
    if not condicion:
        fallas.append(texto)


def revisar_pantalla(p, donde: str) -> None:
    hallado = BASURA.search(p.inner_text("#vista"))
    verificar(not hallado, f"{donde}: sin textos rotos" + (f" ({hallado.group(0)})" if hallado else ""))
    sobra = p.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    verificar(sobra <= 0, f"{donde}: sin scroll horizontal" + (f" (sobran {sobra}px)" if sobra > 0 else ""))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("salida")
    ap.add_argument("--marca")
    ap.add_argument("--motor", action="store_true")
    args = ap.parse_args()
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    http.server.ThreadingHTTPServer.request_queue_size = 128
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Servidor, directory=str(APP)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/" + (f"?marca={args.marca}" if args.marca else "")
    clave_tema = "portal-asesor:tema" + (f":{args.marca}" if args.marca else "")

    def abrir(navegador, ancho=1440, tema="dark"):
        ctx = navegador.new_context(viewport={"width": ancho, "height": 900 if ancho > 800 else 844}, service_workers="block")
        ctx.add_init_script(f"localStorage.setItem('portal-asesor:idioma','es'); localStorage.setItem('{clave_tema}','{tema}');")
        p = ctx.new_page()
        p.on("console", lambda m: errores.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        p.on("pageerror", lambda e: errores.append(f"pageerror: {e}"))
        return ctx, p

    def como_asesor(p):
        p.goto(base + "#ingreso")
        p.click("#entrar-asesor")
        p.wait_for_selector("#nav-ficha", state="attached")

    with sync_playwright() as pw:
        nav = pw.chromium.launch(channel="chrome")

        print("Asesor, escritorio oscuro")
        ctx, p = abrir(nav)
        como_asesor(p)
        p.click("#nav-ficha")
        p.wait_for_selector("#ficha-tenencia")
        if args.marca:  # la marca puede abrir su planilla sola
            p.wait_for_timeout(1200)
        else:
            filas = p.locator(".grilla-rend tbody tr").count()
            verificar(filas >= 2, f"grilla con un renglón por año ({filas})")
            verificar(p.locator("#ficha-cartera-bloque .sector").count() >= 2, "anillo de la cartera")
            antes = p.inner_text("#ficha-calc-resultado")
            p.fill("#ficha-calc-desde", "2026-01-02")
            p.dispatch_event("#ficha-calc-desde", "change")
            verificar(p.inner_text("#ficha-calc-resultado") != antes, "la calculadora recalcula")
        revisar_pantalla(p, "ficha del asesor")
        p.screenshot(path=str(salida / "ficha-asesor.png"), full_page=True)
        if p.locator("#ficha-moneda-USD").count():
            p.click("#ficha-moneda-USD")
            p.wait_for_timeout(300)
            verificar("US$" in p.inner_text("#ficha-tenencia"), "en dólares")
            revisar_pantalla(p, "ficha en dólares")
            p.click("#ficha-moneda-ARS")

        if not args.marca:
            print("Planilla de ejemplo")
            p.click("#ficha-ejemplo")
            p.wait_for_selector("#ficha-planilla-revision")
            verificar(p.input_value("#ficha-cartera").startswith("planilla:"), "queda elegida la planilla")
            verificar(p.locator("#ficha-anotar-2026-02").count() == 1, "marca el salto de febrero con su acción")
            tropiezos = p.locator(".ficha-tropiezos li").count()
            verificar(tropiezos >= 4, f"lista lo que encontró en la planilla ({tropiezos})")
            verificar("!" in p.inner_text(".grilla-rend"), "la grilla marca el mes a revisar")
            revisar_pantalla(p, "ficha de la planilla")
            p.screenshot(path=str(salida / "ficha-planilla.png"), full_page=True)
        if args.motor:
            print("Anotar el ingreso de títulos (motor en el navegador)")
            p.click("#ficha-anotar-2026-02")
            p.wait_for_selector("#ficha-deshacer-2026-02", timeout=240_000)
            verificar(p.locator("#ficha-anotar-2026-02").count() == 0, "el aviso se va al anotarlo")
            verificar("*" in p.inner_text("#ficha-movimientos"), "el mes queda marcado en los movimientos")
            p.screenshot(path=str(salida / "ficha-anotado.png"), full_page=True)
            p.click("#ficha-deshacer-2026-02")
            p.wait_for_selector("#ficha-anotar-2026-02", timeout=60_000)
            verificar(True, "deshacer vuelve al aviso")
        p.emulate_media(media="print")
        p.pdf(path=str(salida / "ficha.pdf"), format="A4", print_background=True)
        p.emulate_media(media="screen")
        ctx.close()

        print("Escritorio claro")
        ctx, p = abrir(nav, tema="light")
        como_asesor(p)
        p.goto(base + "#ficha")
        p.wait_for_selector("#ficha-tenencia")
        p.wait_for_timeout(1200 if args.marca else 300)
        revisar_pantalla(p, "ficha clara")
        p.screenshot(path=str(salida / "ficha-clara.png"), full_page=True)
        ctx.close()

        print("Cliente, celular")
        ctx, p = abrir(nav, ancho=390)
        p.goto(base + "#ingreso")
        p.wait_for_selector("#ingreso-cliente")
        p.select_option("#ingreso-cliente", "c01")
        p.click("#entrar-cliente")
        p.wait_for_selector("#foto-valor")
        p.goto(base + "#ficha-c01")
        p.wait_for_selector("#ficha-tenencia")
        verificar(p.locator("#ficha-revisar, #ficha-subida, #ficha-cartera").count() == 0, "el cliente no ve revisión, subida ni selector")
        revisar_pantalla(p, "ficha del cliente en el celular")
        p.screenshot(path=str(salida / "ficha-cliente-celular.png"), full_page=True)
        p.goto(base + "#ficha-c02")
        p.wait_for_timeout(500)
        verificar("ficha-c02" not in p.url or p.locator("#ficha-tenencia").count() == 0, "el cliente no abre la ficha de otro")
        ctx.close()
        nav.close()
    srv.shutdown()
    reales = [e for e in errores if "favicon" not in e and "blocked by Playwright" not in e]
    verificar(not reales, "sin errores de consola" + (f": {reales[:3]}" if reales else ""))
    print(f"\n{'OK' if not fallas else f'{len(fallas)} FALLAS'}")
    return 1 if fallas else 0


if __name__ == "__main__":
    sys.exit(main())
