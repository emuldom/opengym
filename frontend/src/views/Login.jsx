import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { webauthnOK, passkeyLogin, passkeyRegister, api, BIO } from '../lib/api.js'
import { hasData } from '../store/useStore.js'
import { t } from '../lib/i18n.js'
import { DEMO, REPO } from '../lib/demo.js'
import { useState, useRef, useEffect } from 'react'
import { codeFromHash } from '../lib/trainer.js'
import { appNameOf, iconUrl, isAcademia } from '../lib/brand.js'
import Icon from '../components/Icon.jsx'
import { Button } from '../components/ui.jsx'

function RegisterSheet({ close, initialCode = '' }) {
  const { setUser, pushState, pullState } = useStore()
  const [name, setName] = useState('')
  const [code, setCode] = useState(initialCode)
  const [inviteOnly, setInviteOnly] = useState(false)
  const ref = useRef(null)
  useEffect(() => { setTimeout(() => ref.current?.focus(), 250) }, [])
  const [trainerName, setTrainerName] = useState('')
  useEffect(() => { api('/api/config').then(c => setInviteOnly(!!c.invite_only)).catch(() => {}) }, [])
  useEffect(() => { if (initialCode) api('/api/invite/check?code=' + encodeURIComponent(initialCode)).then(r => setTrainerName(r.valid ? (r.trainerName || t('your trainer')) : '')).catch(() => {}) }, [])
  const go = async () => {
    const n = name.trim()
    if (!n) { useUI.getState().toast(t('Enter a name')); return }
    if ((inviteOnly) && !code.trim()) { useUI.getState().toast(t('An invite code is required')); return }
    try {
      const u = await passkeyRegister(n, code.trim())
      setUser(u); close()
      if (hasData(useStore.getState().S)) { await pushState(); useUI.getState().toast(t('Profile created — data from this device moved into it')) }
      else { await pullState(); useUI.getState().toast(trainerName ? t('Welcome, {0}! You are now linked to your trainer', u.name) : t('Welcome, {0}', u.name)) }
      // The invite was just consumed by this very sign-up: leave the #/join link (which would now
      // read "already used") and land on Home.
      if (/^#\/join\//.test(location.hash)) location.replace(location.pathname + location.search + '#/home')
    } catch (e) { if (e.name !== 'NotAllowedError' && e.name !== 'AbortError') useUI.getState().toast(e.message || t('Registration failed')) }
  }
  return <>
    <h3>{t('Create your profile')}</h3>
    <div className="muted small" style={{ marginBottom: 14 }}>{t('Pick a name, then confirm with {0}. The passkey is saved in your device — no password needed.', t(BIO))}</div>
    <input ref={ref} className="input" placeholder={t('Your name')} maxLength={40} value={name} onChange={e => setName(e.target.value)} />
    {trainerName && <div className="card small" style={{ margin: '10px 0' }}>{t('Invite from {0}', trainerName)}<div className="dim" style={{ marginTop: 4 }}>{t('Your trainer will see your workouts, the weights you lift and how often you train. You can leave at any time.')}</div></div>}
    {(inviteOnly || initialCode) && <>
      <div style={{ height: 10 }} />
      <input className="input" placeholder={t('Invite code')} maxLength={40} value={code}
        onChange={e => setCode(e.target.value.toUpperCase())} style={{ letterSpacing: '.05em', fontWeight: 600, textAlign: 'center', paddingLeft: 8, paddingRight: 8, fontSize: 15 }} />
      <div className="dim small" style={{ marginTop: 6 }}>{t('This app is invite-only — enter the code you were given.')}</div>
    </>}
    <div style={{ height: 12 }} />
    <Button variant="primary" onClick={go}>{t('Create passkey')}</Button>
  </>
}

export default function Login() {
  const { setUser, pullState, setGuest } = useStore()
  const brand = useStore(s => s.config?.brand)
  const inviteCode = codeFromHash()
  // Link de convite (#/join/CODE) aberto por quem ainda não tem conta: já abre o cadastro.
  useEffect(() => { if (inviteCode && webauthnOK()) useUI.getState().openSheet(close => <RegisterSheet close={close} initialCode={inviteCode} />) }, [])
  const signIn = async () => {
    try { const u = await passkeyLogin(); setUser(u); await pullState(); useUI.getState().toast(t('Welcome back, {0}', u.name)) }
    catch (e) { if (e.name !== 'NotAllowedError' && e.name !== 'AbortError') useUI.getState().toast(e.message || t('Sign-in failed')) }
  }
  const head = <>
    {brand?.logoV ? <div className="brand-logo-login"><img src={iconUrl(brand, 512)} alt="" /></div>
      : <div style={{ fontSize: 54, display: 'flex', justifyContent: 'center', color: 'var(--acc)' }}><Icon name="dumbbell" /></div>}
    <h1 style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-.028em', margin: '10px 0 4px', overflowWrap: 'anywhere' }}>{DEMO ? 'openGym' : appNameOf(brand)}</h1>
    {!DEMO && brand?.owner && <div className="dim small" style={{ marginBottom: 4 }}>{[brand.owner, brand.cref && 'CREF ' + brand.cref].filter(Boolean).join(' · ')}</div>}
  </>
  const wrap = { display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: 'calc(78vh / var(--tz,1))', textAlign: 'center' }

  // Demo build: no backend to sign in against — the only way in is the local guest profile.
  if (DEMO) return (
    <div className="narrow" style={wrap}>
      {head}
      <div className="muted" style={{ marginBottom: 30 }}>{t('Live demo — everything stays in this browser.')}</div>
      <Button variant="primary" icon="sparkles" onClick={() => setGuest(true)}>{t('Start the demo')}</Button>
      <div className="card small muted" style={{ textAlign: 'left', marginTop: 16 }}>
        {t('This demo runs entirely in your browser on example data — nothing is sent anywhere. Passkey sign-in and sync across your devices come with the openGym server, which you get by self-hosting it.')}
      </div>
      <div className="dim small" style={{ marginTop: 22, lineHeight: 1.6 }}>
        <a href={REPO} target="_blank" rel="noopener">{t('Self-host it in a minute →')}</a>
      </div>
    </div>
  )

  return (
    <div className="narrow" style={wrap}>
      {head}
      <div className="muted" style={{ marginBottom: 34 }}>{brand?.tagline || (isAcademia(brand) ? t('Your workout, from the gym to your phone.') : t('Your workouts. Your weights. Your profile.'))}</div>
      {webauthnOK() ? <>
        <Button variant="primary" icon="person" onClick={signIn}>{t('Sign in with passkey')}</Button>
        <div style={{ height: 10 }} />
        <Button icon="sparkles" onClick={() => useUI.getState().openSheet(close => <RegisterSheet close={close} />)}>{t('Create new profile')}</Button>
        <div style={{ height: 10 }} />
      </> : <div className="card small muted" style={{ textAlign: 'left' }}>{t("This browser doesn't support passkeys — you can still use openGym locally on this device.")}</div>}
      {/* No app vendido o acesso é por convite: usar sem conta só se o dono permitir. Sem passkey,
          é a única saída, então continua aparecendo. */}
      {(brand?.allowGuest || !brand?.name || !webauthnOK()) && <Button variant="ghost" className="dim" onClick={() => setGuest(true)}>{t('Continue without account')}</Button>}
      <div className="dim small" style={{ marginTop: 26, lineHeight: 1.5 }}>{t('Passkeys use {0} — no passwords.', t(BIO))}<br />{t('Each profile keeps its own plan, workouts & body weight.')}</div>
      {brand?.name && <div className="dim small" style={{ marginTop: 18, opacity: .7 }}>{t('Powered by {0} (free software)', 'openGym')}</div>}
    </div>
  )
}
