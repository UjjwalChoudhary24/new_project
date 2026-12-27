import { Moon, MoonStar, Sun } from 'lucide-react'
import { getNextTheme, useTheme } from '@/context/ThemeContext'
import { Button } from '@/components/ui/Button'

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  const next = getNextTheme(theme)

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={toggleTheme}
      aria-label={`Switch to ${next} mode`}
      title={`Current: ${theme} · Switch to ${next} mode`}
      className="h-9 w-9 shrink-0 px-0 sm:h-8 sm:w-8"
    >
      {theme === 'light' && <Moon className="h-4 w-4" />}
      {theme === 'dark' && <MoonStar className="h-4 w-4" />}
      {theme === 'night' && <Sun className="h-4 w-4" />}
    </Button>
  )
}
