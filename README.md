# Helpdesk com React e TypeScript

Migração do projeto PHP de `C:\xampp\htdocs\Helpdesk` para `C:\Users\Servidor\helpdesk-backend`, com API em Node.js/Express, MySQL/MariaDB e front em **React + TypeScript + Vite**. O projeto PHP original foi preservado. A interface React reutiliza as logos, as cores e os estilos do original, com menu lateral no desktop, navegação inferior no celular e tabelas que viram cartões em telas pequenas.

## Testar agora neste computador

O `.env` utiliza a porta **3001** e o banco original **helpdesk**, compartilhado com o projeto PHP. A porta 3000 já estava ocupada por outro servidor. Para ativar o login em Node.js, foi acrescentada a tabela `sessoes`. Os usuários, senhas e chamados existentes foram mantidos. Entre com as mesmas credenciais utilizadas no Helpdesk original.

1. No XAMPP, inicie **MySQL**. O Apache não é necessário para esta versão.
2. Abra o PowerShell:

   ```powershell
   cd C:\Users\Servidor\helpdesk-backend
   npm install
   npm run dev
   ```

3. Acesse **http://127.0.0.1:5173** para desenvolver o React. O comando inicia a API na porta **3001** e o Vite na porta **5173**, com atualização automática das telas. Se os serviços já estiverem em execução, basta abrir o endereço. Para encerrar os dois processos iniciados no terminal, use `Ctrl+C`.

Após `npm run build`, a API também serve a versão compilada do front em **http://localhost:3001**. Esse é o endereço utilizado com `npm start`; nesse modo não é necessário iniciar o Vite.

### Acessar pelo celular na rede local

O Vite aceita conexões da rede local na porta 5173. Mantenha `npm run dev` em execução e conecte o celular à mesma rede do computador. No navegador do celular, use `http://IP-DO-COMPUTADOR:5173`. Para descobrir o IPv4 do adaptador conectado, execute `ipconfig` no computador. O endereço pode mudar quando a conexão for renovada. Se o Windows solicitar acesso de rede para o Node.js, permita na rede privada utilizada para o teste. Redes de convidados ou com isolamento entre dispositivos podem impedir a conexão.

As contas abaixo são criadas por `db:seed` **somente para instalações de demonstração**. Elas não substituem as contas do banco original. Não execute `db:seed` no banco original apenas para testar o login; use uma instalação separada para demonstração.

| Perfil | E-mail | Senha de demonstração |
| --- | --- | --- |
| Administrador | admin@helpdesk.local | Senha@123 |
| Técnico | rafael@helpdesk.local | Senha@123 |
| Usuário | marina@helpdesk.local | Senha@123 |

As contas de demonstração são apenas para testes locais. Troque suas senhas antes de disponibilizar o sistema a outras pessoas.

## Instalar do zero

Requer **Node.js 24 ou superior** (com npm) e MySQL/MariaDB. Foi validado com Node 24 e MariaDB 10.4 do XAMPP.

```powershell
cd C:\Users\Servidor\helpdesk-backend
npm ci
Copy-Item .env.example .env  # somente se ainda não houver .env
# Edite .env com os dados do seu MySQL.
# Para esta instalação de demonstração, use um banco separado:
# DB_NAME=helpdesk_typescript
npm run db:seed
npm run dev
```

`npm run db:setup` cria o banco indicado por `DB_NAME`, as tabelas, os campos faltantes e a tabela de sessões. Pode ser repetido. `npm run db:seed` também cria as três contas de demonstração se seus e-mails ainda não existirem; não redefine senhas de contas existentes. O usuário do MySQL precisa de permissões para criar o banco/tabelas e alterar a estrutura.

`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` e `PORT` ficam no `.env`. O arquivo não deve ser versionado. A configuração padrão usa o horário de São Paulo (UTC−03:00), como o projeto original.

## Abrir vários chamados de uma vez

Em **Novo chamado**, clique em **Abrir vários chamados**. Preencha assunto, descrição, setor e prioridade de cada item. Use **Adicionar outro chamado**, **Duplicar** e **Remover** para montar o grupo, com limite de 20 chamados por envio. Administradores também podem escolher o solicitante do grupo.

Clique em **Abrir N chamados** para enviar. Cada chamado recebe seu próprio número, histórico e notificações. Se algum item for inválido, nenhum chamado do grupo será salvo; corrija o item indicado e tente novamente. Ao finalizar, a confirmação oferece um link para cada chamado criado.

## Agendar chamados

Em **Novo chamado**, marque **Agendar para uma data e horário** e preencha a data e o horário de Brasília. Na abertura em grupo, cada chamado pode ter seu próprio agendamento. Datas passadas ou inválidas são recusadas.

O chamado é salvo imediatamente com identificação **Agendado**, mas fica separado da fila disponível até o horário escolhido. O prazo de atendimento (SLA) parte desse horário. A disponibilidade é calculada no banco a cada consulta, sem depender de cron ou de um processo estar ativo na hora exata; as telas abertas atualizam no horário de liberação. Na fila, consulte **Próximos agendamentos**, ou filtre **Disponibilidade → Agendados** na lista de chamados.

Nos detalhes, o solicitante ou administrador pode **Alterar agendamento** ou **Cancelar agendamento e liberar agora**, enquanto o chamado estiver em espera e sem técnico. Toda alteração fica no histórico e notifica a equipe. Após um técnico assumir, o agendamento não pode ser alterado.

A instalação atual já recebeu a migração. Em outra instalação existente, execute `npm run db:agendamento` antes de iniciar a versão atualizada. O comando acrescenta somente o campo opcional `chamados.agendado_para` e seu índice; pode ser repetido e não recria usuários ou chamados. Novas instalações também recebem o campo em `db:setup`.

## Roteiro manual

1. Entre como **usuário** e abra um chamado com assunto, setor, prioridade e descrição. A abertura não solicita categoria; o backend mantém o valor padrão `Software` para compatibilidade com o banco existente.
2. Saia e entre como **técnico**. Abra o chamado e clique em **Assumir chamado**. Envie uma resposta e conclua o atendimento. A conclusão credita 20/30/50 pontos para prioridade baixa/média/alta.
3. Entre novamente como usuário: confira a resposta e as notificações. Nos chamados concluídos, clique em **Avaliar** na lista ou em **Avaliar atendimento** no topo dos detalhes. O atalho leva ao cartão **Avalie o atendimento**, logo após a conversa, com notas de 1 a 5 e comentário opcional. É possível atualizar a avaliação ou solicitar revisão.
4. Entre como **administrador**: confira o painel, cadastre/edite usuários, transfira chamados, pause/retome o SLA, reabra chamados e confira o histórico.
5. Em **Demandas fixas**, publique uma atividade. Entre como técnico do mesmo setor, assuma e conclua. Essas demandas não geram pontos.
6. Abra **Ranking** e **Relatórios**; filtre o período, exporte CSV e use **Imprimir / salvar PDF**. As médias de avaliação são gerais; os indicadores de chamados respeitam o período.

Um usuário só pode acessar seus próprios chamados; técnicos e administradores acessam a fila. Demandas e ranking são restritos à equipe, como nas rotas PHP. Demandas ficam limitadas ao setor do perfil, exceto para administradores.

O solicitante não pode assumir o próprio chamado, mesmo sendo técnico ou administrador. A interface oculta o botão de assumir nesses casos e exclui o solicitante das opções de técnico; a API também bloqueia tentativas pela abertura, transferência e edição administrativa.

## Testes automatizados

```powershell
npm run typecheck
npm test
npm run test:integration
npm run test:web
```

- `typecheck`: verifica os tipos do backend e da interface.
- `test`: compila e executa 4 testes unitários de validação, SLA, pontos, tokens e CSV.
- `test:integration`: compila e executa 18 cenários HTTP com MariaDB real, incluindo agendamento, liberação por horário, autorização para reagendar, abertura em lote, reversão completa em caso de erro, abertura sem categoria, bloqueio de atendimento ao próprio chamado, autorização, chamados concorrentes, conclusão sem pontos duplicados, SLA, avaliações, revisões, notificações, usuários, demandas e logout.
- `test:web`: verifica o carregamento dos módulos no Vite e o encaminhamento das rotas da API, sem precisar de MySQL. Evita que o arquivo `web/api.ts` seja confundido com uma requisição ao backend.

O teste de integração força o banco **helpdesk_typescript_test**, independentemente do `DB_NAME` no `.env`, e utiliza as credenciais MySQL configuradas. Cria e remove somente os registros de teste da execução; o banco vazio permanece disponível. O banco original `helpdesk` e o banco de demonstração não são usados por esses testes.

Para executar a versão compilada:

```powershell
npm run build
npm start
```

No modo `dev`, alterações em `web/` aparecem automaticamente pelo Vite (porta 5173), e alterações em `src/` reiniciam a API. Para atualizar a versão compilada na porta 3001, execute `npm run build:web` e atualize o navegador. O resultado do front fica em `dist-web/`, e o backend compilado fica em `dist/`.

Comandos separados: `npm run dev:api` inicia só a API; `npm run dev:web` inicia só o React. `vite.config.ts` encaminha `/api` e `/banco` da porta 5173 para a porta definida em `PORT` no `.env`.

## Organização do front React

| Arquivo | Responsabilidade |
| --- | --- |
| `web/main.tsx` | Entrada do React e tratamento de erros de renderização |
| `web/App.tsx` | Login, sessão, tema, layout, navegação e seleção de páginas |
| `web/components.tsx` | Campos, formulários, cartões, tabelas, indicadores e relógios de SLA |
| `web/pages.tsx` | Painel, fila, lista, criação e detalhe de chamados |
| `web/ticket-schedule.tsx` | Campos, detalhes e atualização automática dos agendamentos |
| `web/bulk-tickets.tsx` | Formulário para abertura de vários chamados em um envio |
| `web/admin-pages.tsx` | Usuários, demandas, ranking, notificações e relatórios |
| `web/api.ts` | Requisições autenticadas, tokens e exportação CSV |
| `web/state.tsx` | Contexto compartilhado e hooks de carregamento/navegação |
| `web/types.ts` | Tipos dos dados utilizados pelas telas |
| `web/styles.css` | Adaptações do visual original e regras para celular |
| `web/index.html` | Documento de entrada do Vite |

Os estilos originais ficam em `public/assets/style.css` e `public/assets/extra.css`; os comportamentos são componentes e hooks React, sem a antiga montagem de telas por `innerHTML`. O menu "Mais" do celular oferece todas as páginas, com diálogo nativo, foco contido e fechamento por Escape. Os formulários exibem erros, contador de texto e estado de envio. O tema é guardado em `localStorage`; a sessão continua usando o token da API em `sessionStorage`.

## Testar a API no PowerShell

```powershell
Invoke-RestMethod http://localhost:3001/api/health

$login = Invoke-RestMethod http://localhost:3001/api/auth/login `
  -Method Post -ContentType 'application/json' `
  -Body (@{ email='admin@helpdesk.local'; senha='Senha@123' } | ConvertTo-Json)

$headers = @{ Authorization = "Bearer $($login.token)" }
Invoke-RestMethod http://localhost:3001/api/chamados -Headers $headers
Invoke-RestMethod http://localhost:3001/api/painel -Headers $headers
```

Também pode usar Postman/Insomnia. O login devolve `token` e `usuario`. Envie `Authorization: Bearer TOKEN` nas rotas protegidas. O token fica em `sessionStorage` na interface; no banco só é armazenado seu SHA-256, com validade padrão de 8 horas. Logout, desativação e alteração de senha revogam as sessões. Hashes bcrypt PHP (`$2y$`, `$2b$`) são compatíveis.

| Método e rota | Finalidade |
| --- | --- |
| `GET /api`, `GET /api/health`, `GET /banco` | Estado da API / conexão MySQL |
| `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout` | Autenticação |
| `GET /api/config` | Setores, categorias, prioridades e status |
| `GET/POST /api/chamados` | Listar / criar chamados |
| `POST /api/chamados/lote` | Criar de 1 a 20 chamados em uma transação; corpo `{ chamados: [...] }`, resposta `{ ids, total }` |
| `GET/PUT/DELETE /api/chamados/:id` | Detalhar / editar / excluir; edição e exclusão só para admin |
| `POST /api/chamados/:id/acoes` | Ação no chamado |
| `GET /api/usuarios/tecnicos` | Técnicos ativos para transferências |
| `GET/POST /api/usuarios`, `PUT/DELETE /api/usuarios/:id` | Gestão de usuários por admin |
| `GET/POST /api/demandas`, `POST /api/demandas/:id/acoes` | Demandas fixas |
| `GET /api/notificacoes`, `POST /api/notificacoes/ler`, `POST /api/notificacoes/:id/ler` | Notificações e leitura |
| `GET /api/painel`, `GET /api/ranking?ver=tecnicos`, `GET /api/ranking?ver=setores` | Indicadores e ranking mensal |
| `GET /api/relatorios?inicio=2026-10-01&fim=2026-10-31&formato=csv` | Relatório admin (sem `formato=csv`, retorna JSON) |
| `POST /api/avaliacoes/revisoes/:id` | Admin decide revisão com `decision: aceita` ou `recusada` |

Nas ações de chamado, envie `acao`: `responder` (`mensagem`), `assumir`, `resolver`, `transferir` (`novo_tecnico_id` e/ou `equipe`, `motivo_transferencia`), `escalonar` (`motivo_escalonamento`), `pausar_sla`, `avaliar` (`nota`, `comentario`) ou `revisar_avaliacao` (`motivo_revisao`). Demandas aceitam `assumir` e `concluir`.

A abertura individual e cada item do lote aceitam `agendado_para` no formato `AAAA-MM-DDTHH:mm`, em Brasília. Para reagendar, envie `acao: agendar` e `agendado_para` na rota de ações. Para cancelar um agendamento pendente, envie `agendado_para: null`. A listagem aceita `agendados=1` (futuros) ou `agendados=0` (liberados).

A listagem de chamados aceita `q`, `status`, `setor`, `urgencia`, `categoria` e `meus=1` (chamados atribuídos ao usuário atual). Chamados e demandas retornam até 500 registros recentes; notificações, até 200. Os relatórios abrangem todos os chamados do período.

## Banco legado e arquivos migrados

| Origem PHP | Implementação TypeScript |
| --- | --- |
| `auth/`, `includes/auth.php` | `src/routes/auth.ts`, `src/lib/auth.ts` |
| `includes/config.php` | `src/config/database.ts`, `.env` |
| `usuario/`, `atendente/`, `chamados/chamado.php`, `Admin/admin_chamado*` | `src/routes/chamados.ts`, `web/pages.tsx` |
| `Admin/admin_usuarios.php`, `includes/admin_lib.php` | `src/routes/usuarios.ts`, exclusão transacional de chamados |
| `chamados/demandas.php` | `src/routes/demandas.ts` |
| `Admin/admin.php`, `Admin/relatorios.php`, ranking e notificações | `src/routes/operacoes.ts` |
| `scripts/verificar_sla.php` | `src/scripts/verificar-sla.ts` |
| Layout e páginas PHP | `web/App.tsx`, `web/components.tsx`, `web/admin-pages.tsx`, `web/styles.css` |
| Logos, estilos e SQL | `public/assets/`, `database/` |

Os arquivos `.php` não são executados pelo Node. Os links novos usam `/#painel`, `/#chamados`, `/#novo`, `/#usuarios` etc.; URLs antigas com `.php` continuam pertencendo ao projeto XAMPP.

Para usar os dados existentes, primeiro faça backup do banco e importe uma cópia com outro nome pelo phpMyAdmin. Configure `DB_NAME` com o nome da cópia e execute `npm run db:setup`. O script adiciona os campos/tabelas necessários sem importar o dump automaticamente. Se apontar para o banco original, o comando alterará a estrutura dele; prefira uma cópia para validar a migração.

`database/helpdesk-legado.sql` é uma cópia do dump existente, com dados reais antigos. `database/schema.sql` e `database/migrations/` foram preservados como referência. Não importe todos os SQL em sequência: alguns arquivos repetem alterações. Para a versão TypeScript, utilize `db:setup` / `db:seed`.

## SLA e problemas comuns

Os alertas de atraso são gerados ao abrir Notificações. Para verificar por agendamento, execute `npm run sla:check` na pasta do projeto; no Agendador de Tarefas, use essa pasta como diretório inicial. Os alertas não se duplicam por chamado/usuário.

- **`npm` não reconhecido:** abra um terminal novo após instalar Node.js. Neste computador também pode usar `& 'C:\Program Files\nodejs\npm.cmd' run dev`.
- **PowerShell bloqueia `npm.ps1`:** use `npm.cmd` no lugar de `npm`.
- **Porta em uso:** altere `PORT` no `.env` e acesse a porta escolhida.
- **Conexão recusada:** inicie MySQL no XAMPP e confira `DB_HOST`/`DB_PORT`.
- **Acesso negado ao MySQL:** confira usuário, senha e permissões em `.env`.
- **Tabela/coluna inexistente:** confira `DB_NAME` e execute `npm run db:setup`.
- **Login de demonstração falha:** execute `npm run db:seed`; contas que já existiam mantêm suas senhas anteriores.

A configuração entregue é para desenvolvimento local. Antes de hospedar publicamente, configure HTTPS e as credenciais adequadas ao ambiente.
#   H e l p d e s k _ T y p e s c r i p t - N o d e J S  
 