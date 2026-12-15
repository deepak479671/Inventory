export const DEFAULT_THEME = { primary: '#0ea5e9', secondary: '#6366f1', background: '#f5f6fa', text: '#0f172a' };
export const THEME_PRESETS = [
  { name: 'Ocean', ...DEFAULT_THEME },
  { name: 'Forest', primary: '#16a34a', secondary: '#ca8a04', background: '#f4f7f4', text: '#14231a' },
  { name: 'Royal', primary: '#6366f1', secondary: '#ec4899', background: '#f6f5ff', text: '#1e1b4b' },
  { name: 'Sunset', primary: '#f97316', secondary: '#e11d48', background: '#fff7ed', text: '#431407' },
  { name: 'Rose', primary: '#e11d48', secondary: '#0d9488', background: '#fff1f2', text: '#4c0519' },
  { name: 'Midnight', primary: '#38bdf8', secondary: '#a78bfa', background: '#0f172a', text: '#e2e8f0' },
];
export const THEME_KEYS = [
  ['primary', 'Standard colour', 'Buttons, active menu, links'],
  ['secondary', 'Secondary colour', 'Highlights, prices, charts'],
  ['background', 'Background colour', 'Page background'],
  ['text', 'Text colour', 'Headings and body text'],
];

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (v) => HEX.test(v || '');
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (a) => '#' + a.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** Nudges a colour toward black/white until it is readable on `bg` (WCAG AA). */
const readable = (c, bg, min = 4.5) => {
  const target = lum(bg) > 0.4 ? [0, 0, 0] : [255, 255, 255];
  for (let t = 0; t <= 1; t += 0.1) { const x = mix(c, target, t); if (contrast(x, bg) >= min) return x; }
  return target;
};
const onColor = (c) => (contrast(c, [255, 255, 255]) >= contrast(c, [17, 24, 39]) ? '#ffffff' : '#111827');

/** Derives the full UI palette from 4 chosen colours and applies it as CSS variables. */
export function applyTheme(input) {
  const t = { ...DEFAULT_THEME };
  for (const k of Object.keys(DEFAULT_THEME)) if (isHex(input?.[k])) t[k] = input[k];
  const [P, S, BG, TX] = [t.primary, t.secondary, t.background, t.text].map(rgb);
  const dark = lum(BG) < 0.25, white = [255, 255, 255], black = [0, 0, 0];
  const surface = mix(BG, white, dark ? 0.07 : 0.65);
  const ok = dark ? [74, 222, 128] : [21, 128, 61], danger = dark ? [248, 113, 113] : [220, 38, 38];
  const v = {
    '--primary': t.primary, '--primary-hover': toHex(mix(P, dark ? white : black, 0.15)), '--primary-soft': toHex(mix(P, surface, 0.88)),
    '--primary-text': toHex(readable(P, surface)), '--on-primary': onColor(P),
    '--secondary': t.secondary, '--secondary-soft': toHex(mix(S, surface, 0.88)), '--secondary-text': toHex(readable(S, surface)), '--on-secondary': onColor(S),
    '--bg': t.background, '--surface': toHex(surface), '--text': t.text, '--muted': toHex(mix(TX, BG, 0.42)), '--border': toHex(mix(TX, BG, 0.86)),
    '--ok': toHex(ok), '--ok-soft': toHex(mix(ok, surface, 0.86)), '--danger': toHex(danger), '--danger-soft': toHex(mix(danger, surface, 0.86)),
    'color-scheme': dark ? 'dark' : 'light',
  };
  const s = document.documentElement.style;
  for (const [k, val] of Object.entries(v)) s.setProperty(k, val);
  try { localStorage.setItem('theme', JSON.stringify(t)); } catch { /* private mode */ }
}
export const cachedTheme = () => { try { return JSON.parse(localStorage.getItem('theme')); } catch { return null; } };
