import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Download, FileText, Trash2, UploadCloud } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

interface UploadedDoc {
  id: string
  doc_type: string
  original_filename: string
  size_bytes: number
  parse_status: 'pending' | 'parsed' | 'failed'
  extraction_metadata: {
    parser?: string
    page_count?: number
    word_count?: number
    detected_sections?: string[]
    warnings?: string[]
    is_likely_scanned?: boolean
  }
  extracted_text?: string | null
  created_at: string
}

export function DocumentsPage() {
  const { user, accessToken, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)

  const [docType, setDocType] = useState('resume')
  const [uploading, setUploading] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [selectedDoc, setSelectedDoc] = useState<UploadedDoc | null>(null)

  const { data: docs, isLoading } = useQuery({
    queryKey: ['uploaded-documents', user?.id],
    queryFn: async (): Promise<UploadedDoc[]> => {
      const res = await apiFetch('/api/v1/documents', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load documents.')
      return (await res.json()) as UploadedDoc[]
    },
    enabled: Boolean(user && accessToken),
  })

  if (authLoading) return <Skeleton className="h-44 w-full rounded-xl" />

  if (!user || !accessToken) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-start gap-4 p-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <FileText className="h-5 w-5" />
            </div>
            <h1 className="text-base font-semibold text-ink">Sign in to upload private documents</h1>
            <p className="text-sm text-ink-muted">
              Uploaded PDF and DOCX files are validated by magic bytes, stored privately, and parsed
              with PyMuPDF or python-docx.
            </p>
          </div>
          <Link to="/login">
            <Button size="sm">Sign In</Button>
          </Link>
        </CardContent>
      </Card>
    )
  }

  const handleUpload = async (file: File) => {
    setFeedback(null)
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('doc_type', docType)

      const res = await apiFetch('/api/v1/documents/upload', {
        method: 'POST',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: formData,
      })
      const payload = await res.json()
      if (!res.ok) {
        throw new Error(payload?.error?.message || 'Upload failed.')
      }
      setSelectedDoc(payload as UploadedDoc)
      await queryClient.invalidateQueries({ queryKey: ['uploaded-documents', user.id] })
      setFeedback({
        tone: payload.parse_status === 'parsed' ? 'ok' : 'err',
        text:
          payload.parse_status === 'parsed'
            ? `Uploaded and parsed "${payload.original_filename}".`
            : `Uploaded "${payload.original_filename}", but text extraction raised warnings.`,
      })
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Upload failed.',
      })
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const handleInspect = async (id: string) => {
    const res = await apiFetch(`/api/v1/documents/${id}`, {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (res.ok) setSelectedDoc((await res.json()) as UploadedDoc)
  }

  const handleDownload = async (doc: UploadedDoc) => {
    const res = await apiFetch(`/api/v1/documents/${doc.id}/download`, {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!res.ok) return
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = doc.original_filename
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleDelete = async (id: string) => {
    const res = await apiFetch(`/api/v1/documents/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (res.ok) {
      if (selectedDoc?.id === id) setSelectedDoc(null)
      await queryClient.invalidateQueries({ queryKey: ['uploaded-documents', user.id] })
      setFeedback({ tone: 'ok', text: 'Document and private file permanently deleted.' })
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">Documents &amp; Parsing</h1>
        <p className="text-sm text-ink-muted">
          Upload resumes (PDF or DOCX, max 5 MB). Files are stored privately, never publicly exposed,
          and checked for ATS readability warnings.
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-3.5 py-2 text-xs ${
            feedback.tone === 'ok'
              ? 'border-status-ok/30 bg-status-okSoft text-status-ok'
              : 'border-status-warn/30 bg-status-warnSoft text-status-warn'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Upload Private Document</CardTitle>
          <CardDescription>Validates file extension, byte size, and PDF/DOCX signature.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
          <select
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
            className="h-10 rounded-lg border border-line bg-canvas px-3 text-xs text-ink sm:h-9"
          >
            <option value="resume">Resume</option>
            <option value="rejection_email">Rejection Email</option>
            <option value="interview_feedback">Interview Feedback</option>
            <option value="certificate">Certificate</option>
            <option value="other">Other</option>
          </select>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void handleUpload(file)
            }}
          />
          <Button size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
            <UploadCloud className="h-4 w-4" />
            {uploading ? 'Validating & Parsing…' : 'Choose PDF or DOCX'}
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Your Private Files</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {isLoading && <Skeleton className="h-20 w-full rounded-lg" />}
            {docs && docs.length === 0 && (
              <p className="text-xs text-ink-muted">No documents uploaded yet.</p>
            )}
            {docs?.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas p-3 text-xs"
              >
                <button
                  type="button"
                  onClick={() => void handleInspect(doc.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate font-semibold text-ink">{doc.original_filename}</p>
                  <p className="mt-0.5 text-ink-muted tabular-nums">
                    {Math.max(1, Math.round(doc.size_bytes / 1024))} KB • {doc.doc_type}
                  </p>
                </button>
                <Badge tone={doc.parse_status === 'parsed' ? 'ok' : 'warn'}>
                  {doc.parse_status}
                </Badge>
                <button
                  type="button"
                  aria-label={`Download ${doc.original_filename}`}
                  onClick={() => void handleDownload(doc)}
                  className="shrink-0 p-2 text-ink-muted hover:text-ink"
                >
                  <Download className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${doc.original_filename}`}
                  onClick={() => void handleDelete(doc.id)}
                  className="shrink-0 p-2 text-ink-faint hover:text-status-err"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Extraction &amp; Readability Report</CardTitle>
            <CardDescription>Select a document to inspect extracted text and warnings.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {!selectedDoc && (
              <p className="text-ink-muted">No document selected.</p>
            )}
            {selectedDoc && (
              <>
                <div className="flex flex-wrap gap-2">
                  {selectedDoc.extraction_metadata.parser && (
                    <Badge tone="neutral">Parser: {selectedDoc.extraction_metadata.parser}</Badge>
                  )}
                  {typeof selectedDoc.extraction_metadata.page_count === 'number' && (
                    <Badge tone="neutral">Pages: {selectedDoc.extraction_metadata.page_count}</Badge>
                  )}
                  {typeof selectedDoc.extraction_metadata.word_count === 'number' && (
                    <Badge tone="neutral">Words: {selectedDoc.extraction_metadata.word_count}</Badge>
                  )}
                </div>

                {!!selectedDoc.extraction_metadata.detected_sections?.length && (
                  <div className="flex flex-wrap gap-1.5">
                    <span className="font-medium text-ink-muted">Detected sections:</span>
                    {selectedDoc.extraction_metadata.detected_sections.map((s) => (
                      <Badge key={s} tone="brand">
                        {s}
                      </Badge>
                    ))}
                  </div>
                )}

                {!!selectedDoc.extraction_metadata.warnings?.length && (
                  <div className="space-y-1 rounded-lg border border-status-warn/30 bg-status-warnSoft p-3 text-status-warn">
                    {selectedDoc.extraction_metadata.warnings.map((w, i) => (
                      <p key={i} className="flex items-start gap-1.5">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        {w}
                      </p>
                    ))}
                  </div>
                )}

                {selectedDoc.extracted_text && (
                  <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-canvas p-3 font-mono text-[11px] leading-relaxed text-ink">
                    {selectedDoc.extracted_text}
                  </pre>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
