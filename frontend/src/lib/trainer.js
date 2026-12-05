// Modo personal trainer — lado cliente. A autorização é toda do servidor; aqui só há
// chamadas e a conversão de uma ficha recebida em rotinas do app (que o registro de treino
// já sabe executar).
import { api } from './api.js'

export const isTrainer = u => u?.role === 'trainer'
export const isStudent = u => u?.role === 'student'
export const joinLink = code => location.origin + location.pathname + '#/join/' + code
export const codeFromHash = (hash = location.hash) => (/^#\/join\/([A-Za-z0-9]+)/.exec(hash) || [])[1]?.toUpperCase() || ''

export const post = (url, body) => api(url, { method: 'POST', body: JSON.stringify(body || {}) })

export const routineIdOf = (planId, dayId) => 'tr-' + planId + '-' + dayId

/** Aplica as fichas recebidas em S.routines (idempotente). Retorna true se algo mudou.
    Uma ficha editada pelo personal (version maior) substitui os exercícios da rotina. */
export function mergeAssigned(S, plans) {
  let changed = false
  for (const p of plans || []) for (const d of p.days || []) {
    const id = routineIdOf(p.id, d.id)
    const name = p.days.length > 1 ? `${p.name} · ${d.name}` : p.name
    const ex = d.items.map(i => ({ ...i }))
    const meta = { planId: p.id, dayId: d.id, v: p.version }
    const cur = S.routines.find(r => r.id === id)
    if (!cur) { S.routines.push({ id, name, emoji: 'barbell', ex, trainer: meta }); changed = true }
    else if ((cur.trainer?.v || 0) < p.version) { Object.assign(cur, { name, ex, trainer: meta }); changed = true }
  }
  return changed
}
