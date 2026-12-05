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

## Revisão de segurança e LGPD (correções)

- **Estado do aluno não é confiável.** `summarizeProgress` confere tipos (`Array.isArray`), aceita `d` só como `AAAA-MM-DD`, corta textos (nome 80, id 40), aceita unidade só `kg`/`lb` e usa objeto sem protótipo para as melhores cargas. A lista de alunos tem `try/catch` por aluno: um estado ilegível nunca derruba o painel.
- **Tetos por personal** (`LIMITS` em `api/trainer/model.js`): 200 fichas ativas, 500 convites abertos, 200 alunos por ficha e 50 fichas por aluno. Passou do teto → 400 com mensagem traduzida (editar uma ficha existente continua permitido; arquivar libera vaga).
- **Consentimento:** ao aceitar um convite de aluno grava-se `user.consentAt`; a tela de aceite (link de convite e cadastro) diz que o personal verá treinos, cargas e frequência. Ao sair ou ser removido grava-se `consentRevokedAt` e o vínculo/atribuições são apagados.
- **Rotinas `tr-*` após sair/remover: decisão = MARCAR, não apagar.** O histórico de treinos aponta para elas. No próximo sync a rotina ganha `trainer.detached = true`, aparece como "Do seu personal · não sincroniza mais" e continua executável. Se a ficha voltar a ser atribuída, a marca sai.
- **Treino do aluno:** observação e descanso do personal aparecem no exercício; o temporizador usa `restSec` da ficha (0 = sem descanso), senão o padrão do perfil.
- **Admin:** botão "Criar convite de personal" (link + código; vale 30 dias). Configurações: "Tenho um código de convite" abre um campo próprio (sem `prompt()`).
