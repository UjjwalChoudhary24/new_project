/** @type {import('tailwindcss').Config} */
const alpha = (varName: string) => `rgb(var(${varName}) / <alpha-value>)`

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-body)'],
        display: ['var(--font-head)'],
      },
      colors: {
        canvas: alpha('--bg-canvas'),
        surface: alpha('--bg-surface'),
        subtle: alpha('--bg-subtle'),
        line: alpha('--border-line'),
        edge: alpha('--edge'),
        hill: {
          DEFAULT: alpha('--hill'),
          back: alpha('--hill-back'),
        },
        clay: {
          ink: alpha('--clay-ink'),
          mint: alpha('--clay-mint'),
          sun: alpha('--clay-sun'),
          pink: alpha('--clay-pink'),
          lavender: alpha('--clay-lavender'),
          raw: alpha('--clay-raw'),
        },
        raw: {
          DEFAULT: alpha('--clay-raw'),
          ink: alpha('--clay-ink'),
        },
        ink: {
          DEFAULT: alpha('--text-primary'),
          muted: alpha('--text-secondary'),
          faint: alpha('--text-tertiary'),
        },
        brand: {
          DEFAULT: alpha('--link'),
          hover: alpha('--accent-hover'),
          soft: alpha('--accent-soft'),
          foreground: alpha('--accent-foreground'),
        },
        status: {
          ok: alpha('--status-ok'),
          okSoft: alpha('--status-ok-soft'),
          okForeground: alpha('--status-ok-foreground'),
          pending: alpha('--status-pending'),
          pendingInk: alpha('--status-pending-ink'),
          warn: alpha('--status-warn'),
          warnSoft: alpha('--status-warn-soft'),
          err: alpha('--status-err'),
          errSoft: alpha('--status-err-soft'),
          errForeground: alpha('--status-err-foreground'),
        },
      },
      borderRadius: {
        'clay-sm': 'var(--r-sm)',
        'clay-md': 'var(--r-md)',
        'clay-lg': 'var(--r-lg)',
        pill: 'var(--r-pill)',
      },
      boxShadow: {
        subtle: 'var(--clay-soft)',
        card: 'var(--clay-soft)',
        'clay-soft': 'var(--clay-soft)',
        'clay-raised': 'var(--clay-raised)',
        'clay-pressed': 'var(--clay-pressed)',
      },
    },
  },
  plugins: [],
}
