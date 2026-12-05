import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { api } from '../lib/api.js'
import { post, isTrainer } from '../lib/trainer.js'
import { exOr } from '../lib/exercises.js'
import { fmtDate, fmtNum, fmtVol } from '../lib/format.js'
import { t, plural } from '../lib/i18n.js'
import { confirmSheet } from '../sheets.jsx'
import Icon from '../components/Icon.jsx'
import { Button } from '../components/ui.jsx'

// Acompanhamento de um aluno: últimos 30 dias (treinos, cargas, frequência).
export default function TrainerStudent() {
  const nav = useNavigate()
  const { id } = useParams()
  const user = useStore(s => s.user)
  const toast = useUI(s => s.toast)
  const [d, setD] = useState(null)
  useEffect(() => { api('/api/trainer/student?id=' + encodeURIComponent(id)).then(setD).catch(e => { toast(e.message); nav('/trainer', { replace: true }) }) }, [id])
  if (!isTrainer(user)) { setTimeout(() => nav('/home', { replace: true }), 0); return null }
  if (!d) return <div className="narrow"><div className="muted small">{t('Loading…')}</div></div>
  const { student, plans, progress: p } = d
  const remove = () => post('/api/trainer/students/remove', { id }).then(() => { toast(t('Student removed')); nav('/trainer') }).catch(e => toast(e.message))
  const best = Object.entries(p.best).sort((a, b) => b[1].w - a[1].w).slice(0, 10)
  const maxWeek = Math.max(1, ...p.frequency.perWeek)
  return <div className="narrow">
    <div className="hdr">
      <button className="iconbtn" onClick={() => nav('/trainer')} aria-label={t('Trainer panel')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, margin: '0 12px' }}><h1 className="capitalize">{student.name}</h1><div className="sub">{t('Last 30 days')}</div></div>
    </div>
    <div className="tiles" style={{ textAlign: 'left' }}>
      <div className="tile"><div className="l">{t('Workouts')}</div><div className="v">{p.frequency.workouts}</div></div>
      <div className="tile"><div className="l">{t('Days trained')}</div><div className="v">{p.frequency.daysTrained}/30</div></div>
      <div className="tile"><div className="l">{t('Last workout')}</div><div className="v" style={{ fontSize: '.95rem' }}>{p.lastWorkout ? fmtDate(p.lastWorkout) : '—'}</div></div>
    </div>
    <h4 className="sec">{t('Frequency per week')}</h4>
    <div className="card row" style={{ gap: 10, alignItems: 'flex-end', height: 90 }}>
      {p.frequency.perWeek.map((n, i) => <div key={i} style={{ flex: 1, textAlign: 'center' }}>
        <div style={{ height: 8 + 50 * n / maxWeek, background: n ? 'var(--acc)' : 'var(--sep)', borderRadius: 6 }} />
        <div className="dim small">{n}</div></div>)}
    </div>
    <h4 className="sec">{t('Plans sent')}</h4>
    {plans.length ? <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{plans.map(x => <span key={x.id} className="tag acc">{x.name}</span>)}</div> : <div className="dim small">{t('No plan sent yet.')}</div>}
    <h4 className="sec">{t('Top loads')}</h4>
    {best.length ? <div className="list">{best.map(([exId, b]) => <div key={exId} className="item">
      <div className="grow"><div className="tt capitalize">{exOr(exId).n}</div><div className="ss">{fmtDate(b.d)}</div></div>
      <span className="small muted">{fmtVol(b.w, p.unit)}</span></div>)}</div> : <div className="dim small">{t('No loads logged.')}</div>}
    <h4 className="sec">{t('Workouts')}</h4>
    {p.workouts.length ? <div className="list">{p.workouts.map(w => <div key={w.id} style={{ borderBottom: '1px solid var(--sep)', padding: '9px 2px' }}>
      <div className="row between"><div className="small" style={{ fontWeight: 600 }}>{w.name}</div><span className="small muted">{fmtVol(w.vol, p.unit)}</span></div>
      <div className="dim" style={{ fontSize: '.72rem' }}>{fmtDate(w.d, true)}{w.durMin != null ? ' · ' + w.durMin + ' min' : ''} · {plural(w.sets, '{0} set', '{0} sets')}</div>
      {w.entries.map((e, i) => <div key={i} className="small" style={{ marginTop: 3 }}><span className="capitalize">{exOr(e.id).n}</span>: <span className="muted">{e.sets.map(s => fmtNum(s.w) + '×' + s.r).join(' · ')}</span></div>)}
    </div>)}</div> : <div className="empty small">{t('No workouts in the last 30 days.')}</div>}
    <div style={{ height: 18 }} />
    <Button variant="danger" onClick={() => confirmSheet({ title: t('Remove student?'), message: t('They keep their own data but lose the plans you sent.'), confirmText: t('Remove'), danger: true, onConfirm: remove })}>{t('Remove student')}</Button>
  </div>
}
