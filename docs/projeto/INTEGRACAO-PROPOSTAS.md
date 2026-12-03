# Integração de cadastro e retrabalho de propostas

[Voltar ao índice](../PROJETO.md) · Revisão do documento externo de 03/12/2026.

Este capítulo organiza a integração descrita no arquivo `doc_api_soublu_propostas (1).md`, fornecido pelo Plínio, e corrige os pontos que não são garantidos pelo código `c8ec612`. Não houve ativação de agente externo nem transmissão de credenciais nesta entrega.

## Antes de integrar

Definir com a operação: ambiente, usuário responsável, produtos permitidos, campos obrigatórios por produto, status de entrada, documentos necessários, tratamento de duplicidade e quem pode autorizar pagamento/cancelamento.

Uma integração de consulta não deve ganhar acesso de escrita ou administração por conveniência. O REST atual usa chave compartilhada e não oferece por si só uma credencial de escopo restrito por vendedor; essa limitação precisa ser considerada no desenho de acesso externo.

## Diferenças conferidas no documento fornecido

| Afirmação ou exemplo do documento | Resultado da revisão |
|---|---|
| Compatibilidade REST/PostgREST | Parcial. Ver operadores efetivos no capítulo [API](API.md). |
| `neq`, `gte`, `lt` e intervalo com a mesma chave repetida | Não suportados pelo parser local analisado; podem ser ignorados ou sobrescritos durante parsing. |
| Catálogo retorna todas as opções finais | GET retorna `overrides`; os defaults estão no JS e precisam ser combinados. |
| Chave não exposta em frontend público | É a orientação para novas integrações, mas o legado contém configuração compartilhada no cliente. Não declarar que a arquitetura já garante isso. |
| Campos espelhados garantem 100% de compatibilidade | Não há essa garantia. Campos desconhecidos podem ser descartados. Confirmar por leitura posterior e pela tela alvo. |
| CPF deve ser sempre o ID do cliente | Convenção proposta, não regra universal dos registros existentes. Aproveitar o ID encontrado. |
| Upload só aceita PDF/JPG/JPEG/PNG/WEBP | O bucket de propostas é mais permissivo no código atual. Limites e validação efetiva variam por bucket. |
| Toda API exige chave | Há endpoints com sessão própria e endpoints como health/file com comportamento diferente. |
| Valores listados de status são contrato oficial universal | Os catálogos variam por esteira e possuem aliases legados; confirmar com o fluxo de destino. |
| Falha 500 pode receber retry automático | Escrita pode ter ocorrido antes do timeout/erro. Reconciliar por ID antes de repetir. |

Não se deve copiar o anexo sem essas ressalvas para implementar um cliente externo.

## Fluxo recomendado

```mermaid
sequenceDiagram
    participant I as Integrador autorizado
    participant A as API SOU+BLU
    I->>A: Consultar cliente por CPF normalizado
    A-->>I: Cliente existente ou lista vazia
    I->>I: Escolher ID estável e responsável validado
    I->>A: Cadastrar ou atualizar campos permitidos do cliente
    I->>A: Upload de cada documento
    A-->>I: Caminhos efetivamente gravados
    I->>A: Cadastrar proposta com ID estável
    I->>A: Reler proposta e confirmar campos
    I->>I: Registrar correlação externa sem dados desnecessários
```

Não há transação distribuída entre essas etapas. Guardar resultados intermediários para retomar sem duplicar cadastro ou upload.

## 1. Identificar vendedor e catálogo

```http
GET /api/rest/v1/users?active=eq.1&select=id,name,role,admin_id&limit=100&offset=0
X-API-Key: <CHAVE_DO_AMBIENTE>
```

Consultar apenas as colunas necessárias; não usar `select=*` de usuários. Aplicar a política de acesso acordada no serviço de integração e validar que o vendedor está ativo e pertence à organização correta. Essa consulta do REST não substitui uma política de autorização por linha.

Combinar defaults e sobrescritas do catálogo com validação da operação. Para Mercantil no cadastro de crédito, os códigos comerciais `MERCANTIL_PESSOAL_6X` e `MERCANTIL_PESSOAL_12X` aparecem no catálogo desta base; eles não representam, sozinhos, homologação da API bancária.

## 2. Localizar ou cadastrar cliente

```http
GET /api/rest/v1/clients?cpf=eq.<CPF_11_DIGITOS>&select=id,cpf,name,phone&limit=2
X-API-Key: <CHAVE_DO_AMBIENTE>
```

Normalizar CPF como texto de onze dígitos. Se houver dois resultados, parar para resolver duplicidade; não escolher silenciosamente o primeiro. Se não houver resultado, cadastrar com o ID estável definido para a integração e as colunas efetivas do ambiente.

Modelo ilustrativo, a ajustar ao esquema:

```json
{
  "id": "<ID_CLIENTE_ESTAVEL>",
  "cpf": "<CPF_11_DIGITOS>",
  "name": "CLIENTE DE HOMOLOGACAO",
  "phone": "<TELEFONE_COM_DDD>",
  "email": "cliente@example.invalid",
  "address": "ENDERECO FICTICIO DE HOMOLOGACAO",
  "vendor_id": "<ID_VENDEDOR_AUTORIZADO>"
}
```

Não considerar placeholders ou esse objeto uma ficha pronta para produção. Endereço, conta, dados do beneficiário e documentos exigidos variam com o produto. Confirmar nomes físicos; se precisar de aliases adicionais, defini-los formalmente no contrato.

## 3. Enviar anexos

Subir cada arquivo por multipart antes de cadastrar sua referência. Grupos usuais do documento fornecido: `identidade_frente`, `identidade_verso`, `contracheque_1`, `extrato_1`, `boleto_1`, `boleto_2`, `nota_promissoria_1` e `termo_confissao_divida_1`.

Esses grupos são convenções do fluxo, não um validador universal de slots implementado no upload. O backend recebe bucket e caminho; a proposta guarda referências conforme o formulário consumidor.

```json
{
  "identidade_frente_caminho": "proposal-attachments/<ID_PROPOSTA>/identidade_frente/arquivo.pdf",
  "identidade_frente_nome": "arquivo.pdf"
}
```

Guardar exatamente o `caminho` retornado. Não persistir Base64, token de URL assinada como identidade permanente do arquivo ou URL de um projeto Supabase antigo reconstruída manualmente.

## 4. Criar e conferir a proposta

Contrato mínimo a acordar: ID, cliente, vendedor, produto, convênio, valor, status, protocolo e referências dos anexos. Exemplo estrutural:

```json
{
  "id": "<ID_PROPOSTA_ESTAVEL>",
  "numero": "<PROTOCOLO_EXTERNO>",
  "client_id": "<ID_CLIENTE_EXISTENTE>",
  "client_cpf": "<CPF_11_DIGITOS>",
  "client_name": "CLIENTE DE HOMOLOGACAO",
  "vendor_id": "<ID_VENDEDOR_AUTORIZADO>",
  "product": "<PRODUTO_VALIDADO>",
  "convenio": "<CONVENIO_VALIDADO>",
  "valor": 1000.00,
  "status": "<STATUS_DE_ENTRADA_VALIDADO>",
  "attachments": {},
  "meta": {"origem": "integracao_homologacao", "external_id": "<ID_EXTERNO>"},
  "history": []
}
```

Antes de usar este modelo, mapear os nomes para as colunas e o adaptador da tela destino. Alguns fluxos precisam de espelhos camelCase/snake_case, metadados e marcadores de esteira adicionais. Não copiar campos de Gestão de Crédito para proposta comercial apenas por semelhança visual.

Depois do POST, fazer GET pelo ID e conferir cliente, vendedor, produto, valor, status e anexos. Validar também a visualização no painel de homologação. HTTP 201 sozinho não comprova completude da ficha.

## 5. Retrabalho

1. Buscar pelo ID da proposta ou por status suportado; não usar `neq` como filtro de segurança.
2. Ler observação, anexos e histórico atuais.
3. Obter os documentos corrigidos por canal autorizado e realizar novos uploads.
4. Preservar referências e histórico anteriores, acrescentando apenas a alteração esperada.
5. PATCH com `id=eq.<ID_EXATO>` e controle de concorrência definido para o fluxo.
6. Reler e registrar o resultado; se houver concorrência, reconciliar antes de reenviar.

Mudança para PAGO, liberação financeira, exclusão e movimentação de dinheiro não devem ser efeitos de um coletor de documentos sem autorização de negócio específica.

## Extração de propostas com telefone

A tabela `proposals` pode ter dados de contato em campos diferentes e referências para `clients`. Para obter uma base completa, paginar propostas, normalizar os identificadores e relacionar clientes por ID e, quando necessário, CPF validado. Preservar zeros iniciais, indicar a origem do contato e não inventar telefone quando não existir.

Não assumir que o REST expande joins nem que as primeiras 200/2.000 linhas representam a base inteira. Minimizar colunas e proteger o arquivo exportado, pois a base reúne dados pessoais e financeiros. Esta documentação não gera nem exporta uma base real.

## Critérios de aceite da integração

- Campos obrigatórios e status aprovados por produto e esteira.
- Credencial e destino definidos, sem segredo no código ou exemplo.
- CPF com zero inicial preservado e duplicidade tratada.
- ID estável e retomada após timeout sem duplicação.
- Upload validado, caminho relido e documento aberto no ambiente de teste.
- Campos efetivamente persistidos e exibidos no painel correto.
- Retrabalho não apaga anexos ou histórico anteriores.
- Escopo de vendedor/equipe e acesso externo revisados.
- Logs sem senhas, documentos ou dados pessoais desnecessários.
- Nenhuma transação financeira disparada como teste de conectividade.
