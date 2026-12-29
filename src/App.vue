<script setup lang="ts">
import { LoaderCircle, UserRoundPlus } from '@lucide/vue'
import { computed, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import LanguageSwitcher from '@/components/common/LanguageSwitcher.vue'
import ThemeToggle from '@/components/common/ThemeToggle.vue'
import JobSurface from '@/components/layout/JobSurface.vue'
import PrivacyFooter from '@/components/layout/PrivacyFooter.vue'
import { useAccountsStore, useUiStore } from '@/stores'
import type { ModuleAccountType } from '@/types'

const route = useRoute()
const router = useRouter()
const accounts = useAccountsStore()
const ui = useUiStore()
const { t } = useI18n()

// Keep a single coordinator alive once started, even if the last account is
// removed. It must observe teardown as well as activation and interactive login.
const session = shallowRef<typeof import('./components/auth/session-ui')>()
const failed = ref(false)
const needsSession = computed(
  () => accounts.hasAnyAccount || ui.currentModal?.component === 'LoginModal',
)

async function loadSession() {
  failed.value = false
  try {
    session.value = await import('./components/auth/session-ui')
  } catch {
    failed.value = true
  }
}

watch(
  needsSession,
  (needed) => {
    if (needed && !session.value) void loadSession()
  },
  { immediate: true },
)

// An explicit account change (including removal in another tab) must not
// leave the old account's tool on screen or switch the user straight back.
const canUseRoute = computed(
  () =>
    !route.meta.requiresAuth ||
    accounts.isActiveAccountCompatible((route.meta.accountType as ModuleAccountType) ?? 'any'),
)
watch(canUseRoute, (allowed) => {
  if (!allowed) void router.replace({ name: 'home' })
})

function loginDestination(target: unknown) {
  if (typeof target !== 'string' || !target.startsWith('/') || target.startsWith('//')) return
  const destination = router.resolve(target)
  if (destination.meta.requiresAuth) return destination
}

function retrySession() {
  // A deployment can invalidate the hashed chunk URL in an already-open tab.
  // Fetch the current app and let the guard resume the requested tool.
  const destination = loginDestination(ui.currentModal?.props?.targetRoute)
  if (destination) window.location.replace(destination.href)
  else window.location.reload()
}

// The guard owns account hydration and direct-link access. Consume the redirect
// once so closing the dialog doesn't leave a stale sign-in prompt on refresh.
watch(
  () => route.query,
  (query) => {
    if (query.needsAuth !== 'true' || ui.hasOpenModal) return
    const destination = loginDestination(query.redirect)
    if (destination) {
      ui.openModal('LoginModal', {
        requiredType: destination.meta.accountType,
        targetRoute: destination.fullPath,
      })
    }
    void router.replace({ name: 'home' })
  },
  { immediate: true },
)
</script>

<template>
  <div class="min-h-dvh bg-gray-50 text-gray-900 dark:bg-gray-950 dark:text-white flex flex-col">
    <header class="border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
      <div class="max-w-6xl mx-auto px-4 h-16 sm:h-[72px] flex items-center justify-between gap-2">
        <router-link to="/" class="flex items-center gap-2.5 shrink-0 rounded-md" aria-label="Telegram Toolset">
          <img src="/favicon.png" alt="" class="size-10 object-contain" />
          <span dir="ltr" class="font-bold text-xl tracking-tight hidden sm:inline">
            Telegram Toolset
          </span>
        </router-link>

        <div class="flex items-center gap-0.5 sm:gap-2 min-w-0">
          <LanguageSwitcher />
          <ThemeToggle />
          <div class="ms-1 ps-3 sm:ms-2 sm:ps-5 border-s border-gray-200 dark:border-gray-700">
            <component v-if="session" :is="session.AccountSwitcher" v-show="accounts.hasAnyAccount" />
            <button v-if="!accounts.hasAnyAccount" type="button" :disabled="!accounts.storageLoaded || !route.name" :aria-disabled="ui.hasOpenModal"
              @click="!ui.hasOpenModal && ui.openModal('LoginModal', { requiredType: 'any' })"
              :aria-label="t('landing.connect')"
              class="flex items-center justify-center gap-2 px-3 sm:px-4 min-h-10 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors duration-100">
              <UserRoundPlus :size="18" class="shrink-0" />
              <span class="max-[360px]:hidden">{{ t('landing.connect') }}</span>
            </button>
            <LoaderCircle v-else-if="!session && !failed" :size="20" class="animate-spin" />
          </div>
        </div>
      </div>
    </header>

    <JobSurface />
    <component v-if="session" :is="session.SessionRuntime" />
    <div v-else-if="needsSession" class="fixed top-20 inset-x-4 z-40 mx-auto w-fit max-w-full rounded-lg bg-white px-4 py-3 text-sm shadow-md dark:bg-gray-800" role="status">
      <template v-if="failed">
        {{ t('landing.loadFailed') }}
        <button type="button" class="ms-2 underline" @click="retrySession">{{ t('common.tryAgain') }}</button>
      </template>
      <template v-else>{{ t('common.loading') }}</template>
      <button v-if="ui.hasOpenModal" type="button" class="ms-2 underline" @click="ui.closeModal()">{{ t('common.cancel') }}</button>
    </div>

    <main class="flex-1">
      <!-- Protected views may read Telegram immediately on mount. Install
           the synchronous session transition barrier before they render. -->
      <router-view v-if="canUseRoute && (!route.meta.requiresAuth || session)" />
    </main>
    <PrivacyFooter />

    <!-- Toast notifications -->
    <div
      class="fixed top-20 end-4 z-50 space-y-2 max-w-[calc(100vw-2rem)]"
      aria-live="polite"
      aria-atomic="true"
    >
      <TransitionGroup name="toast">
        <div
          v-for="toast in ui.toasts"
          :key="toast.id"
          :role="toast.type === 'error' || toast.type === 'warning' ? 'alert' : 'status'"
          :class="[
            'px-4 py-2.5 rounded-md shadow-lg max-w-sm text-sm font-medium',
            toast.type === 'success' && 'bg-green-600 text-white',
            toast.type === 'error' && 'bg-red-600 text-white',
            toast.type === 'warning' && 'bg-amber-500 text-white',
            toast.type === 'info' && 'bg-blue-600 text-white',
          ]"
        >
          {{ toast.message }}
        </div>
      </TransitionGroup>
    </div>
  </div>
</template>

<style>
@import 'tailwindcss' source(none);
@source './';

@custom-variant dark (:where(.dark) &);

@theme {
  --color-gray-50: #f6f8fb;
  --color-gray-100: #eef2f7;
  --color-gray-200: #dfe5ef;
  --color-gray-300: #c8d0df;
  --color-gray-400: #94a2b8;
  --color-gray-500: #647188;
  --color-gray-600: #50607a;
  --color-gray-700: #36435b;
  --color-gray-800: #273448;
  --color-gray-900: #152138;
  --color-gray-950: #0d1525;
  --color-blue-600: #1469dd;
  --color-blue-700: #105bc2;
  --shadow-sm: 0 2px 4px rgb(28 47 83 / 4%);
}

@layer base {
  html { color-scheme: light; }
  html.dark { color-scheme: dark; }
  body {
    background-color: var(--color-gray-50);
    font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .dark body { background-color: var(--color-gray-950); }
  :focus-visible { outline: 2px solid var(--color-blue-500); outline-offset: 3px; }
  h1, h2, h3 { letter-spacing: -0.02em; }
  .lucide { stroke-width: 1.8; }
  input[type=checkbox], input[type=radio] { accent-color: var(--color-blue-600); }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    transition-duration: 0s !important;
    animation-duration: 0s !important;
  }
}

/* Toast animations - fast 100ms */
.toast-enter-active {
  animation: toast-in 100ms ease-out;
}

.toast-leave-active {
  animation: toast-out 100ms ease-out;
}

@keyframes toast-in {
  from {
    opacity: 0;
    transform: translateX(16px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

@keyframes toast-out {
  from {
    opacity: 1;
    transform: translateX(0);
  }
  to {
    opacity: 0;
    transform: translateX(16px);
  }
}
</style>
