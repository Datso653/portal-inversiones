"""La revisión trimestral de punta a punta (Playwright, Chrome real). Levanta su propio servidor.

    python tests/e2e_revision.py

Un solo número en Mi cartera, la ficha y la lista; el guion del asesor; la plata que sale y vuelve en Revisar;
el enlace del trimestre con su ficha cortada al cierre; y la vista del cliente en el celular. Sale con 1 si algo falló.
"""

from __future__ import annotations

import functools
import http.server
import sys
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


def abrir(nav, base, ancho=1280):
    ctx = nav.new_context(viewport={"width": ancho, "height": 900 if ancho > 800 else 844}, service_workers="block")
    ctx.add_init_script("localStorage.setItem('portal-asesor:idioma','es'); localStorage.setItem('portal-asesor:tema','dark');")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errores.append(str(e)[:200]))
    pg.on("console", lambda m: errores.append(m.text[:200]) if m.type == "error" else None)
    return pg


def main() -> int:
    http.server.ThreadingHTTPServer.request_queue_size = 128
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Servidor, directory=str(APP)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/"
    with sync_playwright() as p:
        nav = p.chromium.launch(channel="chrome")
        pg = abrir(nav, base)
        pg.goto(base + "#ingreso"); pg.click("#entrar-asesor"); pg.wait_for_selector(".banner")

        print("== Un solo número")
        for cid in ("c02", "c03", "c07"):
            pg.evaluate(f"location.hash='ficha-{cid}'"); pg.wait_for_selector("#ficha-rend-anio"); pg.click("#ficha-moneda-USD")
            pg.wait_for_timeout(250)
            ficha = pg.inner_text("#ficha-rend-anio .kpi-valor").strip()
            pg.evaluate(f"location.hash='resumen-{cid}'"); pg.wait_for_selector("#periodo-ytd"); pg.click("#periodo-ytd"); pg.wait_for_timeout(250)
            cartera = pg.inner_text("#foto-relato-rend").strip()
            verificar(ficha == cartera, f"{cid}: ficha {ficha} = Mi cartera {cartera} (en el año, USD)")

        print("== Guion")
        pg.evaluate("location.hash='guion-c06'"); pg.wait_for_selector(".vista-guion")
        texto = pg.inner_text(".vista-guion")
        verificar(pg.locator("#guion-frases li").count() >= 3, "guion: frases para arrancar")
        verificar(pg.locator(".guion-r-futuros").count() == 1 and pg.locator(".guion-r-caucion").count() == 1, "guion: futuros y cauciones para revisar")
        verificar(pg.locator("#guion-preguntas dt").count() == 5, "guion: las cinco preguntas con su respuesta")
        verificar("{" not in texto, "guion: sin textos rotos")

        print("== Revisar: plata que sale y vuelve")
        pg.evaluate("location.hash='revisar-c02'"); pg.wait_for_selector("#revisar-periodo"); pg.select_option("#revisar-periodo", "inicio")
        pg.wait_for_selector("#revisar-idas")
        antes = pg.inner_text("#revisar-despues-USD .kpi-valor")
        pg.click("#ida-vuelta-marcar-0"); pg.wait_for_timeout(300)
        despues = pg.inner_text("#revisar-despues-USD .kpi-valor")
        verificar(antes != despues and pg.locator("#revisar-idas").count() == 0, f"revisar: marcar la ida y vuelta cambia el rendimiento ({antes} → {despues})")
        pg.evaluate("localStorage.removeItem('portal-asesor:reclasificaciones')")

        print("== Enlace del tercer trimestre (celular)")
        token = pg.evaluate("async () => (await import('./js/enlaces.js')).crearToken('c03', '2026q3')")
        movil = abrir(nav, base, 390)
        movil.goto(base + f"#t-{token}"); movil.wait_for_selector("#foto-valor")
        verificar(movil.locator("#foto-comparado").count() == 1, "enlace: el mismo trimestre del año anterior")
        verificar(movil.locator("#foto-mas-fondos").count() == 1, "enlace: los fondos de más, detrás de «Más fondos»")
        ancho = movil.evaluate("[document.documentElement.scrollWidth, innerWidth]")
        verificar(ancho[0] <= ancho[1] + 1, f"enlace: sin scroll horizontal en el celular {ancho}")
        movil.click("#enlace-ver-ficha"); movil.wait_for_selector("#enlace-ficha")
        cab = movil.inner_text(".enlace-ficha-cab")
        verificar("25-sept-2026" in cab or "25-sep-2026" in cab, f"enlace: la ficha cortada al cierre del trimestre ({cab.splitlines()[1] if len(cab.splitlines()) > 1 else cab})")
        verificar(movil.locator("#ficha-dolares, #ficha-sumo, #ficha-lo-que-ve").count() == 0, "enlace: nada de lo del asesor")
        nav.close()
    verificar(not errores, f"sin errores de consola: {errores[:3] or 'ninguno'}")
    print(f"\n{len(fallas)} fallas")
    return 1 if fallas else 0


if __name__ == "__main__":
    sys.exit(main())
