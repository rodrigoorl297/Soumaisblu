<?php
declare(strict_types=1);

final class PostgRestCompat
{
    /** Limite padrão quando o cliente não envia limit (evita SELECT * ilimitado). */
    private const DEFAULT_LIMIT = 200;

    /** Teto absoluto — mesmo se o cliente pedir mais. */
    private const HARD_CAP = 50000;

    /** Tetos por tabela pesada (menor que HARD_CAP). */
    private const TABLE_CAPS = [
        'proposals' => 2000,
        'users' => 2000,
        'transactions' => 1000,
        'clients' => 2000,
        'tickets' => 500,
        'vendor_pendencias' => 1000,
        'proposal_reminders' => 1000,
        'leads' => 50000,
        'wa_messages' => 500,
        'wa_chats' => 500,
        'finance_proposta_ops' => 1000,
        'proposal_archive' => 500,
        'beneficios_vouchers' => 1000,
        'rh_employees' => 1000,
        'internal_chat_messages' => 500,
        'internal_chat_threads' => 300,
        // Estoque de chips WhatsApp (Solicite um Número) — cap médio p/ listagens admin/vendedor.
        'wa_number_requests' => 500,
        'wa_numbers' => 500,
    ];

    private const ALLOWED = [
        'users', 'partners', 'products', 'transactions', 'orders', 'withdrawals',
        'clients', 'proposals', 'feedbacks', 'tickets', 'meetings',
        'trainings', 'training_attempts', 'training_mural',
        'training_mural_reads', 'training_mural_likes', 'training_mural_comments',
        'training_tracks', 'training_track_completions',
        'lead_batches', 'leads', 'lead_weekly_assignments', 'lead_daily_progress', 'lead_unlock_requests',
        'tim_referrals', 'contestations', 'partner_fiscal',
        'marketplace_services', 'marketplace_orders',
        'finance_suppliers', 'finance_expenses',
        'finance_adiantamento', 'finance_reembolso', 'finance_proposta_ops',
        'rh_companies', 'rh_resumes', 'rh_jobs', 'rh_employees',
        'rh_absence_justifications', 'rh_punishments', 'rh_dismissals',
        'rh_vagas', 'rh_vaga_candidatos', 'rh_trilhas_cargos',
        'rh_cbo', 'monitoria_atendimento',
        'bolao_copa_picks', 'bolao_copa_results',
        'beneficios_limites', 'beneficios_prestadores', 'beneficios_produtos', 'beneficios_vouchers', 'beneficios_fechamentos',
        'internal_chat_threads', 'internal_chat_messages',
        'account_block_events',
        'proposal_archive',
        // Tabelas do estoque de números WhatsApp (claim/release/admin).
        'wa_number_requests', 'wa_numbers',
        // Esteira de pendências do vendedor (bloqueio por atraso ≠ saque).
        'vendor_pendencias', 'proposal_reminders',
    ];

    /** Nome na API (snake_case) → coluna física no MySQL. */
    private const COLUMN_ALIASES = [
        'proposals' => [
            'comissao_elegivel' => 'comissaoElegivel',
            'comissao_recebida' => 'comissaoRecebida',
            'valor_comissao_recebida' => 'valorComissaoRecebida',
        ],
        'rh_resumes' => [
            'vaga_id' => 'vaga',
        ],
        'rh_employees' => [
            'emergencia_nome_1' => 'nome_emergencia_1',
            'emergencia_contato_1' => 'contato_emergencia_1',
            'emergencia_nome_2' => 'nome_emergencia_2',
            'emergencia_contato_2' => 'contato_emergencia_2',
        ],
    ];

    /** Coluna física → nome exposto na API (leitura). */
    private const REVERSE_ALIASES = [
        'rh_employees' => [
            'nome_emergencia_1' => 'emergencia_nome_1',
            'contato_emergencia_1' => 'emergencia_contato_1',
            'nome_emergencia_2' => 'emergencia_nome_2',
            'contato_emergencia_2' => 'emergencia_contato_2',
        ],
    ];

    private const JSON_COLUMNS = [
        'users' => ['attendance_data', 'login_days', 'payment_saved', 'vendor_tier_data', 'permissions', 'sonhos_data'],
        'finance_proposta_ops' => ['data'],
        'transactions' => ['meta'],
        'tickets' => ['messages', 'thread'],
        'vendor_pendencias' => ['history'],
        'meetings' => ['target_roles', 'acknowledgements', 'participant_ids'],
        'trainings' => ['questions', 'audience_roles'],
        'training_attempts' => ['answers', 'lesson_progress'],
        'training_mural' => ['audience_roles'],
        'training_tracks' => ['training_ids', 'audience_roles'],
        'partners' => ['permissions', 'meta'],
        'proposals' => ['attachments', 'history', 'meta', 'credito_retorno', 'credito_esteira'],
        'clients' => ['documents'],
        'orders' => ['items'],
        'withdrawals' => ['bank_account'],
        'lead_batches' => ['column_mapping'],
        'leads' => ['extra_data'],
        'tim_referrals' => ['attachments'],
        'contestations' => ['partner_response', 'attachments', 'admin_review'],
        'partner_fiscal' => ['dados_nf'],
        'marketplace_orders' => ['request_data', 'result_data'],
        'finance_expenses' => ['pix_snapshot', 'attachments'],
        'finance_adiantamento' => ['attachments'],
        'finance_reembolso' => ['attachments'],
        'rh_employees' => ['change_history', 'fontedata_meta', 'attachments', 'permissions', 'audit_log'],
        'rh_resumes' => ['attachments', 'fontedata_meta', 'avaliacao'],
        'rh_jobs' => ['attachments'],
        'rh_vagas' => ['history'],
        'rh_trilhas_cargos' => ['niveis'],
        'rh_vaga_candidatos' => ['history'],
        'rh_dismissals' => ['checklist'],
        'monitoria_atendimento' => ['evidence_attachments'],
        'beneficios_limites' => ['distribuicao'],
        'beneficios_vouchers' => ['detalhes_pedido'],
        'beneficios_fechamentos' => ['voucher_ids'],
        'proposal_archive' => ['snapshot'],
    ];

    private PDO $pdo;

    /** @var array<string, list<string>> */
    private array $tableColumnsCache = [];

    public function __construct(PDO $pdo)
    {
        $this->pdo = $pdo;
    }

    public function handle(string $table, string $method, ?array $body, string $queryString): array
    {
        if (!in_array($table, self::ALLOWED, true)) {
            throw new RuntimeException('Tabela não permitida: ' . $table, 404);
        }

        if ($table === 'users') {
            $this->ensureUsersExtraColumns();
        }
        if ($table === 'clients') {
            $this->ensureClientsExtraColumns();
        }
        if ($table === 'vendor_pendencias') {
            $this->ensureVendorPendenciasExtraColumns();
        }
        if ($table === 'proposals') {
            $this->ensureProposalsExtraColumns();
        }
        if ($table === 'training_mural') {
            $this->ensureTrainingMuralExtraColumns();
        }

        $params = $this->parseQuery($queryString);
        $method = strtoupper($method);

        if ($method === 'GET') {
            return $this->select($table, $params);
        }
        if ($method === 'POST') {
            return $this->insert($table, $body ?? [], $params);
        }
        if ($method === 'PATCH') {
            return $this->update($table, $body ?? [], $params);
        }
        if ($method === 'DELETE') {
            $this->delete($table, $params);
            return [];
        }
        throw new RuntimeException('Método não suportado: ' . $method, 405);
    }

    /** Colunas extras usadas pelo front (sonhos, etc.) — cria se faltar. */
    private function ensureUsersExtraColumns(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $done = true;
        try {
            $cols = $this->tableColumns('users');
            $need = [
                'sonhos_data' => 'LONGTEXT NULL',
                'training_block' => "TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1=bloqueado por treinamentos obrigatorios'",
                'account_block_active' => "TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1=conta bloqueada (nao cadastra proposta)'",
                'account_block_code' => "VARCHAR(8) NULL COMMENT 'codigo motivo bloqueio 001-005'",
                'account_block_at' => 'DATETIME NULL',
                'account_block_by' => 'VARCHAR(64) NULL',
                'pendency_block_active' => "TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1=bloqueado por pendencia vencida'",
                'pendency_block_at' => 'DATETIME NULL',
                'pendency_block_by' => 'VARCHAR(64) NULL',
                'pendency_block_pendencia_id' => 'VARCHAR(64) NULL',
            ];
            foreach ($need as $col => $ddl) {
                if (in_array($col, $cols, true)) {
                    continue;
                }
                $this->pdo->exec('ALTER TABLE `users` ADD COLUMN `' . $col . '` ' . $ddl);
                unset($this->tableColumnsCache['users']);
            }
        } catch (Throwable $e) {
            /* ambiente sem permissão ALTER — segue sem bloquear a API */
        }
    }

    /**
     * ensureClientsExtraColumns — cria banco/agência/conta no cadastro do cliente.
     * Usado na proposta (endereço + conta obrigatórios para o vendedor salvar).
     */
    private function ensureClientsExtraColumns(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $done = true;
        try {
            $cols = $this->tableColumns('clients');
            $need = [
                'banco' => "VARCHAR(120) NULL COMMENT 'Banco da conta do cliente'",
                'agencia' => "VARCHAR(32) NULL COMMENT 'Agencia da conta do cliente'",
                'conta' => "VARCHAR(64) NULL COMMENT 'Conta corrente do cliente'",
            ];
            foreach ($need as $col => $ddl) {
                if (in_array($col, $cols, true)) {
                    continue;
                }
                $this->pdo->exec('ALTER TABLE `clients` ADD COLUMN `' . $col . '` ' . $ddl);
                unset($this->tableColumnsCache['clients']);
            }
        } catch (Throwable $e) {
            /* ambiente sem permissão ALTER — segue sem bloquear a API */
        }
    }

    /**
     * ensureProposalsExtraColumns — JSON da esteira Compra de Dívida / crédito.
     * Sem credito_esteira o save perde o payload e o GET com select dessa coluna
     * retorna 500 (lista “Nenhuma proposta encontrada”).
     */
    private function ensureProposalsExtraColumns(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $done = true;
        try {
            $schema = __DIR__ . '/ProposalMysqlSchema.php';
            if (is_file($schema)) {
                require_once $schema;
            }
            if (function_exists('soublu_ensure_proposals_json_columns')) {
                soublu_ensure_proposals_json_columns($this->pdo);
                unset($this->tableColumnsCache['proposals']);
                return;
            }
            $cols = $this->tableColumns('proposals');
            $need = [
                'credito_esteira' => 'LONGTEXT NULL',
                'credito_retorno' => 'LONGTEXT NULL',
                'meta' => 'LONGTEXT NULL',
                'attachments' => 'LONGTEXT NULL',
                'history' => 'LONGTEXT NULL',
                'protocolo' => 'VARCHAR(64) NULL',
            ];
            foreach ($need as $col => $ddl) {
                if (in_array($col, $cols, true)) {
                    continue;
                }
                $this->pdo->exec('ALTER TABLE `proposals` ADD COLUMN `' . $col . '` ' . $ddl);
                unset($this->tableColumnsCache['proposals']);
            }
        } catch (Throwable $e) {
            /* sem ALTER — front usa select safe sem credito_esteira */
        }
    }

    /**
     * ensureVendorPendenciasExtraColumns — cliente da proposta na esteira.
     * Sem isso o card só mostra vendedor; BO precisa ver cliente + proposta.
     */
    private function ensureVendorPendenciasExtraColumns(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $done = true;
        try {
            $cols = $this->tableColumns('vendor_pendencias');
            $need = [
                'client_name' => "VARCHAR(255) NULL COMMENT 'Nome do cliente da proposta vinculada'",
                'client_cpf' => "VARCHAR(14) NULL COMMENT 'CPF do cliente (somente digitos ou mascarado)'",
            ];
            foreach ($need as $col => $ddl) {
                if (in_array($col, $cols, true)) {
                    continue;
                }
                $this->pdo->exec('ALTER TABLE `vendor_pendencias` ADD COLUMN `' . $col . '` ' . $ddl);
                unset($this->tableColumnsCache['vendor_pendencias']);
            }
        } catch (Throwable $e) {
            /* ambiente sem permissão ALTER — segue sem bloquear a API */
        }
    }

    /**
     * ensureTrainingMuralExtraColumns — garante colunas usadas pelo Mural da Empresa.
     */
    private function ensureTrainingMuralExtraColumns(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $done = true;
        try {
            $cols = $this->tableColumns('training_mural');
            $need = [
                'body' => 'LONGTEXT NULL',
                'partner_root_id' => 'VARCHAR(64) NULL',
                'created_by' => 'VARCHAR(64) NULL',
                'mural_scope' => 'VARCHAR(64) NULL',
                'author_department' => 'VARCHAR(128) NULL',
                'channel' => 'VARCHAR(128) NULL',
                'image_url' => 'VARCHAR(500) NULL',
                'exige_ciencia' => 'TINYINT(1) NOT NULL DEFAULT 0',
            ];
            foreach ($need as $col => $ddl) {
                if (in_array($col, $cols, true)) {
                    continue;
                }
                $this->pdo->exec('ALTER TABLE `training_mural` ADD COLUMN `' . $col . '` ' . $ddl);
                unset($this->tableColumnsCache['training_mural']);
            }
        } catch (Throwable $e) {
            /* ambiente sem permissão ALTER — segue sem bloquear a API */
        }
    }

    /** Aplica default + teto por tabela (nunca devolve resultado ilimitado). */
    private function resolveLimit(string $table, mixed $requested): int
    {
        $tableCap = self::TABLE_CAPS[$table] ?? self::HARD_CAP;
        $cap = min(self::HARD_CAP, max(1, (int) $tableCap));
        if ($requested === null || $requested === '' || (int) $requested <= 0) {
            if ($table === 'leads' || $table === 'lead_weekly_assignments') {
                return $cap;
            }
            return min(self::DEFAULT_LIMIT, $cap);
        }
        return max(1, min((int) $requested, $cap));
    }

    private function parseQuery(string $qs): array
    {
        $out = [
            'select' => '*',
            'filters' => [],
            'or' => [],
            'order' => null,
            'limit' => null,
            'offset' => null,
            'on_conflict' => null,
        ];
        if ($qs === '') {
            return $out;
        }
        parse_str(ltrim($qs, '?'), $pairs);
        foreach ($pairs as $key => $val) {
            if ($key === 'select') {
                $out['select'] = (string) $val;
            } elseif ($key === 'order') {
                $out['order'] = (string) $val;
            } elseif ($key === 'limit') {
                $out['limit'] = (int) $val;
            } elseif ($key === 'offset') {
                $out['offset'] = (int) $val;
            } elseif ($key === 'on_conflict') {
                $out['on_conflict'] = (string) $val;
            } elseif ($key === 'or') {
                $out['or'] = $this->parseOrGroup((string) $val);
            } elseif (preg_match('/^(eq|ilike|like)\.(.+)$/s', (string) $val, $m)) {
                $op = ($m[1] === 'like') ? 'ilike' : $m[1];
                $out['filters'][] = [
                    'col' => (string) $key,
                    'op' => $op,
                    'val' => $m[2],
                ];
            } elseif ((string) $val === 'is.null') {
                $out['filters'][] = ['col' => (string) $key, 'op' => 'is', 'val' => 'null'];
            } elseif (str_starts_with((string) $val, 'in.(')) {
                $out['filters'][] = ['col' => (string) $key, 'op' => 'in', 'val' => (string) $val];
            }
        }
        return $out;
    }

    private function parseOrGroup(string $raw): array
    {
        $inner = trim($raw, '()');
        $parts = preg_split('/\s*,\s*/', $inner) ?: [];
        $conds = [];
        foreach ($parts as $p) {
            if (preg_match('/^([^.]+)\.(eq|ilike|like)\.(.+)$/', $p, $m)) {
                $op = ($m[2] === 'like') ? 'ilike' : $m[2];
                $conds[] = ['col' => $m[1], 'op' => $op, 'val' => $m[3]];
            }
        }
        return $conds;
    }

    private function select(string $table, array $params): array
    {
        $cols = $params['select'] === '*' ? '*' : $this->quoteSelect($table, $params['select']);
        $sql = "SELECT {$cols} FROM `{$table}`";
        [$where, $bind] = $this->buildWhere($table, $params);
        if ($where !== '') {
            $sql .= ' WHERE ' . $where;
        }
        if ($params['order']) {
            $orderSql = $this->parseOrder($table, $params['order']);
            if ($orderSql !== '') {
                $sql .= ' ORDER BY ' . $orderSql;
            }
        }
        $lim = $this->resolveLimit($table, $params['limit'] ?? null);
        $off = max(0, (int) ($params['offset'] ?? 0));
        $sql .= $off > 0 ? (' LIMIT ' . $off . ',' . $lim) : (' LIMIT ' . $lim);
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($bind);
        $rows = $stmt->fetchAll();
        $mapped = array_map(fn ($r) => $this->hydrateRow($table, $r), $rows);
        if ($table === 'users') {
            $mapped = array_values(array_filter(
                $mapped,
                static fn (array $r): bool => trim((string) ($r['id'] ?? '')) !== ''
            ));
        }
        return $mapped;
    }

    /**
     * pdoScalarRow — um valor escalar por coluna (JSON se array/objeto).
     * PDO não faz bind de array (MySQL 1136) e o placeholder :phone come :phone2.
     */
    private function pdoScalarRow(array $row): array
    {
        $out = [];
        foreach ($row as $k => $v) {
            if (is_array($v) || (is_object($v) && !$v instanceof DateTimeInterface)) {
                $encoded = json_encode($v, JSON_UNESCAPED_UNICODE);
                $v = $encoded === false ? '{}' : $encoded;
            } elseif (is_bool($v)) {
                $v = $v ? 1 : 0;
            }
            $out[$k] = $v;
        }
        return $out;
    }

    private function insert(string $table, array $body, array $params): array
    {
        $items = isset($body[0]) ? $body : [$body];
        $out = [];
        foreach ($items as $item) {
            if (!is_array($item)) {
                continue;
            }
            $row = $this->prepareRow($table, $item);
            $row = $this->ensureAutoId($table, $row);
            if ($params['on_conflict']) {
                $out[] = $this->upsert($table, $row, $params['on_conflict']);
            } else {
                $row = $this->pdoScalarRow($row);
                $cols = array_keys($row);
                $sql = sprintf(
                    'INSERT INTO `%s` (`%s`) VALUES (%s)',
                    $table,
                    implode('`,`', $cols),
                    implode(',', array_fill(0, count($cols), '?'))
                );
                $stmt = $this->pdo->prepare($sql);
                $stmt->execute(array_values($row));
                $out[] = $this->hydrateRow($table, $row);
            }
        }
        return $out;
    }

    private function upsert(string $table, array $row, string $conflictCol): array
    {
        $row = $this->pdoScalarRow($row);
        $cols = array_keys($row);
        $updates = [];
        foreach ($cols as $c) {
            if ($c === $conflictCol) {
                continue;
            }
            $updates[] = "`{$c}`=VALUES(`{$c}`)";
        }
        $sql = sprintf(
            'INSERT INTO `%s` (`%s`) VALUES (%s) ON DUPLICATE KEY UPDATE %s',
            $table,
            implode('`,`', $cols),
            implode(',', array_fill(0, count($cols), '?')),
            implode(',', $updates)
        );
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute(array_values($row));
        return $this->hydrateRow($table, $row);
    }

    private function update(string $table, array $body, array $params): array
    {
        $row = $this->prepareRow($table, $body);
        if (!$row) {
            if (is_array($body) && $body !== []) {
                throw new RuntimeException('Nenhum campo válido para atualizar (verifique colunas do banco).', 400);
            }
            return [];
        }
        $sets = [];
        foreach (array_keys($row) as $c) {
            $sets[] = "`{$c}` = :{$c}";
        }
        $sql = "UPDATE `{$table}` SET " . implode(', ', $sets);
        [$where, $bind] = $this->buildWhere($table, $params);
        if ($where === '') {
            throw new RuntimeException('PATCH sem filtro não permitido.', 400);
        }
        $sql .= ' WHERE ' . $where;
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($row + $bind);
        if ($table === 'proposals' && isset($row['updated_at'])) {
            $idFilters = array_values(array_filter($params['filters'], static fn ($f) => $f['col'] === 'id' && $f['op'] === 'eq'));
            $revisionFilters = array_filter($params['filters'], static fn ($f) => $f['col'] === 'updated_at');
            if (count($idFilters) === 1 && $revisionFilters) {
                if ($stmt->rowCount() === 0) return [];
                $params['filters'] = $idFilters;
            }
        }
        return $this->select($table, $params);
    }

    /**
     * delete — para propostas NÃO apaga a linha: arquiva na Localweb e cancela.
     * Outras tabelas seguem DELETE SQL normal.
     */
    private function delete(string $table, array $params): void
    {
        if ($table === 'proposals') {
            $this->archiveInsteadOfDeleteProposals($params);
            return;
        }
        if ($table === 'proposal_archive') {
            throw new RuntimeException('Arquivo da Localweb não pode ser apagado pela API.', 403);
        }
        $sql = "DELETE FROM `{$table}`";
        [$where, $bind] = $this->buildWhere($table, $params);
        if ($where === '') {
            throw new RuntimeException('DELETE sem filtro não permitido.', 400);
        }
        $sql .= ' WHERE ' . $where;
        try {
            $stmt = $this->pdo->prepare($sql);
            $stmt->execute($bind);
        } catch (Throwable $e) {
            $msg = $e->getMessage();
            if (preg_match('/foreign key|constraint|1451|1217/i', $msg)) {
                throw new RuntimeException('Não foi possível excluir: há vínculos no banco.', 409);
            }
            throw $e;
        }
    }

    /**
     * archiveInsteadOfDeleteProposals — intercepta DELETE /proposals.
     * 1) Cópia JSON + linha em proposal_archive (disco Localweb).
     * 2) Paga: não altera a ficha viva (409 se só tinha paga).
     * 3) Demais: status Cancelado. A proposta continua pesquisável pelo CPF.
     */
    private function archiveInsteadOfDeleteProposals(array $params): void
    {
        require_once __DIR__ . '/ProposalArchive.php';
        soublu_proposal_archive_ensure_table($this->pdo);
        $lookup = $params;
        $lookup['select'] = '*';
        if (($lookup['limit'] ?? null) === null || (int) $lookup['limit'] <= 0) {
            $lookup['limit'] = 50;
        }
        $rows = $this->select('proposals', $lookup);
        if (!$rows) {
            return;
        }
        $actor = soublu_request_actor_name();
        $paidKept = 0;
        foreach ($rows as $row) {
            if (!is_array($row) || empty($row['id'])) {
                continue;
            }
            soublu_archive_proposal($this->pdo, $row, 'api_delete', $actor);
            if (soublu_proposal_row_is_paid($row)) {
                $paidKept++;
                continue;
            }
            soublu_retire_proposal_to_cancelled($this->pdo, $row, $actor);
        }
        if ($paidKept > 0 && $paidKept === count($rows)) {
            throw new RuntimeException(
                'Proposta paga não é apagada. Cópia de segurança salva na Localweb (uploads/proposal-archive).',
                409
            );
        }
    }

    private function buildWhere(string $table, array $params): array
    {
        $parts = [];
        $bind = [];
        $i = 0;
        foreach ($params['filters'] as $f) {
            $col = $this->resolveCol($table, $f['col']);
            $key = 'p' . $i++;
            if ($f['op'] === 'eq') {
                if ($f['val'] === 'null') {
                    $parts[] = "`{$col}` IS NULL";
                } else {
                    $parts[] = "`{$col}` = :{$key}";
                    $bind[$key] = $this->normalizeFilterBind($f['col'], $this->decodeFilterVal($f['val']));
                }
            } elseif ($f['op'] === 'ilike') {
                [$sqlFrag, $pattern] = $this->buildIlike($col, $key, $f['val']);
                $parts[] = $sqlFrag;
                $bind[$key] = $pattern;
            } elseif ($f['op'] === 'is' && $f['val'] === 'null') {
                $parts[] = "`{$col}` IS NULL";
            } elseif (str_starts_with($f['val'], 'in.(')) {
                $vals = $this->parseInList($f['val']);
                if ($vals) {
                    $inKeys = [];
                    foreach ($vals as $v) {
                        $ik = 'p' . $i++;
                        $inKeys[] = ':' . $ik;
                        $bind[$ik] = $v;
                    }
                    $parts[] = "`{$col}` IN (" . implode(',', $inKeys) . ')';
                }
            }
        }
        if ($params['or']) {
            $orParts = [];
            foreach ($params['or'] as $f) {
                $col = $this->resolveCol($table, $f['col']);
                $key = 'p' . $i++;
                if ($f['op'] === 'eq') {
                    $orParts[] = "`{$col}` = :{$key}";
                    $bind[$key] = $this->normalizeFilterBind($f['col'], $this->decodeFilterVal($f['val']));
                } elseif ($f['op'] === 'ilike') {
                    [$sqlFrag, $pattern] = $this->buildIlike($col, $key, $f['val']);
                    $orParts[] = $sqlFrag;
                    $bind[$key] = $pattern;
                }
            }
            if ($orParts) {
                $parts[] = '(' . implode(' OR ', $orParts) . ')';
            }
        }
        return [implode(' AND ', $parts), $bind];
    }

    private function parseInList(string $val): array
    {
        if (!preg_match('/^in\.\((.*)\)$/s', $val, $m)) {
            return [];
        }
        return array_map('trim', explode(',', $m[1]));
    }

    private function decodeFilterVal(string $v): string
    {
        return rawurldecode($v);
    }

    /**
     * PostgREST ilike: *foo* → %foo% (case-insensitive via LOWER).
     * @return array{0:string,1:string} [sqlFragment, bindPattern]
     */
    private function buildIlike(string $col, string $bindKey, string $rawVal): array
    {
        $raw = $this->decodeFilterVal($rawVal);
        if (str_contains($raw, '*')) {
            $pattern = str_replace('*', '%', $raw);
        } else {
            $pattern = '%' . $raw . '%';
        }
        // LOWER garante case-insensitive mesmo com collation binária.
        return ["LOWER(`{$col}`) LIKE LOWER(:{$bindKey})", $pattern];
    }

    /** MySQL TINYINT(1): active=eq.true deve virar 1, não a string "true". */
    private function normalizeFilterBind(string $col, string $val): string|int
    {
        static $boolCols = [
            'active', 'show_points', 'doc_verified', 'approved_by_master', 'approved_by_financial',
            'met_target', 'lock_triggered', 'passed', 'is_lead_locked', 'is_partner',
            'cc_money_active', 'acesso_clube', 'exige_ciencia', 'pinned', 'training_block',
            'account_block_active', 'pendency_block_active',
        ];
        if (!in_array($col, $boolCols, true)) {
            return $val;
        }
        $low = strtolower(trim($val));
        if ($low === 'true' || $low === '1') {
            return 1;
        }
        if ($low === 'false' || $low === '0') {
            return 0;
        }
        return $val;
    }

    private function parseOrder(string $table, string $order): string
    {
        $existingCols = array_flip($this->tableColumns($table));
        $bits = [];
        foreach (explode(',', $order) as $part) {
            $p = trim($part);
            if (preg_match('/^([a-zA-Z0-9_]+)\.(asc|desc)(?:\.nulls(?:first|last))?$/i', $p, $m)) {
                $col = $this->resolveCol($table, $m[1]);
                if (isset($existingCols[$col])) {
                    $bits[] = '`' . $col . '` ' . strtoupper($m[2]);
                }
            }
        }
        if ($bits) {
            return implode(', ', $bits);
        }
        if (isset($existingCols['created_at'])) {
            return '`created_at` DESC';
        }
        if (isset($existingCols['id'])) {
            return '`id` DESC';
        }
        return '';
    }

    private function quoteSelect(string $table, string $select): string
    {
        $seen = [];
        $parts = [];
        $existingCols = array_flip($this->tableColumns($table));
        foreach (explode(',', $select) as $raw) {
            $col = trim($raw);
            if ($col === '' || $col === '*') {
                continue;
            }
            $this->safeCol($col);
            $physical = $this->resolveCol($table, $col);
            if (!isset($existingCols[$physical])) {
                continue;
            }
            if (isset($seen[$physical])) {
                continue;
            }
            $seen[$physical] = true;
            if ($physical !== $col) {
                $parts[] = '`' . $physical . '` AS `' . $col . '`';
            } else {
                $parts[] = '`' . $physical . '`';
            }
        }
        return $parts ? implode(',', $parts) : '*';
    }

    private function safeCol(string $col): string
    {
        if (!preg_match('/^[a-zA-Z0-9_]+$/', $col)) {
            throw new RuntimeException('Coluna inválida.', 400);
        }
        return $col;
    }

    private function resolveCol(string $table, string $col): string
    {
        $this->safeCol($col);
        return self::COLUMN_ALIASES[$table][$col] ?? $col;
    }

    /** @return list<string> */
    private function tableColumns(string $table): array
    {
        if (!isset($this->tableColumnsCache[$table])) {
            $stmt = $this->pdo->query('SHOW COLUMNS FROM `' . $table . '`');
            $rows = $stmt ? $stmt->fetchAll(PDO::FETCH_ASSOC) : [];
            $this->tableColumnsCache[$table] = array_values(array_filter(array_map(
                static fn (array $r): string => (string) ($r['Field'] ?? ''),
                $rows
            )));
        }
        return $this->tableColumnsCache[$table];
    }

    private function filterRowToTable(string $table, array $row): array
    {
        if ($row === []) {
            return [];
        }
        $allowed = array_flip($this->tableColumns($table));
        $filtered = [];
        foreach ($row as $k => $v) {
            if (isset($allowed[$k])) {
                $filtered[$k] = $v;
            }
        }
        return $filtered;
    }

    /** Gera `id` quando o front não envia (tabelas benefícios exigem PK). */
    private function ensureAutoId(string $table, array $row): array
    {
        static $prefixes = [
            'beneficios_limites' => 'ben_lim_',
            'beneficios_prestadores' => 'ben_pre_',
            'beneficios_produtos' => 'ben_prd_',
            'beneficios_vouchers' => 'ben_vou_',
            'beneficios_fechamentos' => 'ben_fec_',
            'training_tracks' => 'trktrk_',
            'training_track_completions' => 'trkcmp_',
            'internal_chat_threads' => 'ich_th_',
            'internal_chat_messages' => 'ich_msg_',
        ];
        if (!isset($prefixes[$table])) {
            return $row;
        }
        $id = trim((string) ($row['id'] ?? ''));
        if ($id !== '') {
            return $row;
        }
        try {
            $row['id'] = $prefixes[$table] . bin2hex(random_bytes(6));
        } catch (Throwable $e) {
            $row['id'] = $prefixes[$table] . dechex(time()) . dechex(random_int(0, 0xffffff));
        }
        return $row;
    }

    private function prepareRow(string $table, array $item): array
    {
        if ($table === 'proposals' && isset($item['attachments']) && is_array($item['attachments'])) {
            require_once dirname(__DIR__) . '/lib/FileStorage.php';
            $uploadDir = defined('UPLOAD_DIR') ? (string) UPLOAD_DIR : (dirname(__DIR__, 2) . '/uploads');
            $item['attachments'] = soublu_attachments_normalize_for_api($item['attachments'], $uploadDir, true);
        }
        if ($table === 'partners' && isset($item['meta']) && is_array($item['meta'])) {
            require_once dirname(__DIR__) . '/lib/FileStorage.php';
            $uploadDir = defined('UPLOAD_DIR') ? (string) UPLOAD_DIR : (dirname(__DIR__, 2) . '/uploads');
            $item['meta'] = soublu_partner_meta_normalize_for_api($item['meta'], $uploadDir, true);
        }
        if ($table === 'leads' && array_key_exists('cpf', $item) && function_exists('soublu_leads_normalize_cpf')) {
            $item['cpf'] = soublu_leads_normalize_cpf($item['cpf']);
        }
        $jsonCols = self::JSON_COLUMNS[$table] ?? [];
        $row = [];
        foreach ($item as $k => $v) {
            if (!preg_match('/^[a-zA-Z0-9_]+$/', (string) $k)) {
                continue;
            }
            $physical = $this->resolveCol($table, (string) $k);
            if (in_array($physical, $jsonCols, true)) {
                if ($v === null) {
                    $row[$physical] = null;
                } elseif (is_string($v)) {
                    $row[$physical] = $v;
                } else {
                    $row[$physical] = json_encode($v, JSON_UNESCAPED_UNICODE);
                }
            } elseif (is_bool($v)) {
                $row[$physical] = $v ? 1 : 0;
            } elseif (is_array($v) || (is_object($v) && !$v instanceof DateTimeInterface)) {
                // PDO não aceita array no bind — vira 1136 (column count vs values).
                $row[$physical] = json_encode($v, JSON_UNESCAPED_UNICODE);
            } else {
                $row[$physical] = $v;
            }
        }
        return $this->filterRowToTable($table, $row);
    }

    private function hydrateRow(string $table, array $row): array
    {
        $jsonCols = self::JSON_COLUMNS[$table] ?? [];
        foreach ($row as $k => $v) {
            if (in_array($k, $jsonCols, true) && is_string($v) && $v !== '') {
                $decoded = json_decode($v, true);
                if (json_last_error() === JSON_ERROR_NONE) {
                    $row[$k] = $decoded;
                }
            }
            if (in_array($k, ['active', 'show_points', 'doc_verified', 'approved_by_master', 'approved_by_financial', 'met_target', 'lock_triggered', 'passed', 'is_lead_locked', 'is_partner', 'cc_money_active', 'acesso_clube', 'exige_ciencia', 'pinned', 'training_block', 'account_block_active', 'pendency_block_active'], true)) {
                $row[$k] = (bool) (int) $v;
            }
        }
        if ($table === 'proposals' && isset($row['attachments']) && is_array($row['attachments'])) {
            require_once dirname(__DIR__) . '/lib/FileStorage.php';
            $uploadDir = defined('UPLOAD_DIR') ? (string) UPLOAD_DIR : (dirname(__DIR__, 2) . '/uploads');
            $row['attachments'] = soublu_attachments_normalize_for_api($row['attachments'], $uploadDir, false);
        }
        if ($table === 'partners' && isset($row['meta']) && is_array($row['meta'])) {
            require_once dirname(__DIR__) . '/lib/FileStorage.php';
            $uploadDir = defined('UPLOAD_DIR') ? (string) UPLOAD_DIR : (dirname(__DIR__, 2) . '/uploads');
            $row['meta'] = soublu_partner_meta_normalize_for_api($row['meta'], $uploadDir, false);
        }
        if ($table === 'leads' && array_key_exists('cpf', $row) && function_exists('soublu_leads_normalize_cpf')) {
            $row['cpf'] = soublu_leads_normalize_cpf($row['cpf']);
        }
        foreach (self::REVERSE_ALIASES[$table] ?? [] as $physical => $apiName) {
            if (array_key_exists($physical, $row) && !array_key_exists($apiName, $row)) {
                $row[$apiName] = $row[$physical];
            }
        }
        return $row;
    }
}
