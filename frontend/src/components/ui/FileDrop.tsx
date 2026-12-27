import { useRef, useState, type DragEvent } from 'react'
import { FileUp } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface FileDropProps {
  accept?: string
  label?: string
  hint?: string
  selectedFile?: File | null
  disabled?: boolean
  onSelect: (file: File) => void
  className?: string
}

export function FileDrop({
  accept = '.pdf,.docx',
  label = 'Drop your file here, or click to choose',
  hint = 'PDF or DOCX, up to 5 MB',
  selectedFile,
  disabled = false,
  onSelect,
  className,
}: FileDropProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const handleDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault()
    setDragging(false)
    if (disabled) return
    const file = e.dataTransfer.files?.[0]
    if (file) onSelect(file)
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onSelect(file)
        }}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          'flex min-h-[140px] w-full flex-col items-center justify-center gap-2 rounded-clay-md border-2 border-dashed p-6 text-center transition-all',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 disabled:opacity-55',
          dragging
            ? 'border-brand bg-brand-soft/60 shadow-clay-pressed'
            : 'border-line bg-canvas/50 hover:border-brand/60 hover:bg-brand-soft/25',
          className,
        )}
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-clay-sm bg-surface text-brand shadow-clay-soft">
          <FileUp className="h-6 w-6" aria-hidden="true" />
        </span>
        <span className="text-sm font-semibold text-ink">
          {selectedFile ? selectedFile.name : label}
        </span>
        <span className="text-[13px] text-ink-muted">
          {selectedFile
            ? `${Math.max(1, Math.round(selectedFile.size / 1024))} KB — click to replace`
            : hint}
        </span>
      </button>
    </div>
  )
}
