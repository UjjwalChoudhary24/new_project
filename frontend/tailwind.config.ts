/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Figtree', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        display: ['"Bagel Fat One"', 'Figtree', 'system-ui', 'sans-serif'],
      },
      colors: {
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        subtle: 'var(--bg-subtle)',
        line: 'var(--border-line)',
        raw: {
          DEFAULT: 'var(--clay-raw)',
          ink: 'var(--clay-raw-ink)',
        },
        ink: {
          DEFAULT: 'var(--text-primary)',
          muted: 'var(--text-secondary)',
          faint: 'var(--text-tertiary)',
        },
        brand: {
          DEFAULT: 'var(--accent)',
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
