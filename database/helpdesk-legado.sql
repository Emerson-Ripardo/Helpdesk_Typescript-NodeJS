-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Tempo de geração: 07-Out-2026 às 20:24
-- Versão do servidor: 10.4.32-MariaDB
-- versão do PHP: 8.0.30

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Banco de dados: `helpdesk`
--

-- --------------------------------------------------------

--
-- Estrutura da tabela `chamados`
--

CREATE TABLE `chamados` (
  `id` int(11) NOT NULL,
  `usuario_id` int(11) NOT NULL,
  `setor` varchar(60) NOT NULL DEFAULT 'Suporte de T.I',
  `atendente_id` int(11) DEFAULT NULL,
  `assunto` varchar(150) NOT NULL,
  `categoria` varchar(40) NOT NULL,
  `urgencia` enum('baixa','media','alta') NOT NULL DEFAULT 'media',
  `descricao` text NOT NULL,
  `status` enum('aberto','andamento','resolvido') NOT NULL DEFAULT 'aberto',
  `criado_em` datetime NOT NULL DEFAULT current_timestamp(),
  `resolvido_em` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Extraindo dados da tabela `chamados`
--

INSERT INTO `chamados` (`id`, `usuario_id`, `setor`, `atendente_id`, `assunto`, `categoria`, `urgencia`, `descricao`, `status`, `criado_em`, `resolvido_em`) VALUES
(9, 11, 'Suporte de T.I', 15, 'Suporte computador Kauan do Direito', 'Hardware', 'baixa', 'Computador se encontra desligando sozinho', 'resolvido', '2026-10-05 16:33:43', '2026-10-05 16:34:48'),
(10, 11, 'Suporte de T.I', 18, 'Movimentação computador da Clinica Odontologica - Computador da Cris', 'Software', 'baixa', 'Solicito a movimentação dos computador da Cris para a sala da coordenação da Odontologia', 'resolvido', '2026-10-05 16:35:00', '2026-10-05 16:38:43'),
(11, 11, 'Suporte de T.I', 18, 'Movimentação computador da Clinica Odontologica - Computador da Deborah', 'Hardware', 'baixa', 'Solicito a movimentação dos computador da Deborah para a sala da coordenação da Odontologia', 'resolvido', '2026-10-05 16:35:39', '2026-10-05 16:38:22'),
(12, 11, 'Suporte de T.I', 18, 'Movimentação computador da Clinica Odontologica - Computador da Zuila', 'Hardware', 'baixa', 'Solicito a movimentação dos computador da Zuila para a sala da coordenação da Odontologia', 'resolvido', '2026-10-05 16:36:02', '2026-10-05 16:38:09'),
(13, 11, 'Suporte de T.I', 18, 'Movimentação computador da Clinica Odontológica - Computador do Ealber', 'Software', 'baixa', 'Solicito a movimentação dos computador da Ealber para a sala da coordenação da Odontologia', 'resolvido', '2026-10-05 16:37:13', '2026-10-05 16:38:33'),
(14, 11, 'Suporte de T.I', 18, 'Movimentação impressora da Clinica Odontologica', 'Software', 'baixa', 'Solicito a movimentação da impressora  para a sala da coordenação da Odontologia', 'resolvido', '2026-10-05 16:38:40', '2026-10-05 16:39:00'),
(15, 21, 'Suporte de T.I', 16, 'Atualização TOTVS captação', 'Software', 'baixa', 'atualização TOTVS pc da capção', 'resolvido', '2026-10-05 16:57:01', '2026-10-05 17:02:17'),
(16, 21, 'Suporte de T.I', 16, 'Atualização TOTVS mesanino', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-05 16:57:24', '2026-10-05 17:01:35'),
(17, 21, 'Suporte de T.I', 16, 'Atualização TOTVS dilomação', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-05 16:57:41', '2026-10-05 17:01:42'),
(18, 21, 'Suporte de T.I', 16, 'Atualização TOTVS dilomação', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-05 16:57:58', '2026-10-05 17:01:47'),
(19, 21, 'Suporte de T.I', 16, 'Atualização TOTVS dilomação', 'Software', 'baixa', 'Atualização TOTVS dilomação', 'resolvido', '2026-10-05 16:58:03', '2026-10-05 17:01:52'),
(20, 21, 'Suporte de T.I', 16, 'Atualização TOTVS nead', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-05 16:58:21', '2026-10-05 17:01:58'),
(21, 21, 'Suporte de T.I', 16, 'Atualização TOTVS nead', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-05 16:59:56', '2026-10-05 17:02:03'),
(22, 21, 'Suporte de T.I', 16, 'Atualização TOTVS nead', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-05 17:00:08', '2026-10-05 17:02:06'),
(23, 21, 'Suporte de T.I', 16, 'conserto pc patrimonio', 'Software', 'baixa', 'pc com problema', 'resolvido', '2026-10-05 17:00:43', '2026-10-05 17:02:10'),
(24, 21, 'Suporte de T.I', 16, 'instalação pc patrimoio', 'Software', 'baixa', 'instalação pc', 'resolvido', '2026-10-05 17:01:05', '2026-10-05 17:02:14'),
(25, 21, 'Suporte de T.I', 18, 'Atualização do TOTVS cordenação do direito', 'Software', 'baixa', 'atualização de TOTVS', 'resolvido', '2026-10-06 13:07:47', '2026-10-06 13:11:11'),
(26, 21, 'Suporte de T.I', 18, 'Atualização do TOTVS captação', 'Software', 'baixa', 'Atualização do TOTVS', 'resolvido', '2026-10-06 13:09:10', '2026-10-06 13:11:16'),
(27, 21, 'Suporte de T.I', 18, 'Atualização do TOTVS NEAD', 'Software', 'baixa', 'Atualização do TOTVS', 'resolvido', '2026-10-06 13:10:17', '2026-10-06 13:11:21'),
(28, 21, 'Suporte de T.I', 18, 'Atualização do TOTVS NEAD', 'Software', 'baixa', 'Atualização do TOTVS', 'resolvido', '2026-10-06 13:10:31', '2026-10-06 13:11:29'),
(29, 21, 'Suporte de T.I', 18, 'Atualização do TOTVS NEAD', 'Software', 'baixa', 'Atualização do TOTVS NEAD', 'resolvido', '2026-10-06 13:10:36', '2026-10-06 13:11:33'),
(30, 21, 'Suporte de T.I', 18, 'Atualização do TOTVS mesanino', 'Software', 'baixa', 'Atualização do TOTVS', 'resolvido', '2026-10-06 13:10:59', '2026-10-06 13:11:39'),
(31, 21, 'Suporte de T.I', 16, 'Solicitação de microfone Lab2', 'Software', 'baixa', 'Solicito um microfone para o Lab 2', 'resolvido', '2026-10-06 13:12:34', '2026-10-06 13:15:44'),
(32, 21, 'Suporte de T.I', 18, 'Solicitação de microfone Lab2', 'Software', 'baixa', 'Solicitação de microfone para Lab 2', 'resolvido', '2026-10-06 13:12:46', '2026-10-06 13:14:36'),
(33, 21, 'Suporte de T.I', 16, 'Atualização data e hora pc NEAD', 'Software', 'baixa', 'Atualização data e hora pc', 'resolvido', '2026-10-06 13:17:05', '2026-10-06 13:17:14'),
(34, 11, 'Suporte de T.I', 15, 'Atualização TOTVS cord psicologia', 'Software', 'baixa', 'Atualização TOTVS cord psicologia', 'resolvido', '2026-10-06 13:21:03', '2026-10-06 13:32:04'),
(35, 11, 'Suporte de T.I', 15, 'Atualização TOTVS rh', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-06 13:21:18', '2026-10-06 13:32:10'),
(36, 11, 'Suporte de T.I', 15, 'Atualização TOTVS recepção mezanino', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-06 13:22:00', '2026-10-06 13:32:26'),
(37, 11, 'Suporte de T.I', 15, 'Atualização TOTVS diretoria geral acai', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-06 13:22:32', '2026-10-06 13:32:31'),
(38, 11, 'Suporte de T.I', 15, 'Atualização TOTVS deretoria geral acai', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-06 13:23:18', '2026-10-06 13:32:40'),
(39, 11, 'Suporte de T.I', 15, 'Atualização TOTVS comunicação', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-06 13:23:37', '2026-10-06 13:32:46'),
(40, 11, 'Suporte de T.I', 15, 'Atualização TOTVS comunicação', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-06 13:23:46', '2026-10-06 13:32:51'),
(41, 11, 'Suporte de T.I', 15, 'Atualização TOTVS comunicação', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-06 13:23:55', '2026-10-06 13:32:57'),
(42, 11, 'Suporte de T.I', 15, 'Atualização TOTVS comunicação', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-06 13:24:02', '2026-10-06 13:33:03'),
(43, 11, 'Suporte de T.I', 15, 'Atualização TOTVS ativ complementares', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-06 13:25:20', '2026-10-06 13:33:08'),
(44, 11, 'Suporte de T.I', 15, 'Atualização TOTVS sga crachá', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-06 13:26:40', '2026-10-06 13:33:12'),
(45, 11, 'Suporte de T.I', 15, 'Atualização TOTVS Reecepção do sga', 'Software', 'baixa', 'Atualização TOTVS Reecepção do sga', 'resolvido', '2026-10-06 13:29:04', '2026-10-06 13:33:17'),
(46, 11, 'Suporte de T.I', 15, 'Atualização TOTVS Reecepção do sga', 'Software', 'baixa', 'Atualização TOTVS Reecepção do sga', 'resolvido', '2026-10-06 13:29:08', '2026-10-06 13:33:22'),
(47, 11, 'Suporte de T.I', 15, 'Atualização TOTVS Reecepção do sga', 'Software', 'baixa', 'Atualização TOTVS Reecepção do sga', 'resolvido', '2026-10-06 13:29:16', '2026-10-06 13:33:31'),
(48, 11, 'Suporte de T.I', 15, 'Atualização TOTVS Squad fies', 'Software', 'baixa', 'Atualização TOTVS Squad fies', 'resolvido', '2026-10-06 13:29:28', '2026-10-06 13:33:39'),
(49, 11, 'Suporte de T.I', 15, 'Atualização TOTVS Squad fies', 'Software', 'baixa', 'Atualização TOTVS Squad fies', 'resolvido', '2026-10-06 13:29:43', '2026-10-06 13:33:43'),
(50, 11, 'Suporte de T.I', 15, 'Atualização TOTVS recepção', 'Software', 'baixa', 'Atualização TOTVS recepção', 'resolvido', '2026-10-06 13:30:15', '2026-10-06 13:33:49'),
(51, 11, 'Suporte de T.I', 15, 'Atualização TOTVS SGA', 'Software', 'baixa', 'Atualização TOTVS', 'resolvido', '2026-10-06 13:30:33', '2026-10-06 13:33:55'),
(52, 21, 'Suporte de T.I', 18, 'atualização TOTVs clinica', 'Software', 'baixa', 'atualização TOTV clinica', 'resolvido', '2026-10-06 13:39:24', '2026-10-06 13:45:43'),
(53, 21, 'Suporte de T.I', 16, 'atualização TOTVs clinica', 'Software', 'baixa', 'atualização TOTV clinica', 'resolvido', '2026-10-06 13:39:32', '2026-10-06 13:51:51'),
(54, 21, 'Suporte de T.I', 18, 'Adicionar impressora na rede da clinica odontologica', 'Software', 'baixa', 'Adicionar impressora na rede da clinica odontologica', 'resolvido', '2026-10-06 13:40:09', '2026-10-06 13:45:57'),
(55, 21, 'Suporte de T.I', 17, 'Adicionar impressora na rede da clinica odontologica', 'Software', 'baixa', 'Adicionar impressora na rede da clinica odontologica', 'resolvido', '2026-10-06 13:40:13', '2026-10-06 13:51:01'),
(56, 21, 'Suporte de T.I', 16, 'Adicionar impressora na rede da clinica odontologica', 'Software', 'baixa', 'Adicionar impressora na rede da clinica odontologica', 'resolvido', '2026-10-06 13:40:18', '2026-10-06 13:51:56'),
(57, 21, 'Suporte de T.I', 18, 'instalação scanner NEAD', 'Software', 'baixa', 'instalação scanner NEAD', 'resolvido', '2026-10-06 13:40:42', '2026-10-06 13:46:30'),
(58, 21, 'Suporte de T.I', 16, 'instalação scanner NEAD', 'Software', 'baixa', 'instalação scanner NEAD', 'resolvido', '2026-10-06 13:40:45', '2026-10-06 13:52:00'),
(59, 21, 'Suporte de T.I', 17, 'instalação scanner NEAD', 'Software', 'baixa', 'instalação scanner NEAD', 'resolvido', '2026-10-06 13:40:50', '2026-10-06 13:50:50'),
(60, 21, 'Suporte de T.I', 16, 'movimentação do PC do lucas', 'Software', 'baixa', 'movimentação do PC do lucas', 'resolvido', '2026-10-06 13:41:17', '2026-10-06 13:52:06'),
(61, 21, 'Suporte de T.I', 18, 'movimentação do PC do lucas', 'Software', 'baixa', 'movimentação do PC do lucas', 'resolvido', '2026-10-06 13:41:20', '2026-10-06 13:46:48'),
(62, 21, 'Suporte de T.I', 16, 'Pilhas para a Criativação', 'Software', 'baixa', 'solicito Pilhas para a Criativação', 'resolvido', '2026-10-06 13:41:55', '2026-10-06 13:52:10'),
(63, 21, 'Suporte de T.I', 18, 'Pilhas para a Criativação', 'Software', 'baixa', 'Pilhas para a Criativação', 'resolvido', '2026-10-06 13:41:59', '2026-10-06 13:46:39'),
(64, 11, 'Suporte de T.I', 18, 'Ligar a criativação', 'Hardware', 'baixa', 'Ligar a Criativação para evento', 'resolvido', '2026-10-06 13:44:16', '2026-10-06 13:45:30'),
(65, 21, 'Suporte de T.I', 18, 'levar passador para a criativação', 'Hardware', 'baixa', 'levar passador para a criativação', 'resolvido', '2026-10-06 13:45:15', '2026-10-06 13:47:26'),
(66, 21, 'Suporte de T.I', 16, 'levar passador para a clinica', 'Software', 'baixa', 'levar passador para a clinica', 'resolvido', '2026-10-06 13:47:45', '2026-10-06 13:52:14'),
(67, 21, 'Suporte de T.I', 16, 'atualização TOTVS cordenadoria de arquitetura', 'Software', 'baixa', 'atualização TOTVS cordenadoria de arquitetura', 'resolvido', '2026-10-06 13:48:50', '2026-10-06 13:52:19'),
(68, 21, 'Suporte de T.I', 18, 'atualização TOTVS cordenadoria de arquitetura', 'Software', 'baixa', 'atualização TOTVS cordenadoria de arquitetura', 'resolvido', '2026-10-06 13:48:53', '2026-10-06 13:49:06'),
(69, 21, 'Suporte de T.I', 18, 'movimentação pc do kaic', 'Hardware', 'baixa', 'movimentação do pc do kaic para a sala de manutenção', 'resolvido', '2026-10-06 13:53:02', '2026-10-06 13:53:42'),
(70, 21, 'Suporte de T.I', 16, 'movimentação do pc do kaic para a sala de manutenção', 'Hardware', 'baixa', 'movimentação do pc do kaic para a sala de manutenção', 'resolvido', '2026-10-06 13:53:21', '2026-10-06 13:53:59'),
(71, 11, 'Suporte de T.I', 16, 'montagem pc do direito', 'Hardware', 'baixa', 'montagem de um pc no direito', 'resolvido', '2026-10-06 13:55:55', '2026-10-06 13:56:10'),
(72, 11, 'Suporte de T.I', 18, 'montagem de podcast', 'Software', 'baixa', 'montagem de podcast', 'resolvido', '2026-10-06 13:56:42', '2026-10-06 13:57:10'),
(73, 11, 'Suporte de T.I', 18, 'montagem de podcast', 'Software', 'baixa', 'montagem de podcast', 'resolvido', '2026-10-06 13:56:47', '2026-10-06 13:57:17'),
(74, 11, 'Suporte de T.I', 18, 'padronização pc da grafica', 'Hardware', 'baixa', 'padronização pc da grafica', 'resolvido', '2026-10-06 14:01:49', '2026-10-06 14:02:36'),
(75, 11, 'Suporte de T.I', 16, 'montagem pc da grafica', 'Software', 'baixa', 'montagem pc da grafica', 'resolvido', '2026-10-06 14:03:14', '2026-10-06 14:03:14'),
(76, 11, 'Suporte de T.I', 18, 'Problema com totvs', 'Software', 'baixa', 'Totvs não está gerando o relatório', 'resolvido', '2026-10-06 14:43:56', '2026-10-06 14:45:31'),
(79, 11, 'Suporte de T.I', 15, 'Ligar sala 3 andar', 'Hardware', 'baixa', 'ligar salas para apresentação de trabalhos no 3 andar', 'resolvido', '2026-10-07 13:08:19', '2026-10-07 13:10:49'),
(80, 11, 'Suporte de T.I', 15, 'Ligar sala 3 andar', 'Software', 'baixa', 'Ligar sala 3 andar', 'resolvido', '2026-10-07 13:08:25', '2026-10-07 13:10:58'),
(81, 11, 'Suporte de T.I', 18, 'Ligar sala 3 andar', 'Software', 'baixa', 'Ligar sala 3 andar', 'resolvido', '2026-10-07 13:08:30', '2026-10-07 13:13:35'),
(82, 11, 'Suporte de T.I', 18, 'Ligar sala 3 andar', 'Hardware', 'baixa', 'Ligar sala 3 andar', 'resolvido', '2026-10-07 13:08:39', '2026-10-07 13:13:43'),
(83, 11, 'Suporte de T.I', 15, 'Ligar sala 3 andar', 'Software', 'baixa', 'Ligar sala 3 andar', 'resolvido', '2026-10-07 13:08:43', '2026-10-07 13:10:32'),
(84, 11, 'Suporte de T.I', 18, 'Ligar sala 3 andar', 'Software', 'baixa', 'Ligar sala 3 andar', 'resolvido', '2026-10-07 13:08:59', '2026-10-07 13:13:51'),
(85, 11, 'Suporte de T.I', 15, 'Atualização de TOTVS', 'Software', 'baixa', 'Atualização de totvs', 'resolvido', '2026-10-07 13:15:06', '2026-10-07 13:15:38'),
(86, 11, 'Suporte de T.I', 15, 'Movimentação de computador', 'Software', 'baixa', 'Movimentação Squad fies para subterrando', 'resolvido', '2026-10-07 13:18:02', '2026-10-07 13:18:50'),
(88, 21, 'Suporte de T.I', 16, 'Sincronização das TVs do auditorio da odontologia', 'Hardware', 'baixa', 'Sincronização das TVs do auditorio da odontologia', 'resolvido', '2026-10-07 13:25:03', '2026-10-07 13:27:12'),
(89, 21, 'Suporte de T.I', 15, 'Sincronização das TVs do auditorio da odontologia', 'Software', 'baixa', 'Sincronização das TVs do auditorio da odontologia', 'resolvido', '2026-10-07 13:25:12', '2026-10-07 13:26:05'),
(90, 21, 'Suporte de T.I', 15, 'Sincronização das TVs do auditorio da odontologia', 'Software', 'baixa', 'Sincronização das TVs do auditorio da odontologia', 'resolvido', '2026-10-07 13:25:20', '2026-10-07 13:26:55'),
(91, 21, 'Suporte de T.I', 17, 'Sincronização das TVs do auditorio da odontologia', 'Software', 'baixa', 'Sincronização das TVs do auditorio da odontologia', 'resolvido', '2026-10-07 13:25:38', '2026-10-07 13:26:34'),
(92, 25, 'Suporte de T.I', 15, 'Concerto de impressora', 'Hardware', 'media', 'Impressora não esta imprimindo', 'resolvido', '2026-10-07 13:46:47', '2026-10-07 13:49:36'),
(93, 25, 'Suporte de T.I', 16, 'Concerto de impressora', 'Hardware', 'media', 'Impressora não esta imprimindo', 'resolvido', '2026-10-07 13:47:57', '2026-10-07 13:50:02'),
(94, 21, 'Suporte de T.I', 15, 'padronização do pc', 'Software', 'baixa', 'padronização do pc da comunicação', 'resolvido', '2026-10-07 13:52:22', '2026-10-07 13:56:13'),
(95, 11, 'Suporte de T.I', 15, 'Estabilizador', 'Software', 'baixa', 'Solicito estabilizador para o squad fies', 'resolvido', '2026-10-07 13:55:25', '2026-10-07 13:56:21');

-- --------------------------------------------------------

--
-- Estrutura da tabela `pontos_historico`
--

CREATE TABLE `pontos_historico` (
  `id` int(11) NOT NULL,
  `usuario_id` int(11) NOT NULL,
  `chamado_id` int(11) DEFAULT NULL,
  `pontos` int(11) NOT NULL,
  `motivo` varchar(120) NOT NULL,
  `criado_em` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Extraindo dados da tabela `pontos_historico`
--

INSERT INTO `pontos_historico` (`id`, `usuario_id`, `chamado_id`, `pontos`, `motivo`, `criado_em`) VALUES
(7, 15, 9, 20, 'Chamado concluído', '2026-10-05 16:34:48'),
(8, 18, 12, 20, 'Chamado concluído', '2026-10-05 16:38:09'),
(9, 18, 11, 20, 'Chamado concluído', '2026-10-05 16:38:22'),
(10, 18, 13, 30, 'Chamado concluído', '2026-10-05 16:38:33'),
(11, 18, 10, 20, 'Chamado concluído', '2026-10-05 16:38:43'),
(12, 18, 14, 20, 'Chamado concluído', '2026-10-05 16:39:00'),
(13, 16, 16, 30, 'Chamado concluído', '2026-10-05 17:01:35'),
(14, 16, 17, 30, 'Chamado concluído', '2026-10-05 17:01:42'),
(15, 16, 18, 30, 'Chamado concluído', '2026-10-05 17:01:47'),
(16, 16, 19, 30, 'Chamado concluído', '2026-10-05 17:01:52'),
(17, 16, 20, 30, 'Chamado concluído', '2026-10-05 17:01:58'),
(18, 16, 21, 30, 'Chamado concluído', '2026-10-05 17:02:03'),
(19, 16, 22, 30, 'Chamado concluído', '2026-10-05 17:02:06'),
(20, 16, 23, 30, 'Chamado concluído', '2026-10-05 17:02:10'),
(21, 16, 24, 30, 'Chamado concluído', '2026-10-05 17:02:14'),
(22, 16, 15, 20, 'Chamado concluído', '2026-10-05 17:02:17'),
(23, 18, 25, 30, 'Chamado concluído', '2026-10-06 13:11:11'),
(24, 18, 26, 30, 'Chamado concluído', '2026-10-06 13:11:16'),
(25, 18, 27, 30, 'Chamado concluído', '2026-10-06 13:11:21'),
(26, 18, 28, 30, 'Chamado concluído', '2026-10-06 13:11:29'),
(27, 18, 29, 30, 'Chamado concluído', '2026-10-06 13:11:33'),
(28, 18, 30, 30, 'Chamado concluído', '2026-10-06 13:11:39'),
(29, 18, 32, 30, 'Chamado concluído', '2026-10-06 13:14:36'),
(30, 16, 31, 30, 'Chamado concluído', '2026-10-06 13:15:44'),
(31, 16, 33, 30, 'Chamado concluído', '2026-10-06 13:17:14'),
(32, 15, 34, 30, 'Chamado concluído', '2026-10-06 13:32:04'),
(33, 15, 35, 30, 'Chamado concluído', '2026-10-06 13:32:10'),
(34, 15, 36, 30, 'Chamado concluído', '2026-10-06 13:32:26'),
(35, 15, 37, 30, 'Chamado concluído', '2026-10-06 13:32:31'),
(36, 15, 38, 30, 'Chamado concluído', '2026-10-06 13:32:40'),
(37, 15, 39, 30, 'Chamado concluído', '2026-10-06 13:32:46'),
(38, 15, 40, 30, 'Chamado concluído', '2026-10-06 13:32:51'),
(39, 15, 41, 30, 'Chamado concluído', '2026-10-06 13:32:57'),
(40, 15, 42, 30, 'Chamado concluído', '2026-10-06 13:33:03'),
(41, 15, 43, 30, 'Chamado concluído', '2026-10-06 13:33:08'),
(42, 15, 44, 30, 'Chamado concluído', '2026-10-06 13:33:12'),
(43, 15, 45, 30, 'Chamado concluído', '2026-10-06 13:33:17'),
(44, 15, 46, 30, 'Chamado concluído', '2026-10-06 13:33:22'),
(45, 15, 47, 30, 'Chamado concluído', '2026-10-06 13:33:31'),
(46, 15, 48, 30, 'Chamado concluído', '2026-10-06 13:33:39'),
(47, 15, 49, 30, 'Chamado concluído', '2026-10-06 13:33:43'),
(48, 15, 50, 30, 'Chamado concluído', '2026-10-06 13:33:49'),
(49, 15, 51, 30, 'Chamado concluído', '2026-10-06 13:33:55'),
(50, 18, 64, 50, 'Chamado concluído', '2026-10-06 13:45:30'),
(51, 18, 52, 30, 'Chamado concluído', '2026-10-06 13:45:43'),
(52, 18, 54, 30, 'Chamado concluído', '2026-10-06 13:45:57'),
(53, 18, 57, 30, 'Chamado concluído', '2026-10-06 13:46:30'),
(54, 18, 63, 30, 'Chamado concluído', '2026-10-06 13:46:39'),
(55, 18, 61, 30, 'Chamado concluído', '2026-10-06 13:46:48'),
(56, 18, 65, 30, 'Chamado concluído', '2026-10-06 13:47:26'),
(57, 18, 68, 30, 'Chamado concluído', '2026-10-06 13:49:06'),
(58, 17, 59, 30, 'Chamado concluído', '2026-10-06 13:50:50'),
(59, 17, 55, 30, 'Chamado concluído', '2026-10-06 13:51:01'),
(60, 16, 53, 30, 'Chamado concluído', '2026-10-06 13:51:51'),
(61, 16, 56, 30, 'Chamado concluído', '2026-10-06 13:51:56'),
(62, 16, 58, 30, 'Chamado concluído', '2026-10-06 13:52:00'),
(63, 16, 60, 30, 'Chamado concluído', '2026-10-06 13:52:06'),
(64, 16, 62, 30, 'Chamado concluído', '2026-10-06 13:52:10'),
(65, 16, 66, 30, 'Chamado concluído', '2026-10-06 13:52:14'),
(66, 16, 67, 30, 'Chamado concluído', '2026-10-06 13:52:19'),
(67, 18, 69, 50, 'Chamado concluído', '2026-10-06 13:53:42'),
(68, 16, 70, 30, 'Chamado concluído', '2026-10-06 13:53:59'),
(69, 16, 71, 30, 'Chamado concluído', '2026-10-06 13:56:10'),
(70, 18, 72, 50, 'Chamado concluído', '2026-10-06 13:57:10'),
(71, 18, 73, 50, 'Chamado concluído', '2026-10-06 13:57:17'),
(72, 18, 74, 50, 'Chamado concluído', '2026-10-06 14:02:36'),
(73, 18, 76, 20, 'Chamado concluído', '2026-10-06 14:45:31'),
(76, 15, 83, 30, 'Chamado concluído', '2026-10-07 13:10:32'),
(77, 15, 79, 20, 'Chamado concluído', '2026-10-07 13:10:49'),
(78, 15, 80, 20, 'Chamado concluído', '2026-10-07 13:10:58'),
(79, 18, 81, 20, 'Chamado concluído', '2026-10-07 13:13:35'),
(80, 18, 82, 20, 'Chamado concluído', '2026-10-07 13:13:43'),
(81, 18, 84, 20, 'Chamado concluído', '2026-10-07 13:13:51'),
(82, 15, 85, 20, 'Chamado concluído', '2026-10-07 13:15:38'),
(83, 15, 86, 20, 'Chamado concluído', '2026-10-07 13:18:50'),
(85, 15, 89, 20, 'Chamado concluído', '2026-10-07 13:26:05'),
(86, 17, 91, 30, 'Chamado concluído', '2026-10-07 13:26:34'),
(87, 15, 90, 30, 'Chamado concluído', '2026-10-07 13:26:55'),
(88, 16, 88, 20, 'Chamado concluído', '2026-10-07 13:27:12'),
(89, 15, 92, 30, 'Chamado concluído', '2026-10-07 13:49:36'),
(90, 16, 93, 30, 'Chamado concluído', '2026-10-07 13:50:02'),
(91, 15, 94, 20, 'Chamado concluído', '2026-10-07 13:56:13'),
(92, 15, 95, 20, 'Chamado concluído', '2026-10-07 13:56:21');

-- --------------------------------------------------------

--
-- Estrutura da tabela `respostas`
--

CREATE TABLE `respostas` (
  `id` int(11) NOT NULL,
  `chamado_id` int(11) NOT NULL,
  `usuario_id` int(11) NOT NULL,
  `mensagem` text NOT NULL,
  `criado_em` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Extraindo dados da tabela `respostas`
--

INSERT INTO `respostas` (`id`, `chamado_id`, `usuario_id`, `mensagem`, `criado_em`) VALUES
(8, 9, 15, 'Computador com defeito no botão power', '2026-10-05 16:34:41'),
(9, 12, 18, 'Concluido', '2026-10-05 16:38:08'),
(10, 11, 18, 'Concluido', '2026-10-05 16:38:20'),
(11, 13, 18, 'Concluido', '2026-10-05 16:38:32'),
(12, 10, 18, 'Concluido', '2026-10-05 16:38:42'),
(13, 14, 18, 'Concluido', '2026-10-05 16:38:59'),
(14, 25, 18, 'concluido', '2026-10-06 13:11:10'),
(15, 26, 18, 'concluido', '2026-10-06 13:11:15'),
(16, 27, 18, 'concluido', '2026-10-06 13:11:20'),
(17, 28, 18, 'concluido', '2026-10-06 13:11:28'),
(18, 29, 18, 'concluido', '2026-10-06 13:11:33'),
(19, 30, 18, 'concluido', '2026-10-06 13:11:38'),
(20, 32, 18, 'Concluido', '2026-10-06 13:14:35'),
(21, 31, 16, 'concluido', '2026-10-06 13:15:44'),
(22, 33, 16, 'concluido', '2026-10-06 13:17:14'),
(23, 34, 15, 'concluido', '2026-10-06 13:32:02'),
(24, 35, 15, 'concluido', '2026-10-06 13:32:09'),
(25, 36, 15, 'concluido', '2026-10-06 13:32:25'),
(26, 37, 15, 'concluido', '2026-10-06 13:32:30'),
(27, 38, 15, 'concluido', '2026-10-06 13:32:39'),
(28, 39, 15, 'concluido', '2026-10-06 13:32:45'),
(29, 40, 15, 'concluido', '2026-10-06 13:32:51'),
(30, 41, 15, 'concluido', '2026-10-06 13:32:56'),
(31, 42, 15, 'concluido', '2026-10-06 13:33:02'),
(32, 43, 15, 'concluido', '2026-10-06 13:33:07'),
(33, 44, 15, 'concluido', '2026-10-06 13:33:11'),
(34, 45, 15, 'concluido', '2026-10-06 13:33:16'),
(35, 46, 15, 'concluido', '2026-10-06 13:33:21'),
(36, 47, 15, 'concluido', '2026-10-06 13:33:30'),
(37, 48, 15, 'concluido', '2026-10-06 13:33:38'),
(38, 49, 15, 'concluido', '2026-10-06 13:33:43'),
(39, 50, 15, 'concluido', '2026-10-06 13:33:49'),
(40, 51, 15, 'concluido', '2026-10-06 13:33:55'),
(41, 64, 18, 'concluido', '2026-10-06 13:45:30'),
(42, 52, 18, 'concluido', '2026-10-06 13:45:42'),
(43, 54, 18, 'concluido', '2026-10-06 13:45:56'),
(44, 57, 18, 'concluido', '2026-10-06 13:46:29'),
(45, 63, 18, 'concluido', '2026-10-06 13:46:39'),
(46, 61, 18, 'concluido', '2026-10-06 13:46:47'),
(47, 65, 18, 'concluido', '2026-10-06 13:47:25'),
(48, 68, 18, 'concluido', '2026-10-06 13:49:06'),
(49, 59, 17, 'concluido', '2026-10-06 13:50:49'),
(50, 55, 17, 'concluido', '2026-10-06 13:51:00'),
(51, 53, 16, 'concluido', '2026-10-06 13:51:50'),
(52, 56, 16, 'concluido', '2026-10-06 13:51:55'),
(53, 62, 16, 'concluido', '2026-10-06 13:52:09'),
(54, 67, 16, 'concluido', '2026-10-06 13:52:19'),
(55, 69, 18, 'concluido', '2026-10-06 13:53:41'),
(56, 70, 16, 'concluido', '2026-10-06 13:53:58'),
(57, 71, 16, 'concluido', '2026-10-06 13:56:05'),
(58, 72, 18, 'concluido', '2026-10-06 13:57:09'),
(59, 73, 18, 'concluido', '2026-10-06 13:57:16'),
(60, 74, 18, 'concluido', '2026-10-06 14:02:36'),
(61, 76, 18, 'concluido, foi feita uma atualização de pach', '2026-10-06 14:45:30'),
(62, 83, 15, 'concluido', '2026-10-07 13:10:32'),
(63, 79, 15, 'concluido', '2026-10-07 13:10:48'),
(64, 80, 15, 'concluido', '2026-10-07 13:10:57'),
(65, 81, 18, 'concluido', '2026-10-07 13:13:35'),
(66, 82, 18, 'concluido', '2026-10-07 13:13:42'),
(67, 84, 18, 'concluido', '2026-10-07 13:13:50'),
(68, 85, 15, 'concluido', '2026-10-07 13:15:37'),
(69, 86, 15, 'Concluido', '2026-10-07 13:18:47'),
(70, 89, 15, 'concluido', '2026-10-07 13:26:03'),
(71, 91, 17, 'Concluido', '2026-10-07 13:26:33'),
(72, 90, 15, 'concluido', '2026-10-07 13:26:54'),
(73, 88, 16, 'concluido', '2026-10-07 13:27:11'),
(74, 92, 15, 'concluido', '2026-10-07 13:49:33'),
(75, 93, 16, 'concluido', '2026-10-07 13:50:01'),
(76, 94, 15, 'concluido', '2026-10-07 13:56:12'),
(77, 95, 15, 'concluido', '2026-10-07 13:56:21');

-- --------------------------------------------------------

--
-- Estrutura da tabela `usuarios`
--

CREATE TABLE `usuarios` (
  `id` int(11) NOT NULL,
  `nome` varchar(120) NOT NULL,
  `email` varchar(160) NOT NULL,
  `senha_hash` varchar(255) NOT NULL,
  `perfil` enum('usuario','atendente','admin') NOT NULL DEFAULT 'usuario',
  `setor` varchar(60) DEFAULT NULL,
  `pontos` int(11) NOT NULL DEFAULT 0,
  `ativo` tinyint(1) NOT NULL DEFAULT 1,
  `criado_em` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Extraindo dados da tabela `usuarios`
--

INSERT INTO `usuarios` (`id`, `nome`, `email`, `senha_hash`, `perfil`, `setor`, `pontos`, `ativo`, `criado_em`) VALUES
(5, 'Emerson', 'emersonripardo31@gmail.com', '$2y$10$6e0ZoMDM3tqJeYmp55cDnun5JPE5GvI.Jo7nzaF0FYkt6qKpmwxp6', 'admin', 'Suporte de T.I', 0, 1, '2026-10-01 16:03:00'),
(10, 'Marcus Henrique', 'marcush123@gmail.com', '$2y$10$jcZ.BgL4CyzYaXz5RAaL4edR62tqAyN3w35MZuJrY0bt1dvKrI./O', 'admin', 'Manutenção/Eletrônica', 0, 1, '2026-10-02 13:13:51'),
(11, 'Riccard Viana', 'riccard.viana@flucianofeijao.com.br', '$2y$10$oC/W8EFLVsL70jADwM4ow.C6F2Hg483F00mXSAuu2f.QbqKchSOfG', 'usuario', NULL, 0, 1, '2026-10-02 13:15:41'),
(15, 'Renato', 'renato@gmail.com', '$2y$10$fDVWukm3TDnpH.0ZI5tVtufJtd9AhWMHzA4iBMIYIHD3PWMCpbA1u', 'atendente', 'Suporte de T.I', 790, 1, '2026-10-05 16:32:48'),
(16, 'yure', 'yure@gmail.com', '$2y$10$SznWaBb7EyIu5K94mAdLaumGdkwLQoW7tpJBrkmULHkv4G2lauTz2', 'atendente', 'Suporte de T.I', 670, 1, '2026-10-05 16:34:01'),
(17, 'rafael', 'rafael@gmail.com', '$2y$10$/n1ORCZDM/uxKyGWA8AYB.U4jUGjsLEUMSNbmwwd66H2YvTUfDSWq', 'atendente', 'Suporte de T.I', 90, 1, '2026-10-05 16:35:29'),
(18, 'Emerson Ripardo', 'emerson@gmail.com', '$2y$10$tUTKLWu61SonRT6khlMBH.VeSjOKH7Ft/9A81ec9YQ.iEDsuCSjku', 'atendente', 'Suporte de T.I', 860, 1, '2026-10-05 16:36:10'),
(19, 'Marcus Vinicius', 'marcusvini@gmail.com', '$2y$10$OU8jEGlCIZ3NMlva/6bp4u1jaIfZpgHApOSO0Uz8LJHoCTgURGuSS', 'atendente', 'Manutenção/Eletrônica', 0, 1, '2026-10-05 16:37:32'),
(20, 'Marcus Henrique', 'marcushen@email.com', '$2y$10$nkfRSykAUnqxprX8RfGe3ebjPrtCeqAQM13xR43aKLvuyOjLKzZkK', 'atendente', 'Manutenção/Eletrônica', 0, 1, '2026-10-05 16:39:49'),
(21, 'Lucas', 'lucas@email.com', '$2y$10$njm5iQoTZltEXvp0p0tcI.YT2xBykqFi6u9mKJD5KPuc6D23kPe4a', 'usuario', NULL, 0, 1, '2026-10-05 16:40:09'),
(22, 'Luis Gustavo', 'luis.gustavo@flucianofeijao.com.br', '$2y$10$JAP/qz3QTfE3eyf5i9LcNeSz5.b9RvKl64stjgoA3Hoc17Kz.aQOu', 'usuario', 'Suporte de T.E', 0, 1, '2026-10-05 16:47:10'),
(23, 'Shara Ellen', 'flfeijao.shara@hotmail.com', '$2y$10$dtX.4iwVXEy/6/hux6B5UOjzE1ux.SjKbmA2UOCrmwWivzgxdNHLe', 'admin', 'Suporte de T.E', 0, 1, '2026-10-06 16:45:50'),
(24, 'Diego Souza', 'dsousa@flucianofeijao.com.br', '$2y$10$75O1zaHKxIOsWhwdTrKFNuMU9uSqD300uTdHwum5lI4tXdf4eZPtG', 'admin', 'Suporte de T.I', 0, 1, '2026-10-07 13:42:53'),
(25, 'Italo', 'italo@gmail.com', '$2y$10$cRvba1H6affsv44zB92spukKM/J2BVoQVn9C.sgjlDrKiSSN.GEyu', 'usuario', 'Suporte de T.I', 0, 1, '2026-10-07 13:44:02'),
(26, 'Lufe', 'flucianofeijao@gmail.com', '$2y$10$.uHK732DJDxL2y9MoEAsZ.vXZjK/6w6GjMX9Wfibbu5ch8he5XiSS', 'atendente', 'Suporte de T.I', 0, 1, '2026-10-07 13:45:21'),
(27, 'teste', 'teste@email.com', '$2y$10$YPZVt1m87R13NVU9VW6/N.4yTxyyrgyIXCBof/6hYT7qG0uvB9Rqa', 'atendente', 'Suporte de T.E', 0, 1, '2026-10-07 14:20:43'),
(28, 'Gabriele', 'flfeijao.gabriele@hotmail.com', '$2y$10$fcJ7yAuZvnBbE9n2TDPK9.PBiFDwh8J.5DgmeZbuc97MgiBDEgvOG', 'atendente', 'Suporte de T.E', 0, 1, '2026-10-07 14:34:26');

--
-- Índices para tabelas despejadas
--

--
-- Índices para tabela `chamados`
--
ALTER TABLE `chamados`
  ADD PRIMARY KEY (`id`),
  ADD KEY `status` (`status`,`atendente_id`),
  ADD KEY `usuario_id` (`usuario_id`),
  ADD KEY `atendente_id` (`atendente_id`);

--
-- Índices para tabela `pontos_historico`
--
ALTER TABLE `pontos_historico`
  ADD PRIMARY KEY (`id`),
  ADD KEY `usuario_id` (`usuario_id`,`criado_em`),
  ADD KEY `chamado_id` (`chamado_id`);

--
-- Índices para tabela `respostas`
--
ALTER TABLE `respostas`
  ADD PRIMARY KEY (`id`),
  ADD KEY `chamado_id` (`chamado_id`),
  ADD KEY `usuario_id` (`usuario_id`);

--
-- Índices para tabela `usuarios`
--
ALTER TABLE `usuarios`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `email` (`email`);

--
-- AUTO_INCREMENT de tabelas despejadas
--

--
-- AUTO_INCREMENT de tabela `chamados`
--
ALTER TABLE `chamados`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=99;

--
-- AUTO_INCREMENT de tabela `pontos_historico`
--
ALTER TABLE `pontos_historico`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=96;

--
-- AUTO_INCREMENT de tabela `respostas`
--
ALTER TABLE `respostas`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=79;

--
-- AUTO_INCREMENT de tabela `usuarios`
--
ALTER TABLE `usuarios`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=29;

--
-- Restrições para despejos de tabelas
--

--
-- Limitadores para a tabela `chamados`
--
ALTER TABLE `chamados`
  ADD CONSTRAINT `chamados_ibfk_1` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`),
  ADD CONSTRAINT `chamados_ibfk_2` FOREIGN KEY (`atendente_id`) REFERENCES `usuarios` (`id`);

--
-- Limitadores para a tabela `pontos_historico`
--
ALTER TABLE `pontos_historico`
  ADD CONSTRAINT `pontos_historico_ibfk_1` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`),
  ADD CONSTRAINT `pontos_historico_ibfk_2` FOREIGN KEY (`chamado_id`) REFERENCES `chamados` (`id`) ON DELETE SET NULL;

--
-- Limitadores para a tabela `respostas`
--
ALTER TABLE `respostas`
  ADD CONSTRAINT `respostas_ibfk_1` FOREIGN KEY (`chamado_id`) REFERENCES `chamados` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `respostas_ibfk_2` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
