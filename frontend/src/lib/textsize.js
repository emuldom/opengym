// Tamanho do texto: escala o app inteiro (CSS `zoom` no <html>) e expõe o fator para o que o
// zoom não alcança (texto dentro de SVG com viewBox, como os gráficos). Por dispositivo:
// fica em localStorage e é aplicado por um script em index.html antes do primeiro render.
// Os fatores abaixo precisam ser os mesmos do script de index.html.
import { useSyncExternalStore } from 'react'

export const TEXT_KEY = 'gym_textsize'
export const TEXT_LEVELS = [
  { id: 0, scale: 1, pct: 100, label: 'Default' },
  { id: 1, scale: 1.15, pct: 115, label: 'Large' },
  { id: 2, scale: 1.3, pct: 130, label: 'Extra large' },
  { id: 3, scale: 1.5, pct: 150, label: 'Maximum' }
]

export function clampLevel(v) {
  const n = Math.round(+v)
  return Number.isFinite(n) ? Math.min(TEXT_LEVELS.length - 1, Math.max(0, n)) : 0
}
export function readLevel(storage = globalThis.localStorage) {
  try { return clampLevel(storage.getItem(TEXT_KEY)) } catch { return 0 }
}
export const scaleOf = level => TEXT_LEVELS[clampLevel(level)].scale

const subs = new Set()
let current = readLevel()

/** Aplica o nível ao documento: `zoom` no <html> + variável --tz (usada nos cálculos de vh/vw). */
export function applyLevel(level, root = globalThis.document?.documentElement) {
  const s = scaleOf(level)
  if (!root) return s
  if (s === 1) { root.style.removeProperty('zoom'); root.style.removeProperty('--tz') }
  else { root.style.setProperty('zoom', String(s)); root.style.setProperty('--tz', String(s)) }
  return s
}
export function setLevel(level, storage = globalThis.localStorage) {
  current = clampLevel(level)
  try { if (current) storage.setItem(TEXT_KEY, String(current)); else storage.removeItem(TEXT_KEY) } catch { /* modo privado */ }
  applyLevel(current)
  subs.forEach(f => f())
}
export const getLevel = () => current
export const subscribe = f => { subs.add(f); return () => subs.delete(f) }
export const useTextLevel = () => useSyncExternalStore(subscribe, getLevel)
/** Fator de escala atual, para SVGs. */
export const useTextScale = () => scaleOf(useTextLevel())
