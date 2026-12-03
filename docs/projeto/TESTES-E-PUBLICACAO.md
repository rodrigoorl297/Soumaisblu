# Testes, contribuição e publicação

[Voltar ao índice](../PROJETO.md) · Estado documental em 03/12/2026.

## Fluxo de alteração

Branch de trabalho → PR com revisão e checagens → integração na `main` → plano de publicação → autorização → publicação → conferência e registro.

Nada nesta documentação autoriza publicar. O workspace fornecido pelo usuário contém bloqueio explícito de produção e arquivos protegidos; essa instrução deve ser respeitada. A `main` analisada possui governança posterior com publicação controlada e exceções autorizadas, mas uma documentação genérica não revoga uma ordem atual do responsável.

Na governança do repositório: integração usual às quintas-feiras; exceção extrema exige autorização explícita de Plínio **ou Rodrigo**, impacto, escopo, backup e retorno. Rótulo `urgente` sozinho não autoriza bypass.

Exemplo de trabalho sem envio à produção:

```powershell
git fetch origin main
git switch -c fix/descricao-curta origin/main
# editar apenas arquivos do escopo
git diff --check
python tools/validate_repo.py
git add CAMINHOS_REVISADOS
git diff --cached
git commit -m "fix: comportamento corrigido"
git push -u origin fix/descricao-curta
```

Abrir PR com problema, resultado, validação e riscos. Não usar `git add -A` sem examinar arquivos locais, uploads e documentos de clientes.

## O que a CI atual executa

Fonte: `.github/workflows/ci.yml`.

| Job | Conteúdo |
|---|---|
| Sintaxe e seguranca | `python3 tools/validate_repo.py` e `python3 tools/check_baseline.py`. |
| Testes de unidade | Instala openpyxl 3.1.5; testes de release e HTTP do Calendário; PHP do Calendário; Node de bancos, tabelas de crédito, comissões, ranking e exportação diária. |

Eventos: PR, push em branches diferentes de main e execução manual. Há testes adicionais em `tests/` que **não** fazem parte desses jobs. Não descrever a CI como cobertura completa de navegador, banco de produção ou todos os módulos.

### Comandos da suíte atual

```powershell
python tools/validate_repo.py
python tools/check_baseline.py
python -m unittest discover -s tests -p test_release.py -v
python -m unittest discover -s tests -p test_calendar_http.py -v
php -d extension=pdo_sqlite tests/calendar.test.php
node tests/credit-bank-fields.test.cjs
node tests/credit-table-catalog.test.cjs
node tests/commission-engine.test.cjs
node tests/sales-ranking-periods.test.cjs
node tests/daily-production-export.test.cjs
```

Se PDO SQLite já estiver carregado no `php.ini`, não carregá-lo duas vezes. No Windows, conferir `extension_dir`. Dependência Python deve ser instalada em ambiente próprio, conforme a política da equipe.

## Critérios por tipo de mudança

| Alteração | Verificação necessária |
|---|---|
| Texto/documentação | Links locais, caminhos, exemplos, referência da base e ausência de segredos. |
| Interface | Desktop e celular, filtros, navegação, modais, teclado e ações; conferência visual real. |
| Regra de negócio | Casos de limite, histórico/aliases, dados esperados e resultado persistido. |
| API | Método, status, formato, validação, identidade, escopo e erros. |
| Banco | Esquema anterior, preservação de dados, índices, concorrência e plano de retorno. |
| Integração | Ambiente, autenticação, timeout, idempotência e reconciliação; homologação própria. |

Usar banco isolado e dados fictícios. Teste de alteração financeira não é um teste de conectividade.

## Assets e duplicação de entradas

Quando JS/CSS mudar, `python tools/bump_assets.py` atualiza parâmetros por hash nas referências HTML rastreadas. Revisar o diff, especialmente EOL e HTMLs duplicados. Não editar páginas protegidas por uma instrução vigente sem resolver a restrição com o responsável.

O projeto preserva bytes de arquivos de runtime em `.gitattributes`. Evitar reformatar o arquivo inteiro por mudanças pequenas. Não usar uma normalização de linhas para esconder diferença de produção.

## Publicação preparada no repositório

Fonte: `.github/workflows/publicar-locaweb.yml`, `tools/locaweb_release.py` e `deploy/`.

O workflow é manual (`workflow_dispatch`) com modos `plan`, `publish` e `rollback`. Publicação aceita apenas `main`, exige ambiente `production`, habilitação `LOCAWEB_DEPLOY_ENABLED=true` e URL de issue/PR com autorização. A ferramenta compara arquivos com a base, usa FTPS com certificado válido, prepara backup fora de `public_html` e confere arquivos promovidos.

| Segredo GitHub | Conteúdo |
|---|---|
| `LOCAWEB_FTP_HOST` | Host aprovado. |
| `LOCAWEB_FTP_USER` | Usuário de publicação. |
| `LOCAWEB_FTP_PASSWORD` | Senha privada. |

| Variável GitHub | Papel |
|---|---|
| `LOCAWEB_FTP_PORT` | Porta, referência 21 para FTPS explícito conforme suporte. |
| `LOCAWEB_WEBROOT` | Raiz pública aprovada, normalmente `/public_html`. |
| `LOCAWEB_BACKUP_ROOT` | Backup privado fora da raiz pública. |
| `LOCAWEB_DEPLOY_ENABLED` | Trava explícita de ativação. |

Existir esse workflow não comprova que segredos, ambiente, revisores, proteção da `main` ou FTPS estejam configurados. O registro anterior em [ESTADO-DA-CONFIGURACAO.md](../ESTADO-DA-CONFIGURACAO.md) informa pendências administrativas; elas não foram reconsultadas nesta entrega.

## Plano e preflight

Exemplo de plano **offline**, que não acessa o servidor:

```powershell
python tools/locaweb_release.py plan --offline --base SHA_BASE --target SHA_ALVO
```

Substituir pelos SHAs completos e conhecidos. O plano offline não comprova igualdade com a produção. A base deve corresponder à publicação real, não simplesmente ao commit mais recente da `main` ou a uma referência antiga sem conferência.

`deploy/allowed-paths.json` restringe caminhos. Novos arquivos precisam ser revisados e incluídos quando aplicável. Migrações, uploads e configurações não devem entrar no pacote de código. `tools/check_baseline.py` verifica referências e política local; não consulta a versão real de cada arquivo no servidor.

## Conferência antes e depois

Antes: autorização, base real, divergências resolvidas, backup, testes e migrações separadas. Durante: uma publicação por vez, preservar configurações/dados, comparar bytes. Depois: login, módulo alterado, permissões, anexos, assets e registro da release.

Se houver arquivo divergente, parar e reconciliar. Não substituir pela cópia da `main` para fazer o preflight passar. Scripts antigos de WebFTP/chunk/remote-deploy não são o fluxo normal e o pedido atual de documentação não autoriza utilizá-los.

## Banco e retorno

Migração é trabalho independente de publicar arquivos: precisa de plano, autorização e validação específicos. O deploy não deve executar um lote de SQL ou uma rotina de reparo como etapa implícita.

O rollback controla a última release e exige que os arquivos ainda correspondam ao que foi publicado. Não desfaz banco, anexos, pagamentos ou mensagens. Havendo edição concorrente, preservar e reconciliar antes de restaurar.

## Documentação como parte do PR

Atualizar módulos, API, esquema e roteiro afetados, informar a referência de código e separar: implementado, testado localmente, publicado e homologado com serviço externo. Registros anteriores do Calendário são evidências históricas específicas; não comprovam o estado de todo o projeto.
