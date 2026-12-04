// M3 Expressive tonal palette generator from a seed hex color
function hexToHue(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 215;
  const d = max - min;
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return Math.round(h * 60);
}

const hsl = (h, s, l) => `hsl(${((h % 360) + 360) % 360}, ${s}%, ${l}%)`;

export function generateMd3Tokens(seedHex = '#2f6fed', isDark = false) {
  const h = hexToHue(seedHex);
  const secondaryHue = h + 20;
  const tertiaryHue = h + 65;

  if (isDark) {
    return {
      '--md-surface': hsl(h, 14, 6),
      '--md-surface-container-lowest': hsl(h, 16, 4),
      '--md-surface-container-low': hsl(h, 13, 10),
      '--md-surface-container': hsl(h, 12, 13),
      '--md-surface-container-high': hsl(h, 11, 17),
      '--md-surface-container-highest': hsl(h, 10, 21),
      '--md-on-surface': hsl(h, 14, 92),
      '--md-on-surface-variant': hsl(h, 10, 74),
      '--md-outline': hsl(h, 9, 54),
      '--md-outline-variant': hsl(h, 10, 26),

      '--md-primary': hsl(h, 84, 78),
      '--md-on-primary': hsl(h, 72, 18),
      '--md-primary-container': hsl(h, 52, 26),
      '--md-on-primary-container': hsl(h, 92, 91),

      '--md-secondary': hsl(secondaryHue, 42, 76),
      '--md-on-secondary': hsl(secondaryHue, 48, 18),
      '--md-secondary-container': hsl(secondaryHue, 28, 25),
      '--md-on-secondary-container': hsl(secondaryHue, 60, 89),

      '--md-tertiary': hsl(tertiaryHue, 52, 78),
      '--md-on-tertiary': hsl(tertiaryHue, 52, 18),
      '--md-tertiary-container': hsl(tertiaryHue, 32, 25),
      '--md-on-tertiary-container': hsl(tertiaryHue, 64, 89),

      '--md-error': '#ffb4ab',
      '--md-on-error': '#690005',
      '--md-error-container': '#93000a',
      '--md-on-error-container': '#ffdad6',

      '--md-inverse-surface': hsl(h, 12, 90),
      '--md-inverse-on-surface': hsl(h, 14, 16),
      '--md-inverse-primary': hsl(h, 74, 46),
    };
  }

  return {
    '--md-surface': hsl(h, 24, 97),
    '--md-surface-container-lowest': '#ffffff',
    '--md-surface-container-low': hsl(h, 22, 94),
    '--md-surface-container': hsl(h, 20, 91),
    '--md-surface-container-high': hsl(h, 18, 87),
    '--md-surface-container-highest': hsl(h, 16, 83),
    '--md-on-surface': hsl(h, 16, 12),
    '--md-on-surface-variant': hsl(h, 10, 34),
    '--md-outline': hsl(h, 9, 46),
    '--md-outline-variant': hsl(h, 14, 78),

    '--md-primary': hsl(h, 78, 45),
    '--md-on-primary': '#ffffff',
    '--md-primary-container': hsl(h, 88, 90),
    '--md-on-primary-container': hsl(h, 76, 16),

    '--md-secondary': hsl(secondaryHue, 38, 42),
    '--md-on-secondary': '#ffffff',
    '--md-secondary-container': hsl(secondaryHue, 48, 88),
    '--md-on-secondary-container': hsl(secondaryHue, 54, 17),

    '--md-tertiary': hsl(tertiaryHue, 46, 40),
    '--md-on-tertiary': '#ffffff',
    '--md-tertiary-container': hsl(tertiaryHue, 52, 88),
    '--md-on-tertiary-container': hsl(tertiaryHue, 58, 17),

    '--md-error': '#ba1a1a',
    '--md-on-error': '#ffffff',
    '--md-error-container': '#ffdad6',
    '--md-on-error-container': '#410002',

    '--md-inverse-surface': hsl(h, 14, 18),
    '--md-inverse-on-surface': hsl(h, 16, 94),
    '--md-inverse-primary': hsl(h, 84, 78),
  };
}

export function applyMd3Theme(seedHex, isDark) {
  const tokens = generateMd3Tokens(seedHex, isDark);
  const root = document.documentElement;
  Object.entries(tokens).forEach(([k, v]) => root.style.setProperty(k, v));
  document.body.classList.toggle('dark', isDark);
}
