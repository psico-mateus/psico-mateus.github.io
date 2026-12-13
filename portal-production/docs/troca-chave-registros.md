# Troca para a chave própria dos registros

Preparado em 13/12/2026, na branch `tarefa/mac-chave-registros-20261213`.
Nada disto está no ar. Este documento não contém chave nem segredo e não
autoriza publicação, segredo novo no Cloudflare ou passo no banco do ar.

## Por que existe

Desde 11/12/2026 os textos dos pacientes (registros, revisões, Meu mapa e
avisos) ficam cifrados no banco em `enc:v1:`, com uma chave derivada do
`APP_SECRET`. Ninguém sabe se existe cópia do `APP_SECRET`. Se ele for trocado,
perdido ou o Worker `registros` for apagado, esses textos ficam ilegíveis para
sempre.

A troca passa tudo para `enc:v2:`, cifrado com uma chave própria
(`RECORDS_ENCRYPTION_KEY`) que o Mateus guarda fora do sistema. Depois dela, os
textos dependem só dessa chave. O `APP_SECRET` continua existindo para login,
autenticador e e-mails, mas deixa de ser a chave dos textos.

## O que o código faz

- `lib/record-crypto.ts`: sem `RECORDS_ENCRYPTION_KEY`, nada muda. Com ela,
  toda gravação nova sai em `enc:v2:`, e a leitura aceita `enc:v1:` e
  `enc:v2:` durante a troca. Chave inválida é recusada sem aparecer na mensagem.
- `lib/record-reencryption.ts`: passa o que ainda não está em `enc:v2:`,
  conferindo a ida e volta antes de gravar. Funciona em lotes pequenos e só
  grava a linha se ela continuar igual à lida. Não muda datas, revisões nem
  ordem. Linha que não abre fica como está e aparece em "faltam". Só devolve
  contagens.
- Rota `/professional/maintenance/record-reencryption`, só da conta
  profissional, com CSRF e código do autenticador.
- Botão **Passar os textos para a chave nova**, em Minha conta da conta
  profissional. Só aparece com a chave configurada e algo ainda por passar.
- `scripts/generate-records-key.mjs`: gera a chave (32 bytes aleatórios).

Testes:

- `tests/records-key.test.mjs`: as duas versões e a chave inválida.
- `tests/record-reencryption.test.mjs`: ensaio em banco em memória, com todas
  as migrações e dados inventados.
- `tests/portal.integration.mjs`: a rota recusa paciente, falta de CSRF,
  código errado e chave ausente.

## Janeiro: os dois "sim" do Mateus

### Sim 1: publicar o código e pôr a chave no Cloudflare (um lote)

1. Juntar a branch à de trabalho, rodar `/validar` e publicar os dois Workers
   pela seção 9 de `CONTINUIDADE.md`. Sem a chave, o comportamento no ar não
   muda.
2. Com o Mateus presente, rodar `node scripts/generate-records-key.mjs` no
   terminal dele. A chave aparece uma vez, com a impressão digital embaixo
   (8 caracteres, não é segredo). Ele guarda a chave fora do sistema (app Senhas
   do iPhone, por exemplo) **antes** do passo seguinte. Não colar a chave no
   chat, em arquivo, commit ou log.
   - **Conferir a cópia guardada:** rodar `node scripts/records-key-fingerprint.mjs`
     e colar a chave **a partir da cópia guardada**, não da tela. A impressão
     digital tem de ser igual à do passo 2. Se não for, a cópia está errada:
     guardar de novo antes de seguir.
   - **Fixar a impressão digital:** pôr `"RECORDS_KEY_FINGERPRINT": "XXXX-XXXX"`
     em `vars` de `wrangler.legacy.jsonc`, commitar e publicar o `registros`
     (seção 9). Sem a chave, o pino não muda nada. Com ele, o servidor só usa a
     chave que confere: uma chave trocada por engano faz a gravação falhar e os
     textos `enc:v2:` aparecerem como "não pôde ser aberto", em vez de misturar
     textos com duas chaves.
3. Pôr a chave só no Worker legado, colando **a partir da cópia guardada**
   quando o comando pedir:
   `wrangler secret put RECORDS_ENCRYPTION_KEY --config wrangler.legacy.jsonc`.
   Isso cria uma versão nova do `registros`. Anotar o ID dela e o da anterior.
   O `area-do-paciente` não precisa da chave, porque só repassa a API.
4. Conferir no ar: health, sessão anônima e smoke público. Com uma conta de
   teste, criar um registro sintético e confirmar que ele abre. Se o registro
   não salvar, a chave não confere com o pino: apagar o segredo
   (`wrangler secret delete RECORDS_ENCRYPTION_KEY --config wrangler.legacy.jsonc`,
   seguro só antes do passo 5, quando ainda não há nada em `enc:v2:` além do
   registro de teste) e refazer o passo 3 a partir da cópia.

### Sim 2: passar os textos antigos

5. O Mateus entra na conta profissional, abre Minha conta e aperta **Passar
   para a chave nova** com o código do autenticador. Repete até aparecer "não
   falta nenhum".
6. Conferir com contagens lidas do banco, sem texto: nenhum valor `enc:v1:` nem
   legível nas cinco tabelas. Essa leitura no banco do ar também precisa do
   "sim" dele.
7. Registrar no `CONTINUIDADE.md`. Numa publicação seguinte, o botão e a rota
   podem sair, como em 12/12.

## Cuidados que não mudam

- Depois do passo 3, **nunca apagar nem trocar** `RECORDS_ENCRYPTION_KEY` sem
  a cópia do Mateus em mãos. Sem ela, os textos em `enc:v2:` não abrem.
- Rollback de código para antes desta branch, com a chave já configurada, faz
  os textos `enc:v2:` aparecerem como "não pôde ser aberto". Eles não são
  apagados: voltar à versão nova os abre de novo.
- Se "faltam" não diminuir entre duas rodadas, parar e investigar. Uma linha
  que não abre com nenhuma das duas chaves fica como está, nunca é sobrescrita.
- A chave nunca vai para log, teste, commit, chat ou documento. Os testes geram
  chaves descartáveis.
