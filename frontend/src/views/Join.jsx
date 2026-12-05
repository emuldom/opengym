import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { api } from '../lib/api.js'
import { post } from '../lib/trainer.js'
import { t } from '../lib/i18n.js'
import { Button } from '../components/ui.jsx'

// Quem já tem conta abre o link de convite e vincula a conta ao personal.
export default function Join() {
  const nav = useNavigate()
  const { code } = useParams()
  const toast = useUI(s => s.toast)
  const setUser = useStore(s => s.setUser)
  const [info, setInfo] = useState(null)
  useEffect(() => { api('/api/invite/check?code=' + encodeURIComponent(code)).then(setInfo).catch(() => setInfo({ valid: false, reason: 'unknown' })) }, [code])
  const REASON = { expired: t('This invite has expired.'), revoked: t('This invite was revoked.'), used: t('This invite was already used.'), unknown: t('Invite not found.') }
  const accept = async () => {
    try {
      await post('/api/invite/accept', { code })
      setUser((await api('/api/me')).user)
      await useStore.getState().syncAssigned?.()
      toast(t('Welcome! You are now linked to your trainer')); nav('/home', { replace: true })
    } catch (e) { toast(e.message) }
  }
  return <div className="narrow" style={{ textAlign: 'center', paddingTop: 'calc(20vh / var(--tz,1))', paddingBottom: 110 }}>
    {!info ? <div className="muted">{t('Loading…')}</div> : info.valid
      ? <>
        <h2>{info.kind === 'trainer' ? t('Trainer invite') : t('Invite from {0}', info.trainerName || '')}</h2>
        <div className="muted" style={{ margin: '8px 0 18px' }}>{info.kind === 'trainer' ? t('Your account becomes a trainer account.') : t('Your trainer will be able to send you workout plans and see your workouts.')}</div>
        {info.kind !== 'trainer' && <div className="card small" style={{ margin: '0 0 18px', textAlign: 'left' }}>{t('Your trainer will see your workouts, the weights you lift and how often you train. You can leave at any time.')}</div>}
        <Button variant="primary" onClick={accept}>{t('Accept invite')}</Button>
      </>
      : <div className="muted">{REASON[info.reason] || REASON.unknown}</div>}
    <div style={{ height: 12 }} />
    <Button variant="ghost" className="dim" onClick={() => nav('/home', { replace: true })}>{t('Not now')}</Button>
  </div>
}
