/**
 * Simple reactive store with localStorage persistence.
 * Deliberately framework-free — uses custom pub/sub so any module can subscribe.
 */

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2)
}

const STORAGE_KEY = 'matter-insight-v2'

function loadPersisted() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch { return {} }
}

function savePersisted(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      apiKey: state.apiKey,
      matters: state.matters,
      activeMatterId: state.activeMatterId,
      chatHistories: state.chatHistories,
    }))
  } catch { /* storage full or unavailable */ }
}

const persisted = loadPersisted()

/** @type {import('../types/index.js').Matter[]} */
const initialMatters = persisted.matters ?? []

const state = {
  apiKey:          persisted.apiKey ?? '',
  matters:         initialMatters,
  activeMatterId:  persisted.activeMatterId ?? (initialMatters[0]?.id ?? null),
  chatHistories:   persisted.chatHistories ?? {},
  status:          '',
  modelBadge:      '',
}

const listeners = new Set()

function notify() {
  savePersisted(state)
  for (const fn of listeners) fn(state)
}

export const store = {
  /** @returns {typeof state} */
  getState: () => state,

  /** @param {(s: typeof state) => void} fn */
  subscribe: (fn) => {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },

  // ── API key ──
  setApiKey: (key) => { state.apiKey = key; notify() },

  // ── Matters ──
  setActiveMatter: (id) => { state.activeMatterId = id; notify() },

  newMatter: () => {
    const id = uid()
    state.matters = [{ id, name: 'Untitled matter', createdAt: Date.now(), updatedAt: Date.now(), analysis: null, matterContext: '' }, ...state.matters]
    state.activeMatterId = id
    notify()
    return id
  },

  deleteMatter: (id) => {
    state.matters = state.matters.filter(m => m.id !== id)
    if (state.activeMatterId === id) state.activeMatterId = state.matters[0]?.id ?? null
    delete state.chatHistories[id]
    notify()
  },

  setMatterName: (id, name) => {
    state.matters = state.matters.map(m => m.id === id ? { ...m, name, updatedAt: Date.now() } : m)
    notify()
  },

  /**
   * @param {string} id
   * @param {import('../types/index.js').AnalysisResult} result
   * @param {string} matterContext
   */
  setAnalysis: (id, result, matterContext) => {
    state.matters = state.matters.map(m =>
      m.id === id ? { ...m, analysis: result, matterContext, updatedAt: Date.now() } : m
    )
    notify()
  },

  // ── Chat ──
  /** @param {string} matterId @param {import('../types/index.js').ChatMessage[]} msgs */
  seedChat: (matterId, msgs) => {
    state.chatHistories = { ...state.chatHistories, [matterId]: msgs }
    notify()
  },

  /** @param {string} matterId @param {import('../types/index.js').ChatMessage} msg */
  appendChat: (matterId, msg) => {
    const history = state.chatHistories[matterId] ?? []
    state.chatHistories = { ...state.chatHistories, [matterId]: [...history, msg] }
    notify()
  },

  trimChat: (matterId) => {
    const h = state.chatHistories[matterId] ?? []
    state.chatHistories = {
      ...state.chatHistories,
      [matterId]: h.length > 18 ? [...h.slice(0, 2), ...h.slice(-16)] : h,
    }
    notify()
  },

  // ── Status ──
  setStatus: (status, modelBadge = '') => { state.status = status; state.modelBadge = modelBadge; notify() },
  clearStatus: () => { state.status = ''; state.modelBadge = ''; notify() },

  // ── Helpers ──
  activeMatter: () => state.matters.find(m => m.id === state.activeMatterId) ?? null,
}
