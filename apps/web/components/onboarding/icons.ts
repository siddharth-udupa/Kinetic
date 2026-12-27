import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Dumbbell,
  Eye,
  EyeOff,
  Flag,
  Gauge,
  Lock,
  Mail,
  SlidersHorizontal,
  Timer,
  TrendingUp,
  User,
  type LucideIcon,
} from "lucide-react"

/** Map the shared preference icons and web form controls to Lucide. */
export const ICONS = {
  "person-outline": User,
  "lock-closed-outline": Lock,
  "options-outline": SlidersHorizontal,
  "trending-up-outline": TrendingUp,
  "timer-outline": Timer,
  "speedometer-outline": Gauge,
  "barbell-outline": Dumbbell,
  "alert-circle-outline": AlertCircle,
  "mail-outline": Mail,
  "eye-outline": Eye,
  "eye-off-outline": EyeOff,
  "arrow-forward": ArrowRight,
  "arrow-back": ArrowLeft,
  "flag-outline": Flag,
} satisfies Record<string, LucideIcon>

export type IconName = keyof typeof ICONS
