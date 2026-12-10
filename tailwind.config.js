/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        dot: ['"DotGothic16"', 'monospace'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        brand: {
          50: '#fff7ed',
          100: '#ffedd5',
          200: '#fed7aa',
          400: '#fb923c',
          500: '#f97316',
          600: '#e8611c',
          700: '#c2410c',
        },
        surface: {
          dark: '#0d0d0f',
          cardDark: '#17171b',
          elevatedDark: '#1f1f25',
          light: '#f3f4f6',
          cardLight: '#ffffff',
        },
      },
      boxShadow: {
        bento: '0 8px 30px -12px rgba(0, 0, 0, 0.14)',
        'bento-dark': '0 10px 34px -12px rgba(0, 0, 0, 0.65)',
        glow: '0 0 28px -6px rgba(249, 115, 22, 0.45)',
      },
    },
  },
  plugins: [],
};
