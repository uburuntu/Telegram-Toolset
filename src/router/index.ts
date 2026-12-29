/**
 * Vue Router configuration
 */

import type { RouteLocationNormalized, RouteLocationRaw, RouteRecordRaw } from 'vue-router'
import { createRouter, createWebHistory } from 'vue-router'
import { getModuleRoutes } from '@/modules'
import { useAccountsStore } from '@/stores'
import type { ModuleAccountType } from '@/types'

type AccountsStore = ReturnType<typeof useAccountsStore>
type RouteAccessTarget = Pick<RouteLocationNormalized, 'fullPath' | 'meta'>

/**
 * Decides whether a navigation may proceed based on the active account.
 *
 * Returns `undefined` to allow navigation, or a redirect target when the route
 * requires an account the user doesn't currently have active. When a route
 * requires a specific account type and a compatible account exists, the active
 * account is switched in place (a deliberate side effect) so navigation can
 * continue instead of bouncing the user home.
 *
 * Extracted from the router guard so the auth-gating rules can be unit-tested
 * without loading the lazy route components.
 */
export function resolveAccountRouteAccess(
  to: RouteAccessTarget,
  accountsStore: AccountsStore,
): RouteLocationRaw | undefined {
  if (!to.meta.requiresAuth) {
    return undefined
  }

  const accountType = (to.meta.accountType as ModuleAccountType | undefined) ?? 'any'
  if (accountsStore.isActiveAccountCompatible(accountType)) return undefined

  const compatible = accountsStore.getCompatibleAccounts(accountType)[0]
  if (compatible) {
    accountsStore.setActiveAccount(compatible.id)
    return undefined
  }

  return {
    name: 'home',
    query: { redirect: to.fullPath, needsAuth: 'true', accountType },
  }
}

// Lazy-loaded views
const LandingView = () => import('@/views/LandingView.vue')
const LocalDataView = () => import('@/views/LocalDataView.vue')

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: LandingView,
    meta: { requiresAuth: false },
  },
  {
    // Account-independent workspace: retained data can be inspected and cleaned up with no
    // active account, so this route intentionally does not require auth.
    path: '/local-data',
    name: 'local-data',
    component: LocalDataView,
    meta: { requiresAuth: false },
  },
  // Module routes
  ...getModuleRoutes(),
]

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: (_to, _from, savedPosition) => savedPosition ?? { top: 0 },
  routes,
})

// Navigation guards
router.beforeEach(async (to) => {
  const accountsStore = useAccountsStore()

  // Load accounts from storage on first navigation
  if (!accountsStore.storageLoaded) {
    await accountsStore.loadFromStorage()
  }

  return resolveAccountRouteAccess(to, accountsStore)
})

export default router
