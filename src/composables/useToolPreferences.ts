import { ref, watch } from 'vue'
import { modules } from '@/modules'

const key = 'toolset_catalog'

function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    return {
      list: saved?.list === true,
      favorites: modules
        .filter(({ id }) => Array.isArray(saved?.favorites) && saved.favorites.includes(id))
        .map(({ id }) => id),
    }
  } catch {
    return { list: false, favorites: [] }
  }
}

// Preferences belong to this browser, not to a Telegram account. Search text
// and the current filter are deliberately transient.
export function useToolPreferences() {
  const preferences = readPreferences()
  const list = ref(preferences.list)
  const favorites = ref(new Set(preferences.favorites))

  function toggleFavorite(id: string) {
    if (!favorites.value.delete(id)) favorites.value.add(id)
  }

  watch(
    [list, favorites],
    () => {
      try {
        localStorage.setItem(
          key,
          JSON.stringify({ list: list.value, favorites: [...favorites.value] }),
        )
      } catch {
        // Keep working in memory if the browser denies storage or reaches quota.
      }
    },
    { deep: true },
  )

  return { list, favorites, toggleFavorite }
}
