-- Execute uma vez no banco helpdesk depois de aplicar schema_update.sql.
-- Compatível com a estrutura existente (chamados, usuários e respostas).
ALTER TABLE chamados
  ADD COLUMN equipe VARCHAR(80) NULL AFTER setor,
  ADD COLUMN primeira_resposta_em DATETIME NULL AFTER resolvido_em,
  ADD COLUMN sla_primeira_resposta_em DATETIME NULL AFTER primeira_resposta_em,
  ADD COLUMN sla_resolucao_em DATETIME NULL AFTER sla_primeira_resposta_em,
  ADD COLUMN sla_pausado_em DATETIME NULL AFTER sla_resolucao_em,
  ADD COLUMN sla_pausado_segundos INT NOT NULL DEFAULT 0 AFTER sla_pausado_em,
  ADD COLUMN reaberturas INT NOT NULL DEFAULT 0 AFTER sla_pausado_segundos;

CREATE TABLE notificacoes (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  chamado_id INT NULL,
  tipo VARCHAR(40) NOT NULL,
  mensagem VARCHAR(255) NOT NULL,
  criada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  lida_em DATETIME NULL,
  alerta_atraso_id INT AS (IF(tipo='atrasado', chamado_id, NULL)) STORED,
  UNIQUE KEY uq_notif_atraso (usuario_id, alerta_atraso_id),
  KEY idx_notif_tipo (usuario_id, chamado_id, tipo),
  KEY idx_notif_usuario (usuario_id, lida_em, criada_em),
  CONSTRAINT fk_notif_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_notif_chamado FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE auditoria_chamados (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  chamado_id INT NOT NULL,
  ator_id INT NULL,
  acao VARCHAR(50) NOT NULL,
  status_anterior VARCHAR(30) NULL,
  status_novo VARCHAR(30) NULL,
  tecnico_anterior_id INT NULL,
  tecnico_novo_id INT NULL,
  detalhes TEXT NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_auditoria_chamado (chamado_id, criado_em),
  CONSTRAINT fk_auditoria_chamado FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE CASCADE,
  CONSTRAINT fk_auditoria_ator FOREIGN KEY (ator_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE avaliacoes (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  chamado_id INT NOT NULL,
  usuario_id INT NOT NULL,
  tecnico_id INT NULL,
  nota TINYINT NOT NULL,
  status ENUM('ativa','removida') NOT NULL DEFAULT 'ativa',
  comentario TEXT NULL,
  revisao_solicitada_em DATETIME NULL,
  motivo_revisao TEXT NULL,
  criada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_avaliacao_chamado (chamado_id),
  CONSTRAINT chk_avaliacao_nota CHECK (nota BETWEEN 1 AND 5),
  CONSTRAINT fk_avaliacao_chamado FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE CASCADE,
  CONSTRAINT fk_avaliacao_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_avaliacao_tecnico FOREIGN KEY (tecnico_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE avaliacao_revisoes (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  avaliacao_id INT NOT NULL,
  solicitado_por INT NOT NULL,
  motivo TEXT NOT NULL,
  status ENUM('pendente','aceita','recusada') NOT NULL DEFAULT 'pendente',
  revisado_por INT NULL,
  revisado_em DATETIME NULL,
  CONSTRAINT fk_rev_avaliacao FOREIGN KEY (avaliacao_id) REFERENCES avaliacoes(id) ON DELETE CASCADE,
  CONSTRAINT fk_rev_solicitante FOREIGN KEY (solicitado_por) REFERENCES usuarios(id),
  CONSTRAINT fk_rev_revisor FOREIGN KEY (revisado_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE auditoria_admin (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ator_id INT NULL,
  acao VARCHAR(80) NOT NULL,
  detalhes TEXT NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_auditoria_admin (criado_em),
  CONSTRAINT fk_admin_auditoria_ator FOREIGN KEY (ator_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Prazos iniciais: alta 4h/24h, média 8h/48h, baixa 16h/120h.
UPDATE chamados SET
  sla_primeira_resposta_em = DATE_ADD(criado_em, INTERVAL CASE urgencia WHEN 'alta' THEN 4 WHEN 'media' THEN 8 ELSE 16 END HOUR),
  sla_resolucao_em = DATE_ADD(criado_em, INTERVAL CASE urgencia WHEN 'alta' THEN 24 WHEN 'media' THEN 48 ELSE 120 END HOUR)
WHERE sla_primeira_resposta_em IS NULL;
