import { describe, it, expect } from 'vitest'
import { EXIDX } from './exercises.js'
import { setLang, instrFor, t } from './i18n.js'

describe('pt-BR pack', () => {
  it('swaps exercise names, steps and UI strings, and back to English', async () => {
    await setLang('pt')
    expect(EXIDX['0025'].n).toBe('supino reto com barra')
    expect(EXIDX['0025'].en).toBe('barbell bench press')
    expect(instrFor(EXIDX['0025'])[0]).toMatch(/^Deite-se/)
    expect(t('Delete')).toBe('Excluir')
    await setLang('en')
    expect(EXIDX['0025'].n).toBe('barbell bench press')
  })
})
