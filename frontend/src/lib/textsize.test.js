import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { TEXT_LEVELS, clampLevel, readLevel, scaleOf, applyLevel, setLevel, getLevel, TEXT_KEY } from './textsize.js'
import { t, setLang } from './i18n.js'

const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v) }, removeItem: k => { delete m[k] } } }
const root = () => { const p = {}; return { p, style: { setProperty: (k, v) => { p[k] = v }, removeProperty: k => { delete p[k] } } } }

describe('tamanho do texto', () => {
  it('tem 4 níveis: 100, 115, 130 e 150%', () => {
    expect(TEXT_LEVELS.map(l => l.pct)).toEqual([100, 115, 130, 150])
    expect(TEXT_LEVELS.map(l => l.scale)).toEqual([1, 1.15, 1.3, 1.5])
  })
  it('valores inválidos viram Padrão ou são limitados', () => {
    expect([clampLevel('x'), clampLevel(null), clampLevel(-3), clampLevel(99), clampLevel('2')]).toEqual([0, 0, 0, 3, 2])
    expect(readLevel(mem())).toBe(0)
    expect(readLevel({ getItem() { throw new Error('bloqueado') } })).toBe(0)
  })
  it('lê o nível salvo no dispositivo', () => {
    const s = mem(); s.setItem(TEXT_KEY, '3')
    expect(readLevel(s)).toBe(3)
    expect(scaleOf(3)).toBe(1.5)
  })
  it('aplica zoom e --tz no <html>, e remove no Padrão', () => {
    const r = root()
    expect(applyLevel(2, r)).toBe(1.3)
    expect(r.p).toEqual({ zoom: '1.3', '--tz': '1.3' })
    applyLevel(0, r)
    expect(r.p).toEqual({})
  })
  it('setLevel salva em localStorage e remove a chave no Padrão', () => {
    const s = mem()
    setLevel(1, s); expect(s.getItem(TEXT_KEY)).toBe('1'); expect(getLevel()).toBe(1)
    setLevel(0, s); expect(s.getItem(TEXT_KEY)).toBeNull(); expect(getLevel()).toBe(0)
  })
  it('o script de index.html usa os mesmos fatores (sem piscar no primeiro render)', () => {
    const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
    expect(html).toContain('[1,1.15,1.3,1.5]')
    expect(html).toContain("'gym_textsize'")
  })
  it('textos em pt-BR', async () => {
    await setLang('pt')
    expect(['Text size', 'Default', 'Large', 'Extra large', 'Maximum'].map(k => t(k))).toEqual(['Tamanho do texto', 'Padrão', 'Grande', 'Muito grande', 'Máximo'])
    await setLang('en')
  })
})
