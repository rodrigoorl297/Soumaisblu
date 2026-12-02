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
