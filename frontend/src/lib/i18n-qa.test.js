import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { setLang, t, plural, detectLang } from './i18n.js'
import { serverError } from './api.js'

describe('idioma padrão', () => {
  it('segue o navegador e cai em pt', () => {
    expect(detectLang(['pt-BR', 'en'])).toBe('pt')
    expect(detectLang(['pt-PT'])).toBe('pt')
    expect(detectLang(['en-US'])).toBe('en')
    expect(detectLang(['xx-YY'])).toBe('pt')
    expect(detectLang([])).toBe('pt')
  })
})

describe('textos em pt-BR', () => {
  it('erros do servidor chegam traduzidos', async () => {
    await setLang('pt')
    for (const m of ['invite code not found', 'this invite was revoked — ask for a new one', 'a valid invite code is required']) {
      expect(serverError(m, 400)).not.toBe(m)
    }
    await setLang('en')
  })
  it('plural de treinos', async () => {
    await setLang('pt')
    expect(plural(1, '{0} workout in 30 days', '{0} workouts in 30 days')).toBe('1 treino em 30 dias')
    expect(plural(3, '{0} workout in 30 days', '{0} workouts in 30 days')).toBe('3 treinos em 30 dias')
    await setLang('en')
  })
  it('telas de admin e personal têm tradução para toda chave t()', async () => {
    const pt = (await import('../locales/pt.js')).default
    for (const f of ['Admin.jsx', 'AdminCoach.jsx']) {
      const src = fs.readFileSync(new URL('../views/' + f, import.meta.url), 'utf8')
      const miss = [...src.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map(m => m[1].replace(/\\'/g, "'")).filter(k => !(k in pt))
      expect(miss).toEqual([])
    }
  })
})
