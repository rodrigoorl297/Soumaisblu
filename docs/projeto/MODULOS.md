# Módulos e regras de operação

[Voltar ao índice](../PROJETO.md) · Referência `c8ec612`.

Esta é uma visão funcional sustentada pelos componentes do repositório. Menus e disponibilidade podem variar por cargo, organização parceira e configuração. Não representa homologação de todos os fluxos em produção.

## Login, perfil e painel inicial

Entradas `index.html`, `pages/admin.html` e `pages/employee.html`; componentes `auth.js`, `login.js`, `ui.js`, `profile.js`, `admin.js` e `employee.js`.

O login direciona conforme perfil e mantém sessão no navegador. Financeiro e Produção diária podem estabelecer suas sessões de servidor durante esse fluxo. Erro em uma sessão secundária precisa ser distinguido de falha no login principal. O painel inicial agrega navegação e funcionalidades como Painel dos Sonhos (`painel-sonhos.js`); saldo, pontos e indicadores possuem regras próprias.

## Clientes

`clients.js` e `clients-search-fix.js` cuidam de cadastro, busca, edição e visualização. O cadastro contempla identificação, contatos e documentos e pode ser complementado por endereço e dados bancários nos fluxos que os utilizam.

Consultar por CPF antes de criar e verificar a responsabilidade do registro. Ausência de um campo no resumo não comprova pendência; conferir cadastro e documentos no detalhamento. Não corrigir nome, CPF ou telefone por suposição. Duplicatas exigem revisão de vínculos e histórico antes de qualquer fusão.

## Leads

`leads-db.js`, `leads-import.js`, `leads-manager.js`, `leads-employee.js` e `leads-cpf.js`. Há lotes importados, distribuição, vínculos semanais, progresso diário e pedidos de desbloqueio.

Importação deve mapear colunas, normalizar CPF/telefone e conferir duplicidades antes de distribuir. Bloqueio de leads, bloqueio de saque e pendência de Produção diária são controles distintos. Os testes legados de distribuição não estão todos na CI; não declarar a distribuição homologada apenas pela checagem geral.

## Gestão de Propostas

Componentes principais `proposals.js`, `proposal-workflow.js`, `db.js` e `commission-engine.js`. Reúne ficha, cliente, vendedor, produto, convênio, bancos, valores, tabela, status, documentos e histórico.

O workflow separa campos de vendedor, operação e financeiro. Superiores e parceiros têm regras específicas, inclusive escopo organizacional e restrições de fichas pagas. Conferir `ProposalWorkflow.permissions()` e `canEdit()`; permissões de interface não substituem validação de API.

Filtros de cadastro/digitação/pagamento usam datas diferentes. “TODAS” e “TODAS, EXCETO CANCELADAS” são opções distintas na interface; isso não significa que o REST suporte `neq`. O status atual e o histórico de digitação também são conceitos diferentes.

Ao cancelar/remover, o REST possui arquivamento especial para propostas. Não tratar a lixeira como exclusão física simples, nem usar DELETE em lote para limpar dados.

## Gestão de Crédito e crédito específico

Apesar do nome histórico `esteira-compra-divida.js`, esse componente alimenta a Gestão de Crédito e persiste fichas em `proposals`, com `credito_esteira.tipo=compra_divida` e marcações de compatibilidade. Bancos/produtos/tabelas são definidos em `tabelas-compra-divida.js`.

Status BO do catálogo desta base:

1. AGUARDANDO DIGITAÇÃO.
2. AGUARDA FORMALIZAÇÃO.
3. AGUARDA VIDEO CHAMADA.
4. PENDENTE.
5. CANCELADA.
6. PAGO.

Existem fichas históricas e aliases em outros componentes. Não criar opções duplicadas só para acomodar grafias diferentes. Filtrar tabelas por banco, produto e convênio; Mercantil tem as opções comerciais PESSOAL 6x e PESSOAL 12x. Percentual ausente não deve ser inventado para calcular valor final.

Separadamente, `credito-propostas-api.js`, `proposta-credito.js`, `credito-fluxo.js` e `api/credito_api.php` mantêm fluxos do modelo `credit_proposals`, com avalista, conta, análise e retorno. A API PIX Automático também usa esse domínio. Mapear o caminho antes de alterar dados.

## Pendências e lembretes

`esteira-pendencias.js`, `vendor_pendencias` e `proposal_reminders`. A operação registra pendência e o vendedor trata, com histórico. Atraso de pendência pode influenciar navegação conforme módulo; não se confunde com desligamento, bloqueio financeiro ou indisponibilidade de uma integração.

## Dashboard e Ranking de Vendas

`sales-ranking.js`, `dashboard-motion.js`, `admin.js` e auxiliares de `db.js` agregam propostas por pessoas/equipes, valores e conversão.

Períodos implementados no ranking: Total, Mensal, Semanal e Diário. Semana começa na segunda-feira; limites usam Brasília. Há filtros de faturamento/situação e auxiliares para escolher a data relevante. Não usar uma mesma coluna de data para todos os indicadores sem conferir a regra.

O gráfico misto utiliza barras para valor e linha/pontos para quantidade. São dois eixos: ponto mais alto não implica maior faturamento. Antes de corrigir uma aparente divergência, comparar período, filtro, quantidade, total bruto/final e pertencimento à equipe. A soma dos cartões deve ser reconciliada com o conjunto filtrado, incluindo possíveis páginas não carregadas.

## Produção diária

`daily-production.js`, `api/daily-production.php` e `DailyProduction.php`. Cada vendedor informa boletos solicitados, propostas digitadas e contratos pagos por dia, com supervisor e detalhes opcionais.

Quantidades zero de boletos/propostas exigem justificativas distintas. Prazo 16h40 em dias de segunda a sexta, Brasília; sem calendário adicional de feriados nessa regra. Pendências vencidas restringem navegação do vendedor até regularização. Exclusão de registro vencido pode reabrir a obrigação.

Gestores globais consultam o conjunto permitido; supervisores e parceiros têm escopo de equipe. Exportação XLSX acompanha filtros e inclui Resumo geral e Produção diária. Ver [guia dedicado](../producao-diaria.md).

## Calendário pessoal

Página `pages/calendario.html`, `calendario.js`, `api/calendar.php` e `Calendar.php`.

- Anotações por pessoa, data e horário opcional; título, texto e cor.
- Categorias padrão Solicitação de boleto, Proposta paga e Outros; filtros pessoais com nome/cor.
- Sete status do cliente, com descrição, cor e filtro combinado com tipo de atividade.
- Anotações antigas permanecem Sem status.
- Master/fundador veem todas as agendas; gerente/gerencia/supervisor/sup_backoffice consultam a árvore válida de `admin_id`; demais consultam a própria.
- Todos editam/excluem somente suas anotações, com versão e exclusão lógica.
- Não há sincronização automática de status com propostas, disparo de lembretes ou integração Google Calendar documentados nesse módulo.

As descrições e IDs dos sete status estão no [dicionário](BANCO-DE-DADOS.md). O registro de publicação anterior está em [CALENDARIO.md](../CALENDARIO.md).

## Financeiro

Páginas financeiras e `financeiro-*.js`, `finance-workbook.js`, `conta-corrente.js`, `withdrawal-*.js`, `commission-engine.js`; APIs `finance.php`, `pix_api.php` e rotinas associadas.

Abrange registros financeiros, fornecedores/prestadores, despesas, adiantamentos, reembolsos, propostas financeiras, saldos e saques. Existem representações em tabelas próprias e no workbook por `kind/data`. A movimentação deve respeitar o contrato de cada fluxo; não modificar saldo por edição direta de um JSON genérico.

O serviço financeiro autentica master/fundador/financeiro/financial e prestador para os caminhos pertinentes. Ações internas exigem perfil interno. Programação de lançamentos tem serviço/cron próprio; precisa de configuração e teste operacional separados.

PIX e cobrança podem movimentar dinheiro real. Não executar para testar login ou disponibilidade. Conferir referência da operação, beneficiário, valor, autorização e resposta do provedor; em timeout, reconciliar antes de repetir.

## Prestadores, fornecedores e parceiros

`provider-portal.js`, `prestador-servicos.js`, `fornecedor-financeiro.js`, `partners*.js`, `partner-ops.js` e APIs financeiras/de cadastro.

Prestador precisa login vinculado a um único fornecedor ativo; portal possui consulta, chamados e envio de nota fiscal. As notas do serviço financeiro têm armazenamento privado e leitura autenticada. Parceiros usam organização, hierarquia e permissões adicionais; uma regra de master interno não deve ser aplicada automaticamente a um gestor parceiro.

Comissões e fiscal de parceiros estão em `partner-comissao-*`, `fiscal-parceiro.js` e `partner_fiscal`. Não confundir tabela comercial com tabela de repasse/comissão.

## WhatsApp, números e comunicação interna

`whatsapp-*.js`, `wa-number-requests.js`, `waspeed-kanban.js`, `api/whatsapp_api.php`, clientes Evolution/Z-API/Whaticket/Meta e repositórios de mensagens. Há ações de conexão, QR, conversas, mensagens, anexos, avatares, sincronização e webhooks.

`wa_numbers`, `wa_number_requests` e endpoints de Chipeira tratam estoque, atribuição, reservas e SMS conforme caminho. Reset, desconexão e administração não são consultas inofensivas. Não repetir envios após timeout sem conferir a mensagem criada no provedor.

`internal-chat.js` e tabelas `internal_chat_*` sustentam mensagens internas; `meetings.js` trata reuniões e confirmações. Retenção, acesso e auditoria devem ser definidos conforme a informação transmitida.

## RH, jurídico e folha

`rh-manager.js`, `rh-ops.js`, `rh-vagas.js`, `rh-carreira.js`, `rh-feedback.js`, `rh-relatorios.js`, `folha-pagamento.js`, páginas RH/jurídico e auxiliares PHP.

Cobrem empresas, currículos, vagas, candidatos, funcionários, ausências, punições, desligamentos, trilhas de cargos e relatórios. A folha usa `folha_api.php` e `SistemaWebClient` para operações configuradas; presença do código não comprova sincronização externa ativa.

Dados de RH podem incluir documentos e informações sensíveis. Usar somente os perfis autorizados e arquivos fictícios em testes; não exportar currículos ou anexos para documentação.

## Treinamentos e monitoria

`trainings.js`, `training-tracks.js`, `training_attempts`, mural e tabelas de progresso. O acesso depende de audiência/perfil e estado da conta. Monitoria usa `monitoria-atendimento.js` e `monitoria_atendimento`, com avaliações e evidências. A Monitoria permanece módulo válido; scripts históricos de inventário/limpeza não autorizam removê-la.

## Módulos históricos e complementares

Loja, serviços de marketplace, TIM, contestações, benefícios e bolão possuem arquivos/tabelas próprios. Roleta tem flags explícitas de desativação na configuração analisada. A Esteira de Chamados e o Clube foram tratados em pedidos históricos de ocultação/descontinuação; a presença de arquivos antigos não comprova um item ativo no menu de cada perfil.

Não apagar código, tabelas ou arquivos por dedução a partir de um menu oculto. Confirmar uso, integrações e política de preservação com o responsável.
