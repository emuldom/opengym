/* Rotas do modo personal trainer. Recebem db/saveDb/readState de server.js (mesmo padrão do
   coach/routes.js). TODA autorização é feita aqui: o corpo da requisição nunca diz quem é o
   personal — vem da sessão — e todo id de aluno/ficha é conferido contra o dono. */
import crypto from 'node:crypto';
import {
  isTrainer, isStudent, inviteState, INVITE_ERRORS, findInvite, newInviteCode, canManage,
  applyInvite, accountCanRedeem, LIMITS, cleanPlan, summarizeProgress, INVITE_DEFAULT_DAYS, INVITE_MAX_DAYS
} from './model.js';

export function trainerRoutes({ db, saveDb, readState, json, readBody, readSession }) {
  db.plans = db.plans || [];
  db.assignments = db.assignments || [];

  const query = req => new URL(req.url, 'http://x').searchParams;
  const userName = id => db.users.find(u => u.id === id)?.name || null;

  // Resolve a sessão e exige papel de personal. 401 sem sessão, 403 sem papel.
  function requireTrainer(req, res) {
    const user = readSession(req);
    if (!user) { json(res, 401, { error: 'not signed in' }); return null; }
    if (!isTrainer(user)) { json(res, 403, { error: 'trainer account required' }); return null; }
    return user;
  }
  // Aluno do próprio personal, ou 404 (404, não 403: não revela que o id existe em outra conta).
  function ownStudent(trainer, id, res) {
    const s = db.users.find(u => u.id === String(id || ''));
    if (!canManage(trainer, s)) { json(res, 404, { error: 'no such student' }); return null; }
    return s;
  }
  function ownPlan(trainer, id, res) {
    const p = db.plans.find(x => x.id === String(id || '') && x.trainerId === trainer.id);
    if (!p) { json(res, 404, { error: 'no such plan' }); return null; }
    return p;
  }
  const planView = (p, extra = {}) => ({
    id: p.id, name: p.name, note: p.note || '', days: p.days, archived: !!p.archived,
    version: p.version, created: p.created, updated: p.updated, ...extra
  });

  return {
    /* ---- convite: consulta pública + resgate por quem já tem conta ---- */
    // Público (a tela de cadastro usa para mostrar "convite de <personal>"). Devolve só o estado
    // e o nome de quem convida — nunca ids.
    'GET /api/invite/check': async (req, res) => {
      const inv = findInvite(db, query(req).get('code'));
      const st = inviteState(inv);
      if (st !== 'ok') return json(res, 200, { valid: false, reason: st });
      json(res, 200, { valid: true, kind: inv.kind || null, trainerName: inv.kind === 'student' ? userName(inv.trainerId) : null, expires: inv.expires || null });
    },

    'POST /api/invite/accept': async (req, res) => {
      const user = readSession(req);
      if (!user) return json(res, 401, { error: 'not signed in' });
      const body = await readBody(req);
      const inv = findInvite(db, body.code);
      const st = inviteState(inv);
      if (st !== 'ok') return json(res, 403, { error: INVITE_ERRORS[st] });
      const bad = accountCanRedeem(user, inv);
      if (bad) return json(res, 400, { error: bad });
      applyInvite(db, inv, user);
      saveDb();
      json(res, 200, { ok: true, role: user.role, trainerName: userName(user.trainerId) });
    },

    /* ---- personal: alunos e convites ---- */
    'GET /api/trainer/students': async (req, res) => {
      const t = requireTrainer(req, res); if (!t) return;
      const students = db.users.filter(u => canManage(t, u)).map(u => {
        let p = { lastWorkout: null, frequency: { workouts: 0, daysTrained: 0 } };
        try { p = summarizeProgress(readState(u.id) || {}); } catch (e) { /* estado ilegível: o aluno aparece sem números */ }
        return {
          id: u.id, name: u.name, joined: u.created || null, lastWorkout: p.lastWorkout,
          workouts30: p.frequency.workouts, daysTrained30: p.frequency.daysTrained,
          plans: db.assignments.filter(a => a.studentId === u.id && a.trainerId === t.id).length
        };
      });
      json(res, 200, { students });
    },

    'POST /api/trainer/students/remove': async (req, res) => {
      const t = requireTrainer(req, res); if (!t) return;
      const body = await readBody(req);
      const s = ownStudent(t, body.id, res); if (!s) return;
      delete s.trainerId; delete s.role; delete s.orgId; s.consentRevokedAt = new Date().toISOString();
      db.assignments = db.assignments.filter(a => a.studentId !== s.id);
      saveDb();
      json(res, 200, { ok: true });
    },

    'GET /api/trainer/invites': async (req, res) => {
      const t = requireTrainer(req, res); if (!t) return;
      const invites = db.invites.filter(i => i.kind === 'student' && i.trainerId === t.id).map(i => ({
        code: i.code, note: i.note || '', created: i.created, expires: i.expires, state: inviteState(i),
        usedByName: i.usedBy ? userName(i.usedBy) : null, usedAt: i.usedAt || null
      })).reverse();
      json(res, 200, { invites });
    },

    'POST /api/trainer/invites/new': async (req, res) => {
      const t = requireTrainer(req, res); if (!t) return;
      const body = await readBody(req);
      if (db.invites.filter(i => i.kind === 'student' && i.trainerId === t.id && inviteState(i) === 'ok').length >= LIMITS.openInvites)
        return json(res, 400, { error: 'too many open invites — revoke some first' });
      const days = Math.min(INVITE_MAX_DAYS, Math.max(1, Math.round(+body.days) || INVITE_DEFAULT_DAYS));
      const invite = {
        code: newInviteCode(db), kind: 'student', trainerId: t.id, orgId: t.orgId || null,
        note: String(body.note || '').trim().slice(0, 60), createdBy: t.id,
        created: new Date().toISOString(), expires: new Date(Date.now() + days * 86400000).toISOString()
      };
      db.invites.push(invite);
      saveDb();
      json(res, 200, { invite: { code: invite.code, note: invite.note, created: invite.created, expires: invite.expires, state: 'ok' } });
    },

    // Revogar não apaga (o histórico fica); só vale para convite do próprio personal e ainda não usado.
    'POST /api/trainer/invites/revoke': async (req, res) => {
      const t = requireTrainer(req, res); if (!t) return;
      const body = await readBody(req);
      const inv = findInvite(db, body.code);
      if (!inv || inv.kind !== 'student' || inv.trainerId !== t.id) return json(res, 404, { error: 'no such code' });
      if (inv.usedBy) return json(res, 400, { error: 'already used — cannot revoke' });
      inv.revoked = true; inv.revokedAt = new Date().toISOString();
      saveDb();
      json(res, 200, { ok: true });
    },

    /* ---- personal: fichas ---- */
    'GET /api/trainer/plans': async (req, res) => {
      const t = requireTrainer(req, res); if (!t) return;
      const plans = db.plans.filter(p => p.trainerId === t.id).map(p => planView(p, {
        students: db.assignments.filter(a => a.planId === p.id).map(a => a.studentId)
      }));
      json(res, 200, { plans });
    },

    // Cria (sem id) ou edita (com id). Editar sobe `version`; o app do aluno atualiza a rotina.
    'POST /api/trainer/plans/save': async (req, res) => {
      const t = requireTrainer(req, res); if (!t) return;
      const body = await readBody(req);
      const { plan: clean, error } = cleanPlan(body);
      if (error) return json(res, 400, { error });
      const now = new Date().toISOString();
      let p;
      if (body.id) {
        p = ownPlan(t, body.id, res); if (!p) return;
        Object.assign(p, clean, { version: p.version + 1, updated: now });
      } else {
        if (db.plans.filter(x => x.trainerId === t.id && !x.archived).length >= LIMITS.plans)
          return json(res, 400, { error: 'too many active plans — archive some first' });
        p = { id: crypto.randomBytes(8).toString('base64url'), trainerId: t.id, orgId: t.orgId || null, ...clean, archived: false, version: 1, created: now, updated: now };
        db.plans.push(p);
      }
      saveDb();
      json(res, 200, { plan: planView(p) });
    },

    'POST /api/trainer/plans/archive': async (req, res) => {
      const t = requireTrainer(req, res); if (!t) return;
      const body = await readBody(req);
      const p = ownPlan(t, body.id, res); if (!p) return;
      p.archived = body.archived !== false; p.updated = new Date().toISOString();
      saveDb();
      json(res, 200, { ok: true, archived: p.archived });
    },

    // Atribui a um ou vários alunos. Tudo-ou-nada: um id que não é aluno seu derruba o pedido.
    'POST /api/trainer/plans/assign': async (req, res) => {
      const t = requireTrainer(req, res); if (!t) return;
      const body = await readBody(req);
      const p = ownPlan(t, body.id, res); if (!p) return;
      if (p.archived) return json(res, 400, { error: 'plan is archived' });
      const ids = [...new Set(Array.isArray(body.studentIds) ? body.studentIds.map(String) : [])];
      if (!ids.length) return json(res, 400, { error: 'studentIds required' });
      const students = [];
      for (const id of ids) { const s = ownStudent(t, id, res); if (!s) return; students.push(s); }
      const fresh = students.filter(s => !db.assignments.some(a => a.planId === p.id && a.studentId === s.id));
      if (db.assignments.filter(a => a.planId === p.id).length + fresh.length > LIMITS.assignmentsPerPlan)
        return json(res, 400, { error: 'too many students on this plan' });
      if (fresh.some(s => db.assignments.filter(a => a.studentId === s.id).length >= LIMITS.assignmentsPerStudent))
        return json(res, 400, { error: 'a student has too many plans' });
      const now = new Date().toISOString();
      for (const s of students) {
        if (!db.assignments.some(a => a.planId === p.id && a.studentId === s.id))
          db.assignments.push({ id: crypto.randomBytes(8).toString('base64url'), planId: p.id, trainerId: t.id, studentId: s.id, assignedAt: now });
      }
      saveDb();
      json(res, 200, { ok: true, assigned: students.length });
    },

    'POST /api/trainer/plans/unassign': async (req, res) => {
      const t = requireTrainer(req, res); if (!t) return;
      const body = await readBody(req);
      const p = ownPlan(t, body.id, res); if (!p) return;
      db.assignments = db.assignments.filter(a => !(a.planId === p.id && a.studentId === String(body.studentId || '')));
      saveDb();
      json(res, 200, { ok: true });
    },

    /* ---- personal: acompanhamento ---- */
    'GET /api/trainer/student': async (req, res) => {
      const t = requireTrainer(req, res); if (!t) return;
      const s = ownStudent(t, query(req).get('id'), res); if (!s) return;
      const planIds = db.assignments.filter(a => a.studentId === s.id && a.trainerId === t.id).map(a => a.planId);
      let progress;
      try { progress = summarizeProgress(readState(s.id) || {}); } catch (e) { progress = summarizeProgress({}); }
      json(res, 200, {
        student: { id: s.id, name: s.name, joined: s.created || null },
        plans: db.plans.filter(p => planIds.includes(p.id)).map(p => ({ id: p.id, name: p.name, archived: !!p.archived })),
        progress
      });
    },

    /* ---- aluno ---- */
    // Só as fichas atribuídas a quem está logado, ativas, do personal atual dele.
    'GET /api/student/plans': async (req, res) => {
      const u = readSession(req);
      if (!u) return json(res, 401, { error: 'not signed in' });
      if (!isStudent(u) || !u.trainerId) return json(res, 200, { trainer: null, plans: [] });
      const mine = db.assignments.filter(a => a.studentId === u.id && a.trainerId === u.trainerId);
      const plans = mine.map(a => db.plans.find(p => p.id === a.planId && p.trainerId === u.trainerId && !p.archived))
        .filter(Boolean).map(p => ({ id: p.id, name: p.name, note: p.note || '', days: p.days, version: p.version, updated: p.updated }));
      json(res, 200, { trainer: { name: userName(u.trainerId) }, plans });
    },

    'POST /api/student/leave': async (req, res) => {
      const u = readSession(req);
      if (!u) return json(res, 401, { error: 'not signed in' });
      if (!isStudent(u)) return json(res, 400, { error: 'not a student' });
      delete u.trainerId; delete u.role; delete u.orgId; u.consentRevokedAt = new Date().toISOString();
      db.assignments = db.assignments.filter(a => a.studentId !== u.id);
      saveDb();
      json(res, 200, { ok: true });
    }
  };
}
