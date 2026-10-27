-- ============================================================
-- schema_update.sql
-- Rode UMA vez no banco "helpdesk" antes de usar esta versão.
-- Adiciona o campo SETOR (de onde vem o chamado / onde o usuário trabalha).
-- Os status continuam gravados como 'aberto', 'andamento' e 'resolvido';
-- na tela eles aparecem como "Em espera", "Em andamento" e "Concluído".
-- ============================================================

-- Setor do usuário (usado como valor padrão ao abrir um chamado)
ALTER TABLE usuarios ADD COLUMN setor VARCHAR(60) NULL AFTER perfil;

-- Setor de origem do chamado
ALTER TABLE chamados ADD COLUMN setor VARCHAR(60) NOT NULL DEFAULT 'Suporte de T.I' AFTER usuario_id;

-- ------------------------------------------------------------
-- SE VOCÊ JÁ RODOU A VERSÃO ANTERIOR deste arquivo (com os setores
-- antigos), NÃO rode os dois ALTER acima de novo. Rode só o bloco
-- abaixo: ajusta o padrão e converte os setores antigos para os novos.
-- (Em instalação nova ele é inofensivo; pode rodar tudo junto.)
-- ------------------------------------------------------------
ALTER TABLE chamados MODIFY COLUMN setor VARCHAR(60) NOT NULL DEFAULT 'Suporte de T.I';
UPDATE chamados SET setor = 'Suporte de T.I'
 WHERE setor NOT IN ('Suporte de T.I','Suporte de T.E','Desenvolvimento','Comunicação','Manutenção/Eletrônica','Fotografia','Gestão de Ativos','Monitoria de Laboratório','Edição','Landing Page');
UPDATE usuarios SET setor = NULL
 WHERE setor IS NOT NULL
   AND setor NOT IN ('Suporte de T.I','Suporte de T.E','Desenvolvimento','Comunicação','Manutenção/Eletrônica','Fotografia','Gestão de Ativos','Monitoria de Laboratório','Edição','Landing Page');
