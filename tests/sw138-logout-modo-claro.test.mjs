// SW-138: «Cerrar sesión» no se veía en modo claro. styles.css (legacy) lo pinta con color blanco
// fijo (#fff) y borde #ffffff55; en el tema claro el riel es claro, así que quedaba blanco sobre claro.
// Dentro del riel debe usar tokens (--color-on-ink), que cambian con el tema.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const shell = readFileSync(new URL('../frontend/styles/shell.css', import.meta.url), 'utf8');
const rule = (selector) => {
  const blocks = [...shell.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => m[1].split(',').some((s) => s.trim() === selector));
  return blocks.map((m) => m[2]).join(' ');
};

const base = rule('.topbar.sw-rail .auth-logout');
assert.match(base, /color:\s*var\(--color-on-ink\)/, 'el texto del botón usa el token on-ink (legible en claro y oscuro)');
assert.match(base, /border-color:\s*var\(--color-on-ink-muted\)/, 'el borde usa un token, no #ffffff55');
const hover = rule('.topbar.sw-rail .auth-logout:hover');
assert.match(hover, /background:\s*var\(--color-rail-active/, 'el hover usa el fondo activo del riel, no blanco translúcido');
assert.match(hover, /border-color:\s*var\(--color-on-ink\)/, 'el borde en hover usa el token');
assert.doesNotMatch(base + hover, /#[0-9a-fA-F]{3,8}\b/, 'sin colores fijos en el botón del riel');

// Y en la barra inferior móvil (≤820 px) el mismo botón sigue dentro de .sw-rail, así que hereda las reglas.
assert.match(shell, /\.topbar\.sw-rail/);
console.log('sw138-logout-modo-claro: ok');
