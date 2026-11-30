# Correção do avatar do Financeiro — 30/11/2026

Autorização excepcional: Plínio pediu “sobe” e “direto” neste chat, após a apresentação do PR #24 e do bloqueio normal de publicação.

Escopo: somente financeiro.html e pages/financeiro.html. A imagem do perfil usava 100% de largura e altura em um contêiner sem dimensões, expandindo o menu. Correção: avatar circular de 36 × 36 px com recorte, nome com reticências e cargo legível.

Publicação: patch CSS isolado inserido nos HTMLs atuais do servidor, preservando todo o restante. Não foi ampliada a lista de caminhos permitidos pelo servidor e não houve alteração de banco ou registros. Cada arquivo foi relido antes da escrita para detectar mudanças concorrentes e conferido byte a byte após a publicação.

Backup: C:/BLU/soublu-private/releases/finance-avatar-1796045166. Retorno: restaurar somente os dois HTMLs desse backup, após conferir ausência de edições posteriores.

Validação visual local com HTML/CSS reais e scripts de dados desativados: imagem de teste grande contida em 36 × 36 px no computador e celular de 390 px, sem transbordamento horizontal no celular. Não foi testada uma sessão financeira real após a publicação.
