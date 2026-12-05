import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { api } from '../lib/api.js'
import { post, isTrainer, joinLink } from '../lib/trainer.js'
import { fmtDate } from '../lib/format.js'
import { t, plural } from '../lib/i18n.js'
import { confirmSheet } from '../sheets.jsx'
import Icon from '../components/Icon.jsx'
import InviteShare from '../components/InviteShare.jsx'
import { Button, Segmented } from '../components/ui.jsx'

// Painel do personal. Só é montado para user.role === 'trainer'; o servidor confere de novo
// em cada rota, então esconder a tela aqui é conveniência, não segurança.

const stLabel = s => ({ ok: t('Active'), used: t('Used'), revoked: t('Revoked'), expired: t('Expired') })[s] || s

function InviteSheet({ close, onDone }) {
  const toast = useUI(s => s.toast)
  const me = useStore(s => s.user)
  const [note, setNote] = useState('')
  const [days, setDays] = useState('7')
  const [inv, setInv] = useState(null)
  const make = () => post('/api/trainer/invites/new', { note, days: +days }).then(r => { setInv(r.invite); onDone() }).catch(e => toast(e.message))
  const copy = txt => { navigator.clipboard?.writeText(txt).then(() => toast(t('Copied')), () => {}) }
  if (inv) {
    const link = joinLink(inv.code)
    return <>
      <h3>{t('Invite ready')}</h3>
      <div className="muted small" style={{ margin: '6px 0 12px' }}>{t('Single use. Valid until {0}.', fmtDate(inv.expires.slice(0, 10)).replace(/\.$/, ''))}</div>
      <div className="card invite-code">{inv.code}</div>
      <div className="dim small" style={{ wordBreak: 'break-all', margin: '8px 0 12px' }}>{link}</div>
      <Button variant="primary" icon="upload" onClick={() => copy(link)}>{t('Copy link')}</Button>
      <div style={{ height: 8 }} />
      <Button onClick={() => copy(inv.code)}>{t('Copy code')}</Button>
      <InviteShare who={me?.name} invite={inv} />
      <div style={{ height: 8 }} />
      <Button variant="ghost" className="dim" onClick={close}>{t('Close')}</Button>
    </>
  }
  return <>
    <h3>{t('Invite a student')}</h3>
    <div className="muted small" style={{ margin: '6px 0 12px' }}>{t('Generates a link and a code that work once. The student creates their profile and is linked to you.')}</div>
    <input className="input" placeholder={t('Student name (optional)')} maxLength={60} value={note} onChange={e => setNote(e.target.value)} />
    <div style={{ height: 10 }} />
    <Segmented value={days} onChange={setDays} options={[{ value: '1', label: t('1 day') }, { value: '7', label: t('7 days') }, { value: '30', label: t('30 days') }]} />
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={make}>{t('Generate invite')}</Button>
  </>
}

function Students({ nav }) {
  const toast = useUI(s => s.toast)
  const openSheet = useUI(s => s.openSheet)
  const [students, setStudents] = useState(null)
  const [invites, setInvites] = useState([])
  const load = () => {
    api('/api/trainer/students').then(r => setStudents(r.students)).catch(e => toast(e.message))
    api('/api/trainer/invites').then(r => setInvites(r.invites)).catch(() => {})
  }
  useEffect(load, [])
  const revoke = code => post('/api/trainer/invites/revoke', { code }).then(() => { toast(t('Invite revoked')); load() }).catch(e => toast(e.message))
  return <>
    <div className="row between" style={{ margin: '4px 0 10px' }}>
      <h4 className="sec" style={{ margin: 0 }}>{t('Students')}</h4>
      <Button size="sm" variant="tinted" icon="plus" onClick={() => openSheet(close => <InviteSheet close={close} onDone={load} />)}>{t('Invite')}</Button>
    </div>
    {students === null ? <div className="muted small">{t('Loading…')}</div> : students.length ? <div className="list">
      {students.map(s => <div key={s.id} className="item" onClick={() => nav('/trainer/student/' + s.id)}>
        <span className="lrow-i"><Icon name="person" /></span>
        <div className="grow"><div className="tt capitalize">{s.name}</div>
          <div className="ss">{plural(s.workouts30, '{0} workout in 30 days', '{0} workouts in 30 days')} · {s.lastWorkout ? t('last: {0}', fmtDate(s.lastWorkout)) : t('no workouts yet')}</div></div>
        <Icon name="chevronRight" className="chev" /></div>)}
    </div> : <div className="empty"><div className="ico"><Icon name="person" /></div>{t('No students yet.')}<br />{t('Invite your first student with a link.')}</div>}
    {invites.length > 0 && <>
      <h4 className="sec">{t('Invites')}</h4>
      <div className="list">{invites.slice(0, 20).map(i => <div key={i.code} className="item">
        <div className="grow"><div className="tt" style={{ letterSpacing: '.08em' }}>{i.code}</div>
          <div className="ss">{i.usedByName ? t('Used by {0}', i.usedByName) : i.note || t('Valid until {0}', fmtDate(i.expires.slice(0, 10)))}</div></div>
        <span className={'tag' + (i.state === 'ok' ? ' acc' : '')}>{stLabel(i.state)}</span>
        {i.state === 'ok' && <button className="iconbtn" aria-label={t('Revoke')} onClick={() => confirmSheet({ title: t('Revoke invite?'), message: t('The link and code stop working.'), confirmText: t('Revoke'), danger: true, onConfirm: () => revoke(i.code) })}><Icon name="xmark" /></button>}
      </div>)}</div>
    </>}
  </>
}

function Plans({ nav }) {
  const toast = useUI(s => s.toast)
  const [plans, setPlans] = useState(null)
  const [archived, setArchived] = useState(false)
  const load = () => api('/api/trainer/plans').then(r => setPlans(r.plans)).catch(e => toast(e.message))
  useEffect(() => { load() }, [])
  const shown = (plans || []).filter(p => !!p.archived === archived)
  return <>
    <div className="row between" style={{ margin: '4px 0 10px' }}>
      <h4 className="sec" style={{ margin: 0 }}>{t('Workout plans')}</h4>
      <Button size="sm" variant="tinted" icon="plus" onClick={() => nav('/trainer/plan/new')}>{t('New')}</Button>
    </div>
    <div style={{ marginBottom: 10 }}>
      <Segmented value={archived ? 'a' : 'n'} onChange={v => setArchived(v === 'a')} options={[{ value: 'n', label: t('Active') }, { value: 'a', label: t('Archived') }]} />
    </div>
    {plans === null ? <div className="muted small">{t('Loading…')}</div> : shown.length ? <div className="list">
      {shown.map(p => <div key={p.id} className="item" onClick={() => nav('/trainer/plan/' + p.id)}>
        <span className="lrow-i"><Icon name="clipboard" /></span>
        <div className="grow"><div className="tt">{p.name}</div>
          <div className="ss">{p.days.map(d => d.name).join(' · ')} · {t('{0} students', p.students.length)}</div></div>
        <Icon name="chevronRight" className="chev" /></div>)}
    </div> : <div className="empty"><div className="ico"><Icon name="clipboard" /></div>{archived ? t('No archived plans.') : t('No plans yet — create the first one.')}</div>}
  </>
}

export default function Trainer() {
  const nav = useNavigate()
  const user = useStore(s => s.user)
  const [tab, setTab] = useState('students')
  if (!isTrainer(user)) { setTimeout(() => nav('/home', { replace: true }), 0); return null }
  return <div className="narrow">
    <div className="hdr">
      <button className="iconbtn" onClick={() => nav('/home')} aria-label={t('Home')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, margin: '0 12px' }}><h1>{t('Trainer panel')}</h1><div className="sub">{user.name}</div></div>
    </div>
    <div style={{ marginBottom: 14 }}>
      <Segmented value={tab} onChange={setTab} options={[{ value: 'students', label: t('Students') }, { value: 'plans', label: t('Plans') }]} />
    </div>
    {tab === 'students' ? <Students nav={nav} /> : <Plans nav={nav} />}
  </div>
}
