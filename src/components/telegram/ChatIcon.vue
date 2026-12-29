<script lang="ts">
import { Megaphone, MessageCircle, UserRound, UsersRound } from '@lucide/vue'
import type { ChatInfo } from '@/types'

const avatars = {
  user: {
    icon: UserRound,
    color: 'bg-blue-50 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300',
  },
  group: {
    icon: MessageCircle,
    color: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
  supergroup: {
    icon: UsersRound,
    color: 'bg-purple-50 text-purple-600 dark:bg-purple-900/40 dark:text-purple-300',
  },
  channel: {
    icon: Megaphone,
    color: 'bg-cyan-50 text-cyan-600 dark:bg-cyan-900/40 dark:text-cyan-300',
  },
}
</script>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ type: ChatInfo['type']; compact?: boolean }>()
const avatar = computed(() => avatars[props.type] ?? avatars.group)
</script>

<template>
  <span
    aria-hidden="true"
    class="inline-flex shrink-0 items-center justify-center rounded-full"
    :class="[compact ? 'size-8' : 'size-9', avatar.color]"
  >
    <component :is="avatar.icon" :size="compact ? 16 : 18" />
  </span>
</template>
