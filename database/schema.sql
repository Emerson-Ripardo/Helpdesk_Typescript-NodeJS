-- HelpDesk: estrutura + dados iniciais (MySQL 5.7+/MariaDB, utf8mb4)
CREATE DATABASE IF NOT EXISTS helpdesk CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE helpdesk;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  senha_hash VARCHAR(255) NOT NULL,
  perfil ENUM('usuario','atendente','admin') NOT NULL DEFAULT 'usuario',
  pontos INT NOT NULL DEFAULT 0,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS chamados (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  atendente_id INT NULL,
  assunto VARCHAR(150) NOT NULL,
  categoria VARCHAR(40) NOT NULL,
  urgencia ENUM('baixa','media','alta') NOT NULL DEFAULT 'media',
  descricao TEXT NOT NULL,
  status ENUM('aberto','andamento','resolvido') NOT NULL DEFAULT 'aberto',
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolvido_em DATETIME NULL,
  agendado_para DATETIME NULL DEFAULT NULL,
  INDEX idx_chamados_agendamento (agendado_para),
  INDEX (status, atendente_id),
  INDEX (usuario_id),
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id),
  FOREIGN KEY (atendente_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS respostas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  chamado_id INT NOT NULL,
  usuario_id INT NOT NULL,
  mensagem TEXT NOT NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE CASCADE,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS pontos_historico (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  chamado_id INT NULL,
  pontos INT NOT NULL,
  motivo VARCHAR(120) NOT NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (usuario_id, criado_em),
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id),
  FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Contas iniciais (senha de todas: Senha@123 — troque após o primeiro acesso)
INSERT IGNORE INTO usuarios (id, nome, email, senha_hash, perfil, pontos) VALUES
 (1, 'Carlos Souza',  'admin@helpdesk.local',     '$2b$12$o5a1BwZFOwyeRn3nVp9dM.FERmrLvDtOTHDaDI/mQPJ5KcmnB2YjO', 'admin',     0),
 (2, 'Rafael Lima',   'rafael@helpdesk.local',    '$2b$12$o5a1BwZFOwyeRn3nVp9dM.FERmrLvDtOTHDaDI/mQPJ5KcmnB2YjO', 'atendente', 0),
 (3, 'Beatriz Nunes', 'beatriz@helpdesk.local',   '$2b$12$o5a1BwZFOwyeRn3nVp9dM.FERmrLvDtOTHDaDI/mQPJ5KcmnB2YjO', 'atendente', 20),
 (4, 'Marina Costa',  'marina@helpdesk.local',    '$2b$12$o5a1BwZFOwyeRn3nVp9dM.FERmrLvDtOTHDaDI/mQPJ5KcmnB2YjO', 'usuario',   0);

INSERT IGNORE INTO chamados (id, usuario_id, atendente_id, assunto, categoria, urgencia, descricao, status, resolvido_em) VALUES
 (1, 4, 2,    'Impressora do 2º andar não imprime', 'Hardware',       'media', 'A fila fica travada e nada sai. Já reiniciei o computador.', 'andamento', NULL),
 (2, 4, NULL, 'Sem acesso ao e-mail',               'Acesso e senha', 'alta',  'Aparece erro de senha incorreta desde hoje cedo.',          'aberto',    NULL),
 (3, 4, 3,    'Wi-Fi cai na sala de reunião',       'Rede',           'baixa', 'A conexão cai a cada 10 minutos.',                          'resolvido', NOW());

INSERT IGNORE INTO respostas (id, chamado_id, usuario_id, mensagem) VALUES
 (1, 1, 2, 'Vou verificar o spooler. Pode confirmar o nome da impressora?');

INSERT IGNORE INTO pontos_historico (id, usuario_id, chamado_id, pontos, motivo) VALUES
 (1, 3, 3, 20, 'Chamado resolvido');
