// Configurações → Seu negócio (só o admin, que é o dono do app). A flag "Tipo do app" decide se é
// o app de um personal ou de uma academia: muda o vocabulário (personal x professor), o convite
// e o que o formulário pede (CREF do personal x endereço e horário da academia).
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { api } from '../lib/api.js'
import { t } from '../lib/i18n.js'
import { ACCENTS } from '../lib/format.js'
import { iconUrl, logoToIcons, appNameOf, fmtPhone } from '../lib/brand.js'
import Icon from '../components/Icon.jsx'
import { Section, Row, Segmented, Switch, Button, TextField, TextArea } from '../components/ui.jsx'

const forForm = x => ({ ...x, whatsapp: x.whatsapp ? fmtPhone(x.whatsapp) : '', instagram: x.instagram ? '@' + x.instagram : '' })
const EMPTY = { mode: 'personal', name: '', owner: '', tagline: '', cref: '', whatsapp: '', email: '', instagram: '', site: '', address: '', city: '', hours: '', welcome: '', accent: 'lime', allowGuest: false, logoV: 0 }

function Field({ label, hint, children }) {
  return <label className="brand-field">
    <span className="brand-label">{label}</span>
    {children}
    {hint && <span className="dim small brand-hint">{hint}</span>}
  </label>
}

export default function BrandEdit() {
  const nav = useNavigate()
  const toast = useUI(s => s.toast)
  const saved = useStore(s => s.config?.brand)
  const setBrand = useStore(s => s.setBrand)
  const [b, setB] = useState(() => forForm({ ...EMPTY, ...(saved || {}) }))
  const [logo, setLogo] = useState(null)          // { icon512, icon180 } novo, ainda não salvo
  const [removeLogo, setRemoveLogo] = useState(false)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef(null)
  const set = (k, v) => setB(x => ({ ...x, [k]: v }))
  const academia = b.mode === 'academia'

  const pick = async ev => {
    const f = ev.target.files[0]; ev.target.value = ''
    if (!f) return
    try { setLogo(await logoToIcons(f)); setRemoveLogo(false) }
    catch (e) { toast(t('Could not read this image — try a PNG or JPG.')) }
  }
  const save = async () => {
    setBusy(true)
    try {
      const body = { ...b, ...(logo ? { logo } : {}), ...(removeLogo ? { removeLogo: true } : {}) }
      const r = await api('/api/admin/brand', { method: 'PUT', body: JSON.stringify(body) })
      setBrand(r.brand); setB(forForm({ ...EMPTY, ...r.brand })); setLogo(null); setRemoveLogo(false)
      toast(t('Business details saved'))
    } catch (e) { toast(e.message) } finally { setBusy(false) }
  }

  const preview = logo ? logo.icon180 : !removeLogo && b.logoV ? iconUrl(b, 180) : null

  return <div className="narrow">
    <div className="hdr">
      <button className="iconbtn" onClick={() => nav('/settings')} aria-label={t('Settings')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginLeft: 10 }}><h1>{t('Your business')}</h1>
        <div className="sub">{t('What your students see: name, logo, colour and contacts.')}</div></div>
    </div>

    <Section title={t('App type')} footer={academia
      ? t('Gym: the people who build workouts are called “teacher”. The invite and the screens speak in the gym’s name.')
      : t('Personal trainer: the app is yours. The invite and the screens speak in your name.')}>
      <div className="lrow brand-mode" style={{ paddingTop: 12, paddingBottom: 12 }}>
        <Segmented options={[{ value: 'personal', label: t('Personal trainer') }, { value: 'academia', label: t('Gym') }]}
          value={b.mode} onChange={v => set('mode', v)} />
      </div>
    </Section>

    <Section title={t('Identity')}>
      <div className="brand-form">
        <Field label={academia ? t('Gym name') : t('App name')} hint={t('Shown on the sign-in screen, on the phone’s home screen and in every invite.')}>
          <TextField value={b.name} maxLength={40} placeholder={academia ? 'Academia Força Total' : 'Studio Ana Lima'} onChange={e => set('name', e.target.value)} />
        </Field>
        <Field label={academia ? t('Person in charge') : t('Your name, as students know you')}>
          <TextField value={b.owner} maxLength={60} placeholder={academia ? 'Carlos Souza' : 'Ana Lima'} onChange={e => set('owner', e.target.value)} />
        </Field>
        <Field label={academia ? t('CREF of the technical lead (optional)') : t('CREF (optional)')}>
          <TextField value={b.cref} maxLength={30} placeholder="000000-G/PA" onChange={e => set('cref', e.target.value)} />
        </Field>
        <Field label={t('Sign-in screen phrase (optional)')}>
          <TextField value={b.tagline} maxLength={80} placeholder={academia ? t('Your workout, from the gym to your phone.') : t('Your workout, by your trainer, on your phone.')} onChange={e => set('tagline', e.target.value)} />
        </Field>
      </div>
    </Section>

    <Section title={t('Logo')} footer={t('Square images look best. It becomes the app icon on the phone — students who already installed it may need to add it again to see the new icon.')}>
      <div className="lrow" style={{ gap: 14, paddingTop: 12, paddingBottom: 12 }}>
        <div className="brand-logo-prev">{preview ? <img src={preview} alt="" /> : <Icon name="dumbbell" />}</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button size="sm" icon="upload" onClick={() => fileRef.current.click()}>{preview ? t('Change logo') : t('Upload logo')}</Button>
          {preview && <Button size="sm" variant="ghost" onClick={() => { setLogo(null); setRemoveLogo(true) }}>{t('Remove')}</Button>}
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" style={{ display: 'none' }} onChange={pick} />
      <div className="lrow" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12, paddingTop: 13, paddingBottom: 14 }}>
        <span className="lrow-t">{t('Main colour')}</span>
        <div className="swatches">
          {Object.entries(ACCENTS).map(([k, c]) => (
            <button key={k} className={'swatch' + (b.accent === k ? ' on' : '')} style={{ background: c }} onClick={() => set('accent', k)} aria-label={k} />
          ))}
        </div>
        <span className="dim small">{t('Used by everyone who has not picked their own colour in Settings.')}</span>
      </div>
    </Section>

    <Section title={t('Contacts')} footer={t('Students see these in Settings, with buttons to call you on WhatsApp, open Instagram and so on. Leave blank what you do not want to show.')}>
      <div className="brand-form">
        <Field label="WhatsApp" hint={t('With area code. Brazil is assumed when there is no country code.')}>
          <TextField value={b.whatsapp} inputMode="tel" maxLength={20} placeholder="(91) 99999-8888" onChange={e => set('whatsapp', e.target.value)} />
        </Field>
        <Field label={t('E-mail')}>
          <TextField value={b.email} type="email" maxLength={120} placeholder="contato@exemplo.com.br" onChange={e => set('email', e.target.value)} />
        </Field>
        <Field label="Instagram">
          <TextField value={b.instagram} maxLength={60} placeholder="@seuperfil" onChange={e => set('instagram', e.target.value)} />
        </Field>
        <Field label={t('Website (optional)')}>
          <TextField value={b.site} maxLength={200} placeholder="www.exemplo.com.br" onChange={e => set('site', e.target.value)} />
        </Field>
        {academia && <>
          <Field label={t('Address')}>
            <TextField value={b.address} maxLength={120} placeholder="Av. Exemplo, 123 — Centro" onChange={e => set('address', e.target.value)} />
          </Field>
          <Field label={t('City')}>
            <TextField value={b.city} maxLength={60} placeholder="Belém - PA" onChange={e => set('city', e.target.value)} />
          </Field>
          <Field label={t('Opening hours')}>
            <TextArea value={b.hours} maxLength={160} rows={3} placeholder={'Seg a sex: 6h às 22h\nSáb: 8h às 12h'} onChange={e => set('hours', e.target.value)} />
          </Field>
        </>}
      </div>
    </Section>

    <Section title={t('Students')}>
      <div className="brand-form">
        <Field label={t('Welcome message (optional)')} hint={t('Shown to the student right after joining, and in Settings.')}>
          <TextArea value={b.welcome} maxLength={400} rows={3} placeholder={academia ? t('Welcome to the gym! Any question, talk to your teacher.') : t('Welcome! Any question, message me on WhatsApp.')} onChange={e => set('welcome', e.target.value)} />
        </Field>
      </div>
      <Row icon="person" iconTint="var(--grey)" title={t('Allow use without an account')}
        subtitle={t('Shows “Continue without account” on the sign-in screen. Data stays only on that phone and you do not see it.')}>
        <Switch checked={b.allowGuest} onChange={v => set('allowGuest', v)} />
      </Row>
    </Section>

    <Button variant="primary" onClick={save} disabled={busy}>{busy ? t('Saving…') : t('Save')}</Button>
    <div className="dim small" style={{ textAlign: 'center', marginTop: 14 }}>{t('Preview: “{0}”', appNameOf(b))}</div>
  </div>
}
