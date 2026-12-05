import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { api } from '../lib/api.js'
import { post, isTrainer } from '../lib/trainer.js'
import { exOr } from '../lib/exercises.js'
import { exLine } from '../lib/history.js'
import { t } from '../lib/i18n.js'
import { Thumb } from '../components/Media.jsx'
import { exercisePicker, exConfigSheet, confirmSheet } from '../sheets.jsx'
import Icon from '../components/Icon.jsx'
import { Button } from '../components/ui.jsx'

const letter = i => String.fromCharCode(65 + i)

function AssignSheet({ planId, current, close, onDone }) {
  const toast = useUI(s => s.toast)
  const [students, setStudents] = useState(null)
  const [sel, setSel] = useState(new Set())
  useEffect(() => { api('/api/trainer/students').then(r => setStudents(r.students)).catch(e => toast(e.message)) }, [])
  const flip = id => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const go = () => post('/api/trainer/plans/assign', { id: planId, studentIds: [...sel] })
    .then(r => { toast(t('Sent to {0} student(s)', r.assigned)); close(); onDone() }).catch(e => toast(e.message))
  return <>
    <h3>{t('Send to students')}</h3>
    {students === null ? <div className="muted small">{t('Loading…')}</div> : students.length ? <div className="list" style={{ margin: '10px 0' }}>
      {students.map(s => <label key={s.id} className="item" style={{ cursor: 'pointer' }}>
        <input type="checkbox" checked={sel.has(s.id)} onChange={() => flip(s.id)} style={{ marginRight: 6 }} />
        <div className="grow"><div className="tt capitalize">{s.name}</div></div>
        {current.includes(s.id) && <span className="tag">{t('Already has it')}</span>}
      </label>)}
    </div> : <div className="empty">{t('No students yet.')}</div>}
    <Button variant="primary" onClick={go} disabled={!sel.size}>{t('Send plan')}</Button>
  </>
}

export default function TrainerPlan() {
  const nav = useNavigate()
  const { id } = useParams()
  const user = useStore(s => s.user)
  const toast = useUI(s => s.toast)
  const openSheet = useUI(s => s.openSheet)
  const isNew = id === 'new'
  const [p, setP] = useState(isNew ? { name: '', note: '', days: [{ name: 'A', items: [] }], archived: false, students: [] } : null)
  const [dirty, setDirty] = useState(false)
  const [students, setStudents] = useState([])
  const load = () => api('/api/trainer/plans').then(r => {
    const f = r.plans.find(x => x.id === id)
    if (!f) { nav('/trainer', { replace: true }); return }
    setP(f); setStudents(f.students); setDirty(false)
  }).catch(e => toast(e.message))
  useEffect(() => { if (!isNew) load() }, [id])
  if (!isTrainer(user)) { setTimeout(() => nav('/home', { replace: true }), 0); return null }
  if (!p) return <div className="narrow"><div className="muted small">{t('Loading…')}</div></div>

  const mut = fn => { setP(x => { const n = JSON.parse(JSON.stringify(x)); fn(n); return n }); setDirty(true) }
  const save = async () => {
    try {
      const { plan } = await post('/api/trainer/plans/save', { id: isNew ? undefined : p.id, name: p.name, note: p.note, days: p.days })
      toast(t('Plan saved'))
      if (isNew) nav('/trainer/plan/' + plan.id, { replace: true }); else { setP({ ...plan, students }); setDirty(false) }
    } catch (e) { toast(e.message) }
  }
  const unit = useStore.getState().S.unit
  const archive = () => post('/api/trainer/plans/archive', { id: p.id, archived: !p.archived }).then(() => { toast(p.archived ? t('Plan restored') : t('Plan archived')); nav('/trainer') }).catch(e => toast(e.message))

  return <div className="narrow">
    <div className="hdr">
      <button className="iconbtn" onClick={() => nav('/trainer')} aria-label={t('Trainer panel')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, margin: '0 12px' }}>
        <input className="input" placeholder={t('Plan name')} value={p.name} maxLength={60} style={{ fontWeight: 600, fontSize: 20 }} onChange={e => mut(n => { n.name = e.target.value })} />
      </div>
    </div>
    <textarea className="input" rows={2} maxLength={400} placeholder={t('Notes for the student (optional)')} value={p.note || ''} onChange={e => mut(n => { n.note = e.target.value })} style={{ marginBottom: 12 }} />

    {p.days.map((d, di) => <div key={di} className="card" style={{ marginBottom: 12 }}>
      <div className="row between" style={{ marginBottom: 8, gap: 8 }}>
        <span className="tag acc">{t('Workout {0}', letter(di))}</span>
        <input className="input" style={{ flex: 1 }} value={d.name} maxLength={40} onChange={e => mut(n => { n.days[di].name = e.target.value })} />
        {p.days.length > 1 && <button className="iconbtn" aria-label={t('Remove workout')} onClick={() => mut(n => { n.days.splice(di, 1) })}><Icon name="trash" /></button>}
      </div>
      <div className="list">{d.items.map((it, ii) => {
        const ex = exOr(it.id)
        return <div key={ii} style={{ borderBottom: '1px solid var(--sep)', paddingBottom: 8, marginBottom: 8 }}>
          <div className="item wrapx" onClick={() => exConfigSheet(ex, it, cfg => mut(n => { n.days[di].items[ii] = { ...n.days[di].items[ii], ...cfg } }), () => mut(n => { n.days[di].items.splice(ii, 1) }))}>
            <Thumb ex={ex} />
            <div className="grow"><div className="tt capitalize">{ex.n}</div><div className="ss">{exLine(it, unit)}{it.restSec != null ? ' · ' + t('rest {0}s', it.restSec) : ''}</div></div>
            <div className="mv" style={{ display: 'flex', gap: 2 }}>
              <button className="iconbtn" aria-label={t('Move up')} onClick={e => { e.stopPropagation(); if (ii) mut(n => { const a = n.days[di].items;[a[ii - 1], a[ii]] = [a[ii], a[ii - 1]] }) }}><Icon name="chevronUp" /></button>
              <button className="iconbtn" aria-label={t('Move down')} onClick={e => { e.stopPropagation(); mut(n => { const a = n.days[di].items; if (ii < a.length - 1) [a[ii + 1], a[ii]] = [a[ii], a[ii + 1]] }) }}><Icon name="chevronDown" /></button>
            </div>
          </div>
          <div className="row" style={{ gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
            <input className="input" type="number" inputMode="numeric" min="0" max="900" style={{ width: 96 }} placeholder={t('Rest (s)')} value={it.restSec ?? ''}
              onChange={e => mut(n => { const v = e.target.value; if (v === '') delete n.days[di].items[ii].restSec; else n.days[di].items[ii].restSec = +v })} />
            <input className="input" style={{ flex: '1 1 140px', minWidth: 0 }} maxLength={200} placeholder={t('Note (e.g. slow lowering)')} value={it.note || ''}
              onChange={e => mut(n => { n.days[di].items[ii].note = e.target.value })} />
          </div>
        </div>
      })}</div>
      <Button variant="tinted" icon="plus" onClick={() => exercisePicker(ex => exConfigSheet(ex, null, cfg => mut(n => { n.days[di].items.push({ id: ex.id, ...cfg, restSec: 90 }) })))}>{t('Add exercise')}</Button>
    </div>)}
    {p.days.length < 7 && <Button icon="plus" onClick={() => mut(n => { n.days.push({ name: letter(n.days.length), items: [] }) })}>{t('Add workout')}</Button>}
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={save} disabled={!dirty && !isNew}>{t('Save plan')}</Button>
    {!isNew && <>
      <div style={{ height: 8 }} />
      <Button icon="person" disabled={dirty || p.archived} onClick={() => openSheet(close => <AssignSheet planId={p.id} current={students} close={close} onDone={load} />)}>{t('Send to students')} ({students.length})</Button>
      {dirty && <div className="dim small" style={{ marginTop: 6 }}>{t('Save the plan before sending it.')}</div>}
      <div style={{ height: 8 }} />
      <Button variant={p.archived ? 'plain' : 'danger'} onClick={() => p.archived ? archive() : confirmSheet({ title: t('Archive plan?'), message: t('Students stop seeing it as active. Their history is kept.'), confirmText: t('Archive'), danger: true, onConfirm: archive })}>{p.archived ? t('Restore plan') : t('Archive plan')}</Button>
    </>}
  </div>
}
