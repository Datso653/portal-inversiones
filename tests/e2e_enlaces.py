"""Sección Enlaces: crear, copiar, abrir como el cliente, reemplazar y anular. Levanta su propio servidor.

    python tests/e2e_enlaces.py [carpeta_capturas]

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


def main(capturas: Path | None) -> int:
    http.server.ThreadingHTTPServer.request_queue_size = 128
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Servidor, directory=str(APP)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/?marca=verde"

    def foto(pg, nombre):
        if capturas:
            pg.screenshot(path=str(capturas / f"{nombre}.png"))

    with sync_playwright() as p:
        nav = p.chromium.launch(channel="chrome")
        pg = abrir(nav, base, 1366)
        pg.context.grant_permissions(["clipboard-read", "clipboard-write"])
        pg.goto(base + "#ingreso"); pg.click("#entrar-asesor"); pg.wait_for_selector(".banner")

        print("== El asesor arma los enlaces")
        pg.click("a[href='#enlaces']"); pg.wait_for_selector("#enl-crear-c03")
        pg.click("#enl-crear-c03"); pg.wait_for_selector("#enl-copiar-c03")
        verificar(pg.inner_text("#enl-estado-c03") == "Vigente", "c03 queda vigente")
        pg.click("#enl-copiar-c03"); pg.wait_for_timeout(200)
        primero = pg.evaluate("navigator.clipboard.readText()")
        verificar("?marca=verde#c-c03-1-" in primero, "el link copiado conserva la marca")
        pg.click("#enl-mensaje-c03"); pg.wait_for_timeout(200)
        mensaje = pg.evaluate("navigator.clipboard.readText()")
        verificar(primero in mensaje and "{" not in mensaje, "el mensaje trae el link y no tiene textos rotos")
        pg.click("#enl-crear-todos"); pg.wait_for_selector("#enl-copiar-c02")
        verificar(pg.locator("#enl-crear-todos").count() == 0, "crear los que faltan: no queda ninguno")
        pg.wait_for_timeout(400); foto(pg, "enlaces")

        print("== El cliente lo abre, sin ingresar")
        cliente = abrir(nav, base, 390)
        cliente.goto(primero); cliente.wait_for_selector("#enlace-ficha")
        texto = cliente.inner_text("body")
        nombre = pg.evaluate("async () => (await import('./js/datos.js')).obtenerCliente('c03').nombre")
        otros = pg.evaluate("async () => (await import('./js/datos.js')).obtenerClientes().filter((c) => c.id !== 'c03').map((c) => c.nombre)")
        verificar(nombre in texto and not [n for n in otros if n in texto], "ve su ficha y a ningún otro cliente")
        verificar("NaN" not in texto and "undefined" not in texto, "sin textos rotos")
        verificar(cliente.locator("#lateral").is_hidden() and cliente.locator("#tri-guion, #ficha-ultimo-acceso").count() == 0, "sin menú ni cosas del asesor")
        ancho = cliente.evaluate("[document.documentElement.scrollWidth, innerWidth]")
        verificar(ancho[0] <= ancho[1] + 1, f"celular: sin scroll horizontal {ancho}")
        cliente.wait_for_timeout(400); foto(cliente, "enlace-celular")
        cliente.goto(primero.replace("c-c03", "c-c02")); cliente.wait_for_selector("#enlace-alterado")
        verificar(True, "cambiar el cliente en la dirección no abre la cartera de otro")
        cliente.goto(base + "#enlaces"); cliente.wait_for_selector("#entrar-asesor")
        verificar(True, "sin ingresar no se llega a la sección Enlaces")

        print("== Reemplazar y anular (mismo navegador)")
        visita = pg.context.new_page()
        visita.goto(primero); visita.wait_for_selector("#enlace-ficha")
        pg.click("#enl-nuevo-c03"); pg.wait_for_timeout(300)
        visita.reload(); visita.wait_for_selector("#enlace-anulado")
        verificar(True, "al hacer uno nuevo, el anterior deja de abrir")
        pg.click("#enl-copiar-c03"); pg.wait_for_timeout(200)
        segundo = pg.evaluate("navigator.clipboard.readText()")
        visita.goto(segundo); visita.wait_for_selector("#enlace-ficha")
        verificar(True, "el nuevo abre")
        pg.reload(); pg.wait_for_selector("#entrar-asesor, #enl-anular-c03")
        if pg.locator("#entrar-asesor").count():
            pg.click("#entrar-asesor"); pg.wait_for_selector(".banner"); pg.evaluate("location.hash='enlaces'"); pg.wait_for_selector("#enl-anular-c03")
        verificar("Todavía" not in pg.locator("tr", has=pg.locator("#enl-estado-c03")).inner_text(), "la lista muestra cuándo entró")
        pg.click("#enl-anular-c03"); pg.wait_for_timeout(300)
        visita.reload(); visita.wait_for_selector("#enlace-anulado")
        verificar(pg.inner_text("#enl-estado-c03") == "Anulado", "anulado: deja de abrir y queda marcado")

        verificar(not errores, f"sin errores de página {errores[:3]}")
        nav.close()
    print(f"\n{len(fallas)} fallas")
    return 1 if fallas else 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1]) if len(sys.argv) > 1 else None))
