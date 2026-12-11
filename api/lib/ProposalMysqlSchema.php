<?php
declare(strict_types=1);

/**
 * Garante colunas JSON na tabela proposals (MySQL Locaweb).
 * Usado por propostas de crédito, anexos e meta.
 */
function soublu_ensure_proposals_json_columns(?PDO $pdo = null): array
{
    static $done = false;
    static $applied = [];

    if ($done) {
        return $applied;
    }

    $pdo = $pdo ?? soublu_pdo();
    $columns = [
        'numero' => "ALTER TABLE `proposals` ADD COLUMN `numero` VARCHAR(64) NULL DEFAULT NULL",
        'protocolo' => "ALTER TABLE `proposals` ADD COLUMN `protocolo` VARCHAR(64) NULL DEFAULT NULL",
        'vendorId' => "ALTER TABLE `proposals` ADD COLUMN `vendorId` VARCHAR(64) NULL DEFAULT NULL",
        'employee_id' => "ALTER TABLE `proposals` ADD COLUMN `employee_id` VARCHAR(64) NULL DEFAULT NULL",
        'vendorName' => "ALTER TABLE `proposals` ADD COLUMN `vendorName` VARCHAR(255) NULL DEFAULT NULL",
        'vendor_name' => "ALTER TABLE `proposals` ADD COLUMN `vendor_name` VARCHAR(255) NULL DEFAULT NULL",
        'clientName' => "ALTER TABLE `proposals` ADD COLUMN `clientName` VARCHAR(255) NULL DEFAULT NULL",
        'clientCpf' => "ALTER TABLE `proposals` ADD COLUMN `clientCpf` VARCHAR(20) NULL DEFAULT NULL",
        'product' => "ALTER TABLE `proposals` ADD COLUMN `product` VARCHAR(128) NULL DEFAULT NULL",
        'convenio' => "ALTER TABLE `proposals` ADD COLUMN `convenio` VARCHAR(64) NULL DEFAULT NULL",
        'entidade' => "ALTER TABLE `proposals` ADD COLUMN `entidade` VARCHAR(160) NULL DEFAULT NULL",
        'matricula' => "ALTER TABLE `proposals` ADD COLUMN `matricula` VARCHAR(64) NULL DEFAULT NULL",
        'tabela' => "ALTER TABLE `proposals` ADD COLUMN `tabela` VARCHAR(64) NULL DEFAULT NULL",
        'desconto' => "ALTER TABLE `proposals` ADD COLUMN `desconto` DECIMAL(14,2) NULL DEFAULT 0.00",
        'valorFinal' => "ALTER TABLE `proposals` ADD COLUMN `valorFinal` DECIMAL(14,2) NULL DEFAULT 0.00",
        'valor_final' => "ALTER TABLE `proposals` ADD COLUMN `valor_final` DECIMAL(14,2) NULL DEFAULT 0.00",
        'statusOp' => "ALTER TABLE `proposals` ADD COLUMN `statusOp` VARCHAR(64) NULL DEFAULT NULL",
        'status_op' => "ALTER TABLE `proposals` ADD COLUMN `status_op` VARCHAR(64) NULL DEFAULT NULL",
        'obs' => "ALTER TABLE `proposals` ADD COLUMN `obs` TEXT NULL",
        'fases' => "ALTER TABLE `proposals` ADD COLUMN `fases` LONGTEXT NULL",
        'bancoDigitado' => "ALTER TABLE `proposals` ADD COLUMN `bancoDigitado` VARCHAR(128) NULL DEFAULT NULL",
        'compraDivida' => "ALTER TABLE `proposals` ADD COLUMN `compraDivida` VARCHAR(32) NULL DEFAULT NULL",
        'compra_divida' => "ALTER TABLE `proposals` ADD COLUMN `compra_divida` VARCHAR(32) NULL DEFAULT NULL",
        'bancoComprado' => "ALTER TABLE `proposals` ADD COLUMN `bancoComprado` VARCHAR(128) NULL DEFAULT NULL",
        'banco_comprado' => "ALTER TABLE `proposals` ADD COLUMN `banco_comprado` VARCHAR(128) NULL DEFAULT NULL",
        'email_contato' => "ALTER TABLE `proposals` ADD COLUMN `email_contato` VARCHAR(255) NULL DEFAULT NULL",
        'createdAt' => "ALTER TABLE `proposals` ADD COLUMN `createdAt` DATETIME NULL DEFAULT NULL",
        'updatedAt' => "ALTER TABLE `proposals` ADD COLUMN `updatedAt` DATETIME NULL DEFAULT NULL",
        'meta' => "ALTER TABLE `proposals` ADD COLUMN `meta` JSON NULL",
        'history' => "ALTER TABLE `proposals` ADD COLUMN `history` JSON NULL",
        'attachments' => "ALTER TABLE `proposals` ADD COLUMN `attachments` JSON NULL",
        'credito_esteira' => "ALTER TABLE `proposals` ADD COLUMN `credito_esteira` JSON NULL",
        'credito_retorno' => "ALTER TABLE `proposals` ADD COLUMN `credito_retorno` JSON NULL",
    ];

    $check = $pdo->prepare(
        'SELECT COUNT(*) FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?'
    );

    foreach ($columns as $col => $sql) {
        $check->execute(['proposals', $col]);
        if ((int) $check->fetchColumn() === 0) {
            try {
                $pdo->exec($sql);
                $applied[] = $col;
            } catch (Throwable $e) {
                if (in_array($col, ['meta', 'history', 'attachments', 'credito_esteira', 'credito_retorno'], true)) {
                    $fallback = str_replace(' JSON NULL', ' LONGTEXT NULL', $sql);
                    $pdo->exec($fallback);
                    $applied[] = $col . ':longtext';
                } else {
                    throw $e;
                }
            }
        }
    }

    $done = true;
    return $applied;
}

function soublu_proposals_has_column(PDO $pdo, string $col): bool
{
    static $cache = [];
    if (isset($cache[$col])) {
        return $cache[$col];
    }
    $st = $pdo->prepare(
        'SELECT COUNT(*) FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?'
    );
    $st->execute(['proposals', $col]);
    $cache[$col] = (int) $st->fetchColumn() > 0;
    return $cache[$col];
}
