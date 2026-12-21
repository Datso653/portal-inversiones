"""Genera los íconos de la app instalable (PNG) a partir del isotipo del portal: cuadrado punteado con la línea ámbar.

    python herramientas/generar_iconos.py        # escribe iconos/*.png (necesita Pillow)

Salen cuatro archivos: 192 y 512 (cualquier uso), 512 "maskable" (con margen de seguridad para que Android lo recorte
en círculo o gota sin cortar el dibujo) y el de 180 para la pantalla de inicio del iPhone.
"""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw

DESTINO = Path(__file__).resolve().parents[1] / "iconos"
FONDO = (8, 9, 9, 255)          # --bg oscuro
TRAZO = (226, 226, 218, 255)    # el cuadrado punteado (texto claro)
AMBAR = (237, 145, 63, 255)
SUPER = 4                       # se dibuja 4 veces más grande y se reduce: bordes suaves


def contorno_redondeado(x0, y0, x1, y1, radio, paso=2.0):
    """Puntos de un rectángulo de esquinas redondeadas, recorridos a distancia pareja."""
    puntos = []
    esquinas = [(x1 - radio, y0 + radio, -90), (x1 - radio, y1 - radio, 0), (x0 + radio, y1 - radio, 90), (x0 + radio, y0 + radio, 180)]
    for cx, cy, desde in esquinas:
        for k in range(0, 91, 3):
            a = math.radians(desde + k)
            puntos.append((cx + radio * math.cos(a), cy + radio * math.sin(a)))
    cerrado = puntos + [puntos[0]]
    salida = [cerrado[0]]
    for (xa, ya), (xb, yb) in zip(cerrado, cerrado[1:]):
        largo = math.hypot(xb - xa, yb - ya)
        for k in range(1, int(largo / paso) + 1):
            salida.append((xa + (xb - xa) * k * paso / largo, ya + (yb - ya) * k * paso / largo))
    return salida


def dibujar_isotipo(d: ImageDraw.ImageDraw, lado: float, desde_x: float, desde_y: float):
    """El isotipo del portal (viewBox 40×40) escalado a `lado` píxeles."""
    u = lado / 40
    puntos = contorno_redondeado(desde_x + 3 * u, desde_y + 3 * u, desde_x + 37 * u, desde_y + 37 * u, 7 * u)
    trazo, hueco, ancho = 4.2 * u, 3.4 * u, 1.6 * u
    recorrido = 0.0
    previo = puntos[0]
    for p in puntos[1:]:
        recorrido += math.hypot(p[0] - previo[0], p[1] - previo[1])
        previo = p
        if recorrido % (trazo + hueco) < trazo:
            d.ellipse([p[0] - ancho / 2, p[1] - ancho / 2, p[0] + ancho / 2, p[1] + ancho / 2], fill=TRAZO)
    linea = [(10, 26), (16.5, 19), (22, 23.5), (30.5, 13)]
    d.line([(desde_x + x * u, desde_y + y * u) for x, y in linea], fill=AMBAR, width=round(2.2 * u), joint="curve")
    for x, y in (linea[0], linea[-1]):
        r = 1.1 * u
        d.ellipse([desde_x + x * u - r, desde_y + y * u - r, desde_x + x * u + r, desde_y + y * u + r], fill=AMBAR)
    r = 2.3 * u
    d.ellipse([desde_x + 30.5 * u - r, desde_y + 13 * u - r, desde_x + 30.5 * u + r, desde_y + 13 * u + r], fill=AMBAR)


def icono(lado: int, proporcion: float, redondeado: bool) -> Image.Image:
    """`proporcion`: cuánto del lado ocupa el isotipo. `redondeado`: esquinas transparentes (íconos "any")."""
    grande = lado * SUPER
    imagen = Image.new("RGBA", (grande, grande), (0, 0, 0, 0))
    d = ImageDraw.Draw(imagen)
    if redondeado:
        d.rounded_rectangle([0, 0, grande - 1, grande - 1], radius=grande * 0.22, fill=FONDO)
    else:
        d.rectangle([0, 0, grande, grande], fill=FONDO)
    interior = grande * proporcion
    dibujar_isotipo(d, interior, (grande - interior) / 2, (grande - interior) / 2)
    return imagen.resize((lado, lado), Image.LANCZOS)


def generar() -> None:
    DESTINO.mkdir(exist_ok=True)
    pedidos = {"icono-192.png": (192, 0.64, True), "icono-512.png": (512, 0.64, True),
               "icono-maskable-512.png": (512, 0.5, False), "apple-touch-icon.png": (180, 0.62, False)}
    for nombre, (lado, proporcion, redondeado) in pedidos.items():
        icono(lado, proporcion, redondeado).save(DESTINO / nombre, optimize=True)
        print(f"iconos/{nombre} ({lado}×{lado})")


if __name__ == "__main__":
    generar()
