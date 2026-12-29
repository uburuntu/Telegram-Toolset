/**
 * Module registry
 *
 * Each module is self-contained and lazy-loaded.
 * To add a new module, add an entry to this array.
 */

import {
  Archive,
  CalendarClock,
  Download,
  Megaphone,
  Send,
  Sparkles,
  Trash2,
  UserRound,
} from '@lucide/vue'
import type { RouteRecordRaw } from 'vue-router'
import type { ToolModule } from '@/types'

export const modules: ToolModule[] = [
  {
    id: 'account-info',
    messages: 'accountInfo',
    icon: UserRound,
    iconClass: 'bg-blue-50 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300',
    accountType: 'any',
    route: {
      path: '/account-info',
      name: 'account-info',
      component: () => import('./account-info/AccountInfoView.vue'),
    },
  },
  {
    id: 'export-deleted',
    messages: 'exportDeleted',
    icon: Download,
    iconClass: 'bg-violet-50 text-violet-600 dark:bg-violet-900/40 dark:text-violet-300',
    accountType: 'user',
    route: {
      path: '/export',
      name: 'export',
      component: () => import('./export-deleted/ExportView.vue'),
    },
    requiredPermissions: ['admin_log'],
  },
  {
    id: 'resend',
    messages: 'resend',
    icon: Send,
    iconClass: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300',
    // Resend requires MTProto sendMessage, which is only available for user accounts.
    accountType: 'user',
    route: {
      path: '/resend',
      name: 'resend',
      component: () => import('./resend/ResendView.vue'),
    },
    requiredPermissions: ['send_messages'],
  },
  {
    id: 'scheduled',
    messages: 'scheduled',
    icon: CalendarClock,
    iconClass: 'bg-orange-50 text-orange-600 dark:bg-orange-900/40 dark:text-orange-300',
    accountType: 'user',
    route: {
      path: '/scheduled',
      name: 'scheduled',
      component: () => import('./scheduled/ScheduledView.vue'),
    },
  },
  {
    id: 'subscriptions',
    messages: 'subscriptions',
    icon: Megaphone,
    iconClass: 'bg-cyan-50 text-cyan-600 dark:bg-cyan-900/40 dark:text-cyan-300',
    accountType: 'user',
    route: {
      path: '/subscriptions',
      name: 'subscriptions',
      component: () => import('./subscriptions/SubscriptionsView.vue'),
    },
  },
  {
    id: 'backups',
    messages: 'backups',
    icon: Archive,
    iconClass: 'bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    accountType: 'user',
    route: {
      path: '/backups',
      name: 'backups',
      component: () => import('@/views/BackupsView.vue'),
    },
  },
  {
    id: 'delete-trace',
    messages: 'deleteTrace',
    icon: Trash2,
    iconClass: 'bg-rose-50 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300',
    accountType: 'user',
    route: {
      path: '/delete-trace',
      name: 'delete-trace',
      component: () => import('./delete-trace/DeleteTraceView.vue'),
    },
  },
  {
    id: 'llm-export',
    messages: 'llmExport',
    icon: Sparkles,
    iconClass: 'bg-purple-50 text-purple-600 dark:bg-purple-900/40 dark:text-purple-300',
    accountType: 'user',
    route: {
      path: '/llm-export',
      name: 'llm-export',
      component: () => import('./llm-export/LlmExportView.vue'),
    },
  },
]

export const repositoryUrl = 'https://github.com/uburuntu/Telegram-Toolset'
export const contributeUrl = `${repositoryUrl}#adding-a-new-tool`

/**
 * Get module by ID
 */
export function getModule(id: string): ToolModule | undefined {
  return modules.find((m) => m.id === id)
}

/**
 * Get all module routes for Vue Router
 */
export function getModuleRoutes(): RouteRecordRaw[] {
  return modules.map(({ route, accountType }) => ({
    ...route,
    meta: { requiresAuth: true, accountType },
  }))
}

/**
 * Get modules filtered by account type
 */
export function getModulesForAccountType(type: 'user' | 'bot' | null): ToolModule[] {
  if (!type) return modules
  return modules.filter((m) => m.accountType === 'any' || m.accountType === type)
}

const VALID_ACCOUNT_TYPES: ReadonlySet<ToolModule['accountType']> = new Set(['user', 'bot', 'any'])

/**
 * Fail fast on a misconfigured registry. Duplicate ids, route paths, or route
 * names would otherwise surface as subtle routing/lookup bugs at runtime, so
 * enforce the registry invariants at module load instead.
 */
export function validateModuleRegistry(entries: readonly ToolModule[]): void {
  const ids = new Set<string>()
  const paths = new Set<string>()
  const names = new Set<string>()

  for (const module of entries) {
    if (ids.has(module.id)) {
      throw new Error(`Duplicate module id: ${module.id}`)
    }
    ids.add(module.id)

    if (!VALID_ACCOUNT_TYPES.has(module.accountType)) {
      throw new Error(`Invalid accountType "${module.accountType}" for module ${module.id}`)
    }

    const { path, name } = module.route
    if (paths.has(path)) {
      throw new Error(`Duplicate module route path: ${path}`)
    }
    paths.add(path)

    if (name != null) {
      const routeName = String(name)
      if (names.has(routeName)) {
        throw new Error(`Duplicate module route name: ${routeName}`)
      }
      names.add(routeName)
    }
  }
}

validateModuleRegistry(modules)
