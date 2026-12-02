# Calendário pessoal

Cada pessoa possui anotações próprias por data, com título, texto, horário opcional e cor. O calendário permite navegar entre meses e voltar para hoje. A data atual usa America/Sao_Paulo.

## Permissões confirmadas pelo Plínio

- master e fundador: leitura de todos os calendários.
- gerente, gerencia, supervisor e sup_backoffice: leitura da própria equipe, incluindo subordinados indiretos pela cadeia de users.admin_id.
- demais perfis: somente o próprio calendário.
- todos editam e excluem somente as próprias anotações; liderança não altera o calendário de terceiros.

Não se presume equipe pelo departamento, nome ou cargo isolado. Sem vínculo admin_id, a pessoa não entra no escopo de uma liderança. Ciclos e vínculos inexistentes não ampliam acesso. Alterações de cargo, atividade e hierarquia são conferidas novamente no servidor a cada chamada. Anotações não são privadas em relação à liderança autorizada; isso aparece na tela.

## Autenticação e armazenamento

API dedicada api/calendar.php: sessão de servidor HttpOnly, SameSite Strict e Secure em HTTPS. Reaproveita a sessão autenticada da Produção Diária quando existente, verificando o usuário no banco. Sem essa sessão, pede confirmação das credenciais do Sou+Blu. IDs e cargos do navegador nunca concedem acesso. POST exige CSRF (exceto login) e origem compatível. Não usa a chave pública do REST como identidade.

Tabela calendar_events fora do allowlist do REST genérico. Consultas filtradas por dono e mês no servidor. Updates e exclusões exigem dono e versão atuais, evitando sobrescrita silenciosa entre abas. Exclusão é lógica, preservando o registro; recuperação administrativa pode ser planejada separadamente.

## Preparação para publicação

1. Revisar e aplicar separadamente database/migrations/20261202_calendar.sql no MySQL autorizado. O módulo não executa CREATE TABLE no carregamento.
2. Conferir a árvore users.admin_id antes de liberar leitura por equipe.
3. Publicar somente api/calendar.php, api/lib/Calendar.php, pages/calendario.html, css/calendario.css, js/calendario.js e o patch de menu em js/ui.js após revisão das divergências de produção.
4. Atualizar a versão de js/ui.js nas páginas reais de cada perfil pelo responsável da publicação. Os HTMLs admin/employee protegidos não foram modificados nesta entrega.
5. Conferir em sessões distintas: vendedor, supervisor, gerente e master. Testar gravação no próprio calendário e rejeição de leitura/escrita fora do escopo.

Não houve migração nem publicação em produção. A prévia visual usa a API real com bootstrap substituído apenas no ambiente de teste, apontando para SQLite isolado e pessoas fictícias, sem escrita em registros reais. Testes de persistência usam SQLite em memória; homologar também no MySQL antes da publicação. Não há envio de lembretes, convites ou integração com Google Calendar nesta entrega.

## Validação

php -d extension=pdo_sqlite tests/calendar.test.php
node --check js/calendario.js
python -m unittest discover -s tests -p test_calendar_http.py -v

Os testes exercitam hierarquia, ciclos, equipe alheia, acesso por ID, edição indevida mesmo por master, datas, horários, concorrência e exclusão lógica. Para retorno, retirar o item de menu e os novos arquivos, preservando a tabela e suas anotações.

A versão por hash dos novos assets foi aplicada somente em pages/calendario.html. O atualizador global de versões não foi executado nesta árvore para evitar sobrescrever os HTMLs admin/employee protegidos pela instrução vigente. O responsável pela publicação deve atualizar as referências de ui.js nas cópias reais do servidor após revisar divergências.

## Ambiente completo local preparado em 02/12/2026

Site e API PHP reais em http://127.0.0.1:8088/, com MariaDB 11.4 no container isolado soublu-calendar-db, porta 127.0.0.1:3320 e volume soublu_calendar_mysql. Não usa o container soublu-preview-db de outro trabalho. O esquema local aproveita somente as estruturas desse banco de prévia, sem copiar suas linhas, e inclui tabelas-base de teste para os módulos e as migrações disponíveis. Não é um clone certificado do esquema de produção.

Configuração privada não versionada: config.db.local.php nesta árvore e C:/BLU/soublu-private/calendar-mysql/ (php.ini, roteador, credenciais, sessões e inicializadores). Reinício pelo script privado iniciar.ps1 nessa pasta, preservando o volume. Não repetir inicialização destrutiva sobre uma base com dados.

Seis contas fictícias: master, manager, supervisor, ana, bruno e other. Credenciais exclusivas de teste fornecidas no chat; não usar contas reais. Há dois clientes e duas propostas fictícias para navegação. As anotações da prévia SQLite foram preservadas no MariaDB.

Verificação: SELECT real nas 61 tabelas do allowlist REST; sessões reais do Financeiro e Produção Diária; criação, consulta e exclusão lógica pelo endpoint calendar.php com persistência no MariaDB; clientes carregados no navegador; navegação do menu para Calendário com sessão reaproveitada. Isso não comprova todos os fluxos de cada módulo nem integrações externas.

O roteador local bloqueia publicação, manutenção por HTTP e os principais endpoints de pagamentos/cobranças. Nenhuma credencial bancária ou da hospedagem foi copiada para essa configuração. Produção não alterada.

## Filtros cadastráveis por atividade

Inclui Solicitação de boleto (laranja), Proposta paga (verde) e Outros (azul), além de Todas e Sem tipo. Cada pessoa pode cadastrar filtros próprios com nome e cor; nomes duplicados no mesmo calendário são rejeitados. Filtros de pessoas diferentes são independentes. A liderança autorizada visualiza os filtros do calendário consultado, sem poder alterá-los ou cadastrar para outra pessoa.

Ao criar ou editar uma anotação, selecionar Tipo de atividade. A cor segue o tipo escolhido; Sem tipo permite cor manual. Os botões filtram o calendário e a lista do dia, com contagens referentes ao mês exibido. Não altera propostas financeiras: são tipos das anotações do calendário. Anotações antigas continuam em Todas/Sem tipo; payloads antigos sem category_id preservam o tipo já gravado.

Aplicar separadamente database/migrations/20261202_calendar_categories.sql após a migração inicial do calendário. Não repetir o ALTER se category_id já existir. A migração foi aplicada somente ao MariaDB local isolado nesta entrega. A tabela calendar_categories também fica fora do REST genérico. Categorias e associação à anotação são conferidas no servidor por dono.

Validação adicional: testes PHP/HTTP incluem persistência, duplicidade, CSRF e rejeição de um filtro de outra pessoa. No navegador e MariaDB local: criação de Retorno de proposta, anotação vinculada, recarga persistida, troca de filtros, leitura da equipe e celular de 390 px sem transbordamento.

## Publicação em 02/12/2026

Plínio autorizou a publicação neste chat e confirmou separadamente as migrações com “sim, moe ae”. O Calendário e seus filtros foram publicados em https://soumaisblu.com.br/pages/calendario.html.

Banco: calendar_events e calendar_categories não existiam. Foram criadas com os campos e índices das duas migrações, incluindo category_id; permaneceram com zero registros após a instalação. Não houve alteração de linhas de propostas, clientes ou usuários. O instalador de escopo fixo, protegido por token exclusivo e prazo, encerrou a si mesmo após sucesso e passou a responder HTTP 410.

Arquivos novos enviados pelo WebFTP autenticado; o publicador anterior não admite esses caminhos novos. O menu comum foi acrescido ao ui.js atual do servidor. Somente o parâmetro de versão de ui.js foi alterado nos seis HTMLs de entrada (admin, employee e financeiro, raiz e pages), preservando todas as demais diferenças de produção. Cada escrita nesses arquivos exigiu comparação com a cópia anterior e conferência byte a byte após publicação.

Backup e manifesto: C:/BLU/soublu-private/releases/calendar-preflight-1796221815. Evidências privadas: schema-before.json, schema-installed.json, package-manifest.json e published.json. Credenciais, configuração local, dados fictícios e banco de testes não foram enviados.

Conferência em produção: novos assets HTML/CSS/JS iguais ao pacote, API sem autenticação retornando 401, página de login do Calendário aberta no site. Regras de leitura/escrita e persistência foram testadas localmente com PHP/HTTP e MariaDB; não foram criadas anotações reais nem assumidas identidades de outros usuários em produção. Para retorno, restaurar ui.js e os seis HTMLs do backup após verificar edições posteriores, retirar o link e preservar as tabelas/anotações.


## Status dos clientes — 02/12/2026

A anotação agora possui Status do cliente separado do Tipo de atividade. Opções: Aguardando documentos; Aguardando saldo chegar; Aguardando boletos; Proposta digitada; Aguardando liberação de margem; Contrato pago; Cliente desistiu. Cada opção traz a descrição solicitada, uma cor e um marcador na lista. O filtro por status combina com o tipo de atividade e mostra contagens do mês.

Anotações anteriores permanecem Sem status. A seleção é manual e não modifica propostas, clientes ou regras financeiras. Payload antigo sem client_status preserva o valor; seleção vazia remove a classificação. O servidor rejeita valores desconhecidos e mantém as permissões por dono e a versão de concorrência.

Migração separada: database/migrations/20261202_calendar_client_status.sql adiciona client_status VARCHAR(40) NULL e idx_calendar_client_status(owner_id,client_status,event_date). Conferir existência antes de aplicar. Plínio autorizou explicitamente neste chat: “Sim, publicar os status em produção”. Não exige UPDATE de anotações existentes. Para retorno, restaurar os cinco arquivos do módulo após conferir alterações posteriores, preservando a coluna e os dados.

Validação local: testes PHP e HTTP com os sete status, rejeição de valor inválido, permissões, persistência e compatibilidade de payload; MariaDB isolado; gravação e recarga no navegador; desktop e celular de 390 px sem transbordamento horizontal. Os novos status foram publicados em produção após integração do PR #32.


### Registro da publicação dos status

Código integrado na main pelo PR #32, commit af484bfb70ba40837c3ee18265a1e88c08d48ff2, após checagens Sintaxe e seguranca e Testes de unidade aprovadas. Autorização de Plínio para produção e migração registrada acima.

A migração foi executada separadamente do envio de código: client_status e idx_calendar_client_status criados, preservando a contagem de anotações (zero no momento). Depois, somente os cinco arquivos do Calendário foram publicados; os hashes anteriores coincidiram com a base revisada e os hashes novos com o código integrado. Nenhuma alteração em propostas, clientes, usuários ou configuração privada.

Backup dos cinco arquivos fora de public_html, no diretório privado soublu-private/releases/calendar-status-1796235358 da hospedagem. Manifesto e evidências locais: C:/BLU/soublu-private/releases/calendar-status-1796235358, arquivos production-preflight.json, production-schema.json, production-published.json e production-verification.json. O instalador de escopo fixo foi encerrado após sucesso e retorna HTTP 410; nenhum token foi versionado.

Verificação em produção: HTML/CSS/JS com hashes conferidos, novos controles e versões de assets presentes, API anônima retorna 401. A sessão real de usuário não estava autenticada no navegador, portanto não foi afirmado teste autenticado de gravação em produção nem criadas anotações reais. Gravação, persistência, sete opções e leitura da equipe sem edição foram conferidas localmente.
