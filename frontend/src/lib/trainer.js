// Modo personal trainer — lado cliente. A autorização é toda do servidor; aqui só há
// chamadas e a conversão de uma ficha recebida em rotinas do app (que o registro de treino
// já sabe executar).
import { api } from './api.js'

// Três perfis (todos também são alunos de si mesmos): Admin (sempre personal/dono), Personal e Aluno.
// O servidor decide e manda `trainer` e `profile` em /api/me; o fallback cobre sessões antigas.
export const isTrainer = u => !!u && (u.trainer === true || u.role === 'trainer' || u.admin === true)
export const isStudent = u => u?.role === 'student' && !u?.admin
export const profileOf = u => u?.profile ?? (u?.admin ? 'admin' : u?.role === 'trainer' ? 'trainer' : u?.role === 'student' ? 'student' : null)
export const joinLink = code => location.origin + location.pathname + '#/join/' + code

// Links de compartilhamento do convite. Tudo passa por encodeURIComponent, então acento, & e #
// da mensagem (e o # do link #/join/…) não quebram a URL.
const enc = encodeURIComponent
export const shareLinks = ({ message, link, subject }) => ({
  whatsapp: 'https://wa.me/?text=' + enc(message),
  telegram: 'https://t.me/share/url?url=' + enc(link) + '&text=' + enc(message),
  email: 'mailto:?subject=' + enc(subject) + '&body=' + enc(message),
})
export const codeFromHash = (hash = location.hash) => (/^#\/join\/([A-Za-z0-9]+)/.exec(hash) || [])[1]?.toUpperCase() || ''

export const post = (url, body) => api(url, { method: 'POST', body: JSON.stringify(body || {}) })

export const routineIdOf = (planId, dayId) => 'tr-' + planId + '-' + dayId

/** Aplica as fichas recebidas em S.routines (idempotente). Retorna true se algo mudou.
    Uma ficha editada pelo personal (version maior) substitui os exercícios da rotina.
    Rotinas de fichas que o aluno não recebe mais (saiu do personal, foi removido, ficha
    arquivada ou desatribuída) NÃO são apagadas — o histórico de treinos aponta para elas —,
    mas ficam marcadas `trainer.detached = true`: continuam executáveis, só não sincronizam.
    Se a ficha voltar a ser atribuída, a marca sai. */
export function mergeAssigned(S, plans) {
  let changed = false
  const live = new Set()
  for (const p of plans || []) for (const d of p.days || []) {
    const id = routineIdOf(p.id, d.id)
    live.add(id)
    const name = p.days.length > 1 ? `${p.name} · ${d.name}` : p.name
    const ex = d.items.map(i => ({ ...i }))
    const meta = { planId: p.id, dayId: d.id, v: p.version }
    const cur = S.routines.find(r => r.id === id)
    if (!cur) { S.routines.push({ id, name, emoji: 'barbell', ex, trainer: meta }); changed = true }
    else if ((cur.trainer?.v || 0) < p.version || cur.trainer?.detached) { Object.assign(cur, { name, ex, trainer: meta }); changed = true }
  }
  return detachOthers(S, live) || changed
}

/** Marca como desvinculadas as rotinas `tr-*` que não estão em `live`. */
export function detachOthers(S, live = new Set()) {
  let changed = false
  for (const r of S.routines || []) {
    if (r.trainer && !r.trainer.detached && !live.has(r.id)) { r.trainer = { ...r.trainer, detached: true }; changed = true }
  }
  return changed
}
