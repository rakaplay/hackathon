// MD3-inspired tonal palette generator from a seed hue (0..360) or hex color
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
  const secondaryHue = h + 18;
  const tertiaryHue = h + 65;

  if (isDark) {
    return {
      '--md-surface': '#0a0b0e',
      '--md-surface-container-low': '#111318',
      '--md-surface-container': '#171a21',
      '--md-surface-container-high': '#20242d',
      '--md-on-surface': '#eceef3',
      '--md-on-surface-variant': '#b4bac6',
      '--md-outline-variant': '#323744',

      '--md-primary': hsl(h, 82, 76),
      '--md-on-primary': hsl(h, 70, 18),
      '--md-primary-container': hsl(h, 48, 25),
      '--md-on-primary-container': hsl(h, 90, 90),

      '--md-secondary-container': hsl(secondaryHue, 24, 23),
      '--md-on-secondary-container': hsl(secondaryHue, 55, 88),

      '--md-tertiary-container': hsl(tertiaryHue, 28, 24),
      '--md-on-tertiary-container': hsl(tertiaryHue, 60, 88),
    };
  }

  // Warm creamy light theme
  return {
    '--md-surface': '#fcf8f2',
    '--md-surface-container-low': '#f6f0e7',
    '--md-surface-container': '#efe8dd',
    '--md-surface-container-high': '#e7dfd2',
    '--md-on-surface': '#1e1b18',
    '--md-on-surface-variant': '#524c44',
    '--md-outline-variant': '#d5cbbd',

    '--md-primary': hsl(h, 76, 46),
    '--md-on-primary': '#ffffff',
    '--md-primary-container': hsl(h, 85, 90),
    '--md-on-primary-container': hsl(h, 75, 18),

    '--md-secondary-container': hsl(secondaryHue, 42, 88),
    '--md-on-secondary-container': hsl(secondaryHue, 50, 18),

    '--md-tertiary-container': hsl(tertiaryHue, 45, 88),
    '--md-on-tertiary-container': hsl(tertiaryHue, 55, 18),
  };
}

export function applyMd3Theme(seedHex, isDark) {
  const tokens = generateMd3Tokens(seedHex, isDark);
  const root = document.documentElement;
  Object.entries(tokens).forEach(([k, v]) => root.style.setProperty(k, v));
  document.body.classList.toggle('dark', isDark);
}
