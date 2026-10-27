-- Executar uma vez no banco helpdesk após schema_features_update.sql.
CREATE TABLE demandas_fixas (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  setor VARCHAR(60) NOT NULL,
  titulo VARCHAR(150) NOT NULL,
  descricao TEXT NOT NULL,
  status ENUM('aberta','andamento','resolvida') NOT NULL DEFAULT 'aberta',
  publicada_por INT NULL,
  atendente_id INT NULL,
  criada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  assumida_em DATETIME NULL,
  resolvida_em DATETIME NULL,
  KEY idx_demanda_setor_status (setor,status,criada_em),
  KEY idx_demanda_atendente (atendente_id,status),
  CONSTRAINT fk_demanda_publicador FOREIGN KEY (publicada_por) REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT fk_demanda_atendente FOREIGN KEY (atendente_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
