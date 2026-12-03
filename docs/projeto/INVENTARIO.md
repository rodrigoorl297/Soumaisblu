# Inventário do código

[Voltar ao índice](../PROJETO.md)

Gerado de `c8ec612fe7bfc69d1e5177eeae8059ecae5ad439` por `python tools/generate_documentation_inventory.py --ref c8ec612fe7bfc69d1e5177eeae8059ecae5ad439`.

Leitura estática de arquivos rastreados. Não é inventário do servidor nem esquema físico do banco. Ações, permissões e ativação precisam da análise específica de cada módulo. Nenhum segredo ou dado real é incluído.

## Quantidades na referência

| Tipo | Arquivos |
|---|---:|
| `.php` | 132 |
| `.js` | 113 |
| `.html` | 38 |
| `.css` | 35 |
| `.sql` | 17 |

## Páginas HTML

HTMLs duplicados da raiz e de pages/ são entradas distintas; conferir referências de assets.

- [admin.html](../../admin.html)
- [cadastro.html](../../cadastro.html)
- [clube-beneficios.html](../../clube-beneficios.html)
- [debug-datepick.html](../../debug-datepick.html)
- [debug-modal-pe.html](../../debug-modal-pe.html)
- [employee.html](../../employee.html)
- [financeiro-sections.html](../../financeiro-sections.html)
- [financeiro.html](../../financeiro.html)
- [index.html](../../index.html)
- [leads-employee.html](../../leads-employee.html)
- [leads-manager.html](../../leads-manager.html)
- [monitoramento.html](../../monitoramento.html)
- [politica-privacidade.html](../../politica-privacidade.html)
- [politicas.html](../../politicas.html)
- [producao.html](../../producao.html)
- [rh-justificativa-section.html](../../rh-justificativa-section.html)
- [rh-manager.html](../../rh-manager.html)
- [termos.html](../../termos.html)
- [whatsapp.html](../../whatsapp.html)
- [pages/admin-beneficios.html](../../pages/admin-beneficios.html)
- [pages/admin.html](../../pages/admin.html)
- [pages/calendario.html](../../pages/calendario.html)
- [pages/clube-beneficios.html](../../pages/clube-beneficios.html)
- [pages/employee.html](../../pages/employee.html)
- [pages/financeiro-sections.html](../../pages/financeiro-sections.html)
- [pages/financeiro.html](../../pages/financeiro.html)
- [pages/folha-embed.html](../../pages/folha-embed.html)
- [pages/folha-pagamento.html](../../pages/folha-pagamento.html)
- [pages/juridico-manager.html](../../pages/juridico-manager.html)
- [pages/leads-employee.html](../../pages/leads-employee.html)
- [pages/leads-manager.html](../../pages/leads-manager.html)
- [pages/monitoramento.html](../../pages/monitoramento.html)
- [pages/monitoria-atendimento.html](../../pages/monitoria-atendimento.html)
- [pages/prestador.html](../../pages/prestador.html)
- [pages/rh-justificativa-section.html](../../pages/rh-justificativa-section.html)
- [pages/rh-manager.html](../../pages/rh-manager.html)
- [pages/treinamentos.html](../../pages/treinamentos.html)
- [pages/whatsapp.html](../../pages/whatsapp.html)

## Entradas PHP de api/

A classificação administrativa é conservadora por nome; não certifica que os demais endpoints sejam inofensivos.

| Arquivo | Classificação |
|---|---|
| [api/attachment-proxy.php](../../api/attachment-proxy.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/boleto-webhook.php](../../api/boleto-webhook.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/bootstrap.php](../../api/bootstrap.php) | Biblioteca de bootstrap; não é contrato de integração |
| [api/calendar.php](../../api/calendar.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/cbo.php](../../api/cbo.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/chipeira_numbers.php](../../api/chipeira_numbers.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/chipeira_whatsapp_check.php](../../api/chipeira_whatsapp_check.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/chunk-deploy.php](../../api/chunk-deploy.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/clear-ghost-leads.php](../../api/clear-ghost-leads.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/consigbot.php](../../api/consigbot.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/consulta-cnpj.php](../../api/consulta-cnpj.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/credito_api.php](../../api/credito_api.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/credito_pix_auto_api.php](../../api/credito_pix_auto_api.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/daily-production.php](../../api/daily-production.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/debug-session-log.php](../../api/debug-session-log.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/file.php](../../api/file.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/finance-schedule-cron.php](../../api/finance-schedule-cron.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/finance.php](../../api/finance.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/fintech-corban.php](../../api/fintech-corban.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/folha_api.php](../../api/folha_api.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/fontedata.php](../../api/fontedata.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/health.php](../../api/health.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/hyperflow-boleto.php](../../api/hyperflow-boleto.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/mercadinho-charge.php](../../api/mercadinho-charge.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/migrate-beneficios-whatsapp.php](../../api/migrate-beneficios-whatsapp.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-bloqueio-saque.php](../../api/migrate-bloqueio-saque.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-bolao-copa.php](../../api/migrate-bolao-copa.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-cadastro-hero.php](../../api/migrate-cadastro-hero.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-cadastro-nofooter.php](../../api/migrate-cadastro-nofooter.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-chipeira-numeros.php](../../api/migrate-chipeira-numeros.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-clients-search.php](../../api/migrate-clients-search.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-credit-proposals.php](../../api/migrate-credit-proposals.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-credito.php](../../api/migrate-credito.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-db-init-fast.php](../../api/migrate-db-init-fast.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-finance-proposta-ops.php](../../api/migrate-finance-proposta-ops.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-internal-chat.php](../../api/migrate-internal-chat.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-locaweb-cutover.php](../../api/migrate-locaweb-cutover.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-mural-ciencia.php](../../api/migrate-mural-ciencia.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-mural-engagement.php](../../api/migrate-mural-engagement.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-mural-image.php](../../api/migrate-mural-image.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-partner-comissao.php](../../api/migrate-partner-comissao.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-proposals-comissao.php](../../api/migrate-proposals-comissao.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-rh-carreira.php](../../api/migrate-rh-carreira.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-rh-cbo.php](../../api/migrate-rh-cbo.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-rh-core.php](../../api/migrate-rh-core.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-rh-hierarchy.php](../../api/migrate-rh-hierarchy.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-rh-justif-hours.php](../../api/migrate-rh-justif-hours.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-rh-resume-avaliacao.php](../../api/migrate-rh-resume-avaliacao.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-rh-vagas.php](../../api/migrate-rh-vagas.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-training-progress.php](../../api/migrate-training-progress.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-training-tracks.php](../../api/migrate-training-tracks.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-users-account-block.php](../../api/migrate-users-account-block.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-users-acesso-clube.php](../../api/migrate-users-acesso-clube.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-users-cc-money.php](../../api/migrate-users-cc-money.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-users-columns.php](../../api/migrate-users-columns.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-users-training-block.php](../../api/migrate-users-training-block.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-vendor-pendencias.php](../../api/migrate-vendor-pendencias.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-wa-number-requests.php](../../api/migrate-wa-number-requests.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-wa-numbers.php](../../api/migrate-wa-numbers.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/migrate-whatsapp.php](../../api/migrate-whatsapp.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/nextbilling-debug.php](../../api/nextbilling-debug.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/nextbilling-probe.php](../../api/nextbilling-probe.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/nextbilling.php](../../api/nextbilling.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/novati.php](../../api/novati.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/parceiros.php](../../api/parceiros.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/partner-cadastro.php](../../api/partner-cadastro.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/pix_api.php](../../api/pix_api.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/proposal-catalog.php](../../api/proposal-catalog.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/purge-demo-users.php](../../api/purge-demo-users.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/purge-eleva-transactions.php](../../api/purge-eleva-transactions.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/purge-vendor-comissao-history.php](../../api/purge-vendor-comissao-history.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/recover-dismissed.php](../../api/recover-dismissed.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/remote-deploy.php](../../api/remote-deploy.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/repair-beneficios-ids.php](../../api/repair-beneficios-ids.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/repair-partner-attachments.php](../../api/repair-partner-attachments.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/repair-proposal-attachments.php](../../api/repair-proposal-attachments.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/repair-timestamps-brt.php](../../api/repair-timestamps-brt.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/repair-user-roles.php](../../api/repair-user-roles.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/repair-vendor-comissao.php](../../api/repair-vendor-comissao.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/reset-lead-distribution.php](../../api/reset-lead-distribution.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/rest-ping.php](../../api/rest-ping.php) | Entrada/diagnóstico REST; conferir contrato |
| [api/rest-v1.php](../../api/rest-v1.php) | Entrada/diagnóstico REST; conferir contrato |
| [api/restore-archived-proposal.php](../../api/restore-archived-proposal.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/scan-partner-docs.php](../../api/scan-partner-docs.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/server-inventory.php](../../api/server-inventory.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/upload.php](../../api/upload.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |
| [api/upload_test.php](../../api/upload_test.php) | Administrativo/diagnóstico histórico; não executar no fluxo comum |
| [api/whatsapp_api.php](../../api/whatsapp_api.php) | Serviço de módulo ou integração; conferir método, autenticação e efeitos |

## Tabelas permitidas no REST

61 nomes no allowlist de `PostgRestCompat`. Teto não é o limite padrão: em geral são 200 linhas; leads e atribuições semanais têm exceções. Financeiro pode ter bloqueios adicionais na entrada REST.

| Tabela | Teto de leitura |
|---|---:|
| `account_block_events` | 50000 |
| `beneficios_fechamentos` | 50000 |
| `beneficios_limites` | 50000 |
| `beneficios_prestadores` | 50000 |
| `beneficios_produtos` | 50000 |
| `beneficios_vouchers` | 1000 |
| `bolao_copa_picks` | 50000 |
| `bolao_copa_results` | 50000 |
| `clients` | 2000 |
| `contestations` | 50000 |
| `feedbacks` | 50000 |
| `finance_adiantamento` | 50000 |
| `finance_expenses` | 50000 |
| `finance_proposta_ops` | 1000 |
| `finance_reembolso` | 50000 |
| `finance_suppliers` | 50000 |
| `internal_chat_messages` | 500 |
| `internal_chat_threads` | 300 |
| `lead_batches` | 50000 |
| `lead_daily_progress` | 50000 |
| `lead_unlock_requests` | 50000 |
| `lead_weekly_assignments` | 50000 |
| `leads` | 50000 |
| `marketplace_orders` | 50000 |
| `marketplace_services` | 50000 |
| `meetings` | 50000 |
| `monitoria_atendimento` | 50000 |
| `orders` | 50000 |
| `partner_fiscal` | 50000 |
| `partners` | 50000 |
| `products` | 50000 |
| `proposal_archive` | 500 |
| `proposal_reminders` | 1000 |
| `proposals` | 2000 |
| `rh_absence_justifications` | 50000 |
| `rh_cbo` | 50000 |
| `rh_companies` | 50000 |
| `rh_dismissals` | 50000 |
| `rh_employees` | 1000 |
| `rh_jobs` | 50000 |
| `rh_punishments` | 50000 |
| `rh_resumes` | 50000 |
| `rh_trilhas_cargos` | 50000 |
| `rh_vaga_candidatos` | 50000 |
| `rh_vagas` | 50000 |
| `tickets` | 500 |
| `tim_referrals` | 50000 |
| `training_attempts` | 50000 |
| `training_mural` | 50000 |
| `training_mural_comments` | 50000 |
| `training_mural_likes` | 50000 |
| `training_mural_reads` | 50000 |
| `training_track_completions` | 50000 |
| `training_tracks` | 50000 |
| `trainings` | 50000 |
| `transactions` | 1000 |
| `users` | 2000 |
| `vendor_pendencias` | 1000 |
| `wa_number_requests` | 500 |
| `wa_numbers` | 500 |
| `withdrawals` | 50000 |

## Referências estáticas de CREATE/ALTER TABLE

Extração de nomes literais em PHP/SQL. Pode incluir caminhos legados ou fallback e omitir nomes construídos dinamicamente. Existir uma referência não garante migração aplicada, tabela ativa ou cobertura de todas as colunas.

| Tabela mencionada | Fontes |
|---|---|
| `account_block_events` | [api/migrate-users-account-block.php](../../api/migrate-users-account-block.php) |
| `acima` | [api/migrate-wa-numbers.php](../../api/migrate-wa-numbers.php) |
| `beneficios_fechamentos` | [api/lib/BeneficiosMysqlSchema.php](../../api/lib/BeneficiosMysqlSchema.php) |
| `beneficios_limites` | [api/lib/BeneficiosMysqlSchema.php](../../api/lib/BeneficiosMysqlSchema.php) |
| `beneficios_prestadores` | [api/lib/BeneficiosMysqlSchema.php](../../api/lib/BeneficiosMysqlSchema.php), [api/migrate-beneficios-whatsapp.php](../../api/migrate-beneficios-whatsapp.php) |
| `beneficios_produtos` | [api/lib/BeneficiosMysqlSchema.php](../../api/lib/BeneficiosMysqlSchema.php) |
| `beneficios_vouchers` | [api/lib/BeneficiosMysqlSchema.php](../../api/lib/BeneficiosMysqlSchema.php) |
| `bolao_copa_picks` | [api/migrate-bolao-copa.php](../../api/migrate-bolao-copa.php), [supabase/migrations/20260628_bolao_copa.sql](../../supabase/migrations/20260628_bolao_copa.sql) |
| `bolao_copa_results` | [api/migrate-bolao-copa.php](../../api/migrate-bolao-copa.php), [supabase/migrations/20260628_bolao_copa.sql](../../supabase/migrations/20260628_bolao_copa.sql) |
| `calendar_categories` | [database/migrations/20261202_calendar_categories.sql](../../database/migrations/20261202_calendar_categories.sql) |
| `calendar_events` | [database/migrations/20261202_calendar.sql](../../database/migrations/20261202_calendar.sql), [database/migrations/20261202_calendar_categories.sql](../../database/migrations/20261202_calendar_categories.sql), [database/migrations/20261202_calendar_client_status.sql](../../database/migrations/20261202_calendar_client_status.sql) |
| `clients` | [api/lib/PostgRestCompat.php](../../api/lib/PostgRestCompat.php) |
| `credit_proposals` | [api/lib/CreditProposalMysqlSchema.php](../../api/lib/CreditProposalMysqlSchema.php), [mysql/migrations/20260622_credit_proposals.sql](../../mysql/migrations/20260622_credit_proposals.sql), [supabase/migrations/20260622_credit_proposals.sql](../../supabase/migrations/20260622_credit_proposals.sql) |
| `daily_production_enrollments` | [api/lib/DailyProduction.php](../../api/lib/DailyProduction.php) |
| `daily_production_history` | [api/lib/DailyProduction.php](../../api/lib/DailyProduction.php) |
| `daily_production_reports` | [api/lib/DailyProduction.php](../../api/lib/DailyProduction.php) |
| `daily_production_settings` | [api/lib/DailyProduction.php](../../api/lib/DailyProduction.php) |
| `finance_adiantamento` | [api/lib/FinanceMysqlSchema.php](../../api/lib/FinanceMysqlSchema.php) |
| `finance_proposta_ops` | [api/migrate-finance-proposta-ops.php](../../api/migrate-finance-proposta-ops.php) |
| `finance_reembolso` | [api/lib/FinanceMysqlSchema.php](../../api/lib/FinanceMysqlSchema.php) |
| `finance_suppliers` | [api/lib/FinanceWorkbookMysqlSchema.php](../../api/lib/FinanceWorkbookMysqlSchema.php), [supabase/migrations/20261006_finance_workbook.sql](../../supabase/migrations/20261006_finance_workbook.sql) |
| `finance_workbook` | [api/lib/FinanceWorkbookMysqlSchema.php](../../api/lib/FinanceWorkbookMysqlSchema.php), [supabase/migrations/20261006_finance_workbook.sql](../../supabase/migrations/20261006_finance_workbook.sql) |
| `internal_chat_messages` | [api/lib/InternalChatMysqlSchema.php](../../api/lib/InternalChatMysqlSchema.php) |
| `internal_chat_threads` | [api/lib/InternalChatMysqlSchema.php](../../api/lib/InternalChatMysqlSchema.php) |
| `lead_unlock_requests` | [api/lib/LeadsMysqlSchema.php](../../api/lib/LeadsMysqlSchema.php) |
| `leads` | [api/lib/LeadsMysqlSchema.php](../../api/lib/LeadsMysqlSchema.php) |
| `lp_parceiros` | [api/lib/lp-admin.php](../../api/lib/lp-admin.php) |
| `partners` | [api/partner-cadastro.php](../../api/partner-cadastro.php) |
| `proposal_archive` | [api/lib/ProposalArchive.php](../../api/lib/ProposalArchive.php) |
| `proposal_reminders` | [api/migrate-vendor-pendencias.php](../../api/migrate-vendor-pendencias.php) |
| `proposals` | [api/lib/PostgRestCompat.php](../../api/lib/PostgRestCompat.php), [api/lib/ProposalMysqlSchema.php](../../api/lib/ProposalMysqlSchema.php), [api/migrate-proposals-comissao.php](../../api/migrate-proposals-comissao.php), [supabase/migrations/20260901_proposal_horario_videochamada.sql](../../supabase/migrations/20260901_proposal_horario_videochamada.sql), [supabase/migrations/20260901_proposal_servidor_fields.sql](../../supabase/migrations/20260901_proposal_servidor_fields.sql), [supabase/migrations/20261006_proposal_workflow_meta.sql](../../supabase/migrations/20261006_proposal_workflow_meta.sql) |
| `rh_absence_justifications` | [api/lib/RhMysqlSchema.php](../../api/lib/RhMysqlSchema.php) |
| `rh_cbo` | [api/lib/RhMysqlSchema.php](../../api/lib/RhMysqlSchema.php) |
| `rh_employees` | [api/lib/RhMysqlSchema.php](../../api/lib/RhMysqlSchema.php) |
| `rh_jobs` | [api/lib/RhMysqlSchema.php](../../api/lib/RhMysqlSchema.php) |
| `rh_trilhas_cargos` | [api/lib/RhMysqlSchema.php](../../api/lib/RhMysqlSchema.php) |
| `rh_vaga_candidatos` | [api/lib/RhMysqlSchema.php](../../api/lib/RhMysqlSchema.php) |
| `rh_vagas` | [api/lib/RhMysqlSchema.php](../../api/lib/RhMysqlSchema.php) |
| `schema_repairs` | [api/repair-timestamps-brt.php](../../api/repair-timestamps-brt.php) |
| `training_attempts` | [api/lib/TrainingTracksMysqlSchema.php](../../api/lib/TrainingTracksMysqlSchema.php) |
| `training_mural` | [api/lib/TrainingTracksMysqlSchema.php](../../api/lib/TrainingTracksMysqlSchema.php) |
| `training_mural_comments` | [api/lib/TrainingTracksMysqlSchema.php](../../api/lib/TrainingTracksMysqlSchema.php) |
| `training_mural_likes` | [api/lib/TrainingTracksMysqlSchema.php](../../api/lib/TrainingTracksMysqlSchema.php) |
| `training_mural_reads` | [api/lib/TrainingTracksMysqlSchema.php](../../api/lib/TrainingTracksMysqlSchema.php) |
| `training_track_completions` | [api/lib/TrainingTracksMysqlSchema.php](../../api/lib/TrainingTracksMysqlSchema.php) |
| `training_tracks` | [api/lib/TrainingTracksMysqlSchema.php](../../api/lib/TrainingTracksMysqlSchema.php) |
| `transactions` | [api/lib/FinanceWorkbookMysqlSchema.php](../../api/lib/FinanceWorkbookMysqlSchema.php) |
| `users` | [api/lib/PostgRestCompat.php](../../api/lib/PostgRestCompat.php), [api/migrate-users-account-block.php](../../api/migrate-users-account-block.php), [api/migrate-users-acesso-clube.php](../../api/migrate-users-acesso-clube.php), [api/migrate-users-cc-money.php](../../api/migrate-users-cc-money.php), [api/migrate-users-columns.php](../../api/migrate-users-columns.php), [api/migrate-users-training-block.php](../../api/migrate-users-training-block.php), [api/migrate-vendor-pendencias.php](../../api/migrate-vendor-pendencias.php) |
| `vendor_pendencias` | [api/lib/PostgRestCompat.php](../../api/lib/PostgRestCompat.php), [api/migrate-vendor-pendencias.php](../../api/migrate-vendor-pendencias.php) |
| `wa_chats` | [mysql/migrations/20260624_whatsapp_tables.sql](../../mysql/migrations/20260624_whatsapp_tables.sql) |
| `wa_connections` | [mysql/migrations/20260624_whatsapp_tables.sql](../../mysql/migrations/20260624_whatsapp_tables.sql) |
| `wa_messages` | [mysql/migrations/20260624_whatsapp_tables.sql](../../mysql/migrations/20260624_whatsapp_tables.sql) |
| `wa_number_requests` | [api/migrate-wa-number-requests.php](../../api/migrate-wa-number-requests.php), [mysql/migrations/20260910_wa_number_requests.sql](../../mysql/migrations/20260910_wa_number_requests.sql) |
| `wa_numbers` | [api/chipeira_numbers.php](../../api/chipeira_numbers.php), [api/migrate-wa-numbers.php](../../api/migrate-wa-numbers.php), [mysql/migrations/20260910b_wa_numbers.sql](../../mysql/migrations/20260910b_wa_numbers.sql) |
| `whatsapp_chats` | [api/migrate-whatsapp.php](../../api/migrate-whatsapp.php), [supabase/migrations/20260621_whatsapp.sql](../../supabase/migrations/20260621_whatsapp.sql) |
| `whatsapp_instances` | [api/migrate-whatsapp.php](../../api/migrate-whatsapp.php), [supabase/migrations/20260621_whatsapp.sql](../../supabase/migrations/20260621_whatsapp.sql), [supabase/migrations/20260703_wa_session_revoked.sql](../../supabase/migrations/20260703_wa_session_revoked.sql) |
| `whatsapp_messages` | [api/migrate-whatsapp.php](../../api/migrate-whatsapp.php), [supabase/migrations/20260621_whatsapp.sql](../../supabase/migrations/20260621_whatsapp.sql) |

## Migrações SQL rastreadas

- [database/migrations/20261202_calendar.sql](../../database/migrations/20261202_calendar.sql)
- [database/migrations/20261202_calendar_categories.sql](../../database/migrations/20261202_calendar_categories.sql)
- [database/migrations/20261202_calendar_client_status.sql](../../database/migrations/20261202_calendar_client_status.sql)
- [mysql/migrations/20260622_credit_proposals.sql](../../mysql/migrations/20260622_credit_proposals.sql)
- [mysql/migrations/20260624_whatsapp_tables.sql](../../mysql/migrations/20260624_whatsapp_tables.sql)
- [mysql/migrations/20260910_wa_number_requests.sql](../../mysql/migrations/20260910_wa_number_requests.sql)
- [mysql/migrations/20260910b_wa_numbers.sql](../../mysql/migrations/20260910b_wa_numbers.sql)
- [supabase/migrations/20260621_storage_uploads.sql](../../supabase/migrations/20260621_storage_uploads.sql)
- [supabase/migrations/20260621_whatsapp.sql](../../supabase/migrations/20260621_whatsapp.sql)
- [supabase/migrations/20260622_credit_proposals.sql](../../supabase/migrations/20260622_credit_proposals.sql)
- [supabase/migrations/20260622_storage_buckets_full.sql](../../supabase/migrations/20260622_storage_buckets_full.sql)
- [supabase/migrations/20260628_bolao_copa.sql](../../supabase/migrations/20260628_bolao_copa.sql)
- [supabase/migrations/20260703_wa_session_revoked.sql](../../supabase/migrations/20260703_wa_session_revoked.sql)
- [supabase/migrations/20260901_proposal_horario_videochamada.sql](../../supabase/migrations/20260901_proposal_horario_videochamada.sql)
- [supabase/migrations/20260901_proposal_servidor_fields.sql](../../supabase/migrations/20260901_proposal_servidor_fields.sql)
- [supabase/migrations/20261006_finance_workbook.sql](../../supabase/migrations/20261006_finance_workbook.sql)
- [supabase/migrations/20261006_proposal_workflow_meta.sql](../../supabase/migrations/20261006_proposal_workflow_meta.sql)

## Configurações privadas referenciadas

Somente nomes e locais de referência. Os valores não são lidos nem documentados. Nem todas as configurações são carregadas pelo bootstrap geral; algumas são específicas de integrações.

| Nome | Referências no código |
|---|---|
| `config.boleto.local.php` | [api/bootstrap.php](../../api/bootstrap.php), [api/remote-deploy.php](../../api/remote-deploy.php) |
| `config.cutover.local.php` | [api/pix_api.php](../../api/pix_api.php), [api/remote-deploy.php](../../api/remote-deploy.php) |
| `config.db.local.php` | [api/bootstrap.php](../../api/bootstrap.php), [api/mercadinho-charge.php](../../api/mercadinho-charge.php), [api/migrate-credito.php](../../api/migrate-credito.php), [api/pix_api.php](../../api/pix_api.php) |
| `config.evolution.local.php` | [api/bootstrap.php](../../api/bootstrap.php), [api/lib/EvolutionClient.php](../../api/lib/EvolutionClient.php), [api/remote-deploy.php](../../api/remote-deploy.php), [api/whatsapp_api.php](../../api/whatsapp_api.php) |
| `config.fintech-corban.local.php` | [api/chunk-deploy.php](../../api/chunk-deploy.php), [api/fintech-corban.php](../../api/fintech-corban.php), [api/remote-deploy.php](../../api/remote-deploy.php) |
| `config.nextbilling.local.php` | [api/bootstrap.php](../../api/bootstrap.php), [api/nextbilling.php](../../api/nextbilling.php), [api/remote-deploy.php](../../api/remote-deploy.php) |
| `config.pix.local.php` | [api/bootstrap.php](../../api/bootstrap.php), [api/credito_pix_auto_api.php](../../api/credito_pix_auto_api.php), [api/fontedata.php](../../api/fontedata.php), [api/lib/EfiPayPixAutomatico.php](../../api/lib/EfiPayPixAutomatico.php), [api/novati.php](../../api/novati.php), [api/pix_api.php](../../api/pix_api.php), [api/remote-deploy.php](../../api/remote-deploy.php) |
| `config.sistemaweb.local.php` | [api/bootstrap.php](../../api/bootstrap.php), [api/folha_api.php](../../api/folha_api.php), [api/lib/SistemaWebClient.php](../../api/lib/SistemaWebClient.php), [api/remote-deploy.php](../../api/remote-deploy.php) |
| `config.stack.local.php` | [api/bootstrap.php](../../api/bootstrap.php) |
| `config.supabase.local.php` | [api/bootstrap.php](../../api/bootstrap.php), [api/file.php](../../api/file.php), [api/lib/SupabaseLegacy.php](../../api/lib/SupabaseLegacy.php), [api/lib/SupabaseV2.php](../../api/lib/SupabaseV2.php), [api/remote-deploy.php](../../api/remote-deploy.php), [api/upload_test.php](../../api/upload_test.php) |
| `config.whaticket.local.php` | [api/bootstrap.php](../../api/bootstrap.php), [api/lib/WhaticketClient.php](../../api/lib/WhaticketClient.php) |
| `config.zapi.local.php` | [api/bootstrap.php](../../api/bootstrap.php), [api/lib/ZApiClient.php](../../api/lib/ZApiClient.php), [api/whatsapp_api.php](../../api/whatsapp_api.php) |

## Scripts JavaScript

- [js/admin-beneficios.js](../../js/admin-beneficios.js)
- [js/admin.js](../../js/admin.js)
- [js/attendance-penalty.js](../../js/attendance-penalty.js)
- [js/auth.js](../../js/auth.js)
- [js/base-path.js](../../js/base-path.js)
- [js/bolao-copa.js](../../js/bolao-copa.js)
- [js/bootstrap.bundle.min.js](../../js/bootstrap.bundle.min.js)
- [js/br-holidays.js](../../js/br-holidays.js)
- [js/cadastro-parceiro.js](../../js/cadastro-parceiro.js)
- [js/calendario.js](../../js/calendario.js)
- [js/cbo-data.js](../../js/cbo-data.js)
- [js/cbo.js](../../js/cbo.js)
- [js/clients-search-fix.js](../../js/clients-search-fix.js)
- [js/clients.js](../../js/clients.js)
- [js/clube-beneficios.js](../../js/clube-beneficios.js)
- [js/commission-engine.js](../../js/commission-engine.js)
- [js/config.js](../../js/config.js)
- [js/consigbot.js](../../js/consigbot.js)
- [js/conta-bloqueio-saque.js](../../js/conta-bloqueio-saque.js)
- [js/conta-corrente.js](../../js/conta-corrente.js)
- [js/contestacao.js](../../js/contestacao.js)
- [js/credito-fluxo.js](../../js/credito-fluxo.js)
- [js/credito-propostas-api.js](../../js/credito-propostas-api.js)
- [js/daily-production.js](../../js/daily-production.js)
- [js/dashboard-motion.js](../../js/dashboard-motion.js)
- [js/db-connect.js](../../js/db-connect.js)
- [js/db-init-fast.js](../../js/db-init-fast.js)
- [js/db.js](../../js/db.js)
- [js/employee.js](../../js/employee.js)
- [js/esteira-compra-divida.js](../../js/esteira-compra-divida.js)
- [js/esteira-credito.js](../../js/esteira-credito.js)
- [js/esteira-pendencias.js](../../js/esteira-pendencias.js)
- [js/finance-access.js](../../js/finance-access.js)
- [js/finance-workbook.js](../../js/finance-workbook.js)
- [js/financeiro-boletos.js](../../js/financeiro-boletos.js)
- [js/financeiro-boot.js](../../js/financeiro-boot.js)
- [js/financeiro-credito.js](../../js/financeiro-credito.js)
- [js/financeiro-page.js](../../js/financeiro-page.js)
- [js/financeiro-propostas.js](../../js/financeiro-propostas.js)
- [js/financeiro-reembolso.js](../../js/financeiro-reembolso.js)
- [js/fiscal-parceiro.js](../../js/fiscal-parceiro.js)
- [js/folha-pagamento.js](../../js/folha-pagamento.js)
- [js/fontedata.js](../../js/fontedata.js)
- [js/fornecedor-financeiro.js](../../js/fornecedor-financeiro.js)
- [js/hostinger-connect.js](../../js/hostinger-connect.js)
- [js/internal-chat.js](../../js/internal-chat.js)
- [js/juridico-manager.js](../../js/juridico-manager.js)
- [js/landing.js](../../js/landing.js)
- [js/leads-cpf.js](../../js/leads-cpf.js)
- [js/leads-db.js](../../js/leads-db.js)
- [js/leads-employee.js](../../js/leads-employee.js)
- [js/leads-import.js](../../js/leads-import.js)
- [js/leads-manager.js](../../js/leads-manager.js)
- [js/login.js](../../js/login.js)
- [js/marketplace-blu.js](../../js/marketplace-blu.js)
- [js/masterProposal.js](../../js/masterProposal.js)
- [js/meetings.js](../../js/meetings.js)
- [js/monitoramento.js](../../js/monitoramento.js)
- [js/monitoria-atendimento.js](../../js/monitoria-atendimento.js)
- [js/mural-upload-fix.js](../../js/mural-upload-fix.js)
- [js/novati.js](../../js/novati.js)
- [js/painel-sonhos.js](../../js/painel-sonhos.js)
- [js/partner-comissao-tabela.js](../../js/partner-comissao-tabela.js)
- [js/partner-comissao-view.js](../../js/partner-comissao-view.js)
- [js/partner-ops.js](../../js/partner-ops.js)
- [js/partners-ui.js](../../js/partners-ui.js)
- [js/partners.js](../../js/partners.js)
- [js/pedido-alert.js](../../js/pedido-alert.js)
- [js/pix-automatico-credito.js](../../js/pix-automatico-credito.js)
- [js/pix-autorizar-employee.js](../../js/pix-autorizar-employee.js)
- [js/pix-config.js](../../js/pix-config.js)
- [js/portaria-routing.js](../../js/portaria-routing.js)
- [js/prestador-servicos.js](../../js/prestador-servicos.js)
- [js/profile.js](../../js/profile.js)
- [js/proposal-workflow.js](../../js/proposal-workflow.js)
- [js/proposals.js](../../js/proposals.js)
- [js/proposta-credito.js](../../js/proposta-credito.js)
- [js/provider-portal.js](../../js/provider-portal.js)
- [js/rh-carreira.js](../../js/rh-carreira.js)
- [js/rh-feedback.js](../../js/rh-feedback.js)
- [js/rh-justificativa-boot.js](../../js/rh-justificativa-boot.js)
- [js/rh-manager.js](../../js/rh-manager.js)
- [js/rh-ops.js](../../js/rh-ops.js)
- [js/rh-relatorios.js](../../js/rh-relatorios.js)
- [js/rh-ui.js](../../js/rh-ui.js)
- [js/rh-vagas.js](../../js/rh-vagas.js)
- [js/roulette-ui.js](../../js/roulette-ui.js)
- [js/sales-ranking.js](../../js/sales-ranking.js)
- [js/security-guard.js](../../js/security-guard.js)
- [js/simulacao.js](../../js/simulacao.js)
- [js/store-shop.js](../../js/store-shop.js)
- [js/supabase-connect.js](../../js/supabase-connect.js)
- [js/tabelas-compra-divida.js](../../js/tabelas-compra-divida.js)
- [js/tabelas-fitech.js](../../js/tabelas-fitech.js)
- [js/tabelas-futuro.js](../../js/tabelas-futuro.js)
- [js/tickets.js](../../js/tickets.js)
- [js/tim.js](../../js/tim.js)
- [js/training-tracks.js](../../js/training-tracks.js)
- [js/trainings.js](../../js/trainings.js)
- [js/ui.js](../../js/ui.js)
- [js/vendor-tier-points.js](../../js/vendor-tier-points.js)
- [js/vendor/xlsx.full.min.js](../../js/vendor/xlsx.full.min.js)
- [js/wa-audio-recorder.js](../../js/wa-audio-recorder.js)
- [js/wa-emoji-mart.js](../../js/wa-emoji-mart.js)
- [js/wa-number-requests.js](../../js/wa-number-requests.js)
- [js/waspeed-kanban.js](../../js/waspeed-kanban.js)
- [js/whatsapp-chat.js](../../js/whatsapp-chat.js)
- [js/whatsapp-kanban.js](../../js/whatsapp-kanban.js)
- [js/whatsapp-page.js](../../js/whatsapp-page.js)
- [js/withdrawal-flow.js](../../js/withdrawal-flow.js)
- [js/withdrawal-rules.js](../../js/withdrawal-rules.js)

## Folhas de estilo

- [css/bolao-copa.css](../../css/bolao-copa.css)
- [css/bootstrap-bridge.css](../../css/bootstrap-bridge.css)
- [css/bootstrap.min.css](../../css/bootstrap.min.css)
- [css/brand-blu.css](../../css/brand-blu.css)
- [css/cadastro-parceiro.css](../../css/cadastro-parceiro.css)
- [css/calendario.css](../../css/calendario.css)
- [css/clube-beneficios.css](../../css/clube-beneficios.css)
- [css/colors-orange.css](../../css/colors-orange.css)
- [css/consigbot.css](../../css/consigbot.css)
- [css/daily-production.css](../../css/daily-production.css)
- [css/dashboard-motion.css](../../css/dashboard-motion.css)
- [css/folha-pagamento.css](../../css/folha-pagamento.css)
- [css/global.css](../../css/global.css)
- [css/internal-chat.css](../../css/internal-chat.css)
- [css/landing.css](../../css/landing.css)
- [css/layout.css](../../css/layout.css)
- [css/leads.css](../../css/leads.css)
- [css/login.css](../../css/login.css)
- [css/monitoramento.css](../../css/monitoramento.css)
- [css/monitoria-atendimento.css](../../css/monitoria-atendimento.css)
- [css/painel-sonhos.css](../../css/painel-sonhos.css)
- [css/proposals-page.css](../../css/proposals-page.css)
- [css/provider-portal.css](../../css/provider-portal.css)
- [css/rh-carreira.css](../../css/rh-carreira.css)
- [css/rh-modules.css](../../css/rh-modules.css)
- [css/roulette.css](../../css/roulette.css)
- [css/store.css](../../css/store.css)
- [css/style.css](../../css/style.css)
- [css/training-tracks.css](../../css/training-tracks.css)
- [css/trainings.css](../../css/trainings.css)
- [css/variables.css](../../css/variables.css)
- [css/waspeed.css](../../css/waspeed.css)
- [css/whatsapp-app.css](../../css/whatsapp-app.css)
- [css/whatsapp-chat.css](../../css/whatsapp-chat.css)
- [css/withdrawal.css](../../css/withdrawal.css)

## Bibliotecas PHP

- [api/lib/BeneficiosMysqlSchema.php](../../api/lib/BeneficiosMysqlSchema.php)
- [api/lib/Calendar.php](../../api/lib/Calendar.php)
- [api/lib/CreditProposalMysqlRepository.php](../../api/lib/CreditProposalMysqlRepository.php)
- [api/lib/CreditProposalMysqlSchema.php](../../api/lib/CreditProposalMysqlSchema.php)
- [api/lib/CreditProposalRepository.php](../../api/lib/CreditProposalRepository.php)
- [api/lib/DailyProduction.php](../../api/lib/DailyProduction.php)
- [api/lib/EfiPayClient.php](../../api/lib/EfiPayClient.php)
- [api/lib/EfiPayPixAutomatico.php](../../api/lib/EfiPayPixAutomatico.php)
- [api/lib/EvolutionClient.php](../../api/lib/EvolutionClient.php)
- [api/lib/FileStorage.php](../../api/lib/FileStorage.php)
- [api/lib/FinanceMysqlSchema.php](../../api/lib/FinanceMysqlSchema.php)
- [api/lib/FinanceSchedule.php](../../api/lib/FinanceSchedule.php)
- [api/lib/FinanceSession.php](../../api/lib/FinanceSession.php)
- [api/lib/FinanceWorkbookMysqlSchema.php](../../api/lib/FinanceWorkbookMysqlSchema.php)
- [api/lib/HttpClient.php](../../api/lib/HttpClient.php)
- [api/lib/InternalChatMysqlSchema.php](../../api/lib/InternalChatMysqlSchema.php)
- [api/lib/LeadsMysqlSchema.php](../../api/lib/LeadsMysqlSchema.php)
- [api/lib/MetaWhatsAppClient.php](../../api/lib/MetaWhatsAppClient.php)
- [api/lib/PostgRestCompat.php](../../api/lib/PostgRestCompat.php)
- [api/lib/ProposalArchive.php](../../api/lib/ProposalArchive.php)
- [api/lib/ProposalMysqlSchema.php](../../api/lib/ProposalMysqlSchema.php)
- [api/lib/RhMysqlSchema.php](../../api/lib/RhMysqlSchema.php)
- [api/lib/SistemaWebClient.php](../../api/lib/SistemaWebClient.php)
- [api/lib/SupabaseClient.php](../../api/lib/SupabaseClient.php)
- [api/lib/SupabaseLegacy.php](../../api/lib/SupabaseLegacy.php)
- [api/lib/SupabaseV2.php](../../api/lib/SupabaseV2.php)
- [api/lib/TrainingTracksMysqlSchema.php](../../api/lib/TrainingTracksMysqlSchema.php)
- [api/lib/UploadChunks.php](../../api/lib/UploadChunks.php)
- [api/lib/WhaticketClient.php](../../api/lib/WhaticketClient.php)
- [api/lib/WhatsAppClientFactory.php](../../api/lib/WhatsAppClientFactory.php)
- [api/lib/WhatsAppRepository.php](../../api/lib/WhatsAppRepository.php)
- [api/lib/WithdrawalRepositoryMysql.php](../../api/lib/WithdrawalRepositoryMysql.php)
- [api/lib/ZApiClient.php](../../api/lib/ZApiClient.php)
- [api/lib/lp-admin-actions.php](../../api/lib/lp-admin-actions.php)
- [api/lib/lp-admin.php](../../api/lib/lp-admin.php)
- [api/lib/lp-mailer.php](../../api/lib/lp-mailer.php)
- [api/lib/lp-partner-archive.php](../../api/lib/lp-partner-archive.php)
- [api/lib/lp-soublu.php](../../api/lib/lp-soublu.php)

## Testes rastreados

- [tests/calendar.test.php](../../tests/calendar.test.php)
- [tests/commission-engine.test.cjs](../../tests/commission-engine.test.cjs)
- [tests/credit-bank-fields.test.cjs](../../tests/credit-bank-fields.test.cjs)
- [tests/credit-return-to-digitacao.test.cjs](../../tests/credit-return-to-digitacao.test.cjs)
- [tests/credit-table-catalog.test.cjs](../../tests/credit-table-catalog.test.cjs)
- [tests/daily-production-auth.test.cjs](../../tests/daily-production-auth.test.cjs)
- [tests/daily-production-export.test.cjs](../../tests/daily-production-export.test.cjs)
- [tests/daily-production-ui.test.cjs](../../tests/daily-production-ui.test.cjs)
- [tests/daily-production.test.php](../../tests/daily-production.test.php)
- [tests/finance-schedule.test.php](../../tests/finance-schedule.test.php)
- [tests/finance-session.test.php](../../tests/finance-session.test.php)
- [tests/finance-workbook.test.cjs](../../tests/finance-workbook.test.cjs)
- [tests/leads-distribution.test.cjs](../../tests/leads-distribution.test.cjs)
- [tests/proposal-workflow.test.cjs](../../tests/proposal-workflow.test.cjs)
- [tests/provider-portal.test.cjs](../../tests/provider-portal.test.cjs)
- [tests/sales-ranking-periods.test.cjs](../../tests/sales-ranking-periods.test.cjs)
- [tests/test_calendar_http.py](../../tests/test_calendar_http.py)
- [tests/test_release.py](../../tests/test_release.py)

## Manutenção do inventário

Regenerar após mudanças de rotas, módulos, esquema ou configuração. Revisar o diff; não executar os endpoints listados para gerar esta página. O script usa apenas Git e arquivos de código.
