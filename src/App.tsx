import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import { supabase } from './lib/supabaseClient'

type ServerStatus = 'idle' | 'starting' | 'online' | 'offline' | 'error'

type ServerStatusRow = {
  id: number
  status: string | null
  last_start: string | null
  ip: string | null
}

const STATUS_LABELS: Record<ServerStatus, string> = {
  idle: 'Idle',
  starting: 'Starting',
  online: 'Online',
  offline: 'Offline',
  error: 'Error',
}

const STATUS_STYLES: Record<ServerStatus, string> = {
  idle: 'bg-slate-800 text-slate-200',
  starting: 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40',
  online: 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40',
  offline: 'bg-slate-700/40 text-slate-200 ring-1 ring-slate-500/40',
  error: 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40',
}

const normalizeStatus = (value: string | null | undefined): ServerStatus => {
  if (!value) return 'idle'
  const lowered = value.toLowerCase()
  if (lowered === 'starting') return 'starting'
  if (lowered === 'online') return 'online'
  if (lowered === 'offline') return 'offline'
  if (lowered === 'error') return 'error'
  return 'idle'
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function App() {
  const [status, setStatus] = useState<ServerStatus>('idle')
  const [ip, setIp] = useState<string | null>(null)
  const [lastStart, setLastStart] = useState<string | null>(null)
  const [isStarting, setIsStarting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const pollerRef = useRef<number | null>(null)

  const formattedLastStart = useMemo(() => {
    if (!lastStart) return '—'
    const date = new Date(lastStart)
    if (Number.isNaN(date.getTime())) return '—'
    return date.toLocaleString()
  }, [lastStart])

  const applyRow = (row: ServerStatusRow | null) => {
    if (!row) return
    setStatus(normalizeStatus(row.status))
    setIp(row.ip)
    setLastStart(row.last_start)
  }

  const fetchStatus = async () => {
    const { data, error } = await supabase
      .from('server_status')
      .select('id, status, last_start, ip')
      .order('id', { ascending: true })
      .limit(1)
      .maybeSingle()

    if (error) {
      setErrorMessage(error.message)
      setStatus('error')
      return
    }

    setErrorMessage(null)
    applyRow(data)
  }

  const startServer = async () => {
    setIsStarting(true)
    setErrorMessage(null)
    setStatus('starting')

    let lastError: Error | null = null

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const { data, error } = await supabase.functions.invoke('start-server', {
        body: {},
      })

      if (!error) {
        if (data?.status) {
          setStatus(normalizeStatus(String(data.status)))
        }
        if (data?.ip) {
          setIp(String(data.ip))
        }
        setIsStarting(false)
        return
      }

      lastError = error
      await delay(1000 * Math.pow(2, attempt))
    }

    setIsStarting(false)
    setStatus('error')
    setErrorMessage(lastError?.message ?? 'Failed to start server.')
  }

  useEffect(() => {
    fetchStatus()
  }, [])

  useEffect(() => {
    const channel = supabase
      .channel('server-status')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'server_status' },
        (payload) => {
          if (payload.new) {
            applyRow(payload.new as ServerStatusRow)
          }
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  useEffect(() => {
    if (status !== 'starting') {
      if (pollerRef.current) {
        window.clearInterval(pollerRef.current)
        pollerRef.current = null
      }
      return
    }

    pollerRef.current = window.setInterval(() => {
      fetchStatus()
    }, 10_000)

    return () => {
      if (pollerRef.current) {
        window.clearInterval(pollerRef.current)
        pollerRef.current = null
      }
    }
  }, [status])

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-8 px-6 py-16">
        <header className="space-y-4">
          <p className="text-sm uppercase tracking-[0.2em] text-slate-400">Play Hosting</p>
          <h1 className="text-3xl font-semibold sm:text-4xl">Minecraft server starter</h1>
          <p className="text-slate-300">
            Start your server on demand and share the IP once it is online.
          </p>
        </header>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-slate-400">Server status</p>
              <div className="mt-2 flex items-center gap-3">
                <span
                  className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                    STATUS_STYLES[status]
                  }`}
                >
                  {STATUS_LABELS[status]}
                </span>
                {isStarting && (
                  <span className="inline-flex items-center gap-2 text-xs text-slate-400">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
                    Starting...
                  </span>
                )}
              </div>
            </div>

            <button
              onClick={startServer}
              disabled={isStarting || status === 'starting'}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
            >
              {isStarting || status === 'starting' ? 'Starting server' : 'Start server'}
              {(isStarting || status === 'starting') && (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-900 border-t-transparent" />
              )}
            </button>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <p className="text-xs uppercase tracking-wide text-slate-500">Server IP</p>
              <p className="mt-2 text-lg font-semibold text-slate-100">{ip ?? 'Not set'}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <p className="text-xs uppercase tracking-wide text-slate-500">Last start</p>
              <p className="mt-2 text-sm text-slate-200">{formattedLastStart}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <p className="text-xs uppercase tracking-wide text-slate-500">Join instructions</p>
              <p className="mt-2 text-sm text-slate-200">
                {status === 'online' && ip ? `Join at ${ip}` : 'Wait for the server to come online.'}
              </p>
            </div>
          </div>

          {errorMessage && (
            <div className="mt-6 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-100">
              {errorMessage}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 text-sm text-slate-300">
          <h2 className="text-base font-semibold text-slate-100">Notes</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>Starting a server may take a few minutes depending on the host.</li>
            <li>Status updates stream via Supabase realtime and a 10-second poll while starting.</li>
            <li>Keep this page open for live updates.</li>
          </ul>
        </section>
      </main>
    </div>
  )
}

export default App
