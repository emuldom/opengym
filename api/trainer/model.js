/* Modo personal trainer — regras puras (sem HTTP, sem disco), para poderem ser testadas e
   reaproveitadas pela Fase 3 (academia).

   Modelo (tudo em db.json, ao lado de users/creds/invites):
     user.role      'trainer' | 'student' | undefined (sem papel = uso individual, como sempre foi)
     user.trainerId aluno -> personal (no máximo 1 nesta fase)
     user.orgId     reservado p/ Fase 3 (academia). Hoje sempre null/ausente.
     db.invites[]   { code, kind: 'student'|'trainer'|undefined(legado do admin), trainerId, orgId,
                      created, createdBy, expires, note, revoked, usedBy, usedAt }
     db.plans[]     fichas do personal: { id, trainerId, orgId, name, note, days:[{id,name,items}],
                      archived, version, created, updated }
     db.assignments[] { id, planId, trainerId, studentId, assignedAt }

   Fase 3: uma organização vira db.orgs[] e o personal ganha user.orgId. A única função que decide
   "quem enxerga quem" é canManage() — é lá (e em planVisibleTo) que o dono/professor da academia
   entra, sem mexer nas rotas. */
import crypto from 'node:crypto';

export const ROLES = ['trainer', 'student'];
export const INVITE_DEFAULT_DAYS = 7;
export const INVITE_MAX_DAYS = 30;

/* Três perfis, todos também alunos de si mesmos (registram os próprios treinos):
     admin    = sempre personal ou dono de academia. Vem de ADMIN_UIDS (ou user.admin), nunca do role.
     personal = role 'trainer'. Nem todo personal é admin.
     aluno    = role 'student'.
   O admin vale como personal por DERIVAÇÃO (nada é gravado em user.role): tirar o uid de
   ADMIN_UIDS tira também o painel, a não ser que a conta tenha role 'trainer' próprio.
   ADMIN_UIDS é lido a cada chamada para esta função ser a única fonte da regra. */
const adminUids = () => (process.env.ADMIN_UIDS || '').split(',').map(s => s.trim()).filter(Boolean);
export const isAdminUser = u => !!u && (u.admin === true || adminUids().includes(u.id));
export const isTrainer = u => !!u && (u.role === 'trainer' || isAdminUser(u));
export const isStudent = u => !!u && u.role === 'student' && !isAdminUser(u);
/** Papel mostrado ao usuário: 'admin' | 'trainer' | 'student' | null (sem papel = uso individual). */
export const roleOf = u => (isAdminUser(u) ? 'admin' : u?.role === 'trainer' ? 'trainer' : isStudent(u) ? 'student' : null);

/** Estado de um convite: 'ok' | 'unknown' | 'revoked' | 'used' | 'expired'. */
export function inviteState(inv, now = Date.now()) {
  if (!inv) return 'unknown';
  if (inv.revoked) return 'revoked';
  if (inv.usedBy) return 'used';
  if (inv.expires && Date.parse(inv.expires) <= now) return 'expired';
  return 'ok';
}

export const INVITE_ERRORS = {
  unknown: 'invite code not found',
  revoked: 'this invite was revoked — ask for a new one',
  used: 'this invite was already used — ask for a new one',
  expired: 'this invite has expired — ask for a new one'
};

export const normCode = c => String(c || '').trim().toUpperCase();
export const findInvite = (db, code) => db.invites.find(i => i.code === normCode(code)) || null;

export function newInviteCode(db) {
  let code;
  // 64 bits, mesmo formato dos convites do admin.
  do { code = crypto.randomBytes(8).toString('hex').toUpperCase(); } while (db.invites.some(i => i.code === code));
  return code;
}

/** O personal (ou, na Fase 3, a academia) pode ver/alterar este aluno? */
export function canManage(trainer, student) {
  return isTrainer(trainer) && !!student && student.role === 'student' && student.trainerId === trainer.id;
}

/** Aplica um convite válido a um usuário (novo ou existente). Não valida — chame inviteState antes. */
export function applyInvite(db, inv, user, now = new Date()) {
  const kind = inv.kind || null;
  if (kind === 'student') {
    const trainer = db.users.find(u => u.id === inv.trainerId);
    user.role = 'student';
    user.trainerId = inv.trainerId;
    user.orgId = trainer?.orgId || null;
  } else if (kind === 'trainer') {
    user.role = 'trainer';
    user.orgId = inv.orgId || null;
  }
  user.invitedBy = inv.code;
  if (kind === 'student') user.consentAt = now.toISOString(); // aceite: o personal vê treinos, cargas e frequência
  inv.usedBy = user.id;
  inv.usedAt = now.toISOString();
}

/** Quem pode resgatar um convite já tendo conta. Retorna mensagem de erro ou null. */
export const LIMITS = { plans: 200, openInvites: 500, assignmentsPerPlan: 200, assignmentsPerStudent: 50 };

export function accountCanRedeem(user, inv) {
  if (inv.kind === 'student') {
    if (isAdminUser(user)) return 'an admin account cannot become a student';
    if (isTrainer(user)) return 'a trainer account cannot become a student';
    if (user.trainerId) return 'you already have a trainer — leave them first';
    if (inv.trainerId === user.id) return 'you cannot invite yourself';
  } else if (inv.kind === 'trainer') {
    if (isStudent(user)) return 'a student account cannot become a trainer';
    if (isTrainer(user)) return 'you are already a trainer'; // inclui o admin, que já vale como personal
  } else return 'this code is for new accounts only';
  return null;
}

/* ---------- fichas ---------- */
const int = (v, lo, hi, def) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };
const num = (v, lo, hi, def) => { const n = +v; return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n * 100) / 100)) : def; };
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const rid = () => crypto.randomBytes(6).toString('base64url');

/** Normaliza um item do mesmo formato dos exercícios de rotina do app, + descanso e observação. */
export function cleanItem(raw) {
  const id = str(raw?.id, 40);
  if (!/^[\w-]{1,40}$/.test(id)) return null;
  const out = { id, sets: int(raw.sets, 1, 20, 3) };
  if (raw.min != null || raw.speed != null) {            // cardio
    out.min = int(raw.min, 1, 600, 20); out.speed = num(raw.speed, 0, 60, 8);
  } else if (raw.mode === 'time') {
    out.mode = 'time'; out.sec = int(raw.sec, 1, 3600, 45); out.weight = num(raw.weight, 0, 1000, 0);
  } else {
    out.mode = 'reps'; out.reps = int(raw.reps, 1, 100, 10); out.weight = num(raw.weight, 0, 1000, 0);
  }
  if (raw.restSec != null && raw.restSec !== '') out.restSec = int(raw.restSec, 0, 900, 90);
  const note = str(raw.note, 200); if (note) out.note = note;
  if (raw.sg) out.sg = str(raw.sg, 20);
  return out;
}

/** Valida e normaliza o corpo de uma ficha. Retorna { plan } ou { error }. */
export function cleanPlan(body) {
  const name = str(body?.name, 60);
  if (!name) return { error: 'plan name required' };
  if (!Array.isArray(body.days) || !body.days.length) return { error: 'at least one workout (A, B, C…) is required' };
  if (body.days.length > 7) return { error: 'at most 7 workouts per plan' };
  const days = [];
  for (const d of body.days) {
    const dname = str(d?.name, 40);
    if (!dname) return { error: 'every workout needs a name' };
    if (!Array.isArray(d.items) || !d.items.length) return { error: `workout "${dname}" has no exercises` };
    if (d.items.length > 40) return { error: `workout "${dname}" has too many exercises` };
    const items = [];
    for (const it of d.items) {
      const c = cleanItem(it);
      if (!c) return { error: 'invalid exercise in workout "' + dname + '"' };
      items.push(c);
    }
    days.push({ id: /^[\w-]{1,20}$/.test(String(d.id || '')) ? String(d.id) : rid(), name: dname, items });
  }
  return { plan: { name, note: str(body.note, 400), days } };
}

/* ---------- acompanhamento ---------- */
const ymd = d => d.toISOString().slice(0, 10);

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const arr = v => (Array.isArray(v) ? v : []);
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const txt = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : '');
const clampNum = (v, max) => { const n = +v; return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0; };

/** Resumo de um aluno nos últimos `days` dias a partir do estado dele. Só o que o personal precisa.
    O estado vem do aluno (PUT /api/data aceita qualquer JSON), então NADA aqui é confiável:
    tipos são conferidos, textos cortados e um estado malformado nunca derruba o painel. */
export function summarizeProgress(S, now = new Date(), days = 30) {
  const since = new Date(now.getTime() - (days - 1) * 86400000);
  const from = ymd(since), to = ymd(now);
  const state = isObj(S) ? S : {};
  const all = arr(state.workouts).filter(w => isObj(w) && typeof w.d === 'string' && YMD.test(w.d));
  const ws = all.filter(w => w.d >= from && w.d <= to);
  const workouts = ws.slice().sort((a, b) => (a.d < b.d ? 1 : -1)).map(w => {
    const entries = arr(w.entries).filter(isObj).map(e => {
      const sets = arr(e.sets).filter(s => isObj(s) && s.done);
      return {
        id: txt(e.id, 40),
        sets: sets.map(s => ({ w: clampNum(s.w, 10000), r: clampNum(s.r, 10000) })),
        top: sets.reduce((m, s) => Math.max(m, clampNum(s.w, 10000)), 0)
      };
    }).filter(e => e.id && e.sets.length);
    const start = Number.isFinite(+w.start) ? +w.start : 0, end = Number.isFinite(+w.end) ? +w.end : 0;
    return {
      id: txt(w.id, 40), d: w.d, name: txt(w.name, 80), routineId: txt(w.routineId, 80) || null,
      durMin: end && start ? Math.max(0, Math.round((end - start) / 60000)) : null,
      sets: entries.reduce((n, e) => n + e.sets.length, 0),
      vol: Math.round(clampNum(w.vol, 1e9)), entries
    };
  });
  // frequência: dias distintos treinados + por semana (4 blocos de 7 dias terminando hoje)
  const trained = new Set(workouts.map(w => w.d));
  const weeks = [0, 0, 0, 0];
  for (const d of trained) {
    const ago = Math.floor((Date.parse(to + 'T12:00:00Z') - Date.parse(d + 'T12:00:00Z')) / 86400000);
    const k = Math.min(3, Math.floor(ago / 7)); weeks[3 - k]++;
  }
  // maior carga por exercício no período (Map: ids vindos do aluno não podem tocar em protótipos)
  const bestMap = new Map();
  for (const w of workouts) for (const e of w.entries) if (e.top > (bestMap.get(e.id)?.w || 0)) bestMap.set(e.id, { w: e.top, d: w.d });
  const best = Object.create(null);
  for (const [k, v] of bestMap) best[k] = v;
  const last = all.reduce((m, w) => (w.d > m ? w.d : m), '');
  return {
    unit: state.unit === 'lb' ? 'lb' : 'kg', days, from, to,
    frequency: { daysTrained: trained.size, perWeek: weeks, workouts: workouts.length },
    lastWorkout: last || null, best, workouts
  };
}
