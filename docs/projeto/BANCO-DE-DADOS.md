# Banco de dados

[Voltar ao índice](../PROJETO.md) · Base de código: `c8ec612`.

## Escopo do modelo

O backend principal é MySQL através de PDO. Há migrações PostgreSQL/Supabase e repositórios de compatibilidade. Esta página é um mapa lógico e um dicionário dos contratos centrais; não é uma exportação certificada do esquema físico de produção.

O [inventário](INVENTARIO.md) lista as tabelas permitidas no REST e as fontes de DDL identificadas no código. Uma tabela permitida pode não existir em um ambiente incompleto; uma tabela dedicada pode existir sem fazer parte do REST.

## Modelo lógico

```mermaid
erDiagram
    USERS ||--o{ USERS : "chefia admin_id"
    USERS ||--o{ CLIENTS : "cadastro ou vendedor"
    USERS ||--o{ PROPOSALS : "responsabilidade comercial"
    CLIENTS ||--o{ PROPOSALS : "vinculo ou CPF"
    USERS ||--o{ CALENDAR_EVENTS : "owner_id"
    USERS ||--o{ CALENDAR_CATEGORIES : "owner_id"
    USERS ||--o{ DAILY_PRODUCTION_REPORTS : "user_id"
    USERS ||--o{ CREDIT_PROPOSALS : "employee_id"
```

As ligações acima representam relações utilizadas pela aplicação. Não afirmam existência de foreign keys físicas. Algumas relações são por CPF, aliases ou JSON; a integridade deve ser conferida antes de migração ou exclusão.

## Famílias de dados

| Família | Tabelas centrais | Observação |
|---|---|---|
| Pessoas e organização | `users`, `partners` | Atividade, cargo, hierarquia e permissões. |
| CRM | `clients`, `proposals`, `proposal_archive`, `vendor_pendencias`, `proposal_reminders` | Cliente, ficha, anexos e histórico; propostas removidas têm tratamento de arquivamento. |
| Crédito específico | `credit_proposals` | Acesso pela API de crédito própria; possui `esteira`, `retorno` e protocolo. |
| Leads | `lead_batches`, `leads`, `lead_weekly_assignments`, `lead_daily_progress`, `lead_unlock_requests` | Importação, distribuição, acompanhamento e desbloqueio. |
| Financeiro e loja | `transactions`, `withdrawals`, `orders`, `products`, `finance_*` | Nem todos os registros financeiros usam o mesmo endpoint ou representação. |
| Produção diária | `daily_production_settings`, `daily_production_enrollments`, `daily_production_reports`, `daily_production_history` | Serviço dedicado; não listado no CRUD genérico. |
| Agenda | `calendar_events`, `calendar_categories` | Serviço dedicado com dono, versão e exclusão lógica. |
| Comunicação | `wa_*`, `internal_chat_*`, `meetings` | Parte do WhatsApp pode utilizar backend próprio/legado. |
| RH | `rh_*` | Funcionários, ausências, vagas, candidatos, carreira e desligamento. |
| Treinamento | `trainings`, `training_attempts`, `training_tracks`, `training_track_completions`, `training_mural*` | Conteúdo, avaliações, progresso e interação. |
| Outros módulos | `monitoria_atendimento`, `tim_referrals`, `contestations`, `partner_fiscal`, `marketplace_*`, `beneficios_*`, `bolao_copa_*` | Existência no banco não indica exposição atual no menu. |

## Dicionário: pessoas e clientes

| Campo lógico | Uso |
|---|---|
| `users.id` | Identificador do login; usado pelos módulos para consultar a conta atual. |
| `users.name`, `email`, `matricula` | Identificação e localizadores de login conforme o endpoint. |
| `users.role`, `active` | Perfil e estado da conta. |
| `users.admin_id`, `partner_root_id` | Chefia e organização parceira; não equivalem a departamento. |
| `users.permissions` | JSON de permissões conforme módulo. |
| `users.password` | Campo de autenticação legado; alguns serviços aceitam hash e compatibilidade com valor histórico. Nunca exportar nem documentar valores. |
| `clients.id`, `cpf` | Identificação; CPF deve ser tratado como texto para preservar zeros iniciais. |
| `clients.name` / `nome` | Nome, conforme o esquema e o adaptador. |
| `phone`, `phone1`, `phone2`, `email` | Contatos; a disponibilidade física depende do esquema. |
| `address`, `banco`, `agencia`, `conta` | Endereço e dados bancários quando suportados pelo formulário/esquema. |
| `documents` | JSON com referências a documentos; não é o conteúdo binário. |
| `vendor_id`, `supervisor_id` ou equivalentes | Responsabilidade cadastrada; conferir os nomes reais no banco antes de integrar. |

O documento externo propõe usar CPF como ID de cliente. É uma convenção possível da integração, não uma invariável garantida para todos os registros históricos. Consultar por CPF e aproveitar o ID existente; não trocar IDs nem fundir duplicados automaticamente.

## Dicionário: propostas

| Grupo | Campos e significado |
|---|---|
| Identificação | `id`, `numero`, `protocolo`. A unicidade e o tamanho físico devem ser conferidos no esquema do ambiente. |
| Cliente | `client_id`, `clientName/client_name`, `clientCpf/client_cpf`. Nem todo par é um alias automático no servidor. |
| Responsável | `vendorId/vendor_id`, `vendorName/vendor_name`, `employee_id`, `admin_id`. Não preenchê-los com um usuário arbitrário. |
| Produto | `product/product_type`, `convenio`, `entidade`, `tabela`, bancos de digitação/compra. As opções vêm de defaults e sobrescritas do catálogo. |
| Valores | `valor/amount`, `valorFinal/valor_final`, descontos e campos de comissão. Não presumir que todos são somados da mesma forma pelos relatórios. |
| Situação | `status`, `statusOp/status_op` e estados específicos de esteira. Normalização ocorre também no frontend. |
| Tempo | `created_at`, `updated_at`, `meta` e histórico para datas de cadastro, digitação e pagamento. |
| Conteúdo | `obs`, `attachments`, `history`, `meta`, `credito_esteira`, `credito_retorno`. JSON pode usar LONGTEXT em fallback MySQL antigo. |

`ProposalMysqlSchema.php` prepara `protocolo`, `meta`, `history`, `attachments`, `credito_esteira` e `credito_retorno`. Não há garantia de criação integral de todas as colunas-base por esse arquivo.

## Dicionário: Calendário

### `calendar_events`

| Campo | Tipo da migração | Regra |
|---|---|---|
| `id` | CHAR(32) | Gerado no serviço com bytes aleatórios. |
| `owner_id` | VARCHAR(64) | Pessoa dona da anotação. |
| `title` | VARCHAR(240) | Obrigatório; serviço limita a 240 bytes. |
| `notes` | TEXT | Serviço limita a 12.000 bytes. |
| `event_date` | DATE | Data civil válida. |
| `event_time` | CHAR(5), nullable | `HH:mm` ou sem horário. |
| `color` | VARCHAR(12) | blue, orange, green ou purple para a anotação. |
| `category_id` | VARCHAR(32), nullable | Tipo padrão ou categoria pessoal validada pelo serviço. |
| `client_status` | VARCHAR(40), nullable | Um dos sete IDs canônicos ou sem classificação. |
| `version` | INT UNSIGNED | Começa em 1; escrita exige a versão atual. |
| `created_at`, `updated_at` | DATETIME | Controle temporal. |
| `deleted_at` | DATETIME, nullable | Exclusão lógica. |

Índices: `idx_calendar_owner_date(owner_id,event_date,deleted_at)`, `idx_calendar_category(owner_id,category_id,event_date)` e `idx_calendar_client_status(owner_id,client_status,event_date)`.

### `calendar_categories`

`id` CHAR(32), `owner_id` VARCHAR(64), `name` VARCHAR(120), `name_key` CHAR(64), `color` VARCHAR(12) e `created_at`. Restrição única por `(owner_id,name_key)` evita repetir o mesmo nome para a mesma pessoa. Categorias padrão são fornecidas pelo serviço; nem todo `category_id` é uma FK física para esta tabela.

### Status canônicos

| ID | Texto |
|---|---|
| `aguardando_documentos` | Aguardando documentos |
| `aguardando_saldo` | Aguardando saldo chegar |
| `aguardando_boletos` | Aguardando boletos |
| `proposta_digitada` | Proposta digitada |
| `aguardando_margem` | Aguardando liberação de margem |
| `contrato_pago` | Contrato pago |
| `cliente_desistiu` | Cliente desistiu |

## Dicionário: Produção diária e crédito específico

- `daily_production_reports`: chave composta `(user_id,work_date)`; guarda nomes da pessoa e do supervisor, três quantidades, justificativas e detalhes opcionais. A auditoria fica em `daily_production_history`.
- `daily_production_enrollments`: data inicial de obrigação de cada vendedor. Não recalcular retroativamente sem conhecer a inscrição.
- `credit_proposals`: identificador, protocolo único, funcionário/vendedor, CPF/nome, valores solicitado/aprovado/parcela/final, dados bancários e contatos, observação, avalista, status, JSONs de esteira/retorno/anexos/histórico/meta e `legacy_proposal_id`.
- `finance_workbook`: modelo de registros por `kind` e `data`; operações sensíveis passam pelo serviço financeiro. Não usar o REST como caminho alternativo de escrita.

## Migrações e evolução

| Fonte | Destino / responsabilidade |
|---|---|
| `database/migrations/20261202_calendar.sql` | Criar eventos. |
| `database/migrations/20261202_calendar_categories.sql` | Criar categorias e adicionar associação ao evento. |
| `database/migrations/20261202_calendar_client_status.sql` | Adicionar status nullable e índice. |
| `mysql/migrations/` | Crédito específico e WhatsApp/números. |
| `supabase/migrations/` | Estruturas PostgreSQL/Supabase históricas. |
| Classes `*MysqlSchema.php` | Evoluções específicas e compatibilidade; algumas chamadas acontecem durante requisições. |
| Endpoints `api/migrate-*` | Rotinas administrativas históricas. Não são um instalador seguro para executar em lote. |

Antes de executar DDL: confirmar o banco, obter estrutura atual, comparar colunas/índices, estimar bloqueios e espaço, fazer backup apropriado e registrar autorização separada. Não executar todas as migrações indiscriminadamente e não adaptar SQL PostgreSQL por simples troca de nomes.

## Integridade e concorrência

O Calendário usa `version`; a Produção diária possui unicidade e auditoria transacional; registros financeiros específicos têm suas próprias transações. O CRUD genérico não oferece uma transação global para cadastrar cliente, enviar arquivo e criar proposta em uma única chamada.

Para integração externa, manter um identificador estável, guardar o resultado de cada etapa e reler após timeout antes de repetir escrita. Atualizações de JSON exigem preservação explícita do conteúdo anterior; evitar que duas gravações concorrentes apaguem anexos ou histórico uma da outra.
