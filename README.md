# Helpdesk com Python e React

API em **Python 3.10+ (Flask + PyMySQL)** e interface em **React + TypeScript + Vite** (a mesma de antes). O banco `helpdesk`, as contas, senhas, sessões e chamados existentes continuam em uso.

Inclui também o **controle de equipamentos**. Documentação completa (instalação, manual, regras, API e limitações): [docs/DOCUMENTACAO.md](docs/DOCUMENTACAO.md).

## Instalação (Windows, com MySQL do XAMPP)

Requisitos: Python 3.10+, Node.js 24+ (só para o front e os testes) e MySQL/MariaDB.

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
npm ci
Copy-Item .env.example .env   # ajuste o acesso ao MySQL
npm run db:setup              # pode ser repetido; não redefine senhas
npm run dev                   # API na porta 3001 e interface em http://localhost:5173
```

Faça um backup do banco antes do primeiro uso. Se o servidor PHP antigo estiver na porta 3001, encerre-o antes.

Para servir a versão compilada: `npm run build` e `npm start`, em http://localhost:3001. Sem Node em execução: `.venv\Scripts\python -m server.app`.

O servidor é o Waitress. A proteção contra tentativas de login fica na memória do processo, portanto execute uma única instância; ela é zerada ao reiniciar. Para dados de demonstração, use outro banco em `DB_NAME` e `npm run db:seed`.

## Recursos preservados

- Login, sessão de 8 horas por padrão, logout, perfis e limitação de tentativas de login.
- Chamados: abertura, pesquisa, filtros, respostas, assumir, transferir, escalonar, concluir, editar, excluir e reabrir.
- O solicitante não pode assumir o próprio chamado, mesmo sendo técnico ou administrador. A categoria é opcional e, quando omitida em um novo chamado, fica como `Sem categoria`.
- **Novo chamado → Abrir vários chamados**: até 20 itens independentes por envio. É possível adicionar, duplicar e remover. O lote inteiro é revertido se algum item falhar.
- **Agendar para uma data e horário**: na abertura individual ou em cada item do lote. Os agendados aparecem separados da fila até o horário de Brasília selecionado; o SLA parte desse horário. A disponibilidade é calculada no banco, sem tarefa externa. As telas atualizam no momento da liberação.
- O solicitante ou administrador pode alterar ou cancelar o agendamento nos detalhes enquanto o chamado estiver em espera e sem técnico.
- O solicitante encontra avaliações pendentes em **Meus chamados** e no menu **Avaliações**, inclusive no celular. A notificação de conclusão leva à avaliação, que aparece no topo do detalhe.
- Fila paginada com visões de chamados sem responsável, próprios, com prazo próximo ou vencido, agendados e concluídos. Os rascunhos de abertura individual e em lote ficam na sessão da aba e são limpos após o envio.
- SLA, notificações, histórico, pontos, ranking, demandas por setor, relatórios CSV e impressão.
- Visual React existente, layout mobile, temas e navegação preservados.

Apenas o técnico responsável pode concluir. Conclusão simultânea não duplica pontos. Demandas fixas não geram pontos. Usuários comuns acessam apenas seus próprios chamados; a equipe acessa a fila. Mudanças de senha, perfil e desativação revogam sessões. A desativação mantém o histórico e devolve os atendimentos e demandas em andamento às respectivas filas.

## Controle de equipamentos (periféricos)

Integra o FLF Controle API (`victorwallace231/Controle-API`) ao Helpdesk: um servidor Python e um único login.

- Telas **Equipamentos**, **Movimentações** e **Cadastros**, para técnicos e administradores. Solicitantes não têm acesso.
- Técnico equivale ao antigo perfil `gestor`; administrador continua `admin`.
- Rotas em `/api/controle/...` (por exemplo `/api/controle/equipamentos`), com o token de sessão do Helpdesk. Erros no formato `{"mensagem": "..."}`.
- Os dados de equipamentos ficam em **SQLite**, separados do MySQL: `data/database_controle.db` (ou o caminho em `CONTROLE_DB`).

Em um banco sem cadastros, o sistema cria as categorias computador, notebook, monitor, acessório, impressora, rede, áudio e vídeo e projetor, além da unidade "Faculdade Luciano Feijão" com os mesmos setores dos chamados. Ajuste na tela **Cadastros**.

**Para manter os dados atuais:** com o servidor parado, copie o seu `database_controle.db` para a pasta `data/` antes de iniciar, e guarde uma cópia de segurança. Sem o arquivo, um banco vazio é criado. Contas com o mesmo e-mail são vinculadas e o histórico é preservado. Inclua esse arquivo nos backups.

**O que deixou de existir:** login JWT, cadastro público, recuperação de senha e gestão de usuários do Controle (use as contas do Helpdesk). Sistemas externos que usavam a API antiga precisam ser adaptados. O cadastro e a escolha de ícones não têm tela.

## Organização

| Arquivo/pasta | Responsabilidade |
| --- | --- |
| `server/app.py` | Entrada HTTP, roteamento, JSON, erros e arquivos do React |
| `server/core.py` | Configuração, banco, autenticação, validações, SLA, auditoria, notificações e CSV |
| `server/auth.py` | Login, sessão e logout |
| `server/tickets.py` | Chamados, ações, lote e agendamento |
| `server/users.py` | Gestão de usuários |
| `server/demands.py` | Demandas fixas |
| `server/operations.py` | Painel, notificações, ranking, relatórios e revisões |
| `server/controle/` | Controle de equipamentos (SQLite) |
| `server/console.py` | Instalação do banco, migração e verificação de SLA |
| `web/` | Frontend React e TypeScript |

## Testes

```powershell
npm test                  # regras e rotas sem banco
npm run typecheck
npm run test:web
npm run test:integration  # exige MySQL; usa o banco helpdesk_typescript_test
```

## API

As rotas foram preservadas para manter o contrato com o React. Envie `Authorization: Bearer TOKEN` nas rotas protegidas; o token é devolvido pelo login e guardado em `sessionStorage` pelo frontend. No banco, somente o SHA-256 do token é armazenado.

| Método e rota | Finalidade |
| --- | --- |
| `GET /api`, `GET /api/health`, `GET /banco` | Estado da API / conexão MySQL |
| `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout` | Autenticação |
| `GET /api/config` | Setores, categorias, prioridades e status |
| `GET/POST /api/chamados` | Listar / criar chamados |
| `GET /api/chamados/avaliacoes-pendentes?pagina=1` | Avaliações pendentes do solicitante autenticado |
| `POST /api/chamados/lote` | Criar 1 a 20 chamados em transação; `{ chamados: [...] }` → `{ ids, total }` |
| `GET/PUT/DELETE /api/chamados/:id` | Detalhar / editar / excluir; edição e exclusão só para admin |
| `POST /api/chamados/:id/acoes` | Responder, assumir, resolver, transferir, escalonar, pausar SLA, avaliar, revisar ou agendar |
| `GET /api/usuarios/tecnicos` | Técnicos ativos |
| `GET/POST /api/usuarios`, `PUT/DELETE /api/usuarios/:id` | Gestão de usuários |
| `GET/POST /api/demandas`, `POST /api/demandas/:id/acoes` | Demandas fixas |
| `GET /api/notificacoes`, `POST /api/notificacoes/ler`, `POST /api/notificacoes/:id/ler` | Notificações |
| `GET /api/painel`, `GET /api/ranking?ver=tecnicos`, `GET /api/ranking?ver=setores` | Indicadores e ranking |
| `GET /api/relatorios?inicio=2026-11-01&fim=2026-11-30&formato=csv` | Relatório administrativo; sem formato, retorna JSON |
| `POST /api/avaliacoes/revisoes/:id` | Decisão administrativa de revisão |

A listagem de chamados retorna `{ items, total }` quando recebe `pagina`, com 30 itens por página. Para a equipe, `visao` pode ser `fila`, `meus`, `sla`, `agendados` ou `concluidos`. Nos relatórios e no CSV, `criterio=abertura` seleciona por data de abertura e `criterio=conclusao` seleciona por data de conclusão.

Configure `SLA_WORKER_ENABLED=1` após verificar que o Agendador do Windows executa `python -m server.console sla` periodicamente. Essa opção deixa a consulta de notificações somente para leitura. O escalonamento para prioridade alta pode reduzir os prazos existentes e nunca os estende.

Use uma conta de banco com privilégios de leitura e escrita restritos ao schema do Helpdesk. Execute migrações com uma conta administrativa separada. Configure `DB_TEST_USER` e `DB_TEST_PASSWORD` para testes com acesso ao banco `helpdesk_typescript_test`.

A abertura aceita `agendado_para: AAAA-MM-DDTHH:mm` em Brasília. Para reagendar, envie `acao: agendar` e a nova data na rota de ações; para cancelar um agendamento pendente, envie `agendado_para: null`. Filtros da lista: `q`, `status`, `setor`, `urgencia`, `categoria`, `meus=1`, `agendados=1` ou `agendados=0`.
