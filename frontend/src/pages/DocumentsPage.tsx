import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, Download, Trash2, UploadCloud } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { apiFetch } from '@/lib/api'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  FileDrop,
  Select,
  Skeleton,
  useToast,
} from '@/components/ui'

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
  const toast = useToast()

  const [docType, setDocType] = useState('resume')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [selectedDoc, setSelectedDoc] = useState<UploadedDoc | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<UploadedDoc | null>(null)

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

  if (authLoading) return <Skeleton className="h-44 w-full rounded-clay-md" />

  if (!user || !accessToken) {
    return (
      <EmptyState
        title="Sign in to upload documents"
        description="PDF and DOCX files stay private and are checked for readability."
        action={
          <Link to="/login">
            <Button size="sm">Sign in</Button>
          </Link>
        }
      />
    )
  }

  const handleUpload = async () => {
    if (!selectedFile) return
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', selectedFile)
      formData.append('doc_type', docType)

      const res = await apiFetch('/api/v1/documents/upload', {
        method: 'POST',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: formData,
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload?.error?.message || 'Upload failed.')
      setSelectedDoc(payload as UploadedDoc)
      setSelectedFile(null)
      await queryClient.invalidateQueries({ queryKey: ['uploaded-documents', user.id] })
      if (payload.parse_status === 'parsed') {
        toast.success(`Uploaded "${payload.original_filename}".`)
      } else {
        toast.info(`Uploaded "${payload.original_filename}" with readability warnings.`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed.')
    } finally {
      setUploading(false)
    }
  }

  const handleInspect = async (id: string) => {
    try {
      const res = await apiFetch(`/api/v1/documents/${id}`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) {
        toast.error('Could not load document details.')
        return
      }
      setSelectedDoc((await res.json()) as UploadedDoc)
    } catch {
      toast.error('Network error while reading document details.')
    }
  }

  const handleDownload = async (doc: UploadedDoc) => {
    try {
      const res = await apiFetch(`/api/v1/documents/${doc.id}/download`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) {
        toast.error('Could not download file.')
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = doc.original_filename
      link.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Network error while downloading file.')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      const res = await apiFetch(`/api/v1/documents/${deleteTarget.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (res.ok) {
        if (selectedDoc?.id === deleteTarget.id) setSelectedDoc(null)
        await queryClient.invalidateQueries({ queryKey: ['uploaded-documents', user.id] })
        toast.success('Document deleted.')
      } else {
        toast.error('Could not delete document.')
      }
    } catch {
      toast.error('Network error while deleting document.')
    } finally {
      setDeleteTarget(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-[31px] leading-tight text-ink">Documents</h1>
        <p className="max-w-[65ch] text-base text-ink-muted">
          Upload resumes or supporting files (PDF or DOCX, up to 5 MB). Files stay private and are
          checked for sections and readability.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Upload a file</CardTitle>
          <CardDescription>Drop a PDF or DOCX below and pick its document type.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <FileDrop
            accept=".pdf,.docx"
            selectedFile={selectedFile}
            disabled={uploading}
            onSelect={setSelectedFile}
          />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Select
              label="Document type"
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              wrapperClassName="sm:w-56"
            >
              <option value="resume">Resume</option>
              <option value="rejection_email">Rejection email</option>
              <option value="interview_feedback">Interview feedback</option>
              <option value="certificate">Certificate</option>
              <option value="other">Other</option>
            </Select>
            <Button
              loading={uploading}
              disabled={!selectedFile}
              onClick={() => void handleUpload()}
            >
              <UploadCloud className="h-4 w-4" aria-hidden="true" />
              {uploading ? 'Reading file...' : 'Upload & check'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Your private files</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {isLoading && <Skeleton className="h-20 w-full rounded-clay-sm" />}
            {docs && docs.length === 0 && (
              <EmptyState
                title="No files uploaded yet"
                description="Drop your resume above to inspect what gets extracted."
              />
            )}
            {docs?.map((doc) => (
              <div
                key={doc.id}
                className={`flex items-center justify-between gap-2 rounded-clay-sm border p-3 ${
                  selectedDoc?.id === doc.id
                    ? 'border-brand bg-brand-soft/45'
                    : 'border-line bg-canvas/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void handleInspect(doc.id)}
                  className="min-w-0 flex-1 text-left focus-visible:outline-none"
                >
                  <p className="truncate text-sm font-semibold text-ink">{doc.original_filename}</p>
                  <p className="mt-0.5 tabular-nums text-[13px] text-ink-muted">
                    {Math.max(1, Math.round(doc.size_bytes / 1024))} KB · {doc.doc_type.replace(/_/g, ' ')}
                  </p>
                </button>
                <Badge tone={doc.parse_status === 'parsed' ? 'ok' : 'warn'}>
                  {doc.parse_status}
                </Badge>
                <button
                  type="button"
                  aria-label={`Download ${doc.original_filename}`}
                  onClick={() => void handleDownload(doc)}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-subtle hover:text-ink"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${doc.original_filename}`}
                  onClick={() => setDeleteTarget(doc)}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-status-errSoft hover:text-status-err"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Readability check</CardTitle>
            <CardDescription>Select a file to inspect sections and extracted text.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!selectedDoc ? (
              <EmptyState title="Select a file to inspect" />
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {typeof selectedDoc.extraction_metadata.page_count === 'number' && (
                    <Badge tone="neutral">Pages: {selectedDoc.extraction_metadata.page_count}</Badge>
                  )}
                  {typeof selectedDoc.extraction_metadata.word_count === 'number' && (
                    <Badge tone="neutral">Words: {selectedDoc.extraction_metadata.word_count}</Badge>
                  )}
                </div>

                {!!selectedDoc.extraction_metadata.detected_sections?.length && (
                  <div className="space-y-1.5">
                    <p className="text-[13px] font-semibold text-ink">Detected sections</p>
                    <ul className="grid grid-cols-2 gap-1.5">
                      {selectedDoc.extraction_metadata.detected_sections.map((s) => (
                        <li
                          key={s}
                          className="flex items-center gap-1.5 rounded-clay-sm bg-status-okSoft/60 px-2.5 py-1.5 text-[13px] font-medium capitalize text-status-ok"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {s}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {!!selectedDoc.extraction_metadata.warnings?.length && (
                  <div className="space-y-1.5 rounded-clay-sm border border-status-warn/40 bg-status-warnSoft p-3 text-[13px] text-status-warn">
                    {selectedDoc.extraction_metadata.warnings.map((w, i) => (
                      <p key={i} className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        {w}
                      </p>
                    ))}
                  </div>
                )}

                {selectedDoc.extracted_text && (
                  <pre data-lenis-prevent className="max-h-60 overflow-auto whitespace-pre-wrap rounded-clay-sm border border-line bg-canvas/70 p-3 font-mono text-[13px] leading-relaxed text-ink">
                    {selectedDoc.extracted_text}
                  </pre>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete document?"
        description={
          deleteTarget ? `Permanently delete "${deleteTarget.original_filename}"?` : ''
        }
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  )
}
