'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { listSchedules, getScheduleLogs, pauseSchedule, resumeSchedule, cronToHuman, useScheduler } from '@/lib/scheduler'
import type { Schedule, ExecutionLog } from '@/lib/scheduler'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  FiBriefcase, FiMapPin, FiClock, FiSearch, FiFilter,
  FiChevronDown, FiChevronUp, FiExternalLink, FiPlay,
  FiPause, FiRefreshCw, FiSettings, FiBell, FiGrid,
  FiCheck, FiX, FiPlus, FiTrash2, FiStar, FiBookmark,
  FiCalendar, FiTrendingUp, FiActivity, FiZap,
  FiMenu, FiChevronLeft, FiChevronRight
} from 'react-icons/fi'

// ============================================================================
// CONSTANTS
// ============================================================================
const MANAGER_AGENT_ID = '699ecbe0dab8d102ca15787d'
const DISCOVERY_AGENT_ID = '699ecbc50c8cf263f9585ed9'
const FILTER_AGENT_ID = '699ecbc6584a4aa6870f9b8d'
const FORMATTER_AGENT_ID = '699ecbc60c8cf263f9585edb'
const SCHEDULE_ID = '699ecbe6399dfadeac39706d'
const SCHEDULE_CRON = '0 2,8,14,20 * * *'

const AGENTS = [
  { id: MANAGER_AGENT_ID, name: 'Job Monitor Coordinator', role: 'Pipeline orchestration' },
  { id: DISCOVERY_AGENT_ID, name: 'Job Discovery Agent', role: 'Web search via Perplexity' },
  { id: FILTER_AGENT_ID, name: 'Job Filter & Structurer', role: 'Filtering & structuring' },
  { id: FORMATTER_AGENT_ID, name: 'Notification Formatter', role: 'WhatsApp message formatting' },
]

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: FiGrid },
  { id: 'preferences', label: 'Job Preferences', icon: FiFilter },
  { id: 'notifications', label: 'Notifications', icon: FiBell },
  { id: 'jobs', label: 'All Jobs', icon: FiBriefcase },
  { id: 'settings', label: 'Settings', icon: FiSettings },
]

const DEFAULT_ROLES = ['Data Scientist', 'ML Engineer', 'AI Engineer']
const DEFAULT_LOCATIONS = ['Jaipur', 'Indore', 'Ahmedabad', 'Bangalore', 'Pune']
const DEFAULT_EXCLUSIONS = ['Senior', 'Lead', 'Manager', 'Principal', 'Staff']

// ============================================================================
// INTERFACES
// ============================================================================
interface FilteredJob {
  job_title: string
  company_name: string
  location: string
  experience_required: string
  key_skills: string[]
  job_description_summary: string
  full_job_description: string
  application_link: string
  company_size_verified: boolean
  match_score: number
}

interface FormattedMessage {
  message_number: number
  content: string
  character_count: number
  jobs_included: number
}

interface PipelineResponse {
  pipeline_status?: string
  jobs_discovered?: number
  jobs_after_filtering?: number
  formatted_messages?: FormattedMessage[]
  filtered_jobs?: FilteredJob[]
  digest_summary?: string
  next_scan_info?: string
}

interface StoredJob extends FilteredJob {
  id: string
  status: 'New' | 'Applied' | 'Saved' | 'Dismissed'
  date_found: string
}

interface NotificationEntry {
  id: string
  timestamp: string
  jobs_count: number
  messages: FormattedMessage[]
  digest_summary: string
  status: 'Delivered' | 'Failed'
}

interface Preferences {
  roles: string[]
  locations: string[]
  experienceMin: number
  experienceMax: number
  companySizeMin: number
  companySizeMax: number
  exclusions: string[]
  phone: string
  countryCode: string
}

// ============================================================================
// SAMPLE DATA
// ============================================================================
const SAMPLE_JOBS: StoredJob[] = [
  {
    id: 's1', job_title: 'Junior Data Scientist', company_name: 'TechNova Analytics',
    location: 'Bangalore', experience_required: '0-2 years',
    key_skills: ['Python', 'TensorFlow', 'SQL', 'Pandas', 'scikit-learn'],
    job_description_summary: 'Work on predictive models for e-commerce recommendation engines. Collaborate with senior data scientists on NLP projects.',
    full_job_description: 'We are looking for a Junior Data Scientist to join our growing team. You will work on predictive models for e-commerce recommendation engines, collaborate with senior data scientists on NLP projects, and help build data pipelines using Python and SQL.\n\n**Requirements:**\n- Strong foundation in statistics and machine learning\n- Experience with Python and its data science libraries\n- Familiarity with SQL databases\n- Good communication skills',
    application_link: 'https://technova.careers/ds-junior',
    company_size_verified: true, match_score: 92, status: 'New', date_found: '2026-02-25'
  },
  {
    id: 's2', job_title: 'ML Engineer - Entry Level', company_name: 'DataForge Solutions',
    location: 'Pune', experience_required: '0-1 years',
    key_skills: ['PyTorch', 'Docker', 'MLOps', 'Python', 'AWS'],
    job_description_summary: 'Deploy and monitor ML models in production. Build scalable inference pipelines using Docker and AWS.',
    full_job_description: 'DataForge Solutions is hiring an entry-level ML Engineer. You will deploy and monitor ML models in production, build scalable inference pipelines using Docker and AWS, and work with cross-functional teams.\n\n**Requirements:**\n- Understanding of ML frameworks (PyTorch/TensorFlow)\n- Basic Docker knowledge\n- Python proficiency\n- Willingness to learn',
    application_link: 'https://dataforge.io/careers/ml-eng',
    company_size_verified: true, match_score: 88, status: 'New', date_found: '2026-02-25'
  },
  {
    id: 's3', job_title: 'AI Engineer Intern', company_name: 'InnovateTech Labs',
    location: 'Jaipur', experience_required: '0 years (fresher)',
    key_skills: ['LLMs', 'LangChain', 'Python', 'Vector Databases', 'RAG'],
    job_description_summary: 'Contribute to building LLM-powered applications. Work on RAG pipelines and vector search implementations.',
    full_job_description: 'InnovateTech Labs is looking for an AI Engineer Intern to contribute to building LLM-powered applications. You will work on RAG pipelines and vector search implementations, prototype new AI features, and assist in evaluating model performance.\n\n**Requirements:**\n- Understanding of LLMs and prompt engineering\n- Python programming skills\n- Eagerness to learn cutting-edge AI technologies',
    application_link: 'https://innovatetech.in/openings/ai-intern',
    company_size_verified: true, match_score: 85, status: 'Saved', date_found: '2026-02-24'
  },
  {
    id: 's4', job_title: 'Data Scientist - NLP', company_name: 'LinguaAI',
    location: 'Ahmedabad', experience_required: '1-2 years',
    key_skills: ['NLP', 'Transformers', 'spaCy', 'Python', 'Hugging Face'],
    job_description_summary: 'Build NLP solutions for regional language processing. Fine-tune transformer models for text classification.',
    full_job_description: 'LinguaAI is seeking a Data Scientist specializing in NLP. You will build NLP solutions for regional language processing, fine-tune transformer models for text classification, and develop sentiment analysis pipelines.\n\n**Requirements:**\n- 1-2 years experience in NLP\n- Proficiency with Hugging Face and spaCy\n- Understanding of transformer architectures',
    application_link: 'https://linguaai.com/jobs/ds-nlp',
    company_size_verified: false, match_score: 80, status: 'New', date_found: '2026-02-24'
  },
  {
    id: 's5', job_title: 'ML Research Associate', company_name: 'QuantumLeap AI',
    location: 'Indore', experience_required: '0-2 years',
    key_skills: ['Research', 'Computer Vision', 'PyTorch', 'Paper Implementation', 'Python'],
    job_description_summary: 'Implement and evaluate state-of-the-art ML research papers. Contribute to computer vision projects.',
    full_job_description: 'QuantumLeap AI is hiring an ML Research Associate. You will implement and evaluate state-of-the-art ML research papers, contribute to computer vision projects, and publish findings.\n\n**Requirements:**\n- Strong research aptitude\n- Experience with PyTorch\n- Familiarity with recent ML/CV papers\n- Academic or project experience in ML',
    application_link: 'https://quantumleap.ai/careers/research',
    company_size_verified: true, match_score: 78, status: 'Applied', date_found: '2026-02-23'
  },
]

const SAMPLE_NOTIFICATIONS: NotificationEntry[] = [
  {
    id: 'n1', timestamp: '2026-02-25T08:00:00Z', jobs_count: 3,
    messages: [
      { message_number: 1, content: 'Job Alert Digest - Feb 25\n\n1. Junior Data Scientist at TechNova Analytics (Bangalore)\nExperience: 0-2 years | Match: 92%\nSkills: Python, TensorFlow, SQL\nApply: https://technova.careers/ds-junior\n\n2. ML Engineer - Entry Level at DataForge Solutions (Pune)\nExperience: 0-1 years | Match: 88%\nSkills: PyTorch, Docker, MLOps\nApply: https://dataforge.io/careers/ml-eng\n\n3. AI Engineer Intern at InnovateTech Labs (Jaipur)\nExperience: 0 years | Match: 85%\nSkills: LLMs, LangChain, Python\nApply: https://innovatetech.in/openings/ai-intern', character_count: 520, jobs_included: 3 }
    ],
    digest_summary: '3 new matching jobs found across Bangalore, Pune, and Jaipur',
    status: 'Delivered'
  },
  {
    id: 'n2', timestamp: '2026-02-24T14:00:00Z', jobs_count: 2,
    messages: [
      { message_number: 1, content: 'Job Alert Digest - Feb 24\n\n1. Data Scientist - NLP at LinguaAI (Ahmedabad)\nExperience: 1-2 years | Match: 80%\nSkills: NLP, Transformers, spaCy\nApply: https://linguaai.com/jobs/ds-nlp\n\n2. ML Research Associate at QuantumLeap AI (Indore)\nExperience: 0-2 years | Match: 78%\nSkills: Research, Computer Vision, PyTorch\nApply: https://quantumleap.ai/careers/research', character_count: 380, jobs_included: 2 }
    ],
    digest_summary: '2 new matching jobs found in Ahmedabad and Indore',
    status: 'Delivered'
  },
]

// ============================================================================
// HELPERS
// ============================================================================
function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

function generateId() {
  return Math.random().toString(36).substring(2, 10) + Date.now().toString(36)
}

function formatDate(dateStr: string) {
  try {
    const d = new Date(dateStr)
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  } catch {
    return dateStr
  }
}

function formatDateTime(dateStr: string) {
  try {
    const d = new Date(dateStr)
    return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch {
    return dateStr
  }
}

function getDefaultPreferences(): Preferences {
  return {
    roles: [...DEFAULT_ROLES],
    locations: [...DEFAULT_LOCATIONS],
    experienceMin: 0,
    experienceMax: 2,
    companySizeMin: 50,
    companySizeMax: 500,
    exclusions: [...DEFAULT_EXCLUSIONS],
    phone: '',
    countryCode: '+91',
  }
}

function loadFromStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const stored = localStorage.getItem(key)
    if (stored) return JSON.parse(stored)
  } catch { /* ignore */ }
  return fallback
}

function saveToStorage(key: string, value: unknown) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch { /* ignore */ }
}

// ============================================================================
// ERROR BOUNDARY
// ============================================================================
class PageErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">Try again</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ============================================================================
// SUB-COMPONENTS
// ============================================================================
function StatusBanner({ message, type, onDismiss }: { message: string; type: 'success' | 'error' | 'info'; onDismiss: () => void }) {
  const bgClass = type === 'success' ? 'bg-green-900/40 border-green-700/50 text-green-200' : type === 'error' ? 'bg-red-900/40 border-red-700/50 text-red-200' : 'bg-blue-900/40 border-blue-700/50 text-blue-200'
  return (
    <div className={`flex items-center justify-between px-4 py-3 rounded-lg border text-sm ${bgClass}`}>
      <span>{message}</span>
      <button onClick={onDismiss} className="ml-4 opacity-70 hover:opacity-100"><FiX size={14} /></button>
    </div>
  )
}

function SkeletonJobCard() {
  return (
    <Card className="bg-card border-border">
      <CardContent className="p-5 space-y-3">
        <Skeleton className="h-5 w-3/4 bg-muted" />
        <Skeleton className="h-4 w-1/2 bg-muted" />
        <div className="flex gap-2">
          <Skeleton className="h-6 w-16 rounded-full bg-muted" />
          <Skeleton className="h-6 w-20 rounded-full bg-muted" />
          <Skeleton className="h-6 w-14 rounded-full bg-muted" />
        </div>
        <Skeleton className="h-10 w-full bg-muted" />
      </CardContent>
    </Card>
  )
}

function JobCard({ job, onStatusChange, onViewFull }: { job: StoredJob; onStatusChange: (id: string, status: StoredJob['status']) => void; onViewFull: (job: StoredJob) => void }) {
  const [expanded, setExpanded] = useState(false)
  const skills = Array.isArray(job?.key_skills) ? job.key_skills : []
  const scoreVal = job?.match_score ?? 0
  const scoreColor = scoreVal >= 85 ? 'text-green-400' : scoreVal >= 70 ? 'text-yellow-400' : 'text-orange-400'

  return (
    <Card className="bg-card border-border hover:border-accent/40 transition-all duration-300 hover:shadow-lg hover:shadow-accent/5">
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-3">
          <div className="flex-1 min-w-0">
            <h3 className="font-serif font-semibold text-base text-foreground truncate">{job?.job_title ?? 'Untitled'}</h3>
            <p className="text-sm text-muted-foreground mt-0.5">{job?.company_name ?? 'Unknown Company'}</p>
          </div>
          <div className="flex items-center gap-2 ml-3 flex-shrink-0">
            <span className={`text-lg font-semibold ${scoreColor}`}>{scoreVal}%</span>
            {job?.status === 'New' && <Badge variant="default" className="bg-accent text-accent-foreground text-xs">New</Badge>}
            {job?.status === 'Applied' && <Badge variant="secondary" className="text-xs">Applied</Badge>}
            {job?.status === 'Saved' && <Badge variant="outline" className="text-xs border-accent text-accent">Saved</Badge>}
            {job?.status === 'Dismissed' && <Badge variant="secondary" className="text-xs opacity-50">Dismissed</Badge>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mb-3">
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground bg-secondary px-2 py-1 rounded-md"><FiMapPin size={11} />{job?.location ?? 'N/A'}</span>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground bg-secondary px-2 py-1 rounded-md"><FiClock size={11} />{job?.experience_required ?? 'N/A'}</span>
          {job?.company_size_verified && <span className="inline-flex items-center gap-1 text-xs text-green-400 bg-green-900/20 px-2 py-1 rounded-md"><FiCheck size={11} />Size Verified</span>}
        </div>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {skills.slice(0, 5).map((skill, i) => (
            <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-accent/15 text-accent border border-accent/20">{skill}</span>
          ))}
          {skills.length > 5 && <span className="text-xs px-2 py-0.5 text-muted-foreground">+{skills.length - 5} more</span>}
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed line-clamp-2 mb-3">{job?.job_description_summary ?? ''}</p>
        {expanded && (
          <div className="mb-3 p-3 bg-secondary/50 rounded-lg text-sm text-foreground leading-relaxed">
            {renderMarkdown(job?.full_job_description ?? '')}
          </div>
        )}
        <div className="flex items-center justify-between pt-2 border-t border-border">
          <div className="flex gap-1.5">
            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setExpanded(!expanded)}>
              {expanded ? <><FiChevronUp size={12} className="mr-1" />Less</> : <><FiChevronDown size={12} className="mr-1" />Full JD</>}
            </Button>
            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => onViewFull(job)}>
              <FiExternalLink size={12} className="mr-1" />Details
            </Button>
          </div>
          <div className="flex gap-1.5">
            {job?.status !== 'Saved' && (
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-accent hover:text-accent" onClick={() => onStatusChange(job.id, 'Saved')}>
                <FiBookmark size={12} className="mr-1" />Save
              </Button>
            )}
            {job?.status !== 'Applied' && (
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-green-400 hover:text-green-300" onClick={() => onStatusChange(job.id, 'Applied')}>
                <FiCheck size={12} className="mr-1" />Applied
              </Button>
            )}
            {job?.status !== 'Dismissed' && (
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs opacity-50 hover:opacity-100" onClick={() => onStatusChange(job.id, 'Dismissed')}>
                <FiX size={12} />
              </Button>
            )}
            {job?.application_link && (
              <a href={job.application_link} target="_blank" rel="noopener noreferrer">
                <Button size="sm" className="h-7 px-3 text-xs bg-accent text-accent-foreground hover:bg-accent/80">Apply <FiExternalLink size={11} className="ml-1" /></Button>
              </a>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function MiniBarChart({ data, title }: { data: { label: string; value: number }[]; title: string }) {
  const safeData = Array.isArray(data) ? data : []
  const maxVal = Math.max(...safeData.map(d => d.value), 1)
  return (
    <div>
      <h4 className="text-xs font-medium text-muted-foreground mb-2 tracking-wide uppercase">{title}</h4>
      {safeData.length === 0 && <p className="text-xs text-muted-foreground">No data yet</p>}
      <div className="space-y-1.5">
        {safeData.map((item, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground w-20 truncate">{item.label}</span>
            <div className="flex-1 h-3 bg-secondary rounded-full overflow-hidden">
              <div className="h-full bg-accent/70 rounded-full transition-all duration-500" style={{ width: `${(item.value / maxVal) * 100}%` }} />
            </div>
            <span className="text-xs font-medium w-6 text-right">{item.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ============================================================================
// MAIN PAGE COMPONENT
// ============================================================================
export default function Page() {
  // Navigation
  const [activePage, setActivePage] = useState('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(true)

  // Agent state
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null)

  // Data
  const [jobs, setJobs] = useState<StoredJob[]>([])
  const [notifications, setNotifications] = useState<NotificationEntry[]>([])
  const [preferences, setPreferences] = useState<Preferences>(getDefaultPreferences())
  const [lastScanTime, setLastScanTime] = useState<string | null>(null)
  const [pipelineResult, setPipelineResult] = useState<PipelineResponse | null>(null)

  // Schedule
  const { schedules, loading: schedLoading, error: schedError, fetchSchedules, toggleSchedule } = useScheduler()
  const [executionLogs, setExecutionLogs] = useState<ExecutionLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [scheduleId, setScheduleId] = useState(SCHEDULE_ID)

  // Sample data toggle
  const [showSample, setShowSample] = useState(false)

  // UI state
  const [selectedJob, setSelectedJob] = useState<StoredJob | null>(null)
  const [jobDialogOpen, setJobDialogOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterStatus, setFilterStatus] = useState<string>('All')
  const [filterLocation, setFilterLocation] = useState<string>('All')
  const [newRole, setNewRole] = useState('')
  const [newLocation, setNewLocation] = useState('')
  const [newExclusion, setNewExclusion] = useState('')
  const [prefsSaved, setPrefsSaved] = useState(false)
  const [notifSearch, setNotifSearch] = useState('')
  const [expandedNotifs, setExpandedNotifs] = useState<Set<string>>(new Set())

  // Mounted ref for init
  const mountedRef = useRef(false)

  // Load from localStorage on mount
  useEffect(() => {
    if (mountedRef.current) return
    mountedRef.current = true
    setJobs(loadFromStorage<StoredJob[]>('jobpulse_jobs', []))
    setNotifications(loadFromStorage<NotificationEntry[]>('jobpulse_notifications', []))
    setPreferences(loadFromStorage<Preferences>('jobpulse_preferences', getDefaultPreferences()))
    setLastScanTime(loadFromStorage<string | null>('jobpulse_lastScan', null))
    fetchSchedules()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Load logs when schedule is available
  useEffect(() => {
    if (scheduleId) {
      loadLogs()
    }
  }, [scheduleId]) // eslint-disable-line react-hooks/exhaustive-deps

  const loadLogs = async () => {
    setLogsLoading(true)
    const result = await getScheduleLogs(scheduleId, { limit: 10 })
    if (result.success) {
      setExecutionLogs(Array.isArray(result.executions) ? result.executions : [])
    }
    setLogsLoading(false)
  }

  // Computed data
  const displayJobs = showSample ? SAMPLE_JOBS : jobs
  const displayNotifications = showSample ? SAMPLE_NOTIFICATIONS : notifications
  const currentSchedule = Array.isArray(schedules) ? schedules.find(s => s.id === scheduleId) : undefined

  const jobsByStatus = {
    New: displayJobs.filter(j => j?.status === 'New').length,
    Applied: displayJobs.filter(j => j?.status === 'Applied').length,
    Saved: displayJobs.filter(j => j?.status === 'Saved').length,
    Dismissed: displayJobs.filter(j => j?.status === 'Dismissed').length,
  }

  const locationCounts: { label: string; value: number }[] = []
  const roleCounts: { label: string; value: number }[] = []
  displayJobs.forEach(j => {
    const loc = j?.location ?? 'Unknown'
    const locIdx = locationCounts.findIndex(l => l.label === loc)
    if (locIdx >= 0) locationCounts[locIdx].value++
    else locationCounts.push({ label: loc, value: 1 })
    const title = j?.job_title ?? 'Unknown'
    const role = title.includes('Data Scientist') ? 'Data Scientist' : title.includes('ML') ? 'ML Engineer' : title.includes('AI') ? 'AI Engineer' : 'Other'
    const roleIdx = roleCounts.findIndex(r => r.label === role)
    if (roleIdx >= 0) roleCounts[roleIdx].value++
    else roleCounts.push({ label: role, value: 1 })
  })

  // Scan handler
  const handleScan = useCallback(async () => {
    setScanning(true)
    setActiveAgentId(MANAGER_AGENT_ID)
    setStatusMessage({ text: 'Running job scan pipeline... This may take a few minutes.', type: 'info' })

    const message = `Search for the following job roles: ${preferences.roles.join(', ')}. Locations: ${preferences.locations.join(', ')}. Experience range: ${preferences.experienceMin}-${preferences.experienceMax} years. Company size: ${preferences.companySizeMin}-${preferences.companySizeMax} employees. Exclude titles containing: ${preferences.exclusions.join(', ')}.`

    try {
      const result = await callAIAgent(message, MANAGER_AGENT_ID)
      if (result.success) {
        let data = result?.response?.result as PipelineResponse | string | undefined
        if (typeof data === 'string') {
          try { data = JSON.parse(data) as PipelineResponse } catch { data = undefined }
        }
        if (data && typeof data === 'object') {
          const typedData = data as PipelineResponse
          setPipelineResult(typedData)
          const filteredJobs = Array.isArray(typedData?.filtered_jobs) ? typedData.filtered_jobs : []
          const newStoredJobs: StoredJob[] = filteredJobs.map(j => ({
            ...j,
            id: generateId(),
            status: 'New' as const,
            date_found: new Date().toISOString().split('T')[0],
          }))
          const updatedJobs = [...newStoredJobs, ...jobs]
          setJobs(updatedJobs)
          saveToStorage('jobpulse_jobs', updatedJobs)

          const formattedMsgs = Array.isArray(typedData?.formatted_messages) ? typedData.formatted_messages : []
          if (formattedMsgs.length > 0) {
            const notif: NotificationEntry = {
              id: generateId(),
              timestamp: new Date().toISOString(),
              jobs_count: filteredJobs.length,
              messages: formattedMsgs,
              digest_summary: typedData?.digest_summary ?? '',
              status: 'Delivered',
            }
            const updatedNotifs = [notif, ...notifications]
            setNotifications(updatedNotifs)
            saveToStorage('jobpulse_notifications', updatedNotifs)
          }

          const now = new Date().toISOString()
          setLastScanTime(now)
          saveToStorage('jobpulse_lastScan', now)
          setStatusMessage({ text: `Pipeline complete. Found ${filteredJobs.length} matching jobs.`, type: 'success' })
        } else {
          setStatusMessage({ text: 'Scan completed but no structured data returned.', type: 'info' })
        }
      } else {
        setStatusMessage({ text: result?.error ?? 'Scan failed. Please try again.', type: 'error' })
      }
    } catch {
      setStatusMessage({ text: 'An error occurred during the scan.', type: 'error' })
    }
    setScanning(false)
    setActiveAgentId(null)
  }, [preferences, jobs, notifications])

  // Schedule toggle
  const handleScheduleToggle = useCallback(async () => {
    if (!currentSchedule) return
    if (currentSchedule.is_active) {
      await pauseSchedule(currentSchedule.id)
    } else {
      await resumeSchedule(currentSchedule.id)
    }
    await fetchSchedules()
    setStatusMessage({ text: currentSchedule.is_active ? 'Schedule paused.' : 'Schedule activated.', type: 'success' })
  }, [currentSchedule, fetchSchedules])

  // Job status change
  const handleJobStatusChange = useCallback((id: string, status: StoredJob['status']) => {
    const updated = (showSample ? SAMPLE_JOBS : jobs).map(j => j.id === id ? { ...j, status } : j)
    if (!showSample) {
      setJobs(updated)
      saveToStorage('jobpulse_jobs', updated)
    }
  }, [jobs, showSample])

  // Save preferences
  const handleSavePreferences = useCallback(() => {
    saveToStorage('jobpulse_preferences', preferences)
    setPrefsSaved(true)
    const timer = setTimeout(() => setPrefsSaved(false), 3000)
    return () => clearTimeout(timer)
  }, [preferences])

  // Filtered jobs for table
  const filteredDisplayJobs = displayJobs.filter(j => {
    if (filterStatus !== 'All' && j?.status !== filterStatus) return false
    if (filterLocation !== 'All' && j?.location !== filterLocation) return false
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      return (j?.job_title ?? '').toLowerCase().includes(q) ||
             (j?.company_name ?? '').toLowerCase().includes(q) ||
             (Array.isArray(j?.key_skills) ? j.key_skills : []).some(s => s.toLowerCase().includes(q))
    }
    return true
  })

  // Filtered notifications
  const filteredNotifications = displayNotifications.filter(n => {
    if (!notifSearch) return true
    const q = notifSearch.toLowerCase()
    return (n?.digest_summary ?? '').toLowerCase().includes(q) ||
           (Array.isArray(n?.messages) ? n.messages : []).some(m => (m?.content ?? '').toLowerCase().includes(q))
  })

  // Unique locations from jobs
  const allLocations = Array.from(new Set(displayJobs.map(j => j?.location).filter(Boolean)))

  return (
    <PageErrorBoundary>
      <div className="min-h-screen bg-background text-foreground flex">
        {/* SIDEBAR */}
        <aside className={`${sidebarOpen ? 'w-64' : 'w-16'} flex-shrink-0 bg-card border-r border-border flex flex-col transition-all duration-300`}>
          <div className="p-4 flex items-center justify-between border-b border-border h-14">
            {sidebarOpen && (
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center">
                  <FiZap size={16} className="text-accent-foreground" />
                </div>
                <span className="font-serif font-semibold text-lg tracking-wide">JobPulse</span>
              </div>
            )}
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground">
              {sidebarOpen ? <FiChevronLeft size={18} /> : <FiMenu size={18} />}
            </button>
          </div>
          <nav className="flex-1 py-3">
            {NAV_ITEMS.map(item => {
              const Icon = item.icon
              const active = activePage === item.id
              return (
                <button key={item.id} onClick={() => setActivePage(item.id)} className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-all duration-200 ${active ? 'bg-accent/15 text-accent border-r-2 border-accent' : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'}`} title={sidebarOpen ? undefined : item.label}>
                  <Icon size={18} className="flex-shrink-0" />
                  {sidebarOpen && <span className="tracking-wide">{item.label}</span>}
                </button>
              )
            })}
          </nav>
          {sidebarOpen && (
            <div className="p-4 border-t border-border">
              <div className="text-xs text-muted-foreground space-y-1.5">
                <p className="font-medium text-foreground mb-2 tracking-wide">Agent Pipeline</p>
                {AGENTS.map(agent => (
                  <div key={agent.id} className="flex items-center gap-2">
                    <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${activeAgentId === agent.id ? 'bg-green-400 animate-pulse' : 'bg-muted-foreground/30'}`} />
                    <span className="truncate">{agent.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* MAIN CONTENT */}
        <main className="flex-1 flex flex-col min-h-screen overflow-hidden">
          {/* TOP HEADER */}
          <header className="h-14 border-b border-border flex items-center justify-between px-6 bg-card/50 flex-shrink-0">
            <div className="flex items-center gap-4">
              <h1 className="font-serif font-semibold text-lg tracking-wide">
                {NAV_ITEMS.find(n => n.id === activePage)?.label ?? 'Dashboard'}
              </h1>
              {currentSchedule ? (
                <Badge variant={currentSchedule.is_active ? 'default' : 'secondary'} className={`text-xs ${currentSchedule.is_active ? 'bg-green-800/50 text-green-300 border-green-700/50' : 'bg-secondary text-muted-foreground'}`}>
                  <FiActivity size={10} className="mr-1" />
                  {currentSchedule.is_active ? 'Monitoring Active' : 'Monitoring Paused'}
                </Badge>
              ) : (
                <Badge variant="secondary" className="text-xs bg-secondary text-muted-foreground">
                  <FiActivity size={10} className="mr-1" />Loading...
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-4">
              {lastScanTime && (
                <span className="text-xs text-muted-foreground hidden md:inline">
                  Last scan: {formatDateTime(lastScanTime)}
                </span>
              )}
              <div className="flex items-center gap-2">
                <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer">Sample Data</Label>
                <Switch id="sample-toggle" checked={showSample} onCheckedChange={setShowSample} />
              </div>
            </div>
          </header>

          {/* STATUS MESSAGE */}
          {statusMessage && (
            <div className="px-6 pt-3 flex-shrink-0">
              <StatusBanner message={statusMessage.text} type={statusMessage.type} onDismiss={() => setStatusMessage(null)} />
            </div>
          )}

          {/* PAGE CONTENT */}
          <ScrollArea className="flex-1">
            <div className="p-6">

              {/* ============== DASHBOARD ============== */}
              {activePage === 'dashboard' && (
                <div className="space-y-6">
                  {/* Stats Row */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Card className="bg-card border-border">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs text-muted-foreground uppercase tracking-wider">Total Jobs</p>
                            <p className="text-2xl font-serif font-semibold mt-1">{displayJobs.length}</p>
                          </div>
                          <div className="w-10 h-10 rounded-lg bg-accent/15 flex items-center justify-center"><FiBriefcase size={18} className="text-accent" /></div>
                        </div>
                      </CardContent>
                    </Card>
                    <Card className="bg-card border-border">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs text-muted-foreground uppercase tracking-wider">New</p>
                            <p className="text-2xl font-serif font-semibold mt-1">{jobsByStatus.New}</p>
                          </div>
                          <div className="w-10 h-10 rounded-lg bg-blue-900/20 flex items-center justify-center"><FiStar size={18} className="text-blue-400" /></div>
                        </div>
                      </CardContent>
                    </Card>
                    <Card className="bg-card border-border">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs text-muted-foreground uppercase tracking-wider">Applied</p>
                            <p className="text-2xl font-serif font-semibold mt-1">{jobsByStatus.Applied}</p>
                          </div>
                          <div className="w-10 h-10 rounded-lg bg-green-900/20 flex items-center justify-center"><FiCheck size={18} className="text-green-400" /></div>
                        </div>
                      </CardContent>
                    </Card>
                    <Card className="bg-card border-border">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs text-muted-foreground uppercase tracking-wider">Saved</p>
                            <p className="text-2xl font-serif font-semibold mt-1">{jobsByStatus.Saved}</p>
                          </div>
                          <div className="w-10 h-10 rounded-lg bg-accent/15 flex items-center justify-center"><FiBookmark size={18} className="text-accent" /></div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Schedule Control */}
                  <Card className="bg-card border-border">
                    <CardContent className="p-5">
                      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${currentSchedule?.is_active ? 'bg-green-900/30 border border-green-700/40' : 'bg-secondary border border-border'}`}>
                            {currentSchedule?.is_active ? <FiPlay size={20} className="text-green-400" /> : <FiPause size={20} className="text-muted-foreground" />}
                          </div>
                          <div>
                            <h3 className="font-serif font-semibold text-sm">Automated Job Monitoring</h3>
                            <p className="text-xs text-muted-foreground mt-0.5">{cronToHuman(SCHEDULE_CRON)} -- {currentSchedule?.is_active ? 'Active' : 'Paused'}</p>
                            {currentSchedule?.next_run_time && currentSchedule.is_active && (
                              <p className="text-xs text-muted-foreground mt-0.5">Next run: {formatDateTime(currentSchedule.next_run_time)}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <Button variant="outline" size="sm" onClick={handleScan} disabled={scanning} className="border-accent/30 text-accent hover:bg-accent/10">
                            {scanning ? <><FiRefreshCw size={14} className="mr-2 animate-spin" />Scanning...</> : <><FiZap size={14} className="mr-2" />Scan Now</>}
                          </Button>
                          <div className="flex items-center gap-2">
                            <Label htmlFor="schedule-toggle" className="text-xs text-muted-foreground cursor-pointer">
                              {currentSchedule?.is_active ? 'Active' : 'Paused'}
                            </Label>
                            <Switch id="schedule-toggle" checked={currentSchedule?.is_active ?? false} onCheckedChange={handleScheduleToggle} disabled={schedLoading} />
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Main content: Jobs Feed + Summary */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Job Feed */}
                    <div className="lg:col-span-2 space-y-4">
                      <div className="flex items-center justify-between">
                        <h2 className="font-serif font-semibold text-base">Latest Job Matches</h2>
                        <Button variant="ghost" size="sm" className="text-xs text-accent" onClick={() => setActivePage('jobs')}>
                          View All <FiChevronRight size={14} className="ml-1" />
                        </Button>
                      </div>
                      {scanning && (
                        <div className="space-y-4">
                          <SkeletonJobCard />
                          <SkeletonJobCard />
                          <SkeletonJobCard />
                        </div>
                      )}
                      {!scanning && displayJobs.length === 0 && (
                        <Card className="bg-card border-border">
                          <CardContent className="p-8 text-center">
                            <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center mx-auto mb-4">
                              <FiBriefcase size={24} className="text-muted-foreground" />
                            </div>
                            <h3 className="font-serif font-semibold mb-1">No Jobs Found Yet</h3>
                            <p className="text-sm text-muted-foreground mb-4 max-w-sm mx-auto">Click "Scan Now" to search for matching jobs, or enable the sample data toggle to preview the interface.</p>
                            <Button onClick={handleScan} disabled={scanning} className="bg-accent text-accent-foreground hover:bg-accent/80">
                              <FiZap size={14} className="mr-2" />Run First Scan
                            </Button>
                          </CardContent>
                        </Card>
                      )}
                      {!scanning && displayJobs.filter(j => j?.status !== 'Dismissed').slice(0, 5).map(job => (
                        <JobCard key={job.id} job={job} onStatusChange={handleJobStatusChange} onViewFull={(j) => { setSelectedJob(j); setJobDialogOpen(true) }} />
                      ))}
                    </div>

                    {/* Summary Panel */}
                    <div className="space-y-4">
                      {/* Pipeline Status */}
                      {pipelineResult && (
                        <Card className="bg-card border-border">
                          <CardHeader className="pb-3">
                            <CardTitle className="text-sm font-serif">Pipeline Results</CardTitle>
                          </CardHeader>
                          <CardContent className="space-y-2 text-sm">
                            <div className="flex justify-between"><span className="text-muted-foreground">Status</span><Badge variant="outline" className="text-xs">{pipelineResult?.pipeline_status ?? 'N/A'}</Badge></div>
                            <div className="flex justify-between"><span className="text-muted-foreground">Discovered</span><span className="font-medium">{pipelineResult?.jobs_discovered ?? 0}</span></div>
                            <div className="flex justify-between"><span className="text-muted-foreground">After Filtering</span><span className="font-medium">{pipelineResult?.jobs_after_filtering ?? 0}</span></div>
                            {pipelineResult?.digest_summary && (
                              <div className="pt-2 border-t border-border">
                                <p className="text-xs text-muted-foreground leading-relaxed">{pipelineResult.digest_summary}</p>
                              </div>
                            )}
                            {pipelineResult?.next_scan_info && (
                              <div className="pt-1">
                                <p className="text-xs text-muted-foreground">{pipelineResult.next_scan_info}</p>
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      )}

                      {/* Jobs by City */}
                      <Card className="bg-card border-border">
                        <CardContent className="p-4">
                          <MiniBarChart data={locationCounts} title="Jobs by City" />
                        </CardContent>
                      </Card>

                      {/* Jobs by Role */}
                      <Card className="bg-card border-border">
                        <CardContent className="p-4">
                          <MiniBarChart data={roleCounts} title="Jobs by Role" />
                        </CardContent>
                      </Card>

                      {/* Status Summary */}
                      <Card className="bg-card border-border">
                        <CardContent className="p-4">
                          <h4 className="text-xs font-medium text-muted-foreground mb-3 tracking-wide uppercase">Status Overview</h4>
                          <div className="grid grid-cols-2 gap-3">
                            <div className="flex items-center gap-2 p-2 rounded-lg bg-secondary/50">
                              <div className="w-2 h-2 rounded-full bg-blue-400" />
                              <span className="text-xs text-muted-foreground">New</span>
                              <span className="text-xs font-semibold ml-auto">{jobsByStatus.New}</span>
                            </div>
                            <div className="flex items-center gap-2 p-2 rounded-lg bg-secondary/50">
                              <div className="w-2 h-2 rounded-full bg-green-400" />
                              <span className="text-xs text-muted-foreground">Applied</span>
                              <span className="text-xs font-semibold ml-auto">{jobsByStatus.Applied}</span>
                            </div>
                            <div className="flex items-center gap-2 p-2 rounded-lg bg-secondary/50">
                              <div className="w-2 h-2 rounded-full bg-accent" />
                              <span className="text-xs text-muted-foreground">Saved</span>
                              <span className="text-xs font-semibold ml-auto">{jobsByStatus.Saved}</span>
                            </div>
                            <div className="flex items-center gap-2 p-2 rounded-lg bg-secondary/50">
                              <div className="w-2 h-2 rounded-full bg-muted-foreground/30" />
                              <span className="text-xs text-muted-foreground">Dismissed</span>
                              <span className="text-xs font-semibold ml-auto">{jobsByStatus.Dismissed}</span>
                            </div>
                          </div>
                        </CardContent>
                      </Card>

                      {/* Recent Executions */}
                      <Card className="bg-card border-border">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm font-serif flex items-center justify-between">
                            Run History
                            <Button variant="ghost" size="sm" className="h-6 px-2" onClick={loadLogs} disabled={logsLoading}>
                              <FiRefreshCw size={12} className={logsLoading ? 'animate-spin' : ''} />
                            </Button>
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="p-4 pt-0">
                          {logsLoading && (
                            <div className="space-y-2">
                              <Skeleton className="h-8 bg-muted" />
                              <Skeleton className="h-8 bg-muted" />
                            </div>
                          )}
                          {!logsLoading && executionLogs.length === 0 && (
                            <p className="text-xs text-muted-foreground text-center py-3">No execution history yet</p>
                          )}
                          {!logsLoading && executionLogs.slice(0, 5).map((log) => (
                            <div key={log.id} className="flex items-center gap-2 py-1.5 border-b border-border last:border-0">
                              <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${log.success ? 'bg-green-400' : 'bg-red-400'}`} />
                              <span className="text-xs text-muted-foreground flex-1 truncate">{formatDateTime(log.executed_at)}</span>
                              <Badge variant={log.success ? 'default' : 'destructive'} className="text-[10px] h-4 px-1.5">{log.success ? 'OK' : 'Fail'}</Badge>
                            </div>
                          ))}
                        </CardContent>
                      </Card>
                    </div>
                  </div>
                </div>
              )}

              {/* ============== JOB PREFERENCES ============== */}
              {activePage === 'preferences' && (
                <div className="max-w-2xl mx-auto space-y-6">
                  <Card className="bg-card border-border">
                    <CardHeader>
                      <CardTitle className="font-serif">Job Search Preferences</CardTitle>
                      <CardDescription>Configure your job search criteria. These will be used when scanning for new positions.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      {/* Roles */}
                      <div>
                        <Label className="text-sm font-medium mb-3 block">Target Roles</Label>
                        <div className="flex flex-wrap gap-2 mb-2">
                          {Array.isArray(preferences.roles) && preferences.roles.map((role, i) => (
                            <Badge key={i} variant="secondary" className="pl-3 pr-1.5 py-1 gap-1">
                              {role}
                              <button onClick={() => setPreferences(prev => ({ ...prev, roles: prev.roles.filter((_, idx) => idx !== i) }))} className="ml-1 hover:text-destructive"><FiX size={12} /></button>
                            </Badge>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <Input placeholder="Add custom role..." value={newRole} onChange={(e) => setNewRole(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && newRole.trim()) { setPreferences(prev => ({ ...prev, roles: [...prev.roles, newRole.trim()] })); setNewRole('') } }} className="bg-input border-border" />
                          <Button variant="outline" size="sm" onClick={() => { if (newRole.trim()) { setPreferences(prev => ({ ...prev, roles: [...prev.roles, newRole.trim()] })); setNewRole('') } }}><FiPlus size={14} /></Button>
                        </div>
                      </div>

                      <Separator />

                      {/* Locations */}
                      <div>
                        <Label className="text-sm font-medium mb-3 block">Target Locations</Label>
                        <div className="flex flex-wrap gap-2 mb-2">
                          {Array.isArray(preferences.locations) && preferences.locations.map((loc, i) => (
                            <Badge key={i} variant="secondary" className="pl-3 pr-1.5 py-1 gap-1">
                              <FiMapPin size={10} className="mr-0.5" />{loc}
                              <button onClick={() => setPreferences(prev => ({ ...prev, locations: prev.locations.filter((_, idx) => idx !== i) }))} className="ml-1 hover:text-destructive"><FiX size={12} /></button>
                            </Badge>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <Input placeholder="Add city..." value={newLocation} onChange={(e) => setNewLocation(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && newLocation.trim()) { setPreferences(prev => ({ ...prev, locations: [...prev.locations, newLocation.trim()] })); setNewLocation('') } }} className="bg-input border-border" />
                          <Button variant="outline" size="sm" onClick={() => { if (newLocation.trim()) { setPreferences(prev => ({ ...prev, locations: [...prev.locations, newLocation.trim()] })); setNewLocation('') } }}><FiPlus size={14} /></Button>
                        </div>
                      </div>

                      <Separator />

                      {/* Experience */}
                      <div>
                        <Label className="text-sm font-medium mb-3 block">Experience Range (years)</Label>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <Label className="text-xs text-muted-foreground">Minimum</Label>
                            <Input type="number" min={0} max={10} value={preferences.experienceMin} onChange={(e) => setPreferences(prev => ({ ...prev, experienceMin: parseInt(e.target.value) || 0 }))} className="bg-input border-border mt-1" />
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Maximum</Label>
                            <Input type="number" min={0} max={10} value={preferences.experienceMax} onChange={(e) => setPreferences(prev => ({ ...prev, experienceMax: parseInt(e.target.value) || 0 }))} className="bg-input border-border mt-1" />
                          </div>
                        </div>
                      </div>

                      <Separator />

                      {/* Company Size */}
                      <div>
                        <Label className="text-sm font-medium mb-3 block">Company Size (employees)</Label>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <Label className="text-xs text-muted-foreground">Minimum</Label>
                            <Input type="number" min={1} value={preferences.companySizeMin} onChange={(e) => setPreferences(prev => ({ ...prev, companySizeMin: parseInt(e.target.value) || 1 }))} className="bg-input border-border mt-1" />
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Maximum</Label>
                            <Input type="number" min={1} value={preferences.companySizeMax} onChange={(e) => setPreferences(prev => ({ ...prev, companySizeMax: parseInt(e.target.value) || 500 }))} className="bg-input border-border mt-1" />
                          </div>
                        </div>
                      </div>

                      <Separator />

                      {/* Exclusions */}
                      <div>
                        <Label className="text-sm font-medium mb-3 block">Exclude Titles Containing</Label>
                        <div className="flex flex-wrap gap-2 mb-2">
                          {Array.isArray(preferences.exclusions) && preferences.exclusions.map((ex, i) => (
                            <Badge key={i} variant="destructive" className="pl-3 pr-1.5 py-1 gap-1 bg-destructive/20 text-red-300 border-destructive/30">
                              {ex}
                              <button onClick={() => setPreferences(prev => ({ ...prev, exclusions: prev.exclusions.filter((_, idx) => idx !== i) }))} className="ml-1 hover:text-red-100"><FiX size={12} /></button>
                            </Badge>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <Input placeholder="Add keyword..." value={newExclusion} onChange={(e) => setNewExclusion(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && newExclusion.trim()) { setPreferences(prev => ({ ...prev, exclusions: [...prev.exclusions, newExclusion.trim()] })); setNewExclusion('') } }} className="bg-input border-border" />
                          <Button variant="outline" size="sm" onClick={() => { if (newExclusion.trim()) { setPreferences(prev => ({ ...prev, exclusions: [...prev.exclusions, newExclusion.trim()] })); setNewExclusion('') } }}><FiPlus size={14} /></Button>
                        </div>
                      </div>

                      <Separator />

                      {/* WhatsApp */}
                      <div>
                        <Label className="text-sm font-medium mb-3 block">WhatsApp Notification Number</Label>
                        <div className="flex gap-2">
                          <Input placeholder="+91" value={preferences.countryCode} onChange={(e) => setPreferences(prev => ({ ...prev, countryCode: e.target.value }))} className="bg-input border-border w-20" />
                          <Input placeholder="Phone number" type="tel" value={preferences.phone} onChange={(e) => setPreferences(prev => ({ ...prev, phone: e.target.value }))} className="bg-input border-border flex-1" />
                        </div>
                      </div>

                      <div className="pt-4">
                        <Button onClick={handleSavePreferences} className="w-full bg-accent text-accent-foreground hover:bg-accent/80">
                          <FiCheck size={14} className="mr-2" />Save Preferences
                        </Button>
                        {prefsSaved && (
                          <p className="text-xs text-green-400 text-center mt-2">Preferences saved successfully.</p>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}

              {/* ============== NOTIFICATION HISTORY ============== */}
              {activePage === 'notifications' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="relative flex-1 max-w-md">
                      <FiSearch size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input placeholder="Search notifications..." value={notifSearch} onChange={(e) => setNotifSearch(e.target.value)} className="pl-9 bg-input border-border" />
                    </div>
                  </div>

                  {filteredNotifications.length === 0 && (
                    <Card className="bg-card border-border">
                      <CardContent className="p-8 text-center">
                        <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center mx-auto mb-4">
                          <FiBell size={24} className="text-muted-foreground" />
                        </div>
                        <h3 className="font-serif font-semibold mb-1">No Notifications Yet</h3>
                        <p className="text-sm text-muted-foreground max-w-sm mx-auto">Notification digests will appear here after each scan. Enable sample data to see examples.</p>
                      </CardContent>
                    </Card>
                  )}

                  {filteredNotifications.map((notif) => {
                    const isExpanded = expandedNotifs.has(notif.id)
                    const msgs = Array.isArray(notif?.messages) ? notif.messages : []
                    return (
                      <Card key={notif.id} className="bg-card border-border">
                        <CardContent className="p-5">
                          <div className="flex items-start justify-between mb-3">
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <FiCalendar size={13} className="text-muted-foreground" />
                                <span className="text-sm font-medium">{formatDateTime(notif.timestamp)}</span>
                              </div>
                              <p className="text-xs text-muted-foreground">{notif?.digest_summary ?? ''}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="text-xs">{notif.jobs_count} job{notif.jobs_count !== 1 ? 's' : ''}</Badge>
                              <Badge variant={notif.status === 'Delivered' ? 'default' : 'destructive'} className={`text-xs ${notif.status === 'Delivered' ? 'bg-green-800/40 text-green-300 border-green-700/40' : ''}`}>
                                {notif.status}
                              </Badge>
                            </div>
                          </div>
                          <Button variant="ghost" size="sm" className="text-xs w-full justify-center" onClick={() => {
                            const next = new Set(expandedNotifs)
                            if (isExpanded) next.delete(notif.id)
                            else next.add(notif.id)
                            setExpandedNotifs(next)
                          }}>
                            {isExpanded ? <><FiChevronUp size={12} className="mr-1" />Collapse</> : <><FiChevronDown size={12} className="mr-1" />View Message{msgs.length > 1 ? 's' : ''}</>}
                          </Button>
                          {isExpanded && (
                            <div className="mt-3 space-y-3">
                              {msgs.map((msg, i) => (
                                <div key={i} className="bg-secondary/50 rounded-lg p-4">
                                  <div className="flex items-center justify-between mb-2">
                                    <span className="text-xs text-muted-foreground">Message {msg?.message_number ?? i + 1}</span>
                                    <span className="text-xs text-muted-foreground">{msg?.character_count ?? 0} chars / {msg?.jobs_included ?? 0} job{(msg?.jobs_included ?? 0) !== 1 ? 's' : ''}</span>
                                  </div>
                                  <div className="text-sm leading-relaxed whitespace-pre-wrap font-mono text-foreground/90">{msg?.content ?? ''}</div>
                                </div>
                              ))}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              )}

              {/* ============== ALL JOBS ============== */}
              {activePage === 'jobs' && (
                <div className="space-y-4">
                  {/* Filter Bar */}
                  <Card className="bg-card border-border">
                    <CardContent className="p-4">
                      <div className="flex flex-col md:flex-row gap-3">
                        <div className="relative flex-1">
                          <FiSearch size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                          <Input placeholder="Search by title, company, or skill..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9 bg-input border-border" />
                        </div>
                        <div className="flex gap-2">
                          <div className="relative">
                            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="appearance-none bg-input border border-border rounded-md px-3 py-2 pr-8 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring cursor-pointer">
                              <option value="All">All Status</option>
                              <option value="New">New</option>
                              <option value="Applied">Applied</option>
                              <option value="Saved">Saved</option>
                              <option value="Dismissed">Dismissed</option>
                            </select>
                            <FiChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                          </div>
                          <div className="relative">
                            <select value={filterLocation} onChange={(e) => setFilterLocation(e.target.value)} className="appearance-none bg-input border border-border rounded-md px-3 py-2 pr-8 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring cursor-pointer">
                              <option value="All">All Locations</option>
                              {allLocations.map(loc => <option key={loc} value={loc ?? ''}>{loc}</option>)}
                            </select>
                            <FiChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Results count */}
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">{filteredDisplayJobs.length} job{filteredDisplayJobs.length !== 1 ? 's' : ''} found</p>
                  </div>

                  {/* Table */}
                  {filteredDisplayJobs.length === 0 ? (
                    <Card className="bg-card border-border">
                      <CardContent className="p-8 text-center">
                        <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center mx-auto mb-4">
                          <FiSearch size={24} className="text-muted-foreground" />
                        </div>
                        <h3 className="font-serif font-semibold mb-1">No Jobs Match Your Criteria</h3>
                        <p className="text-sm text-muted-foreground">Try adjusting your filters or run a new scan.</p>
                      </CardContent>
                    </Card>
                  ) : (
                    <Card className="bg-card border-border overflow-hidden">
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow className="border-border hover:bg-transparent">
                              <TableHead className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Job Title</TableHead>
                              <TableHead className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Company</TableHead>
                              <TableHead className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Location</TableHead>
                              <TableHead className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Experience</TableHead>
                              <TableHead className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Skills</TableHead>
                              <TableHead className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Score</TableHead>
                              <TableHead className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Status</TableHead>
                              <TableHead className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Actions</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {filteredDisplayJobs.map((job) => {
                              const skills = Array.isArray(job?.key_skills) ? job.key_skills : []
                              return (
                                <TableRow key={job.id} className="border-border cursor-pointer hover:bg-secondary/30" onClick={() => { setSelectedJob(job); setJobDialogOpen(true) }}>
                                  <TableCell className="font-medium text-sm max-w-[200px] truncate">{job?.job_title ?? 'Untitled'}</TableCell>
                                  <TableCell className="text-sm text-muted-foreground">{job?.company_name ?? ''}</TableCell>
                                  <TableCell><Badge variant="outline" className="text-xs">{job?.location ?? ''}</Badge></TableCell>
                                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{job?.experience_required ?? ''}</TableCell>
                                  <TableCell>
                                    <div className="flex flex-wrap gap-1 max-w-[180px]">
                                      {skills.slice(0, 3).map((s, i) => <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-accent/10 text-accent">{s}</span>)}
                                      {skills.length > 3 && <span className="text-[10px] text-muted-foreground">+{skills.length - 3}</span>}
                                    </div>
                                  </TableCell>
                                  <TableCell className="font-medium text-sm">{job?.match_score ?? 0}%</TableCell>
                                  <TableCell>
                                    <select value={job?.status ?? 'New'} onClick={(e) => e.stopPropagation()} onChange={(e) => { e.stopPropagation(); handleJobStatusChange(job.id, e.target.value as StoredJob['status']) }} className="bg-transparent border border-border rounded px-1.5 py-0.5 text-xs text-foreground focus:outline-none cursor-pointer">
                                      <option value="New">New</option>
                                      <option value="Applied">Applied</option>
                                      <option value="Saved">Saved</option>
                                      <option value="Dismissed">Dismissed</option>
                                    </select>
                                  </TableCell>
                                  <TableCell>
                                    {job?.application_link && (
                                      <a href={job.application_link} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                                        <Button variant="ghost" size="sm" className="h-6 px-2 text-xs text-accent"><FiExternalLink size={12} className="mr-1" />Apply</Button>
                                      </a>
                                    )}
                                  </TableCell>
                                </TableRow>
                              )
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    </Card>
                  )}
                </div>
              )}

              {/* ============== SETTINGS ============== */}
              {activePage === 'settings' && (
                <div className="max-w-2xl mx-auto space-y-6">
                  {/* Schedule Management */}
                  <Card className="bg-card border-border">
                    <CardHeader>
                      <CardTitle className="font-serif">Schedule Management</CardTitle>
                      <CardDescription>Manage your automated job scanning schedule.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex items-center justify-between p-4 bg-secondary/30 rounded-lg">
                        <div>
                          <p className="text-sm font-medium">Scan Frequency</p>
                          <p className="text-xs text-muted-foreground mt-0.5">{cronToHuman(SCHEDULE_CRON)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">{currentSchedule?.is_active ? 'Active' : 'Inactive'}</span>
                          <Switch checked={currentSchedule?.is_active ?? false} onCheckedChange={handleScheduleToggle} disabled={schedLoading} />
                        </div>
                      </div>
                      {currentSchedule?.next_run_time && currentSchedule.is_active && (
                        <div className="flex items-center gap-2 text-sm">
                          <FiClock size={14} className="text-muted-foreground" />
                          <span className="text-muted-foreground">Next scheduled run:</span>
                          <span className="font-medium">{formatDateTime(currentSchedule.next_run_time)}</span>
                        </div>
                      )}
                      {currentSchedule?.last_run_at && (
                        <div className="flex items-center gap-2 text-sm">
                          <FiCalendar size={14} className="text-muted-foreground" />
                          <span className="text-muted-foreground">Last ran:</span>
                          <span className="font-medium">{formatDateTime(currentSchedule.last_run_at)}</span>
                          {currentSchedule.last_run_success !== null && (
                            <Badge variant={currentSchedule.last_run_success ? 'default' : 'destructive'} className="text-xs">{currentSchedule.last_run_success ? 'Success' : 'Failed'}</Badge>
                          )}
                        </div>
                      )}
                      {schedError && (
                        <p className="text-xs text-red-400">{schedError}</p>
                      )}
                    </CardContent>
                  </Card>

                  {/* Execution Logs */}
                  <Card className="bg-card border-border">
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div>
                          <CardTitle className="font-serif">Execution History</CardTitle>
                          <CardDescription>Recent schedule execution logs.</CardDescription>
                        </div>
                        <Button variant="outline" size="sm" onClick={loadLogs} disabled={logsLoading}>
                          <FiRefreshCw size={12} className={`mr-1.5 ${logsLoading ? 'animate-spin' : ''}`} />Refresh
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent>
                      {logsLoading && (
                        <div className="space-y-2">
                          <Skeleton className="h-10 bg-muted" />
                          <Skeleton className="h-10 bg-muted" />
                          <Skeleton className="h-10 bg-muted" />
                        </div>
                      )}
                      {!logsLoading && executionLogs.length === 0 && (
                        <p className="text-sm text-muted-foreground text-center py-6">No execution logs available.</p>
                      )}
                      {!logsLoading && executionLogs.length > 0 && (
                        <div className="space-y-2">
                          {executionLogs.map((log) => (
                            <div key={log.id} className="flex items-center gap-3 p-3 bg-secondary/30 rounded-lg">
                              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${log.success ? 'bg-green-400' : 'bg-red-400'}`} />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-medium">{formatDateTime(log.executed_at)}</span>
                                  <Badge variant={log.success ? 'default' : 'destructive'} className="text-[10px] h-4 px-1.5">{log.success ? 'Success' : 'Failed'}</Badge>
                                </div>
                                {log.error_message && <p className="text-xs text-red-400 mt-0.5 truncate">{log.error_message}</p>}
                              </div>
                              <span className="text-xs text-muted-foreground flex-shrink-0">Attempt {log.attempt}/{log.max_attempts}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Agent Info */}
                  <Card className="bg-card border-border">
                    <CardHeader>
                      <CardTitle className="font-serif">Agent Pipeline</CardTitle>
                      <CardDescription>AI agents powering the job monitoring system.</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {AGENTS.map((agent, i) => (
                          <div key={agent.id} className="flex items-center gap-3 p-3 bg-secondary/30 rounded-lg">
                            <div className="w-8 h-8 rounded-lg bg-accent/15 flex items-center justify-center text-accent font-serif font-semibold text-sm flex-shrink-0">{i + 1}</div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium">{agent.name}</p>
                              <p className="text-xs text-muted-foreground">{agent.role}</p>
                            </div>
                            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${activeAgentId === agent.id ? 'bg-green-400 animate-pulse' : 'bg-muted-foreground/30'}`} />
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  {/* Data Management */}
                  <Card className="bg-card border-border">
                    <CardHeader>
                      <CardTitle className="font-serif">Data Management</CardTitle>
                      <CardDescription>Clear stored data or reset preferences.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <Button variant="outline" className="w-full justify-start text-sm" onClick={() => { setJobs([]); saveToStorage('jobpulse_jobs', []); setStatusMessage({ text: 'All job data has been cleared.', type: 'info' }) }}>
                        <FiTrash2 size={14} className="mr-2" />Clear All Jobs
                      </Button>
                      <Button variant="outline" className="w-full justify-start text-sm" onClick={() => { setNotifications([]); saveToStorage('jobpulse_notifications', []); setStatusMessage({ text: 'Notification history cleared.', type: 'info' }) }}>
                        <FiTrash2 size={14} className="mr-2" />Clear Notification History
                      </Button>
                      <Button variant="outline" className="w-full justify-start text-sm" onClick={() => { setPreferences(getDefaultPreferences()); saveToStorage('jobpulse_preferences', getDefaultPreferences()); setStatusMessage({ text: 'Preferences reset to defaults.', type: 'info' }) }}>
                        <FiRefreshCw size={14} className="mr-2" />Reset Preferences to Defaults
                      </Button>
                    </CardContent>
                  </Card>
                </div>
              )}

            </div>
          </ScrollArea>
        </main>

        {/* JOB DETAIL DIALOG */}
        <Dialog open={jobDialogOpen} onOpenChange={setJobDialogOpen}>
          <DialogContent className="max-w-2xl bg-card border-border max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-serif text-lg">{selectedJob?.job_title ?? 'Job Details'}</DialogTitle>
              <DialogDescription>{selectedJob?.company_name ?? ''}</DialogDescription>
            </DialogHeader>
            {selectedJob && (
              <div className="space-y-4 mt-4">
                <div className="flex flex-wrap gap-3">
                  <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground bg-secondary px-3 py-1.5 rounded-md"><FiMapPin size={13} />{selectedJob?.location ?? 'N/A'}</span>
                  <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground bg-secondary px-3 py-1.5 rounded-md"><FiClock size={13} />{selectedJob?.experience_required ?? 'N/A'}</span>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent bg-accent/15 px-3 py-1.5 rounded-md"><FiTrendingUp size={13} />{selectedJob?.match_score ?? 0}% Match</span>
                  {selectedJob?.company_size_verified && <span className="inline-flex items-center gap-1.5 text-sm text-green-400 bg-green-900/20 px-3 py-1.5 rounded-md"><FiCheck size={13} />Size Verified</span>}
                </div>
                <div>
                  <h4 className="text-sm font-medium mb-2">Key Skills</h4>
                  <div className="flex flex-wrap gap-2">
                    {(Array.isArray(selectedJob?.key_skills) ? selectedJob.key_skills : []).map((skill, i) => (
                      <span key={i} className="text-sm px-3 py-1 rounded-full bg-accent/15 text-accent border border-accent/20">{skill}</span>
                    ))}
                  </div>
                </div>
                <Separator />
                <div>
                  <h4 className="text-sm font-medium mb-2">Summary</h4>
                  <p className="text-sm text-muted-foreground leading-relaxed">{selectedJob?.job_description_summary ?? ''}</p>
                </div>
                <Separator />
                <div>
                  <h4 className="text-sm font-medium mb-2">Full Job Description</h4>
                  <div className="p-4 bg-secondary/30 rounded-lg">{renderMarkdown(selectedJob?.full_job_description ?? '')}</div>
                </div>
                <div className="flex gap-3 pt-2">
                  {selectedJob?.application_link && (
                    <a href={selectedJob.application_link} target="_blank" rel="noopener noreferrer" className="flex-1">
                      <Button className="w-full bg-accent text-accent-foreground hover:bg-accent/80">
                        <FiExternalLink size={14} className="mr-2" />Apply Now
                      </Button>
                    </a>
                  )}
                  <Button variant="outline" onClick={() => { handleJobStatusChange(selectedJob.id, 'Saved'); setJobDialogOpen(false) }}>
                    <FiBookmark size={14} className="mr-2" />Save
                  </Button>
                  <Button variant="outline" onClick={() => { handleJobStatusChange(selectedJob.id, 'Applied'); setJobDialogOpen(false) }}>
                    <FiCheck size={14} className="mr-2" />Applied
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </PageErrorBoundary>
  )
}
