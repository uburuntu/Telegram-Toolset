<script setup lang="ts">
import { computed } from 'vue'
import ConnectionStatusBar from '@/components/layout/ConnectionStatusBar.vue'
import SessionRecoveryBanner from '@/components/layout/SessionRecoveryBanner.vue'
import { useActiveUserSessionSync } from '@/composables'
import { useAccountsStore, useUiStore } from '@/stores'
import type { ModuleAccountType } from '@/types'
import LoginModal from './LoginModal.vue'

const accounts = useAccountsStore()
const ui = useUiStore()
const loggingIn = computed(() => ui.currentModal?.component === 'LoginModal')
const loginProps = computed(
  () =>
    ui.currentModal?.props as
      | {
          requiredType?: ModuleAccountType
          targetRoute?: string
          replaceAccountId?: string
        }
      | undefined,
)

useActiveUserSessionSync(loggingIn)
</script>

<template>
  <ConnectionStatusBar />
  <SessionRecoveryBanner
    v-if="!loggingIn && accounts.activeAccount?.type === 'user' && accounts.activeAccountNeedsLogin"
    :name="accounts.activeAccount.firstName || accounts.activeAccount.label"
    :issue="accounts.activeAccountSessionIssue"
    @reconnect="ui.openModal('LoginModal', { requiredType: 'user', replaceAccountId: accounts.activeAccount.id })"
  />
  <LoginModal
    v-if="loggingIn"
    :required-type="loginProps?.requiredType"
    :target-route="loginProps?.targetRoute"
    :replace-account-id="loginProps?.replaceAccountId"
    @close="ui.closeModal()"
  />
</template>
