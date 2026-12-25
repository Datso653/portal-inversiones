"""Dólar de valuación, renta mixta, Revisar y perfiles (Playwright, Chrome real).

    python -m http.server 8765 --bind 127.0.0.1     (desde app/, en otra terminal)
    python tests/e2e_v5.py [--fixture] [--marca <id>]

Sin --fixture usa datos.json tal cual si ya trae `historia.oficial`; si no, lo completa en memoria.
Deja las capturas en ../capturas/v5/ (o ../capturas/v5/<marca>/) y sale con código 1 si algo falló.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from e2e_v4 import abrir, como_asesor, como_cliente, errores, fallas, sin_desborde, verificar  # noqa: E402
import e2e_v4  # noqa: E402
from fixture_contrato import con_contrato  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
BASURA = re.compile(r"NaN|undefined|Infinity|\bnull\b|\{\w+\}|revisar\.[a-z]|dolar\.[a-z]|perfil\.[a-z]")


def limpio(p, donde: str) -> None:
    hallado = BASURA.search(p.inner_text("#vista"))
    verificar(not hallado, f"{donde}: sin textos rotos" + (f" ({hallado.group(0)})" if hallado else ""))
    sin_desborde(p, donde)


def mi_cartera(p, cliente: str, marca: str) -> None:
    como_cliente(p, cliente)
    linea = p.inner_text(".foto-hero .linea-dolar")
    verificar(bool(re.search("oficial|official|MEP", linea)), f"{cliente}: aclara el dólar ({linea})")
    verificar(p.locator(".selector-dolar").count() == 0, f"{cliente}: el cliente no ve el selector")
    verificar(p.locator("#foto-perfil").count() == 1, f"{cliente}: línea del perfil")
    p.click("#periodo-ytd")  # la historia de los fondos puede ser más corta que la cuenta
    mixta = p.locator(".foto-comparar button[id^=comparar-mixta][aria-pressed=true]").count()
    sp = p.get_attribute("#comparar-sp500", "aria-pressed")
    verificar(mixta == 1 and sp == "true", f"{cliente}: arranca con S&P 500 y renta mixta")
    p.click("#preg-contra")
    limpio(p, f"mi cartera {cliente}")
    e2e_v4.foto(p, f"micartera-{cliente}-{marca}")


def recorrer(p, marca: str, datos: dict) -> None:
    persona = next(c for c in datos["clientes"] if c.get("dolar_valuacion") == "oficial")["id"]
    empresa = next(c for c in datos["clientes"] if c.get("soja"))["id"]
    como_asesor(p)
    verificar(p.locator("#nav-revisar").count() == 1, "Revisar está en el menú")
    p.goto(e2e_v4.URL + "#panel")
    p.wait_for_selector("#panel-dolar")
    limpio(p, "panel")

    p.goto(e2e_v4.URL + f"#cliente-{persona}")
    p.wait_for_selector("#kpi-twr")
    p.click("#moneda-USD")
    oficial = p.inner_text("#valor-usd")
    p.select_option(f"#dolar-{persona}", "mep")
    verificar(p.inner_text("#valor-usd") != oficial, "ficha: el selector cambia los dólares")
    verificar("MEP" in p.inner_text(".linea-dolar"), "ficha: aclaración MEP")
    p.select_option(f"#dolar-{persona}", "blue")
    verificar("blue" in p.inner_text(".linea-dolar") and p.inner_text("#valor-usd") not in (oficial,), "ficha: al blue")
    opciones = p.eval_on_selector_all(f"#dolar-{persona} option", "os => os.map(o => [o.value, o.disabled])")
    verificar(len(opciones) == 7 and sum(1 for _, d in opciones if not d) >= 6, f"ficha: los 7 dólares en el selector ({opciones})")
    p.select_option(f"#dolar-{persona}", "oficial")
    verificar(p.inner_text("#valor-usd") == oficial, "ficha: vuelve a oficial")
    limpio(p, "ficha")
    e2e_v4.foto(p, f"ficha-{marca}")
    p.click("#moneda-ARS")

    p.click("#revisar-movimientos")
    p.wait_for_selector("#revisar-movimientos")
    p.wait_for_selector("#revisar-rend")
    p.goto(e2e_v4.URL + f"#revisar-{empresa}")
    p.wait_for_selector("#revisar-avisos")
    verificar(p.input_value("#revisar-cliente") == empresa, "revisar: abre el cliente pedido")
    verificar(p.locator(f"#avisos-{empresa} li").count() > 0, "revisar: hay avisos de la empresa")
    verificar(p.locator("#revisar-instrumentos tbody tr").count() > 0, "revisar: qué tocó en el período")
    antes, despues = p.inner_text("#revisar-antes-ARS .kpi-valor"), p.inner_text("#revisar-despues-ARS .kpi-valor")
    verificar(antes == despues, "revisar: sin reclasificar, antes = después")
    p.select_option("#revisar-filtro", "externos")
    selector = p.locator("#revisar-movimientos select.control[id^=tipo-]").first
    ident = selector.get_attribute("id")
    original = selector.input_value()
    selector.select_option("transferencia_interna")
    p.wait_for_selector("#deshacer-todo")
    cambiado = p.inner_text("#revisar-despues-ARS .kpi-valor")
    verificar(cambiado != antes and p.inner_text("#revisar-antes-ARS .kpi-valor") == antes,
              f"revisar: reclasificar cambia el rendimiento ({antes} → {cambiado})")
    limpio(p, "revisar")
    e2e_v4.foto(p, f"revisar-{marca}")
    p.click(f"#{ident.replace('tipo', 'deshacer')}")
    p.wait_for_selector("#deshacer-todo", state="detached")
    verificar(p.input_value(f"#{ident}") == original and p.inner_text("#revisar-despues-ARS .kpi-valor") == antes, "revisar: deshacer")
    p.locator(f"#{ident}").select_option("transferencia_interna")
    p.click("#deshacer-todo")
    verificar(p.inner_text("#revisar-despues-ARS .kpi-valor") == antes, "revisar: deshacer todo")
    p.select_option("#revisar-periodo", "inicio")
    limpio(p, "revisar desde el inicio")

    p.goto(e2e_v4.URL + "#trimestre")
    p.wait_for_selector(f"#copiar-{persona}")
    fila = p.locator("tr", has=p.locator(f"#copiar-{persona}"))
    en_oficial = fila.inner_text()
    p.select_option(f"#dolar-{persona}", "mep")
    p.wait_for_function(f"document.getElementById('dolar-{persona}').value === 'mep'")
    p.wait_for_selector(f"#copiar-{persona}")
    verificar(fila.inner_text() != en_oficial, "trimestre: el dólar cambia el rendimiento")
    p.select_option(f"#dolar-{persona}", "oficial")
    p.wait_for_selector(f"#copiar-{persona}")
    limpio(p, "trimestre")
    e2e_v4.foto(p, f"trimestre-{marca}")

    p.goto(e2e_v4.URL + f"#reportes-{persona}")
    p.wait_for_selector("#hoja-reporte .linea-dolar")
    limpio(p, "reporte")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--fixture", action="store_true")
    ap.add_argument("--marca")
    args = ap.parse_args()
    salida = RAIZ.parent / "capturas" / "v5" / (args.marca or "")
    salida.mkdir(parents=True, exist_ok=True)
    e2e_v4.SALIDA = salida
    if args.marca:
        e2e_v4.URL = f"http://127.0.0.1:8765/?marca={args.marca}"
        e2e_v4.URL_BASE = e2e_v4.URL
    crudo = json.loads((RAIZ / "datos.json").read_text(encoding="utf-8"))
    real = bool(crudo.get("historia", {}).get("oficial")) and not args.fixture
    datos = crudo if real else con_contrato(crudo)
    texto = json.dumps(datos)
    print("datos:", "datos.json real" if real else "completados con el contrato de prueba")
    persona = next(c for c in datos["clientes"] if c.get("dolar_valuacion") == "oficial")["id"]
    empresa = next(c for c in datos["clientes"] if c.get("soja"))["id"]

    with sync_playwright() as pw:
        navegador = pw.chromium.launch(channel="chrome")
        for idioma, tema, ancho in [("es", "dark", 1440), ("es", "light", 390), ("en", "light", 1440), ("en", "dark", 390)]:
            marca = f"{idioma}-{tema}-{ancho}"
            print(f"== {marca}")
            for cliente in (persona, empresa):
                ctx, p = abrir(navegador, texto, ancho, idioma, tema)
                mi_cartera(p, cliente, marca)
                if ancho > 800 and tema == "dark":
                    p.emulate_media(media="print")
                    pdf = p.pdf(prefer_css_page_size=True, print_background=True)
                    (salida / f"micartera-{cliente}.pdf").write_bytes(pdf)
                    hojas = len(re.findall(rb"/Type\s*/Page\b", pdf))
                    verificar(hojas == 1, f"{cliente}: el PDF es de una hoja ({hojas})")
                ctx.close()
            ctx, p = abrir(navegador, texto, ancho, idioma, tema)
            recorrer(p, marca, datos)
            ctx.close()
        navegador.close()

    verificar(not errores, "sin errores ni avisos de consola: " + "; ".join(sorted(set(errores))[:6]))
    print(f"\n{len(fallas)} fallas")
    return 1 if fallas else 0


if __name__ == "__main__":
    sys.exit(main())
