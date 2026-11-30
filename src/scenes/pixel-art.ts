import Phaser from 'phaser';

/**
 * pixel-art.ts
 * Generador procedural de texturas pixel art (escala ×2 → resolución efectiva 480×320).
 * No requiere imágenes externas: convierte cuadrículas ASCII + paleta en CanvasTextures
 * nítidas con filtro NEAREST.
 */

export type PaletaPixel = Readonly<Record<string, string>>;

/**
 * Registra una textura pixel art en Phaser a partir de una matriz de caracteres.
 * El carácter '.' o espacio se interpreta como transparente.
 */
export function registrarSpritePixelArt(
  scene: Phaser.Scene,
  key: string,
  filas: readonly string[],
  paleta: PaletaPixel,
  escala = 2
): void {
  if (scene.textures.exists(key)) return;

  const alto = filas.length;
  const ancho = Math.max(...filas.map((f) => f.length));
  const tex = scene.textures.createCanvas(key, ancho * escala, alto * escala);
  if (!tex) return;

  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < alto; y++) {
    const fila = filas[y];
    for (let x = 0; x < fila.length; x++) {
      const ch = fila[x];
      if (ch === '.' || ch === ' ') continue;
      const color = paleta[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * escala, y * escala, escala, escala);
    }
  }

  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

/**
 * Registra todos los tiles y props de entorno de la Etapa 1 (pisos, paredes, puerta y decoración).
 */
export function registrarTexturasEntorno(scene: Phaser.Scene): void {
  // ─── 1. TILE EXTERIOR: adoquín nocturno cálido (16×16 → 32×32) ───
  registrarSpritePixelArt(
    scene,
    'tile_exterior',
    [
      'gggggggggggggggg',
      'gbbbbbbggbbbbbbg',
      'gbBBBBbggbBBBBbg',
      'gbBBBBbggbBBBBbg',
      'gbbbbbbggbbbbbbg',
      'gggggggggggggggg',
      'gggggggggggggggg',
      'bbggbbbbbbggbbbb',
      'BbggbBBBBbggbBBB',
      'BbggbBBBBbggbBBB',
      'bbggbbbbbbggbbbb',
      'gggggggggggggggg',
      'gbbbbbbggbbbbbbg',
      'gbBBBBbggbBBBBbg',
      'gbbbbbbggbbbbbbg',
      'gggggggggggggggg',
    ],
    {
      g: '#0e111a',
      b: '#171c2b',
      B: '#1d2436',
    }
  );

  // ─── 2. TILE SALÓN COMEDOR: damero cálido de pizzería (16×16 → 32×32) ───
  registrarSpritePixelArt(
    scene,
    'tile_salon',
    [
      'LLLLLLLgdddddddg',
      'LllllllgdDDDDDDg',
      'LllllllgdDDDDDDg',
      'LllLlllgdDDDDDDg',
      'LllllllgdDDdDDDg',
      'LllllllgdDDDDDDg',
      'LllllllgdDDDDDDg',
      'gggggggggggggggg',
      'dddddddgLLLLLLLg',
      'dDDDDDDgLllllllg',
      'dDDDDDDgLllllllg',
      'dDDdDDDgLllllllg',
      'dDDDDDDgLllLlllg',
      'dDDDDDDgLllllllg',
      'dDDDDDDgLllllllg',
      'gggggggggggggggg',
    ],
    {
      g: '#201914',
      L: '#4a3a2d',
      l: '#423327',
      d: '#2f251e',
      D: '#2a211b',
    }
  );

  // ─── 3. TILE BODEGA: tablones de madera rústica con clavos (16×16 → 32×32) ───
  registrarSpritePixelArt(
    scene,
    'tile_bodega',
    [
      'gggggggggggggggg',
      'cMMMMMMmMMMMMMmc',
      'MMMMMMMMMMMMMMMM',
      'MMmMMMMMMmMMMMMM',
      'gggggggggggggggg',
      'MMMMMMcggcMMMMMM',
      'MMMMMMmggmMMMMMM',
      'MMmMMMMggMMMMmMM',
      'gggggggggggggggg',
      'cMMMMMMMMMMMMMMc',
      'MMmMMMMMMMMmMMMM',
      'MMMMMMMMMMMMMMMM',
      'gggggggggggggggg',
      'MMcggcMMMMMMmMMM',
      'MMmggmMMMMMMMMMM',
      'MMMMMMmMMMMmMMMM',
    ],
    {
      g: '#1f1814',
      M: '#3b2e26',
      m: '#332720',
      c: '#251d18',
    }
  );

  // ─── 4. TILE COCINA: cerámica limpia gris-azulada (16×16 → 32×32) ───
  registrarSpritePixelArt(
    scene,
    'tile_cocina',
    [
      'HHHHHHHHgggggggg',
      'HccccccgHccccccg',
      'HccccccgHccccccg',
      'HccccccgHccccccg',
      'HccccccgHccccccg',
      'HccccccgHccccccg',
      'HccccccgHccccccg',
      'gggggggggggggggg',
      'ggggggggHHHHHHHH',
      'HccccccgHccccccg',
      'HccccccgHccccccg',
      'HccccccgHccccccg',
      'HccccccgHccccccg',
      'HccccccgHccccccg',
      'HccccccgHccccccg',
      'gggggggggggggggg',
    ],
    {
      g: '#222833',
      H: '#3f4a5c',
      c: '#353f4f',
    }
  );

  // ─── 5. TILE OFICINA: parquet azulado elegante (16×16 → 32×32) ───
  registrarSpritePixelArt(
    scene,
    'tile_oficina',
    [
      'gggggggggggggggg',
      'oOOOOOOoOOOOOOoo',
      'oOooooOoOooooOoo',
      'oOOOOOOoOOOOOOoo',
      'gggggggggggggggg',
      'OOOOooOOOOOOooOO',
      'ooOOooOooooOooOO',
      'OOOOooOOOOOOooOO',
      'gggggggggggggggg',
      'oOOOOOOoOOOOOOoo',
      'oOooooOoOooooOoo',
      'oOOOOOOoOOOOOOoo',
      'gggggggggggggggg',
      'OOOOooOOOOOOooOO',
      'ooOOooOooooOooOO',
      'OOOOooOOOOOOooOO',
    ],
    {
      g: '#1a1f2e',
      O: '#283044',
      o: '#232a3c',
    }
  );

  // ─── 6. TILE PARED HORIZONTAL: ladrillo visto con borde iluminado (16×8 → 32×16) ───
  registrarSpritePixelArt(
    scene,
    'tile_pared_h',
    [
      'TTTTTTTTTTTTTTTT',
      'tbbbbbbttbbbbbbt',
      'tbBBBBbttbBBBBbt',
      'tttttttttttttttt',
      'bbttbbbbbbttbbbb',
      'BbttbBBBBbttbBBB',
      'ssssssssssssssss',
      'dddddddddddddddd',
    ],
    {
      T: '#9b7b63',
      t: '#4d3a2f',
      b: '#6e4e3d',
      B: '#7f5b47',
      s: '#3b2b22',
      d: '#241a15',
    }
  );

  // ─── 7. TILE PARED VERTICAL (8×16 → 16×32) ───
  registrarSpritePixelArt(
    scene,
    'tile_pared_v',
    [
      'TtBBBBsd',
      'TtBBBBsd',
      'Ttbbbbtd',
      'Tttttttd',
      'TtbBBbsd',
      'TtbBBbsd',
      'Ttbbbbtd',
      'Tttttttd',
      'TtBBBBsd',
      'TtBBBBsd',
      'Ttbbbbtd',
      'Tttttttd',
      'TtbBBbsd',
      'TtbBBbsd',
      'Ttbbbbtd',
      'Tttttttd',
    ],
    {
      T: '#9b7b63',
      t: '#4d3a2f',
      b: '#6e4e3d',
      B: '#7f5b47',
      s: '#3b2b22',
      d: '#241a15',
    }
  );

  // ─── 8. PROP: PLANTA EN MACETA DE TERRACOTA (16×18 → 32×36) ───
  registrarSpritePixelArt(
    scene,
    'prop_planta',
    [
      '......gggg......',
      '....ggGGGGgg....',
      '...gGGLLLLGGg...',
      '..gGGLgGGgLGGg..',
      '..gGGGgGGgGGGg..',
      '.gGGLGGGGGGGLGg.',
      '.gGGGGgGGgGGGGg.',
      '..ggGGgGGgGGgg..',
      '...gGGGggGGGg...',
      '....ggGGGGgg....',
      '...kkkkkkkkkk...',
      '...kTTTTTTTTk...',
      '....kttttttk....',
      '....ktTTTTtk....',
      '....ktTTTTtk....',
      '.....kttttk.....',
      '....sskkkkss....',
      '...ssssssssss...',
    ],
    {
      k: '#1a1412',
      g: '#1e5631',
      G: '#2e8b57',
      L: '#58d68d',
      T: '#c06542',
      t: '#8f4328',
      s: 'rgba(0,0,0,0.35)',
    }
  );

  // ─── 9. PROP: TAPETE DE BIENVENIDA EN ENTRADA (44×14 → 88×28) ───
  registrarSpritePixelArt(
    scene,
    'prop_tapete',
    [
      'kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk',
      'kGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGk',
      'kGrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrGk',
      'kGrRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRrGk',
      'kGrRGG..GG..G..GGG..GGG..GGG..G..GG..GGRrGk',
      'kGrRGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGRrGk',
      'kGrRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRrGk',
      'kGrRRggggggggggggggggggggggggggggggggggRRrGk',
      'kGrRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRrGk',
      'kGrRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRrGk',
      'kGrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrGk',
      'kGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGk',
      'kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk',
      '.ssssssssssssssssssssssssssssssssssssssssss.',
    ],
    {
      k: '#1c1210',
      G: '#f7b731',
      r: '#7d2020',
      R: '#9c2b2b',
      g: '#d49a2a',
      s: 'rgba(0,0,0,0.32)',
    }
  );

  // ─── 10. PROP: MARCO DE PUERTA DE MADERA (46×8 → 92×16) ───
  registrarSpritePixelArt(
    scene,
    'prop_puerta',
    [
      'kkkkkGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGkkkkk',
      'kMMMkmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmkMMMk',
      'kMMMkMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMkMMMk',
      'kGGgkMMGGGGMMMMMMMMMMMMMMMMMMMMMMMMGGGGMMkgGGk',
      'kMMMkMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMkMMMk',
      'kMMMkmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmkMMMk',
      'kkkkkGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGkkkkk',
      'ssssssssssssssssssssssssssssssssssssssssssssss',
    ],
    {
      k: '#1e140e',
      M: '#8e5a34',
      m: '#6d4123',
      G: '#f7b731',
      g: '#c88d1d',
      s: 'rgba(0,0,0,0.4)',
    }
  );

  // ─── 11. PROP: ARCHIVADOR / LIBRERO DE OFICINA (34×14 → 68×28) ───
  registrarSpritePixelArt(
    scene,
    'prop_archivador',
    [
      'kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk',
      'kMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMk',
      'kMmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmMk',
      'kMrrbbggyyrrbbggmmrrbbggyyrrbbggMk',
      'kMrrbbggyyrrbbggmmrrbbggyyrrbbggMk',
      'kMrrbbggyyrrbbggmmrrbbggyyrrbbggMk',
      'kMmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmMk',
      'kMbbbbggyyrrbbmmmmggyyrrbbggyybbMk',
      'kMbbbbggyyrrbbmmmmggyyrrbbggyybbMk',
      'kMbbbbggyyrrbbmmmmggyyrrbbggyybbMk',
      'kMmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmMk',
      'kMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMk',
      'kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk',
      '.ssssssssssssssssssssssssssssssss.',
    ],
    {
      k: '#171412',
      M: '#7a5438',
      m: '#513624',
      r: '#e74c3c',
      b: '#3498db',
      g: '#2ecc71',
      y: '#f1c40f',
      s: 'rgba(0,0,0,0.35)',
    }
  );

  // ─── 12. PROP: ALFOMBRA DE OFICINA (46×24 → 92×48) ───
  registrarSpritePixelArt(
    scene,
    'prop_alfombra_oficina',
    [
      'gggggggggggggggggggggggggggggggggggggggggggggg',
      'gBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBg',
      'gBbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbBg',
      'gBbGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGbBg',
      'gBbGbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbGbBg',
      'gBbGbBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBbGbBg',
      'gBbGbBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBbGbBg',
      'gBbGbBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBbGbBg',
      'gBbGbBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBbGbBg',
      'gBbGbBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBbGbBg',
      'gBbGbBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBbGbBg',
      'gBbGbBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBbGbBg',
      'gBbGbBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBbGbBg',
      'gBbGbBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBbGbBg',
      'gBbGbBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBbGbBg',
      'gBbGbBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBbGbBg',
      'gBbGbBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBbGbBg',
      'gBbGbBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBbGbBg',
      'gBbGbBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBbGbBg',
      'gBbGbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbGbBg',
      'gBbGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGbBg',
      'gBbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbBg',
      'gBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBg',
      'gggggggggggggggggggggggggggggggggggggggggggggg',
    ],
    {
      g: '#1a1114',
      B: '#5a222b',
      b: '#461921',
      G: '#c99738',
    }
  );

  // ─── 13. PROP: CAJÓN DE MADERA (BODEGA) (16×16 → 32×32) ───
  registrarSpritePixelArt(
    scene,
    'prop_caja_madera',
    [
      'kkkkkkkkkkkkkkkk',
      'kMMMMMMMMMMMMMMk',
      'kMmmmmmmmmmmmmMk',
      'kMmMMmmmmmmMMmMk',
      'kMmMMMmmmmMMMmMk',
      'kMmMMMMmmMMMMmMk',
      'kMmMmMMMMMMmMmMk',
      'kMmMmmMMMMmmMmMk',
      'kMmMmmMMMMmmMmMk',
      'kMmMmMMMMMMmMmMk',
      'kMmMMMMmmMMMMmMk',
      'kMmMMMmmmmMMMmMk',
      'kMmMMmmmmmmMMmMk',
      'kMmmmmmmmmmmmmMk',
      'kMMMMMMMMMMMMMMk',
      'kkkkkkkkkkkkkkkk',
    ],
    {
      k: '#1e1510',
      M: '#9c6b43',
      m: '#724b2c',
    }
  );

  // ─── 14. PROP: TACHO METÁLICO DE COCINA (12×14 → 24×28) ───
  registrarSpritePixelArt(
    scene,
    'prop_basurero',
    [
      '...kkkkkk...',
      '..kGGGGGGk..',
      '.kggggggggk.',
      '.kLLLLLLLLk.',
      '.kllllllllk.',
      '.klLllLlllk.',
      '.klLllLlllk.',
      '.klLllLlllk.',
      '.klLllLlllk.',
      '.klLllLlllk.',
      '.kllllllllk.',
      '..kggggggk..',
      '..kkkkkkkk..',
      '.ssssssssss.',
    ],
    {
      k: '#181c24',
      G: '#95a5a6',
      g: '#636e72',
      L: '#b2bec3',
      l: '#7f8c8d',
      s: 'rgba(0,0,0,0.35)',
    }
  );

  // ─── 15. PROP: CUADRO DECORATIVO DE PIZZA EN PARED (20×12 → 40×24) ───
  registrarSpritePixelArt(
    scene,
    'prop_cuadro_pizza',
    [
      'kkkkkkkkkkkkkkkkkkkk',
      'kGGGGGGGGGGGGGGGGGGk',
      'kGwwwwwwwwwwwwwwwwGk',
      'kGwggggggccggggggwGk',
      'kGwggggccYYccggggwGk',
      'kGwgggcYrYYrYcgggwGk',
      'kGwgggcYYYYYYcgggwGk',
      'kGwggggcYrYYcggggwGk',
      'kGwggggggccggggggwGk',
      'kGwwwwwwwwwwwwwwwwGk',
      'kGGGGGGGGGGGGGGGGGGk',
      'kkkkkkkkkkkkkkkkkkkk',
    ],
    {
      k: '#1a1410',
      G: '#d49a2a',
      w: '#2a221d',
      g: '#382d26',
      c: '#d38b47',
      Y: '#f7c948',
      r: '#e74c3c',
    }
  );
}

// ─── HELPERS DE MATRIZ PIXELADA (ETAPA 2) ───

function crearMatriz(ancho: number, alto: number, relleno = '.'): string[][] {
  return Array.from({ length: alto }, () => Array<string>(ancho).fill(relleno));
}

function pintarRect(
  m: string[][],
  x: number,
  y: number,
  w: number,
  h: number,
  ch: string
): void {
  const alto = m.length;
  const ancho = m[0]?.length ?? 0;
  for (let py = Math.max(0, y); py < Math.min(alto, y + h); py++) {
    for (let px = Math.max(0, x); px < Math.min(ancho, x + w); px++) {
      m[py][px] = ch;
    }
  }
}

function pintarCirculo(
  m: string[][],
  cx: number,
  cy: number,
  r: number,
  ch: string
): void {
  const alto = m.length;
  const ancho = m[0]?.length ?? 0;
  const r2 = r * r;
  for (let py = Math.max(0, Math.floor(cy - r)); py <= Math.min(alto - 1, Math.ceil(cy + r)); py++) {
    for (let px = Math.max(0, Math.floor(cx - r)); px <= Math.min(ancho - 1, Math.ceil(cx + r)); px++) {
      const dx = px - cx;
      const dy = py - cy;
      if (dx * dx + dy * dy <= r2) {
        m[py][px] = ch;
      }
    }
  }
}

function aFilas(m: string[][]): string[] {
  return m.map((fila) => fila.join(''));
}

/**
 * Registra todos los sprites pixel art de mobiliario base y mejoras dinámicas (Etapa 2).
 * Todos usan escala ×2 (resolución efectiva 480×320).
 */
export function registrarTexturasMuebles(scene: Phaser.Scene): void {
  // ─── 1. ESTANTES DE BODEGA (64×16 → 128×32) ───
  const dibujarEstante = (key: string, esOro: boolean) => {
    const m = crearMatriz(64, 16);
    pintarRect(m, 0, 14, 64, 2, 's');
    pintarRect(m, 0, 0, 64, 14, 'k');
    pintarRect(m, 1, 1, 62, 12, esOro ? 'G' : 'M');
    pintarRect(m, 2, 2, 60, 10, 'm');

    const palCajas = esOro
      ? [
          ['a', 'A'],
          ['d', 'D'],
          ['y', 'Y'],
          ['p', 'P'],
        ]
      : [
          ['c', 'C'],
          ['r', 'R'],
          ['y', 'Y'],
          ['p', 'P'],
        ];

    for (let i = 0; i < 4; i++) {
      const bx = 4 + i * 15;
      const [osc, cla] = palCajas[i];
      pintarRect(m, bx, 3, 11, 9, 'k');
      pintarRect(m, bx + 1, 4, 9, 7, osc);
      pintarRect(m, bx + 1, 4, 9, 3, cla);
      pintarRect(m, bx + 3, 6, 5, 1, 'k');
    }

    registrarSpritePixelArt(scene, key, aFilas(m), {
      k: '#1c1512',
      M: '#8e6b4f',
      m: '#5d432c',
      G: '#f39c12',
      c: '#d4a756',
      C: '#f5cd79',
      r: '#b83c28',
      R: '#e15f41',
      y: '#d4b464',
      Y: '#f7d794',
      p: '#5a5085',
      P: '#786fa6',
      a: '#3b9aa6',
      A: '#63cdda',
      d: '#c97895',
      D: '#f8a5c2',
      s: 'rgba(0,0,0,0.35)',
    });
  };
  dibujarEstante('mueble_estante', false);
  dibujarEstante('mueble_estante_oro', true);

  // ─── 2. MESÓN DE COCINA (130×24 → 260×48) ───
  {
    const m = crearMatriz(130, 24);
    pintarRect(m, 1, 22, 128, 2, 's');
    pintarRect(m, 0, 0, 130, 22, 'k');
    pintarRect(m, 1, 1, 128, 20, 'B');
    pintarRect(m, 2, 2, 126, 18, 'M');
    pintarRect(m, 2, 2, 126, 2, 'L');
    pintarRect(m, 2, 18, 126, 2, 'b');

    // Tabla de madera + bola de masa a la izquierda
    pintarRect(m, 10, 4, 28, 14, 'k');
    pintarRect(m, 11, 5, 26, 12, 'w');
    pintarRect(m, 12, 6, 24, 10, 'W');
    pintarCirculo(m, 24, 11, 4, 'C');
    pintarCirculo(m, 23, 10, 2, 'c');

    // Pizza armada en preparación al centro
    pintarCirculo(m, 62, 11, 7, 'k');
    pintarCirculo(m, 62, 11, 6, 'W');
    pintarCirculo(m, 62, 11, 4, 'r');
    pintarCirculo(m, 61, 10, 2, 'Y');
    m[12][64] = 'Y';

    // Rodillo y bandeja metálica a la derecha
    pintarRect(m, 84, 9, 14, 4, 'w');
    pintarRect(m, 82, 10, 2, 2, 'k');
    pintarRect(m, 98, 10, 2, 2, 'k');
    pintarRect(m, 106, 5, 16, 12, 'k');
    pintarRect(m, 107, 6, 14, 10, 'L');
    pintarRect(m, 108, 7, 12, 8, 'B');

    registrarSpritePixelArt(scene, 'mueble_meson', aFilas(m), {
      k: '#1c222b',
      L: '#cbd5e1',
      M: '#95a5a6',
      B: '#7f8c8d',
      b: '#5c6770',
      w: '#a67b5b',
      W: '#d4a373',
      C: '#f5e6c8',
      c: '#fff7e6',
      r: '#e74c3c',
      Y: '#f1c40f',
      s: 'rgba(0,0,0,0.35)',
    });
  }

  // ─── 3. HORNOS (BASE / MEDIANO / INDUSTRIAL × 2 CUADROS DE FUEGO) ───
  for (const frame of [0, 1] as const) {
    // 3a. Horno base (44×44 → 88×88)
    {
      const m = crearMatriz(44, 44);
      pintarCirculo(m, 22, 23, 20, 's');
      pintarCirculo(m, 22, 22, 20, 'k');
      pintarCirculo(m, 22, 22, 19, 'P');
      pintarCirculo(m, 22, 22, 16, 'p');
      pintarCirculo(m, 21, 21, 13, 'P');
      // Chimenea derecha
      pintarCirculo(m, 31, 22, 5, 'k');
      pintarCirculo(m, 31, 22, 4, 'g');
      pintarCirculo(m, 31, 22, 2, 'k');
      // Boca y fuego animado a la izquierda
      pintarCirculo(m, 13, 22, 8, 'k');
      pintarCirculo(m, 13, 22, 7, 'f');
      pintarCirculo(m, frame === 0 ? 12 : 13, frame === 0 ? 22 : 21, frame === 0 ? 4 : 5, 'Y');
      pintarCirculo(m, 11, 22, 2, 'W');

      registrarSpritePixelArt(scene, `horno_base_${frame}`, aFilas(m), {
        k: '#1a110e',
        P: '#7f3b2d',
        p: '#5c281d',
        g: '#4a4e58',
        f: '#ff5722',
        Y: '#feca57',
        W: '#fff4b8',
        s: 'rgba(0,0,0,0.35)',
      });
    }

    // 3b. Horno mediano (52×52 → 104×104)
    {
      const m = crearMatriz(52, 52);
      pintarCirculo(m, 26, 27, 24, 's');
      pintarCirculo(m, 26, 26, 24, 'k');
      pintarCirculo(m, 26, 26, 23, 'G');
      pintarCirculo(m, 26, 26, 21, 'P');
      pintarCirculo(m, 26, 26, 17, 'p');
      pintarCirculo(m, 25, 25, 14, 'P');
      // Chimenea reforzada
      pintarCirculo(m, 37, 26, 6, 'k');
      pintarCirculo(m, 37, 26, 5, 'G');
      pintarCirculo(m, 37, 26, 3, 'k');
      // Boca amplia con fuego animado
      pintarCirculo(m, 15, 26, 10, 'k');
      pintarCirculo(m, 15, 26, 9, 'f');
      pintarCirculo(m, frame === 0 ? 14 : 16, frame === 0 ? 25 : 27, frame === 0 ? 5 : 6, 'Y');
      pintarCirculo(m, 13, 26, 2, 'W');

      registrarSpritePixelArt(scene, `horno_mediano_${frame}`, aFilas(m), {
        k: '#1a110e',
        G: '#f39c12',
        P: '#963d29',
        p: '#6b2a1c',
        f: '#ff6b35',
        Y: '#feca57',
        W: '#fff7c2',
        s: 'rgba(0,0,0,0.35)',
      });
    }

    // 3c. Horno industrial (58×48 → 116×96)
    {
      const m = crearMatriz(58, 48);
      pintarRect(m, 2, 45, 54, 3, 's');
      pintarRect(m, 1, 1, 56, 44, 'k');
      pintarRect(m, 2, 2, 54, 42, 'L');
      pintarRect(m, 4, 4, 50, 38, 'M');
      pintarRect(m, 4, 4, 50, 3, 'H');
      pintarRect(m, 38, 6, 14, 34, 'b');
      // LED verde indicador y manija
      pintarRect(m, 44, 10, 4, 4, 'v');
      pintarRect(m, 42, 20, 8, 12, 'k');
      pintarRect(m, 43, 21, 6, 10, 'L');

      // Doble boca de fuego animada
      for (const cy of [15, 31]) {
        pintarCirculo(m, 19, cy, 8, 'k');
        pintarCirculo(m, 19, cy, 7, 'f');
        pintarCirculo(m, frame === 0 ? 18 : 20, cy + (frame === 0 ? -1 : 1), 4, 'Y');
        pintarCirculo(m, 17, cy, 2, 'W');
      }

      registrarSpritePixelArt(scene, `horno_industrial_${frame}`, aFilas(m), {
        k: '#171c24',
        H: '#cbd5e1',
        L: '#9ca3af',
        M: '#4b5563',
        b: '#374151',
        v: '#2ed573',
        f: '#ff4757',
        Y: '#feca57',
        W: '#fff4b8',
        s: 'rgba(0,0,0,0.38)',
      });
    }
  }

  // ─── 4. BATIDORA INDUSTRIAL (20×20 → 40×40) ───
  {
    const m = crearMatriz(20, 20);
    pintarCirculo(m, 10, 11, 9, 's');
    pintarCirculo(m, 10, 10, 9, 'k');
    pintarCirculo(m, 10, 10, 8, 'L');
    pintarCirculo(m, 10, 10, 6, 'b');
    pintarCirculo(m, 10, 10, 4, 'C');
    // Brazo y botón azul
    pintarRect(m, 8, 2, 4, 7, 'k');
    pintarRect(m, 9, 3, 2, 5, 'a');
    pintarCirculo(m, 10, 10, 1, 'k');

    registrarSpritePixelArt(scene, 'mejora_batidora', aFilas(m), {
      k: '#1b222c',
      L: '#bdc3c7',
      b: '#7f8c8d',
      C: '#f5e6c8',
      a: '#3498db',
      s: 'rgba(0,0,0,0.35)',
    });
  }

  // ─── 5. MOSTRADOR CON VITRINA (165×22 → 330×44) ───
  {
    const m = crearMatriz(165, 22);
    pintarRect(m, 1, 20, 163, 2, 's');
    pintarRect(m, 0, 0, 165, 20, 'k');
    pintarRect(m, 1, 1, 163, 18, 'M');
    pintarRect(m, 2, 2, 161, 16, 'm');
    pintarRect(m, 2, 2, 161, 2, 'L');

    // Vitrina de vidrio con 3 pizzas pixel art
    pintarRect(m, 99, 3, 56, 14, 'k');
    pintarRect(m, 100, 4, 54, 12, 'V');
    pintarRect(m, 101, 5, 52, 2, 'v');

    const coloresPizza = ['y', 'r', 'g'];
    coloresPizza.forEach((ch, idx) => {
      const cx = 111 + idx * 16;
      pintarCirculo(m, cx, 10, 4, 'k');
      pintarCirculo(m, cx, 10, 3, ch);
    });

    registrarSpritePixelArt(scene, 'mueble_mostrador', aFilas(m), {
      k: '#1e140d',
      L: '#b87d4b',
      m: '#a06b3b',
      M: '#7a4d24',
      V: '#9bb5bd',
      v: '#cfe5ec',
      y: '#f1c40f',
      r: '#e74c3c',
      g: '#2ecc71',
      s: 'rgba(0,0,0,0.35)',
    });
  }

  // ─── 6. CAJAS REGISTRADORAS (BASE 22×16 y MODERNA 26×18) ───
  {
    const m = crearMatriz(22, 16);
    pintarRect(m, 1, 14, 20, 2, 's');
    pintarRect(m, 0, 0, 22, 14, 'k');
    pintarRect(m, 1, 1, 20, 12, 'c');
    pintarRect(m, 3, 2, 16, 5, 'k');
    pintarRect(m, 4, 3, 14, 3, 'g');
    // Teclado
    pintarRect(m, 4, 9, 14, 3, 't');
    for (let x = 5; x < 17; x += 3) m[10][x] = 'l';

    registrarSpritePixelArt(scene, 'caja_base', aFilas(m), {
      k: '#141a21',
      c: '#2c3e50',
      g: '#2ecc71',
      t: '#1e272e',
      l: '#95a5a6',
      s: 'rgba(0,0,0,0.35)',
    });
  }
  {
    const m = crearMatriz(26, 18);
    pintarRect(m, 1, 16, 24, 2, 's');
    pintarRect(m, 0, 0, 26, 16, 'k');
    pintarRect(m, 1, 1, 24, 14, 'b');
    pintarRect(m, 2, 2, 22, 12, 'c');
    // Pantalla táctil cian
    pintarRect(m, 4, 3, 18, 7, 'k');
    pintarRect(m, 5, 4, 16, 5, 'C');
    // Impresora y ticket blanco
    pintarRect(m, 8, 11, 10, 3, 'w');

    registrarSpritePixelArt(scene, 'caja_moderna', aFilas(m), {
      k: '#121820',
      b: '#00d2d3',
      c: '#1e272e',
      C: '#0abde3',
      w: '#ecf0f1',
      s: 'rgba(0,0,0,0.38)',
    });
  }

  // ─── 7. COMEDOR: SILLAS Y MESAS (CON Y SIN MANTEL) ───
  {
    const m = crearMatriz(8, 8);
    pintarCirculo(m, 4, 4, 3.5, 'k');
    pintarCirculo(m, 4, 4, 2.5, 'c');
    m[3][3] = 'L';
    registrarSpritePixelArt(scene, 'mueble_silla', aFilas(m), {
      k: '#1b1f26',
      c: '#57606f',
      L: '#747d8c',
    });
  }

  const dibujarMesa = (key: string, conMantel: boolean) => {
    const m = crearMatriz(24, 24);
    pintarCirculo(m, 12, 13, 11, 's');
    pintarCirculo(m, 12, 12, 11, 'k');
    pintarCirculo(m, 12, 12, 10, 'M');
    if (conMantel) {
      pintarCirculo(m, 12, 12, 9, 'G');
      pintarCirculo(m, 12, 12, 7.5, 'R');
      pintarCirculo(m, 12, 12, 2.5, 'k');
      pintarCirculo(m, 12, 12, 1.8, 'Y');
    } else {
      pintarCirculo(m, 12, 12, 8.5, 'm');
      pintarCirculo(m, 10, 10, 3, 'L');
    }
    registrarSpritePixelArt(scene, key, aFilas(m), {
      k: '#241812',
      M: '#6f4e37',
      m: '#9c6b43',
      L: '#b37e54',
      G: '#f7b731',
      R: '#c0392b',
      Y: '#feca57',
      s: 'rgba(0,0,0,0.35)',
    });
  };
  dibujarMesa('mueble_mesa', false);
  dibujarMesa('mejora_mesa_mantel', true);

  // ─── 8. OFICINA: ESCRITORIO Y SILLA GIRATORIA ───
  {
    const m = crearMatriz(65, 28);
    pintarRect(m, 1, 26, 63, 2, 's');
    pintarRect(m, 0, 0, 65, 26, 'k');
    pintarRect(m, 1, 1, 63, 24, 'M');
    pintarRect(m, 2, 2, 61, 22, 'm');
    pintarRect(m, 2, 2, 61, 2, 'L');

    // Hoja de balance a la izquierda
    pintarRect(m, 7, 7, 10, 13, 'k');
    pintarRect(m, 8, 8, 8, 11, 'w');
    pintarRect(m, 9, 10, 6, 1, 'b');
    pintarRect(m, 9, 13, 5, 1, 'b');
    pintarRect(m, 9, 16, 6, 1, 'b');

    // Laptop / Monitor al centro
    pintarRect(m, 22, 4, 22, 9, 'k');
    pintarRect(m, 23, 5, 20, 6, 'A');
    pintarRect(m, 24, 14, 18, 5, 'k');
    pintarRect(m, 25, 15, 16, 3, 'g');

    // Taza de café a la derecha
    pintarCirculo(m, 54, 14, 3, 'k');
    pintarCirculo(m, 54, 14, 2, 'w');
    m[14][54] = 'M';

    registrarSpritePixelArt(scene, 'mueble_escritorio', aFilas(m), {
      k: '#1c1512',
      M: '#543c2d',
      m: '#6c4f3d',
      L: '#85644e',
      w: '#ecf0f1',
      b: '#7f8c8d',
      A: '#3498db',
      g: '#576574',
      s: 'rgba(0,0,0,0.35)',
    });
  }
  {
    const m = crearMatriz(14, 14);
    pintarCirculo(m, 7, 7, 6, 'k');
    pintarCirculo(m, 7, 7, 5, 'c');
    pintarRect(m, 3, 9, 8, 3, 'k');
    pintarRect(m, 4, 9, 6, 2, 'L');
    registrarSpritePixelArt(scene, 'mueble_silla_oficina', aFilas(m), {
      k: '#141a21',
      c: '#2c3e50',
      L: '#4a6278',
    });
  }

  // ─── 9. SCOOTER DE DELIVERY (26×16 → 52×32) ───
  {
    const m = crearMatriz(26, 16);
    pintarRect(m, 2, 13, 22, 2, 's');
    // Ruedas y chasis
    pintarRect(m, 18, 5, 6, 6, 'k');
    pintarRect(m, 4, 5, 16, 6, 'k');
    pintarRect(m, 5, 6, 14, 4, 'c');
    // Manubrio y faro amarillo
    pintarRect(m, 18, 3, 2, 10, 'k');
    pintarRect(m, 23, 7, 2, 2, 'Y');
    // Caja térmica naranja con borde dorado atrás
    pintarRect(m, 2, 3, 10, 10, 'k');
    pintarRect(m, 3, 4, 8, 8, 'G');
    pintarRect(m, 4, 5, 6, 6, 'O');

    registrarSpritePixelArt(scene, 'mejora_scooter', aFilas(m), {
      k: '#141821',
      c: '#2c3e50',
      O: '#ff6b35',
      G: '#feca57',
      Y: '#fff4b8',
      s: 'rgba(0,0,0,0.38)',
    });
  }
}

/**
 * Registra los sprites pixel art de personajes (cocineros, cajeros, clientes animados)
 * y efectos visuales (humo, moneda de venta, caja de pizza) para las Etapas 3 y 4.
 */
export function registrarTexturasPersonajesYEfectos(scene: Phaser.Scene): void {
  // ─── 1. COCINERO (16×18 → 32×36) ───
  registrarSpritePixelArt(
    scene,
    'personaje_cocinero',
    [
      '....kkkkkkkk....',
      '...kWWWWWWWWk...',
      '..kWWggggggWWk..',
      '..kWWWWWWWWWWk..',
      '...kggggggggk...',
      '...khhhhhhhhk...',
      '...khPPPPPPgk...',
      '...kPkPPPPkPk...',
      '....kPPPPPPk....',
      '..kkWWWWWWWWkk..',
      '.kPWWWOOWWWWPk..',
      '.kPWWAAAAAAAAk..',
      '..kWWAAAOAAWWk..',
      '..kWWAAAAAAAAk..',
      '...kkddddddkk...',
      '....kdk..kdk....',
      '...skkk..kkks...',
      '..ssssssssssss..',
    ],
    {
      k: '#16161d',
      W: '#f5f6fa',
      g: '#cfd6e0',
      h: '#5d3a22',
      P: '#f3c19d',
      O: '#ff9f43',
      A: '#ffeaa7',
      d: '#2c3e50',
      s: 'rgba(0,0,0,0.35)',
    }
  );

  // ─── 2. CAJERO (16×18 → 32×36) ───
  registrarSpritePixelArt(
    scene,
    'personaje_cajero',
    [
      '....kkkkkkkk....',
      '...kTTTTTTTTk...',
      '..kTTttttttTTk..',
      '..kkkkkkkkkkkk..',
      '...khhhhhhhhk...',
      '...khPPPPPPgk...',
      '...kPkPPPPkPk...',
      '....kPPPPPPk....',
      '..kkTTTTTTTTkk..',
      '.kPTTTGTTTTTPk..',
      '.kPTTDDDDDDTPk..',
      '..kTTDDDDDDTTk..',
      '..kttDDDDDDttk..',
      '...kkddddddkk...',
      '....kdk..kdk....',
      '....kdk..kdk....',
      '...skkk..kkks...',
      '..ssssssssssss..',
    ],
    {
      k: '#16161d',
      T: '#00d2d3',
      t: '#01a3a4',
      h: '#3d2817',
      g: '#c89b7b',
      P: '#f3c19d',
      G: '#feca57',
      D: '#222f3e',
      d: '#1b2430',
      s: 'rgba(0,0,0,0.35)',
    }
  );

  // ─── 3. CLIENTES CON 2 CUADROS DE CAMINATA (14×16 → 28×32) ───
  const variantesClientes: ReadonlyArray<{
    id: string;
    camisa: string;
    sombraCamisa: string;
    cabello: string;
  }> = [
    { id: 'margarita', camisa: '#f1c40f', sombraCamisa: '#c99e08', cabello: '#4a2c18' },
    { id: 'pepperoni', camisa: '#e74c3c', sombraCamisa: '#b53224', cabello: '#2c221e' },
    { id: 'hawaiana', camisa: '#2ecc71', sombraCamisa: '#219a52', cabello: '#6b4226' },
  ];

  for (const v of variantesClientes) {
    // Cuadro 0: pie izquierdo adelantado
    registrarSpritePixelArt(
      scene,
      `cliente_${v.id}_0`,
      [
        '...kkkkkkkk...',
        '..khhhhhhhhk..',
        '..khPPPPPPgk..',
        '..kPkPPPPkPk..',
        '...kPPPPPPk...',
        '.kkCCCCCCCCkk.',
        'kPCCCCCCCCCCck',
        'kPccCCCCCCccPk',
        '.kkCCCCCCCCkk.',
        '...kCCCCCCk...',
        '...kppppppk...',
        '..kppk..kppk..',
        '..kppk...kpk..',
        '..kkk....kkk..',
        '.ssssssssssss.',
        '..ssssssssss..',
      ],
      {
        k: '#16161d',
        h: v.cabello,
        P: '#f3c19d',
        g: '#d4a17e',
        C: v.camisa,
        c: v.sombraCamisa,
        p: '#34495e',
        s: 'rgba(0,0,0,0.34)',
      }
    );

    // Cuadro 1: pie derecho adelantado
    registrarSpritePixelArt(
      scene,
      `cliente_${v.id}_1`,
      [
        '...kkkkkkkk...',
        '..khhhhhhhhk..',
        '..khPPPPPPgk..',
        '..kPkPPPPkPk..',
        '...kPPPPPPk...',
        '.kkCCCCCCCCkk.',
        'kPccCCCCCCccPk',
        'kPCCCCCCCCCCck',
        '.kkCCCCCCCCkk.',
        '...kCCCCCCk...',
        '...kppppppk...',
        '..kppk..kppk..',
        '..kpk...kppk..',
        '..kkk....kkk..',
        '.ssssssssssss.',
        '..ssssssssss..',
      ],
      {
        k: '#16161d',
        h: v.cabello,
        P: '#f3c19d',
        g: '#d4a17e',
        C: v.camisa,
        c: v.sombraCamisa,
        p: '#34495e',
        s: 'rgba(0,0,0,0.34)',
      }
    );
  }

  // ─── 4. EFECTO: HUMO DEL HORNO (8×8 → 16×16) ───
  registrarSpritePixelArt(
    scene,
    'fx_humo',
    [
      '..gggg..',
      '.gWWWWg.',
      'gWWWWWWg',
      'gWWwwWWg',
      'gwwwwwwg',
      '.gddddg.',
      '..dddd..',
      '........',
    ],
    {
      W: 'rgba(255,255,255,0.75)',
      w: 'rgba(223,228,234,0.65)',
      g: 'rgba(180,190,205,0.55)',
      d: 'rgba(130,140,155,0.40)',
    }
  );

  // ─── 5. EFECTO: MONEDA DE VENTA (8×8 → 16×16) ───
  registrarSpritePixelArt(
    scene,
    'fx_moneda',
    [
      '..kkkk..',
      '.kGGGGk.',
      'kGWGGggk',
      'kGWGGggk',
      'kGGGGggk',
      'kGgggggk',
      '.kggggk.',
      '..kkkk..',
    ],
    {
      k: '#1a1410',
      G: '#feca57',
      g: '#e58e26',
      W: '#fff8d6',
    }
  );

  // ─── 6. EFECTO: CAJA DE PIZZA PARA LLEVAR (10×8 → 20×16) ───
  registrarSpritePixelArt(
    scene,
    'fx_caja_pizza',
    [
      'kkkkkkkkkk',
      'kWWWWWWWWk',
      'kWWrrrrWWk',
      'kWWrrrrWWk',
      'kWWWWWWWWk',
      'kggggggggk',
      'kkkkkkkkkk',
      '.ssssssss.',
    ],
    {
      k: '#1a1410',
      W: '#f8f9fa',
      r: '#e74c3c',
      g: '#bdc3c7',
      s: 'rgba(0,0,0,0.35)',
    }
  );
}


