"""Genera las siluetas del maniquí (modules/body/models/*.svg) a partir de proporciones corporales.

Son dibujos propios, publicados con la licencia del proyecto. Para ajustar una silueta, cambia sus
medidas aquí y ejecuta:  python3 tools/silhouettes.py
Unidades: lienzo de 200 × 500, centro en x = 100. Cada punto es (distancia al centro, altura).
"""
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'modules' / 'body' / 'models'
CX = 100

# Medio ancho del cuerpo en cada zona y separación de los brazos.
MODELS = {
    'hombre':       dict(head=(22, 30), neck=9.5, trap=31, shoulder=46, chest=40, waist=34, hips=37, thigh=35, knee=14, calf=15, ankle=7, arm=14, arm_gap=9),
    'mujer':        dict(head=(20, 28), neck=7.5, trap=26, shoulder=39, chest=36, waist=28, hips=40, thigh=38, knee=14, calf=14, ankle=6.5, arm=11.5, arm_gap=8),
    'mujer-curvas': dict(head=(21, 29), neck=8.5, trap=29, shoulder=43, chest=44, waist=38, hips=50, thigh=48, knee=17, calf=17, ankle=7.5, arm=13.5, arm_gap=9),
}


def smooth(points):
    """Curva cerrada suave que pasa por todos los puntos (Catmull-Rom → Bézier)."""
    n = len(points)
    d = f'M{points[0][0]:.1f},{points[0][1]:.1f}'
    for i in range(n):
        p0, p1, p2, p3 = points[i - 1], points[i], points[(i + 1) % n], points[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f' C{c1[0]:.1f},{c1[1]:.1f} {c2[0]:.1f},{c2[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}'
    return d + 'Z'


def body(m):
    # Mitad derecha del tronco y la pierna, de la base del cuello a la entrepierna.
    leg_c = (m['hips'] + 2) / 2  # centro de cada pierna a la altura del muslo
    right = [
        (m['neck'], 66), (m['neck'], 80), (m['trap'], 88), (m['shoulder'] - 2, 95), (m['shoulder'], 106),
        (m['chest'] + 1, 126), (m['chest'], 140), ((m['chest'] + m['waist']) / 2, 162), (m['waist'], 186),
        ((m['waist'] + m['hips']) / 2, 212), (m['hips'], 236), (m['thigh'] + 0.5, 258), (m['thigh'], 280),
        (leg_c + m['knee'], 360), (leg_c + m['calf'] + 1, 398), (leg_c + m['ankle'] + 1, 462),
        (leg_c + m['ankle'] + 6, 481), (leg_c + m['ankle'] + 5, 492), (leg_c - 1, 495),
        (leg_c - m['ankle'] - 1, 488), (leg_c - m['ankle'], 462), (leg_c - m['calf'] + 2, 398),
        (leg_c - m['knee'] + 1, 360), (2.5, 282), (0, 254),
    ]
    left = [(-x, y) for x, y in reversed(right[:-1])]
    return smooth([(CX + x, y) for x, y in right + left])


def arm(m, side):
    # Brazo caído, algo separado del cuerpo desde la axila, con la mano al final.
    s, w, g = m['shoulder'], m['arm'], m['arm_gap']
    hip_out = max(m['hips'], m['waist'] + 4) + g
    elbow = max(s + 6, m['waist'] + g + w)
    wrist = w * 0.6
    pts = [
        (s - 8, 90), (s + 4, 99), (s + 7, 130), (elbow + 1, 185),
        (hip_out + wrist, 248), (hip_out + wrist + 2.5, 262), (hip_out + wrist + 1, 286), (hip_out + wrist / 2, 296),
        (hip_out - 1.5, 286), (hip_out - 1, 262), (hip_out, 248), (elbow - w, 185),
        (m['chest'] + g * 0.6, 140), (s - 10, 112),
    ]
    return smooth([(CX + side * x, y) for x, y in pts])


def svg(m):
    rx, ry = m['head']
    head = f'<ellipse cx="{CX}" cy="{12 + ry}" rx="{rx}" ry="{ry}"/>'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="500" viewBox="0 0 200 500">'
            f'<g fill="#000">{head}<path d="{body(m)}"/><path d="{arm(m, 1)}"/><path d="{arm(m, -1)}"/></g></svg>\n')


if __name__ == '__main__':
    for name, m in MODELS.items():
        (OUT / f'{name}.svg').write_text(svg(m))
        print('escrita', OUT / f'{name}.svg')
