# Instalação e configuração

[Voltar ao índice](../PROJETO.md) · 03/12/2026.

## Pré-requisitos

| Recurso | Referência |
|---|---|
| PHP | 8.3, versão usada nas orientações do projeto. |
| Extensões PHP | PDO MySQL, cURL, mbstring e fileinfo; PDO SQLite para testes do Calendário. Verificar também iconv, usado no tratamento de caminhos. |
| Banco | MySQL compatível com as migrações do módulo; o ambiente local anterior do Calendário foi testado com MariaDB 11.4. |
| Servidor HTTP | Apache com rewrite, headers e configurações de segurança; PHP embutido serve para desenvolvimento com as ressalvas abaixo. |
| Ferramentas | Git, Python 3.12+ e Node 20+ para validação; não constituem backend Node do site. |
| Dependência Python de testes | `openpyxl==3.1.5`, conforme a CI. |
| Navegador | Atual, com JavaScript, cookies e armazenamento local habilitados para os fluxos que os utilizam. |

Confira a máquina:

```powershell
git --version
php --version
php -m
python --version
node --version
```

## Obter uma cópia de trabalho

```powershell
git clone https://github.com/rodrigoorl297/Soumaisblu.git
cd Soumaisblu
git switch -c fix/minha-alteracao
```

Não transportar configurações e uploads de produção junto com o clone. Leia `AGENTS.md`, `CONTRIBUTING.md` e [o roteiro de publicação](../ROTEIRO-REPOSITORIO-E-PUBLICACAO.md).

## Configuração privada mínima

O bootstrap lê `config.stack.local.php`, quando presente, e arquivos `config.*.local.php` específicos. O clone analisado não contém os arquivos `.example` citados no README histórico; obtenha modelos saneados com o mantenedor ou crie somente a configuração necessária a partir dos nomes documentados.

Exemplo **fictício** de `config.db.local.php` na raiz, fora do Git:

```php
<?php
declare(strict_types=1);
define('DB_HOST', '127.0.0.1');
define('DB_NAME', 'soublu_dev');
define('DB_USER', 'soublu_dev');
define('DB_PASS', '<SENHA_LOCAL_EXCLUSIVA>');
define('DB_CHARSET', 'utf8mb4');
define('API_INTERNAL_KEY', '<CHAVE_LOCAL_EXCLUSIVA>');
define('SITE_URL', 'http://127.0.0.1:8088');
define('UPLOAD_DIR', __DIR__ . '/uploads');
```

Substituir placeholders localmente. Quando usar uma porta MySQL não padrão, o código compõe o DSN a partir de `DB_HOST`; o ambiente isolado já utilizado adotou `127.0.0.1;port=3320`. Não apontar para um host real para “facilitar” o teste.

A chave e a URL utilizadas pelo frontend precisam corresponder ao servidor local. A configuração pode ser definida por `window.SOUBLU_CONFIG` antes dos conectores. Conferir a ordem real de carregamento no HTML em teste. Não publicar a configuração de desenvolvimento nem editar arquivos protegidos apenas para montar uma prévia.

## Preparar o banco

O repositório não oferece um único instalador de banco completo, versionado e suficiente para todas as tabelas-base. Há migrações SQL e classes `*MysqlSchema.php`, mas parte do esquema é histórica ou criada sob demanda.

Procedimento reproduzível recomendado:

1. Criar banco e usuário de desenvolvimento isolados, com credenciais próprias.
2. Obter do mantenedor uma exportação **somente de estrutura**, compatível com a referência de código, ou uma baseline local revisada.
3. Conferir quais módulos serão testados e os campos exigidos pelo código.
4. Aplicar apenas as migrações necessárias e ainda ausentes, na ordem adequada ao banco.
5. Criar contas, clientes e propostas fictícias. Não importar nomes, CPFs, telefones, senhas ou anexos reais.
6. Conferir a configuração antes da primeira requisição; alguns endpoints executam DDL automaticamente.

Para o Calendário, as três migrações estão em `database/migrations/`: inicial, categorias e status. Os `ALTER` não devem ser repetidos sem conferir a existência das colunas. Ver [Banco de dados](BANCO-DE-DADOS.md).

## Servir a aplicação

### Apache

Configurar um virtual host de desenvolvimento com DocumentRoot na cópia de trabalho, PHP e permissões necessárias. Permitir as regras `.htaccess` apropriadas e verificar que configurações privadas, diretórios de versão, documentos e dumps não sejam servidos.

O `.htaccess` contém a reescrita:

```text
/api/rest/v1/{tabela} -> api/rest-v1.php?table={tabela}
```

### PHP embutido

```powershell
php -S 127.0.0.1:8088 -t .
```

Esse comando inicia um servidor básico. **Ele não interpreta `.htaccess`**, não reproduz as regras de bloqueio do Apache e não resolve sozinho as URLs REST com nome de tabela. Não expor esse servidor na rede e não tratá-lo como instalação completa de produção.

Para navegar em todos os módulos com PHP embutido, o mantenedor deve fornecer um roteador local revisado que traduza o REST, preserve query strings e impeça acesso a configurações privadas e rotinas administrativas. A rota direta `api/rest-v1.php?table=...` ajuda a diagnosticar o serviço local, mas não altera as URLs usadas pelo frontend.

## Ambiente local do Calendário já registrado

O guia [CALENDARIO.md](../CALENDARIO.md) registra um ambiente completo anterior em `127.0.0.1:8088`, container `soublu-calendar-db` na porta `3320`, e arquivos privados fora do repositório. Esses arquivos não são parte portável do clone nem uma promessa de que o serviço esteja ligado nesta máquina.

Não usar senhas de demonstração como credenciais reais. Não confundir esse banco isolado com outro container de prévia ou com um proxy local conectado à hospedagem.

## Integrações externas

Habilitar somente a integração necessária ao teste, em ambiente de homologação quando disponível. Os nomes de configuração estão no [inventário](INVENTARIO.md); nunca copiar valores de chaves encontrados no histórico ou em documentação antiga.

| Família | Configuração / componente |
|---|---|
| Dados principais | `config.db.local.php`, PDO em `bootstrap.php`. |
| Compatibilidade Supabase | `config.supabase.local.php` e clientes Supabase. |
| PIX / Efí | `config.pix.local.php`, clientes Efí e endpoints PIX. |
| WhatsApp | Evolution, Z-API, Whaticket e Meta, conforme cliente e fábrica configurados. |
| Consulta e simulação | Fintech Corban, FonteData e Novati, com configurações próprias. |
| Folha | `config.sistemaweb.local.php`, `SistemaWebClient`. |
| Telefonia | Nextbilling e configurações específicas. |

A configuração de Mercantil desenvolvida em outra branch não faz parte da base `c8ec612`; não existe endpoint Mercantil rastreado nesta referência. Não confundir o banco Mercantil disponível no catálogo comercial com integração bancária autenticada concluída.

## Conferência inicial

Usar dados fictícios e confirmar:

- Página e assets carregam da URL local correta, sem requisições inesperadas para produção.
- Banco de destino é o isolado e os diretórios de upload são locais.
- `health.php` retorna os campos esperados; ele pode também consultar monitoramento Supabase conforme configuração.
- REST local resolve a rota, autentica e retorna somente dados de teste.
- Login e sessão dos módulos funcionam nos perfis necessários.
- Upload e abertura de documento fictício funcionam.
- Calendário e Produção diária respeitam o escopo do usuário.

GET nem sempre é livre de efeitos: serviços antigos podem criar ou corrigir estruturas no acesso. Não executar probes em produção por reprodução automática deste roteiro.
