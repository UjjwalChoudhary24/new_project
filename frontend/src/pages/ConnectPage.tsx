import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Ban,
  Bell,
  Building2,
  Check,
  ExternalLink,
  Flag,
  Heart,
  MessageCircle,
  Send,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

export type ConnectSection = 'feed' | 'network' | 'requests' | 'messages' | 'notifications' | 'profile'

interface PersonCard {
  id: string
  full_name: string
  account_role: string
  headline: string | null
  location: string | null
  followers_count: number
  connections_count: number
  is_following?: boolean
  is_connected?: boolean
}

interface CompanyCard {
  id: string
  name: string
  industry: string | null
  is_verified: boolean
  followers_count: number
  is_following: boolean
}

interface FeedPost {
  id: string
  author_id: string
  author_name: string
  author_role: string
  post_type: string
  body: string
  link_url: string | null
  link_label: string | null
  is_own: boolean
  reactions_count: number
  my_reaction: string | null
  comments: Array<{ id: string; author_name: string; body: string; created_at: string }>
  created_at: string
}

const CONNECT_TABS: Array<{ key: ConnectSection; to: string; label: string }> = [
  { key: 'feed', to: '/connect/feed', label: 'Feed' },
  { key: 'network', to: '/connect/network', label: 'Discover People' },
  { key: 'requests', to: '/connect/requests', label: 'Requests & Connections' },
  { key: 'messages', to: '/connect/messages', label: 'Messages' },
  { key: 'notifications', to: '/connect/notifications', label: 'Notifications' },
]

export function ConnectPage({ section = 'feed' }: { section?: ConnectSection }) {
  const { user, accessToken } = useAuth()
  const { id: profileId } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()

  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [postBody, setPostBody] = useState('')
  const [postType, setPostType] = useState('update')
  const [postLink, setPostLink] = useState('')
  const [commentText, setCommentText] = useState<Record<string, string>>({})
  const [activeConvId, setActiveConvId] = useState<string | null>(null)
  const [dmText, setDmText] = useState('')
  const [dmRecipient, setDmRecipient] = useState('')
  const [dmType, setDmType] = useState<'text' | 'interview_invitation'>('text')

  const authHeader = { Authorization: `Bearer ${accessToken}` }

  const { data: feed, isLoading: feedLoading } = useQuery({
    queryKey: ['connect-feed'],
    queryFn: async (): Promise<FeedPost[]> => {
      const res = await apiFetch('/api/v1/connect/feed', { credentials: 'include', headers: authHeader })
      return res.ok ? ((await res.json()) as FeedPost[]) : []
    },
    enabled: Boolean(accessToken && section === 'feed'),
  })

  const { data: people } = useQuery({
    queryKey: ['connect-people'],
    queryFn: async (): Promise<PersonCard[]> => {
      const res = await apiFetch('/api/v1/connect/discover/people', {
        credentials: 'include',
        headers: authHeader,
      })
      return res.ok ? ((await res.json()) as PersonCard[]) : []
    },
    enabled: Boolean(accessToken && section === 'network'),
  })

  const { data: companies } = useQuery({
    queryKey: ['connect-companies'],
    queryFn: async (): Promise<CompanyCard[]> => {
      const res = await apiFetch('/api/v1/connect/discover/companies', {
        credentials: 'include',
        headers: authHeader,
      })
      return res.ok ? ((await res.json()) as CompanyCard[]) : []
    },
    enabled: Boolean(accessToken && section === 'network'),
  })

  const { data: requests } = useQuery({
    queryKey: ['connect-requests'],
    queryFn: async () => {
      const res = await apiFetch('/api/v1/connect/connections/requests', {
        credentials: 'include',
        headers: authHeader,
      })
      return res.ok
        ? ((await res.json()) as {
            received: Array<{ id: string; user_id: string; full_name: string; account_role: string; note: string | null }>
            sent: Array<{ id: string; user_id: string; full_name: string; account_role: string; note: string | null }>
          })
        : { received: [], sent: [] }
    },
    enabled: Boolean(accessToken && section === 'requests'),
  })

  const { data: connections } = useQuery({
    queryKey: ['connect-connections'],
    queryFn: async (): Promise<PersonCard[]> => {
      const res = await apiFetch('/api/v1/connect/connections', {
        credentials: 'include',
        headers: authHeader,
      })
      return res.ok ? ((await res.json()) as PersonCard[]) : []
    },
    enabled: Boolean(accessToken && (section === 'requests' || section === 'messages')),
  })

  const { data: convs } = useQuery({
    queryKey: ['connect-convs'],
    queryFn: async () => {
      const res = await apiFetch('/api/v1/connect/conversations', {
        credentials: 'include',
        headers: authHeader,
      })
      return res.ok
        ? ((await res.json()) as Array<{
            id: string
            other_user_id: string
            other_user_name: string
            last_message: string
            unread: number
          }>)
        : []
    },
    enabled: Boolean(accessToken && section === 'messages'),
  })

  const currentConvId = activeConvId ?? convs?.[0]?.id ?? null

  const { data: messages } = useQuery({
    queryKey: ['connect-messages', currentConvId],
    queryFn: async () => {
      const res = await apiFetch(`/api/v1/connect/conversations/${currentConvId}/messages`, {
        credentials: 'include',
        headers: authHeader,
      })
      return res.ok
        ? ((await res.json()) as Array<{
            id: string
            is_mine: boolean
            body: string
            message_type: string
            created_at: string
          }>)
        : []
    },
    enabled: Boolean(accessToken && section === 'messages' && currentConvId),
  })

  const { data: notifs } = useQuery({
    queryKey: ['connect-notifs'],
    queryFn: async () => {
      const res = await apiFetch('/api/v1/connect/notifications', {
        credentials: 'include',
        headers: authHeader,
      })
      return res.ok
        ? ((await res.json()) as Array<{
            id: string
            title: string
            body: string
            target_href: string | null
            is_read: boolean
            created_at: string
          }>)
        : []
    },
    enabled: Boolean(accessToken && section === 'notifications'),
  })

  const { data: publicProfile } = useQuery({
    queryKey: ['connect-profile', profileId],
    queryFn: async () => {
      const res = await apiFetch(`/api/v1/connect/profile/${profileId}`, {
        credentials: 'include',
        headers: authHeader,
      })
      if (!res.ok) throw new Error('Profile unavailable.')
      return (await res.json()) as PersonCard & {
        is_self: boolean
        can_message: boolean
        mutual_connections_count: number
        skills: string[]
        projects: Array<{ title: string; description: string | null; tech_stack: string[] }>
        posts: Array<{ id: string; body: string; post_type: string; created_at: string }>
      }
    },
    enabled: Boolean(accessToken && section === 'profile' && profileId),
  })

  const apiCall = async (url: string, init: RequestInit, okText: string, invalidate: string[]) => {
    setMsg(null)
    try {
      const res = await apiFetch(url, {
        ...init,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeader, ...(init.headers ?? {}) },
      })
      if (!res.ok) {
        let errMsg = 'Request failed.'
        try {
          errMsg = (await res.json())?.error?.message || errMsg
        } catch {
          // non-JSON
        }
        setMsg({ tone: 'err', text: errMsg })
        return
      }
      for (const k of invalidate) {
        await qc.invalidateQueries({ queryKey: [k] })
      }
      setMsg({ tone: 'ok', text: okText })
    } catch {
      setMsg({ tone: 'err', text: 'Network error. Please try again.' })
    }
  }

  const submitPost = async (e: FormEvent) => {
    e.preventDefault()
    if (!postBody.trim()) return
    await apiCall(
      '/api/v1/connect/posts',
      {
        method: 'POST',
        body: JSON.stringify({
          post_type: postType,
          body: postBody.trim(),
          link_url: postLink.trim() || null,
        }),
      },
      'Published update.',
      ['connect-feed'],
    )
    setPostBody('')
    setPostLink('')
  }

  const sendMessage = async (e: FormEvent) => {
    e.preventDefault()
    const recipientId =
      dmRecipient || convs?.find((c) => c.id === currentConvId)?.other_user_id || ''
    if (!recipientId || !dmText.trim()) return
    await apiCall(
      '/api/v1/connect/messages',
      {
        method: 'POST',
        body: JSON.stringify({ recipient_id: recipientId, body: dmText.trim(), message_type: dmType }),
      },
      'Message sent.',
      ['connect-convs', 'connect-messages'],
    )
    setDmText('')
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-ink">OpportuneX Connect</h1>
          <Badge tone="brand">Professional Network</Badge>
        </div>
        <p className="text-sm text-ink-muted">
          Follow professionals and companies, share project milestones, and message securely —
          emails, phone numbers, and private resumes are never exposed by default.
        </p>
      </div>

      {msg && (
        <div
          className={`rounded-lg border px-3.5 py-2 text-xs ${
            msg.tone === 'ok'
              ? 'border-status-ok/30 bg-status-okSoft text-status-ok'
              : 'border-status-err/30 bg-status-errSoft text-status-err'
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="no-scrollbar flex flex-nowrap gap-1 overflow-x-auto border-b border-line pb-2">
        {CONNECT_TABS.map((t) => (
          <Link
            key={t.key}
            to={t.to}
            className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium sm:py-1.5 ${
              section === t.key ? 'bg-brand-soft text-brand' : 'text-ink-muted hover:bg-subtle'
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {/* FEED */}
      {section === 'feed' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Share a Professional Update</CardTitle>
              <CardDescription>Projects, certifications, achievements, or learning progress.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void submitPost(e)} className="space-y-2.5 text-xs">
                <div className="flex flex-wrap gap-2">
                  <select
                    value={postType}
                    onChange={(e) => setPostType(e.target.value)}
                    className="h-9 rounded-lg border border-line bg-canvas px-3"
                  >
                    <option value="update">Update</option>
                    <option value="project">New Project</option>
                    <option value="certification">Certification</option>
                    <option value="achievement">Achievement</option>
                    <option value="portfolio">Portfolio Update</option>
                    <option value="milestone">Career Milestone</option>
                    <option value="learning">Learning Progress</option>
                  </select>
                  <input
                    type="url"
                    value={postLink}
                    onChange={(e) => setPostLink(e.target.value)}
                    placeholder="Optional https:// project or repo link"
                    className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3"
                  />
                </div>
                <textarea
                  required
                  rows={3}
                  value={postBody}
                  onChange={(e) => setPostBody(e.target.value)}
                  placeholder="Share what you built or learned…"
                  className="w-full rounded-lg border border-line bg-canvas p-2.5"
                />
                <Button type="submit" size="sm">Publish Update</Button>
              </form>
            </CardContent>
          </Card>

          {feedLoading && <Skeleton className="h-36 w-full rounded-xl" />}
          {feed && feed.length === 0 && (
            <Card className="border-dashed">
              <CardContent className="p-6 text-xs text-ink-muted">
                No posts yet — publish your first project or milestone update above!
              </CardContent>
            </Card>
          )}
          {feed?.map((p) => (
            <Card key={p.id}>
              <CardHeader className="flex-row items-start justify-between gap-2 space-y-0">
                <div className="min-w-0">
                  <Link
                    to={`/connect/profile/${p.author_id}`}
                    className="font-semibold text-ink hover:underline"
                  >
                    {p.author_name}
                  </Link>
                  <div className="mt-0.5 flex flex-wrap gap-1.5 text-[13px] text-ink-muted">
                    <Badge tone="neutral">{p.author_role}</Badge>
                    <Badge tone="brand">{p.post_type}</Badge>
                    <span>{p.created_at.slice(0, 10)}</span>
                  </div>
                </div>
                <div className="flex gap-1">
                  {p.is_own ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Delete post"
                      onClick={() =>
                        void apiCall(
                          `/api/v1/connect/posts/${p.id}`,
                          { method: 'DELETE' },
                          'Post deleted.',
                          ['connect-feed'],
                        )
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-status-err" />
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Report post"
                      onClick={() =>
                        void apiCall(
                          '/api/v1/connect/reports',
                          {
                            method: 'POST',
                            body: JSON.stringify({
                              target_type: 'post',
                              target_id: p.id,
                              reason: 'Reported from feed for moderation review',
                            }),
                          },
                          'Reported for admin review.',
                          [],
                        )
                      }
                    >
                      <Flag className="h-3.5 w-3.5 text-ink-faint" />
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <p className="whitespace-pre-wrap text-ink">{p.body}</p>
                {p.link_url && (
                  <a
                    href={p.link_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 break-all text-brand hover:underline"
                  >
                    {p.link_label || p.link_url} <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                )}
                <div className="flex items-center gap-3 border-t border-line pt-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void apiCall(
                        `/api/v1/connect/posts/${p.id}/react`,
                        { method: 'POST', body: JSON.stringify({ reaction_type: 'like' }) },
                        'Reacted.',
                        ['connect-feed'],
                      )
                    }
                  >
                    <Heart className={`h-3.5 w-3.5 ${p.my_reaction ? 'fill-brand text-brand' : ''}`} />
                    {p.reactions_count}
                  </Button>
                  <span className="flex items-center gap-1 text-ink-muted">
                    <MessageCircle className="h-3.5 w-3.5" /> {p.comments.length}
                  </span>
                </div>
                {p.comments.map((c) => (
                  <div key={c.id} className="rounded-clay-sm bg-subtle px-3 py-2">
                    <span className="font-semibold text-ink">{c.author_name}: </span>
                    <span className="text-ink-muted">{c.body}</span>
                  </div>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    const txt = (commentText[p.id] || '').trim()
                    if (!txt) return
                    void apiCall(
                      `/api/v1/connect/posts/${p.id}/comments`,
                      { method: 'POST', body: JSON.stringify({ body: txt }) },
                      'Comment added.',
                      ['connect-feed'],
                    )
                    setCommentText((prev) => ({ ...prev, [p.id]: '' }))
                  }}
                  className="flex gap-2"
                >
                  <input
                    value={commentText[p.id] || ''}
                    onChange={(e) => setCommentText((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    placeholder="Write a comment…"
                    className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-canvas px-2.5"
                  />
                  <Button type="submit" variant="secondary" size="sm">Reply</Button>
                </form>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* NETWORK */}
      {section === 'network' && (
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Discover Professionals</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {(!people || people.length === 0) && (
                <p className="text-xs text-ink-muted">No discoverable profiles yet.</p>
              )}
              {people?.map((p) => (
                <div key={p.id} className="flex flex-col justify-between gap-2 rounded-lg border border-line bg-canvas p-3.5 text-xs">
                  <div>
                    <Link to={`/connect/profile/${p.id}`} className="text-sm font-semibold text-ink hover:underline">
                      {p.full_name}
                    </Link>
                    <p className="text-ink-muted">{p.headline || p.account_role}</p>
                    <div className="mt-1 flex gap-1.5">
                      <Badge tone="neutral">{p.account_role}</Badge>
                      <Badge tone="neutral">{p.followers_count} followers</Badge>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant={p.is_following ? 'secondary' : 'primary'}
                      size="sm"
                      onClick={() =>
                        void apiCall(
                          `/api/v1/connect/follow/user/${p.id}`,
                          { method: p.is_following ? 'DELETE' : 'POST' },
                          p.is_following ? 'Unfollowed.' : 'Now following.',
                          ['connect-people'],
                        )
                      }
                    >
                      {p.is_following ? 'Following' : 'Follow'}
                    </Button>
                    {!p.is_connected && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          void apiCall(
                            '/api/v1/connect/connections/requests',
                            { method: 'POST', body: JSON.stringify({ receiver_id: p.id }) },
                            'Connection request sent.',
                            ['connect-requests'],
                          )
                        }
                      >
                        <UserPlus className="h-3.5 w-3.5" /> Connect
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Discover Companies</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {(!companies || companies.length === 0) && (
                <p className="text-xs text-ink-muted">No companies registered yet.</p>
              )}
              {companies?.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas p-3.5 text-xs">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-semibold text-ink">
                      <Building2 className="h-3.5 w-3.5 text-ink-muted" /> {c.name}
                    </p>
                    <p className="text-ink-muted">
                      {c.industry || 'Company'} • {c.followers_count} followers
                    </p>
                  </div>
                  <Button
                    variant={c.is_following ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={() =>
                      void apiCall(
                        `/api/v1/connect/follow/company/${c.id}`,
                        { method: c.is_following ? 'DELETE' : 'POST' },
                        c.is_following ? 'Unfollowed company.' : 'Following company.',
                        ['connect-companies'],
                      )
                    }
                  >
                    {c.is_following ? 'Following' : 'Follow'}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* REQUESTS & CONNECTIONS */}
      {section === 'requests' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Pending Received Requests</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(!requests || requests.received.length === 0) && (
                <p className="text-ink-muted">No pending incoming requests.</p>
              )}
              {requests?.received.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-canvas p-3">
                  <div>
                    <p className="font-semibold text-ink">{r.full_name}</p>
                    <p className="text-ink-muted">{r.note || r.account_role}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <Button size="sm" onClick={() => void apiCall(`/api/v1/connect/connections/requests/${r.id}/accept`, { method: 'POST' }, 'Connected!', ['connect-requests', 'connect-connections'])}>
                      <Check className="h-3.5 w-3.5" /> Accept
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => void apiCall(`/api/v1/connect/connections/requests/${r.id}/reject`, { method: 'POST' }, 'Rejected.', ['connect-requests'])}>
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Your Connections ({connections?.length ?? 0})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(!connections || connections.length === 0) && (
                <p className="text-ink-muted">No accepted connections yet.</p>
              )}
              {connections?.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-canvas p-3">
                  <Link to={`/connect/profile/${c.id}`} className="font-semibold text-ink hover:underline">
                    {c.full_name}
                  </Link>
                  <div className="flex gap-1.5">
                    <Button variant="secondary" size="sm" onClick={() => { setDmRecipient(c.id); navigate('/connect/messages') }}>
                      Message
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => void apiCall(`/api/v1/connect/connections/${c.id}`, { method: 'DELETE' }, 'Connection removed.', ['connect-connections'])}>
                      <UserMinus className="h-3.5 w-3.5 text-status-err" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* MESSAGES */}
      {section === 'messages' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader><CardTitle>Conversations</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {convs?.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveConvId(c.id)}
                  className={`w-full rounded-lg border p-3 text-left ${
                    currentConvId === c.id ? 'border-brand bg-brand-soft/40' : 'border-line bg-canvas'
                  }`}
                >
                  <div className="flex justify-between">
                    <span className="font-semibold text-ink">{c.other_user_name}</span>
                    {c.unread > 0 && <Badge tone="brand">New</Badge>}
                  </div>
                  <p className="truncate text-ink-muted">{c.last_message}</p>
                </button>
              ))}
              {(!convs || convs.length === 0) && (
                <p className="text-ink-muted">No messages yet. Select a connection to start chatting.</p>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Direct Messages</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-[14px]">
              <div data-lenis-prevent className="max-h-72 space-y-2.5 overflow-y-auto rounded-clay-sm border border-line bg-canvas p-3.5">
                {messages?.map((m) => (
                  <div key={m.id} className={`flex ${m.is_mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] rounded-lg px-3 py-2 ${m.is_mine ? 'bg-brand text-brand-foreground' : 'bg-subtle text-ink'}`}>
                      {m.message_type === 'interview_invitation' && (
                        <p className="mb-0.5 text-[13px] font-semibold uppercase opacity-80">Interview Invitation</p>
                      )}
                      <p>{m.body}</p>
                    </div>
                  </div>
                ))}
              </div>
              <form onSubmit={(e) => void sendMessage(e)} className="space-y-2">
                {!currentConvId && connections && connections.length > 0 && (
                  <select
                    value={dmRecipient}
                    onChange={(e) => setDmRecipient(e.target.value)}
                    className="h-9 w-full rounded-lg border border-line bg-canvas px-3"
                  >
                    <option value="">Select recipient…</option>
                    {connections.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
                  </select>
                )}
                <div className="flex flex-wrap gap-2">
                  {user?.account_role === 'recruiter' && (
                    <select
                      value={dmType}
                      onChange={(e) => setDmType(e.target.value as 'text' | 'interview_invitation')}
                      className="h-9 rounded-lg border border-line bg-canvas px-2"
                    >
                      <option value="text">Message</option>
                      <option value="interview_invitation">Interview Invite</option>
                    </select>
                  )}
                  <input
                    required
                    value={dmText}
                    onChange={(e) => setDmText(e.target.value)}
                    placeholder="Write a message…"
                    className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3"
                  />
                  <Button type="submit" size="sm"><Send className="h-3.5 w-3.5" /> Send</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* NOTIFICATIONS */}
      {section === 'notifications' && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-1.5"><Bell className="h-4 w-4 text-brand" /> Notifications</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(!notifs || notifs.length === 0) && <p className="text-ink-muted">You are all caught up!</p>}
            {notifs?.map((n) => (
              <div key={n.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 ${n.is_read ? 'border-line bg-canvas' : 'border-brand/40 bg-brand-soft/30'}`}>
                <div>
                  <p className="font-semibold text-ink">{n.title}</p>
                  {n.body && <p className="text-ink-muted">{n.body}</p>}
                </div>
                {!n.is_read && (
                  <Button variant="secondary" size="sm" onClick={() => void apiCall(`/api/v1/connect/notifications/${n.id}/read`, { method: 'POST' }, 'Marked read.', ['connect-notifs'])}>
                    Mark read
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* PUBLIC PROFILE */}
      {section === 'profile' && publicProfile && (
        <Card>
          <CardHeader className="flex-col items-start justify-between gap-3 space-y-0 sm:flex-row">
            <div>
              <CardTitle className="text-lg">{publicProfile.full_name}</CardTitle>
              <CardDescription>{publicProfile.headline || publicProfile.account_role}</CardDescription>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge tone="brand">{publicProfile.account_role}</Badge>
                <Badge tone="neutral">{publicProfile.followers_count} followers</Badge>
                <Badge tone="neutral"><Users className="h-3 w-3" /> {publicProfile.connections_count} connections</Badge>
                {publicProfile.mutual_connections_count > 0 && (
                  <Badge tone="ok">{publicProfile.mutual_connections_count} mutual</Badge>
                )}
              </div>
            </div>
            {!publicProfile.is_self && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => void apiCall(`/api/v1/connect/follow/user/${publicProfile.id}`, { method: publicProfile.is_following ? 'DELETE' : 'POST' }, 'Updated follow status.', ['connect-profile'])}>
                  {publicProfile.is_following ? 'Unfollow' : 'Follow'}
                </Button>
                {!publicProfile.is_connected && (
                  <Button variant="secondary" size="sm" onClick={() => void apiCall('/api/v1/connect/connections/requests', { method: 'POST', body: JSON.stringify({ receiver_id: publicProfile.id }) }, 'Request sent.', ['connect-requests'])}>
                    Connect
                  </Button>
                )}
                {publicProfile.can_message && (
                  <Button variant="secondary" size="sm" onClick={() => { setDmRecipient(publicProfile.id); navigate('/connect/messages') }}>
                    Message
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => void apiCall(`/api/v1/connect/blocks/${publicProfile.id}`, { method: 'POST' }, 'User blocked.', ['connect-people', 'connect-feed'])}>
                  <Ban className="h-3.5 w-3.5 text-status-err" />
                </Button>
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            {publicProfile.skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {publicProfile.skills.map((s) => <Badge key={s} tone="neutral">{s}</Badge>)}
              </div>
            )}
            {publicProfile.projects.length > 0 && (
              <div className="space-y-2">
                <p className="font-semibold text-ink">Public Projects</p>
                {publicProfile.projects.map((p, i) => (
                  <div key={i} className="rounded-lg border border-line bg-canvas p-3">
                    <p className="font-semibold text-ink">{p.title}</p>
                    {p.description && <p className="text-ink-muted">{p.description}</p>}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
