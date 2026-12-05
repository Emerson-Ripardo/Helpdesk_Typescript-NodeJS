# HelpDesk e Controle de Equipamentos — Documentação do sistema

Faculdade Luciano Feijão · Núcleo de Tecnologia da Informação

## Sumário

1. [Visão geral](#1-visão-geral)
2. [Perfis de acesso](#2-perfis-de-acesso)
3. [Requisitos](#3-requisitos)
4. [Casos de uso](#4-casos-de-uso)
5. [Arquitetura](#5-arquitetura)
6. [Modelo de dados](#6-modelo-de-dados)
7. [Regras de negócio](#7-regras-de-negócio)
8. [Instalação](#8-instalação)
9. [Configuração](#9-configuração)
10. [Manual do usuário](#10-manual-do-usuário)
11. [API](#11-api)
12. [Segurança](#12-segurança)
13. [Backup e manutenção](#13-backup-e-manutenção)
14. [Testes](#14-testes)
15. [Solução de problemas](#15-solução-de-problemas)
16. [Limitações conhecidas](#16-limitações-conhecidas)

## 1. Visão geral

O sistema reúne em um único servidor e um único login:

- **Central de chamados (HelpDesk):** abertura e atendimento de chamados, prazos (SLA), notificações, demandas fixas, ranking, avaliações e relatórios.
- **Controle de equipamentos:** cadastro de equipamentos, categorias, unidades e setores, e registro de empréstimos, transferências, consertos e baixas. Veio do projeto FLF Controle API (`victorwallace231/Controle-API`).

O botão abaixo de **Novo chamado**, no menu, alterna entre os dois.

| Camada | Tecnologia |
| --- | --- |
| Servidor | Python 3.10+, Flask 3, Waitress |
| Banco dos chamados | MySQL ou MariaDB (XAMPP), via PyMySQL |
| Banco dos equipamentos | SQLite (arquivo `data/database_controle.db`) |
| Interface | React 19, TypeScript, Vite |
| Senhas | bcrypt |

Node.js 24+ é usado somente para compilar a interface e rodar alguns testes. O servidor é todo em Python.

## 2. Perfis de acesso

| Recurso | Solicitante (`usuario`) | Técnico (`atendente`) | Administrador (`admin`) |
| --- | :---: | :---: | :---: |
| Abrir e acompanhar os próprios chamados | Sim | Sim | Sim |
| Ver todos os chamados | Não | Sim | Sim |
| Assumir, concluir, transferir, escalonar | Não | Sim | Sim |
| Avaliar atendimento | Sim | Não | Não |
| Editar, excluir e reabrir chamados | Não | Não | Sim |
| Pausar e retomar SLA | Não | Não | Sim |
| Demandas fixas | Não | Do seu setor | Todos os setores |
| Ranking | Não | Sim | Sim |
| Painel, usuários e relatórios | Não | Não | Sim |
| Controle de equipamentos | Não | Sim | Sim |

**Cadastre o setor de cada técnico.** O técnico só recebe notificações de chamados do próprio setor e só vê as demandas fixas dele.

## 3. Requisitos

### Funcionais

| Código | Requisito |
| --- | --- |
| RF01 | Autenticar usuários por e-mail e senha |
| RF02 | Abrir chamado com setor, assunto, descrição, prioridade e categoria opcional |
| RF03 | Abrir de 1 a 20 chamados em um único envio |
| RF04 | Agendar um chamado para data e horário futuros |
| RF05 | Listar, pesquisar e filtrar chamados |
| RF06 | Responder, assumir, concluir, transferir e escalonar chamados |
| RF07 | Calcular prazos de primeira resposta e de resolução |
| RF08 | Notificar sobre novidades e atrasos |
| RF09 | Avaliar o atendimento e solicitar revisão da avaliação |
| RF10 | Publicar e atender demandas fixas por setor |
| RF11 | Pontuar técnicos e exibir ranking |
| RF12 | Gerar relatórios por período, com exportação CSV e impressão |
| RF13 | Gerenciar usuários |
| RF14 | Cadastrar, editar e inativar equipamentos |
| RF15 | Registrar movimentações e atualizar status e local do equipamento |
| RF16 | Gerenciar categorias, unidades e setores dos equipamentos |
| RF17 | Consultar o histórico de cada equipamento |

### Não funcionais

| Código | Requisito |
| --- | --- |
| RNF01 | Backend em uma única linguagem (Python) |
| RNF02 | Senhas armazenadas com bcrypt; do token de sessão, apenas o hash SHA-256 |
| RNF03 | Consultas SQL com parâmetros para os valores informados |
| RNF04 | Interface adaptada a computador e celular, com temas claro e escuro |
| RNF05 | Datas no horário de Brasília (UTC−3) nos chamados |
| RNF06 | Execução em uma única instância do servidor |
| RNF07 | Corpo das requisições limitado a 256 KB |

## 4. Casos de uso

### UC01 — Abrir chamado
- **Ator:** qualquer usuário autenticado.
- **Fluxo:** Novo chamado → escolhe o setor → informa assunto e descrição → escolhe prioridade → envia.
- **Alternativas:** abrir vários de uma vez; agendar para depois.
- **Resultado:** chamado "Em espera", com prazos calculados e equipe notificada.

### UC02 — Atender chamado
- **Ator:** técnico ou administrador.
- **Pré-condição:** chamado liberado, sem responsável e não aberto pelo próprio atendente.
- **Fluxo:** assume → responde → marca como concluído.
- **Exceções:** se outro técnico assumiu antes, o sistema avisa; só quem assumiu pode concluir.
- **Resultado:** pontos creditados e solicitante convidado a avaliar.

### UC03 — Avaliar atendimento
- **Ator:** solicitante que abriu o chamado.
- **Pré-condição:** chamado concluído.
- **Fluxo:** dá nota de 1 a 5 e, se quiser, comenta. Pode pedir revisão, decidida pelo administrador.

### UC04 — Gerenciar usuários
- **Ator:** administrador.
- **Fluxo:** cadastra ou edita nome, e-mail, senha, perfil e setor; desativa contas.
- **Regra:** o administrador não pode desativar nem rebaixar a própria conta.

### UC05 — Cadastrar equipamento
- **Ator:** técnico ou administrador.
- **Pré-condição:** existir unidade e setor.
- **Fluxo:** informa categoria, marca, número de série, unidade e setor → salva.
- **Resultado:** equipamento "Disponível".

### UC06 — Registrar movimentação
- **Ator:** técnico ou administrador.
- **Fluxo:** escolhe equipamento e tipo → informa quem entrega e quem recebe → define destino, se houver → registra.
- **Resultado:** histórico gravado; status e local atualizados.

## 5. Arquitetura

```mermaid
flowchart LR
  N[Navegador<br>React] -->|HTTP + token| S[Servidor Python<br>Flask + Waitress]
  S -->|/api| H[Chamados]
  S -->|/api/controle| C[Equipamentos]
  H --> M[(MySQL / MariaDB)]
  C --> L[(SQLite)]
  C -.valida a sessão.-> M
```

Em produção, o mesmo servidor entrega a API e a interface compilada (`dist-web/`), na porta 3001. Em desenvolvimento, o Vite entrega a interface na porta 5173 e repassa a API para a 3001.

| Caminho | Responsabilidade |
| --- | --- |
| `server/app.py` | Entrada HTTP, roteamento, erros, cabeçalhos de segurança e arquivos da interface |
| `server/core.py` | Configuração, banco, autenticação, validações, SLA, auditoria, notificações e CSV |
| `server/auth.py` | Login, sessão e logout |
| `server/tickets.py` | Chamados, ações, lote e agendamento |
| `server/users.py` | Usuários |
| `server/demands.py` | Demandas fixas |
| `server/operations.py` | Painel, notificações, ranking, relatórios e revisões |
| `server/console.py` | Preparação do banco e verificação de SLA |
| `server/controle/` | Controle de equipamentos |
| `web/` | Interface (`App.tsx` tem os menus; `inventory.tsx`, as telas de equipamentos) |
| `database/` | Estrutura do MySQL |
| `public/` | Imagens e demais arquivos públicos |
| `tests/` | Testes |

**Login único:** o controle de equipamentos usa a sessão do HelpDesk. Na primeira visita, a conta é vinculada a um registro no SQLite (ou a uma conta antiga do Controle com o mesmo e-mail), para identificar quem fez cada movimentação. Técnico equivale ao antigo `gestor`.

## 6. Modelo de dados

### MySQL (chamados)

| Tabela | Conteúdo |
| --- | --- |
| `usuarios` | Contas, perfil, setor, pontos, ativo |
| `sessoes` | Hash do token e validade |
| `chamados` | Solicitante, técnico, assunto, setor, categoria, prioridade, status, prazos, agendamento |
| `respostas` | Mensagens do chamado |
| `auditoria_chamados` | Histórico de ações no chamado |
| `auditoria_admin` | Ações administrativas |
| `notificacoes` | Avisos por usuário |
| `avaliacoes` | Nota e comentário (uma por chamado) |
| `avaliacao_revisoes` | Pedidos de revisão |
| `pontos_historico` | Créditos de pontos |
| `demandas_fixas` | Atividades por setor |

### SQLite (equipamentos)

| Tabela | Conteúdo |
| --- | --- |
| `usuario` | Vínculo com a conta do HelpDesk (`helpdesk_id`) |
| `categorias` | Categorias (exclusão lógica) |
| `unidades`, `setores` | Locais; cada setor pertence a uma unidade (exclusão lógica) |
| `perifericos` | Equipamentos: categoria, marca, série, status, local de origem e atual |
| `emprestimos` | Todas as movimentações, não só empréstimos |
| `icones` | Ícones disponíveis |

```mermaid
erDiagram
  usuarios ||--o{ chamados : abre
  usuarios |o--o{ chamados : atende
  chamados ||--o{ respostas : tem
  chamados ||--o{ auditoria_chamados : registra
  chamados ||--o| avaliacoes : recebe
  avaliacoes ||--o{ avaliacao_revisoes : revisa
  categorias ||--o{ perifericos : classifica
  unidades ||--o{ setores : contem
  setores ||--o{ perifericos : localiza
  perifericos ||--o{ emprestimos : movimenta
  usuario ||--o{ emprestimos : registra
```

## 7. Regras de negócio

### Chamados

- **Status:** Em espera (`aberto`) → Em andamento (`andamento`) → Concluído (`resolvido`).
- **Categorias:** Sem categoria, Acesso e senha, Hardware, Rede, Software.
- **Setores:** Suporte de T.I, Suporte de T.E, Desenvolvimento, Comunicação, Manutenção/Eletrônica, Fotografia, Gestão de Ativos, Monitoria de Laboratório, Edição, Landing Page.

| Prioridade | Primeira resposta | Resolução | Pontos |
| --- | --- | --- | --- |
| Alta | 4 h | 24 h | 50 |
| Média | 8 h | 48 h | 30 |
| Baixa | 16 h | 120 h | 20 |

- Os prazos são em horas corridas.
- Ninguém assume nem é designado para um chamado que abriu.
- Só o técnico responsável conclui, e os pontos são creditados uma única vez.
- Escalonar muda a prioridade para alta e pode encurtar o prazo, nunca estender.
- Chamado agendado só pode ser atendido no horário escolhido; o prazo conta a partir dele.
- O agendamento pode ser alterado pelo solicitante ou administrador enquanto o chamado estiver em espera e sem técnico.
- Excluir um chamado devolve os pontos gerados por ele.
- Desativar um usuário preserva o histórico e devolve os atendimentos em andamento à fila.
- Trocar senha, perfil ou desativar a conta encerra as sessões.
- Demandas fixas não geram pontos.

### Equipamentos

| Tipo de movimentação | Status resultante |
| --- | --- |
| Empréstimo | Em uso |
| Evento | Em uso |
| Transferencia de Unidade | Transferido |
| Transferência de Localização | Transferido |
| Remessa para Concerto | Manutenção |
| Retorno de Concerto | Disponível |
| Retorno de Empréstimo | Disponível |
| Baixa por Defeito | Inativo |
| Baixa por fora de uso/obsoleto | Inativo |

- Os nomes dos tipos aparecem na tela exatamente como na tabela.
- O destino é opcional; sem ele, o equipamento permanece no mesmo local. Informando, unidade e setor vão juntos.
- Telefones são opcionais; quando informados, precisam ter DDD e número (10 ou 11 dígitos).
- A categoria "sem categoria" não pode ser alterada nem excluída. Ao excluir outra categoria, os equipamentos passam para ela.
- Excluir uma unidade também exclui os setores dela. Exclusões são lógicas: o histórico é mantido.
- Criar uma unidade ou um setor com o nome de um excluído reativa o registro antigo.
- Inativar um equipamento não apaga o histórico.
- No cadastro, marca e número de série são gravados em minúsculas (na edição, ficam como digitados). Categorias são sempre gravadas em minúsculas.

**Cadastros iniciais** (criados apenas em banco sem cadastros): categorias computador, notebook, monitor, acessório, impressora, rede, áudio e vídeo e projetor; unidade "Faculdade Luciano Feijão" com os dez setores dos chamados.

Os setores dos equipamentos são independentes dos setores dos chamados: alterar os da tela **Cadastros** não muda os chamados.

## 8. Instalação

Requisitos: Python 3.10+, Node.js 24+, Git e MySQL/MariaDB (o do XAMPP serve).

### 8.1 Primeira instalação (Windows, PowerShell)

Inicie o **MySQL** no painel do XAMPP e execute:

```powershell
git clone https://github.com/Emerson-Ripardo/helpdesk_typescript-nodejs.git
cd helpdesk_typescript-nodejs
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
npm.cmd ci
Copy-Item .env.example .env
```

Ajuste o arquivo `.env` (seção 9). Depois siga **um** dos cenários.

**A) Já existe o banco `helpdesk` com contas e chamados.** Faça backup e execute:

```powershell
npm.cmd run db:setup
```

Os dados e as senhas são preservados. O comando pode ser repetido.

**B) Instalação nova, sem nenhuma conta.** O `db:setup` cria as tabelas, mas **não cria usuários**. Use um nome de banco diferente de `helpdesk` no `.env` (por exemplo `DB_NAME=helpdesk_flf`) e execute:

```powershell
npm.cmd run db:seed
```

| E-mail | Perfil | Senha inicial |
| --- | --- | --- |
| admin@helpdesk.local | Administrador | Senha@123 |
| rafael@helpdesk.local | Técnico | Senha@123 |
| marina@helpdesk.local | Solicitante | Senha@123 |

Antes de usar de verdade: entre como administrador, crie a sua conta de administrador, entre com ela e desative as três contas acima. Essa senha é pública.

### 8.2 Executar

```powershell
npm.cmd run build
npm.cmd start
```

Acesse http://localhost:3001. Deixe a janela aberta; `Ctrl+C` encerra.

Para desenvolvimento, use `npm.cmd run dev` e acesse http://localhost:5173.

Depois de compilado, o servidor roda sem Node: `.venv\Scripts\python -m server.app`.

### 8.3 Ambiente de teste

Para testar sem tocar nos dados reais, troque **os dois bancos** no `.env`:

```
DB_NAME=helpdesk_demo
CONTROLE_DB=data/teste.db
```

Depois execute `npm.cmd run db:seed` e `npm.cmd start`.

> Nunca use o mesmo arquivo SQLite com bancos MySQL diferentes: as contas são vinculadas pelo número do usuário, e o histórico seria atribuído à pessoa errada.

### 8.4 Atualizar

Pare o servidor e execute na pasta do projeto:

```powershell
git switch main
git pull
.venv\Scripts\python -m pip install -r requirements.txt
npm.cmd ci
npm.cmd run db:setup
npm.cmd run build
npm.cmd start
```

### 8.5 Linux

Os passos são os mesmos, trocando `.venv\Scripts\python` por `.venv/bin/python`, `npm.cmd` por `npm` e `Copy-Item` por `cp`.

## 9. Configuração

Variáveis do arquivo `.env`:

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `PORT` | 3001 | Porta do servidor |
| `HOST` | 0.0.0.0 | Use `127.0.0.1` para aceitar só o próprio computador |
| `DB_HOST` | 127.0.0.1 | Servidor MySQL |
| `DB_PORT` | 3306 | Porta do MySQL |
| `DB_USER` | root | Usuário do MySQL |
| `DB_PASSWORD` | vazio | Senha do MySQL |
| `DB_NAME` | helpdesk | Banco dos chamados (letras, números e `_`) |
| `SESSION_HOURS` | 8 | Duração da sessão, de 1 a 168 horas |
| `CONTROLE_DB` | `data/database_controle.db` | Arquivo SQLite dos equipamentos |
| `PYTHON_BINARY` | `.venv` ou `python` | Python usado pelos comandos `npm` |
| `SLA_WORKER_ENABLED` | não definido | Com `1`, os atrasos só são verificados pelo comando de SLA |

**Alertas de atraso:** por padrão são verificados quando alguém consulta as notificações. Para verificar em horários fixos, agende `.venv\Scripts\python -m server.console sla` no Agendador de Tarefas do Windows e só então defina `SLA_WORKER_ENABLED=1`.

**Equipamentos já cadastrados no Controle antigo:** com o servidor parado, copie o seu `database_controle.db` para `data/` antes de iniciar, mantendo uma cópia de segurança.

## 10. Manual do usuário

### Entrar
Informe e-mail e senha. Não há cadastro público nem recuperação de senha: fale com o administrador.

### Solicitante
1. **Novo chamado:** escolha o setor, descreva o problema, a prioridade e, se quiser, a categoria ou um agendamento.
2. **Meus chamados:** acompanhe o andamento e responda às mensagens.
3. **Avaliações:** avalie os atendimentos concluídos.

Para enviar vários problemas de uma vez, use **Abrir vários chamados** na tela de novo chamado.

### Técnico
1. **Chamados:** escolha uma visão (sem responsável, meus atendimentos, prazo próximo ou vencido, agendados, concluídos por mim).
2. Abra o chamado e use **Assumir chamado**.
3. Envie observações ao usuário; ao terminar, **Marcar como concluído**.
4. Se necessário, use **Transferir / encaminhar** ou **Escalonar prioridade**.
5. **Demandas fixas** e **Ranking** ficam no menu.

### Administrador
- **Painel:** indicadores e atalhos.
- **Usuários e técnicos:** cadastro, edição e desativação. Senha com no mínimo 8 caracteres.
- **Chamados:** busca e filtros; no detalhe, editar, excluir, reabrir (mudando o status) e pausar o SLA.
- **Relatórios:** escolha o período e o critério; exporte CSV, imprima e decida as revisões de avaliação.

### Controle de equipamentos
Clique em **Controle de equipamentos** (no celular, em **Mais**). Para voltar, clique em **Sistema de chamados**.

Ordem recomendada no primeiro uso:

1. **Cadastros:** confira categorias, unidades e setores.
2. **Equipamentos:** em "Cadastrar equipamento", informe categoria, marca, número de série, unidade e setor.
3. **Movimentações:** em "Registrar movimentação", escolha o equipamento e o tipo.

Em **Equipamentos → Detalhes** é possível editar, mudar o status e ver o histórico. Em **Movimentações → Corrigir**, ajusta-se o nome e o telefone de quem recebeu.

## 11. API

Rotas protegidas exigem o cabeçalho `Authorization: Bearer TOKEN`, obtido no login. Erros têm o formato `{"mensagem": "..."}`.

### Chamados e administração

| Método e rota | Finalidade |
| --- | --- |
| `GET /api` | Estado da API (sem login) |
| `GET /api/health`, `GET /banco` | Conexão com o banco (sem login) |
| `POST /api/auth/login` | `{email, senha}` → `{token, usuario}` |
| `GET /api/auth/me`, `POST /api/auth/logout` | Sessão |
| `GET /api/config` | Setores, categorias, prioridades e status |
| `GET`, `POST /api/chamados` | Listar e criar |
| `POST /api/chamados/lote` | `{chamados: [...]}`, de 1 a 20 |
| `GET /api/chamados/avaliacoes-pendentes` | Pendências do solicitante |
| `GET`, `PUT`, `DELETE /api/chamados/{id}` | Detalhar; editar e excluir (admin) |
| `POST /api/chamados/{id}/acoes` | `acao`: `responder`, `assumir`, `resolver`, `transferir`, `escalonar`, `pausar_sla`, `agendar`, `avaliar`, `revisar_avaliacao` |
| `GET /api/usuarios/tecnicos` | Técnicos ativos |
| `GET`, `POST /api/usuarios`; `PUT`, `DELETE /api/usuarios/{id}` | Usuários (admin) |
| `GET`, `POST /api/demandas`; `POST /api/demandas/{id}/acoes` | Demandas (`assumir`, `concluir`) |
| `GET /api/notificacoes`; `POST /api/notificacoes/ler`; `POST /api/notificacoes/{id}/ler` | Notificações |
| `GET /api/painel` | Indicadores |
| `GET /api/ranking` (`?ver=setores`) | Ranking do mês |
| `GET /api/relatorios` | `inicio`, `fim`, `criterio=abertura\|conclusao`, `formato=csv` (admin) |
| `POST /api/avaliacoes/revisoes/{id}` | `{decision: "aceita" \| "recusada"}` (admin) |

Filtros de `GET /api/chamados`: `q`, `status`, `setor`, `urgencia`, `categoria`, `meus=1`, `agendados=1|0`, `visao=fila|meus|sla|agendados|concluidos` (equipe) e `pagina` (30 por página, resposta `{items, total}`).

Agendamento usa `agendado_para: "AAAA-MM-DDTHH:mm"` (Brasília).

### Equipamentos (técnico e administrador)

Prefixo: `/api/controle`.

| Método e rota | Finalidade |
| --- | --- |
| `GET /dashboard` | Totais e movimentações (`limite`) |
| `GET`, `POST /equipamentos` | Listar (`categoria`, `status`, `busca`, `unidade_atual`, `setor_atual`) e cadastrar |
| `GET`, `PATCH`, `DELETE /equipamentos/{id}` | Detalhar, editar e inativar |
| `GET /equipamentos/{id}/movimentacoes` | Histórico |
| `GET`, `POST /movimentacoes` | Listar (`tipo`, `categoria`, `busca`) e registrar |
| `GET`, `PATCH /movimentacoes/{id}` | Detalhar e corrigir quem recebeu |
| `GET /movimentacoes/tipos` | Tipos aceitos |
| `GET /usuarios/me/movimentacoes` | Movimentações feitas por mim |
| `GET`, `POST /categorias`; `PATCH`, `DELETE /categorias/{id}` | Categorias |
| `GET`, `POST /unidades`; `PATCH`, `DELETE /unidades/{id}` | Unidades |
| `GET`, `POST /setores`; `PATCH`, `DELETE /setores/{id}` | Setores |
| `GET`, `POST /icones` | Ícones |

Campos para cadastrar equipamento: `categoria`, `marca`, `num_serie`, `unidade_origem`, `setor_origem`, `icone` (opcional).

Campos para movimentar: `id_periferico`, `tipo_transfer`, `responsavel` (obrigatórios); `tel_responsavel`, `responsavel_destino`, `tel_responsavel_destino`, `unid_dest`, `setor_dest`, `observacao` (opcionais).

## 12. Segurança

- Senhas com bcrypt; sessões com token aleatório, do qual só o hash é gravado.
- Limite de 20 tentativas de login por IP a cada 15 minutos.
- Permissões verificadas no servidor.
- Cabeçalhos `Content-Security-Policy`, `X-Content-Type-Options` e `Referrer-Policy`.
- O servidor entrega apenas a página e arquivos de imagem, estilo, script e fonte; `.env` e código-fonte não são servidos.
- O CSV é protegido contra injeção de fórmulas.

Cuidados na implantação:

- O servidor usa **HTTP, sem criptografia**, e por padrão aceita conexões da rede. Para uso por várias máquinas, coloque-o atrás de um proxy com HTTPS. Não o exponha diretamente à internet.
- No MySQL, use um usuário com senha e acesso restrito ao banco do sistema, em vez de `root`.
- **Nunca envie `.env` nem arquivos de banco para o GitHub.** O repositório é público.
- O repositório público `Controle-API` contém um arquivo de banco com uma conta de administrador e o hash da senha. Recomenda-se removê-lo (inclusive do histórico) e trocar essa senha onde ela for usada.

## 13. Backup e manutenção

São **dois bancos**; faça backup de ambos.

```powershell
# MySQL do XAMPP (ajuste o nome do banco; peça a senha com -p, se houver)
C:\xampp\mysql\bin\mysqldump.exe -u root --result-file=backup-helpdesk.sql helpdesk

# Equipamentos: com o servidor parado
Copy-Item data\database_controle.db backup-controle.db
```

Guarde as cópias fora da pasta do projeto.

| Comando | Função |
| --- | --- |
| `npm.cmd run db:setup` | Cria ou atualiza as tabelas sem apagar dados |
| `npm.cmd run db:seed` | O mesmo, mais as contas de demonstração (recusado no banco `helpdesk`) |
| `npm.cmd run sla:check` | Gera os alertas de atraso |

## 14. Testes

```powershell
npm.cmd test                  # Python: regras e rotas, sem MySQL
npm.cmd run typecheck         # tipos da interface
npm.cmd run test:web          # interface
npm.cmd run test:integration  # exige MySQL; usa o banco helpdesk_typescript_test
```

### Situação na entrega

| Verificação | Situação |
| --- | --- |
| 15 testes Python (inclui o controle de equipamentos em SQLite real) | Passaram |
| Comparação das regras de chamados entre a versão PHP e a Python, com banco simulado | Sem divergências |
| Telas no navegador, com MySQL e login simulados e compilação alternativa | Verificadas |
| Servidor com MySQL real | **Não testado** |
| `typecheck`, `build`, `test:web`, `test:integration` | **Não executados** |

Antes de usar em produção, execute os quatro comandos em um computador com Node e MySQL e faça o roteiro abaixo no ambiente de teste (seção 8.3):

1. Como solicitante, abra um chamado.
2. Como técnico, assuma, responda e conclua.
3. Como solicitante, avalie.
4. Como administrador, confira o relatório e crie um usuário.
5. Cadastre um equipamento, registre um empréstimo e o retorno, e confira o histórico.

## 15. Solução de problemas

| Sintoma | O que fazer |
| --- | --- |
| "Compile o React com npm run build antes de iniciar." | Execute `npm.cmd run build` |
| "Erro interno. Verifique o banco..." | Confira se o MySQL está ligado e o `.env`; execute `npm.cmd run db:setup` |
| PowerShell bloqueia o `npm` | Use `npm.cmd` |
| `python` não é reconhecido | Instale o Python marcando "Add Python to PATH" ou defina `PYTHON_BINARY` |
| Porta 3001 em uso | Encerre o servidor antigo ou mude `PORT` |
| "E-mail ou senha incorretos" em instalação nova | O `db:setup` não cria contas; veja 8.1, cenário B |
| "Muitas tentativas" | Aguarde 15 minutos ou reinicie o servidor |
| Técnico não recebe notificações | Cadastre o setor dele |
| Formulário de equipamento sem unidades | Crie unidade e setor em **Cadastros** |
| `git pull`: "not a git repository" | A pasta veio de um ZIP; faça `git clone` e copie o `.env` e a pasta `data/` |
| `git pull`: "local changes would be overwritten" | `git stash`, `git pull` e, se quiser as alterações de volta, `git stash pop` |

## 16. Limitações conhecidas

- A movimentação não confere o status atual: é possível, por exemplo, emprestar um equipamento inativo ou já emprestado. Confira o status antes de registrar.
- O número de série pode se repetir.
- O total "Em uso" da tela de equipamentos inclui os transferidos.
- A data das movimentações usa o relógio do computador onde o servidor roda.
- Categorias e setores dos chamados são fixos no código (`server/core.py`).
- Não há recuperação de senha nem troca de senha pelo próprio usuário.
- Não há tela para cadastrar ícones de equipamento.
- O limite de tentativas de login é zerado ao reiniciar o servidor.
- Sistemas externos que usavam a API antiga do Controle precisam ser adaptados.
