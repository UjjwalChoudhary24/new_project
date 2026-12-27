/** @type {import('tailwindcss').Config} */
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
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        subtle: 'var(--bg-subtle)',
        line: 'var(--border-line)',
        edge: 'var(--edge)',
        hill: {
          DEFAULT: 'var(--hill)',
          back: 'var(--hill-back)',
        },
        clay: {
          ink: 'var(--clay-ink)',
          mint: 'var(--clay-mint)',
          sun: 'var(--clay-sun)',
          pink: 'var(--clay-pink)',
          lavender: 'var(--clay-lavender)',
          raw: 'var(--clay-raw)',
        },
        raw: {
          DEFAULT: 'var(--clay-raw)',
          ink: 'var(--clay-ink)',
        },
        ink: {
          DEFAULT: 'var(--text-primary)',
          muted: 'var(--text-secondary)',
          faint: 'var(--text-tertiary)',
        },
        brand: {
          DEFAULT: 'var(--link)',
          hover: 'var(--accent-hover)',
          soft: 'var(--accent-soft)',
          foreground: 'var(--accent-foreground)',
        },
        status: {
          ok: 'var(--status-ok)',
          okSoft: 'var(--status-ok-soft)',
          okForeground: 'var(--status-ok-foreground)',
          pending: 'var(--status-pending)',
          pendingInk: 'var(--status-pending-ink)',
          warn: 'var(--status-warn)',
          warnSoft: 'var(--status-warn-soft)',
          err: 'var(--status-err)',
          errSoft: 'var(--status-err-soft)',
          errForeground: 'var(--status-err-foreground)',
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
