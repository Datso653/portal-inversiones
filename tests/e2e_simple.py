"""Acceso simple: entrada con el logo, pasajes, tutorial y el enlace del cliente. Levanta su propio servidor.

    python tests/e2e_simple.py [carpeta_capturas] [marca]

Sale con 1 si algo falló.
"""

from __future__ import annotations

import functools
import http.server
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

from e2e_revision import APP, Servidor, abrir, errores, fallas, verificar


def recorrer(nav, base, ancho, capturas):
    donde = "celular" if ancho < 800 else "compu"
    pg = abrir(nav, base, ancho)

    def foto(nombre):
        if capturas:
            pg.screenshot(path=str(capturas / f"{donde}-{nombre}.png"))

    print(f"== {donde}: la entrada")
    pg.goto(base + "&intro=force&guia=force")
    pg.wait_for_selector("#entrada[data-lista]"); pg.wait_for_timeout(1200); foto("1-entrada")
    pg.wait_for_selector("#entrada", state="detached", timeout=8000)
    verificar(pg.evaluate("!document.documentElement.dataset.entrada"), "la entrada se va sola")
    pg.wait_for_timeout(900); foto("2-ingreso")

    print(f"== {donde}: la ficha y el tutorial")
    pg.click("#acceso-entrar"); pg.wait_for_selector("#tutorial", timeout=6000)
    titulos = []
    for n in range(12):
        pg.wait_for_timeout(750)
        titulos.append(pg.inner_text("#tutorial-titulo"))
        caja = pg.locator(".tutorial-tarjeta").bounding_box()
        alto = pg.viewport_size["height"]
        verificar(caja["x"] >= 0 and caja["x"] + caja["width"] <= ancho and caja["y"] >= 0 and caja["y"] + caja["height"] <= alto, f"paso {n + 1} entra en la pantalla: {titulos[-1]}")
        foto(f"3-tutorial-{n + 1}")
        pg.click("#tutorial-siguiente")
        if not pg.locator("#tutorial").count():
            break
    verificar(len(titulos) >= 5 and len(set(titulos)) == len(titulos), f"{len(titulos)} pasos distintos y termina solo")
    pg.evaluate("scrollTo(0, 0)"); pg.click("#abrir-tutorial"); pg.keyboard.press("Escape")
    verificar(pg.locator("#tutorial").count() == 0, "se vuelve a abrir con el botón y Esc lo cierra")
    pg.wait_for_timeout(500); foto("4-ficha")
    medidas = pg.evaluate("[document.documentElement.scrollWidth, innerWidth]")
    verificar(medidas[0] <= medidas[1] + 1, f"sin scroll horizontal {medidas}")
    logo, guia = pg.locator(".barra-logo > *").first.bounding_box(), pg.locator("#abrir-tutorial").bounding_box()
    verificar(logo["x"] + logo["width"] <= guia["x"] + 1, "el botón del tutorial no pisa el logo")
    antes = pg.inner_text("#ficha-tenencia")
    pg.locator("[id^='ficha-moneda-']").nth(1).click(); pg.wait_for_timeout(600)
    verificar(pg.inner_text("#ficha-tenencia") != antes, "cambiar de moneda cambia los números")
    texto = pg.inner_text("body")
    verificar(not any(x in texto for x in ("NaN", "undefined", "tuto.")), "sin textos rotos")

    print(f"== {donde}: el enlace del cliente")
    token = pg.evaluate("async () => (await import('./js/enlaces.js')).crearTokenCliente('c03', 1, '20991231')")
    otra = abrir(nav, base, ancho)
    pendientes = set()
    otra.on("request", lambda r: pendientes.add(r.url)); otra.on("requestfinished", lambda r: pendientes.discard(r.url))
    otra.goto(f"{base}&intro=force#c-{token}")
    otra.wait_for_selector("#entrada", state="detached", timeout=8000)
    try:
        otra.wait_for_selector("#enlace-ficha", timeout=10000)
    except Exception:
        print("  pendientes:", sorted(pendientes), "| pantalla:", otra.inner_text("body")[:200], "| errores:", errores[:3])
        raise
    otra.click("#abrir-tutorial"); otra.wait_for_selector("#tutorial"); otra.keyboard.press("Escape")
    verificar(True, "el enlace tiene la entrada y el tutorial")
    verificar(otra.locator("[id^='enlace-ficha-moneda-']").count() >= 3, "en el enlace también elige pesos o qué dólar")
    verificar(otra.locator("#ficha-vara").count() == 0, "en el enlace no está el selector de vara del asesor")
    otra.wait_for_timeout(700)
    if capturas:
        otra.screenshot(path=str(capturas / f"{donde}-5-enlace.png"))


def main(capturas: Path | None, marca: str) -> int:
    http.server.ThreadingHTTPServer.request_queue_size = 128
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Servidor, directory=str(APP)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/?marca={marca}"
    with sync_playwright() as p:
        nav = p.chromium.launch(channel="chrome")
        for ancho in (1366, 390):
            recorrer(nav, base, ancho, capturas)
        print("== Sin acceso simple no hay entrada")
        pg = abrir(nav, base)
        pg.goto(base.replace(f"marca={marca}", "marca=verde") + "&intro=force"); pg.wait_for_selector("h1")
        verificar(pg.locator("#entrada").count() == 0, "la demo de siempre abre directo")
        verificar(not errores, f"sin errores de página {errores[:3]}")
        nav.close()
    print(f"\n{len(fallas)} fallas")
    return 1 if fallas else 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1]) if len(sys.argv) > 1 else None, sys.argv[2] if len(sys.argv) > 2 else "simple"))
