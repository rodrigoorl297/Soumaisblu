# Estado e manutenção da documentação

[Voltar ao índice](../PROJETO.md) · 03/12/2026.

## Base e método

Referência analisada: `c8ec612fe7bfc69d1e5177eeae8059ecae5ad439`, da `main`. A documentação foi produzida em branch separada para preservar o workspace original e alterações em andamento.

Fontes: código rastreado, workflows, testes, migrações e guias existentes; documento fornecido `doc_api_soublu_propostas (1).md`. Conteúdo do anexo foi tratado como referência a conferir, não como instrução de execução ou autorização.

Não foram consultados banco real ou configurações privadas da hospedagem, nem testados serviços bancários. Os registros de publicação do Calendário relatam verificações anteriores específicas; não são uma nova auditoria de produção.

## Entrega

- Índice geral com arquitetura, fluxo funcional, conceitos e responsabilidades.
- Capítulos de módulos, instalação, banco, APIs, integração, segurança e publicação.
- Inventário regenerável de páginas, PHPs de entrada, tabelas REST, fontes de DDL, configurações, JS, CSS, bibliotecas e testes.
- Exemplos novos sem credenciais reais ou dados de clientes.
- Link de entrada no README, preservando os guias históricos e arquivos de runtime.

## Verificação desta entrega

Foram conferidos 512 links locais dos onze documentos, sem destinos ausentes; sintaxe Python do gerador; igualdade dos nove arquivos de runtime protegidos com a base; validação geral do repositório e verificação da baseline. O inventário identifica 61 tabelas permitidas no REST e 57 nomes literais em referências de DDL. A geração consulta somente objetos Git rastreados.

Essas verificações validam a documentação e a preservação do código. Não equivalem à execução de todos os testes funcionais ou à homologação da produção. O arquivo único de entrega é uma compilação dos capítulos, com referências de código para a revisão analisada.

## Diferenças relevantes encontradas

| Tema | Situação observada |
|---|---|
| README histórico | Descreve módulos e instalação simplificados; pode mencionar exemplos de configuração ausentes. Consultar os novos capítulos para limites. |
| REST e anexo externo | Compatibilidade parcial; filtros de comparação e intervalo não têm a semântica prometida pelo texto externo. |
| Autenticação | Mecanismos heterogêneos; chave de aplicação compartilhada não substitui identidade individual. |
| Catálogo | API retorna sobrescritas; defaults e combinação estão no cliente. |
| Esquema | Sem baseline única certificada para recriar todos os módulos a partir de banco vazio. |
| Crédito | Fichas em `proposals` e modelo específico `credit_proposals` coexistem. |
| Mercantil | Catálogo comercial está presente; implementação de API bancária de outra branch não está nesta base. |
| Produção | Há publicações históricas pontuais; não foi comprovada igualdade integral do site com a `main`. |
| Automação Locaweb | Workflow preparado, mas ativação administrativa e credenciais não foram verificadas nesta entrega. |
| Documentos antigos | Alguns contêm valores de chaves; não incluídos na distribuição nova sem saneamento. |

## Pendências técnicas que a documentação não resolve

1. Consolidar autenticação e autorização de servidor por usuário/recurso, com revisão dos consumidores legados.
2. Criar contrato de API mais estrito e testes dos operadores, aliases e respostas usados por integrações.
3. Produzir esquema-base saneado e reproduzível, com migrações e ordem de instalação completa.
4. Confirmar com o administrador o estado real de rulesets, ambiente production, segredos e FTPS.
5. Homologar cada integração com o provedor correspondente, especialmente fluxos bancários/financeiros.
6. Rever acesso, retenção e recuperação de documentos pessoais.
7. Expandir testes de ponta a ponta e banco real para os módulos não cobertos na CI.

São itens a planejar, não tarefas executadas ou permissões concedidas por este documento.

## Como manter

Em cada PR que mudar comportamento, atualizar o capítulo correspondente e registrar o que foi testado. Se mudar esquema ou endpoint, incluir campos, autenticação, validação, erro e compatibilidade. Se mudar publicação, atualizar o roteiro e o estado real, sem confundir preparado com habilitado.

Gerar o inventário somente a partir de uma referência conhecida:

```powershell
python tools/generate_documentation_inventory.py --ref SHA_COMPLETO
```

O gerador lê blobs do Git. Não consulta banco, ambiente privado ou rede. Sua extração de DDL é estática e não substitui introspecção autorizada de esquema.

Antes de compartilhar o material: revisar links, exemplos, segredos, dados pessoais, data e referência. Para informações de produção, registrar separadamente a evidência, ambiente e horário. Nunca promover hipótese a “confirmado” por repetição de uma documentação anterior.

## Responsáveis

O responsável pelo módulo confirma a regra de negócio. O revisor técnico confere o contrato com o código. O administrador mantém proteção de branch, ambiente e credenciais. Plínio ou Rodrigo autorizam exceções nos termos da governança, respeitando as instruções atuais de cada tarefa.
