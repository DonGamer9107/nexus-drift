export const load = () => {
  try {
    const raw = localStorage.getItem('nexus_drift_save_v1')
    if (!raw) return undefined
    const data = JSON.parse(raw)
    // Merge defaults deep so missing fields always have values
    const defaults = {
      settings: { quality: 'high', muted: false, volume: 0.6, camMode: 'chase' },
      collected: [],
      bestTimeMs: null,
      missionsCompleted: 0
    }
    return {
      settings: { ...defaults.settings, ...data.settings },
      collected: Array.isArray(data.collected) ? data.collected : [],
      bestTimeMs: data.bestTimeMs != null ? data.bestTimeMs : null,
      missionsCompleted: data.missionsCompleted != null ? data.missionsCompleted : 0
    }
  } catch (e) {
    console.warn('Save load failed, returning defaults', e)
    return undefined
  }
}

export const save = (data) => {
  try {
    localStorage.setItem('nexus_drift_save_v1', JSON.stringify(data))
    return true
  } catch (e) {
    console.warn('Save failed, localStorage may be full/blocked', e)
    return false
  }
}

export const markCollected = (id) => {
  const state = load()
  if (!state) return
  if (!state.collected.includes(id)) state.collected.push(id)
  save(state)
}

export const setBestTime = (ms) => {
  const state = load()
  if (!state) return
  if (state.bestTimeMs === null || ms < state.bestTimeMs) state.bestTimeMs = ms
  save(state)
}

export const isCollected = (id) => {
  const state = load()
  if (!state) return false
  return state.collected.includes(id)
}