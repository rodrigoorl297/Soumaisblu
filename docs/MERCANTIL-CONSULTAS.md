# Consultas Mercantil

Implementação de consulta por CPF (pré-simulação assíncrona), detalhes da proposta, fluxo da esteira e propostas por relacionamento. Não contém contratação, finalização, cancelamento, envio de documentos ou bypass da IN100.

## Fontes e endereços

Manual de Integração Propostas Externas API Crédito Pessoal, versão 1.2, fornecido pelo Plínio: autenticação na página 2, pré-simulação na página 3, callbacks nas páginas 4–5, detalhes na página 12, esteira na página 13 e propostas por relacionamento na página 20.

O comunicado de infraestrutura substitui os hosts antigos na porta 8443:

- Homologação: `https://apigwhml.mercantil.com.br`.
- Produção: `https://apigw.mercantil.com.br`.
- OAuth: `/auth/oauth/v2/token`.
- Serviços: `/MB.API.CSN.PropostasExternasCP`.

O cliente envia OAuth por POST com formulário, mantendo Client Secret fora da URL, do JavaScript e das mensagens de erro. O gateway novo rejeitou o formato de parâmetros na query do manual com HTTP 400, informando falta de `grant_type` no formulário.

## Estado da validação em 30/11/2026

Conectividade TLS com homologação funcionou. A tentativa OAuth por formulário retornou **HTTP 401 `invalid_client`**. Nenhum token foi emitido e nenhum CPF ou proposta real foi enviado ao banco. As credenciais de produção não foram testadas nem ativadas. Essa falha impede validar uma consulta real; não considerar a integração operacional por causa dos testes com respostas simuladas.

Solicitar ao Mercantil que confira Client ID/Secret de homologação, associação da aplicação ao novo gateway e autorização para a API Crédito Pessoal. Confirmar também a rota `api/Simulacoes/IniciarPreSimulacao`: a página 3 tem um prefixo `api/Simulacoes/` duplicado; o cliente usa a forma canônica, ainda pendente de confirmação por chamada real.

## Configuração privada

Copiar `docs/examples/mercantil-config.json.example` para um arquivo **fora de public_html e fora do Git**. Preencher as duas credenciais no servidor, mantendo `environment` como `hml`. Usar `MERCANTIL_CONFIG_FILE` para indicar o caminho privado. Sem essa variável, o endpoint procura `../soublu-private/mercantil/credentials.json` em relação à raiz pública.

O endpoint rejeita arquivos de configuração e diretórios de resultados dentro da raiz pública. O diretório `data/<ambiente>` é criado ao lado da configuração com arquivos privados. `data_dir` pode substituir o caminho, desde que continue fora da raiz pública. O diretório deve permitir leitura e escrita somente pelo usuário do PHP e pelos administradores autorizados. As credenciais fornecidas nesta conversa foram mantidas apenas no diretório privado local, sem inclusão no commit.

Executar no servidor de homologação:

```sh
php tools/mercantil_check.php --config /caminho/privado/credentials.json --environment hml
```

O comando autentica e mostra apenas sucesso/erro; não imprime senha nem access token. Não disponibilizar esse utilitário por HTTP.

## Callback obrigatório para consulta por CPF

1. Gerar um `callback_token` aleatório de pelo menos 32 caracteres no arquivo privado. Não colocar esse segredo no repositório ou em páginas públicas.
2. Solicitar ao comercial/técnico do banco o cadastro da URL completa `https://SEU_DOMINIO/api/mercantil.php?action=callback&key=SEGREDO_PRIVADO`. Confirmar com o banco a preservação do parâmetro de autenticação. Se o banco aceitar cabeçalhos configuráveis, preferir `X-Mercantil-Callback-Token` ao parâmetro na URL. Restringir a captura dessa URL nos logs de acesso.
3. Verificar a entrega autenticada de um callback de homologação e a correlação entre o `Id` da pré-simulação, `PropostaProspectId` e CPF retornados. Nenhum segredo do callback é enviado à tela de consultas.
4. Somente depois da confirmação do cadastro, definir `callback_registered: true` no arquivo privado. Até lá, o servidor bloqueia o início da pré-simulação, mesmo se o botão for forçado no navegador.

Os callbacks podem chegar antes da resposta da solicitação: o resultado é armazenado pelo identificador remoto e consultado após o registro do job local. Para ler o resultado, o job precisa pertencer ao usuário autenticado e o CPF do callback deve corresponder à solicitação. Reenvios de callback atualizam o mesmo registro; não criam propostas no Sou+Blu.

Não há política automática de retenção nesta entrega. Definir com a operação o prazo de retenção dos arquivos antes da ativação em produção. Não executar limpeza de dados sem um procedimento próprio autorizado.

## Acesso e tela

A página `pages/mercantil-consultas.html` exige novo login do Sou+Blu validado pelo backend, com cookie HttpOnly e CSRF nas ações POST. Perfis master, fundador, desenvolvedor, gerente e financeiro podem consultar. Outros perfis precisam de `permissions.canMercantilConsultas: true`, concedida por administrador. A entrega não muda permissões de nenhum usuário.

A credencial bancária com scope `all` não concede acesso automático ao usuário do site. Somente ações de consulta e pré-simulação estão expostas pelo proxy. Não há URL ou método de banco arbitrário vindo do navegador. Tokens ficam somente na memória do cliente PHP durante a requisição, com renovação antecipada se houver mais de uma chamada na mesma instância. Não há cache persistente de OAuth nesta entrega.

O formulário distingue o ID da proposta do ID de relacionamento. São identificadores da API do banco, não os números `CD-*` do cadastro local. A consulta por CPF envia uma solicitação ao banco e pode consumir a franquia comercial. A resposta depende do processamento e do callback; não é uma consulta cadastral instantânea.

## Testes e ativação

```sh
php tests/mercantil.test.php
```

Cobertura: novos hosts, formulário OAuth, reutilização de token, renovação de GET uma vez, ausência de retry automático em POST, rotas do manual, CPF/GUID, resultados fora da raiz pública, leitura somente pelo dono do job, CPF com zero inicial e limitação de frequência. Respostas externas desses testes são simuladas.

Antes de publicar: autenticação HML aprovada, callback cadastrado e autenticado, CPF de teste autorizado pelo banco, confirmação das rotas, revisão de permissões e política de retenção. Só então validar uma consulta completa. A troca para `prd` é uma configuração deliberada no servidor; não há fallback automático entre ambientes.

## Conferência da migração em 01/12/2026

Todos os métodos usam os hosts novos fixos por ambiente, tanto no OAuth quanto no prefixo de consultas. Não existe fallback para host antigo ou porta 8443, nem configuração de host capaz de redirecionar credenciais. Os testes cobrem autenticação e as quatro operações em ambos os ambientes, com respostas simuladas.

Novo teste real somente de autenticação em homologação: HTTP 401 invalid_client. Nenhuma consulta com CPF nem chamada de produção foi executada. A troca de endpoint não resolve credenciais recusadas pelo gateway.

O PHP local encontrado estava sem php.ini e sem cURL carregado. O cliente e o verificador agora apontam essa dependência explicitamente. Para executar com esse PHP, informar extension_dir da instalação e carregar extension=curl; manter a validação TLS e configurar uma cadeia de certificados confiável quando necessário. Não desativar a validação de certificados.

## Validação do Comunicado Oficial (2) em 01/12/2026

Documento fornecido pelo Plínio: mantém os mesmos hosts e rotas, sem exigir novas senhas, certificados ou chaves. HML venceu em 30/11 e a virada oficial de PRD é 01/12. Não trocar credenciais por iniciativa própria por causa da migração.

Checklist executado a partir desta máquina:
- HML apigwhml.mercantil.com.br: DNS resolvido, saída TCP 443 e TLS 1.3 com certificado validado; OAuth HTTP 401 invalid_client.
- PRD apigw.mercantil.com.br: DNS resolvido, saída TCP 443 e TLS 1.3 com certificado validado; OAuth HTTP 401 invalid_client.
- Nenhum CPF, consulta de proposta ou contratação foi enviado. Teste de PRD limitado à autenticação, sem expor token ou credenciais.
- PHP local: cURL e bundle de autoridades confiáveis do Windows configurados no arquivo privado C:/BLU/soublu-private/mercantil/php.ini. O verificador PHP também alcança o gateway e recebe invalid_client.

A conectividade da hospedagem Locaweb ainda não foi testada. Não marcar a migração operacional como concluída nem ativar consultas reais antes de autenticar e validar os retornos. Para atender a etapa de acompanhamento, levar ao suporte do banco: ambiente, horário do teste, método POST, caminho /auth/oauth/v2/token e resposta HTTP 401 invalid_client, sem Client Secret. O comunicado fornece o canal da Arquitetura Mercantil; nenhum contato foi enviado automaticamente.
