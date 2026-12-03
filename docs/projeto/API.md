# APIs do SOU+BLU

[Voltar ao índice](../PROJETO.md) · Contrato observado no código `c8ec612`.

## Convenções

URLs relativas são resolvidas no domínio do ambiente. Usar HTTPS em produção e JSON UTF-8, salvo uploads multipart e respostas binárias. Os exemplos são modelos para homologação; não executar automaticamente contra dados reais.

Não há uma única autenticação para todos os endpoints. Conferir a tabela abaixo e o serviço antes de integrar. A chave interna nunca representa sozinha o usuário que é dono de uma proposta.

| Família | Entrada | Contrato |
|---|---|---|
| REST genérico | `/api/rest/v1/{tabela}` | Chave compartilhada, CRUD e subconjunto de filtros. |
| Catálogo comercial | `/api/proposal-catalog.php?action=get` | Chave compartilhada; retorna sobrescritas, não o catálogo final completo. |
| Anexos | `/api/upload.php`, `/api/file.php` | Upload exige chave; resolução de arquivos tem contrato próprio. |
| Calendário | `/api/calendar.php?action=...` | Sessão do módulo, CSRF e autorização por dono/equipe. |
| Produção diária | `/api/daily-production.php?action=...` | Sessão diária, CSRF, escopo e auditoria. |
| Financeiro | `/api/finance.php?action=...` | Sessão financeira, CSRF e permissões específicas. |
| Crédito específico | `/api/credito_api.php?action=...` | Chave interna, modelo `credit_proposals` e seus repositórios. |
| PIX e PIX Automático | `/api/pix_api.php`, `/api/credito_pix_auto_api.php` | Operações sensíveis, configurações e contratos próprios. |
| WhatsApp | `/api/whatsapp_api.php` | Ações, webhooks e provedores com autenticações diferentes. |
| Integrações | Folha, Fintech, FonteData, Novati, Hyperflow, Nextbilling | Ver contrato/configuração individual; não presumir chave universal. |

O [inventário completo](INVENTARIO.md) lista os arquivos e ações encontradas estaticamente. Rotinas de migração, reparo, reset, limpeza e deploy são administrativas: não fazem parte de uma API pública de integração.

## REST genérico

### Entrada e autenticação

```http
GET /api/rest/v1/clients?select=id,cpf,name&limit=100&offset=0
X-API-Key: <CHAVE_DO_AMBIENTE>
```

A reescrita Apache aponta para `api/rest-v1.php`, que inclui `api/rest/index.php`. A alternativa direta do serviço é `/api/rest-v1.php?table=clients&...`.

`soublu_api_auth_ok()` compara o header com `API_INTERNAL_KEY`. Existe compatibilidade com `apikey` em query string, mas não usar essa forma em novos clientes por exposição em URLs e logs. Alguns conectores legados incluem a chave no navegador; isso é uma limitação de segurança atual, não um padrão recomendado para novas integrações.

### Métodos e respostas

| Método | Entrada | Resposta esperada |
|---|---|---|
| GET | Query string | Array JSON; `[]` quando não há resultado. |
| POST | Objeto ou lista de objetos | HTTP 201 e array dos objetos tratados. Conferir campos persistidos com GET. |
| PATCH | Objeto e filtro obrigatório | HTTP 200 e consulta dos registros após atualização. |
| DELETE | Usar sempre filtro por ID | HTTP 200 e array vazio; propostas têm tratamento especial de arquivamento. |

`Prefer: return=representation` aparece em clientes compatíveis, mas o serviço não implementa toda a semântica de `Prefer`, contagem, Range ou joins de PostgREST. Sua resposta é determinada pelo código local.

### Filtros comprovados

| Parâmetro | Exemplo | Observação |
|---|---|---|
| Igualdade | `cpf=eq.00000000000` | O exemplo é fictício e não um CPF válido para cadastrar. |
| Busca parcial | `name=ilike.*EXEMPLO*` | `like` é convertido em `ilike` pelo parser. |
| Lista | `status=in.(Pendenciado,PAGO)` | Lista simples separada por vírgulas; URL-encode de textos com espaços/acentos. |
| Nulo | `campo=is.null` | Também existe tratamento de `eq.null`. |
| OR simples | `or=(name.ilike.*EXEMPLO*,cpf.eq.00000000000)` | Parser suporta os ramos simples implementados; não é linguagem lógica completa. |
| Colunas | `select=id,name,cpf` | Identificadores simples; sem expansão automática de relacionamentos. |
| Ordem | `order=created_at.desc,id.asc` | Colunas e direções explícitas. |
| Página | `limit=100&offset=200` | Respeita os tetos do serviço. |
| Upsert | `on_conflict=id` no POST | Depende de chave única física; não substitui projeto de idempotência. |

**Não estão implementados no parser desta referência:** `neq`, `gt`, `gte`, `lt`, `lte`, filtros temporais PostgREST completos e lógica aninhada geral. Parâmetros não reconhecidos podem ser ignorados, produzindo resultado mais amplo em vez de erro. Não usá-los para delimitar escrita ou acesso.

O parser usa `parse_str`: repetir `created_at` na URL não representa automaticamente dois predicados independentes. Para períodos, usar um serviço com esse contrato explícito ou paginar e filtrar no integrador com critérios conhecidos, até haver implementação própria homologada.

### Limites de leitura

Padrão geral: 200 linhas. Teto absoluto: 50.000. Tetos específicos incluem `proposals`, `users` e `clients` com 2.000; `transactions`, `vendor_pendencias`, `proposal_reminders` e vários módulos com 1.000; WhatsApp e tickets com 500; threads internas com 300. `leads` e `lead_weekly_assignments` têm exceção ao limite padrão. Conferir `TABLE_CAPS` e `resolveLimit()`.

Paginar sempre que precisar de uma base completa. Um GET isolado não demonstra que foram extraídas todas as propostas. Usar ordenação estável, avançar `offset`, deduplicar por ID e registrar a janela da extração; alterações concorrentes podem deslocar páginas.

### Campos, aliases e JSON

O serviço consulta as colunas físicas, aplica alguns aliases e descarta campos inexistentes na escrita. Isso pode produzir sucesso parcial do ponto de vista da integração. Não confiar em “100% de compatibilidade” por enviar nomes duplicados.

JSONs conhecidos, como `proposals.attachments`, `history`, `meta`, `credito_esteira` e `credito_retorno`, são serializados/hidratados. Não enviar arquivos Base64 dentro desses objetos. Um PATCH de JSON não é uma operação automática de append ou merge profundo.

PATCH sem filtro é rejeitado. Para alteração individual usar `id=eq.<ID_EXATO>`; operadores ignorados não são filtros seguros. Tratamento especial de concorrência em propostas utiliza, em certos caminhos, `updated_at` mais ID, mas não constitui versionamento global de todos os recursos.

### Remoção de propostas

DELETE em `proposals` passa por `ProposalArchive`: salva cópia de segurança, mantém propostas pagas e cancela outras fichas conforme a regra. Uma requisição que afete apenas pagas pode retornar 409 mesmo após salvar a cópia. Não repetir DELETE indiscriminadamente por interpretar esse retorno como falha integral.

O arquivo `proposal_archive` não pode ser apagado pelo CRUD. Outras tabelas podem sofrer DELETE físico. O bloqueio de DELETE sem filtro das tabelas comuns ocorre depois da interceptação de propostas: o fluxo de arquivamento de propostas não oferece essa mesma proteção explícita e pode selecionar várias fichas. Exigir ID exato no consumidor; não tratar a ausência de filtro como um teste seguro. Não usar remoção de dados reais em testes.

## Catálogo

```http
GET /api/proposal-catalog.php?action=get
X-API-Key: <CHAVE_DO_AMBIENTE>
```

Resposta estrutural: `{"ok":true,"overrides":{...}}`. Os defaults estão no JavaScript e são combinados pela aplicação. O GET não devolve automaticamente todos os produtos, tabelas e status efetivos.

O save recebe sobrescritas e faz verificações legadas, inclusive de papel informado no corpo. Não é uma API de administração delegada pronta para terceiros. Novos integradores devem receber um catálogo efetivo revisado ou um contrato específico; não gravar mudanças de catálogo como parte do cadastro de proposta.

## Upload e leitura de anexos

```http
POST /api/upload.php?bucket=proposal-attachments&path=<ID_PROPOSTA>/identidade_frente/arquivo.pdf
X-API-Key: <CHAVE_DO_AMBIENTE>
Content-Type: multipart/form-data; boundary=...
```

Campo multipart: `file`. Deixar o cliente HTTP gerar o boundary.

| Bucket / fluxo | Limite de código |
|---|---|
| `proposal-attachments` | 50 MB |
| `whatsapp-media` | 16 MB |
| `tim-docs`, `contestacao-docs`, `finance-docs`, `ticket-docs`, `rh-docs`, `rh-justificativa`, `rh-demissao` | 25 MB |
| Demais buckets | 5 MB |
| Nota fiscal pelo Financeiro | 10 MB, serviço próprio com MIME verificado. |

PHP (`upload_max_filesize`, `post_max_size`), proxy e WAF podem impor limite menor. Para propostas, o código é mais permissivo que uma lista PDF/JPG/PNG: ele trata/renomeia extensões perigosas, mas não deve ser descrito como validação completa de conteúdo. Os demais buckets têm listas próprias.

Anexos de proposta são gravados em disco, em `UPLOAD_DIR/proposal-attachments/...`, e retornam `caminho`, `path`, `url`, `storage`, MIME e nome conforme o fluxo. Guardar o caminho retornado, não reconstruir a URL de Supabase.

Leitura: `/api/file.php?path=<CAMINHO_URL_ENCODED>`. `check=1` consulta a resolução do arquivo. O resolvedor tenta disco e compatibilidade Supabase, incluindo variantes históricas. Não há nessa entrada a mesma verificação de chave do upload; avaliar confidencialidade por implantação, URLs e controles de armazenamento. Não presumir que um nome difícil seja autorização.

## Calendário

| Ação | Método | Dados principais |
|---|---|---|
| `login` | POST | `identifier`, `password`; cria sessão e retorna CSRF, usuário e pessoas visíveis. |
| `session` | GET | Identidade e escopo da sessão atual. |
| `events` | GET | `owner` e `month=YYYY-MM`; retorna eventos, categorias, sete status e `can_edit`. |
| `category_save` | POST | Nome e cor de filtro pessoal. |
| `save` | POST | Título, notas, data, horário, cor, categoria, status; edição inclui `id` e `version`. |
| `delete` | POST | `id`, `version`; exclusão lógica da própria anotação. |
| `logout` | POST | Encerra a sessão. |

Alterações após login exigem `X-Calendar-CSRF`, cookie de sessão e origem compatível. Limite de corpo: 20.000 bytes. IDs/cargos enviados pelo navegador não ampliam o escopo. Edição concorrente retorna 409; atualizar antes de tentar novamente.

O serviço não executa as migrações do Calendário no carregamento. Ver [CALENDARIO.md](../CALENDARIO.md) para detalhes e registro de publicação.

## Produção diária

Ações observadas: `login`, `resume`, `logout`, `health`, `status`, `record`, `save`, `delete` e `report`. Login recebe ID e senha; `resume` mantém o contrato legado com chave e `X-Daily-User`. Operações autenticadas usam cookie e, para alterações, `X-Daily-CSRF`.

Payload de registro inclui `work_date`, supervisor e `boletos_solicitados`, `propostas_digitadas`, `contratos_pagos`, com justificativas e detalhes conforme a regra. Não confundir esse serviço com alteração de status em `proposals`.

## Financeiro e prestadores

Ações centrais de `finance.php`: login/sessão/logout, portal, vínculo de fornecedor, conta, registros, fila, revisão, programação, execução de programação, chamados e notas fiscais. O serviço separa papéis internos de `prestador`, exige vínculo válido e usa armazenamento privado de notas fora da raiz pública por padrão.

Não usar `schedule_run`, operações PIX, cobrança, review ou transferências como healthcheck. O inventário de ações é um localizador de implementação, não uma autorização para executá-las.

## Códigos e tratamento de erro

| Código | Interpretação típica |
|---|---|
| 200 / 201 | Consulta ou escrita concluída; validar o conteúdo. |
| 400 | Dados, JSON, caminho ou operação inválidos. |
| 401 | Chave ou sessão ausente/inválida. |
| 403 | Operação fora do escopo ou CSRF inválido. |
| 404 | Recurso ou operação não disponível. |
| 409 | Duplicidade, concorrência ou conflito de negócio. |
| 429 | Limitação de tentativas em determinados serviços. |
| 500 / 503 | Falha de serviço, banco ou dependência; o formato varia por endpoint. |

Não aplicar retry cego a escritas. Em timeout, reler pelo identificador antes de repetir; em 409, entender a regra; em 401/403, corrigir identidade; em erro de banco, preservar a evidência sem copiar dados pessoais ou segredos para logs compartilhados.

## Healthcheck

`api/health.php` retorna JSON com informações de PHP, PDO, ping e backend; nesta base não exige `soublu_api_auth_ok()`. Pode realizar monitoramento Supabase e devolver `ok=false` no JSON sem adotar todos os status HTTP de outros endpoints. Verificar corpo e tempo, não apenas HTTP 200.

Uma resposta saudável não prova login, permissões, abertura de anexos, pagamentos ou integridade completa do esquema.
