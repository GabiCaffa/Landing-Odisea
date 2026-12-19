/**
 * Pasa el logo de ODISEA (PNG con fondo transparente) a un trazado SVG.
 *
 *   node scripts/logo-a-svg.mjs
 *
 * Agranda la máscara 8 veces con sharp (bordes suaves), la corta en 50%,
 * sigue el borde de cada forma y simplifica las líneas (Ramer-Douglas-Peucker).
 * Escribe src/components/nueva/logoTrazado.ts con un trazado por forma: así el
 * logo se dibuja con `currentColor` (blanco o negro) y no se pixela al agrandarlo.
 */
import sharp from "sharp";
import fs from "node:fs";

const ORIGEN = "src/assets/odisea-logo-black.png";
const ESCALA = 8;
const { data, info } = await sharp(ORIGEN)
  .extractChannel("alpha")
  .resize({ width: 500 * ESCALA, kernel: "lanczos3" })
  // Desenfoque antes de cortar: el PNG es chico y sus bordes tienen escalones.
  .blur(7)
  .raw()
  .toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const dentro = (x, y) => x >= 0 && y >= 0 && x < W && y < H && data[y * W + x] >= 128;

// Bordes dirigidos entre píxel de adentro y de afuera (adentro a la derecha).
const sale = new Map();
const clave = (x, y) => y * (W + 1) + x;
const agregar = (x1, y1, x2, y2) => {
  const k = clave(x1, y1);
  if (!sale.has(k)) sale.set(k, []);
  sale.get(k).push([x2, y2]);
};
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    if (!dentro(x, y)) continue;
    if (!dentro(x, y - 1)) agregar(x, y, x + 1, y);
    if (!dentro(x + 1, y)) agregar(x + 1, y, x + 1, y + 1);
    if (!dentro(x, y + 1)) agregar(x + 1, y + 1, x, y + 1);
    if (!dentro(x - 1, y)) agregar(x, y + 1, x, y);
  }

const lazos = [];
for (const [k0] of sale) {
  while (sale.get(k0)?.length) {
    const x0 = k0 % (W + 1), y0 = Math.floor(k0 / (W + 1));
    const pts = [[x0, y0]];
    let [cx, cy] = sale.get(k0).pop();
    while (!(cx === x0 && cy === y0)) {
      pts.push([cx, cy]);
      const l = sale.get(clave(cx, cy));
      if (!l || !l.length) break;
      [cx, cy] = l.pop();
    }
    if (pts.length > 8) lazos.push(pts);
  }
}

const rdp = (pts, eps) => {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let max = 0, idx = 0;
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + b[0] * a[1] - b[1] * a[0]) / len;
    if (d > max) { max = d; idx = i; }
  }
  if (max <= eps) return [a, b];
  return [...rdp(pts.slice(0, idx + 1), eps).slice(0, -1), ...rdp(pts.slice(idx), eps)];
};
const cerrar = (pts, eps) => {
  // Se corta el lazo en dos mitades para que RDP no colapse un contorno cerrado.
  const m = Math.floor(pts.length / 2);
  return [...rdp(pts.slice(0, m + 1), eps).slice(0, -1), ...rdp([...pts.slice(m), pts[0]], eps).slice(0, -1)];
};

// Caja del logo (en píxeles del original) para el viewBox.
let minx = 1e9, miny = 1e9, maxx = 0, maxy = 0;
for (const l of lazos) for (const [x, y] of l) {
  minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y);
}
const f = (v) => +(v / ESCALA).toFixed(2);
const ox = minx, oy = miny;
const formas = lazos.map((l) => {
  // Tolerancia según el tamaño: 5 px (a 8x) en las letras, menos en el ® y el
  // hueco de la R, que son chicos y se volverían polígonos.
  const lx = l.map((p) => p[0]), ly = l.map((p) => p[1]);
  const lado = Math.max(Math.max(...lx) - Math.min(...lx), Math.max(...ly) - Math.min(...ly));
  const s = cerrar(l, Math.min(5, Math.max(0.9, lado * 0.008)));
  const xs = s.map((p) => p[0]), ys = s.map((p) => p[1]);
  return {
    d: "M" + s.map(([x, y]) => `${f(x - ox)} ${f(y - oy)}`).join("L") + "Z",
    x: f(Math.min(...xs) - ox), y: f(Math.min(...ys) - oy), x2: f(Math.max(...xs) - ox),
  };
});
const ancho = f(maxx - minx), alto = f(maxy - miny);
// El ® es lo que queda arriba a la derecha, chico, pasando la A.
const esR = (fm) => fm.x > ancho * 0.9 && fm.y < alto * 0.3;
const letras = formas.filter((fm) => !esR(fm)).map((fm) => fm.d).join("");
const registrada = formas.filter(esR).map((fm) => fm.d).join("");
const anchoLetras = Math.max(...formas.filter((fm) => !esR(fm)).map((fm) => fm.x2));

fs.writeFileSync(
  "src/components/nueva/logoTrazado.ts",
  `// Generado por scripts/logo-a-svg.mjs a partir de ${ORIGEN}. No editar a mano.
export const LOGO_ANCHO = ${ancho};
export const LOGO_ANCHO_LETRAS = ${anchoLetras};
export const LOGO_ALTO = ${alto};
/** Las seis letras (sin el ®). Pintar con fill-rule="evenodd". */
export const LOGO_LETRAS = ${JSON.stringify(letras)};
/** El ®, arriba a la derecha. */
export const LOGO_REGISTRADA = ${JSON.stringify(registrada)};
`,
);
console.log({ formas: formas.length, ancho, alto, anchoLetras, bytes: letras.length + registrada.length });
