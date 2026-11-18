import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  CodeXml,
  Database,
  FileText,
  FolderOpen,
  GraduationCap,
  LibraryBig,
  LogOut,
  Monitor,
  Network,
  Search,
  Server,
  SlidersHorizontal,
  TrainFront,
  Upload,
  Users,
  Workflow,
  X,
} from 'lucide-react'

const icons = {
  arrow: ArrowRight,
  book: BookOpen,
  calendar: CalendarDays,
  cap: GraduationCap,
  check: Check,
  close: X,
  code: CodeXml,
  database: Database,
  down: ChevronDown,
  file: FileText,
  filter: SlidersHorizontal,
  folder: FolderOpen,
  grid: LibraryBig,
  layers: Server,
  logout: LogOut,
  monitor: Monitor,
  network: Network,
  right: ChevronRight,
  search: Search,
  summary: ClipboardList,
  upload: Upload,
  users: Users,
  workflow: Workflow,
}
export type IconName = keyof typeof icons

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const Glyph = icons[name]
  return <Glyph aria-hidden="true" size={size} strokeWidth={1.8} />
}

export function Brand() {
  return (
    <span className="brand">
      <span className="brand-mark">
        <TrainFront aria-hidden="true" size={29} strokeWidth={2} />
      </span>
      <span className="wordmark">
        ChooChoo<span>Brains</span>
      </span>
    </span>
  )
}
