import { describe, it, expect } from 'vitest'
import { mergeAssigned, codeFromHash, routineIdOf } from './trainer.js'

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
