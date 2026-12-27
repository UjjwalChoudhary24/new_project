import { HEADLINE_FONTS, useTheme } from '@/context/ThemeContext'
import { cn } from '@/lib/utils'

export interface HeadlineFontPickerProps {
  compact?: boolean
  className?: string
}

/**
 * Interactive clay pill picker matching the preview's headline font switcher:
 * Soft serif (Fraunces), Handmade (Shantell Sans), and Bubbly (Baloo 2).
 */
export function HeadlineFontPicker({ compact = false, className }: HeadlineFontPickerProps) {
  const { headlineFont, setHeadlineFont } = useTheme()

  return (
    <div
      role="group"
      aria-label="Headline font"
      className={cn(
        'inline-flex flex-wrap items-center justify-center gap-2',
        className,
      )}
    >
      {HEADLINE_FONTS.map((font) => {
        const active = headlineFont === font.id
        return (
          <button
            key={font.id}
            type="button"
            aria-pressed={active}
            onClick={() => setHeadlineFont(font.id)}
            className={cn(
              'inline-flex items-center gap-2 rounded-pill font-extrabold transition-all duration-150',
              'hover:-translate-y-0.5 active:scale-95',
              compact ? 'min-h-[40px] px-3.5 text-[13px]' : 'min-h-[44px] px-4 text-[14px]',
              active
                ? 'bg-clay-lavender text-clay-ink shadow-clay-raised'
                : 'border border-line bg-surface text-ink shadow-clay-soft hover:bg-subtle',
            )}
          >
            <span
              aria-hidden="true"
              className="text-[15px] leading-none"
              style={{
                fontFamily: font.family,
                fontVariationSettings: font.soft ? `'SOFT' ${font.soft}` : 'normal',
              }}
            >
              {font.previewText}
            </span>
            <span>{font.label}</span>
          </button>
        )
      })}
    </div>
  )
}
