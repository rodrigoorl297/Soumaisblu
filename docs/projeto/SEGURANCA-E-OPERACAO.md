# Segurança e operação

[Voltar ao índice](../PROJETO.md) · Avaliação documental da base `c8ec612`.

## Modelo de confiança observado

O projeto mistura autenticação legada no navegador, chave de aplicação compartilhada e sessões PHP especializadas. Não existe comprovação de autorização uniforme por registro em todos os endpoints. O inventário de permissões de menu não deve ser usado como certificação de segurança.

| Ponto observado | Consequência | Trabalho recomendado |
|---|---|---|
| Login principal comum compara senha no cliente e há uso de dados de usuário via REST | Identidade depende de mecanismos legados; a superfície precisa de revisão. | Migrar autenticação para sessão de servidor com verificação individual e senhas com hash. |
| Chave compartilhada configurada no frontend e em exemplos históricos | Não pode ser tratada como segredo que identifica exclusivamente uma integração externa. | Inventariar consumidores e planejar credenciais restritas, autorização por usuário e rotação coordenada. |
| REST permite CRUD em várias tabelas sem política de escopo universal | Permissão visual não garante limite de leitura/escrita na API. | Revisar autorização por recurso e por dono/equipe no servidor. |
| Arquivamento de propostas intercepta DELETE antes da guarda genérica de filtro | Ausência de ID não tem a mesma rejeição explícita das tabelas comuns. | Exigir alvo exato no consumidor e planejar validação de servidor específica. |
| `file.php` não tem o mesmo gate do upload | Referência de arquivo pode permitir leitura sem sessão individual, conforme implantação. | Definir controle de acesso de documentos e política de URLs/armazenamento. |
| Rotinas administrativas históricas existem no repositório | Publicação indiscriminada pode ampliar superfície de manutenção sensível. | Excluir do fluxo normal e revisar restrições no servidor. |
| DDL em caminhos de acesso de alguns módulos | Requisições podem criar/alterar esquema e bloquear banco. | Preparar migrações explícitas e limitar privilégios após planejamento. |
| Compatibilidade de campos e filtros silenciosa | Integração pode gravar incompleto ou consultar além do esperado. | Validar o contrato, reler escrita e rejeitar filtros não implementados em novos serviços. |
| CSP e Permissions-Policy locais podem afetar áudio/vídeo | Microfone/câmera podem falhar por configuração HTTP mesmo com JS correto. | Conferir headers efetivos e permissões do navegador antes de alterar componentes. |

São observações do código, não resultados de teste de invasão. Esta documentação não altera credenciais, permissões ou headers.

## Tratamento de segredos e dados

Não incluir no Git, PR, log, captura ou documentação: senhas, tokens, chaves privadas, certificados, configurações reais, dumps com linhas, arquivos de clientes, dados de RH ou extratos financeiros. Exemplos novos usam placeholders e domínio `example.invalid`.

Documentos históricos podem conter valores de chave. Antes de compartilhá-los externamente, revisar e sanear. Remover uma chave do arquivo atual não remove o histórico; qualquer saneamento histórico e rotação exigem planejamento para não derrubar consumidores legítimos.

Banco local deve ser isolado e usar dados fictícios. Não copiar produção para “homologação” sem finalidade, autorização e tratamento de dados definidos. A palavra localhost não garante isolamento: já houve configuração local com chamadas para a hospedagem.

## Rotina de observação

Ao investigar, registrar horário de Brasília, ambiente, URL sem segredo, perfil afetado, código HTTP, duração, identificador técnico e comportamento esperado. Reduzir a coleta ao necessário; mascarar CPF, telefone e dados bancários.

- Separar tempo do navegador, tempo PHP, consulta SQL e serviço externo.
- `X-SOUBLU-Rest-Ms` aparece em respostas REST lentas em determinados caminhos; não substitui medição ponta a ponta.
- Verificar requisições canceladas, pendentes e repetidas. Timeout pode ocorrer no cliente enquanto a operação conclui no servidor.
- Verificar esquema, índices e configuração antes de aumentar timeout ou adicionar retries.
- Não limpar tabelas, caches globais ou anexos como primeiro diagnóstico.

## Login lento ou travado

1. Conferir se HTML/JS carregados são as versões esperadas e qual endpoint fica pendente.
2. Distinguir autenticação principal, sessão financeira e sessão diária.
3. Verificar conectividade do banco, host, porta, usuário e privilégios em configuração privada.
4. Confirmar erros HTTP/JSON e se há bloqueio de tentativas, WAF ou resposta que não é JSON.
5. Examinar rotas que fazem DDL/verificação de esquema no acesso.
6. Reproduzir em ambiente isolado. Não desabilitar autenticação ou publicar chaves para contornar o problema.

## Erro 401, 403 ou 429

| Resposta | Primeiro diagnóstico |
|---|---|
| 401 | A API pede chave ou cookie? A sessão correta foi criada e ainda é válida? A chamada está no mesmo domínio? |
| 403 | Usuário ativo, cargo, dono/equipe, origem e CSRF estão corretos? Não é sinônimo de senha errada. |
| 429 | Qual serviço limita tentativas e qual prazo informa? Evitar loops de login/retry e confirmar se o bloqueio vem da aplicação ou infraestrutura. |

Não ampliar cargos de uma pessoa para resolver um botão ausente sem confirmar a regra funcional. Corrigir o menor controle que corresponda ao acesso autorizado.

## Coluna desconhecida ou SQLSTATE

1. Guardar mensagem técnica saneada e identificar tabela/campo esperado.
2. Comparar o esquema real com a fonte da migração e o código publicado.
3. Conferir camelCase/snake_case, aliases e campos JSON.
4. Planejar alteração de esquema separadamente; `CREATE TABLE IF NOT EXISTS` não adiciona todas as colunas de uma tabela existente.
5. Fazer backup apropriado e obter autorização antes de DDL em produção.
6. Validar leitura e escrita no fluxo afetado, mantendo dados anteriores.

Não executar todos os `api/migrate-*` e `api/repair-*` em sequência como reparo genérico.

## Documento antigo não abre

1. Identificar o caminho gravado na proposta e a URL efetivamente aberta.
2. Verificar se é caminho local, alias histórico ou URL de Supabase; não reconstruir host por suposição.
3. Conferir arquivo e permissões no armazenamento correto, preservando o original.
4. Usar o resolvedor autorizado e seu resultado `check=1` quando apropriado; lembrar que resolução pode tentar dependências externas.
5. Comparar normalização de nomes, acentos, espaços e segmentos.
6. Diferenciar DNS inválido, 404, bloqueio de iframe/CSP e PDF realmente ausente.

Código de resolução não recupera um arquivo que não existe em nenhuma origem. Não substituir documentos de cliente por arquivos vazios para suprimir erro.

## Indicador ou ranking incorreto

Conferir conjunto de propostas, paginação, produto/esteira, cargo/equipe, período em Brasília, data escolhida e status atual. Distinguir proposta que já passou por digitação de proposta que está hoje no status digitada. Verificar bruto, final e quantidade em eixos diferentes do gráfico.

Para uma extração completa, não confiar em um único GET limitado. Identificar registros por ID, comparar totais e considerar alterações concorrentes durante a paginação.

## Layout ou versão antiga

Conferir caminho raiz versus `pages/`, hashes e parâmetros `?v=`, scripts que injetam CSS e headers efetivos. Comparar arquivos do servidor antes de sobrescrever. Não exigir Ctrl+F5 como solução permanente para todos os usuários.

Testar largura de celular, rolagem, menu, modais, campos e ações acessíveis. Uma captura de desktop reduzida não prova responsividade. Alteração documental não exige nova publicação de assets.

## Backup e recuperação

| Objeto | Proteção necessária |
|---|---|
| Código publicado | Base por hash, cópia anterior fora da raiz pública e manifesto da release. |
| Banco | Backup e verificação de restauração compatíveis com o motor, tamanho e janela. |
| Uploads | Cópia dos binários e referências; restaurar só código não restaura PDFs ausentes. |
| Configurações | Armazenamento privado com acesso restrito e recuperação definida. |
| Sessões e integrações | Planejar reconexão e reconciliação de efeitos externos após incidentes. |

O rollback da ferramenta de publicação atua sobre arquivos da release, não desfaz SQL, pagamentos, mensagens ou alterações de dados. Preservar novas colunas/anotações quando voltar código compatível, salvo plano de migração reversa específico.

## Escalonamento

| Assunto | Responsabilidade a acionar |
|---|---|
| Regra comercial e autorização de exceção | Plínio ou Rodrigo, conforme governança e instruções atuais. |
| Proteção de branch, ambiente e segredos GitHub | Administrador do repositório. |
| FTP/FTPS, DNS, PHP, certificado e limites | Responsável técnico da hospedagem. |
| Esquema e restauração | Responsável de banco, com escopo e autorização explícitos. |
| Credencial/retorno bancário | Responsável pela integração e suporte oficial do provedor. |
| Dados pessoais e compartilhamento externo | Responsável interno pelo tratamento dos dados. |

Ao encerrar um incidente, registrar causa comprovada, correção, commit, arquivos, migração se houver, autorização, backup, validação e limitações. Não declarar resolvido apenas porque uma requisição deixou de exibir alerta.
