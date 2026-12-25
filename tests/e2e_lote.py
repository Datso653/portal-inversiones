"""Fichas del mes, la cartera contra el mercado y el PDF de la ficha (Playwright, Chrome real). Levanta su propio servidor.

    python tests/e2e_lote.py [--marca <id>]

Revisa: el aviso del Panel, que el lote respete los filtros de Clientes, sin ids repetidos ni controles en el lote,
el mismo rendimiento del año en la lista y en la ficha, la ficha en el celular y que el PDF de la ficha
salga en dos hojas (y el del lote, en dos por cliente; esto último necesita PyMuPDF).
Sale con código 1 si algo falló.
"""

from __future__ import annotations

import argparse
import functools
import http.server
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

APP = Path(__file__).resolve().parents[1]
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


def paginas_pdf(p, ruta: str) -> int | None:
    """Páginas del PDF que saldría con «Guardar como PDF» (None si no está PyMuPDF)."""
    try:
        import pymupdf
    except ImportError:
        return None
    p.emulate_media(media="print")
    p.wait_for_timeout(600)
    with tempfile.TemporaryDirectory() as carpeta:
        archivo = Path(carpeta) / f"{ruta}.pdf"
        p.pdf(path=str(archivo), format="A4", print_background=True, prefer_css_page_size=True)
        with pymupdf.open(archivo) as doc:
            n = len(doc)
    p.emulate_media(media="screen")
    return n


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--marca")
    args = ap.parse_args()
    http.server.ThreadingHTTPServer.request_queue_size = 128
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Servidor, directory=str(APP)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/" + (f"?marca={args.marca}" if args.marca else "")
    clave_tema = "portal-asesor:tema" + (f":{args.marca}" if args.marca else "")

    def abrir(navegador, ancho=1440):
        ctx = navegador.new_context(viewport={"width": ancho, "height": 900 if ancho > 800 else 844}, service_workers="block")
        ctx.add_init_script(f"localStorage.setItem('portal-asesor:idioma','es'); localStorage.setItem('{clave_tema}','dark');")
        p = ctx.new_page()
        p.on("console", lambda m: errores.append(f"{m.type}: {m.text}") if m.type == "error" else None)
        p.on("pageerror", lambda e: errores.append(f"pageerror: {e}"))
        p.goto(base + "#ingreso")
        p.click("#entrar-asesor")
        p.wait_for_selector("#nav-clientes", state="attached")
        return ctx, p

    with sync_playwright() as pw:
        nav = pw.chromium.launch(channel="chrome")

        print("Asesor, escritorio")
        ctx, p = abrir(nav)
        p.evaluate("location.hash='panel'")
        p.wait_for_selector("#panel-parte")
        verificar(p.locator('#panel-parte a[href="#fichas"]').count() == 1, "el Panel avisa de las fichas del mes")

        p.evaluate("location.hash='clientes'")
        p.wait_for_selector("#buscar-cliente")
        p.select_option("#filtro-perfil", "conservador")
        p.wait_for_timeout(300)
        filas = p.locator("#zona-tabla-clientes tbody tr").count()
        p.click("#clientes-fichas")
        p.wait_for_selector(".vista-fichas")
        hojas = p.locator(".ficha-hoja").count()
        verificar(hojas == filas > 0, f"el lote respeta el perfil elegido en Clientes ({filas} filas, {hojas} fichas)")
        ids = p.evaluate("[...document.querySelectorAll('.vista-fichas [id]')].filter(e => !(e instanceof SVGElement)).map(e => e.id)")
        verificar(len(ids) == len(set(ids)), "sin ids repetidos en el lote")
        verificar(p.locator(".ficha-hoja .ficha-comparar").count() == hojas, "cada ficha del lote trae la cartera contra el mercado")
        verificar(p.locator(".ficha-hoja .segmentado, .ficha-hoja input").count() == 0, "el lote no trae controles")
        n = paginas_pdf(p, "lote")
        if n is not None:
            verificar(n == 2 * hojas, f"el PDF del lote tiene dos hojas por cliente ({n} para {hojas})")
        p.select_option("#lote-perfil", "todos")
        p.wait_for_timeout(1200)
        todas = p.locator(".ficha-hoja").count()
        verificar(todas > hojas, f"con todos los perfiles vuelven todas ({todas})")

        p.evaluate("location.hash='clientes'")
        p.wait_for_selector("#filtro-perfil")
        p.select_option("#filtro-perfil", "todos")
        p.wait_for_timeout(300)
        en_lista = p.locator('#zona-tabla-clientes tbody tr:has(a[href$="-c03"]) td').nth(3).inner_text().strip()
        p.evaluate("location.hash='ficha-c03'")
        p.wait_for_selector("#ficha-comparar")
        en_ficha = p.locator("#ficha-rend-anio .kpi-valor").inner_text().strip()
        verificar(en_lista == en_ficha, f"mismo rendimiento del año en la lista y en la ficha ({en_lista} / {en_ficha})")
        veredicto = p.inner_text("#ficha-comp-veredicto")
        verificar(veredicto.startswith(("Le ganó", "Quedó")), f"la ficha dice si le ganó al mercado («{veredicto}»)")
        verificar(p.locator("#ficha-comparar .comp-fila").count() == 4, "cartera, inflación, dólar y plazo fijo")
        p.click("#ficha-moneda-USD")
        p.wait_for_timeout(500)
        verificar("inflación" in p.inner_text("#ficha-comp-veredicto"), "en dólares el veredicto sigue usando la vara del cliente")
        p.click("#ficha-moneda-ARS")
        p.wait_for_timeout(300)
        p.select_option("#ficha-vara", "mixto_usd")
        p.wait_for_timeout(500)
        verificar("50 % bonos" in p.inner_text("#ficha-comp-veredicto"), "con la vara compuesta el veredicto la usa")
        p.click("#ficha-comp-sp500")
        p.wait_for_timeout(400)
        verificar("base 100" in p.inner_text("#ficha-evolucion"), "el gráfico pasa a base 100 al sumar el S&P 500")
        p.select_option("#ficha-vara", "perfil")
        p.click("#ficha-comp-sp500")
        n = paginas_pdf(p, "ficha")
        if n is not None:
            verificar(n == 2, f"la ficha en PDF sale en dos hojas ({n})")
        ctx.close()

        print("Asesor, celular")
        ctx, p = abrir(nav, 390)
        p.evaluate("location.hash='ficha-c03'")
        p.wait_for_selector("#ficha-movimientos")
        sobra = p.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        verificar(sobra <= 0, f"sin scroll horizontal en el celular ({sobra}px)")
        alto = p.evaluate("document.getElementById('ficha-movimientos').getBoundingClientRect().height")
        verificar(alto < 1100, f"los movimientos van compactos en el celular ({alto:.0f}px)")
        ctx.close()
        nav.close()
    srv.shutdown()

    verificar(not errores, "sin errores de consola: " + "; ".join(errores[:3]))
    print(f"\n{len(fallas)} fallas")
    return 1 if fallas else 0


if __name__ == "__main__":
    sys.exit(main())
