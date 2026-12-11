<?php
declare(strict_types=1);

/**
 * dashboard-goals.php — Metas mensais do Dashboard Comercial e Pagamentos.
 * GET  ?action=get[&period=YYYY-MM]  → retorna companyGoal e vendorGoals
 * POST ?action=save                  → grava metas (Master, Diretoria, Gerente e Líder/Supervisor)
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

function dg_ensure_table(PDO $pdo): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS `dashboard_goals` (
            `period_key` VARCHAR(32) NOT NULL PRIMARY KEY,
            `company_goal` DECIMAL(14,2) NULL DEFAULT NULL,
            `vendor_goals` LONGTEXT NULL,
            `updated_by` VARCHAR(128) NULL DEFAULT NULL,
            `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );
}

function dg_norm_period(string $raw): string
{
    $p = trim($raw);
    if (preg_match('/^\d{4}-\d{2}$/', $p)) {
        return $p;
    }
    return 'default';
}

function dg_can_edit_role(string $role): bool
{
    $r = strtolower(trim($role));
    return in_array($r, [
        'master', 'fundador', 'diretoria', 'desenvolvedor',
        'gerente', 'gerencia', 'supervisor', 'sup_backoffice', 'lider', 'líder',
    ], true);
}

function dg_can_edit_company_goal(string $role): bool
{
    $r = strtolower(trim($role));
    return in_array($r, [
        'master', 'fundador', 'diretoria', 'desenvolvedor', 'gerente', 'gerencia',
    ], true);
}

function dg_read(PDO $pdo, string $periodKey): array
{
    dg_ensure_table($pdo);
    $st = $pdo->prepare('SELECT `company_goal`, `vendor_goals`, `updated_by`, `updated_at` FROM `dashboard_goals` WHERE `period_key` = ? LIMIT 1');
    $st->execute([$periodKey]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    if (!$row && $periodKey !== 'default') {
        $st->execute(['default']);
        $row = $st->fetch(PDO::FETCH_ASSOC);
    }
    if (!$row) {
        return [
            'periodKey' => $periodKey,
            'companyGoal' => null,
            'vendorGoals' => new stdClass(),
            'updatedBy' => null,
            'updatedAt' => null,
        ];
    }
    $vg = json_decode((string) ($row['vendor_goals'] ?? '{}'), true);
    if (!is_array($vg)) {
        $vg = [];
    }
    $cleanVg = [];
    foreach ($vg as $k => $v) {
        $num = round((float) $v, 2);
        if ($num > 0) {
            $cleanVg[(string) $k] = $num;
        }
    }
    return [
        'periodKey' => $periodKey,
        'companyGoal' => $row['company_goal'] !== null && (float) $row['company_goal'] > 0 ? round((float) $row['company_goal'], 2) : null,
        'vendorGoals' => $cleanVg === [] ? new stdClass() : $cleanVg,
        'updatedBy' => $row['updated_by'] ?? null,
        'updatedAt' => $row['updated_at'] ?? null,
    ];
}

$action = strtolower(trim((string) ($_GET['action'] ?? 'get')));
$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));

try {
    $pdo = soublu_pdo();

    if ($method === 'GET' && ($action === '' || $action === 'get')) {
        $periodKey = dg_norm_period((string) ($_GET['period'] ?? 'default'));
        soublu_json(['ok' => true, 'goals' => dg_read($pdo, $periodKey)]);
    }

    if ($method === 'POST' && $action === 'save') {
        $raw = file_get_contents('php://input') ?: '';
        $body = json_decode($raw, true);
        if (!is_array($body)) {
            soublu_json(['ok' => false, 'error' => 'JSON inválido.'], 400);
        }
        $role = (string) ($body['role'] ?? '');
        if (!dg_can_edit_role($role)) {
            soublu_json(['ok' => false, 'error' => 'Apenas Líder/Supervisor e Gerente/Diretoria podem definir metas.'], 403);
        }

        $periodKey = dg_norm_period((string) ($body['periodKey'] ?? $_GET['period'] ?? 'default'));
        $current = dg_read($pdo, $periodKey);
        $existingVg = is_array($current['vendorGoals']) ? $current['vendorGoals'] : [];

        $inVg = isset($body['vendorGoals']) && is_array($body['vendorGoals']) ? $body['vendorGoals'] : [];
        foreach ($inVg as $vid => $val) {
            $key = trim((string) $vid);
            if ($key === '') {
                continue;
            }
            $num = round((float) $val, 2);
            if ($num > 0) {
                $existingVg[$key] = $num;
            } else {
                unset($existingVg[$key]);
            }
        }

        $companyGoal = $current['companyGoal'];
        if (dg_can_edit_company_goal($role) && array_key_exists('companyGoal', $body)) {
            $cg = (float) ($body['companyGoal'] ?? 0);
            $companyGoal = $cg > 0 ? round($cg, 2) : null;
        }

        $actorName = substr(trim((string) ($body['actorName'] ?? $role)), 0, 120);
        $vgJson = json_encode($existingVg, JSON_UNESCAPED_UNICODE);

        $st = $pdo->prepare(
            "INSERT INTO `dashboard_goals` (`period_key`, `company_goal`, `vendor_goals`, `updated_by`)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               `company_goal` = VALUES(`company_goal`),
               `vendor_goals` = VALUES(`vendor_goals`),
               `updated_by` = VALUES(`updated_by`)"
        );
        $st->execute([$periodKey, $companyGoal, $vgJson, $actorName]);

        soublu_json(['ok' => true, 'goals' => dg_read($pdo, $periodKey)]);
    }

    soublu_json(['ok' => false, 'error' => 'Ação inválida.'], 400);
} catch (Throwable $e) {
    soublu_json(['ok' => false, 'error' => $e->getMessage()], 500);
}
