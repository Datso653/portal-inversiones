"""Lee una planilla «Detalle de resultados» con el mismo puente que usa el navegador y guarda el resultado en JSON.

Así la ficha abre la planilla al instante, sin esperar al motor en el navegador (que se carga solo si hay que
recalcular, por ejemplo al anotar un ingreso de títulos que faltaba).

    python herramientas/precalcular_planilla.py <planilla.xlsx> <salida.json>
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

PY = Path(__file__).resolve().parents[1] / "py"
sys.path.insert(0, str(PY))
import puente  # noqa: E402


def precalcular(xlsx: Path) -> str:
    """JSON compacto del informe (el mismo que devuelve el navegador)."""
    informe = json.loads(puente.detalle(json.dumps({"archivo": str(xlsx)})))
    if not informe.get("ok"):
        raise ValueError(f"{xlsx.name}: {informe.get('error')}")
    return json.dumps(informe, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    origen, destino = Path(sys.argv[1]), Path(sys.argv[2])
    destino.write_text(precalcular(origen), encoding="utf-8")
    print(f"OK {destino} · {destino.stat().st_size / 1024:.0f} KB")
