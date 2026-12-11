<?php
declare(strict_types=1);

/**
 * dashboard-leads.php — Registro diário/periódico de Leads Qualificados Atendidos e Convertidos por vendedor.
 * GET  ?action=list               → lista todos os registros para agregação rápida nos filtros do Dashboard
 * POST ?action=save               → grava lote por data (Master, Diretoria, Gerente e Líder/Supervisor)
 */
require_once __DIR__ . '/bootstrap.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-API-Key, Authorization');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if (!soublu_api_auth_ok()) {
    soublu_json(['ok' => false, 'error' => 'Não autorizado.'], 401);
}

function dl_ensure_table(PDO $pdo): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS `dashboard_vendor_leads` (
            `vendor_id` VARCHAR(64) NOT NULL,
            `report_date` DATE NOT NULL,
            `vendor_name` VARCHAR(255) NOT NULL DEFAULT '',
            `total_leads` INT NOT NULL DEFAULT 0,
            `qualified_leads` INT NOT NULL DEFAULT 0,
            `converted_leads` INT NOT NULL DEFAULT 0,
            `traffic_spend` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
            `updated_by` VARCHAR(128) NULL DEFAULT NULL,
            `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (`vendor_id`, `report_date`),
            KEY `idx_dvl_date` (`report_date`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );
    $cols = [];
    $qCols = $pdo->query('SHOW COLUMNS FROM `dashboard_vendor_leads`');
    if ($qCols) {
        foreach ($qCols->fetchAll(PDO::FETCH_ASSOC) as $c) {
            $cols[(string) ($c['Field'] ?? '')] = true;
        }
    }
    if (!isset($cols['total_leads'])) {
        $pdo->exec('ALTER TABLE `dashboard_vendor_leads` ADD COLUMN `total_leads` INT NOT NULL DEFAULT 0 AFTER `vendor_name`');
    }
    if (!isset($cols['traffic_spend'])) {
        $pdo->exec('ALTER TABLE `dashboard_vendor_leads` ADD COLUMN `traffic_spend` DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER `converted_leads`');
    }
}

function dl_can_edit_role(string $role): bool
{
    $r = strtolower(trim($role));
    return in_array($r, [
        'master', 'fundador', 'diretoria', 'desenvolvedor',
        'gerente', 'gerencia', 'supervisor', 'sup_backoffice', 'lider', 'líder',
    ], true);
}

$action = strtolower(trim((string) ($_GET['action'] ?? 'list')));
$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));

try {
    $pdo = soublu_pdo();
    dl_ensure_table($pdo);

    if ($method === 'GET' && ($action === '' || $action === 'list')) {
        $st = $pdo->query(
            'SELECT `vendor_id`, `report_date`, `vendor_name`, `total_leads`, `qualified_leads`, `converted_leads`, `traffic_spend`, `updated_by`, `updated_at`
             FROM `dashboard_vendor_leads`
             ORDER BY `report_date` DESC'
        );
        $rows = $st ? $st->fetchAll(PDO::FETCH_ASSOC) : [];
        $clean = array_map(static function (array $r): array {
            return [
                'vendorId' => (string) ($r['vendor_id'] ?? ''),
                'reportDate' => (string) ($r['report_date'] ?? ''),
                'vendorName' => (string) ($r['vendor_name'] ?? ''),
                'totalLeads' => (int) ($r['total_leads'] ?? 0),
                'qualified' => (int) ($r['qualified_leads'] ?? 0),
                'converted' => (int) ($r['converted_leads'] ?? 0),
                'trafficSpend' => round((float) ($r['traffic_spend'] ?? 0), 2),
                'updatedBy' => $r['updated_by'] ?? null,
                'updatedAt' => $r['updated_at'] ?? null,
            ];
        }, $rows);
        soublu_json(['ok' => true, 'rows' => $clean]);
    }

    if ($method === 'POST' && $action === 'save') {
        $raw = file_get_contents('php://input') ?: '';
        $body = json_decode($raw, true);
        if (!is_array($body)) {
            soublu_json(['ok' => false, 'error' => 'JSON inválido.'], 400);
        }
        $role = (string) ($body['role'] ?? '');
        if (!dl_can_edit_role($role)) {
            soublu_json(['ok' => false, 'error' => 'Apenas Líder/Supervisor e Gerente/Diretoria podem registrar leads e tráfego.'], 403);
        }

        $reportDate = trim((string) ($body['reportDate'] ?? ''));
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $reportDate)) {
            soublu_json(['ok' => false, 'error' => 'Data inválida (use YYYY-MM-DD).'], 400);
        }

        $entries = isset($body['entries']) && is_array($body['entries']) ? $body['entries'] : [];
        $actorName = substr(trim((string) ($body['actorName'] ?? $role)), 0, 120);

        $stUpsert = $pdo->prepare(
            "INSERT INTO `dashboard_vendor_leads` (`vendor_id`, `report_date`, `vendor_name`, `total_leads`, `qualified_leads`, `converted_leads`, `traffic_spend`, `updated_by`)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               `vendor_name` = VALUES(`vendor_name`),
               `total_leads` = VALUES(`total_leads`),
               `qualified_leads` = VALUES(`qualified_leads`),
               `converted_leads` = VALUES(`converted_leads`),
               `traffic_spend` = VALUES(`traffic_spend`),
               `updated_by` = VALUES(`updated_by`)"
        );
        $stDel = $pdo->prepare('DELETE FROM `dashboard_vendor_leads` WHERE `vendor_id` = ? AND `report_date` = ?');

        $pdo->beginTransaction();
        foreach ($entries as $item) {
            if (!is_array($item)) {
                continue;
            }
            $vid = trim((string) ($item['vendorId'] ?? ''));
            if ($vid === '') {
                continue;
            }
            $vname = substr(trim((string) ($item['vendorName'] ?? '')), 0, 255);
            $tot = max(0, (int) ($item['totalLeads'] ?? 0));
            $qual = max(0, (int) ($item['qualified'] ?? 0));
            $conv = max(0, (int) ($item['converted'] ?? 0));
            $spend = round(max(0.0, (float) ($item['trafficSpend'] ?? 0)), 2);
            if ($tot === 0 && $qual === 0 && $conv === 0 && $spend <= 0.0) {
                $stDel->execute([$vid, $reportDate]);
            } else {
                $stUpsert->execute([$vid, $reportDate, $vname, $tot, $qual, $conv, $spend, $actorName]);
            }
        }
        $pdo->commit();

        $st = $pdo->query(
            'SELECT `vendor_id`, `report_date`, `vendor_name`, `total_leads`, `qualified_leads`, `converted_leads`, `traffic_spend`, `updated_by`, `updated_at`
             FROM `dashboard_vendor_leads`
             ORDER BY `report_date` DESC'
        );
        $rows = $st ? $st->fetchAll(PDO::FETCH_ASSOC) : [];
        $clean = array_map(static function (array $r): array {
            return [
                'vendorId' => (string) ($r['vendor_id'] ?? ''),
                'reportDate' => (string) ($r['report_date'] ?? ''),
                'vendorName' => (string) ($r['vendor_name'] ?? ''),
                'totalLeads' => (int) ($r['total_leads'] ?? 0),
                'qualified' => (int) ($r['qualified_leads'] ?? 0),
                'converted' => (int) ($r['converted_leads'] ?? 0),
                'trafficSpend' => round((float) ($r['traffic_spend'] ?? 0), 2),
                'updatedBy' => $r['updated_by'] ?? null,
                'updatedAt' => $r['updated_at'] ?? null,
            ];
        }, $rows);

        soublu_json(['ok' => true, 'rows' => $clean]);
    }

    soublu_json(['ok' => false, 'error' => 'Ação inválida.'], 400);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    soublu_json(['ok' => false, 'error' => $e->getMessage()], 500);
}
