# Helpdesk com PHP e React

API em **PHP 8.2+ / PDO MySQL** e interface em **React + TypeScript + Vite**. O banco original `helpdesk`, as contas, senhas, sessões e chamados existentes continuam em uso. O projeto PHP antigo em `C:\xampp\htdocs\Helpdesk` permanece separado.

## Iniciar neste computador

1. No XAMPP, inicie **MySQL**.
2. Abra o PowerShell e execute:

   ```powershell
   cd C:\Users\Servidor\helpdesk-backend
   npm run dev
   ```

3. Acesse **http://localhost:5173**. O comando inicia PHP na porta **3001** e Vite na porta **5173**. Mantenha o terminal aberto; `Ctrl+C` encerra os serviços.

O iniciador encontra automaticamente `C:\xampp\php\php.exe`. Para outro local, configure `PHP_BINARY` no ambiente ou no `.env`. PHP deve ter `pdo_mysql` e `mbstring`; o XAMPP desta instalação já possui essas extensões. Node.js 24+ é usado pelas ferramentas do React e pelos testes; a API e toda a lógica de negócio são executadas em PHP.

Se a tarefa **Helpdesk - Servidor** do Windows já estiver atendendo na porta 3001, use `npm run dev:web` para desenvolver a interface na porta 5173. Para publicar as alterações da interface nesse servidor, execute `npm run build`.

### Usar o React compilado

```powershell
npm run build
npm start
```

Acesse **http://localhost:3001**. Para servir a versão compilada sem Node.js em execução, utilize diretamente o PHP:

```powershell
cd C:\Users\Servidor\helpdesk-backend
& 'C:\xampp\php\php.exe' -d display_errors=0 -d display_startup_errors=0 -S 0.0.0.0:3001 -t public public/router.php
```

`npm start` é apenas um atalho que inicia esse processo PHP. `npm run build:web` atualiza o React compilado em `dist-web/`. O servidor PHP é para desenvolvimento e testes locais; para hospedar, use Apache/Nginx com PHP e a pasta pública descrita abaixo.

### Celular e outros computadores

Na mesma rede, acesse `http://IP-DO-SERVIDOR:5173` durante o desenvolvimento ou `http://IP-DO-SERVIDOR:3001` com o React compilado. Consulte o IPv4 do adaptador conectado usando `ipconfig`; não use `localhost` no outro dispositivo. Se o Windows solicitar acesso de rede para PHP/Node, permita na rede local utilizada. Redes com isolamento entre dispositivos podem bloquear a conexão.

## Banco de dados

O `.env` configura `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `PORT` e `SESSION_HOURS`. O banco padrão é **helpdesk**, compartilhado com o sistema original. A conexão está em **php/bootstrap.php**, na função `db()`; todas as consultas usam PDO e parâmetros preparados. Datas e horários seguem Brasília.

**Não é necessário executar instalação ou seed para usar o banco existente.** A troca de linguagem não exige recriar nem copiar o banco. Senhas bcrypt PHP (`$2y$`) e Node (`$2b$`) são compatíveis com `password_verify`; os tokens existentes continuam válidos na tabela `sessoes`.

Para conferir a conexão: **http://localhost:3001/banco** ou **http://localhost:3001/api/health**. A resposta identifica `backend: PHP`.

### Instalação em outro ambiente

```powershell
npm ci
Copy-Item .env.example .env  # apenas quando .env ainda não existir
# Edite .env conforme o MySQL desse ambiente.
npm run db:setup
npm run build
npm start
```

`db:setup` cria tabelas e campos ausentes e pode ser repetido. Não redefine senhas existentes. `db:agendamento` prepara somente o campo de agendamento em uma instalação anterior. Para dados de demonstração, escolha **outro banco**, como `helpdesk_demo`, e use `npm run db:seed`. O seed recusa o banco original `helpdesk`.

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

## Organização

| Arquivo/pasta | Responsabilidade |
| --- | --- |
| `public/router.php` | Entrada HTTP, roteamento, JSON, erros e entrega dos arquivos React |
| `php/bootstrap.php` | Configuração, conexão PDO, autenticação, validações, SLA, auditoria, notificações e CSV |
| `php/auth.php` | Login, consulta de sessão e logout |
| `php/chamados.php` | Chamados, ações, abertura em grupo e agendamento |
| `php/usuarios.php` | Gestão administrativa de usuários |
| `php/demandas.php` | Demandas fixas por setor |
| `php/operacoes.php` | Painel, notificações, ranking, relatórios e revisões |
| `php/console.php` | Instalação, migração de agendamento e verificação de SLA |
| `web/` | Frontend React e TypeScript |
| `scripts/` | Atalhos para iniciar PHP e conferir sintaxe |
| `tests/php-unit.php` | Testes de regras em PHP, sem banco |
| `tests/integration.test.ts` | Testes HTTP da API PHP em banco separado |
| `tests/support/database.ts` | Acesso ao banco somente para preparar e limpar os testes |
| `storage/login/` | Controle de tentativas de login, fora da pasta pública |
| `database/backups/` | Backups locais, ignorados pelo Git |

O backend Node/Express foi retirado do código ativo. Uma cópia anterior dos fontes, testes e documentação está preservada em `database/backups/backend-node-antes-php-20261103-133033.zip`. Não é necessária para executar o PHP.

## Testes

```powershell
npm run typecheck
npm test
npm run test:integration
npm run test:web
```

- `typecheck`: tipos do React e da configuração Vite.
- `npm test`: sintaxe PHP e testes de validação, UTF-8, SLA, pontos, datas, CSV, bcrypt e tokens.
- `test:integration`: compila o React, prepara o banco isolado e testa 18 fluxos reais contra o servidor **PHP**, incluindo autorização, agendamento, lote transacional, concorrência, avaliações, pontos, relatórios, usuários e logout.
- `test:web`: confirma que o Vite carrega `web/api.ts` e encaminha somente as rotas reais `/api` para o backend.

A integração força **helpdesk_typescript_test** independentemente do `.env`, mantendo o mesmo nome do ambiente de testes anterior. O banco original não é usado por esses testes. `mysql2` e `bcryptjs` são dependências **de desenvolvimento**, usadas apenas para os registros de teste; a aplicação PHP não utiliza essas bibliotecas.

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

Configure `SLA_WORKER_ENABLED=1` após verificar que o Agendador do Windows executa `php php/console.php sla` periodicamente. Essa opção deixa a consulta de notificações somente para leitura. O escalonamento para prioridade alta pode reduzir os prazos existentes e nunca os estende.

Use uma conta de banco com privilégios de leitura e escrita restritos ao schema do Helpdesk. Execute migrações com uma conta administrativa separada. Configure `DB_TEST_USER` e `DB_TEST_PASSWORD` para testes com acesso ao banco `helpdesk_typescript_test`.

A abertura aceita `agendado_para: AAAA-MM-DDTHH:mm` em Brasília. Para reagendar, envie `acao: agendar` e a nova data na rota de ações; para cancelar um agendamento pendente, envie `agendado_para: null`. Filtros da lista: `q`, `status`, `setor`, `urgencia`, `categoria`, `meus=1`, `agendados=1` ou `agendados=0`.

## Apache / hospedagem PHP

Compile o React e configure a raiz pública do site no Apache como **C:/Users/Servidor/helpdesk-backend/public**, com `mod_rewrite` e `AllowOverride All`. O `.htaccess` encaminha as requisições para `router.php`, que entrega somente os recursos permitidos e as rotas da API. A raiz do projeto, `.env`, SQL, código PHP e backups não devem ficar expostos como arquivos estáticos. Mantenha `php/`, `dist-web/`, `public/` e `.env` nas posições relativas atuais.

O site deve ser servido na raiz do endereço (por exemplo, um VirtualHost dedicado), pois o React utiliza `/api` e `/assets`. Não foi alterada a configuração do Apache nem o projeto PHP original. A configuração de desenvolvimento continua funcionando sem Apache.
