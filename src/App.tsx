import { useEffect, useMemo, useState } from 'react'
import {
  ArrowCounterClockwise,
  ArrowDown,
  ArrowUp,
  ArrowsDownUp,
  Briefcase,
  CalendarBlank,
  ChartLine,
  CheckCircle,
  FileText,
  Globe,
  Megaphone,
  Plus,
  Star,
  Target,
  TrendDown,
  TrendUp,
  UserPlus,
  Users,
  Warning,
} from '@phosphor-icons/react'
import { detectLang, useDict, type Lang } from './i18n'

type Range = '7' | '30' | '90'
type ActivityKind = 'deal' | 'report' | 'hire' | 'launch' | 'sync' | 'note'

interface ActivityItem {
  id: string
  kind: ActivityKind
  textKey?: string
  text?: string
  time: string
  mine?: boolean
}

interface Persisted {
  range: Range
  sortDesc: boolean
  goals: Record<string, number>
  added: ActivityItem[]
}

const STORE_KEY = 'mgmt-state-v1'
const DAYS = 270 // three 90-day blocks: current, previous, and the one before

/* Deterministic demo series (no randomness, stable across reloads). */
function revenueAt(i: number): number {
  return Math.round(38000 + 9000 * Math.sin(i / 6.5) + 5200 * Math.sin(i / 2.3) + ((i * 7919) % 7000))
}
function usersAt(i: number): number {
  return Math.round(8200 + 950 * Math.sin(i / 7.1) + 420 * Math.sin(i / 3.1) + ((i * 104729) % 1100))
}
function churnAt(i: number): number {
  return 2.6 + 0.45 * Math.sin(i / 9.2) + (((i * 31) % 40) / 100)
}

const REVENUE = Array.from({ length: DAYS }, (_, i) => revenueAt(i))
const USERS = Array.from({ length: DAYS }, (_, i) => usersAt(i))
const CHURN = Array.from({ length: DAYS }, (_, i) => churnAt(i))

const TEAM = [
  { name: 'Maya Chen', roleKey: 'roles.design', tasks: 47, rating: 4.9 },
  { name: 'Jonas Lindqvist', roleKey: 'roles.engineering', tasks: 52, rating: 4.8 },
  { name: 'Amara Okafor', roleKey: 'roles.product', tasks: 38, rating: 4.7 },
  { name: 'Sofia Marino', roleKey: 'roles.sales', tasks: 61, rating: 4.9 },
  { name: 'Liam O\u2019Connor', roleKey: 'roles.marketing', tasks: 33, rating: 4.5 },
  { name: 'Omar El-Sayed', roleKey: 'roles.ops', tasks: 44, rating: 4.6 },
]

const GOALS = [
  { id: 'g1', nameKey: 'goalNames.g1', target: 2400000, step: 40000, unit: 'currency' as const },
  { id: 'g2', nameKey: 'goalNames.g2', target: 12000, step: 120, unit: 'count' as const },
  { id: 'g3', nameKey: 'goalNames.g3', target: 150, step: 3, unit: 'count' as const },
  { id: 'g4', nameKey: 'goalNames.g4', target: 40, step: 1, unit: 'count' as const },
]

const DEFAULT_GOALS: Record<string, number> = { g1: 1860000, g2: 9480, g3: 112, g4: 27 }

const SEED_ACTIVITY: ActivityItem[] = [
  { id: 'a1', kind: 'deal', textKey: 'deal', time: '09:42' },
  { id: 'a2', kind: 'report', textKey: 'report', time: '09:15' },
  { id: 'a3', kind: 'hire', textKey: 'hire', time: '08:50' },
  { id: 'a4', kind: 'launch', textKey: 'launch', time: 'Yesterday' },
  { id: 'a5', kind: 'sync', textKey: 'sync', time: 'Yesterday' },
]

const DEFAULTS: Persisted = { range: '90', sortDesc: true, goals: DEFAULT_GOALS, added: [] }

function loadState(): Persisted {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) return DEFAULTS
    const parsed = JSON.parse(raw) as Partial<Persisted>
    return {
      range: parsed.range === '7' || parsed.range === '30' || parsed.range === '90' ? parsed.range : DEFAULTS.range,
      sortDesc: typeof parsed.sortDesc === 'boolean' ? parsed.sortDesc : DEFAULTS.sortDesc,
      goals: { ...DEFAULT_GOALS, ...(parsed.goals ?? {}) },
      added: Array.isArray(parsed.added) ? parsed.added : [],
    }
  } catch {
    return DEFAULTS
  }
}

/** Split a daily series into `buckets` contiguous groups and sum each group. */
function bucketize(values: number[], buckets: number): { value: number; startIdx: number }[] {
  const n = values.length
  const out: { value: number; startIdx: number }[] = []
  for (let b = 0; b < buckets; b++) {
    const start = Math.floor((b * n) / buckets)
    const end = Math.floor(((b + 1) * n) / buckets)
    let sum = 0
    for (let i = start; i < end; i++) sum += values[i]
    out.push({ value: sum, startIdx: start })
  }
  return out
}

function avg(values: number[]): number {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0
}

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0)
}

function fmtMoney(v: number): string {
  if (v >= 1000000) return `$${(v / 1000000).toFixed(2)}M`
  if (v >= 1000) return `$${(v / 1000).toFixed(1)}k`
  return `$${Math.round(v)}`
}

function fmtNum(v: number): string {
  return Math.round(v).toLocaleString('en-US')
}

function Sparkline({ data, color }: { data: number[]; color: string }) {
  const w = 120
  const h = 36
  const min = Math.min(...data)
  const max = Math.max(...data)
  const span = max - min || 1
  const pts = data
    .map((v, i) => `${((i / (data.length - 1)) * w).toFixed(1)},${(h - 3 - ((v - min) / span) * (h - 6)).toFixed(1)}`)
    .join(' ')
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Delta({ value, suffix, invert }: { value: number; suffix: string; invert?: boolean }) {
  const good = invert ? value < 0 : value > 0
  const flat = Math.abs(value) < 0.05
  const Icon = flat ? null : value > 0 ? ArrowUp : ArrowDown
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold ${
        flat ? 'bg-white/10 text-zinc-400' : good ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
      }`}
    >
      {Icon ? <Icon size={12} weight="bold" /> : null}
      {value > 0 ? '+' : ''}
      {value.toFixed(1)}
      {suffix}
    </span>
  )
}

const KIND_ICON: Record<ActivityKind, typeof Briefcase> = {
  deal: Briefcase,
  report: FileText,
  hire: UserPlus,
  launch: Megaphone,
  sync: Users,
  note: CheckCircle,
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => detectLang())
  const { t } = useDict(lang)
  const [state, setState] = useState<Persisted>(() => loadState())
  const [note, setNote] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state))
    } catch {
      // storage unavailable
    }
  }, [state])

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    try {
      localStorage.setItem('mgmt-lang', lang)
    } catch {
      // storage unavailable
    }
  }, [lang])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(id)
  }, [toast])

  const rangeDays = state.range === '7' ? 7 : state.range === '30' ? 30 : 90

  /** Current + previous period slices, re-derived whenever the range changes. */
  const slices = useMemo(() => {
    const curRev = REVENUE.slice(DAYS - rangeDays)
    const prevRev = REVENUE.slice(DAYS - rangeDays * 2, DAYS - rangeDays)
    const curUsers = USERS.slice(DAYS - rangeDays)
    const prevUsers = USERS.slice(DAYS - rangeDays * 2, DAYS - rangeDays)
    const curChurn = CHURN.slice(DAYS - rangeDays)
    const prevChurn = CHURN.slice(DAYS - rangeDays * 2, DAYS - rangeDays)
    return { curRev, prevRev, curUsers, prevUsers, curChurn, prevChurn }
  }, [rangeDays])

  const bucketCount = state.range === '7' ? 7 : state.range === '30' ? 10 : 12
  const chartBars = useMemo(() => bucketize(slices.curRev, bucketCount), [slices, bucketCount])
  const maxBar = Math.max(...chartBars.map((b) => b.value))

  const revenue = sum(slices.curRev)
  const prevRevenue = sum(slices.prevRev)
  const revenueDelta = ((revenue - prevRevenue) / prevRevenue) * 100
  const users = avg(slices.curUsers)
  const prevUsersAvg = avg(slices.prevUsers)
  const usersDelta = ((users - prevUsersAvg) / prevUsersAvg) * 100
  const churn = avg(slices.curChurn)
  const prevChurnAvg = avg(slices.prevChurn)
  const churnDelta = churn - prevChurnAvg
  const growth = ((slices.curUsers[slices.curUsers.length - 1] - slices.curUsers[0]) / slices.curUsers[0]) * 100
  const prevGrowth =
    ((slices.prevUsers[slices.prevUsers.length - 1] - slices.prevUsers[0]) / slices.prevUsers[0]) * 100
  const growthDelta = growth - prevGrowth

  const todayLabel = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date())

  function barLabel(startIdx: number): string {
    const d = new Date()
    d.setDate(d.getDate() - (rangeDays - 1 - startIdx))
    if (state.range === '7') {
      return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', { weekday: 'short' }).format(d)
    }
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', { month: 'short', day: 'numeric' }).format(d)
  }

  function addNote() {
    const text = note.trim()
    if (!text) return
    const now = new Date()
    const time = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`
    const item: ActivityItem = { id: `n-${Date.now()}`, kind: 'note', text, time, mine: true }
    setState((s) => ({ ...s, added: [item, ...s.added] }))
    setNote('')
    setToast(t('toast.added'))
  }

  function logProgress(id: string) {
    const goal = GOALS.find((g) => g.id === id)
    if (!goal) return
    setState((s) => ({
      ...s,
      goals: { ...s.goals, [id]: Math.min(goal.target, (s.goals[id] ?? 0) + goal.step) },
    }))
    setToast(t('toast.progress'))
  }

  function resetDemo() {
    setState(DEFAULTS)
    setNote('')
    setToast(t('toast.reset'))
  }

  const teamSorted = useMemo(() => {
    const copy = [...TEAM]
    copy.sort((a, b) => (state.sortDesc ? b.tasks - a.tasks : a.tasks - b.tasks))
    return copy
  }, [state.sortDesc])

  const feed = useMemo(() => [...state.added, ...SEED_ACTIVITY], [state.added])
  const ranges: Range[] = ['7', '30', '90']

  const kpis = [
    {
      label: t('kpi.revenue'),
      value: fmtMoney(revenue),
      delta: <Delta value={revenueDelta} suffix="%" />,
      spark: chartBars.map((b) => b.value),
      color: '#10B981',
      icon: <ChartLine size={20} className="text-emerald-400" />,
    },
    {
      label: t('kpi.users'),
      value: fmtNum(users),
      delta: <Delta value={usersDelta} suffix="%" />,
      spark: slices.curUsers.filter((_, i) => i % Math.max(1, Math.floor(rangeDays / 12)) === 0),
      color: '#A3E635',
      icon: <Users size={20} className="text-lime-400" />,
    },
    {
      label: t('kpi.churn'),
      value: `${churn.toFixed(1)}%`,
      delta: <Delta value={churnDelta} suffix=" pts" invert />,
      spark: slices.curChurn.filter((_, i) => i % Math.max(1, Math.floor(rangeDays / 12)) === 0),
      color: '#F59E0B',
      icon: <TrendDown size={20} className="text-amber-400" />,
    },
    {
      label: t('kpi.growth'),
      value: `${growth > 0 ? '+' : ''}${growth.toFixed(1)}%`,
      delta: <Delta value={growthDelta} suffix=" pts" />,
      spark: slices.curUsers.filter((_, i) => i % Math.max(1, Math.floor(rangeDays / 12)) === 0),
      color: '#34D399',
      icon: <TrendUp size={20} className="text-emerald-400" />,
    },
  ]

  return (
    <div className="min-h-screen bg-[#0B1220] text-zinc-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Header */}
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500 flex items-center justify-center text-[#0B1220] font-extrabold text-xl shadow-lg shadow-emerald-500/25">
              C
            </div>
            <div>
              <p className="font-extrabold text-xl leading-none">{t('app.name')}</p>
              <p className="text-xs text-zinc-400 mt-1">{t('app.tagline')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/10 border border-amber-400/30 text-amber-300 text-xs font-bold px-3 py-1.5">
              <Warning size={14} weight="fill" />
              {t('app.demoBadge')}
            </span>
            <button
              onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/5 border border-white/10 text-sm font-bold px-3 py-1.5 hover:border-emerald-400/50 hover:text-emerald-300 transition-colors duration-200"
            >
              <Globe size={16} />
              {t('header.langToggle')}
            </button>
            <button
              onClick={resetDemo}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/5 border border-white/10 text-sm font-bold px-3 py-1.5 hover:border-red-400/50 hover:text-red-300 transition-colors duration-200"
            >
              <ArrowCounterClockwise size={16} />
              {t('actions.reset')}
            </button>
          </div>
        </header>

        <div className="mt-6">
          <h1 className="text-2xl sm:text-3xl font-extrabold">{t('header.greeting')}</h1>
          <p className="text-sm text-zinc-400 mt-1 flex items-center gap-1.5">
            <CalendarBlank size={15} />
            {todayLabel} · {t('header.subtitle')}
          </p>
        </div>

        {/* KPI cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
          {kpis.map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-2xl bg-white/[0.04] border border-white/10 p-5 shadow-sm hover:border-emerald-400/30 transition-colors duration-200"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wide text-zinc-400">{kpi.label}</p>
                {kpi.icon}
              </div>
              <p className="text-3xl font-extrabold mt-2">{kpi.value}</p>
              <div className="flex items-end justify-between gap-2 mt-2">
                <div>
                  {kpi.delta}
                  <p className="text-[11px] text-zinc-500 mt-1">{t('kpi.vsPrev')}</p>
                </div>
                <Sparkline data={kpi.spark} color={kpi.color} />
              </div>
            </div>
          ))}
        </section>

        {/* Chart + Goals */}
        <div className="grid lg:grid-cols-3 gap-4 mt-4">
          <section className="lg:col-span-2 rounded-2xl bg-white/[0.04] border border-white/10 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold">{t('chart.title')}</h2>
                <p className="text-xs text-zinc-400 mt-0.5">{t('chart.subtitle')}</p>
              </div>
              <div className="flex gap-1.5 rounded-full bg-white/5 border border-white/10 p-1">
                {ranges.map((r) => (
                  <button
                    key={r}
                    onClick={() => setState((s) => ({ ...s, range: r }))}
                    className={`rounded-full px-3.5 py-1.5 text-sm font-bold transition-colors duration-200 ${
                      state.range === r ? 'bg-emerald-500 text-[#0B1220]' : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {t(`chart.range${r}`)}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-baseline gap-3 mt-4">
              <p className="text-2xl font-extrabold">{fmtMoney(revenue)}</p>
              <p className="text-xs text-zinc-400">
                {t('chart.total')} · {fmtMoney(revenue / rangeDays)} {t('chart.avgPerDay')}
              </p>
            </div>
            <div className="flex items-end gap-1.5 sm:gap-2.5 h-52 mt-5">
              {chartBars.map((bar, i) => (
                <div key={`${state.range}-${i}`} className="flex-1 flex flex-col items-center gap-2 min-w-0 h-full justify-end">
                  <span className="text-[10px] font-bold text-zinc-400 hidden sm:block">{fmtMoney(bar.value)}</span>
                  <div
                    title={`${barLabel(bar.startIdx)} — ${fmtMoney(bar.value)}`}
                    className="w-full max-w-10 rounded-t-lg bg-gradient-to-t from-emerald-600 to-lime-400 hover:from-emerald-500 hover:to-lime-300 transition-all duration-300 ease-base animate-grow"
                    style={{ height: `${Math.max(4, (bar.value / maxBar) * 100)}%` }}
                  />
                  <span className="text-[10px] font-semibold text-zinc-500 truncate w-full text-center">
                    {barLabel(bar.startIdx)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Goals */}
          <section className="rounded-2xl bg-white/[0.04] border border-white/10 p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Target size={20} className="text-emerald-400" />
              <h2 className="text-lg font-extrabold">{t('goals.title')}</h2>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">{t('goals.subtitle')}</p>
            <ul className="mt-5 space-y-5">
              {GOALS.map((goal) => {
                const current = state.goals[goal.id] ?? 0
                const pct = Math.min(100, (current / goal.target) * 100)
                const done = current >= goal.target
                const fmt = (v: number) => (goal.unit === 'currency' ? fmtMoney(v) : fmtNum(v))
                return (
                  <li key={goal.id}>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold leading-snug">{t(goal.nameKey)}</p>
                      {done && (
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-bold px-2 py-0.5">
                          <CheckCircle size={12} weight="fill" />
                          {t('goals.completed')}
                        </span>
                      )}
                    </div>
                    <div className="h-2.5 rounded-full bg-white/10 mt-2 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-lime-400 transition-all duration-500 ease-base"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1.5">
                      <p className="text-xs text-zinc-400">
                        {fmt(current)} {t('goals.of')} {fmt(goal.target)} · {Math.round(pct)}%
                      </p>
                      <button
                        onClick={() => logProgress(goal.id)}
                        disabled={done}
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold px-2.5 py-1 hover:bg-emerald-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-200"
                      >
                        <Plus size={13} weight="bold" />
                        {t('goals.logProgress')}
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>

        {/* Team + Activity */}
        <div className="grid lg:grid-cols-3 gap-4 mt-4">
          <section className="lg:col-span-2 rounded-2xl bg-white/[0.04] border border-white/10 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-white/10">
              <div>
                <h2 className="text-lg font-extrabold">{t('team.title')}</h2>
                <p className="text-xs text-zinc-400 mt-0.5">{t('team.subtitle')}</p>
              </div>
              <button
                onClick={() => setState((s) => ({ ...s, sortDesc: !s.sortDesc }))}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-bold px-3 py-1.5 hover:border-emerald-400/50 hover:text-emerald-300 transition-colors duration-200"
              >
                <ArrowsDownUp size={14} />
                {t('actions.sortTasks')} · {state.sortDesc ? t('team.sortDesc') : t('team.sortAsc')}
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[520px]">
                <thead>
                  <tr className="text-start text-xs uppercase tracking-wide text-zinc-500 border-b border-white/10">
                    <th className="text-start font-bold px-5 sm:px-6 py-3">{t('team.name')}</th>
                    <th className="text-start font-bold px-3 py-3">{t('team.role')}</th>
                    <th className="text-start font-bold px-3 py-3">{t('team.tasks')}</th>
                    <th className="text-start font-bold px-3 py-3">{t('team.rating')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {teamSorted.map((m) => (
                    <tr key={m.name} className="hover:bg-white/[0.03] transition-colors duration-150">
                      <td className="px-5 sm:px-6 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 shrink-0 rounded-full bg-emerald-500/15 text-emerald-300 font-extrabold flex items-center justify-center">
                            {m.name.charAt(0)}
                          </div>
                          <span className="font-bold">{m.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-zinc-400">{t(m.roleKey)}</td>
                      <td className="px-3 py-3.5 font-extrabold">{m.tasks}</td>
                      <td className="px-3 py-3.5">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="flex text-amber-400">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                size={14}
                                weight={s <= Math.round(m.rating) ? 'fill' : 'regular'}
                                className={s <= Math.round(m.rating) ? '' : 'text-zinc-600'}
                              />
                            ))}
                          </span>
                          <span className="font-bold">{m.rating.toFixed(1)}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Activity feed */}
          <section className="rounded-2xl bg-white/[0.04] border border-white/10 overflow-hidden flex flex-col">
            <div className="px-5 sm:px-6 py-4 border-b border-white/10">
              <h2 className="text-lg font-extrabold">{t('activity.title')}</h2>
              <p className="text-xs text-zinc-400 mt-0.5">{t('activity.subtitle')}</p>
            </div>
            <div className="px-5 sm:px-6 py-4 border-b border-white/10">
              <div className="flex gap-2">
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addNote()
                  }}
                  placeholder={t('activity.placeholder')}
                  className="flex-1 min-w-0 rounded-xl border border-white/10 bg-white/5 py-2.5 px-3 text-sm font-semibold placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-400 transition-all duration-200"
                />
                <button
                  onClick={addNote}
                  disabled={!note.trim()}
                  className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-emerald-500 text-[#0B1220] text-sm font-extrabold px-3.5 py-2.5 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] transition-all duration-200"
                >
                  <Plus size={16} weight="bold" />
                  {t('activity.add')}
                </button>
              </div>
            </div>
            <ul className="divide-y divide-white/5 flex-1">
              {feed.map((item) => {
                const Icon = KIND_ICON[item.kind]
                return (
                  <li key={item.id} className="px-5 sm:px-6 py-3.5 flex items-start gap-3 animate-fade-slide">
                    <div className="w-8 h-8 shrink-0 rounded-full bg-emerald-500/15 text-emerald-300 flex items-center justify-center">
                      <Icon size={15} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold leading-snug">
                        {item.mine ? (
                          <>
                            <span className="font-extrabold text-emerald-300">{t('activity.you')}: </span>
                            {item.text}
                          </>
                        ) : (
                          t(`activity.${item.textKey ?? 'sync'}`)
                        )}
                      </p>
                      <p className="text-xs text-zinc-500 mt-0.5">{item.time}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>

        <p className="text-center text-xs text-zinc-600 mt-8">
          {t('app.name')} · {t('app.tagline')}
        </p>
      </div>

      {toast && (
        <div className="fixed bottom-5 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 z-50 animate-fade-slide">
          <div className="flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-900 text-sm font-bold px-4 py-2.5 shadow-lg">
            <CheckCircle size={18} className="text-emerald-600" weight="fill" />
            {toast}
          </div>
        </div>
      )}
    </div>
  )
}
