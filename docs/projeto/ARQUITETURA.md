# Arquitetura

[Voltar ao índice](../PROJETO.md) · Base: `c8ec612` · 03/12/2026.

## Componentes

O frontend usa JavaScript tradicional carregado por tags `<script>`, objetos globais e HTML montado pelos módulos. A ordem dos scripts importa: configuração e adaptador de dados precisam existir antes dos módulos consumidores. Bibliotecas como Bootstrap e XLSX estão presentes no repositório; não há `package.json` de uma aplicação Node para compilar o site.

| Componente | Fontes | Função |
|---|---|---|
| URLs e base do site | `js/base-path.js`, `js/db-connect.js`, `js/config.js` | Resolver caminhos, configuração do navegador e backend. |
| Sessão e navegação | `js/auth.js`, `js/login.js`, `js/ui.js` | Login principal, sessão local, menus e direcionamento por perfil. |
| Acesso a dados | `js/db.js`, `js/hostinger-connect.js`, `js/supabase-connect.js` | Normalizações, listagens e escrita conforme backend. |
| REST local | `.htaccess`, `api/rest-v1.php`, `api/rest/index.php`, `api/lib/PostgRestCompat.php` | Reescrita de rota, autenticação compartilhada, filtros e SQL. |
| Bootstrap PHP | `api/bootstrap.php` | Configurações locais, PDO, respostas e verificação da chave interna. |
| APIs específicas | `api/calendar.php`, `api/finance.php`, `api/daily-production.php` e demais endpoints | Regras que não cabem no CRUD genérico. |
| Armazenamento | `api/upload.php`, `api/file.php`, `api/lib/FileStorage.php` | Gravação e resolução de anexos locais e legados. |

## Caminho de uma consulta REST

```mermaid
sequenceDiagram
    participant UI as Módulo JavaScript
    participant HTTP as Apache
    participant API as REST PHP
    participant DB as MySQL
    UI->>HTTP: GET /api/rest/v1/proposals?limit=100
    HTTP->>API: api/rest-v1.php?table=proposals
    API->>API: Validar chave e tabela permitida
    API->>API: Interpretar filtros suportados
    API->>DB: Consulta preparada com limite
    DB-->>API: Linhas
    API->>API: Normalizar campos JSON
    API-->>UI: Array JSON
```

Alguns caminhos de leitura e gravação também executam verificações ou criação de esquema (`ensure...`). Portanto, chamar um GET contra um banco recém-criado não é garantia de ausência de DDL. A instalação deve preparar o esquema conscientemente.

## Seleção do backend

O nome histórico `hostinger` aparece em variáveis e adaptadores para o backend PHP/MySQL, mesmo quando a hospedagem é Locaweb. Não inferir o fornecedor pelo nome da variável.

`js/db-connect.js` escolhe o caminho MySQL por padrão quando `FORCE_SUPABASE !== true`. Há compatibilidade com Supabase para código e armazenamento legados. Comentários antigos sobre failover não descrevem necessariamente todas as decisões atuais; seguir o fluxo executável e as configurações carregadas.

O repositório específico `CreditProposalRepository` também contém caminhos Supabase e MySQL. Isso não significa que a tela Gestão de Crédito esteja usando sempre a tabela `credit_proposals`: a interface `EsteiraCompraDivida` trabalha com fichas em `proposals`. A integração deve identificar qual fluxo chama qual API.

## Autenticação e autorização

| Camada | Identidade e confiança | Limite importante |
|---|---|---|
| Login principal | `Auth`, consulta de usuário e sessão `soublu_session` em storage do navegador | Há comparação legada de senha no cliente para perfis comuns. Não equivale a autenticação central totalmente validada por sessão no servidor. |
| REST genérico | `X-API-Key` confrontada com `API_INTERNAL_KEY` | Chave compartilhada autentica a aplicação; não estabelece automaticamente titularidade de cada registro. |
| Financeiro | Cookie `soublu_finance`, validade de sessão, usuário ativo e papéis internos | Operações de alteração usam `X-Finance-CSRF`; prestador precisa vínculo único e ativo em fornecedor. |
| Produção diária | Cookie `soublu_daily`, usuário validado no serviço e `X-Daily-CSRF` | Existe `resume` baseado na chave interna e identificação do usuário. Preserva a confiança legada, não uma autenticação individual nova. |
| Calendário | Cookie `soublu_calendar`, login do serviço ou reaproveitamento de sessão diária válida | Consulta verifica hierarquia no banco; escrita exige dono e versão. A qualidade da identidade herdada depende também da sessão de origem. |
| Serviços externos | Tokens e credenciais específicos do provedor | Cada endpoint tem seu próprio contrato. Não usar a chave do REST como substituto universal. |

Sessões dos módulos usam cookies HttpOnly e SameSite Strict; `Secure` depende de HTTPS detectado pelo servidor. Configuração de proxy reverso precisa preservar essa detecção.

O servidor tem verificações pontuais além da chave no REST: por exemplo, registros financeiros e vínculo de login de prestador têm tratamento específico. Essas exceções não tornam todos os recursos protegidos por uma política uniforme de autorização por linha.

**Controle visual não concede segurança de servidor.** A matriz de cargos de um menu deve ser tratada como UX; a API precisa validar as operações que protege. Ver [Segurança](SEGURANCA-E-OPERACAO.md).

## Organização e hierarquia

- `users.id`: pessoa ou login.
- `users.role`: cargo/perfil; há nomes e aliases históricos.
- `users.admin_id`: vínculo de chefia usado por equipe e Calendário.
- `partner_root_id`: organização parceira em fluxos que a utilizam.
- `permissions`: permissões adicionais; sua interpretação depende do módulo.

Não existe garantia de que Financeiro, RH, Propostas e Calendário interpretem todos os perfis da mesma forma. A documentação dos módulos e as funções de permissão correspondentes são as fontes específicas.

## Modelos e compatibilidade

Há objetos em camelCase no frontend e colunas snake_case no banco, além de campos espelhados mantidos por compatibilidade. Exemplos: `clientCpf/client_cpf`, `vendorId/vendor_id` e `valorFinal/valor_final`.

O REST possui aliases explícitos e filtra colunas não existentes antes de gravar. Isso evita parte dos erros de esquema, mas pode ocultar uma integração incompleta. A aplicação integradora deve reler os campos que importam e verificar que foram persistidos.

Os objetos JSON são serializados antes do bind PDO e hidratados na leitura para as colunas conhecidas. Não há garantia de merge profundo: atualizar `attachments` ou `history` normalmente substitui o objeto/array enviado.

## Datas e valores

- PHP define `America/Sao_Paulo` em `bootstrap.php`; módulos específicos também usam o fuso explicitamente.
- Datas civis devem ser `YYYY-MM-DD`; horários do Calendário, `HH:mm`.
- Datas históricas podem existir em campos diferentes, como `created_at`, `updated_at`, `meta.digitacaoAt` e histórico de pagamento.
- Ranking, Dashboard e filtros por cadastro/digitação/pagamento usam auxiliares específicos de `DB`; não substituir tudo por `updated_at`.
- Valores de payload JSON usam número decimal, sem `R$` ou separadores de milhar. O banco utiliza DECIMAL em modelos financeiros explícitos.

## Estado de interface e cache

A aplicação guarda sessão e caches no navegador e reutiliza URLs de JS/CSS. Versões `?v=` são atualizadas com `tools/bump_assets.py`. Recarregar forçadamente uma máquina não corrige a publicação para todas as outras.

Há HTMLs na raiz e em `pages/`; conferir qual é acessado e suas referências de assets. Algumas correções históricas também adicionam estilos pelo próprio JavaScript. Uma revisão visual deve considerar o CSS efetivamente carregado, os scripts e a ordem de aplicação.

## Fronteiras de evolução

Prioridades técnicas derivadas do código: centralizar identidade no servidor, reduzir confiança em chave pública compartilhada, explicitar contratos de API, consolidar esquema-base reproduzível e retirar DDL de requisições comuns. São trabalhos futuros, não melhorias implementadas por esta documentação.
