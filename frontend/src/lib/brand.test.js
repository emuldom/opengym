import { describe, it, expect } from 'vitest'
import { setLang, setBrandTerms, t, getAppName } from './i18n.js'
import { fmtPhone, waLink, appNameOf, iconUrl } from './brand.js'

describe('marca do dono do app', () => {
  it('troca openGym pelo nome do app e personal por professor no modo academia', async () => {
    await setLang('pt')
    expect(t('Trainer panel')).toBe('Painel do personal')
    await setBrandTerms({ name: 'Academia Força $& Total', mode: 'academia' })
    expect(getAppName()).toBe('Academia Força $& Total')
    expect(t('Trainer panel')).toBe('Painel do professor')
    expect(t('Reload openGym')).toBe('Recarregar Academia Força $& Total')
    expect(t('Powered by {0} (free software)', 'openGym')).toBe('Com tecnologia openGym (software livre)')
    await setBrandTerms({ name: 'Studio Ana', mode: 'personal' })
    expect(t('Trainer panel')).toBe('Painel do personal')
    await setBrandTerms(null)
    expect(t('Reload openGym')).toBe('Recarregar openGym')
    await setLang('en')
  })
  it('contatos', () => {
    expect(fmtPhone('5591999998888')).toBe('(91) 99999-8888')
    expect(fmtPhone('351912345678')).toBe('+351912345678')
    expect(waLink('5591999998888', 'oi')).toBe('https://wa.me/5591999998888?text=oi')
    expect(appNameOf({ name: '  ' })).toBe('openGym')
    expect(iconUrl({ logoV: 3 }, 180)).toBe('/api/brand/icon?size=180&v=3')
    expect(iconUrl({}, 512)).toBe('/icon-512.png')
  })
})
