# SOU+BLU — documentação do projeto

Versão 1.0 · 03/12/2026 · Fuso de referência: `America/Sao_Paulo`.

Esta documentação descreve a aplicação a partir do código da `main`, referência `c8ec612fe7bfc69d1e5177eeae8059ecae5ad439`. Destina-se à operação, desenvolvimento, integração e manutenção. O documento de integração de propostas fornecido pelo Plínio foi usado como referência e conferido com a implementação; suas diferenças estão registradas no capítulo de integração.

**Escopo da verificação:** leitura do código e dos testes, inventário dos arquivos rastreados e registros de publicação já existentes. Não foi feita nesta entrega uma auditoria autenticada do servidor, consulta ao banco real, teste bancário ou nova publicação. Existir no repositório não significa estar habilitado na produção.

## Como consultar

| Necessidade | Documento |
|---|---|
| Entender o sistema e os fluxos de trabalho | [Módulos e regras](projeto/MODULOS.md) |
| Entender componentes, autenticação e dependências | [Arquitetura](projeto/ARQUITETURA.md) |
| Preparar uma máquina de desenvolvimento | [Instalação e configuração](projeto/INSTALACAO.md) |
| Entender entidades, campos e migrações | [Banco de dados](projeto/BANCO-DE-DADOS.md) |
| Consumir os serviços PHP e o REST | [APIs](projeto/API.md) |
| Integrar cadastro e retrabalho de propostas | [Integração de propostas](projeto/INTEGRACAO-PROPOSTAS.md) |
| Investigar incidentes e cuidar dos acessos | [Segurança e operação](projeto/SEGURANCA-E-OPERACAO.md) |
| Testar, revisar e publicar uma alteração | [Testes e publicação](projeto/TESTES-E-PUBLICACAO.md) |
| Localizar páginas, serviços, tabelas e configurações | [Inventário do código](projeto/INVENTARIO.md) |
| Saber o que foi conferido e o que permanece pendente | [Estado e manutenção da documentação](projeto/ESTADO-E-MANUTENCAO.md) |

## O que é o SOU+BLU

O SOU+BLU é um sistema web de operação comercial e administrativa. Reúne atendimento de leads, cadastro de clientes, propostas, gestão de crédito, acompanhamento de produção, ranking, comunicação, financeiro, parceiros, prestadores, RH, treinamentos, monitoria e agenda pessoal.

O sistema é um monólito web: páginas HTML e JavaScript no navegador, serviços PHP e persistência predominantemente MySQL. Não há um processo obrigatório de compilação do frontend. Existem componentes de compatibilidade com Supabase e serviços externos; a configuração efetiva de cada ambiente determina quais são usados.

- Site de referência: [soumaisblu.com.br](https://soumaisblu.com.br/).
- Repositório: [rodrigoorl297/Soumaisblu](https://github.com/rodrigoorl297/Soumaisblu).
- Entradas principais: `index.html`, `pages/admin.html`, `pages/employee.html`, `pages/financeiro.html` e páginas especializadas.
- Organização das pessoas: `users`, cargos em `role` e vínculos como `admin_id` e `partner_root_id`.
- Rotas REST: `/api/rest/v1/{tabela}` com implementação PHP própria, sem equivalência integral ao PostgREST.

## Visão da arquitetura

```mermaid
flowchart LR
    Pessoa[Pessoa no navegador] --> HTML[Páginas HTML e módulos JavaScript]
    HTML --> REST[REST compatível parcial]
    HTML --> Modulos[APIs PHP especializadas]
    REST --> MySQL[(MySQL)]
    Modulos --> MySQL
    Modulos --> Disco[Anexos e arquivos privados]
    Modulos --> Externos[Serviços externos configurados]
    Modulos -. compatibilidade legada .-> Supabase[Supabase]
```

O desenho descreve dependências de código. Não certifica disponibilidade de serviços externos ou configuração da hospedagem.

## Fluxos centrais

1. O atendimento recebe ou importa um lead e identifica a pessoa responsável.
2. O cadastro de cliente reúne nome, CPF, contatos e documentos.
3. Uma proposta é vinculada ao cliente e ao vendedor, com produto, convênio, valores, status e anexos.
4. A operação acompanha pendências, digitação, formalização e pagamento conforme a esteira aplicável.
5. Relatórios e ranking agregam propostas, enquanto a Produção diária recebe declarações próprias dos vendedores.
6. O Financeiro controla seus registros e operações com sessões e permissões específicas.
7. O Calendário organiza anotações pessoais; seus status não atualizam automaticamente contratos ou propostas.

## Conceitos que precisam permanecer separados

| Conceito | Significado |
|---|---|
| Gestão de Propostas | Esteira comercial baseada principalmente em `proposals`. |
| Gestão de Crédito | Tela própria que também identifica fichas em `proposals` por metadados e marcações legadas. |
| Proposta de crédito em `credit_proposals` | Modelo específico servido por `api/credito_api.php`, com repositórios e compatibilidade próprios. Não substituir um modelo pelo outro sem mapear o fluxo. |
| Produção diária | Declaração por pessoa/dia; não é uma simples contagem automática de propostas. |
| Ranking | Indicadores calculados sobre propostas, filtros, datas e situação de pagamento. |
| Status do calendário | Classificação manual de uma anotação pessoal. Não é uma transição financeira. |
| Saldo em pontos e saldo monetário | Representações diferentes; verificar regras do módulo antes de converter ou somar. |
| Menu oculto e módulo removido | Ocultar navegação não elimina arquivos, endpoints ou dados. |
| Configuração preparada e serviço ativo | Arquivos e workflows podem existir sem credenciais, ativação ou homologação concluídas. |

## Estrutura do código

| Diretório ou arquivo | Responsabilidade |
|---|---|
| `pages/` e HTMLs da raiz | Entradas dos painéis; há duplicações históricas que exigem atenção às URLs e versões de assets. |
| `js/` | Regras de interface, adaptadores de dados e módulos funcionais. |
| `css/` | Tema e estilos gerais/específicos. |
| `api/` | Endpoints PHP, integrações e rotinas administrativas históricas. |
| `api/lib/` | Repositórios, sessões, compatibilidade REST e auxiliares de esquema. |
| `database/migrations/` | Migrações MySQL do Calendário. |
| `mysql/migrations/` | Migrações MySQL de crédito e WhatsApp/estoque de números. |
| `supabase/migrations/` | SQL para o backend PostgreSQL/Supabase histórico. Não executar como MySQL. |
| `tests/` | Testes PHP, Node e Python; somente uma parte está na CI. |
| `tools/` | Validação, versões de assets e publicação controlada. |
| `deploy/` | Lista de caminhos autorizados, referências e manifesto de produção. |
| `.github/` | CI, publicação manual, revisão e proposta de proteção de branches. |
| `docs/` | Esta documentação e guias existentes. |

## Responsabilidades de acesso

A aplicação tem controles de menu, controles de interface e controles de servidor. Eles não são equivalentes. O login principal e o REST utilizam mecanismos legados com confiança compartilhada; Financeiro, Produção diária e Calendário acrescentam sessões próprias. Ver a [matriz de confiança](projeto/ARQUITETURA.md#autenticação-e-autorização).

No Calendário, master/fundador podem consultar todas as agendas; gerentes e supervisores autorizados consultam subordinados pela cadeia `admin_id`; cada pessoa altera apenas suas anotações. Essa regra específica não deve ser generalizada para os demais módulos.

## Regras para quem altera o projeto

1. Ler `AGENTS.md` e `CONTRIBUTING.md` do checkout utilizado e as instruções atuais do responsável.
2. Trabalhar em branch e abrir PR; não alterar `main` diretamente.
3. Não copiar segredos, banco de produção ou documentos de clientes para exemplos, logs ou Git.
4. Não executar scripts de migração, reparo, limpeza ou publicação apenas para conhecer o sistema.
5. Conferir a implementação real de filtros, campos e permissões antes de criar uma integração.
6. Testar em dados fictícios e ambiente isolado; `localhost` pode estar configurado para usar serviços reais.
7. Publicação e migração de banco precisam de planejamento e autorização próprios.
8. Não sobrescrever arquivos divergentes de produção; comparar, preservar e reconciliar primeiro.

O pedido desta documentação **não autoriza publicação**. A regra de bloqueio de produção fornecida para o workspace continua sendo respeitada nesta entrega. A `main` possui uma versão posterior de governança, mas isso não é motivo para ignorar uma restrição explícita mais recente do responsável.

## Guias existentes preservados

- [Calendário, permissões e publicações registradas](CALENDARIO.md).
- [Produção diária](producao-diaria.md).
- [Roteiro do repositório e publicação](ROTEIRO-REPOSITORIO-E-PUBLICACAO.md).
- [Estado da configuração de publicação](ESTADO-DA-CONFIGURACAO.md).
- [Hyperflow: boleto em três dias](hyperflow-boleto-3dias.md).
- [Hyperflow: fluxo 2807](hyperflow-fluxo-2807-12.md).
- [Hyperflow: pós-venda](hyperflow-fluxo-flow-1-posvenda.md).

Esses documentos têm datas e contextos próprios. Alguns guias históricos contêm exemplos de credenciais e recomendações antigas: não encaminhá-los a terceiros sem revisão e saneamento. Esta documentação nova utiliza apenas placeholders.

## Glossário

| Termo | Uso no projeto |
|---|---|
| BO / backoffice | Equipe operacional que trata as fichas e pendências. |
| Esteira | Sequência de situações e responsabilidades de uma operação. |
| Convênio | Grupo ou vínculo atendido, como INSS, federal, estadual, municipal ou CLT. |
| Tabela | Condição comercial ou de comissão; o significado depende do formulário. |
| Digitação | Registro da proposta na operação/banco; distinguir o evento de digitação do status atual. |
| Pago | Estado financeiro interpretado pelos auxiliares de normalização de cada módulo. |
| Retrabalho | Correção de cadastro ou documentação e devolução para análise/digitação. |
| Metadados | Objetos JSON como `meta`, `credito_esteira` e `history`. |
| Preflight | Conferência do destino e das versões anteriores antes de escrever arquivos. |
| Release | Conjunto identificado de arquivos publicados e evidências de retorno. |
| Allowlist | Lista explícita de tabelas ou arquivos aceitos por uma ferramenta. |
| CSRF | Proteção de alterações autenticadas por sessão contra requisições de outra origem. |
| Idempotência | Evitar duplicar a mesma operação ao repetir uma requisição. Não é garantida globalmente pelo REST. |
