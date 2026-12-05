/* Modo personal: convites (válido, expirado, reutilizado, revogado) e isolamento entre
   personais e entre alunos. Sobe o server.js de verdade num processo filho, com db.json
   semeado e cookies de sessão assinados com o mesmo segredo — o cadastro por passkey não
   é o que está sob teste aqui. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { tempData, writeState } from './helpers.mjs';
import { summarizeProgress, cleanPlan } from '../trainer/model.js';

const SECRET = 'a'.repeat(64);
const dir = tempData();
const U = (id, extra = {}) => ({ id, name: id, created: '2026-12-01T00:00:00Z', ...extra });
const future = () => new Date(Date.now() + 86400000).toISOString();
const past = () => new Date(Date.now() - 1000).toISOString();
const db = {
  users: [
    U('t1', { role: 'trainer' }), U('t2', { role: 'trainer' }),
    U('s1', { role: 'student', trainerId: 't1' }), U('s2', { role: 'student', trainerId: 't1' }),
    U('s3', { role: 'student', trainerId: 't2' }),
    U('solo'), U('solo2'), U('solo3'), U('adm'),
    U('sx', { role: 'student', trainerId: 't1' }), U('sy', { role: 'student', trainerId: 't1' }),
    U('t3', { role: 'trainer' }), U('s5', { role: 'student', trainerId: 't3' }),
    U('solo4'), U('sadm', { role: 'student', trainerId: 'adm' }), U('adm2', { role: 'trainer' })
  ],
  plans: Array.from({ length: 200 }, (_, i) => ({ id: 'p' + i, trainerId: 't3', name: 'P' + i, note: '', days: [], archived: false, version: 1, created: '2026-12-01T00:00:00Z', updated: '2026-12-01T00:00:00Z' })),
  assignments: Array.from({ length: 50 }, (_, i) => ({ id: 'a' + i, planId: 'p' + (i + 1), trainerId: 't3', studentId: 's5', assignedAt: '2026-12-01T00:00:00Z' })),
  creds: [], subs: [],
  invites: [
    { code: 'EXPIRED', kind: 'student', trainerId: 't1', created: past(), expires: past() },
    { code: 'REVOKED', kind: 'student', trainerId: 't1', created: past(), expires: future(), revoked: true },
    { code: 'USED', kind: 'student', trainerId: 't1', created: past(), expires: future(), usedBy: 's1' },
    { code: 'LEGACY', created: past() },
    ...Array.from({ length: 500 }, (_, i) => ({ code: 'OPEN' + i, kind: 'student', trainerId: 't3', created: past(), expires: future() }))
  ]
};
fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify(db));
const today = new Date().toISOString().slice(0, 10);
writeState(dir, 's1', { unit: 'kg', workouts: [
  { id: 'w1', d: today, name: 'A', start: 0, end: 1800000, vol: 500, entries: [{ id: '0001', sets: [{ w: 40, r: 10, done: true }, { w: 50, r: 8, done: true }, { w: 99, r: 1, done: false }] }] },
  { id: 'w0', d: '2020-01-01', name: 'velho', entries: [] }
], bodyweight: [{ d: today, w: 80 }] });
writeState(dir, 's3', { unit: 'kg', workouts: [{ id: 'x', d: today, name: 'segredo-de-t2', entries: [] }] });

const cookie = id => {
  const p = `${id}:${Date.now() + 3600000}:0`;
  return 'gymsid=' + p + '.' + crypto.createHmac('sha256', SECRET).update(p).digest('base64url');
};
let base, child;
async function call(method, url, who, body) {
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(who ? { cookie: cookie(who) } : {}) }, body: body && method !== 'GET' ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
const freePort = () => new Promise(r => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });

before(async () => {
  const port = await freePort();
  base = 'http://127.0.0.1:' + port;
  child = spawn(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'server.js')],
    { env: { ...process.env, PORT: port, DATA_DIR: dir, INVITE_ONLY: '1', ADMIN_UIDS: 'adm', ORIGIN: 'http://localhost:8080' }, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/api/health')).ok) return; } catch {} await new Promise(r => setTimeout(r, 100)); }
  throw new Error('server did not start');
});
after(() => child?.kill());

const PLAN = { name: 'Hipertrofia', days: [{ name: 'A', items: [{ id: '0025', sets: 4, reps: 8, mode: 'reps', weight: 60, restSec: 90, note: 'controle' }] }, { name: 'B', items: [{ id: '0043', sets: 3, reps: 10, weight: 80 }] }] };

test('convite: estados no check público', async () => {
  const { body: ok } = await call('POST', '/api/trainer/invites/new', 't1', { days: 3 });
  assert.equal(ok.invite.state, 'ok');
  const chk = async c => (await call('GET', '/api/invite/check?code=' + c)).body;
  const good = await chk(ok.invite.code);
  assert.equal(good.valid, true); assert.equal(good.trainerName, 't1'); assert.equal(good.trainerId, undefined);
  assert.deepEqual([await chk('EXPIRED'), await chk('REVOKED'), await chk('USED'), await chk('NOPE')].map(x => x.reason), ['expired', 'revoked', 'used', 'unknown']);
});

test('cadastro com INVITE_ONLY: sem código, expirado, revogado, usado => 403; válido => 200', async () => {
  const opt = code => call('POST', '/api/register/options', null, { name: 'Novo', code });
  assert.equal((await opt('')).status, 403);
  for (const c of ['EXPIRED', 'REVOKED', 'USED', 'NOPE']) assert.equal((await opt(c)).status, 403, c);
  const { body } = await call('POST', '/api/trainer/invites/new', 't1', {});
  assert.equal((await opt(body.invite.code.toLowerCase())).status, 200);   // case-insensitive
  assert.equal((await opt('LEGACY')).status, 200);                           // convite antigo do admin segue valendo
});

test('resgate por conta existente: válido, reutilizado, revogado, expirado', async () => {
  const mk = async () => (await call('POST', '/api/trainer/invites/new', 't1', {})).body.invite.code;
  const c1 = await mk();
  const r = await call('POST', '/api/invite/accept', 'solo', { code: c1 });
  assert.equal(r.status, 200); assert.equal(r.body.role, 'student');
  assert.equal((await call('GET', '/api/me', 'solo')).body.user.trainerName, 't1');
  // reutilizado, por outra conta
  assert.equal((await call('POST', '/api/invite/accept', 'solo2', { code: c1 })).status, 403);
  // revogado
  const c2 = await mk();
  assert.equal((await call('POST', '/api/trainer/invites/revoke', 't1', { code: c2 })).status, 200);
  assert.equal((await call('POST', '/api/invite/accept', 'solo2', { code: c2 })).status, 403);
  // expirado
  assert.equal((await call('POST', '/api/invite/accept', 'solo2', { code: 'EXPIRED' })).status, 403);
  // sem sessão
  assert.equal((await call('POST', '/api/invite/accept', null, { code: await mk() })).status, 401);
  // trainer não vira aluno; aluno com personal não troca sem sair
  assert.equal((await call('POST', '/api/invite/accept', 't2', { code: await mk() })).status, 400);
  assert.equal((await call('POST', '/api/invite/accept', 's3', { code: await mk() })).status, 400);
  // o aluno que entrou por convite aparece para o personal certo
  const { body } = await call('GET', '/api/trainer/students', 't1');
  assert.ok(body.students.some(s => s.id === 'solo'));
});

test('personal só revoga convite próprio; revogar convite usado falha', async () => {
  const c = (await call('POST', '/api/trainer/invites/new', 't1', {})).body.invite.code;
  assert.equal((await call('POST', '/api/trainer/invites/revoke', 't2', { code: c })).status, 404);
  assert.equal((await call('POST', '/api/trainer/invites/revoke', 't1', { code: 'USED' })).status, 400);
  assert.equal((await call('GET', '/api/trainer/invites', 't2')).body.invites.some(i => i.code === c), false);
});

test('rotas do personal exigem papel trainer', async () => {
  for (const [m, u] of [['GET', '/api/trainer/students'], ['GET', '/api/trainer/plans'], ['POST', '/api/trainer/plans/save'], ['POST', '/api/trainer/invites/new'], ['GET', '/api/trainer/student?id=s1']]) {
    assert.equal((await call(m, u, null, {})).status, 401, u);
    assert.equal((await call(m, u, 's1', {})).status, 403, u);
    assert.equal((await call(m, u, 'solo2', {})).status, 403, u);
  }
});

test('fichas: criar, validar, editar sobe versão, arquivar', async () => {
  assert.equal((await call('POST', '/api/trainer/plans/save', 't1', { name: 'x', days: [] })).status, 400);
  assert.equal((await call('POST', '/api/trainer/plans/save', 't1', { name: 'x', days: [{ name: 'A', items: [{ id: '../x' }] }] })).status, 400);
  const { body } = await call('POST', '/api/trainer/plans/save', 't1', PLAN);
  assert.equal(body.plan.version, 1);
  assert.equal(body.plan.days[0].items[0].restSec, 90);
  const up = await call('POST', '/api/trainer/plans/save', 't1', { ...PLAN, id: body.plan.id, name: 'Hipertrofia 2' });
  assert.equal(up.body.plan.version, 2);
  assert.equal((await call('POST', '/api/trainer/plans/archive', 't1', { id: body.plan.id })).body.archived, true);
  assert.equal((await call('POST', '/api/trainer/plans/assign', 't1', { id: body.plan.id, studentIds: ['s1'] })).status, 400); // arquivada
  await call('POST', '/api/trainer/plans/archive', 't1', { id: body.plan.id, archived: false });
});

test('isolamento entre personais: fichas e alunos', async () => {
  const plan = (await call('POST', '/api/trainer/plans/save', 't1', PLAN)).body.plan;
  // t2 não vê, não edita, não arquiva, não atribui a ficha de t1
  assert.equal((await call('GET', '/api/trainer/plans', 't2')).body.plans.some(p => p.id === plan.id), false);
  assert.equal((await call('POST', '/api/trainer/plans/save', 't2', { ...PLAN, id: plan.id })).status, 404);
  assert.equal((await call('POST', '/api/trainer/plans/archive', 't2', { id: plan.id })).status, 404);
  assert.equal((await call('POST', '/api/trainer/plans/assign', 't2', { id: plan.id, studentIds: ['s3'] })).status, 404);
  // t1 não atribui a aluno de t2 (tudo-ou-nada: nem o s1 válido é atribuído)
  assert.equal((await call('POST', '/api/trainer/plans/assign', 't1', { id: plan.id, studentIds: ['s1', 's3'] })).status, 404);
  assert.equal((await call('GET', '/api/student/plans', 's1')).body.plans.length, 0);
  // t1 não lê nem remove aluno de t2; t2 não lê aluno de t1
  assert.equal((await call('GET', '/api/trainer/student?id=s3', 't1')).status, 404);
  assert.equal((await call('POST', '/api/trainer/students/remove', 't1', { id: 's3' })).status, 404);
  assert.equal((await call('GET', '/api/trainer/student?id=s1', 't2')).status, 404);
  // não dá para consultar outro personal ou usuário solto como "aluno"
  assert.equal((await call('GET', '/api/trainer/student?id=t2', 't1')).status, 404);
  assert.equal((await call('GET', '/api/trainer/student?id=solo2', 't1')).status, 404);
  assert.equal((await call('GET', '/api/trainer/students', 't2')).body.students.map(s => s.id).join(), 's3');
});

test('atribuição e isolamento entre alunos', async () => {
  const plan = (await call('POST', '/api/trainer/plans/save', 't1', PLAN)).body.plan;
  const a = await call('POST', '/api/trainer/plans/assign', 't1', { id: plan.id, studentIds: ['s1'] });
  assert.equal(a.body.assigned, 1);
  const mine = (await call('GET', '/api/student/plans', 's1')).body;
  assert.equal(mine.trainer.name, 't1');
  assert.ok(mine.plans.some(p => p.id === plan.id));
  assert.equal((await call('GET', '/api/student/plans', 's2')).body.plans.some(p => p.id === plan.id), false);  // colega do mesmo personal
  assert.equal((await call('GET', '/api/student/plans', 's3')).body.plans.length, 0);
  assert.equal((await call('GET', '/api/student/plans', 'solo2')).body.plans.length, 0);
  assert.equal((await call('GET', '/api/student/plans')).status, 401);
  // aluno não acessa acompanhamento de ninguém, nem o próprio, pela rota do personal
  assert.equal((await call('GET', '/api/trainer/student?id=s1', 's1')).status, 403);
  // ficha arquivada some para o aluno; editar sobe versão
  await call('POST', '/api/trainer/plans/archive', 't1', { id: plan.id });
  assert.equal((await call('GET', '/api/student/plans', 's1')).body.plans.some(p => p.id === plan.id), false);
  await call('POST', '/api/trainer/plans/archive', 't1', { id: plan.id, archived: false });
  await call('POST', '/api/trainer/plans/unassign', 't1', { id: plan.id, studentId: 's1' });
  assert.equal((await call('GET', '/api/student/plans', 's1')).body.plans.some(p => p.id === plan.id), false);
});

test('aluno removido deixa de ser visto e perde as fichas', async () => {
  const plan = (await call('POST', '/api/trainer/plans/save', 't1', PLAN)).body.plan;
  await call('POST', '/api/trainer/plans/assign', 't1', { id: plan.id, studentIds: ['s2'] });
  assert.equal((await call('POST', '/api/trainer/students/remove', 't1', { id: 's2' })).status, 200);
  assert.equal((await call('GET', '/api/trainer/student?id=s2', 't1')).status, 404);
  assert.equal((await call('GET', '/api/student/plans', 's2')).body.plans.length, 0);
});

test('acompanhamento: 30 dias, cargas, frequência, sem dados extras', async () => {
  const { status, body } = await call('GET', '/api/trainer/student?id=s1', 't1');
  assert.equal(status, 200);
  const p = body.progress;
  assert.equal(p.frequency.workouts, 1);            // o treino de 2020 fica de fora
  assert.equal(p.frequency.daysTrained, 1);
  assert.equal(p.workouts[0].sets, 2);              // série não concluída não conta
  assert.equal(p.workouts[0].entries[0].top, 50);
  assert.equal(p.best['0001'].w, 50);
  assert.equal(JSON.stringify(body).includes('bodyweight'), false);
  assert.equal(JSON.stringify(body).includes('segredo-de-t2'), false);
});

test('aluno sai do personal', async () => {
  assert.equal((await call('POST', '/api/student/leave', 's1')).status, 200);
  assert.equal((await call('GET', '/api/trainer/student?id=s1', 't1')).status, 404);
  assert.equal((await call('POST', '/api/student/leave', 'solo2')).status, 400);
});

test('convite de personal criado pelo admin', async () => {
  // sem admin => 403
  assert.equal((await call('POST', '/api/admin/invites/new', 't1', { role: 'trainer' })).status, 403);
  const { body } = await call('POST', '/api/admin/invites/new', 'adm', { role: 'trainer' });
  assert.equal(body.invite.kind, 'trainer');
  assert.equal((await call('POST', '/api/register/options', null, { name: 'P', code: body.invite.code })).status, 200);
  // conta existente vira personal; aluno não
  assert.equal((await call('POST', '/api/invite/accept', 'solo2', { code: body.invite.code })).body.role, 'trainer');
  const b2 = (await call('POST', '/api/admin/invites/new', 'adm', { role: 'trainer' })).body;
  assert.equal((await call('POST', '/api/invite/accept', 's3', { code: b2.invite.code })).status, 400);
});

test('unidade: cleanPlan e summarizeProgress', () => {
  assert.ok(cleanPlan({ name: 'a', days: [{ name: 'A', items: [{ id: '1', sets: 999, reps: -4, weight: 'x' }] }] }).plan.days[0].items[0].sets <= 20);
  assert.ok(cleanPlan({ name: ' ', days: [] }).error);
  const r = summarizeProgress({ workouts: [] }, new Date('2026-12-04T12:00:00Z'));
  assert.equal(r.frequency.daysTrained, 0); assert.equal(r.from, '2026-11-05');
});

test('REGRESSÃO: aluno com estado malformado não derruba o painel do personal', async () => {
  // O aluno controla o próprio estado (PUT /api/data aceita qualquer JSON).
  const hostile = {
    unit: { toString: 'x' }, workouts: [
      { d: today, name: { a: 1 }, id: ['x'], entries: 'nope' },
      { d: today, name: 'B'.repeat(500), id: 'w'.repeat(500), entries: [{ id: { z: 1 }, sets: 7 }, { id: '__proto__', sets: [{ w: 30, r: 5, done: true }] }, { id: 'ok', sets: [{ w: '45', r: 5, done: true }, null, 'x'] }] },
      { d: '<script>', entries: [] }, { d: 123 }, null, 'x'
    ]
  };
  assert.equal((await call('PUT', '/api/data', 'sx', { state: hostile })).status, 200);
  for (const bad of [{ workouts: 'x' }, { workouts: { length: 9 } }, { workouts: [{ d: today, entries: { length: 3 } }] }, [], 'str']) {
    await call('PUT', '/api/data', 'sy', { state: bad });
  }
  const list = await call('GET', '/api/trainer/students', 't1');
  assert.equal(list.status, 200);
  assert.ok(list.body.students.some(s => s.id === 'sx'));
  const one = await call('GET', '/api/trainer/student?id=sx', 't1');
  assert.equal(one.status, 200);
  const p = one.body.progress;
  assert.equal(p.unit, 'kg');
  assert.ok(p.workouts.every(w => typeof w.name === 'string' && w.name.length <= 80 && w.id.length <= 40 && /^\d{4}-\d{2}-\d{2}$/.test(w.d)));
  assert.equal(p.best['ok'].w, 45);
  assert.equal(Object.getPrototypeOf(summarizeProgress(hostile).best), null);
  assert.equal(({}).polluted, undefined);
  // estado em formas estranhas direto no unitário: nunca lança
  for (const bad of [null, 5, 'x', [], { workouts: 'x' }, { workouts: { length: 2 } }, { workouts: [{ d: today, entries: 'x' }] }, { workouts: [{ d: today, entries: [{ id: 'a', sets: 'x' }] }] }])
    assert.doesNotThrow(() => summarizeProgress(bad));
  assert.equal((await call('GET', '/api/trainer/student?id=sy', 't1')).status, 200);
});

test('tetos por personal: convites abertos, fichas ativas e atribuições', async () => {
  const inv = await call('POST', '/api/trainer/invites/new', 't3', {});
  assert.equal(inv.status, 400); assert.match(inv.body.error, /too many open invites/);
  const pl = await call('POST', '/api/trainer/plans/save', 't3', PLAN);
  assert.equal(pl.status, 400); assert.match(pl.body.error, /too many active plans/);
  // editar ficha existente continua permitido no teto
  assert.equal((await call('POST', '/api/trainer/plans/save', 't3', { ...PLAN, id: 'p0' })).status, 200);
  // arquivar libera uma vaga
  await call('POST', '/api/trainer/plans/archive', 't3', { id: 'p199' });
  assert.equal((await call('POST', '/api/trainer/plans/save', 't3', PLAN)).status, 200);
  // aluno com 50 fichas não recebe a 51ª
  const as = await call('POST', '/api/trainer/plans/assign', 't3', { id: 'p0', studentIds: ['s5'] });
  assert.equal(as.status, 400); assert.match(as.body.error, /too many plans/);
  // o teto de um personal não afeta outro
  assert.equal((await call('POST', '/api/trainer/invites/new', 't2', {})).status, 200);
});

test('consentAt no aceite do convite e consentRevokedAt ao sair', async () => {
  const { body } = await call('POST', '/api/trainer/invites/new', 't2', {});
  assert.equal((await call('POST', '/api/invite/accept', 'solo3', { code: body.invite.code })).status, 200);
  const rd = () => JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8')).users.find(u => u.id === 'solo3');
  assert.ok(Date.parse(rd().consentAt) > 0);
  assert.equal((await call('POST', '/api/student/leave', 'solo3')).status, 200);
  assert.ok(Date.parse(rd().consentRevokedAt) > 0);
});

/* ---- três perfis: Admin (sempre personal/dono), Personal, Aluno ---- */
test('admin SEM role acessa as rotas de personal, convida aluno e vê os próprios alunos', async () => {
  const me = (await call('GET', '/api/me', 'adm')).body.user;
  assert.equal(me.admin, true); assert.equal(me.role, null); assert.equal(me.trainer, true); assert.equal(me.profile, 'admin');
  for (const u of ['/api/trainer/students', '/api/trainer/plans', '/api/trainer/invites'])
    assert.equal((await call('GET', u, 'adm')).status, 200, u);
  const inv = await call('POST', '/api/trainer/invites/new', 'adm', {});
  assert.equal(inv.status, 200); assert.equal((await call('GET', '/api/invite/check?code=' + inv.body.invite.code)).body.kind, 'student');
  // 'solo3' resgata o convite do admin e passa a ser aluno dele; o admin enxerga só os dele
  assert.equal((await call('POST', '/api/invite/accept', 'solo3', { code: inv.body.invite.code })).status, 200);
  const ids = (await call('GET', '/api/trainer/students', 'adm')).body.students.map(s => s.id).sort();
  assert.deepEqual(ids, ['sadm', 'solo3']);
  assert.equal((await call('GET', '/api/trainer/student?id=s1', 'adm')).status, 404); // aluno de outro personal
  // ficha + atribuição também valem para o admin
  const plan = await call('POST', '/api/trainer/plans/save', 'adm', PLAN);
  assert.equal(plan.status, 200);
  assert.equal((await call('POST', '/api/trainer/plans/assign', 'adm', { id: plan.body.plan.id, studentIds: ['sadm'] })).status, 200);
  // o admin continua sem role gravado no banco
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8')).users.find(u => u.id === 'adm').role, undefined);
});

test('admin não resgata convite de aluno (mensagem em inglês no servidor, traduzida no app)', async () => {
  const code = (await call('POST', '/api/trainer/invites/new', 't1', {})).body.invite.code;
  const r = await call('POST', '/api/invite/accept', 'adm', { code });
  assert.equal(r.status, 400); assert.equal(r.body.error, 'an admin account cannot become a student');
});

test('personal comum não acessa as rotas de admin; aluno não acessa as de personal nem de admin', async () => {
  const me = (await call('GET', '/api/me', 't1')).body.user;
  assert.equal(me.admin, false); assert.equal(me.trainer, true); assert.equal(me.profile, 'trainer');
  for (const [m, u] of [['GET', '/api/admin/users'], ['POST', '/api/admin/invites/new'], ['POST', '/api/admin/invites/revoke']]) {
    assert.equal((await call(m, u, 't1', {})).status, 403, 'personal ' + u);
    assert.equal((await call(m, u, 'sadm', {})).status, 403, 'aluno ' + u);
    assert.equal((await call(m, u, 'adm', {})).status !== 403, true, 'admin ' + u);
  }
  const st = (await call('GET', '/api/me', 'sadm')).body.user;
  assert.equal(st.trainer, false); assert.equal(st.profile, 'student');
  for (const u of ['/api/trainer/students', '/api/trainer/plans', '/api/trainer/invites']) assert.equal((await call('GET', u, 'sadm')).status, 403, u);
  assert.equal((await call('GET', '/api/me', 'solo4')).body.user.profile, null);
});

test('dados do negócio: público lê, só o admin grava, logo inválido é recusado', async () => {
  const pub = await call('GET', '/api/brand');
  assert.equal(pub.status, 200); assert.equal(pub.body.brand.mode, 'personal'); assert.equal(pub.body.brand.name, '');
  const form = { mode: 'academia', name: 'Academia Teste', whatsapp: '91999998888', accent: 'teal' };
  assert.equal((await call('PUT', '/api/admin/brand', null, form)).status, 401);
  assert.equal((await call('PUT', '/api/admin/brand', 't1', form)).status, 403);
  assert.equal((await call('PUT', '/api/admin/brand', 'adm', { ...form, logo: { icon512: 'data:image/png;base64,AAAA', icon180: 'x' } })).status, 400);
  const ok = await call('PUT', '/api/admin/brand', 'adm', form);
  assert.equal(ok.status, 200); assert.equal(ok.body.brand.whatsapp, '5591999998888');
  const cfg = (await call('GET', '/api/config')).body;
  assert.equal(cfg.brand.name, 'Academia Teste'); assert.equal(cfg.brand.mode, 'academia');
  const man = await fetch(base + '/api/manifest.webmanifest').then(r => r.json());
  assert.equal(man.name, 'Academia Teste'); assert.equal(man.icons[0].src, '/icon-180.png');
  const icon = await fetch(base + '/api/brand/icon?size=180', { redirect: 'manual' });
  assert.equal(icon.status, 302);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100, 1)]);
  const durl = 'data:image/png;base64,' + png.toString('base64');
  const withLogo = await call('PUT', '/api/admin/brand', 'adm', { ...form, logo: { icon512: durl, icon180: durl } });
  assert.ok(withLogo.body.brand.logoV > 0);
  const got = await fetch(base + '/api/brand/icon?size=512');
  assert.equal(got.headers.get('content-type'), 'image/png');
  assert.equal(Buffer.from(await got.arrayBuffer()).length, png.length);
  // gravar de novo sem logo mantém o logo; removeLogo tira
  assert.ok((await call('PUT', '/api/admin/brand', 'adm', form)).body.brand.logoV > 0);
  assert.equal((await call('PUT', '/api/admin/brand', 'adm', { ...form, removeLogo: true })).body.brand.logoV, 0);
});
