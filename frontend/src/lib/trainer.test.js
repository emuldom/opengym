import { describe, it, expect } from 'vitest'
import { mergeAssigned, detachOthers, codeFromHash, routineIdOf, shareLinks } from './trainer.js'

const plan = v => ({ id: 'p1', name: 'Hiper', version: v, days: [
  { id: 'a', name: 'A', items: [{ id: '0025', sets: 4, reps: 8, mode: 'reps', weight: 60 }] },
  { id: 'b', name: 'B', items: [{ id: '0043', sets: 3, reps: 10 }] }] })

describe('mergeAssigned', () => {
  it('cria uma rotina por treino, é idempotente e atualiza quando a versão sobe', () => {
    const S = { routines: [] }
    expect(mergeAssigned(S, [plan(1)])).toBe(true)
    expect(S.routines.map(r => r.name)).toEqual(['Hiper · A', 'Hiper · B'])
    expect(S.routines[0].id).toBe(routineIdOf('p1', 'a'))
    expect(mergeAssigned(S, [plan(1)])).toBe(false)
    const p2 = plan(2); p2.days[0].items[0].weight = 70
    expect(mergeAssigned(S, [p2])).toBe(true)
    expect(S.routines).toHaveLength(2)
    expect(S.routines[0].ex[0].weight).toBe(70)
  })
  it('não toca nas rotinas do próprio aluno', () => {
    const S = { routines: [{ id: 'mine', name: 'Minha', ex: [] }] }
    mergeAssigned(S, [plan(1)])
    expect(S.routines[0].id).toBe('mine')
  })
})
describe('codeFromHash', () => {
  it('lê o código do link de convite', () => {
    expect(codeFromHash('#/join/ab12cd')).toBe('AB12CD')
    expect(codeFromHash('#/home')).toBe('')
  })
})

describe('rotinas desvinculadas', () => {
  const plan = { id: 'p1', name: 'Ficha', version: 1, days: [{ id: 'd1', name: 'A', items: [{ id: '0001', sets: 3, reps: 10, restSec: 60, note: 'devagar' }] }] }
  it('mantém descanso e observação do personal nos exercícios', () => {
    const S = { routines: [] }
    mergeAssigned(S, [plan])
    expect(S.routines[0].ex[0]).toMatchObject({ restSec: 60, note: 'devagar' })
  })
  it('marca como desvinculada a rotina de ficha que sumiu, sem apagar', () => {
    const S = { routines: [{ id: 'mine', name: 'x', ex: [] }] }
    mergeAssigned(S, [plan])
    expect(mergeAssigned(S, [])).toBe(true)
    expect(S.routines.map(r => r.id)).toEqual(['mine', 'tr-p1-d1'])
    expect(S.routines[1].trainer.detached).toBe(true)
    expect(S.routines[0].trainer).toBeUndefined()
    expect(mergeAssigned(S, [])).toBe(false)
  })
  it('volta a sincronizar se a ficha for atribuída de novo', () => {
    const S = { routines: [] }
    mergeAssigned(S, [plan]); mergeAssigned(S, [])
    mergeAssigned(S, [plan])
    expect(S.routines[0].trainer.detached).toBeUndefined()
  })
  it('detachOthers marca tudo quando o aluno saiu', () => {
    const S = { routines: [] }
    mergeAssigned(S, [plan])
    expect(detachOthers(S)).toBe(true)
    expect(S.routines[0].trainer.detached).toBe(true)
  })
})

describe('três perfis: Admin, Personal e Aluno', () => {
  it('admin sem role vale como personal; aluno e sem papel não', async () => {
    const { isTrainer, isStudent, profileOf } = await import('./trainer.js')
    expect(isTrainer({ admin: true, role: null })).toBe(true)
    expect(isTrainer({ role: 'trainer' })).toBe(true)
    expect(isTrainer({ trainer: true })).toBe(true)
    expect(isTrainer({ role: 'student' })).toBe(false)
    expect(isTrainer({ role: null })).toBe(false)
    expect(isTrainer(null)).toBe(false)
    expect(isStudent({ role: 'student' })).toBe(true)
    expect(isStudent({ role: 'student', admin: true })).toBe(false)
    expect([{ admin: true }, { role: 'trainer' }, { role: 'student' }, { role: null }].map(profileOf)).toEqual(['admin', 'trainer', 'student', null])
  })
})

describe('shareLinks', () => {
  const link = 'https://gym.exemplo.com/#/join/AB12CD34'
  const message = 'Oi! Sou João & Maria #1, te convidei: ' + link + ' (código AB12CD34). Válido até 12 dez.'
  const subject = 'Convite para treinar com João & Maria'
  const u = shareLinks({ message, link, subject })
  const q = url => new URL(url).searchParams
  it('usa os endereços certos de cada serviço', () => {
    expect(u.whatsapp.startsWith('https://wa.me/?text=')).toBe(true)
    expect(u.telegram.startsWith('https://t.me/share/url?url=')).toBe(true)
    expect(u.email.startsWith('mailto:?subject=')).toBe(true)
  })
  it('codifica acento, & e # sem quebrar a URL', () => {
    for (const url of [u.whatsapp, u.telegram, u.email]) {
      const raw = url.slice(url.indexOf('?') + 1)
      expect(raw).not.toMatch(/[# ]/)
      expect(raw.split('&').length).toBe(url === u.whatsapp ? 1 : 2)
    }
    expect(u.whatsapp).toContain('Jo%C3%A3o%20%26%20Maria%20%231')
  })
  it('a mensagem volta idêntica ao decodificar', () => {
    expect(q(u.whatsapp).get('text')).toBe(message)
    expect(q(u.telegram).get('text')).toBe(message)
    expect(q(u.telegram).get('url')).toBe(link)
    expect(q(u.email).get('subject')).toBe(subject)
    expect(q(u.email).get('body')).toBe(message)
  })
  it('o # do link de convite vai codificado', () => {
    expect(u.telegram).toContain('url=https%3A%2F%2Fgym.exemplo.com%2F%23%2Fjoin%2FAB12CD34')
  })
})
