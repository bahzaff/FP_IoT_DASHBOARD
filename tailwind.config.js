/** @type {import('tailwindcss').Config} */
// Semua warna tema "Tanah & Daun" didefinisikan di src/index.css (CSS variable).
const c = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        page: c('page'),
        panel: c('panel'),
        inset: c('inset'),
        line: c('line'),
        ink: c('ink'),
        muted: c('muted'),
        leaf: c('leaf'),
        onleaf: c('onleaf'),
        soil: c('soil'),
        warn: c('warn'),
        danger: c('danger'),
        side: c('side'),
        onside: c('onside'),
        live: c('live'),
        stale: c('stale'),
        onstale: c('onstale'),
      },
    },
  },
  plugins: [],
};
