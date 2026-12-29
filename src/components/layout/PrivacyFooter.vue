<script setup lang="ts">
import { ArrowUpRight, Database, GitPullRequest, ShieldCheck } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { contributeUrl, repositoryUrl } from '@/modules'

const { t } = useI18n()
</script>

<template>
  <footer class="text-gray-600 dark:text-gray-400 px-4">
    <div class="max-w-[70rem] mx-auto border-t border-gray-200 dark:border-gray-800 py-5 flex flex-wrap items-center justify-between gap-4 text-sm">
      <span class="flex items-center gap-2">
        <ShieldCheck :size="17" class="shrink-0" />
        {{ t('privacy.footer') }}
      </span>
      <div class="flex items-center flex-wrap gap-x-6 gap-y-3">
        <router-link to="/local-data" class="flex items-center gap-1.5 hover:text-blue-600 dark:hover:text-blue-300">
          <Database :size="16" />{{ t('localData.navLink') }}
        </router-link>
        <a :href="contributeUrl" target="_blank" rel="noopener noreferrer" class="flex items-center gap-1.5 hover:text-blue-600 dark:hover:text-blue-300">
          <GitPullRequest :size="16" />{{ t('landing.contribute') }}
        </a>
        <a :href="repositoryUrl" target="_blank" rel="noopener noreferrer" class="flex items-center gap-1.5 hover:text-blue-600 dark:hover:text-blue-300">
          GitHub <ArrowUpRight :size="16" />
        </a>
      </div>
    </div>
  </footer>
</template>
