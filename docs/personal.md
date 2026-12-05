# Modo personal trainer (Fase 2)

Papéis: `trainer` (personal) e `student` (aluno). Conta sem papel segue como uso individual.

## Como testar localmente
1. `cd api && npm ci && INVITE_ONLY=1 ADMIN_UIDS=<seu-uid> DATA_DIR=/tmp/og PORT=3000 RP_ID=localhost ORIGIN=http://localhost:8080 node server.js`
   e `cd frontend && npm ci && npx vite` (o proxy do Vite aponta para a api).
2. Crie seu perfil (sem convite, com o `/tmp/og` vazio não há admin: pegue o `id` em `/tmp/og/db.json` e reinicie com `ADMIN_UIDS=<id>`; com INVITE_ONLY=1 o primeiro cadastro precisa de um convite — suba a primeira vez sem INVITE_ONLY).
3. Como admin: Configurações → Painel admin → (ou `POST /api/admin/invites/new {"role":"trainer"}`) gere um convite de personal.
4. O personal abre o link `#/join/CÓDIGO` (ou cadastra usando o código) e passa a ver **Painel do personal** (Início / Configurações).
5. Painel → Alunos → Convidar: copie link/código (uso único, 1/7/30 dias, revogável).
6. O aluno abre o link e cria o perfil com passkey (ou, já com conta, aceita o convite).
7. Painel → Fichas → Novo: monte os treinos A/B/C, salve, "Enviar aos alunos".
8. O aluno vê as rotinas "Do seu personal" em Plano e treina pelo registro normal.
9. Painel → Alunos → (aluno): treinos, cargas e frequência dos últimos 30 dias.

## Modelo de dados (db.json)
`user.role`, `user.trainerId`, `user.orgId` (reservado Fase 3); `invites[]` com `kind`, `trainerId`, `expires`, `revoked`, `usedBy`; `plans[]`; `assignments[]`.
Fase 3: `orgs[]` + `user.orgId`; a regra "quem enxerga quem" está concentrada em `canManage()` em `api/trainer/model.js`.

## Rotas
Público: `GET /api/invite/check`. Sessão: `POST /api/invite/accept`, `GET /api/student/plans`, `POST /api/student/leave`.
Personal: `GET /api/trainer/students`, `POST /api/trainer/students/remove`, `GET|POST /api/trainer/invites[/new|/revoke]`,
`GET /api/trainer/plans`, `POST /api/trainer/plans/{save,archive,assign,unassign}`, `GET /api/trainer/student?id=`.
Admin: `POST /api/admin/invites/new` aceita `{"role":"trainer"}`.
