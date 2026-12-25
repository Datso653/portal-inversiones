"""Alertas del panel, registro de accesos y envío automático, en Chrome real. Levanta su propio servidor.

    python tests/e2e_libro.py [carpeta_capturas]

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
    base = f"http://127.0.0.1:{srv.server_port}/"

    def foto(pg, selector, nombre):
        if capturas:
            pg.locator(selector).screenshot(path=str(capturas / f"{nombre}.png"))

    def sin_desborde(pg, donde):
        ancho = pg.evaluate("[document.documentElement.scrollWidth, innerWidth]")
        verificar(ancho[0] <= ancho[1] + 1, f"{donde}: sin scroll horizontal {ancho}")

    with sync_playwright() as p:
        nav = p.chromium.launch(channel="chrome")
        pg = abrir(nav, base)
        pg.goto(base + "#ingreso"); pg.click("#entrar-asesor"); pg.wait_for_selector(".banner")

        print("== Alertas del panel")
        pg.evaluate("location.hash='panel'"); pg.wait_for_selector("#panel-libro")
        for b in ("cobran", "caja", "conc"):
            verificar(pg.locator(f"#libro-{b}").count() == 1, f"panel: bloque {b}")
        texto = pg.inner_text("#panel-libro")
        verificar("{" not in texto and "NaN" not in texto and "undefined" not in texto, "panel: sin textos rotos")
        print("   " + texto.replace("\n", " | "))
        foto(pg, "#panel-libro", "panel-libro")

        print("== Envío automático")
        pg.evaluate("location.hash='trimestre'"); pg.wait_for_selector("#tri-envio-auto")
        pg.select_option("#envauto-frec-c02", "trimestral")
        pg.select_option("#envauto-frec-c03", "mensual")
        fila = pg.inner_text("#tri-envio-auto")
        verificar("5-ene-2027" in fila and "2 de " in fila, "envíos: la fecha del próximo y el contador")
        pg.click("#envauto-ver-c02"); pg.wait_for_selector("#envauto-mail")
        pg.fill("#envauto-mensaje", "Te dejo el trimestre. Cualquier duda me llamás.")
        mail = pg.inner_text("#envauto-mail")
        verificar("me llamás" in mail and "oct–dic 2026" in mail and "{" not in mail, "envíos: vista previa con período y mensaje")
        foto(pg, "#tri-envio-auto", "envio-automatico")
        pg.reload(); pg.wait_for_selector("#entrar-asesor, #tri-envio-auto")
        if pg.locator("#entrar-asesor").count():
            pg.click("#entrar-asesor"); pg.wait_for_selector(".banner"); pg.evaluate("location.hash='trimestre'")
        pg.wait_for_selector("#tri-envio-auto")
        verificar(pg.input_value("#envauto-frec-c02") == "trimestral", "envíos: la elección sobrevive a recargar")

        print("== Registro de accesos")
        for ruta, sel in (("cliente-c02", ".vista-cliente"), ("ficha-c03", "#ficha-ultimo-acceso"), ("ficha-c03", "#ficha-ultimo-acceso")):
            pg.evaluate(f"location.hash='{ruta}'"); pg.wait_for_timeout(600)
        verificar("todavía no abrió" in pg.inner_text("#ficha-ultimo-acceso"), "ficha: avisa que el cliente no abrió su enlace")
        token = pg.evaluate("async () => (await import('./js/enlaces.js')).crearToken('c03', '2026q3')")
        limpio = abrir(nav, base)
        limpio.goto(base + f"#t-{token}"); limpio.wait_for_selector("#foto-valor")
        acceso = limpio.evaluate("JSON.parse(localStorage.getItem('portal-asesor:accesos'))")
        verificar(bool(acceso) and acceso[0]["via"] == "enlace" and acceso[0]["cliente"] == "c03", "enlace: queda anotado sin ingresar")
        limpio.evaluate("location.hash='ingreso'"); limpio.wait_for_selector("#entrar-asesor"); limpio.click("#entrar-asesor"); limpio.wait_for_selector(".banner")
        limpio.evaluate("location.hash='ficha-c03'"); limpio.wait_for_selector("#ficha-ultimo-acceso")
        verificar("última vez" in limpio.inner_text("#ficha-ultimo-acceso"), "ficha: muestra cuándo abrió el enlace")
        limpio.evaluate("location.hash='usuarios'"); limpio.wait_for_selector("#usuarios-accesos")
        registro = limpio.inner_text("#usuarios-accesos")
        verificar("abrió su enlace" in registro and "vio la cartera de" in registro, "usuarios: el registro tiene las dos vías")
        foto(limpio, "#usuarios-accesos", "accesos")

        print("== Celular")
        movil = abrir(nav, base, 390)
        movil.goto(base + "#ingreso"); movil.click("#entrar-asesor"); movil.wait_for_selector(".banner")
        for ruta, sel in (("panel", "#panel-libro"), ("trimestre", "#tri-envio-auto"), ("usuarios", "#usuarios-accesos")):
            movil.evaluate(f"location.hash='{ruta}'"); movil.wait_for_selector(sel); movil.wait_for_timeout(400)
            sin_desborde(movil, ruta)
        movil.evaluate("location.hash='panel'"); movil.wait_for_selector("#panel-libro"); foto(movil, "#panel-libro", "panel-libro-celular")

        nav.close()
    srv.shutdown()
    verificar(not errores, f"sin errores de página {errores[:3]}")
    print(f"\n{len(fallas)} fallas")
    return 1 if fallas else 0


if __name__ == "__main__":
    carpeta = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    if carpeta:
        carpeta.mkdir(parents=True, exist_ok=True)
    sys.exit(main(carpeta))
