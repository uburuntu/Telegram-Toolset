import type { LucideIcon } from '@lucide/vue'
import type { RouteRecordSingleView } from 'vue-router'
import type en from '@/i18n/locales/en.json'

export type ModulePermission = 'admin_log' | 'send_messages'
export type ModuleAccountType = 'user' | 'bot' | 'any'

export interface ToolModule {
  id: string
  messages: keyof typeof en.modules
  icon: LucideIcon
  iconClass: string
  route: Required<Pick<RouteRecordSingleView, 'name' | 'path' | 'component'>>
  accountType: ModuleAccountType
  requiredPermissions?: ModulePermission[]
}
