# Continuidade — Psico Mateus

Atualizado em **13/11/2026** (America/Sao_Paulo). Ler inteiro antes de trabalhar
em qualquer computador ou com qualquer assistente, e atualizar ao concluir cada
etapa, conforme `AGENTS.md`. O código é a fonte principal.

Este arquivo foi reorganizado em 13/11/2026 para mostrar primeiro o estado
atual. **Nada foi apagado:** o texto anterior, com todas as sessões de 27/10 a
13/11, está inteiro em
[`docs/historico-continuidade-ate-2026-11-13.md`](docs/historico-continuidade-ate-2026-11-13.md).
Relatórios detalhados de cada etapa ficam em `portal-production/docs/`.

## 1. Comece aqui

### O projeto em poucas linhas

Três sites do psicólogo Mateus Ribeiro Marcos (Matt), CRP 08/38930:

| Site | Onde está no repositório | Como vai ao ar |
| --- | --- | --- |
| Site profissional | raiz: `index.html`, `assets/`, `cuidados/`, `privacidade/` | GitHub Pages, branch `main` |
| Guia de Emoções | `guia-emocoes/` e `assets/` | GitHub Pages, branch `main` |
| Área do paciente | `portal-production/` | dois Cloudflare Workers e um banco D1 |

- Repositório: `https://github.com/psico-mateus/psico-mateus.github.io.git`.
- **Branch compartilhada de trabalho: `trabalho/continuidade-mac-windows`.**
  `main` é só a publicação do site e do Guia; não usá-la para transportar o portal.
- Cada tarefa usa branch própria, `tarefa/<mac|windows|nuvem>-<descricao>-<AAAAMMDD>`,
  integrada por fast-forward na branch compartilhada.
- Commit e push na branch de trabalho servem à continuidade. **Publicar é outra
  ação** e exige aprovação explícita do Matt (seção 9).

### Estado em 13/12/2026: pausa até janeiro

- A assinatura do Claude do Matt terminou em 13/12/2026 e ele volta em janeiro
  de 2027. Tudo o que estava pronto foi publicado e conferido no ar, exceto o
  que estiver em "Preparado, mas NÃO publicado". Não há trabalho pela metade.
- **Site profissional e Guia:** `main` em `e10de50` (telefones conferidos em
  Brasileiros no exterior, 13/12; antes, `f2839ce`, aviso de versão nova do
  Guia, 12/12). Fontes conferidas nas 25 emoções e na página Cuidados (12/12).
- **Área do paciente:** `registros` `5940d9c2-9750-4a32-afd5-8eb365ca74b6` e
  `area-do-paciente` `9a89d8da-6257-4ce7-a8c3-01353627a2fb` (13/12, fonte
  `4ec9294`). Textos dos pacientes cifrados no banco (etapas 1 e 2, 11/12),
  aviso de privacidade de 13/12/2026 que diz isso, painel profissional novo,
  botão de conversão retirado, bibliotecas sem alerta, 16 fontes novas na
  Leitura complementar.
- **Preparado e não publicado:** nada.
- **Primeira tarefa de janeiro:** chave dos registros guardada pelo Matt. O
  `APP_SECRET` de produção é, desde a cifra (11/12), a chave de todos os textos
  dos pacientes: trocado, perdido ou com o Worker `registros` apagado, os textos
  ficam ilegíveis para sempre. Em 13/12 o Matt disse que não sabe se tem cópia:
  tratar como **sem cópia** e não perguntar de novo. Ver "Pendências", item 1.
- **Acesso do Matt:** autenticador no Mac e no iPhone; códigos emergenciais
  guardados fora dos dois aparelhos (confirmado por ele em 12/12).
- **Cópia privada:** pasta "Backup do Claude (sites)" no iCloud Drive do Matt,
  com a memória do Claude, as notas das sessões e um `LEIA-ME.md` para retomar.
  As preferências de trabalho, sem nada pessoal, estão em
  [`docs/preferencias-do-mateus.md`](docs/preferencias-do-mateus.md).

**Ao voltar em janeiro, nesta ordem:**

1. Na pasta principal do Mac, `/retomar` (ou a seção 4): `git fetch` e
   `git pull --ff-only` com a árvore limpa.
2. `pnpm install --frozen-lockfile` na raiz e no portal, e `/validar` antes de
   mudar qualquer coisa. Depois de um mês, testes podem falhar por mudança
   externa (navegadores, bibliotecas), não por erro do projeto.
3. `pnpm audit` na raiz e no portal. Se houver alerta, corrigir em lote próprio,
   como em 12/12, sem `audit fix --force` e sem troca de versão principal.
4. Se o Mac estiver na bateria e parado, rodar a suíte com `caffeinate -is` e
   `--workers=2`, e repetir com `--last-failed` qualquer falha por tempo
   esgotado antes de tratá-la como erro (ver o registro de 12/12 do Guia).
5. Escolher com o Matt o próximo item em "Pendências".

### Estado em 14/11/2026 (histórico): tudo o que estava pronto foi publicado

- **Área do paciente:** no ar com o lote acumulado (dependências de 28/10,
  refinos de foco de 04/11, `c1a1243`/`cbe3c43`, React 19.2.9) e com o aviso de
  crise 192/CVV 188. Desde 14/11, também com o aviso de privacidade de
  14/11/2026, o comunicado da mudança aos pacientes e a exclusão de conta pelo
  profissional. Build `f6067844ef8da627`, fonte `3aaae45`. Versões e rollback na
  seção 2.
- **Site profissional:** `main` em `0d17335`, com a cópia acessível do link do
  Guia (`main.js?v=20261113-guide-copy`) e a imagem de prévia da Área do paciente
  reduzida para 323 KB.
- **Guia de Emoções:** sem mudança pendente; o que está no ar é a versão atual.
- O Matt abriu o portal no próprio celular após a publicação e relatou que "a
  princípio" funciona. Não houve teste autenticado em produção por assistente.

### Decisões do Matt que valem daqui em diante

- **Nenhum gasto:** sem domínio próprio, serviço pago ou plano pago.
- **Sem valor da sessão no site.**
- **Manter o histórico** do projeto, para poder trocar de assistente. Pode ser
  reescrito com mais clareza; conteúdo relevante não se apaga, vai para `docs/`.
- As confirmações de publicação em `.claude/settings.json` ficam como estão.
- O incidente de senhas de 10–11/11 no PC Windows (depois formatado) foi
  resolvido: em 13/11 o Matt informou que revisou todas as contas, sem problemas.
- Tratar por "Matt". Linguagem simples e direta: ele é psicólogo, não programador.
  Fazer o que as permissões permitem em vez de devolver tarefas; perguntar só o
  indispensável. Dizer sempre o que foi alterado, testado, enviado e publicado.
- **Textos podem mudar, com base** (07/12/2026, reforçado em 11/12/2026): o Matt
  autoriza, de forma permanente, arrumar qualquer conteúdo dos três sites,
  inclusive o clínico. Condição: base científica, de preferência da psicologia,
  com referência bibliográfica guardada. Nas palavras dele: "te dei autorização
  pra isso antes e sempre vou dar". Ajuste só de pontuação não precisa de fonte.
  A publicação continua precisando do "sim" dele para cada lote.
- **Referência visual: a Área do paciente** (07/12/2026). O Matt gosta da "vibe"
  dela e quer personalidade com funcionalidade, lembrando que há pacientes de
  todos os tipos. Na prática:
  - uma ação principal clara por tela;
  - contraste conferido;
  - não trocar personalidade por um visual neutro.

### Pendências

Abertas em 13/12/2026. Nenhuma impede o uso dos sites.

Dependem do Matt:

1. **Lote de janeiro**, todo numa branch só, validada e fora do ar:
   **`tarefa/mac-lote-janeiro-20261213`** (`582be56`). Ela traz:
   - chave própria dos registros (`tarefa/mac-chave-registros-20261213`,
     `896ca20`);
   - troca de nome (`tarefa/mac-troca-nome-20261213`, `aa8cb71`), e a cópia de
     dados do paciente com o nome anterior ainda não visto;
   - novo registro sem duplicar quando a resposta se perde (migração 0011);
   - scripts liberados só por nonce, sem `'unsafe-inline'` em `script-src`
     (também em `tarefa/mac-csp-nonce-20261213`).

   Em 13/12 o Matt não sabia se tem cópia do `APP_SECRET` ("vc q ta fazendo
   tudo"): tratar como sem cópia e não perguntar de novo. Não há código a
   escrever, só os "sim" do Matt, nesta ordem:
   1. **Migrações 0010 e 0011 no banco do ar.** São colunas opcionais e um
      índice; nenhuma linha muda. Têm de vir **antes** do código.
   2. **Publicar o lote e pôr a chave nova no Cloudflare**, com o Matt
      presente para guardar a cópia (Sim 1 de
      `portal-production/docs/troca-chave-registros.md`, nessa branch).
   3. **Apertar "Passar para a chave nova"** em Minha conta (Sim 2 do mesmo
      roteiro).

   Antes do passo 1, juntar a branch à de trabalho e rodar `/validar`. Ver as
   entradas de 13/12 "lote de janeiro" e "lote de janeiro, parte 2".
2. Trocar de nome, o que ainda ficou de fora: o paciente não é avisado quando o
   Matt corrige o nome dele. Ele só passa a ver o nome novo.
3. Cópia de segurança do banco fora do Cloudflare (item do plano de revisão):
   decisão dele.

Técnicas:

4. **Windows:** o PC foi formatado; refazer clone e ambiente pela seção 5. A
   suíte completa lá depende de WSL2, bloqueado pela virtualização desligada no
   firmware (seção 10).
5. Idempotência do POST de novo registro: **feita no lote de janeiro**
   (migração 0011); só falta ir ao ar com ele.
6. Dividir `PortalApp.tsx`, `ProfessionalDashboard.tsx` e
   `app/api/portal/[...segments]/route.ts` quando houver motivo para mexer neles
   (sugestão de 13/11; ver `docs/plano-revisao-2026-11.md`, item 8).
7. Item 7 do plano (`'unsafe-inline'` em `script-src`): **feito no lote de
   janeiro** (nonce por resposta); só falta ir ao ar com ele.
8. Pequeno, da conferência de 13/12: se o conteúdo do Meu mapa ganhar uma
   `contentVersion` nova, as respostas terão de ser recifradas ao copiá-las.
   (O botão Editar em registro que não abre já não aparece desde 11/12; em
   13/12 o rascunho recuperado também deixou de reabrir o editor.)

Resolvidas (histórico; detalhes nos registros de cada data):

- **Aviso de privacidade da Área** (13/12): o parágrafo "formato legível" foi
  trocado pela proposta da etapa 2 (textos cifrados; a chave fica no mesmo
  serviço de nuvem), com versão nova `2026-12-13`. Escolha do Matt: "Trocar e
  mudar a data". Cada paciente vê uma vez o comunicado de que o aviso mudou.
- **iPhone:** testado pelo Matt em 14/11, depois da publicação do aviso de
  privacidade, da nota de crise e da exclusão de conta. Ele não tem Android:
  essa plataforma fica sem teste físico. Em 12/12 ele abriu de novo o site, o
  Guia e o link do LinkedIn no iPhone, sem problema.
- **Plano de revisão do mês** ([`docs/plano-revisao-2026-11.md`](docs/plano-revisao-2026-11.md)):
  itens 1 a 4 feitos e publicados em novembro; a criptografia dos registros
  (prioridade 2) foi feita e publicada em 11/12 (etapas 1 e 2); a repetição
  Guia/Área na página inicial foi resolvida em 11/12.
- **GitHub Actions em Node 24** (13/12): `actions/checkout@v7`,
  `actions/setup-node@v7` (com `package-manager-cache: false`, para instalar do
  zero como antes) e `pnpm/action-setup@v6`, que suporta o pnpm 11. Testados
  numa branch própria antes de entrar: execução `49080146731`, "Site e Guia" e
  "Área do paciente" com sucesso, sem aviso de Node 20.
- **Diff editorial arquivado `6cb6ac0`** (branch `arquivo/site-local-mac-20261027`,
  preservada): revisado em 13/12 contra o site atual. Nada a integrar: o que ele
  melhorava já está no ar com outra redação ("Consultar disponibilidade", "podem
  ser usados para", "mensagem inicial de contato", "O horário só fica
  confirmado depois que combinarmos os próximos passos") ou saiu na página
  inicial enxuta de 11/12.
- **Roteiro de teste no iPhone** (item 10 do plano): feito em 13/12, em
  [`docs/roteiro-teste-iphone.md`](docs/roteiro-teste-iphone.md). Só conta de
  teste ou profissional, nunca conta de paciente.
- **Cadeia de lint (minimatch):** resolvida na revisão de 12/12; portal e raiz
  sem alerta no `pnpm audit`.
- **Feito e publicado em 07/12/2026: política de privacidade da Área.** O Matt achou
  essa a página "mais feinha" dos três sites, comparada às outras. Melhorar o
  visual depois, com a Área como referência, sem mudar o texto jurídico.
  - Arquivos: `portal-production/app/privacidade/page.tsx` (185 linhas) e
    `app/globals.css`.
  - Problema: um painel único com todos os títulos e parágrafos em sequência,
    título enorme com estilo inline e "← Voltar" como link solto.
  - Plano, começado em 07/12:
    - coluna de leitura de cerca de 44rem;
    - brilho atrás do título, como na entrada, e "suas escolhas" em itálico
      dourado;
    - "Voltar" como botão;
    - sumário com links para cada seção, usando os mesmos títulos;
    - cada seção separada por linha fina, sem estilos inline.
  - Feito em 07/12 (commit seguinte a `f6a3f28`):
    - `page.tsx` ganhou cabeçalho, sumário "Neste aviso" (recolhível, 16
      links com `id` em cada `h2`) e "Voltar" como botão;
    - `globals.css` ganhou o bloco "Aviso de privacidade (07/12/2026)".
    - `pnpm lint` ok e `pnpm test` 336/336.
  - O Matt mostrou a política do site (`/privacidade/`) como referência e
    deixou a decisão comigo. Para as duas conversarem, o texto saiu do cartão
    branco e ficou direto no papel, com linha fina entre as partes, como no
    site. O sumário e o brilho da Área ficaram.
  - Tela conferida no WebKit, em 390 e 1366 px, com o sumário aberto e
    fechado: axe sem nenhuma violação, sem rolagem lateral e sem erro;
    `pnpm test` 336/336.
  - Revisão antes de publicar (07/12, a pedido do Matt), fonte `cd18d32`
    contra a última publicada, `607c0c8`:
    - só 3 arquivos mudaram (`PortalApp.tsx`, `globals.css`,
      `privacidade/page.tsx`), e nenhuma palavra do texto jurídico mudou;
    - Chromium e WebKit, 390 e 1366 px: axe 0; o sumário abre com Enter e os
      links levam à seção certa só pelo teclado;
    - `pnpm lint` ok, `pnpm test` 336/336, integração isolada ok (318
      checagens), `test:restore-local` ok e `build:worker` ok.
  - **Publicado em 07/12/2026 com o aceite do Matt** ("Aceito, publica"), fonte
    `90d54ff` (código igual ao de `cd18d32`), seção 9:
    - snapshot só com `dist/` e as duas configurações, sem `.env`, banco ou
      symlink; ensaio dos dois; legado primeiro; `--keep-vars`.
    - `registros`: nova `eea35e92-2ea5-40e1-a8c0-bf8d3be4733d`; anterior
      `94121bb3-a7c1-483f-8ba0-51620028eb67`.
    - `area-do-paciente`: nova `598d97a1-319d-4564-b55d-6af399775fb6`; anterior
      `7ab46592-c81d-485d-a309-44876d59a8de`.
    - Conferido: `/`, `/privacidade` e `/sw.js` com 200 nos dois; a página nova é
      servida pelos dois; `/api/portal/session` anônimo dá `{"user":null}` com
      `no-store`; `pnpm test:smoke-public` ok.
    - Sem migração, segredo ou mudança de banco.

### Registro das sessões

Novas entradas datadas entram aqui, a mais recente primeiro. Se o estado, as
decisões ou as pendências acima mudarem, atualize-os também. Sessões anteriores
a 13/11 estão no arquivo de histórico.

#### 13/12/2026 — Mac, Claude Code: lote de janeiro, parte 2 (NÃO publicado)

- O Matt ainda tinha 97–98% do limite e pediu para usar ("pra agora da p fazer
  oq? n vou ter pro mais"). Três itens entraram no lote de janeiro, cada um
  com teste:
  1. **Cópia de dados com o nome anterior** (`5b9f78e` e `c8424cb`): `/export`
     traz `previous_display_name` e `display_name_changed_at`, ou `null`.
  2. **Novo registro sem duplicar** (`c8424cb`, migração
     `0011_entry_request_id.sql`):
     - `entries.client_request_id` com índice único por paciente;
     - o aparelho manda um identificador por envio e repete o mesmo se o
       rascunho não mudou;
     - o servidor usa `ON CONFLICT DO NOTHING` e devolve o registro já
       criado (200);
     - envio sem identificador continua aceito; identificador inválido dá 400.

     O teste de tela da resposta perdida falhou antes da correção (2 de 2) e
     passou depois. O lado do servidor foi escrito junto com o teste de
     integração, sem rodada vermelha antes.
  3. **Política de scripts com nonce** (`d197dbd`, `582be56`):
     - `worker/security.ts` gera um nonce por resposta HTML e o põe em todo
       `<script>` com o `HTMLRewriter`;
     - `script-src 'self' 'nonce-…'`, sem `'unsafe-inline'`; respostas não
       HTML ficam com `script-src 'self'`; `style-src` não mudou.

     A primeira rodada de telas falhou porque a nova política barrou o axe
     que os testes injetavam por `addScriptTag`. Os testes passaram a usar
     `page.evaluate(axe.source)`, sem afrouxar a política. A integração
     confere o nonce em `/` e `/privacidade`, que todo script o leva e que
     ele muda a cada resposta.
- Testado no lote final (`582be56`), só com dados inventados:
  - `pnpm lint` ok; `pnpm test` **369/369**.
  - Integração isolada ok: 345 verificações e **12** migrações, contas
    preservadas no reinício, 0 acessos à produção.
  - `test:restore-local` ok (15 tabelas); `build:worker` ok, sem `.dev.vars`.
  - Telas: **274/274 no Chromium e 274/274 no WebKit**, com a política nova
    valendo no servidor de teste.
  - GitHub Actions: verde em `e60d46c`. Os commits seguintes foram enviados,
    mas não conferi o GitHub de novo.
- Nada publicado, nenhum segredo criado ou trocado, banco do ar intocado.
  Worktrees no Mac: `.claude/worktrees/lote-janeiro` e `.claude/worktrees/csp`.

#### 13/12/2026 — Mac, Claude Code: lote de janeiro (chave + troca de nome juntas, NÃO publicado)

- O Matt ainda tinha 96% do limite ("tenho 96% ainda"). Para que janeiro tenha
  só os "sim" dele, as duas branches prontas foram juntadas numa só.
- **Branch `tarefa/mac-lote-janeiro-20261213`**, numa worktree própria
  (`.claude/worktrees/lote-janeiro`). Ela parte da branch da chave (`896ca20`),
  junta a da troca de nome (`aa8cb71`) e depois a branch de trabalho (`be4b545`).
- Os dois conflitos previstos foram resolvidos mantendo os dois lados:
  - na rota da API, a rota da troca de chave e a do "Entendi" do nome ficam
    lado a lado;
  - em `tests/portal.integration.mjs`, os blocos da troca de chave e da troca
    de nome viraram dois blocos separados, cada um com o próprio login.
  - `PortalApp.tsx`, `ProfessionalDashboard.tsx` e os mocks das telas se
    juntaram sem conflito.
- Testado no lote junto, só com dados inventados (`caffeinate -is`, dev em
  `127.0.0.1:4441`):
  - `pnpm lint` ok; `pnpm test` **368/368**.
  - Integração isolada ok: **345** verificações, **11** migrações, contas
    preservadas no reinício, 0 acessos à produção.
  - `test:restore-local` ok (15 tabelas); `build:worker` ok, sem `.dev.vars`.
  - Telas, **273/273 no Chromium e 273/273 no WebKit**: conta 30, entrada 3,
    início 25, Meu mapa 38, avisos 42, registros 73, recursos 13, histórico
    profissional 41, versão do registro 4 e recuperação do autenticador 4.
- Nada publicado, nenhum segredo criado ou trocado, banco do ar intocado. A
  ordem dos "sim" de janeiro está em "Pendências", item 1.

#### 13/12/2026 — Mac, Claude Code: troca de nome (preparo, NÃO publicado)

- Pedido da sessão "Meu site", com as palavras do Matt: "usa o resto dos tokens
  to com 90% no max opus 5.5". O pedido era adiantar a troca de nome (pendência
  2) pelo menor caminho seguro, sem publicar e sem tocar no Cloudflare nem no
  banco do ar.
- **Branch `tarefa/mac-troca-nome-20261213`**, criada de `12a6a24`, sem a
  branch da chave. Ainda não foi juntada à branch de trabalho. **Em janeiro,
  ela entra depois da branch da chave** (`tarefa/mac-chave-registros-20261213`).
- **Até onde chegou: as três partes concluídas e no GitHub.**
  1. `813d58b`, servidor:
     - `PATCH /account/name`: o paciente troca o próprio nome, com o mesmo
       critério do cadastro.
     - `PATCH /professional/patients/:id/name`: o Matt corrige o nome de um
       paciente vinculado.
     - `POST /professional/patients/:id/name-change/seen`: o Matt marca que viu
       a troca.
     - `GET /professional/patients` passa a devolver `name_changes`.
     - Todas as mudanças exigem CSRF, e os registros de acesso não guardam
       nomes.
     - O nome continua em texto comum, sem cifra, como já era: o servidor
       ordena e busca por ele.
  2. `9690412`, tela do paciente: em "Conta e privacidade", grupo "Seu nome",
     ação "Trocar seu nome". O texto avisa que o Matt vê o nome novo e o
     anterior. A saudação muda na hora.
  3. `38fbdb9`, tela do Matt:
     - Bloco "Um paciente trocou o nome" na lista de pacientes, com o nome
       anterior, a data e o botão "Entendi".
     - Botão "Trocar nome" em cada paciente de Acessos.
- **Banco: só o arquivo, nada aplicado.** `drizzle/0010_display_name_change.sql`
  acrescenta duas colunas opcionais em `users`: `previous_display_name` e
  `display_name_changed_at`. Nenhuma linha muda.
  - Em janeiro, aplicar a 0010 no banco do ar, com o "sim" do Matt, **antes**
    de publicar este código.
  - Se o código for ao ar antes da 0010, a lista de pacientes continua
    abrindo: o aviso fica vazio. Já as trocas de nome falham com erro.
- Regras do aviso:
  - O nome anterior guardado é o que o Matt conhecia. Se o paciente trocar duas
    vezes antes de o Matt ver, continua valendo o primeiro.
  - Se o paciente voltar ao nome conhecido, o aviso some.
  - Troca feita pelo Matt não gera aviso.
- Testado, só com dados inventados:
  - `pnpm lint` ok; `pnpm test` **355/355**.
  - Integração isolada ok: 345 verificações e **11 migrações**. A suíte nova
    cobre CSRF, papel errado, paciente sem vínculo, nome curto, troca dupla,
    volta ao nome original, "Entendi" e registros sem nomes.
  - `test:restore-local` ok (15 tabelas).
  - Telas, em Chromium e em WebKit: conta do paciente **30/30**, painel
    profissional **44/44** e avisos/acessos **42/42**.
- Fora do escopo:
  - A cópia de dados do paciente (`/export`) não inclui o nome anterior
    pendente.
  - O paciente não é avisado quando o Matt corrige o nome dele: só vê o nome
    novo.
- Ao juntar com a branch da chave, haverá conflitos simples, e os dois lados
  ficam:
  - `tests/portal.integration.mjs`: as duas branches acrescentam um bloco
    depois de "rota de conversão retirada".
  - `app/PortalApp.tsx`, a rota da API e os mocks de
    `tests/professional-history-ui.test.mjs` e
    `tests/patient-notices-ui.test.mjs`.
- Revisão independente (13/12, Mac): sem risco de privacidade nem de perda de
  dados. Um caso raro corrigido em `aa8cb71`: se o paciente trocasse o nome de
  novo depois que a lista do Matt abriu, o "Entendi" apagava também o aviso do
  nome novo. Agora só apaga a troca que estava na tela (senão 409 e a lista
  recarrega). Teste novo falhou antes e passa depois; `pnpm test` 355/355,
  integração isolada ok (11 migrações), restauração e montagem ok, telas do
  profissional 41/41 no Chromium e no WebKit. Nada publicado.

#### 13/12/2026 — Mac, Claude Code: revisão independente da troca de chave

- Branch `tarefa/mac-chave-registros-20261213` revisada (de `e8d4a36` para
  `896ca20`). Sem perda de dados em: leitura das duas chaves, botão apertado duas
  vezes ou rodado de novo, falha no meio, linhas mistas e retorno de código. Nada
  de texto, cifra ou chave vai para log ou resposta.
- Achado e corrigido: nada garantia que a chave no servidor fosse a mesma da
  cópia do Matt, nem impedia uma chave trocada por engano de misturar textos.
  Agora há impressão digital fixa (`RECORDS_KEY_FINGERPRINT`), um script para
  conferir a cópia guardada e um espaço no fim da chave ignorado; o roteiro de
  janeiro (`docs/troca-chave-registros.md`) ganhou esses passos. `pnpm lint` ok,
  `pnpm test` **366/366**. Integração isolada não rodada nesta revisão. Nada
  publicado.
- Simulação completa na branch da troca (`896ca20`), só com dados sintéticos:
  integração isolada ok (**345**, 10 migrações), `test:restore-local` ok,
  `build:worker` ok e telas com API simulada **259/259 no Chromium e 259/259 no
  WebKit**, mais entrada (3) e recuperação do MFA (4). Nenhum erro; nada
  publicado.

#### 13/12/2026 — Mac, Claude Code: chave própria dos registros (preparo, NÃO publicado)

- Pedido da sessão "Meu site", com as palavras do Matt: "tenho 13% ainda torre
  meus tokens com algo util". Adiantar o preparo da troca de chave, sem
  publicar, sem segredo no Cloudflare e sem tocar no banco do ar.
- **Ponto em que parou: as três partes concluídas e no GitHub**, na branch
  `tarefa/mac-chave-registros-20261213`, criada de `eacb856`. Ela ainda não foi
  juntada à branch de trabalho.
  1. `f3041a2`: chave própria opcional `RECORDS_ENCRYPTION_KEY`. Sem ela, nada
     muda (`enc:v1:` com o `APP_SECRET`). Com ela, gravações novas saem em
     `enc:v2:`, e a leitura aceita as duas versões. Gerador em
     `scripts/generate-records-key.mjs`.
  2. `7f37cdd`: recifragem `lib/record-reencryption.ts`, feita a partir da
     conversão de 11/12, com ensaio em banco em memória e dados inventados. O
     ensaio achou e corrigiu um defeito: uma linha que não abre travava as
     seguintes.
  3. `9ab0366` e `e8d4a36`: rota `/professional/maintenance/record-reencryption`
     (só profissional, CSRF, código do autenticador, recusa sem a chave), botão
     em Minha conta que só aparece com a chave configurada, e roteiro
     `portal-production/docs/troca-chave-registros.md`.
- Testado: `pnpm lint` ok; `pnpm test` **364/364**; integração isolada ok
  (**345**, 10 migrações), com a rota recusando paciente, falta de CSRF, código
  errado e chave ausente; telas do painel profissional **42/42** e dos avisos
  **40/40**, em Chromium e WebKit.
- Não verificado: a aparência do botão com a chave configurada. Ele reaproveita
  o visual do botão de 11/12, que esteve no ar.
- Para janeiro: juntar a branch, `/validar` e seguir o roteiro. Nenhuma chave
  foi gerada: ela só deve ser gerada no dia, com o Matt presente.

#### 13/12/2026 — Mac, Claude Code: rascunho de item que não abre e aviso de privacidade (publicado em 13/12)

- Pedido do Matt: usar o que resta do plano. Respostas dele no mesmo dia:
  "Sim, pode publicar" (correção) e "Trocar e mudar a data" (aviso de
  privacidade). Branch `tarefa/mac-editar-indisponivel-20261213`, fonte `4ec9294`.
- **Rascunho recuperado:** `resolvePatientEntryRecovery` trata registro com
  `content_unavailable` como indisponível (`kind: "missing"`): o editor não
  reabre e o rascunho fica em "Texto não salvo recuperado". Rascunho de revisão
  de registro ou revisão que não abre passa a aparecer nessa mesma caixa
  (`entryOpensForThoughtReview` em `PortalApp.tsx`), em vez de ficar escondido.
  Testes primeiro: `patient-record-recovery.test.mjs` (15/15) e
  `record-encryption-stage2.test.mjs`.
- **Aviso de privacidade:** `app/privacidade/page.tsx` com o parágrafo da
  cifra, "Versão de 13 de dezembro de 2026" e "A versão anterior era de 14 de
  novembro de 2026"; `PRIVACY_VERSION = "2026-12-13"`; comunicado
  `PrivacyNoticeUpdate.tsx` atualizado. Testes de texto e de integração
  ajustados à versão nova.
- Validação: `pnpm lint` ok; `pnpm test` **353/353**; integração isolada ok
  (**345**, 10 migrações); `test:restore-local` ok (15 tabelas); telas em WebKit
  e Chromium: início 25/25 e registros 73/73 em cada; `build:worker` ok, sem
  `.dev.vars`.
- **Publicado em 13/12/2026** (seção 9): snapshot só com `dist/` e as duas
  configurações (os únicos arquivos sinalizados foram as 10 migrações `.sql`
  de `dist/.openai/drizzle`, só estrutura, como nas publicações anteriores);
  ensaios com `local`, `proxy` e `LEGACY_PORTAL=registros`; legado primeiro;
  `--keep-vars`.
  - `registros` nova `5940d9c2-9750-4a32-afd5-8eb365ca74b6` (anterior
    `2ac7414a-646b-4a03-83c4-38b47dcfe796`).
  - `area-do-paciente` nova `9a89d8da-6257-4ce7-a8c3-01353627a2fb` (anterior
    `f292d2cd-d508-4b54-8249-cefe4e1a3769`).
  - Conferido: `/`, `/privacidade`, `/sw.js` e `/api/portal/session` com 200
    nos dois; sessão anônima `{"user":null}` com `no-store`; a página servida
    diz "Versão de 13 de dezembro de 2026" e "forma cifrada no banco", sem
    "formato legível"; `pnpm test:smoke-public` ok.
  - Sem migração, segredo ou passo no banco. Retorno, se preciso: `rollback`
    para as versões anteriores acima. Pacientes que já tiverem dado ciência da
    versão nova voltariam a ver o comunicado só se a versão mudar de novo.
- O Matt também perguntou se o paciente consegue trocar o nome: hoje não
  (ver "Pendências", item 2).

#### 13/12/2026 — Mac, Claude Code: encerramento antes da pausa

- Pedido da sessão "Meu site", em nome do Matt ("tenho 20% ainda do claude...
  vai expirar meu plano hj"): `/encerrar` depois das duas sessões abaixo, sem
  publicar e sem mexer no banco.
- Esse pedido listava como pendentes três escolhas que já estavam feitas: tela
  inicial do paciente (versão **B**, publicada em 07/12), cor do Guia (versão
  **D**, publicada em 07/12) e etapa 2 da criptografia no banco (aplicada com o
  "sim" do Matt em 11/12; conversão concluída; botão retirado em 12/12). Não
  entraram como pendência.
- Resultado das duas sessões, registrado nas entradas abaixo:
  - conferência da criptografia no ar, sem problema no código (352/352, 345
    checagens), com o risco do `APP_SECRET`;
  - Guia no ar conferido com perfil de iPhone;
  - GitHub Actions em Node 24 e o roteiro de teste no iPhone.
- "Estado em 13/12" e "Pendências" agora separam o que depende do Matt, com a
  cópia do `APP_SECRET` em primeiro lugar.
- Branches `tarefa/mac-ultimos-ajustes-20261213`,
  `tarefa/mac-revisao-cripto-20261213` e `tarefa/mac-acoes-node24-20261213` já
  estão contidas na branch de trabalho. As worktrees `.claude/worktrees/criptografia`
  e `.claude/worktrees/inicio-b` ficam no Mac, sem commit fora da branch de
  trabalho; podem ser removidas em janeiro, depois de conferir `git status` em
  cada uma.
- Só documentação: nenhum teste rodado nesta entrada, nada publicado, banco
  intocado.

#### 13/12/2026 — Mac, Claude Code: conferência da criptografia depois da publicação

- Pedido da sessão "Meu site", em nome do Matt: revisar o código da etapa 2
  (`33cc908`) já no ar. Sem nenhum passo no banco do ar.
- Código conferido: cifra e leitura em revisões (inclusive as colunas
  `thought_review_*` das listas e da exportação), Meu mapa (repetição do mesmo
  envio compara o texto já decifrado), cópias do mapa (contexto com o id do
  paciente também na visão do profissional) e avisos; a migração 0009 cabe no
  pior caso (texto de 3 bytes por caractere: revisão ~6.050, aviso ~8.050 de
  8.192). Nenhum problema real encontrado.
- Testes no código do ar (`0d31369`): `pnpm lint` ok; `pnpm test` **352/352**;
  integração isolada ok (**345**, 10 migrações); `test:restore-local` ok.
- Risco que ficou maior com a cifra: o `APP_SECRET` agora é a chave dos textos.
  Trocado ou perdido, ou o Worker `registros` apagado, os textos ficam
  ilegíveis para sempre, e o Time Travel não ajuda. A cópia offline do
  `APP_SECRET` deixou de ser opcional. `docs/recuperacao-acesso-profissional.md`
  atualizado. **Para o Matt confirmar:** se guardou essa cópia quando o portal
  foi criado. Se não houver, a saída (janeiro) é uma chave própria dos
  registros, guardada por ele, com nova cifragem dentro do Worker; pede
  segredo novo e passo no banco do ar, cada um com o "sim" dele.
- Pequenos, sem urgência: o aviso de privacidade ainda diz "formato legível"
  (proposta de texto mais abaixo, só com pedido do Matt); o botão Editar ainda
  aparece num registro que não abre (o servidor recusa); o contexto da cifra do
  Meu mapa inclui a `contentVersion`, então uma versão nova do conteúdo terá de
  recifrar as respostas ao copiá-las.

#### 13/12/2026 — Mac, Claude Code: últimos ajustes antes da pausa

- Pedido do Matt: "tenho 20% ainda... use tudo".
- **GitHub Actions:** `.github/workflows/testes.yml` passou para `checkout@v7`,
  `setup-node@v7` e `pnpm/action-setup@v6`. As notas de versão foram lidas: a
  `setup-node` v5 em diante liga cache automático quando há `packageManager`, e
  ele ficou desligado (`package-manager-cache: false`) para o comportamento
  continuar igual. Rodado primeiro na branch `tarefa/mac-acoes-node24-20261213`:
  execução `49080146731`, os dois trabalhos com sucesso e sem aviso de Node 20.
  Não afeta os sites: o workflow só testa as branches de trabalho e de tarefa.
- **Roteiro de teste no iPhone:** `docs/roteiro-teste-iphone.md`, em quatro
  partes (site, Guia, Área com conta de teste, VoiceOver) e o que mandar se
  algo der errado. Item 10 do plano de revisão.
- **Diff editorial `6cb6ac0`:** comparado com o site atual; nada a integrar
  (ver "Resolvidas" em Pendências). A branch de arquivo continua preservada.
- Memória do Claude atualizada (estado de 13/12 e o aviso de versão nova do
  Guia) e copiada para o iCloud.
- **Guia no ar com perfil de iPhone** (WebKit com `devices["iPhone 15"]` e
  `devices["iPhone SE"]`, só leitura, a pedido da sessão "Meu site"): versão
  `20261212-aviso-versao` servida; axe 0 e sem rolagem lateral nos dois; barra
  de atalhos (Explorar, Exploração guiada, Comparar, Cuidados) com 57 px de
  altura, botões de 44 px e nenhuma palavra quebrada; o botão "Explorar
  emoções" fica na mesma posição antes e depois de a barra aparecer (538 px no
  SE, 466 px no 15), sem pulo. Aviso de versão nova com o service worker no
  controle: `role="status"`, cabe na tela, botões 104×44 e 44×44, axe 0 com o
  aviso aberto; "Atualizar" recarrega, o aviso some e o dado salvo no aparelho
  continua. Nenhum erro de página.

#### 13/12/2026 — Mac, Claude Code: telefones da página Brasileiros no exterior (publicada em 13/12)

- Pedido do Matt: aproveitar o último dia da assinatura ("continue logo expira
  minhas coisas"). Texto clínico dele, com a autorização permanente para
  corrigir com base; a publicação espera o "sim".
- Conferido cada telefone em página oficial, em 13/12/2026: 988lifeline.org,
  988.ca, sns24.gov.pt (808 24 24 24), portugal.gov.pt (linha 1411, em
  funcionamento desde 10/09/2025), sanidad.gob.es (024), samaritans.org
  (116 123) e since2011.net/yorisoi (0120-279-338, "aperte 2"). Fusos e
  exemplos de horário também conferem.
- Única correção: a linha para estrangeiros da Yorisoi atende das 10h às 22h
  todos os dias, mas cada idioma tem dias próprios num calendário mensal
  (`/yorisoi/n2/`); a página dizia que havia português das 10h às 22h. A frase
  também perdeu o "(gratuito. Depois...)" quebrado pela revisão de pontuação.
- Seção nova "Fontes dos contatos", no modelo da "Base técnica" de Cuidados,
  com a data da conferência.
- Testes: `pnpm exec playwright test` 231 passaram, 0 falharam, 66 pulados
  (32 s). Chromium e WebKit, 390 e 1366 px: axe 0, sem rolagem, sem erro,
  letra de 16 px na lista nova.
- Página de conferência para o Matt: https://claude.ai/artifact/GoDPYzxtZmB2iP3x5WniHE
- **Publicada em 13/12/2026** com o "Sim, pode publicar" do Matt: só
  `brasileiros-no-exterior/index.html` à `main`, como patch de 3 vias sobre
  `f2839ce` numa cópia separada; commit `e10de50`, página idêntica à testada.
  Na cópia da `main`: 199 passaram, 0 falharam, 65 pulados (29 s). Build do
  Pages `built`.
- Conferido no ar: seção nova e frase do Japão servidas, texto antigo ausente;
  Chromium e WebKit, 390 e 1366 px: axe 0, sem rolagem, sem erro; os 8 links
  oficiais da página respondem 200.
- Também conferido: o aviso de versão nova do Guia no WebKit contra o site no
  ar (320, 390 e 1366 px: axe 0, sem rolagem, cabe a 200%), o que faltava do
  registro de 12/12.
- Começo deste arquivo atualizado: "Estado em 13/12/2026" com o roteiro de
  janeiro, e "Pendências" separadas em abertas e resolvidas, sem apagar o
  histórico.

#### 12/12/2026 — Mac, Claude Code: Guia avisa quando há versão nova (publicada em 12/12)

- Pedido do Matt: um aviso discreto que só aparece quando há atualização.
  Branch `tarefa/mac-guia-aviso-versao-20261212`. Site não precisa (HTML sem
  service worker, `max-age=600`); a Área já tem "Atualizar agora". O Guia já
  busca a versão nova ao abrir (navegação pela rede, `skipWaiting` e
  `clients.claim`); o caso que faltava é a janela que ficou aberta no celular
  ou o app instalado.
- `assets/js/guide-navigation.js`: quando um service worker novo assume uma
  janela que já tinha controlador (`controllerchange`), aparece "Há uma versão
  nova do Guia." com "Atualizar" (recarrega) e × ("Fechar aviso de versão
  nova"). Na primeira visita não aparece. Ao voltar para a aba
  (`visibilitychange`), o Guia pede `registration.update()`. O rascunho é
  salvo a cada mudança pelo app compilado (`persistGuideDraft`), então
  atualizar não perde nada. Para o aviso aparecer numa publicação futura,
  basta seguir a regra de sempre e subir o `CACHE_NAME`.
- `assets/css/guide-brand.css`: pílula branca fixa no rodapé, `role="status"`,
  botões de 44 px, abaixo das janelas de emoção; no celular vira cartão em
  duas linhas; some na impressão.
- Versões: `?v=20261212-aviso-versao` e `guia-emocoes-scoped-v47`; testes de
  versão ajustados e `tests/guide-update.spec.mjs` novo (3 casos: primeira
  visita sem aviso; aviso visível, sem empilhar, atualizar mantém o
  rascunho; fechar remove sem recarregar).
- Testes: `pnpm test` 231 aprovados, 66 pulados, 0 falhas (nos três
  projetos). Aviso no Chromium e no WebKit em 320, 390 e 1366 px: 0
  violações axe, sem rolagem lateral, cabe com texto a 200%.
- Página de conferência para o Matt: https://claude.ai/artifact/P7Xvb2HPTLC8oENTNfih2T
- **Publicada em 12/12/2026, 21h30** com o "Sim, pode publicar" do Matt.
  Arquivos do Guia e testes à `main` como patch de 3 vias sobre `b8efc72`
  numa cópia separada: commit `f2839ce`; os 4 arquivos públicos e o teste
  novo idênticos aos desta branch. Build do Pages `built`.
- Testes na cópia da `main`: o Mac estava na bateria, ocioso e depois
  dormindo (`pmset -g log`), e cada rodada levou de 18 a 27 min em vez de
  ~30 s. Houve de 3 a 14 falhas por rodada, sempre por tempo esgotado e em
  testes diferentes a cada vez, e todas passaram ao repetir (`--last-failed`:
  6/6, 3/3). Os testes do aviso passaram nos três projetos na rodada com
  `--workers=2`. Na branch, com o Mac normal, tinham sido 231/231.
  Lição: com o Mac na bateria e sem uso, rodar com `caffeinate -is` e
  `--workers=2`, e não confiar em tempo esgotado como falha real sem repetir.
- Conferido no ar: `index.html` com `?v=20261212-aviso-versao`, `sw.js` com
  `guia-emocoes-scoped-v47`, JS e CSS do aviso servidos; no Chromium (320,
  390 e 1366 px) o aviso aparece, 0 violações axe, sem rolagem, cabe a 200%.
  A conferência no WebKit contra o site no ar não rodou porque o Mac entrou
  em repouso (o WebKit passou nos testes locais com os mesmos arquivos).

#### 12/12/2026 — Mac, Claude Code: Cuidados com CVV por chat e Polícia Militar 190 (publicada em 12/12)

- As duas sugestões da revisão de Cuidados, aprovadas pelo Matt depois de ver
  o texto (https://claude.ai/artifact/SMyHSxaGEKhXhcmnhef4L5). Branch
  `tarefa/mac-cuidados-cvv-190-20261212`, commit `40c87e6`.
- "O que fazer": depois de "acione ajuda imediata", entrou "Se a violência ou
  a ameaça estiver acontecendo, ligue para a Polícia Militar pelo número
  **190**."
- "Apoio emocional": depois de "24 horas por dia", entrou "Pelo site do CVV,
  também é possível conversar por chat, em horários definidos, ou por
  e-mail." com link para cvv.org.br. O chat do CVV tem horário (conferido em
  cvv.org.br/chat), por isso o texto não promete 24 horas.
- Testes: `pnpm test` na raiz 222 aprovados, 0 falhas; Cuidados no Chromium
  e no WebKit, celular e computador: 0 violações axe, sem rolagem, 0 erros.
- **Publicada em 12/12/2026** com o "Sim, pode publicar" do Matt: só
  `cuidados/index.html` à `main`, patch de 3 vias sobre `44a426a` numa cópia
  separada, commit `b8efc72`; `pnpm test` na cópia 190 aprovados, 0 falhas;
  build do Pages `built`. Conferido no ar: as duas frases e a Base técnica
  na página publicada; Chromium e WebKit, celular e computador, 0 violações
  axe, sem rolagem, 0 erros.

#### 12/12/2026 — Mac, Claude Code: base técnica na página Cuidados (publicada em 12/12)

- Pedido do Matt ("Sim, revise Cuidados"). Branch
  `tarefa/mac-fontes-cuidados-20261212`. `cuidados/index.html` estava idêntico
  entre esta branch e `origin/main`.
- Conferido: SAMU 192, CVV 188 gratuito e 24 horas, UBS, CAPS, UPA e
  pronto-socorro batem com as páginas do Ministério da Saúde e do CVV; os três
  links oficiais abrem (200). A lista de sinais de urgência e as orientações
  estão de acordo com as diretrizes. **Nenhuma frase mudou.**
- Acrescentada só uma seção nova no fim, "Base técnica": OMS (2021) LIVE LIFE
  (limitar acesso a meios), NICE NG225 (2022) sobre autolesão e Stanley e
  Brown (2012), plano de segurança (DOI conferido no Crossref). Sem ponto e
  vírgula nem travessão no texto novo.
- Sugestões que mudavam texto (CVV por chat e e-mail, 190): aprovadas e
  publicadas depois, ver o registro acima.
- Testes: `pnpm test` na raiz 222 passaram, 66 pulados, 0 falhas; Cuidados
  no Chromium e no WebKit, celular e computador: 0 violações axe, sem
  rolagem lateral, letra da lista nova 16 px, 0 erros.
- Página de conferência para o Matt: https://claude.ai/artifact/DUE5e3mfAVuu3Vb2naMhBV
- **Publicada em 12/12/2026** com o "Sim, pode publicar" do Matt. Só
  `cuidados/index.html` foi à `main`, como patch de 3 vias sobre `3fdf03e`
  numa cópia separada da `main`: commit `44a426a`. Na cópia, `pnpm test` deu
  190 aprovados, 65 pulados e 0 falhas. Build do GitHub Pages `built`.
- Conferido no ar: a seção "Base técnica" e o DOI estão na página publicada;
  Chromium e WebKit, celular e computador: 0 violações axe, sem rolagem
  lateral, 0 erros.

#### 12/12/2026 — Mac, Claude Code: fontes específicas nas 25 páginas de emoções (publicada em 12/12)

- Pedido do Matt ("Sim, revise as emoções"). Branch
  `tarefa/mac-fontes-emocoes-20261212`. Só `emocoes/*/index.html`, que estão
  idênticos entre esta branch e `origin/main`.
- Antes, as 25 páginas tinham a mesma lista "Base teórica" de 7 livros gerais.
  Cada página ganhou **uma pesquisa específica** que sustenta o que ela diz,
  em ordem alfabética na lista, com revista, volume, páginas e o link "Ler o
  artigo" pelo DOI. **Nenhuma frase do Matt mudou.** A linha da data ficou
  "Conteúdo revisado em novembro de 2026. Fontes ampliadas em dezembro de
  2026." e o `dateModified` do JSON-LD passou a 2026-12-12. Sem ponto e
  vírgula nem travessão no texto novo (intervalos de páginas com hífen).
- Fontes: alegria Fredrickson 2001; alívio Sweeny e Vohs 2012; amor Hazan e
  Shaver 1987; ansiedade Grupe e Nitschke 2013; ciúme Parrott e Smith 1993;
  culpa e vergonha Tangney, Stuewig e Mashek 2007; decepção Zeelenberg et al.
  2000; desânimo Nesse 2000; empatia Singer e Klimecki 2014; esperança Snyder
  2002; frustração Berkowitz 1989; gratidão Wood, Froh e Geraghty 2010;
  insegurança Leary e Baumeister 2000; inveja Smith e Kim 2007; mágoa Leary
  et al. 1998; medo LeDoux 2014; nojo Olatunji e Sawchuk 2005; orgulho Tracy e
  Robins 2007; raiva Averill 1983; rejeição Leary 2015; saudade Neto e Mullet
  2014; solidão Hawkley e Cacioppo 2010; surpresa Reisenzein, Horstmann e
  Schützwohl 2019; tristeza Arias et al. 2020.
- Conferência: metadados no Crossref; os 25 DOIs registrados no doi.org
  (API de handles). Ao abrir pelo navegador automático, as editoras devolvem
  403 (bloqueio de robôs), o que é esperado.
- Testes: `pnpm test` na raiz 222 passaram, 66 pulados pelos projetos
  (0 falhas); revisão local das 25 páginas no Chromium e no WebKit, celular e
  computador (100 visitas): 0 violações axe WCAG 2.2 AA, 0 rolagem lateral,
  0 erros, todos os links locais 200.
- Página de conferência para o Matt: https://claude.ai/artifact/VrRWzTKRbGyepUo9Jk4yGt
- **Publicada em 12/12/2026** com o "Sim, pode publicar" do Matt. Só as 25
  páginas foram à `main`, como patch de 3 vias sobre `b8d214d` numa cópia
  separada da `main`: commit `3fdf03e`. Na cópia, `pnpm test` deu 190
  aprovados, 65 pulados e 0 falhas, e as 25 páginas ficaram idênticas às
  testadas aqui. Build do GitHub Pages `built` para `3fdf03e`.
- Conferido no ar: as 25 páginas trazem a fonte nova, a data nova e o
  `dateModified` 2026-12-12. Revisão no ar (Chromium nas 25, WebKit em 3,
  celular e computador, 56 visitas): 0 violações axe, 0 rolagem lateral,
  0 erros, todos os links do site 200.

#### 12/12/2026 — Mac, Claude Code: fontes científicas da Leitura complementar (publicada em 12/12)

- **Publicada em 12/12/2026** com o "Sim, pode publicar" do Matt. Fonte
  `2d19524`. Só conteúdo: sem migração, sem segredo, sem banco. Página de
  conferência para o Matt: https://claude.ai/artifact/ULcwh5XNTG24AMPyfTocqU
  - `build:worker` ok; snapshot fora do repositório idêntico ao `dist` (117
    arquivos, sem links, nenhum arquivo sensível fora das 10 migrações).
    Dry-run dos dois com modos e bindings preservados, `--keep-vars`.
  - `registros` nova `2ac7414a-646b-4a03-83c4-38b47dcfe796` (anterior
    `e0a33803-a58f-48da-8ab7-053dee694277`); `area-do-paciente` nova
    `f292d2cd-d508-4b54-8249-cefe4e1a3769` (anterior
    `360d6b41-a47b-4998-ae18-008af3544076`). Legado primeiro.
  - `/`, `/privacidade`, `/api/portal/session` 200 com `no-store` e `/sw.js`
    200 nos dois; `test:smoke-public` ok; as fontes novas estão no JavaScript
    servido pelos dois endereços; painel novo mantido e botão retirado ausente.
  - Retorno, se preciso: `rollback` para as versões anteriores acima (só código
    e assets; nada de banco).

- Pedido do Matt ("Sim, revise os textos"), com a autorização permanente de
  arrumar conteúdo com base científica e referência bibliográfica. Branch
  `tarefa/mac-fontes-leitura-20261212`.
- Lidos os 30 artigos da Leitura complementar (`app/education-content.ts`).
  Os textos estão corretos e coerentes com as fontes. **Nenhuma frase mudou.**
  O ponto fraco eram as fontes: vários artigos do dia a dia citavam só o
  manual geral de TCC (Beck, 2020) ou páginas gerais da OMS, que não sustentam
  a afirmação específica do texto.
- **16 fontes novas em 14 artigos**, todas conferidas no Crossref (autores,
  ano, revista, volume e páginas), com link pelo DOI:
  - emoções, pensamentos e comportamentos: Hofmann et al. (2012), revisão de
    meta-análises da TCC;
  - pensamentos automáticos, distorções e crenças: Beck (1976), livro clássico
    (sem link);
  - evitação: Salkovskis (1991), comportamentos de segurança;
  - preocupação e ruminação: Watkins (2008), pensamento repetitivo construtivo
    e improdutivo;
  - regulação emocional: Gross (2015);
  - procrastinação: Sirois e Pychyl (2013), alívio do humor no curto prazo;
    Steel (2007), meta-análise;
  - comunicação assertiva: Speed, Goldstein e Goldfried (2018);
  - ativação comportamental: Dimidjian et al. (2006), ensaio clínico; Ekers et
    al. (2014), meta-análise;
  - sono: Harvey (2002), modelo cognitivo da insônia; Riemann et al. (2023),
    diretriz europeia da insônia;
  - raiva: Del Vecchio e O'Leary (2004), meta-análise;
  - luto: Stroebe e Schut (1999), modelo do processo dual; Stroebe, Schut e
    Boerner (2017), sobre a ideia de etapas do luto;
  - psicose: Choe, Teplin e Abram (2008), sobre ser mais vítima do que autor
    de violência.
- Fontes antigas: as 36 conferidas; 33 abrem, Beck (2020) é livro sem link, e
  as duas resoluções do CFP (que não aparecem para pacientes) ficam atrás da
  verificação "Just a moment" do Cloudflare em atosoficiais.com.br. Não
  contornada; conferir à mão quando houver tempo.
- Testes: `tests/education.test.mjs` com o mapa novo de fontes por artigo e um
  teste novo (artigo de revista abre pelo DOI e tem ano e revista). `pnpm lint`
  ok; `pnpm test` **352/352**; recursos no WebKit e no Chromium 13/13 (lista de
  fontes legível, links em nova aba); `build:worker` ok, fontes novas no build.

#### 12/12/2026 — Mac, Claude Code: revisão antes das férias (publicada em 12/12)

- **Publicada em 12/12/2026.** O Matt respondeu "continue" à pergunta "Posso
  publicar a Área com as bibliotecas corrigidas nos dois Workers?"; tomado
  como o sim deste lote. Fonte `2a04b96`. Só bibliotecas: sem migração, sem
  segredo, sem banco.
  - `pnpm install --frozen-lockfile` e `build:worker` ok; snapshot fora do
    repositório idêntico ao `dist` (117 arquivos, sem links; os 10 `.sql` são
    as migrações, como antes). Dry-run dos dois com modos e bindings
    preservados, `--keep-vars`.
  - `registros` nova `e0a33803-a58f-48da-8ab7-053dee694277` (anterior
    `a92c785e-94fe-4837-93f8-3f7de8454f1b`); `area-do-paciente` nova
    `360d6b41-a47b-4998-ae18-008af3544076` (anterior
    `609904e9-fd84-4dab-a98d-b2fb57cab26e`). Legado primeiro.
  - `/`, `/privacidade`, `/api/portal/session` 200 com `no-store` e `/sw.js`
    200 nos dois; `test:smoke-public` ok; JavaScript no ar com o painel novo e
    sem o botão retirado; entrada e privacidade da Área no ar em Chromium e
    WebKit, 390 e 1366 px: 0 violação, 0 rolagem lateral, 0 erro.
  - Retorno, se preciso: `rollback` para as versões anteriores acima (só código
    e assets; nada de banco).

- Pedido do Matt ("Sim, comece por ela"): revisão final antes da pausa de
  dezembro. Branch `tarefa/mac-revisao-ferias-20261212`.
- **Bibliotecas:** `pnpm audit` da raiz sem nenhum alerta. No portal havia 14
  (1 crítico, 3 altos, 10 moderados); agora **0**:
  - `next` e `eslint-config-next` 16.4.1 → **16.4.5** (avisos do Next sobre
    cache, imagem, cookie HttpOnly e respostas encaminhadas; o Vinext serve a
    Área, mas o pacote entra no build);
  - overrides novos, sem trocar versão major: `cross-spawn` → 7.1.1 (só
    Windows, ferramenta de lint), `terser` → 5.51.3 (build) e `ws` → 8.23.0
    (miniflare local; o override antigo `ws@8.18.0: 8.21.0` foi substituído);
  - `typescript-eslint` 8.59.3 → 8.75.0 dentro da faixa que o
    `eslint-config-next` aceita, o que leva o `minimatch` da linha 10.2.5
    para 11.0.12 (só lint);
  - `tests/dependency-security.test.mjs` com os pisos novos (Next 16.4.5,
    `@next/*`, cross-spawn, ws, terser e um teste do `minimatch`: linha 3.x
    livre, linha ≥7 no mínimo 11.0.8).
- **Páginas públicas no ar** (só leitura, sem login): 96 visitas em Chromium e
  WebKit, 390 e 1366 px, cobrindo site, cuidados, privacidade, brasileiros no
  exterior, as 25 emoções, guia, Guia de Emoções, página 404 e a entrada e a
  privacidade da Área. Resultado: 0 violação de acessibilidade (WCAG 2.2 AA
  pelo axe), 0 rolagem lateral, 0 erro no console, 0 recurso quebrado. A 404
  inventada respondeu 404 com a página própria. 44 links únicos: todos ok,
  exceto o LinkedIn, que devolve 999 a qualquer verificação automática. A capa
  do Guia na página inicial aparece vazia só em captura de página inteira
  (`loading="lazy"`); rolando até ela, carrega nos dois navegadores.
- **Plano gratuito:** sem consulta remota. Pelas contagens de 11/12 (centenas
  de linhas), o D1 está muito abaixo do limite gratuito.
- **Testes com as bibliotecas novas:** `pnpm lint` ok; `pnpm test` **351/351**;
  integração isolada ok (**345** verificações, 10 migrações, relogin
  preservado); `test:restore-local` ok (15 tabelas); `build:worker` ok. Telas
  no WebKit e no Chromium, todas sem falha: histórico profissional 38, versão
  da visualização 4, conta 28, avisos 40, registros 73, início 25, mapa 38,
  recursos 13; entrada 3.

#### 12/12/2026 — Mac, Claude Code: preferências no repositório e cópia privada

- Pedido do Matt, antes da pausa de dezembro: deixar tudo salvo caso perca o Mac.
- Novo `docs/preferencias-do-mateus.md` (público, só jeito de trabalhar, sem
  dado pessoal ou clínico), citado no passo 1 de `AGENTS.md`. Vale para
  qualquer IA.
- Conferido: todas as branches locais do Mac já estão contidas em
  `origin/trabalho/continuidade-mac-windows`; nenhum código existe só no Mac.
- Cópia privada (fora do repositório) no iCloud Drive do Matt, pasta
  "Backup do Claude (sites)": memória do Claude, notas das sessões (inclui o
  ponto de retorno do D1 de 12/12) e os mods do app, com um `LEIA-ME.md` de
  como retomar com o Claude ou outra IA. Sem dado de paciente, senha ou chave.
  As conversas completas ficaram só no Mac.

#### 12/12/2026 — Mac, Claude Code: retirada da conversão única (publicada em 12/12)

- **Publicada em 12/12/2026** com o "Sim, pode publicar" do Matt. Fonte
  `4cd8126`. Só código: sem migração, sem segredo, sem banco.
  - Snapshot fora do repositório idêntico ao `dist` (117 arquivos, sem links;
    os 10 `.sql` são as migrações em `dist/.openai/drizzle`, como antes);
    nenhum arquivo do build com a rota ou o botão. Dry-run dos dois com modos e
    bindings preservados (`local` / `proxy`, `LEGACY_PORTAL=registros`, mesmo
    D1), `--keep-vars`.
  - `registros` nova `a92c785e-94fe-4837-93f8-3f7de8454f1b` (anterior
    `c2955582-16d2-446a-b33a-086ba65af857`); `area-do-paciente` nova
    `609904e9-fd84-4dab-a98d-b2fb57cab26e` (anterior
    `19dd2309-5bcf-468c-8c6c-ca201e877aa3`). Legado primeiro.
  - `/`, `/privacidade`, `/api/portal/session` 200 com `no-store` e `/sw.js`
    200 nos dois; `test:smoke-public` ok; `POST` sem login na rota retirada
    responde 404 nos dois; o JavaScript no ar não tem mais o botão e mantém o
    painel novo.
  - Retorno, se preciso: `rollback` para as versões anteriores acima (só código
    e assets; nada de banco). Voltar traria o botão de volta, sem efeito
    prático: não há mais texto antigo para converter.

- Pedido do Matt: "Sim, pode tirar" o botão "Proteger textos antigos", que já
  tinha cumprido a função (conversão em 11/12, faltam 0 em todas as tabelas).
  Branch `tarefa/mac-remove-conversao-20261212`.
- Retirados, conforme "Como desligar ou remover depois de usada": a rota
  `POST /professional/maintenance/record-encryption` em
  `app/api/portal/[...segments]/route.ts`, `lib/record-conversion.ts`,
  `app/ProfessionalRecordEncryption.tsx` e a linha que o mostrava em
  `PortalApp.tsx`.
- Ficaram (continuam necessários): a migração 0009, a cifra e a leitura dos
  textos (`lib/record-crypto.ts`), a leitura de texto antigo legível e o aviso
  de item que não abre.
- Testes: `tests/record-encryption-stage2.test.mjs` ficou com a 0009, os
  contextos distintos e as telas (agora também confere que botão, rota e os
  dois arquivos não existem mais); o bloco "conversão única" de
  `tests/portal.integration.mjs` virou uma checagem de que a rota responde 404
  à conta profissional.
- Resultados: `pnpm lint` ok; `pnpm test` **350/350** (saíram os 4 testes da
  conversão); integração isolada ok (**345** verificações, 10 migrações,
  relogin preservado); `test:restore-local` ok (15 tabelas); `build:worker` ok,
  e nenhum arquivo do build tem a rota ou o botão. Telas no WebKit e no
  Chromium, todas sem falha: histórico profissional 38, versão da
  visualização 4, conta 28, avisos 40, registros 73, início 25.

#### 11/12/2026 — Mac, Claude Code: layout profissional limpo e organizado (publicado em 12/12)

- **Publicado em 12/12/2026 (12:06–12:07 UTC)** com o "Sim, pode publicar" do
  Matt. Fonte `d0afa13`. Só interface: sem migração, sem segredo, sem banco.
  - Snapshot fora do repositório idêntico ao `dist` (117 arquivos, sem links;
    os 10 `.sql` são as migrações em `dist/.openai/drizzle`, como antes).
    Dry-run dos dois com modos e bindings preservados (`local` / `proxy`,
    `LEGACY_PORTAL=registros`, mesmo D1), `--keep-vars`.
  - `registros` nova `c2955582-16d2-446a-b33a-086ba65af857` (anterior
    `1a658886-cbff-499a-b727-aeb177fc1cfc`); `area-do-paciente` nova
    `19dd2309-5bcf-468c-8c6c-ca201e877aa3` (anterior
    `db1b5271-2a18-4755-a1b4-555d960f1457`). Legado primeiro.
  - `/`, `/privacidade`, `/api/portal/session` 200 com `no-store` e `/sw.js`
    200 nos dois; `test:smoke-public` ok; o CSS no ar (`PortalApp.CxlxiaeY.css`)
    é o da montagem e tem as regras novas.
  - Retorno, se preciso: `rollback` para as versões anteriores acima (só código
    e assets; nada de banco).
  - 12/12: o Matt abriu o painel novo com o próprio login e respondeu "Está
    tudo certo".

- Pedido do Matt: arrumar o layout profissional, que "ficou para trás", "clean
  igual do paciente" e "bem organizado", revisando tudo antes. Branch
  `tarefa/mac-layout-profissional-20261211`.
- Revisão das quatro áreas (conteúdos, paciente aberto, acessos, convites),
  no computador e no celular, com API simulada. Problemas: faixa escura alta
  em toda área; abas com outro estilo das do paciente; no celular o primeiro
  paciente só aparecia depois de quase duas telas; três frases repetindo a
  mesma ideia; "+" solto acima do título nos itens do paciente; "O que acontece
  ao revogar?" sempre aberto; ação principal preta (no paciente é dourada).
- Feito (apresentação; nenhuma regra, rota ou dado mudou):
  - `app/professional-layout.css` (novo, importado em `ProfessionalDashboard.tsx`);
  - abas antes do "Olá", no estilo das do paciente (bege, ativa em dourado-escuro);
  - "Olá, Mateus." num cartão branco, sem a etiqueta "ACESSO PROFISSIONAL";
    "MFA ativo" virou "Autenticador ativo"; "Ocultar dados na tela" fica no cartão;
  - etiquetas em maiúsculas acima dos títulos removidas ("USO DO PORTAL",
    "CONTROLE DE ACESSO", "ACESSO POR CONVITE", "CONTEÚDOS COMPARTILHADOS",
    "NOVO ACESSO"); as dos diálogos e do modo privacidade ficaram;
  - "Atividade por paciente": uma frase só ("Dos registros privados, nenhum
    conteúdo ou data é exibido."); saiu o parágrafo "A soma considera…";
  - cartões de paciente em ordem fixa (nome, números, não vistos, data e botão),
    em duas colunas no computador; no celular, números lado a lado e totais em
    linhas curtas;
  - itens compartilhados: "+" ao lado do título também no celular;
  - "O que acontece ao revogar?" virou um item que abre com um toque (texto igual);
  - ação principal em dourado-escuro; "Segurança e conta" como a linha com "+"
    do "Conta e privacidade" do paciente.
- Resultado com os dados de teste (altura da página inteira): início 40% mais
  curto no computador (4658 → 2756 px) e 19% no celular (7922 → 6351 px);
  paciente aberto 8% e 17%; acessos no celular 5%.
- Segunda rodada, 12/12 (o Matt achou "os blocos muito grandes" e "muito feio";
  pediu técnica e capricho), também só apresentação:
  - listas numa folha branca só, com linhas finas: pacientes, acessos e convites;
  - no computador (a partir de 1180 px), pacientes em tabela: nomes das colunas
    uma vez só no topo (`patient-summary-columns`, `aria-hidden`), números em
    colunas, "● 4 não vistos" em dourado e "✓ Tudo visto" em verde (o mesmo
    check do paciente); cada linha mantém os rótulos para leitor de tela
    (`dt` e "Último compartilhamento:" escondidos só visualmente);
  - a linha inteira abre o paciente (o botão "Abrir conteúdos" cobre a linha,
    com o mesmo nome acessível); no celular vira uma setinha ›;
  - abas com nome curto no celular ("Conteúdos", "Acessos"), nome completo para
    leitor de tela; contagem "—" das abas não abertas escondida só visualmente;
  - "Atualizar" virou ação de texto com ↻ (ícone decorativo), como no
    "Resumo dos registros" do paciente;
  - itens do paciente: "Não visto"/"Visto" sem etiqueta em maiúsculas (ponto
    dourado / check verde); "+" em círculo bege; filtro Todos/Não vistos/Vistos
    no formato das abas; borda dourada dos não vistos preservada ao passar o mouse;
  - acessos: botões neutros em bege, só "Revogar acesso" com contorno vermelho;
  - convites: sem sombra; "Histórico de convites" como a linha com "+";
  - sublinhado de passar o mouse só em aparelhos com mouse (`hover: hover`).
  - botões e itens da área profissional sem transição (`transition: none`, como
    no paciente). Motivo: com "menos movimento", o navegador fazia uma transição
    de 0,01 ms na opacidade quando "Concluir visualização" voltava a ficar ativo;
    no dourado, o axe media esse quadro com contraste 2,98 (no preto antigo
    passava). Achado pelo `professional-history-ui` no Chromium.
  - `tests/professional-history-ui.test.mjs`: a paleta esperada do filtro
    Todos/Não vistos/Vistos passou a ser a das abas (ativo dourado-escuro
    `rgb(121, 90, 35)` com texto `#fffdfa`; inativo em tinta). O teste de
    contraste nos estados normal, passar o mouse e foco continua igual.
  - `unreadShortLabel` (novo, só na lista): "4 não vistos" / "Tudo visto".
  - Altura da página inteira com os dados de teste, contra o original: início
    57% mais curto no computador (4658 → 1980 px) e 49% no celular
    (7922 → 4016 px); paciente aberto 29% e 30%; acessos 26% e 35%;
    convites 25% e 24%.
  - Verificação automática de acessibilidade (axe, WCAG 2.2 AA) e rolagem
    lateral em 320, 390, 768, 1024, 1280 e 1366 px, em todas as telas: nenhuma
    falha.
- Antes/depois para o Matt: https://claude.ai/artifact/Vbjqpn3pwY8j9riSLjQ7rG
- `tests/manual-professional-visual-review.mjs` está desatualizado (trava em
  `waitForFunction` antes de qualquer mudança desta sessão); as capturas foram
  feitas com um roteiro só de fotos, fora do repositório.

#### 11/12/2026 — Mac, Claude Code: criptografia, etapa 2 (publicada no mesmo dia)

- **Publicada em 11/12/2026 (noite; 00:42–00:55 UTC de 12/12)**, com o "Sim,
  pode fazer" do Matt e depois "pode aceitar tudo". Fonte `3a5780e`.
  1. Bookmark do Time Travel anotado às 00:42:16 UTC (guardado fora do
     repositório, na pasta de notas da sessão).
  2. Migração 0009 aplicada (28 comandos). Antes e depois, iguais: 105
     registros, 2 revisões, 453 campos do mapa, 1 cópia, 7 avisos; soma das
     datas de `entries.updated_at` e das revisões idêntica; 3 gatilhos e 5
     índices recriados; nenhuma tabela `_new` sobrando.
  3. Snapshot igual ao `dist`, sem links (os 10 `.sql` são as migrações dentro
     de `dist/.openai/drizzle`, já presentes em publicações anteriores);
     dry-run dos dois com bindings e modos preservados (`local` / `proxy`,
     `LEGACY_PORTAL=registros`, mesmo D1). `registros` nova
     `1a658886-cbff-499a-b727-aeb177fc1cfc` (anterior `73b31eb0-1e64-4948-b9c6-68133a0500cb`);
     `area-do-paciente` nova `db1b5271-2a18-4755-a1b4-555d960f1457` (anterior
     `7bbcbb3d-aec1-4569-a895-a787cc2128e7`). `/`, `/privacidade`, `/sw.js` e
     sessão anônima 200 nos dois, `no-store`; rota de conversão sem login 401;
     `test:smoke-public` ok.
  4. Conversão pelo botão, digitada pelo Matt. As duas primeiras tentativas não
     chegaram ao servidor (o aparelho ainda mostrava a versão antiga; resolveu
     fechando e reabrindo). 1ª chamada: 104 registros, 2 revisões, 400 campos
     do mapa, 1 cópia, 7 avisos; 2ª: 43 campos do mapa; faltam 0. Duas linhas
     `convert_legacy_records` no `access_logs`. `wrangler tail` sem erro.
  5. Conferência só com contagens: nada sem prefixo em nenhuma das cinco
     tabelas; datas dos registros antigos e das revisões idênticas às de antes
     (ordem e "atualizado em" preservados). Não conferido: o Matt abrir na tela
     um registro, uma revisão, o Meu mapa e um aviso.
- **Retorno agora**: ver "Retorno de código depois da etapa 2" abaixo; depois da
  conversão vale para todos os itens. Preferir corrigir para frente.
- **Rota e botão de conversão retirados em 12/12/2026** (ver a entrada
  "retirada da conversão única" acima).

- Pedido do Matt (repassado pela sessão da proposta visual): etapa 2 da
  prioridade 2 de `docs/plano-revisao-2026-11.md`, **sem nenhum passo remoto**.
  Branch `tarefa/mac-criptografia-registros-20261211`, worktree própria. O D1
  remoto não foi consultado.
- **Migração `drizzle/0009_record_cipher_limits.sql`** (não aplicada no remoto):
  reconstrói `entry_thought_reviews`, `patient_notices`,
  `patient_map_draft_fields` e `patient_map_shares` só para alargar os CHECK,
  porque a cifra é até ~4 vezes maior que o texto. Novos limites do banco:
  revisão 8.192 por campo (pensamento escolhido de 1 a 8.192); aviso título
  1–1.024 e corpo 1–8.192 (apagado continua `''`); campo do mapa 8.192; cópia
  2–131.072. Os limites de quem digita não mudaram e continuam no servidor
  (1.500, 100/2.000, 4.096 bytes, 65.536 bytes). Ordem: cria a tabela nova,
  copia, apaga a antiga, renomeia, recria índices; os três gatilhos de `0006`
  só voltam depois da cópia e ficam idênticos (comparados no teste). Nenhuma
  outra tabela aponta para estas quatro. `db/schema.ts` e
  `drizzle/meta/0009_snapshot.json` acompanham; `drizzle-kit generate` diz
  "No schema changes".
- **Cifra nas quatro tabelas**, mesmo formato `enc:v1:` e mesma chave da etapa 1,
  cada valor preso à linha e ao campo (`entry_thought_reviews:<registro>:<campo>`,
  `patient_map_draft_fields:<paciente>:<versão>:<tipo>:<campo>`,
  `patient_map_shares:<paciente>:<mapa>`, `patient_notices:<aviso>:<campo>`).
  Leitura dos dois formatos em todas as telas: listas do paciente e do
  profissional, Meu mapa, cópias vistas pelo profissional, avisos dos dois lados
  e exportação. Comparações de repetição (mesmo envio, mesmo campo do mapa)
  usam o texto já decifrado.
- **Falha por item**: revisão que não abre vira aviso ("Esta revisão não pôde ser
  aberta... Ela não foi apagada") e a edição é recusada (409); campo do mapa que
  não abre some da tela e a gravação nele é recusada (409); cópia que não abre
  aparece sem respostas (`content_unavailable`); aviso que não abre mostra
  "Aviso que não pôde ser aberto". Nada disso derruba a lista. Sem texto, cifra
  ou chave em log.
- **Conversão do que já existe** (`lib/record-conversion.ts`), pela rota
  `POST /api/portal/professional/maintenance/record-encryption`: só conta
  profissional, CSRF, limite de reautenticação e **código novo do
  autenticador** no corpo (`{"totp": "123456"}`). Roda no Worker legado
  (`registros`), o único com o `APP_SECRET`; nenhum texto nem segredo sai dele.
  Antes de mexer, confere pelo texto do esquema se a 0009 foi aplicada (se não,
  409 e nada muda). Lotes de 25, até 400 linhas por tabela por chamada, só
  valores sem o prefixo, cada linha com compare-and-set (se o paciente mudou a
  linha no meio, ela fica para a próxima chamada). Não muda `updated_at`,
  `revision`, `generation`, `shared_at` nem `read_at`. Nas revisões, o gatilho
  `AFTER UPDATE` de `0006` adiantaria `entries.updated_at` quando há
  visualização mais nova; a conversão devolve a data lida na mesma transação
  (`changes() = 1`) e só regrava se `entries.updated_at` não mudou desde a
  leitura. Resposta e log do Worker: só contagens
  (`converted`, `remaining`, `done`); auditoria `convert_legacy_records` sem
  identificador de paciente. Idempotente: a segunda chamada converte 0.
- **Como desligar ou remover depois de usada**: quando `remaining` estiver todo
  em zero, uma publicação seguinte apaga o bloco da rota em
  `app/api/portal/[...segments]/route.ts`, `lib/record-conversion.ts`, o
  arquivo `tests/record-encryption-stage2.test.mjs` (só a parte da conversão) e
  o bloco "conversão única" de `tests/portal.integration.mjs`, mais o botão
  `app/ProfessionalRecordEncryption.tsx` e a linha que o mostra em `PortalApp.tsx`. Até lá ela é
  inofensiva: exige o código do autenticador e não faz nada se não houver texto
  antigo.
- Testes, todos com dados sintéticos:
  - novo `tests/record-encryption-stage2.test.mjs` (6): 0009 reconstrói sem
    perder linhas, gatilhos iguais, índices recriados, CHECK novo valendo
    (cifra de 1.500 caracteres acentuados cabe; acima de 8.192 não) e gatilho
    funcionando depois; conversão recusa banco sem 0009; conversão cifra tudo,
    nada legível sobra, datas/revisões/gerações iguais, data do registro não
    adiantada pelo gatilho (o teste falha se a proteção for tirada; conferido),
    segunda rodada converte 0, nada em log; linha alterada no meio não é
    sobrescrita (cópia do mapa e revisão); contextos distintos;
  - `tests/patient-notices.test.mjs`: +1 (aviso gravado cifrado, antigo legível,
    aviso quebrado não derruba a lista, exportação sem cifra, repetição do mesmo
    envio idempotente, auditoria sem texto, apagar deixa `''`); limites do
    CHECK ajustados aos novos valores e o "banco antigo" do teste agora para
    antes da 0008;
  - integração: revisão, campo do mapa e cópia gravados com `enc:v1:` e sem o
    texto; revisão, campo e cópia antigos legíveis aparecem iguais; cifra
    quebrada em cada um vira aviso sem derrubar a tela e sem sobrescrita;
    exportação sem `enc:v1:`; rota de conversão (paciente 403, sem CSRF 403,
    código errado 400 sem mudar nada, código certo converte sem mudar a data,
    texto volta igual na lista, auditoria sem texto, segunda rodada 0);
  - `scripts/rehearse-local-restore.mjs`: aplica a 0009 sobre dados sintéticos e
    confere as quatro tabelas, `entries`, os três gatilhos e as chaves
    estrangeiras;
  - quatro testes que leem o código-fonte ajustados às assinaturas novas
    (`APP_SECRET` passado adiante) e à contagem de 10 migrações.
- Resultados: `pnpm lint` ok; `pnpm test` **351/351**; integração isolada ok
  (**345** verificações, **10** migrações, restart e relogin preservados);
  `test:restore-local` ok (15 tabelas); `build:worker` ok, sem `.dev.vars`, a
  rota nova está no bundle.
- Telas (mesmo dia, a pedido do Matt, "vai fazendo o que precisar"): registro
  que não abre fica sem o botão Editar e sem o editor de revisão; revisão que
  não abre aparece só para leitura; cópia do mapa que não abre mostra, para o
  profissional, que não pôde ser aberta e não foi apagada; na conta
  profissional, o botão "Proteger textos antigos" (`app/ProfessionalRecordEncryption.tsx`),
  com campo de código do autenticador, mostra só contagens. Sai junto com a
  rota quando não faltar nada. Teste de código-fonte novo em
  `tests/record-encryption-stage2.test.mjs`.
- Validação depois das telas: `pnpm lint` ok; `pnpm test` **352/352**;
  integração isolada ok (**345**, 10 migrações); `test:restore-local` ok (15
  tabelas); `build:worker` ok, sem `.dev.vars`. Telas com API simulada, WebKit
  e Chromium, todas sem falha: conta 28, registros 73, histórico profissional
  38, Meu mapa 38, avisos 40 (em cada motor).
- Não rodado: iPhone. O botão novo da conta profissional não foi visto em
  captura de tela (as telas automáticas cobrem a conta do paciente).
- **Pausa:** a assinatura do Claude do Matt acaba em 13/12/2026 e só volta em
  janeiro. Ele pediu para usar tudo até lá; por isso a etapa 2 foi publicada no
  mesmo dia (ver o topo deste registro).
- **Ordem obrigatória no ar: migração 0009 antes do código.** O código novo
  grava cifra maior que os CHECK antigos (ex.: um título de aviso de 60
  caracteres vira ~130); sem a 0009, essas gravações falhariam. O código
  publicado hoje (etapa 1) funciona igual com os CHECK maiores.
- **Retorno de código depois da etapa 2**: voltar para a etapa 1
  (`registros` `73b31eb0-…`, `area-do-paciente` `7bbcbb3d-…`) deixaria ilegível,
  até a versão nova voltar: revisões e avisos gravados cifrados aparecem como
  texto embaralhado; o Meu mapa do paciente que tiver campo cifrado **dá erro ao
  abrir** (a versão antiga tenta ler o campo como JSON), e a exportação desse
  paciente e a lista de cópias do mapa vista pelo profissional também dão erro.
  Depois da conversão isso vale para todos. Nada se perde: a versão nova lê
  tudo de volta. Restauração de banco nunca é automática.
- **Passos remotos, em ordem, cada um com o "sim" do Matt** (todos feitos em 11/12; ver o topo):
  1. *Anotar o bookmark do Time Travel* (só leitura):
     `pnpm exec wrangler d1 time-travel info psico-mateus-registros -c wrangler.legacy.jsonc`.
     Guardar o bookmark e a hora fora do repositório. É último recurso manual:
     restaurar volta o banco inteiro e apaga tudo o que foi gravado depois.
     Nada a desfazer.
  2. *Migração 0009 no D1 remoto*: primeiro
     `pnpm exec wrangler d1 migrations list psico-mateus-registros --remote -c wrangler.legacy.jsonc`
     (deve mostrar só a 0009 pendente); depois
     `pnpm exec wrangler d1 migrations apply psico-mateus-registros --remote -c wrangler.legacy.jsonc`.
     Só alarga limites; o código no ar continua funcionando igual. Conferência
     opcional, só contagens: `SELECT COUNT(*)` das quatro tabelas antes e depois.
     Desfazer: não é preciso (a etapa 1 funciona com os limites maiores). Se a
     aplicação falhar no meio, parar, conferir `migrations list` e as contagens;
     o bookmark do passo 1 é o último recurso, manual.
  3. *Publicar o código* (seção 9: versões atuais dos dois, snapshot fora do
     checkout, dry-run dos dois, legado primeiro). A partir daqui revisões,
     mapa e avisos novos são gravados cifrados. Desfazer: voltar às versões
     anteriores, com o efeito descrito em "Retorno de código" acima.
  4. *Rodar a conversão*: o Matt, logado como profissional na Área, abre a
     conta e usa "Proteger textos antigos" (seção "Manutenção de uso único"),
     digitando ele mesmo o código do autenticador. A tela diz quantos itens
     foram protegidos e quantos faltam; repetir com código novo até dizer que
     não falta nenhum. Desfazer: não há volta automática; o texto continua o mesmo,
     só que cifrado, e qualquer versão a partir desta o lê.
  5. *Conferir*: uma chamada a mais deve converter 0; `test:smoke-public`; o
     Matt abre um registro, uma revisão, o Meu mapa e um aviso de conta de teste.
  6. *Remover a rota de conversão* numa publicação seguinte (ver acima).
  7. *Aviso de privacidade*: só se o Matt pedir (proposta abaixo).
- **Aviso de privacidade — proposta, NÃO aplicada.** `app/privacidade/page.tsx`
  (o parágrafo de "Onde os dados ficam", hoje "Os textos ... ficam guardados em
  formato legível no banco de dados", e a versão no topo) segue igual. Proposta
  para depois da conversão:
  > Os textos dos registros, das revisões, do "Meu mapa" e dos avisos ficam
  > guardados de forma cifrada no banco de dados: quem tivesse uma cópia do banco
  > não conseguiria lê-los. A chave fica no mesmo serviço de nuvem, então essa
  > proteção não vale contra quem administra a conta do sistema. No uso normal,
  > Mateus só vê o que você compartilha, como descrito acima. Como administrador
  > técnico do sistema, porém, ele tem meios de acessar os dados para
  > manutenção. Ele se compromete a não usar esse acesso para ler conteúdo que
  > você não compartilhou.

  O que muda se a data e a versão forem trocadas: `PRIVACY_VERSION` em
  `lib/portal.ts` (hoje `2026-11-14`) e a linha "Versão de 14 de novembro de
  2026" da página mudam juntas. Cada paciente cujo `users.privacy_version` for
  diferente passa a ver, ao entrar, o aviso de que a privacidade mudou
  (`privacyNoticePending`), e a ciência atualiza o campo. Sem trocar a versão, o
  texto muda para quem lê a página, mas quem aceitou antes não é avisado. Como a
  mudança só aumenta a proteção, as duas formas são defensáveis; decisão do Matt.
- **Não publicado e sem passo remoto.**

#### 11/12/2026 — Mac, Claude Code: criptografia dos registros, etapa 1 (não publicada)

- Pedido do Matt (repassado pela sessão da proposta visual): etapa 1 da
  prioridade 2 de `docs/plano-revisao-2026-11.md`. Branch
  `tarefa/mac-criptografia-registros-20261211`, em worktree própria.
- `lib/record-crypto.ts`: AES-GCM, formato `enc:v1:` + IV + `.` + cifra
  (base64url). Chave derivada do `APP_SECRET` existente com rótulo próprio
  (`portal-records:v1:`), diferente da usada no segredo do autenticador. Cada
  valor fica preso ao registro e ao campo: uma cifra copiada para outro registro
  não abre. Sem segredo novo e sem mudança no Cloudflare.
- Gravação cifrada (POST e PATCH de `/entries`): título, aconteceu, corpo,
  pensamentos, vontade, emoção e mensagem. Campo vazio continua vazio.
  Intensidade, datas e compartilhamento continuam legíveis.
- Leitura dos dois formatos: lista do paciente, as duas listas do profissional
  e a exportação. Texto sem o prefixo é registro antigo e passa direto. Nada do
  que já está no banco foi convertido.
- Registro que não abre vira um aviso só naquele item ("Registro que não pôde
  ser aberto... Ele não foi apagado"), sem derrubar a lista. A edição dele é
  recusada (409), para não apagar o original. Nada vai para log: nem texto, nem
  cifra, nem chave.
- `entries` não tem CHECK de tamanho (`drizzle/0000`, `db/runtime.ts` e as
  migrações seguintes conferidas): não precisou de migração. Revisões, Meu mapa,
  cópias do mapa e avisos têm CHECK e ficaram para a etapa 2 (plano em
  `docs/plano-revisao-2026-11.md`).
- **Atenção permanente:** se o `APP_SECRET` de produção for trocado ou perdido,
  os registros cifrados ficam ilegíveis. Nenhum procedimento do projeto prevê
  trocá-lo; `docs/recuperacao-acesso-profissional.md` já manda não trocar e
  guardar uma cópia offline segura. Isso agora vale também para os registros.
- Busca e filtros do histórico rodam no aparelho, depois de decifrar; não há
  `LIKE` nem `length()` sobre esses campos no servidor.
- Testes, primeiro falhando: `tests/record-crypto.test.mjs` (8: ida e volta,
  prefixo, IV novo, texto antigo, adulteração/contexto/segredo, acentos e
  emoji, chave diferente da do autenticador, aviso por item). Integração:
  linha gravada com `enc:v1:` e sem o texto, registro antigo legível na lista e
  na exportação, edição de antigo passa a cifrar, registro corrompido com aviso
  e protegido contra sobrescrita, auditoria sem texto. Dois testes que leem o
  código-fonte foram ajustados às funções novas, sem mudar o que conferem.
- Resultados: `pnpm lint` ok; `pnpm test` **344/344**; integração isolada ok
  (**327** verificações, 9 migrações, restart e relogin preservados);
  `test:restore-local` ok (15 tabelas); `build:worker` ok, sem `.dev.vars`.
- Não rodado: as telas `PORTAL_*_UI_*` em Chromium e WebKit (usam API simulada
  e nenhuma tela mudou) e o iPhone. A tela ainda mostra o botão Editar no
  registro que não abre; o servidor recusa a gravação.
- **Não publicado.** Publicar exige o "sim" do Matt e segue a seção 9 (legado
  primeiro). Depois de publicado, a mudança não tem volta simples: um retorno
  de código para a versão anterior deixaria os registros gravados com `enc:v1:`
  aparecendo como texto embaralhado até a versão nova voltar. Nada se perde.
- **Publicado em 11/12/2026** com o aceite do Matt ("Aceito, publica"), pela
  sessão da proposta visual, a partir de `da1855e`:
  - antes: conferência do código (todas as leituras de texto de `entries` passam
    por `decryptEntryRows`: lista do paciente, duas listas do profissional e
    exportação; as outras consultas só contam ou checam acesso); `pnpm lint` ok,
    `pnpm test` 344/344 e integração isolada ok (327) rodados de novo;
  - versões anteriores: `registros` `6fd3721e-e070-4517-85fd-d14268789d75`,
    `area-do-paciente` `f16e395e-59e0-4c63-824f-433bba7492a0`;
  - `build:worker` ok (a rotina com `portal-records:v1:` está no bundle);
    snapshot fora do checkout igual ao `dist`, 0 links, 0 arquivos proibidos;
    ensaios dos dois ok (D1 `psico-mateus-registros`, modos `local`/`proxy`,
    `LEGACY_PORTAL` = `registros`);
  - legado primeiro: `registros` nova `73b31eb0-1e64-4948-b9c6-68133a0500cb`;
    depois `area-do-paciente` nova `7bbcbb3d-aec1-4569-a895-a787cc2128e7`;
  - nos dois: `/`, `/privacidade`, `/sw.js` e `/api/portal/session` 200, sessão
    anônima `{"user":null}` com `no-store`; `test:smoke-public` ok;
  - sem migração, segredo ou mudança no banco. Não foi gravado registro de teste
    em produção (exigiria conta real): a cifra no ar só aparece quando um
    paciente salvar ou editar um registro.
  - Retorno de código, se preciso: voltar às versões anteriores acima deixa os
    registros gravados com `enc:v1:` aparecendo como texto embaralhado até a
    versão nova voltar. Nada se perde.
- **Conferido no ar em 11/12/2026**, com a aprovação do Matt ("Pode rodar"):
  pela sessão da proposta visual, uma única consulta só de leitura no D1 remoto
  (`psico-mateus-registros`, `--config wrangler.legacy.jsonc`). Ela devolveu só
  contagens, sem texto e sem IDs, comparadas com a publicação
  (2026-12-11T20:28:49Z):
  - registros criados depois: 1, e todos cifrados (título começando por
    `enc:v1:`). É o registro que o Matt fez com a conta de teste dele;
  - registros antigos alterados depois: 0.

  Conclusão: no ar, a gravação cifra. Nenhuma outra consulta remota foi feita.

#### 11/12/2026 — Mac, Claude Code: página inicial mais enxuta

- Pedido do Matt: enxugar a página inicial (item 8 das pendências, "repetição
  Guia/Área"). A seção "Materiais de apoio" explicava o mesmo três vezes.
- `index.html`:
  - título "Dois recursos, com funções e acessos diferentes" virou "Guia de
    Emoções e Área do paciente"; saíram o parágrafo abaixo dele e o seletor
    `.resource-chooser` (o topo da página já leva a `#guia` e `#espaco`);
  - Guia: "O acesso é livre..." e "Neste recurso: o rascunho..." viraram uma
    frase só; selo "Aberto a qualquer pessoa · sem conta";
  - Área: o parágrafo ficou só com convite e uso; a privacidade fica nos três
    itens ao lado, agora na primeira pessoa ("Eu não vejo...", "Leitura
    privada: Eu não fico sabendo o que você lê ou pesquisa nos materiais.");
    selo "Só para pacientes atuais · com convite".
  - `styles.css` não mudou (as regras do seletor ficaram sem uso; tirar quando
    houver outra mudança no CSS, para não trocar o `?v=` só por isso).
- Seção: 3.747 → 2.660 px no celular (390) e 2.692 → 1.939 px no computador.
- Testes: `pnpm test` 222 passaram, 0 falharam, 66 pulados; `site-flows`
  atualizado. axe 0 em WebKit e Chromium, 390 e 1366; âncoras `#guia` e
  `#espaco` existem; 0 rolagem lateral; 0 erro.
- Ainda não publicado: aguarda o aceite do Matt.
- Revisão pedida pelo Matt ("revise tudo"), antes de publicar:
  - Página inicial: tinha sumido "sem dar dados pessoais" do Guia; voltou
    ("Você não precisa ser meu paciente, criar conta nem dar dados pessoais.").
    Links do topo levam a `#guia` e `#espaco`; ordem do teclado certa no
    Chromium (o WebKit pula links no Tab por padrão); PDF responde 200.
  - Guia (com famílias): em WebKit e Chromium, 390 px, os cinco filtros, o
    atalho "Corpo", a busca, quatro detalhes, "Usar na exploração guiada" e a
    exploração até o resumo funcionam, com 0 erro. O mesmo fluxo foi comparado
    com a versão de antes de hoje (`3e140dc`): igual.
  - Área, telas com API simulada (WebKit): recursos 13/13 e mapa 38/38. Achado:
    em Recursos, o selo "Para consultar quando precisar" e a frase "textos para
    consultar quando quiser" (troca de hoje) se repetiam. A frase virou
    "Ferramentas para o dia a dia e textos sobre temas da terapia."
    (`app/PatientResources.tsx`). Precisa de nova publicação da Área.
  - Mapa: duas perguntas tinham travessão. Com a autorização do Matt ("pode
    arrumar o conteúdo que precisar"), viraram "O que realmente recupera você?
    E o que parece descanso, mas não ajuda?" e "Que tipo de estrutura facilita
    sua vida? E o que começa a apertar demais?" (`content/patient-map-catalog.ts`,
    campos `question` e `heading`). A `contentVersion` ficou
    (`mapa-pessoal-refinado-ouro-v1`): o servidor só lê rascunhos da versão
    atual, então trocá-la esconderia as respostas salvas de todos os pacientes.
    Como é só pontuação, com o mesmo sentido, o resumo conferido em
    `tests/patient-map-catalog.test.mjs` foi atualizado e a regra ficou
    escrita ali: mudança de sentido continua exigindo versão nova e migração.
  - Ferramentas: "O que mudou — ou não mudou — enquanto você respirava desse
    jeito?" virou "O que mudou, ou não mudou, enquanto você respirava desse
    jeito?" (`content/patient-tools-catalog.ts`).
  - Busca de vícios de texto nos conteúdos longos da Área (leituras, mapa,
    ferramentas): só usos legítimos ("dupla jornada", "no seu ritmo" na
    respiração, "essencial" no sentido literal). Nada mais a trocar.
  - Área com tudo isso: `pnpm lint` ok, `pnpm test` 336/336, integração isolada
    ok (318 checagens, 9 migrações), ensaio de recuperação ok (15 tabelas),
    `build:worker` ok.
  - Testes: raiz 222 passaram, 0 falharam, 66 pulados; Área `pnpm lint` ok e
    `pnpm test` 336/336.

#### 11/12/2026 — Mac, Claude Code: famílias de emoções e textos que soavam IA

- Pedido do Matt: "arrume" (revisar textos que soam IA nos três sites e dar
  sentido às cores das emoções do Guia). Nada foi publicado: aguarda o aceite dele.
- Guia, cor por família em vez de cor pela ordem da lista
  (`assets/js/guide-navigation.js` marca `data-familia` em cada cartão e no
  detalhe; `assets/css/guide-brand.css` dá a cor):
  - Alerta e ameaça (ameixa): Ansiedade, Medo, Insegurança, Surpresa;
  - Raiva e limites (rosado): Raiva, Frustração, Nojo, Ciúme, Inveja;
  - Tristeza e perda (azul): Tristeza, Decepção, Solidão, Rejeição, Desânimo,
    Mágoa, Saudade;
  - Autoavaliação (sálvia): Vergonha, Culpa, Orgulho;
  - Alegria e vínculo (dourado): Alegria, Alívio, Esperança, Amor, Gratidão, Empatia.
  - Legenda "Cores por família" logo acima dos cartões (some quando a busca não
    acha nada) e "Família: ..." no detalhe de cada emoção.
  - Base: Shaver, Schwartz, Kirson e O'Connor (1987), JPSP 52(6):1061-1086;
    Tracy e Robins (2004), Psychological Inquiry 15(2):103-125. Adaptações a
    conferir com o Matt: Surpresa e Insegurança em "Alerta"; Saudade em "Perda".
- Guia, textos trocados na tela pelo mesmo script (o Guia não tem fonte aqui):
  "A diferença costuma aparecer no foco, não só na intensidade.", "Um mapa para
  a conversa, não uma prova.", o parágrafo de cuidados (agora "revisado em
  dezembro de 2026"), "...com mais consciência", "interesse genuíno" (Amor),
  "...não uma conclusão definitiva" e o princípio "Não é um checklist" (agora
  "Poucos sinais bastam"). O texto copiado/compartilhado do registro e o PDF
  continuam como estavam: não dá para mudá-los sem a fonte.
- Site (`index.html`): "é construído a partir", "A compreensão é construída",
  "Respostas diretas para as dúvidas", "alinhamento inicial" e "utilizar e-mail".
- Área: "PARA LER NO SEU TEMPO" (agora "QUANDO QUISER"), "consultar no seu tempo"
  e "Continuar no seu ritmo" (agora "Você parou aqui"). O título de entrada "Use
  este espaço no seu tempo" ficou, por ser a versão B escolhida pelo Matt.
- Versões do Guia: CSS e JS `?v=20261211-familias`, cache `guia-emocoes-scoped-v46`.
- Testes: raiz `pnpm test` 222 passaram, 0 falharam, 66 pulados (condicionais);
  Área `pnpm lint` ok e `pnpm test` 336/336. Chromium 390 e 1366: axe 0 na
  página e no detalhe, 0 rolagem lateral. WebKit 390: a legenda some sem
  resultado e volta acima dos cartões. Faltam, antes de publicar a Área:
  integração isolada, ensaio de recuperação e build do Worker.
- Não verificado: iPhone de verdade.
- **Publicado em 11/12/2026, com o aceite do Matt ("Aceito, publica tudo"):**
  - Guia e site: commit `1d585bf` na `main` (só os arquivos públicos, aplicados
    sobre `3e140dc`); cópia da `main` com `pnpm test` 190 passaram, 0 falharam,
    65 pulados. Pages montou `1d585bf` às 12:50 UTC (09:50 de Brasília).
    Conferido no ar em WebKit e Chromium, 390 e 1366: CSS `?v=20261211-familias`,
    cache v46, 25 cartões com família, legenda com 5 itens, "Família: raiva e
    limites" no detalhe, títulos novos, 0 rolagem lateral, 0 erro. Site: as
    cinco frases novas presentes.
  - Área: fonte `a795d3d`. Antes: integração isolada ok (318 checagens, 9
    migrações), ensaio de recuperação ok (15 tabelas), build ok; snapshot fora do
    checkout com `dist` idêntico, 0 links, 0 arquivo proibido; ensaios dos dois
    com `--keep-vars` ok (mesmo D1, `local`/`proxy`, `LEGACY_PORTAL=registros`).
    - `registros`: nova `bdedf81e-2f87-43dd-84de-89ad4441cdcf`; anterior
      `eea35e92-2ea5-40e1-a8c0-bf8d3be4733d`.
    - `area-do-paciente`: nova `0d479e1b-c6a6-451c-8d44-ce0ff81ef043`; anterior
      `598d97a1-319d-4564-b55d-6af399775fb6`.
    - Depois: nos dois, `/`, `/privacidade` e `/sw.js` 200; sessão anônima
      `{"user":null}` com `no-store`; os três textos novos no código servido;
      `pnpm test:smoke-public` ok. Sem migração, segredo ou mudança no banco.

#### 07/12/2026 — Mac, Claude Code: Área sem travessões que soam IA

- O Matt perguntou se algo nos três sites ainda soava IA. Uma busca automática
  não achou expressões típicas no site profissional.
- No Guia, o que mais soa IA são os títulos no formato "isto, não aquilo". São
  textos do Matt e não foram mexidos.
- Na Área, mudaram só dois trechos óbvios em `app/PortalApp.tsx`:
  - "cópia física privada — o Mac é apenas uma das opções." virou "cópia física
    privada. O Mac é apenas uma das opções.";
  - no texto só para leitor de tela da lista de requisitos da senha, " —
    requisito atendido" virou ", requisito atendido" (e o mesmo para "ainda
    falta atender").
- Ficaram como estão, de propósito:
  - títulos oficiais com travessão em `education-content.ts`;
  - o título do arquivo de códigos emergenciais;
  - o "—" que aparece quando um número não carrega.
- Testado:
  - `pnpm lint` ok e `pnpm test` 336/336;
  - integração isolada ok (318 checagens, 9 migrações, só dados sintéticos);
  - `test:restore-local` ok (15 tabelas);
  - `build:worker` ok.
- Publicado junto com a nova política de privacidade (ver a pendência 3).

#### 07/12/2026 — Mac, Claude Code: Guia com cor (versão D) e melhorias da revisão

- Depois da publicação do visual da Área, o Matt achou o Guia "muito
  monocromático", sem querer perder estética, e lembrou que os três sites
  precisam conversar. Teste com fotos:
  - fundos tingidos por seção quase não aparecem no celular, porque os cartões
    brancos cobrem a tela;
  - a cor precisa estar nos elementos.
- Ele escolheu a versão D ("escolha o D e melhore os outros que der"). Só
  `assets/css/guide-brand.css`, sem texto novo:
  - cada emoção com um brilho suave da cor do seu selo (`.accent-1` a `-5`);
  - cada caminho do bloco escuro com o brilho da cor do seu filtro;
  - "Comparar" volta a ser faixa escura, com selo dourado-claro `#e2b866`;
  - os princípios ("Não é um checklist"...) viram quatro cartões em vez de tabela;
  - o número da etapa na exploração guiada fica dourado (era o único selo preto);
  - o nome do autor sem o vão entre as linhas;
  - no celular: cartões da lista um pouco mais compactos e o exemplo da busca em
    14 px (o texto digitado continua em 16 px, sem zoom no iPhone).
- Os sites conversam por elementos comuns: o brilho (da Área), a faixa escura
  `#242423` (site e bloco do Guia) e o dourado.
- Versões: CSS `?v=20261207-cor` e `guia-emocoes-scoped-v45`; o JS não mudou.
- Testado:
  - `pnpm test`: 216 aprovados, 0 falhas, 66 pulados;
  - testes novos em `guide-revisao`: brilho nos cartões e no bloco, princípios
    em cartões, número dourado e "Comparar" escuro;
  - axe sem nenhuma violação na página e no detalhe (WebKit e Chromium, 390 e
    1366 px); sem rolagem lateral e sem erro no console.
- **Publicado em 07/12/2026 às 22:29 de Brasília (01:29 UTC de 08/12), com o "sim"
  do Matt.**
  - Envio à `main` como patch de 3 vias sobre `cd02d46`: commit `3e140dc`.
  - Os arquivos públicos ficaram idênticos aos de `d60b742`.
  - Na cópia da `main`, `pnpm test` deu 184 aprovados, 0 falhas e 65 pulados.
- Conferido no ar num navegador limpo (WebKit e Chromium, 390 e 1366 px):
  - CSS `?v=20261207-cor` e `guia-emocoes-scoped-v45`;
  - "Comparar" escuro, brilho nos cartões e no bloco, número da etapa dourado;
  - sem rolagem lateral e sem erro no console.
- Pendente, sem decisão: as cores das emoções seguem a posição na lista, não o
  sentido. Agrupar as emoções em famílias é uma decisão clínica do Matt.

#### 07/12/2026 — Mac, Claude Code: Guia com o visual da Área e revisão completa (A a I)

- O Matt pediu uma revisão do Guia inteiro. Ela foi entregue em artifact
  privado, com os itens A a K. Depois ele disse que gosta da "vibe" da Área do
  paciente e pediu personalidade com funcionalidade, pensando em pacientes de
  todos os tipos. Recomendação mostrada com fotos: o visual da Área, o bloco "O
  que chamou sua atenção?" continuando escuro, os selos de "Comparar" num só
  dourado e os itens A a I da revisão. Ele aprovou: "Sim, aplica".
- Branch `tarefa/mac-guia-visual-20261207`, a partir de `fed83a7`. Mudaram só
  `assets/css/guide-brand.css` e `assets/js/guide-navigation.js`, além das
  versões. O compilado não foi tocado e nenhum texto clínico mudou.
- **Visual da Área:**
  - papel `#f8f3ed`, cartões brancos e letra do sistema;
  - títulos sem negrito; "Emoções" em itálico dourado, com brilho quente atrás;
  - uma ação principal em dourado-escuro `#795a23` e as outras brancas (antes,
    quatro botões coloridos);
  - "Comparar" claro, com selo dourado; rodapé `#e9ddd0`.
  - O CSS compilado vem depois de `guide-brand.css` na página. Por isso os
    seletores novos usam `:root:root`, `html body` e o prefixo `main`.
- **Revisão:**
  - F. O bloco ganhou uma setinha "→", escondida do leitor de tela com
    `content: "→" / ""`. O filtro usa as cores de cada caminho. Tocar num
    caminho leva ao filtro com a opção marcada em foco, sem abrir o teclado da
    busca. "25 resultados" só aparece quando se digita; o leitor de tela
    continua ouvindo a contagem.
  - B. No toque, uma emoção desmarcada não fica com cara de marcada.
  - C. Link "Ver contatos de ajuda imediata" (`/cuidados/`, 44 px) em "Quando
    merece atenção" de cada emoção. Linha nova "Se for urgente:", com o mesmo
    link, no começo da exploração guiada (texto novo, aprovado no "Sim, aplica").
  - D. A pergunta de cada etapa aparece uma vez só.
  - E. Passos da janela de instalar em 15 px.
  - G. Um só botão de limpar na busca.
  - H. Rótulos pequenos a 12–13 px.
  - I. O menu de 320 px não quebra mais "Exploração" no meio.
- Versões: CSS e JS `?v=20261207-visual-area` e `guia-emocoes-scoped-v44`.
  Ajustados `guide-scroll`, `guide-offline`, `guide-flow` e `site-flows`. Teste
  novo: `tests/guide-revisao.spec.mjs`, um teste por item.
- Testado: `pnpm test` três vezes seguidas, cada uma com 210 aprovados, 0 falhas
  e 66 pulados (pulos condicionais).
- Conferência própria no WebKit e no Chromium, em 390 e 1366 px:
  - axe sem nenhuma violação, na página e no detalhe de uma emoção;
  - sem rolagem lateral e sem erro no console.
- Sem verificação: iPhone real (o simulador pede o Xcode completo) e o CI do
  GitHub antes do envio.
- **Publicado em 07/12/2026 às 22:44 UTC, com o "sim" do Matt.**
  - Envio à `main` como patch de 3 vias sobre `d8c5703`: commit `cd02d46`.
  - Os arquivos públicos e os testes novos ficaram idênticos aos de `0ec730d`.
  - Na cópia da `main`, `pnpm test` deu 178 aprovados, 0 falhas e 65 pulados.
  - O build do Pages saiu em cerca de 1 minuto, sem travar.
- Conferido no ar num navegador limpo (WebKit e Chromium, 390 e 1366 px):
  - CSS e JS `?v=20261207-visual-area` e `guia-emocoes-scoped-v44`;
  - botão principal `rgb(121, 90, 35)`, "Comparar" claro e o bloco escuro;
  - linha "Se for urgente:" presente, e o link de ajuda no detalhe de Ansiedade;
  - o toque em "Corpo" põe o foco em "Sinais no corpo";
  - sem rolagem lateral e sem erro no console.
- Ideia para depois, sem decisão: as cores da lista de emoções seguem a posição
  na lista, não o significado, e por isso coincidem com as cores dos caminhos do
  filtro sem relação entre elas.

#### 07/12/2026 — Mac, Claude Code: Guia com mudança visível (selos, título, rodapé)

- Depois da publicação do Guia mais legível, o Matt disse que "o guia não mudou
  nada". O site estava certo no ar (o aparelho dele mostrava a cópia antiga até
  reabrir), mas ele tinha razão sobre o resultado: as mudanças eram discretas
  demais para o pedido de "melhorar o Guia".
- Proposta com antes e depois aprovada ("Sim, aplica"). Só
  `assets/css/guide-brand.css`, sem tocar em texto:
  - lista das 25 emoções: número num selo colorido (mesmos cinco tons, texto
    branco, contraste ≥ 4,5:1) e cartão sem a altura mínima de 137–150 px;
  - celular: título do começo em 2 linhas em vez de 3 (34–40 px);
  - rodapé em telas ≥ 681 px: título numa linha e links embaixo. Antes, a partir
    de 1121 px, o título ficava uma palavra por linha; a letra maior da
    publicação anterior tinha piorado isso (de 4 para 5 linhas).
- Versões: CSS `?v=20261207-guia-visual`, `guia-emocoes-scoped-v43`. Testes novos
  em `tests/guide-legibility.spec.mjs` (falharam antes da mudança); o teste de
  contraste do `guide-scroll` passou a medir o número sobre o próprio selo.
- Medidas: celular 390 px, página de 10.761 para 10.248 px e lista de 4.160 para
  3.718 px; computador 1366 px, rodapé de 280 para 196 px.
- Testado: `pnpm test` duas vezes, 182 aprovados, 0 falhas, 64 pulados.
- Notado, sem mexer: em 320 px os atalhos "Exploração guiada" e "Comparar" do
  menu quebram no meio da palavra; já era assim antes.
- Com o "sim" do Matt, enviado à `main` como patch de 3 vias sobre `d2c3346`:
  commit `d8c5703`. Na cópia da `main`, `pnpm test` deu 150 aprovados e 0 falhas,
  e os arquivos públicos ficaram idênticos aos de `5eae693`.
- **Publicado em 07/12/2026 às 20:49 UTC.** O GitHub Actions entrou em pane
  ("major outage", 19:32 UTC), e o build `pages build and deployment` da
  `d8c5703` (run 47900006908) ficou "queued" mesmo depois de o GitHub voltar.
  Destravado com `POST /repos/.../pages/builds`, que publicou a mesma `d8c5703`
  em 20 s. Lição: se um build de Pages ficar preso depois de a página de status
  do GitHub voltar ao normal, pedir um build novo do mesmo commit.
- Conferido no ar num navegador limpo, em 390 e 1366 px: CSS
  `?v=20261207-guia-visual`, `guia-emocoes-scoped-v43`, selo de 32 px, título em
  2 linhas no celular, título do rodapé em 1 linha, "Comparar" recolhido, sem
  rolagem lateral e sem erro no console.

#### 07/12/2026 — Mac, Claude Code: "Como esta área funciona" com cara de clicável

- O Matt achou que muita gente não perceberia que "Como esta área funciona" (tela
  de entrada) abre com um toque. Branch `tarefa/mac-entrada-como-funciona-20261207`,
  a partir de `9db45b4`. **Publicado em 07/12/2026** (detalhes no fim).
- O "+" pequeno à direita virou uma setinha (⌄) num círculo bege, que gira para
  cima quando abre; a linha ganha fundo ao passar o mouse e o triângulo padrão do
  Safari fica escondido. Base: estudo do NN/g sobre ícones de acordeão (a
  setinha foi o sinal mais reconhecido; o "+" às vezes é lido como "adicionar").
  Só CSS em `app/globals.css` (`.patient-how-to`), então "Como usar esta área",
  no Início, muda igual. Sem mudança de texto.
- Teste primeiro: `patient-entry-ui` passou a exigir setinha desenhada de 32 px
  ou mais, cursor de clique, linha de 48 px ou mais e a setinha girada quando
  aberto (falhou com o "+"). Validação: lint; `pnpm test` 336/336; integração
  isolada e `test:restore-local` ok; `build:worker`; telas entrada 3/3, Início
  25/25 (Chromium e WebKit), conta 28/28, registros 73/73, avisos 40/40, mapa
  38/38, leituras 13/13.
- **Publicado em 07/12/2026 com o "sim" do Matt**, fonte `607c0c8`, seção 9
  (build novo, snapshot só com `dist/` e as duas configurações, sem `.env`, banco
  ou symlink; ensaio dos dois; legado primeiro; `--keep-vars`).
  - `registros`: nova `94121bb3-a7c1-483f-8ba0-51620028eb67`; anterior
    `4285eff4-6a5b-4cef-a250-fce655a43845`.
  - `area-do-paciente`: nova `7ab46592-c81d-485d-a309-44876d59a8de`; anterior
    `f4bf82a4-95a6-4357-839b-1e8ef8a81a08`.
  - Conferido: `/`, `/api/portal/session` anônimo (`{"user":null}`, `no-store`) e
    `/sw.js` com 200 nos dois; CSS novo servido pelos dois; `pnpm test:smoke-public`
    ok. Sem migração, segredo ou mudança de banco.

#### 07/12/2026 — Mac, Claude Code: Guia mais legível e comparações recolhidas

- Pedido do Matt ("e o guia?"); ele aprovou a proposta mostrada em artifact
  ("Sim, pode fazer"). Branch `tarefa/mac-guia-legivel-20261207`, a partir de
  `255bbb7`. **Publicado na `main` em 07/12/2026 com o "sim" do Matt** (ver
  abaixo o erro da primeira tentativa e a correção).
- Só `assets/css/guide-brand.css` e `assets/js/guide-navigation.js` (o compilado
  do Guia não foi tocado). Nenhum texto apagado ou reescrito; cores mantidas,
  inclusive as quatro cores dos botões do início.
  - Letra maior: aviso "Quando procurar ajuda imediatamente" 13 → 16/17 px,
    link de contatos 13 → 16 px, rodapé 11 → 15/16 px, nota "É possível sentir
    mais de uma emoção" 11 → 14 px, princípios 14 → 15 px.
  - "Comparar": cartão mais enxuto (número ao lado do título) e lista recolhida:
    4 cartões no celular e no tablet, 6 no computador, botão "Ver todas as 14
    comparações" / "Mostrar menos comparações" (`aria-expanded`,
    `aria-controls`). Sem o script, nada fica escondido. A impressão do Guia já
    não incluía esta seção.
  - Segundo ajuste, depois de o Matt pedir uma revisão do layout com pesquisa
    (Smashing Magazine jul/2026 e fev/2026 sobre usuários angustiados; NN/g sobre
    recolher conteúdo no celular): no celular, "O que chamou sua atenção?" e os
    quatro princípios ficam 2 × 2, como no computador. A pesquisa confirmou
    manter os blocos escuros, as 25 emoções em uma coluna e o aviso de ajuda
    sempre aberto (só conteúdo complementar recolhe).
  - Altura: celular 390 px 13.579 → 10.659 px (16,1 → 12,6 telas; primeiro
    cartão de emoção 3,2 → 2,9 telas); computador 1366 px 6.632 → 5.911 px.
  - Proposta mostrada em artifact "Guia de Emoções: proposta de ajustes".
- Versões: CSS `?v=20261207-guide-legivel`, JS `?v=20261207-comparacoes`, SW
  `guia-emocoes-scoped-v34` (v33 entra na lista de caches antigos apagados).
- Testes: novo `tests/guide-legibility.spec.mjs` (escrito antes; falhou na versão
  atual) confere letras, recolher/abrir por toque e teclado, foco, botão único,
  2 × 2 no celular e ausência de rolagem lateral. `pnpm test`: 176 aprovados,
  61 pulos condicionais, 0 falhas (Chromium desktop e móvel, WebKit móvel).
- Publicação, em três commits na `main`:
  - `6ed7834` (**errado**): levou os arquivos da branch de trabalho por cima da
    `main` e desfez três ajustes de 20/11 que só existiam lá (rodapé em telas
    médias `3dd4e03`, data de revisão no texto de cuidados `2c013dd`, cópia
    embutida atualizada `503770a`). A conferência "a `main` tem a mesma base?"
    falhou porque no zsh `$F` com vários caminhos não é dividido: o
    `git diff -- $F` comparou um caminho inexistente e respondeu vazio.
  - `31901b7`: devolveu os arquivos da `main` e reaplicou só a mudança por cima
    (3 vias). Cache `v41`.
  - `d2c3346`: a `main` já falhava em 34 testes desde 28/11 (React #418,
    hidratação): `3e4d70c` revisou a pontuação no arquivo do app e no texto
    pronto da página, mas não na cópia embutida no `importmap`, que é a que o
    navegador executa. Reembutido o arquivo atual (como `503770a`), sem editar
    o conteúdo à mão. Cache `v42`. Árvore da `main` 3 × 144 aprovados, 0 falhas.
  - No ar conferido: CSS `?v=20261207-guide-legivel`, SW `guia-emocoes-scoped-v42`,
    cópia embutida igual à do commit, rodapé de 20/11 presente.
- Sincronização (branch `tarefa/mac-sincroniza-main-20261207`): a branch de
  trabalho não tinha nada do que a `main` recebeu de 13 a 28/11 (25 páginas de
  emoções, `brasileiros-no-exterior/`, sitemap, chave IndexNow, ajustes do site
  e do Guia). Vieram da `main` os arquivos públicos, todos mais novos (a versão
  da branch de trabalho existia na história da `main`). Ficaram os da branch de
  trabalho: `.gitattributes`, `.gitignore`, `.nvmrc`, `package.json` e os testes
  extras (`guide-share`, partes de `guide-flow`, `guide-resilience`,
  `public-focus`, `guide-scroll`). `pnpm test`: 176 aprovados, 0 falhas.
- **Lição para publicar o site ou o Guia:** antes de levar arquivos à `main`,
  comparar arquivo por arquivo com a `main` atual (no zsh, usar array
  `"${FILES[@]}"`), e aplicar a mudança como patch de 3 vias sobre a `main`,
  nunca copiar o arquivo inteiro da branch de trabalho.

#### 07/12/2026 — Mac, Claude Code: tela de entrada modernizada

- Pedido do Matt: modernizar a tela de entrada (login), o primeiro layout do
  portal. Branch `tarefa/mac-entrada-moderna-20261207`, a partir de `2b5aa23`.
  **Publicada em 07/12/2026** (detalhes no fim deste registro).
- Mudou só a apresentação. Login, cadastro por convite, recuperação, acesso
  profissional e MFA não foram tocados.
  - No celular o formulário vem logo depois das boas-vindas (antes ficava depois
    de quase duas telas de texto, com um atalho "Entrar ou criar conta ↓", que
    saiu). No computador continua à direita.
  - A frase do convite aparece uma vez só (estava repetida).
  - Botão "Entrar" e opção ativa "Entrar/Criar conta" no dourado do Início, em
    vez de preto; "Usar o Guia de Emoções" virou um cartão claro.
  - Textos de leitura com pelo menos 16 px; título menor no celular.
  - Estilo novo em `app/patient-entry.css`; regras mortas do atalho saíram de
    `globals.css`.
  - Segundo ajuste, a pedido do Matt ("simples demais, mas sem exagero"):
    ícones de linha no lugar dos números 1-2-3, cadeado em "Acesso protegido",
    ícone de livro no cartão do Guia e dois brilhos dourados suaves, parados, no fundo.
  - Terceiro ajuste (o Matt achou o conteúdo pesado): saíram os rótulos "ÁREA DO
    PACIENTE" e "ACESSO PROTEGIDO"; "para pacientes em acompanhamento com Mateus"
    entrou na frase de abertura; o aviso do convite aparece só em "Criar conta";
    os três princípios e a nota da "Leitura complementar" foram para "Como esta
    área funciona" (fechado, abre com um toque). Nenhum texto foi apagado.
    Altura: celular 2466 → 1732; computador 1449 → 962.
- Altura com dados sintéticos: celular 390 px 2466 → 2328; computador 1366 px 1449 → 1339.
- Testes: novo `patient-entry-ui` (320, 390 e 1366 px; ordem, convite único,
  letras ≥16 px, cor do botão, axe) 3/3; conta 28/28, registros 73/73, mapa
  38/38; `pnpm test` 336/336; lint; `build:worker`.
  `portal.test.mjs` e `manual-visual-review.mjs` deixaram de esperar o atalho.
- Validação completa antes de publicar (fonte `f21c943`): lint; `pnpm test`
  336/336; integração isolada e `test:restore-local` ok; `build:worker`; telas
  entrada 3/3, conta 28/28, Início 25/25 (Chromium e WebKit), registros 73/73,
  avisos 40/40, mapa 38/38; site e Guia 168 ok.
- **Publicado em 07/12/2026 com o "sim" do Matt**, fonte `f21c943`, mesmo
  procedimento da seção 9 (snapshot só com `dist/` e as duas configurações, sem
  `.env`, banco ou symlink; ensaio dos dois; legado primeiro; `--keep-vars`).
  - `registros`: nova `4285eff4-6a5b-4cef-a250-fce655a43845`; anterior
    `69602acd-1962-45aa-bd79-bf275f8d60a5`.
  - `area-do-paciente`: nova `f4bf82a4-95a6-4357-839b-1e8ef8a81a08`; anterior
    `b5a4fb10-84c4-4aa9-83d0-486e5775574a`.
  - Conferido depois: `/`, `/api/portal/session` anônimo (`{"user":null}`,
    `no-store`) e `/sw.js` com 200 nos dois; CSS novo (`guest-entry`) servido
    pelos dois; `pnpm test:smoke-public` ok. Sem migração, segredo ou mudança de banco.

#### 07/12/2026 — Mac, Claude Code: versão B do Início do paciente

- O Matt escolheu a versão B entre três propostas de tela inicial do paciente
  (artifact "Início do paciente" no Claude). Feita na branch
  `tarefa/mac-inicio-paciente-b-20261207`, criada de `trabalho/continuidade-mac-windows`
  em `25bd0ec`, numa worktree própria (`.claude/worktrees/inicio-b`). **Não
  combinada na branch de trabalho e não publicada.**
- O que mudou: no computador, um cartão à esquerda com "Olá", o botão
  "Registrar algo" (com a frase "Guardar uma situação, emoção ou dúvida.") e o
  resumo dos registros; avisos e "Como usar esta área" à direita. No celular:
  boas-vindas, avisos, resumo, como usar. Saíram os quatro cartões "O que você
  quer fazer?"/"Outras opções", que repetiam as abas; as frases de cada área
  foram para "Como usar" ("O que há em cada aba"). Abas num controle único bege.
  O título "Olá" continua recebendo o foco ao abrir (leitor de tela), mas a
  moldura só aparece depois de uso do teclado (`data-teclado` no `<html>`).
- Altura da página com dados sintéticos: celular 390 px 2626 → 2306; computador
  1366 px 1447 → 1034.
- Testes reescritos antes da mudança (falharam na tela antiga):
  `patient-home-ui` (25/25 Chromium e WebKit), `patient-records-ui` 73/73,
  `patient-notices-ui` 40/40, `pnpm test` 336/336, `pnpm lint`, `pnpm build:worker`.
  Não rodei `test:integration:isolated` nem `test:restore-local` (só interface mudou).
- Depois: comunicado de privacidade numa faixa discreta (ícone, texto e botões
  numa linha no computador). O "Atualizar" dos avisos no rodapé foi testado e
  desfeito: deixava o painel vazio maior e moveria o foco de quem usa teclado.
  As regras antigas de `.patient-start*` em `globals.css` ficaram sem uso.
- **Publicado em 07/12/2026 com o "sim" do Matt**, fonte `91b99b6`, a partir de
  snapshot fora do checkout (só `dist/` e as duas configurações; sem `.env`,
  banco ou symlink), ensaio dos dois antes, legado primeiro, `--keep-vars`.
  - `registros`: nova `69602acd-1962-45aa-bd79-bf275f8d60a5`; anterior
    `67451734-6987-417b-9a3e-9e44bdfbb85c`. Duas tentativas falharam antes com
    "fetch failed" (rede) sem mudar nada no ar; a terceira publicou.
  - `area-do-paciente`: nova `b5a4fb10-84c4-4aa9-83d0-486e5775574a`; anterior
    `336934a6-674c-49b5-a8dc-f1ab85362a89`.
  - Conferido depois: `/`, `/api/portal/session` anônimo (`{"user":null}`,
    `no-store`) e `/sw.js` com 200 nos dois; `pnpm test:smoke-public` ok; CSS e
    JS novos servidos pelos dois. Sem migração, segredo ou mudança de banco.
  - Validação antes: lint; `pnpm test` 336/336; integração isolada e
    restauração local ok; `build:worker`; UI início 25/25 Chromium e WebKit,
    registros 73/73, avisos 40/40; site e Guia 168/168.
  - Não verificado: iPhone real do Matt.

#### 20/11/2026 — Mac, Claude Code: verificação do Google Search Console

- A pedido do Matt, `google0f0fe8b865368e10.html` (conteúdo exato baixado do
  Google, 53 bytes) foi colocado na raiz da `main` em `bd7c7f2` e também nesta
  branch. **Não remover:** o Google exige que o arquivo continue no site para
  manter a verificação.
- A `main` já tinha `e702971` ("Site diz que o atendimento on-line vale para
  qualquer cidade": título, descrição, dados estruturados e meta de verificação
  do Google, feito por outra sessão) e `3e4860d` (`curriculo.pdf`). Com o "pode
  mudar" do Matt, os dois foram trazidos para esta branch (cherry-pick de
  `e702971` e o PDF da `main`). Agora os arquivos públicos desta branch são
  iguais aos da `main`. Site 2×: 336 aprovados, 0 falhas.

#### 15/11/2026 — Mac, Claude Code: foco do menu em aparelho lento

- Os avisos de falha do GitHub Actions (commits `87728dd` e `97cbf13`, só
  documentação) eram de `tests/public-focus.spec.mjs` em mobile-webkit: o foco
  não chegava ao primeiro link do menu. Lidos pelas anotações do relator
  `github`, sem login.
- **Causa real:** `openMenu` em `assets/js/main.js` tentava mover o foco uma
  única vez, 180 ms depois de abrir. Em aparelho lento o menu ainda não estava
  visível e o foco ficava no botão. Agora tenta de novo a cada 50 ms por até
  1,5 s, sem roubar foco de quem já navegou. `main.js?v=20261115-menu-focus` em
  `index.html`, `cuidados/` e `privacidade/`.
- Teste novo "em aparelho lento, o foco chega ao menu..." (atrasa a visibilidade
  do menu em 450 ms): falhava nos 3 projetos antes; depois, `public-focus` 10×
  com 210 aprovados.
- `tests/guide-resilience.spec.mjs:183` clicava antes de o Guia terminar de
  recarregar; passou a esperar `.guide-filter-label`, como `openSummary`.
- Branch `tarefa/mac-foco-menu-lento-20261115`. Suíte do site 8×: **1.344
  aprovados, 0 falhas**.
- **Publicado na `main` com o "sim" do Matt:** `749501d..5e19372`, só
  `assets/js/main.js` e o `?v=` nas três páginas; árvore da `main` testada 2×
  (272 aprovados, 0 falhas). No ar: as três páginas servem
  `main.js?v=20261115-menu-focus` com a nova lógica.
- O `git push` para a `main` não mostrou mais o aviso de alertas de
  dependências: os 45 alertas fecharam depois da limpeza de `749501d`.

#### 15/11/2026 — Mac, Claude Code: limpeza da `main`

- A `main` carregava `portal-production/` (93 arquivos, cópia de outubro do
  portal) e `portal-prototipo/` (11). Nenhuma página usava; os arquivos ficavam
  acessíveis pelo endereço público (ex.: `portal-production/README.md` respondia
  200) e eram a fonte dos 45 alertas de dependências da `main`.
- `749501d` na `main`: removidos os 103 arquivos; mantido só
  `portal-prototipo/public/index.html`, que redireciona links antigos para a Área
  do paciente (conferido no `tests/site-audit.spec.mjs`). `package.json` da
  `main` perdeu os scripts `portal`/`test:portal` e ganhou `packageManager`.
  Lockfile da raiz igual ao da branch de trabalho (audit 0).
- Testes da árvore da `main` 3×: 408 aprovados, 0 falhas. No ar: arquivos antigos
  404; site, Guia, cuidados, privacidade, `curriculo.pdf` e `main.js` 200;
  redirecionamento do protótipo intacto.
- A contagem de alertas do GitHub só é vista com login ou no aviso do próximo
  `git push`; o aviso deste envio ainda mostrava 45, calculado antes da
  reanálise. Conferir no próximo envio.
- O portal continua inteiro na branch de trabalho e no Cloudflare; nada nele mudou.

#### 14/11/2026 — Mac, Claude Code: testes estáveis do Guia e pulo da barra no celular

- Branch `tarefa/mac-testes-guia-estaveis-20261114`. Antes: suíte do site 8×
  com 3 falhas (`guide-flow.spec.mjs:117` duas vezes, `guide-scroll.spec.mjs:85`
  uma), e a parte "Site e Guia" do GitHub Actions caiu por isso.
- **Problema real achado:** em telas até 980 px, `guide-navigation.js` insere
  a barra de atalhos (57 px) só depois da hidratação + 250 ms, empurrando os
  botões do topo. Um toque nesse intervalo caía no vazio. Teste novo em
  `guide-scroll.spec.mjs` mede a posição do botão do carregamento até a barra
  existir: falhava com 57 px nos dois projetos móveis.
- **Correção só de CSS** (`assets/css/guide-brand.css`): enquanto a barra não
  existe, `main .site-header:not(:has(+ .guide-mobile-nav))` reserva a mesma
  altura. Navegadores sem `:has` ficam como antes. `?v=20261114-guide-nav-space`
  em `guia-emocoes/index.html` e `CORE_ASSETS`; `CACHE_NAME` v33; testes que
  conferem esses valores atualizados.
- `guide-flow.spec.mjs:117`: o teste media antes de a janela de detalhes terminar
  de rolar. Agora leva a leitura até o fim e espera 5 quadros estáveis antes de
  medir. Sem aumento de timeout e sem pular teste.
- Depois: teste do pulo 20/20; suíte do site 8× com **1.320 aprovados e 0
  falhas**. O workflow passou a usar `--reporter=github,line` no site, para cada
  falha virar anotação legível sem login (`b808ce0`); a rodada seguinte na
  branch de trabalho passou nos dois trabalhos.
- **Publicado na `main` com o "sim" do Matt:** `3e4860d..f5c478c`, somente
  `guide-brand.css`, `guia-emocoes/index.html`, `guia-emocoes/sw.js` e as
  versões nos três testes que as conferem. Árvore da `main` testada 3×: 408
  aprovados, 0 falhas. No ar: CSS `?v=20261114-guide-nav-space`, SW
  `guia-emocoes-scoped-v33`; pulo do botão medido no Guia publicado: **0 px** em
  WebKit e Chromium móveis.
- A `main` tinha recebido antes `3e4860d` ("Adiciona currículo em PDF"), feito
  por outra sessão do Claude na nuvem: só `curriculo.pdf`, preservado.
- Notas: a API do GitHub sem login aceita 60 consultas por hora; esperar o
  Actions consultando no máximo uma vez por minuto.

#### 14/11/2026 — Mac, Claude Code: testes no GitHub, aviso de privacidade e exclusão de conta

- **Decisões do Matt no chat:** aprova a atualização do aviso de privacidade;
  contas desativadas ficam guardadas sem prazo, "a não ser que eu decida
  apagar"; pediu a exclusão pelo profissional e a publicação.
- **Testes automáticos** (`.github/workflows/testes.yml`): a cada envio a
  `trabalho/**` ou `tarefa/**`, roda site e Guia (Chromium e WebKit) e o portal
  (lint, `pnpm test`, integração isolada, restauração e build sanitizado). Só
  testa; sem segredos, sem Cloudflare, sem publicação. Gratuito (repositório
  público). Sem login do GitHub no Mac, o registro de falhas não é legível por
  aqui: a página pede login.
- **Aviso de privacidade 2026-11-14** (`app/privacidade/page.tsx`,
  `PRIVACY_VERSION`): nomeia o responsável (CRP), a Cloudflare, o texto legível
  no banco e o acesso técnico do administrador com compromisso de não ler o que
  não foi compartilhado, contas desativadas guardadas sem prazo, cópias
  automáticas por até 30 dias (Time Travel do D1; 30 dias no plano pago, 7 no
  gratuito: o texto usa o máximo) e a seção "Mudanças neste aviso".
- **Comunicado da mudança** (`app/PrivacyNoticeUpdate.tsx`,
  `lib/privacy-notice.ts`, `POST /account/privacy-notice`): pacientes com versão
  anterior veem um aviso no topo do início, com link e "Entendi". A ciência grava
  a versão em `users.privacy_version`, com auditoria; nada no aparelho.
  `/session` e o login informam `privacy_notice_pending`.
- **Exclusão definitiva pelo profissional** (`POST
  /professional/patients/:id/delete-account`, `deletePatientAccount`,
  `app/ProfessionalDeletePatientDialog.tsx`): só para conta já revogada e
  vinculada, com senha, autenticador consumido e marcação "Entendo que a
  exclusão é definitiva". Auditoria e `DELETE` na mesma transação; as chaves
  estrangeiras apagam registros, revisões, mapa, avisos, visualizações e sessões;
  convite usado fica com `patient_id` nulo.
- **Testes:** primeiro falhando, depois aprovados. `tests/professional-delete-patient.test.mjs`
  (6, com SQL e migrações reais), dois em `portal.test.mjs`, telas novas em
  `patient-home-ui` e `patient-notices-ui`, 9 verificações novas na integração.
  Final: lint ok; **336/336**; integração **318**; restauração 15 tabelas;
  telas **258/258 Chromium e 258/258 WebKit**; MFA 4/4; site 163/59 skips em três
  repetições. GitHub Actions no commit combinado: portal aprovado; "Site e Guia"
  falhou por um dos dois testes instáveis do Guia (estabilizados no mesmo dia).
- **PUBLICADO** com o "sim" do Matt: seção 9, versões anteriores anotadas,
  snapshot limpo, dry-runs, legado primeiro. Build `f6067844ef8da627`, fonte
  `3aaae45`. Os dois links: HTTP 200, sessão anônima, SW novo, `/config` com
  `privacy_version` 2026-11-14, `/privacidade` com a nova data e
  `delete-account` sem sessão responde 401. `smoke-public` ok. Sem migração.

#### 13/11/2026 — Mac, Claude Code: aviso de crise no portal (item 1 do plano)

- Branch `tarefa/mac-aviso-crise-portal-20261113`. Rodapé do portal passa a
  dizer "ligue 192 (SAMU)" e a citar o CVV 188, com link "Cuidados e ajuda
  imediata" para a página `cuidados/` do site. No editor de registro, uma nota
  fixa logo abaixo de "Para salvar, bastam dois campos". Redação aprovada pelo
  Matt no chat. Sem mudança de API, banco ou sessão.
- Teste novo em `tests/portal.test.mjs`, que falhava antes. As telas pegaram
  dois erros da primeira versão, corrigidos sem alterar teste: link sem
  sublinhado (axe `link-in-text-block`) e nota entre o erro de salvar e os
  botões finais (o erro precisa ficar colado em `.form-finish`).
- Depois: lint ok; **328/328**; telas **253/253 Chromium e 253/253 WebKit**;
  recuperação MFA 4/4. Captura em 390 px conferida.
- **PUBLICADO no mesmo dia, com o "sim" do Matt:** integração isolada 309 antes;
  procedimento da seção 9 (versões anotadas, snapshot limpo, dry-runs, legado
  primeiro). Build `9b070ada831f7784`, fonte `e6e52e4`. Os dois links com HTTP
  200, sessão anônima e SW novo; `smoke-public` ok; texto novo conferido nos
  arquivos servidos. Foi junto a declaração 1200×675 de `layout.tsx`. Uma
  primeira tentativa do deploy do legado falhou antes de enviar (Node fora do
  PATH no comando) e não alterou nada.

#### 13/11/2026 — Mac, Claude Code: revisão do núcleo do portal e plano do mês

- A pedido do Matt, leitura do núcleo de segurança do portal e do aviso de
  privacidade. Conclusão: a base de autenticação e autorização é sólida e não
  precisa mudar. Lacunas e proposta por prioridade em
  `docs/plano-revisao-2026-11.md`. Só leitura e documentação; nada publicado.

#### 13/11/2026 — Mac, Claude Code: reorganização deste arquivo

- O arquivo anterior (886 linhas) foi copiado inteiro para
  `docs/historico-continuidade-ate-2026-11-13.md`. As seções 1, 2, 3, 8 e 10
  foram reescritas com o estado atual; as seções 4 a 7 e 9 (rotinas, instalação,
  configuração, testes e publicação) foram mantidas. A numeração das seções não
  mudou. `/encerrar` passou a apontar para este registro.
- Só documentação: nenhum código, teste ou publicação.

#### 13/11/2026 — Mac, Claude Code: validação, publicação e avaliação

- Primeira sessão do Claude Code no Mac; o Matt migrou do ChatGPT (modo Work).
  Node 24.22.1 instalado sem sudo, do tarball oficial com checksum conferido, em
  `~/.local/opt/node-v24.22.1-darwin-arm64`, com pnpm 11.25.0. O Matt adicionou
  esse caminho ao `~/.zprofile`. O Mac tem push ao GitHub e login no Cloudflare.
- **Validação em `ff1cede`:** números na seção 8. Zero falhas, incluindo WebKit
  e todas as telas do portal, que a sessão na nuvem não tinha executado.
- **Publicação aprovada pelo Matt no chat:** portal pelo procedimento da seção 9
  (versões anteriores anotadas, snapshot limpo, dry-runs, legado primeiro, depois
  o oficial, conferência dos dois). Sem migração, segredo ou mudança de banco.
  Site: `c708a7e..d62ebb0` com `assets/js/main.js` e o `?v=` em `index.html`,
  `cuidados/` e `privacidade/` (136 aprovados/59 skips/0 falhas na árvore da
  `main`). `404.html` não carrega `main.js`.
- **Avaliação pedida pelo Matt:** geral 8,5; site 8, Guia 9, Área do paciente 8,5.
- **Retratado:** o botão flutuante do WhatsApp parecia cobrir texto no topo do
  celular. Era defeito do painel de navegador do app; Chromium e WebKit, local e
  no ar, mostram o botão escondido no topo e visível ao rolar. Sem mudança.
- **Imagem de prévia:** `assets/images/social-preview-registros.png` de 2,1 MB
  (1672×941) para 323 KB (1200×675, PNG com paleta, mesmo nome), em `2cd6e22`;
  enviada à `main` em `0d17335` e conferida no ar. Testes depois: raiz
  163/59 skips/0 falhas; portal lint ok e 327/327.

#### 13/11/2026 — nuvem, Claude Code: configuração e correção do React

- `6b07505`: `CLAUDE.md`, regras em `.claude/rules/`, comandos `/retomar`,
  `/validar` e `/encerrar`, travas em `.claude/settings.json`.
- `5d88ad4`: React, React DOM e `react-server-dom-webpack` de 19.2.8 para 19.2.9,
  pelo aviso crítico
  [GHSA-xqc2-xf4c-x3h3](https://github.com/advisories/GHSA-xqc2-xf4c-x3h3).
  Publicado no mesmo dia pelo Mac.
- Sem WebKit e sem Cloudflare naquele ambiente; detalhes no histórico.

## 2. Estado consolidado

### Concluído e preservado

- Site profissional estático e Guia de Emoções público, independente, sem conta,
  com PWA/off-line e rascunho somente no aparelho. Guia não envia dados ao portal.
- Área do paciente real, com convite único de sete dias, confirmação 18+ e
  privacidade, login/sessões, MFA profissional obrigatório e recuperação assistida.
- Registros privados por padrão; compartilhamento individual opcional e revogável;
  histórico/filtros; edição/exclusão/exportação pelo paciente; confirmação explícita
  de visualização; profissional não edita o texto nem consulta conteúdo privado.
- Meu mapa privado, cópias de partes compartilhadas por escolha do paciente,
  avisos individuais sem chat, recursos e Leitura complementar sem rastrear leitura.
- Revogação de vínculo, encerramento de sessões, modo privacidade profissional,
  recuperação/transferência do autenticador e códigos emergenciais existentes.
- Foco estável por teclado e leitor de tela em exportação, exclusão,
  compartilhamento, recarga de registros, resumo do mapa e navegação entre
  pacientes; descarte de respostas antigas após sair ou trocar de conta.
- Ferramentas Mac/Windows: scripts sem atribuição POSIX de ambiente, setup
  sintético local, versões fixas de Node/pnpm, normalização LF e proteção de
  arquivos privados (`7be86b9`).

### Preparado, mas NÃO publicado

- **Criptografia dos registros, etapa 1** (11/12/2026): publicada no mesmo dia
  com o aceite do Matt ("Aceito, publica"). Ver o registro de 11/12.
- **Criptografia, etapa 2** (11/12/2026): migração 0009, publicação e conversão
  feitas no mesmo dia com o "sim" do Matt. Ver o registro de 11/12.

Fora isso, nada. Publicado em 11/12/2026 com o aceite do Matt ("Aceito, publica"):
- página inicial mais enxuta: `main` `b8d214d` (cópia da main: 190 passaram,
  0 falharam, 65 pulados); Pages montou `b8d214d`;
- Área (fonte `dcd2abc`): `registros` nova `6fd3721e-e070-4517-85fd-d14268789d75`
  (anterior `bdedf81e-2f87-43dd-84de-89ad4441cdcf`); `area-do-paciente` nova
  `f16e395e-59e0-4c63-824f-433bba7492a0` (anterior
  `0d479e1b-c6a6-451c-8d44-ce0ff81ef043`). Snapshot sem links nem arquivos
  proibidos, ensaios ok, legado primeiro; `/`, `/privacidade`, `/sw.js` 200
  nos dois; sessão anônima `{"user":null}`; `test:smoke-public` ok. Sem
  migração, segredo ou mudança no banco.
- Conferido no ar na sessão seguinte (11/12/2026): página inicial em WebKit e
  Chromium, 390 e 1366 px, com o título novo, sem o seletor antigo, com "sem
  dar dados pessoais" e "Eu não vejo o conteúdo...", 0 rolagem lateral, 0 erro.
  Área: os cinco textos novos ("textos sobre temas da terapia", as duas
  perguntas do mapa, a pergunta da respiração, "Você parou aqui", "Para ler
  quando quiser") estão nos arquivos servidos pelos dois servidores. As telas
  com login não foram abertas no ar (exigiria conta real). As famílias de emoções e os textos revisados de 11/12/2026 foram
publicados nesse dia (Guia, site e Área; ver o registro de 11/12).

Tudo o que foi feito em 07/12/2026 foi publicado nesse dia:
- Início B;
- tela de entrada;
- setinha em "Como esta área funciona";
- Guia mais legível;
- Guia com selos;
- Guia com o visual da Área e a revisão A a I;
- Guia com cor (versão D) e melhorias da revisão;
- Área: política de privacidade nova e dois travessões a menos.

### Produção conferida em 14/11/2026

| Ambiente | Estado / versão |
| --- | --- |
| Site | `https://psico-mateus.github.io/` |
| Guia | `https://psico-mateus.github.io/guia-emocoes/` |
| Área oficial | `https://area-do-paciente.psico-mateus.workers.dev/` |
| Link antigo compatível | `https://registros.psico-mateus.workers.dev/` |
| GitHub Pages | fonte `main`, `/`, build `legacy` (conferido em 27/10) |
| `origin/main` | `bd7c7f2` (site, Guia, testes, `curriculo.pdf`, verificação do Google e o redirecionamento do protótipo) |
| Worker oficial `area-do-paciente` | `336934a6-674c-49b5-a8dc-f1ab85362a89`, 100% |
| Worker legado/API `registros` | `67451734-6987-417b-9a3e-9e44bdfbb85c`, 100% |
| SW dos dois portais | HTTP 200, ID `f6067844ef8da627` |

Versões anteriores, para rollback de código/assets: oficial
`b4d5f0e5-13ee-48ce-bade-b0700ff2d139`, legado
`810130e2-0c03-42a5-ad3f-49e65456e506` (aviso de crise, 13/11, build
`9b070ada831f7784`, fonte `e6e52e4`). Antes delas: `816bc297-…`/`96f8e168-…`
(13/11, `ff1cede`) e `149496d9-…`/`4f4b37f6-…` (22/10, `7f7f7c2`). Um retorno
de código não desfaz a ciência do aviso já gravada nem devolve conta excluída.
Consultar de novo as versões ativas antes de qualquer publicação ou retorno.
O workflow remoto `pages-build-deployment` pertence ao Pages e executa em
`main`; não há workflow de deploy versionado. Não configurar CI que publique
todas as branches.

### Arquitetura que NÃO deve mudar como efeito da troca de computador

- Raiz + `guia-emocoes/`: GitHub Pages, sem build de framework.
- `portal-production/`: React/Next/Vinext, Cloudflare Worker + D1 + Drizzle.
- `wrangler.jsonc`: `area-do-paciente`, API em modo `proxy`, service binding
  `LEGACY_PORTAL=registros`.
- `wrangler.legacy.jsonc`: `registros`, API em modo `local`; mantém os segredos
  necessários às contas existentes e o mesmo D1 `psico-mateus-registros`.
- Mesmo conjunto de contas nos dois links, mas cookies/sessões de navegador
  separados por domínio. Não transformar o legado em redirecionamento simples.
- `portal-prototipo/` é histórico, não o aplicativo de produção nem a primeira
  opção para desenvolver; não confundir seu servidor com `portal-production/`.

## 3. Branches e materiais preservados

- A branch compartilhada nasceu de `cbe3c43` (antiga
  `agent/refinos-inclusivos-20261014`) e contém todo o trabalho do portal.
  Não fazer merge cego de `main` nela, nem enviá-la a `main`.
- Branches `arquivo/*` no GitHub são preservação histórica, **não mesclar
  automaticamente**: `arquivo/auditoria-final-portal` (`bf8583d`),
  `arquivo/sites-portal-release` (`34b3b84`, raiz independente) e
  `arquivo/site-local-mac-20261027` (`6cb6ac0`, três alterações editoriais em
  `index.html`, `cuidados/` e `privacidade/`; ver pendência 5).
- O inventário completo de 27/10 (27 branches locais, 72 commits inéditos,
  checkouts antigos do Mac) está na seção 3 do arquivo de histórico.
- O código e os históricos arquivados foram verificados por caminhos e padrões
  de credenciais antes do envio; nada foi identificado. Não é garantia absoluta
  nem pentest.

## 4. Alternar entre Mac e Windows — rotina obrigatória

### Antes de começar no destino (árvore limpa)

```sh
git status --short --branch
git fetch origin
git switch trabalho/continuidade-mac-windows
git pull --ff-only origin trabalho/continuidade-mac-windows
git log -3 --oneline
```

Se a branch ainda não existir localmente, em vez do `switch` acima:

```sh
git switch --track origin/trabalho/continuidade-mac-windows
```

Se `status` mostrar trabalho local ou `pull --ff-only` recusar divergência,
**não usar reset, force-push ou sobrescrita**. Salvar o lado local em uma branch
própria/commit seguro, conferir os dois históricos e combinar com revisão.
Não executar `git clean` para "resolver" ambiente.

### Antes de desligar/sair do computador de origem

1. Atualizar este arquivo com realizado, pendente e testes/limitações.
2. Revisar alterações e arquivos novos, sem adicionar ambientes/exports/logs.
3. Fazer staging explícito dos arquivos seguros e commit descritivo.
4. Executar na branch de trabalho:

```sh
git diff --check
git status --short --branch
git push origin trabalho/continuidade-mac-windows
git rev-parse HEAD
git ls-remote origin refs/heads/trabalho/continuidade-mac-windows
```

O SHA local deve coincidir com o remoto, e a árvore deve estar limpa. **Commit
local ou stash não basta**: sem push bem-sucedido, o Windows não recebe o trabalho.
Depois dessa confirmação, o Mac pode ser desligado. Não depende de localhost,
sessão do Safari, processo aberto ou acesso remoto ao Mac.

### Trabalho simultâneo

Cada computador/tarefa cria branch própria a partir da compartilhada atualizada:

```sh
git switch -c tarefa/windows-descricao
# No Mac, usar outro nome: tarefa/mac-descricao
# editar, testar, atualizar CONTINUIDADE.md, staging explícito e commit
git push -u origin tarefa/windows-descricao
```

Depois, um responsável atualiza a branch compartilhada com árvore limpa,
faz merge normal da branch revisada, resolve conflitos preservando ambos os
trabalhos, testa e envia. Se preferir PR, a base é a branch compartilhada, **não
`main`**. Não fazer rebase/force de branches já compartilhadas. Combinar código
não autoriza publicar; o lote combinado precisa de validação e aprovação final.

## 5. Instalação em uma máquina nova

Versões conferidas nesta etapa: **Node 24.22.1**, **pnpm 11.25.0**, Git.
`.nvmrc` registra Node; `packageManager` nos dois manifestos registra pnpm.
Não atualizar dependências/lockfiles por hábito. O mínimo antigo declarado pelo
portal não substitui o ambiente conhecido, especialmente para `node:sqlite` e TS.

Instalar Git e Node no sistema escolhido. Se pnpm ainda não estiver disponível:

```sh
npm install --global pnpm@11.25.0
node --version
pnpm --version
git --version
```

Autenticar GitHub separadamente em cada computador, usando o acesso que permite
escrita neste repositório. Login no Safari não equivale necessariamente ao Git
do terminal. Não copiar tokens/cookies nem colocá-los na URL do remoto.
Se Git ainda não tiver identidade de commit, configurar `user.name` e
`user.email` nessa máquina (pode usar o endereço noreply do GitHub); esses campos
não são senha/token. Não copiar o arquivo global de credenciais do Mac.

### Clone — comandos iguais em terminal Mac e PowerShell

Escolher uma pasta própria para código, sem sincronizar `node_modules` por
OneDrive/iCloud. Não usar os caminhos absolutos do Mac no Windows.

```sh
git clone --branch trabalho/continuidade-mac-windows https://github.com/psico-mateus/psico-mateus.github.io.git
cd psico-mateus.github.io
pnpm install --frozen-lockfile
pnpm --dir portal-production install --frozen-lockfile
pnpm exec playwright install chromium webkit
pnpm --dir portal-production setup:local
```

Instalar **na raiz e no portal**: testes do portal usam Playwright instalado na
raiz. Não copiar `node_modules`, `.wrangler`, builds ou bancos do outro sistema.
Os lockfiles e `portal-production/pnpm-workspace.yaml`/overrides/`allowBuilds`
devem ser preservados. O setup local cria segredos novos e sintéticos só quando
`.env.local` não existe; não imprime valores nem sobrescreve ambiente existente.
Se o PowerShell bloquear o shim `pnpm.ps1`, usar `pnpm.cmd` no lugar de `pnpm`,
sem desativar a política global de segurança.

### Windows: escolha recomendada e limitação honesta

- Os atalhos `dev`, `start`, `build`, `build:worker` usam Node sem sintaxe
  `VAR=valor comando`, compatíveis em desenho com o shell nativo do Windows.
- Na preparação original do Mac não houve execução física no Windows. A
  validação parcial nativa de 27/10 e 30/10 está no arquivo de histórico; não ampliá-la para suíte
  completa, WSL2 ou dependências atualizadas em 28/10 ainda sem teste físico lá.
- A suíte completa inclui testes/runner de integração isolada ainda dependentes
  de caminhos, symlinks e gerenciamento de processos Unix. **Para a validação
  completa, usar WSL2**, em vez de remover guardas ou mascarar falhas nativas.
- No Windows nativo, desenvolvimento, lint, tipos e build são os atalhos
  básicos preparados; verificar seu resultado real nessa máquina. Não considerar
  aprovação Mac ou simulação de argumentos Windows como teste físico.

Com WSL2 já instalado, abrir `wsl.exe` e fazer **um clone dentro de `~/projetos/`**
com Git/Node/pnpm Linux, executando os comandos de instalação acima nesse shell.
Usar esse checkout como o ambiente Windows de trabalho/testes. Se também houver
um clone nativo, são duas cópias: não compartilhar `node_modules` e sincronizar
código por Git. O caminho pode ser visto com `wslpath -w "$PWD"`; comandos Linux
devem rodar no WSL, não em Node do Windows sobre dependências Linux.
Instalação/ativação de WSL2 pode exigir administrador/reinício; não executada aqui.
Se faltarem bibliotecas de navegador no Linux/WSL, o comando
`pnpm exec playwright install --with-deps chromium webkit` instala também
dependências de sistema e pode exigir permissão de administrador. Não foi
executado aqui nem é necessário copiá-las do Mac.

## 6. Configuração local — nomes, nunca valores reais

| Item ignorado/configuração | Uso |
| --- | --- |
| `portal-production/.env.local` | desenvolvimento sintético de cada computador |
| `APP_SECRET` | segredo local sintético independente; NÃO reutilizar o de produção |
| `SETUP_SECRET` | setup local sintético; NÃO copiar o administrativo |
| `PUBLIC_SITE_URL`, `GUIDE_URL` | URLs públicas, presentes no exemplo |
| `.env.production.local` existente no Mac | privado/ignorado; não transportar por Git |
| `PORTAL_TEST_PERSIST_PATH` | estado local descartável separado, nunca banco de produção |
| `WRANGLER_LOG_PATH`, `WRANGLER_WRITE_LOGS`, `MINIFLARE_REGISTRY_PATH` | caminhos/controle local de ferramentas, não credenciais |
| `CLOUDFLARE_INCLUDE_PROCESS_ENV=true` | somente servidor sintético isolado, conforme runner |
| `CLOUDFLARE_PUBLIC_DEPLOY=1` | build público via script, não executa deploy |
| autenticação GitHub/Cloudflare | própria de cada máquina; não versionar armazenamento OAuth |

O ambiente novo não terá as contas locais do Mac; **credenciais de produção não
devem ser usadas em localhost**. Os testes HTTP/D1 criam suas próprias contas.
O D1 real e seus segredos continuam no Cloudflare e não precisam ser copiados
para desenvolver. Não rotacionar `APP_SECRET` de produção por trocar de PC.
Não exportar/copiar o D1 nem credenciais como parte deste fluxo.

Usar `.local/`, `backups-locais/`, `exportacoes-locais/` somente para materiais
privados que precisem permanecer locais; essas pastas são ignoradas. Não tratar
GitHub como backup clínico. Chaves/certificados, HARs, dumps, logs, arquivos de
ambiente, SQLite e artefatos estão protegidos pelo ignore; ainda revisar staging.

## 7. Desenvolvimento e testes

### Site e Guia — raiz, Mac/PowerShell/WSL

```sh
node tests/static-server.mjs
```

Abrir `http://127.0.0.1:4173/` e `/guia-emocoes/`. Outra janela de terminal:

```sh
pnpm test
pnpm test:guide-scroll
```

O Playwright pode reutilizar a porta 4173; conferir que é o projeto certo, não
outro servidor antigo. Não abrir por `file://` para testar PWA/links.

### Portal — dentro de `portal-production`

```sh
pnpm dev --host 127.0.0.1 --port 4440
```

Abrir `http://127.0.0.1:4440/`. Servidor/cookies/banco são locais. Outra janela:

```sh
pnpm lint
pnpm typecheck
pnpm build:worker
pnpm test
pnpm test:integration:isolated
pnpm test:restore-local
pnpm test:smoke-public
```

`test` inclui tipos, build sanitizado e testes gerais. Integração HTTP/D1 e ensaio
de restauração usam dados sintéticos em TMP; usar Mac/WSL2 enquanto as limitações
nativas não forem corrigidas/testadas. Não executar `test:integration` manual
com banco ou credenciais habituais: preferir o runner `:isolated`, que não herda
ambientes privados e recusa produção. `smoke-public` só faz GETs públicos; não
prova login real nem autoriza criação de conta de teste no banco real.

### Interface com API totalmente simulada, servidor 4440 já aberto

Mac/zsh ou WSL, a partir do portal:

```sh
PORTAL_RECORDS_UI_BASE_URL=http://127.0.0.1:4440 PORTAL_RECORDS_UI_BROWSER=webkit PORTAL_RECORDS_UI_OUTPUT="$TMPDIR/psico-records-webkit" node --test tests/patient-records-ui.test.mjs
PORTAL_PROFESSIONAL_HISTORY_UI_BASE_URL=http://127.0.0.1:4440 PORTAL_PROFESSIONAL_HISTORY_UI_BROWSER=webkit PORTAL_PROFESSIONAL_HISTORY_UI_OUTPUT="$TMPDIR/psico-professional-webkit" node --test tests/professional-history-ui.test.mjs
```

No WSL, se `TMPDIR` não estiver definido, definir antes `export TMPDIR=/tmp`.
Para Chromium, trocar motor e pasta de saída. PowerShell nativo, se validando UI:

```powershell
$env:PORTAL_RECORDS_UI_BASE_URL = "http://127.0.0.1:4440"
$env:PORTAL_RECORDS_UI_BROWSER = "webkit"
$env:PORTAL_RECORDS_UI_OUTPUT = Join-Path $env:TEMP "psico-records-webkit"
node --test tests/patient-records-ui.test.mjs
Remove-Item Env:PORTAL_RECORDS_UI_BASE_URL, Env:PORTAL_RECORDS_UI_BROWSER, Env:PORTAL_RECORDS_UI_OUTPUT
```

Demais famílias: `PORTAL_HOME_UI_*`, `PORTAL_ACCOUNT_UI_*`, `PORTAL_MAP_UI_*`,
`PORTAL_NOTICES_UI_*`, `PORTAL_RESOURCES_UI_*`, `PORTAL_PROFESSIONAL_HISTORY_UI_*`.
Confirmar os nomes no topo de cada teste. Visualizações versionadas usam origem/
motor profissional, mas saída `PORTAL_ENTRY_VIEW_UI_OUTPUT`. Definir saídas no
TMP do sistema; não copiar caminhos `/Users/mateus/...` nem usar `/tmp` nativo
como se fosse Linux. Testes UI não aceitam URL de produção.

## 8. Últimos testes e limitações conhecidas

### Validação mais recente — 13/11/2026, Mac, commit `ff1cede`

Só dados sintéticos, APIs simuladas nas telas e zero acesso à produção.

| Etapa | Resultado |
| --- | --- |
| Site e Guia, `pnpm test` (Chromium desktop e mobile, WebKit mobile) | 163 aprovados, 59 skips condicionais, 0 falhas |
| Portal, `pnpm lint` | aprovado |
| Portal, `pnpm test` (tipos, build sanitizado, testes gerais) | 327/327 |
| Portal, `pnpm test:integration:isolated` | 309 verificações, 9 migrações só locais, restart e relogin preservados |
| Portal, `pnpm test:restore-local` | 15 tabelas |
| Portal, `pnpm build:worker` | aprovado, sem `dist/server/.dev.vars` |
| Telas do portal, Chromium | 253/253 |
| Telas do portal, WebKit | 253/253 |
| Recuperação do autenticador (`mfa-recovery-ui`) | 4/4 |
| `pnpm test:smoke-public`, depois da publicação | site, Guia, portais e health HTTP 200; HTTP→HTTPS 308; zero login ou escrita |

Telas por família, em cada motor: conta 28, início 21, mapa 38, avisos 38,
registros 73, recursos 13, histórico profissional 38, visualizações versionadas 4.

Audit de 13/11: raiz 0; portal `--prod` 0; portal completo 1 moderado de
desenvolvimento (pendência 3 da seção 1). Audit não é pentest: não declarar o
portal "sem vulnerabilidades".

Resultados anteriores (22/10, 27/10, 28/10, 30/10, 04/11 e a sessão na nuvem de
13/11), com as falhas reproduzidas antes de cada correção, estão no arquivo de
histórico e em `portal-production/docs/`.

### Limitações reais

1. Nenhum teste automatizado substitui iPhone/Safari, Android, VoiceOver/NVDA,
   zoom e PWA instalada em aparelho físico.
2. Windows nativo (30/10, antes de o PC ser formatado): lint, tipos, build e
   smoke HTTP aprovados; testes selecionados 20 aprovados/1 skip (symlink exige
   permissão). Suíte completa, integração e telas nunca rodaram lá.
3. Sessões na nuvem não têm WebKit nem login do Cloudflare; o download de
   navegadores do Playwright é bloqueado nesse ambiente.
4. O painel de navegador do app do Claude não dispara de forma confiável o
   `IntersectionObserver` em viewport emulado. Para comportamento visual, confiar
   no Playwright, não em captura desse painel.
5. Skips condicionais da suíte pública escolhem o projeto certo para cada
   cenário; não são falhas escondidas. Não somar retestes ao total de casos.
6. GitHub não é cópia do estado do navegador, de bancos de teste ou de dossiês
   privados. Capturas e logs sintéticos ficam só em TMP.
7. Relatórios antigos de dependências são históricos; o resultado atual é o
   descrito acima.

## 9. Publicação futura — requer aprovação, não executar para sincronizar

**Não usar o atalho `pnpm deploy:worker`**: ele não descreve o envio validado dos
dois Workers. Não executar migrações, troca de segredos ou restauração de D1
para publicar refinos de interface. Nada disso foi solicitado nesta etapa.

Antes de enviar: branch limpa/revisada, testes relevantes, autorização explícita,
consulta nova das versões ativas de ambos os Workers e confirmação dos modos/
bindings. Autenticar Cloudflare nesta máquina, sem copiar login do Mac:

```sh
pnpm exec wrangler login
pnpm exec wrangler deployments list --config wrangler.jsonc --json
pnpm exec wrangler deployments list --config wrangler.legacy.jsonc --json
pnpm build:worker
```

Publicar a partir de **snapshot fora do checkout** contendo somente `dist/` e
as duas configurações originais. Comparar recursivamente os arquivos e conferir
ausência de `.env`, bancos, credenciais e symlinks antes de qualquer upload.
Não usar a configuração gerada em `.wrangler/deploy/config.json` pelo Vite.

Mac/zsh, dentro de `portal-production`, exemplo de preparação (sem deploy):

```sh
PORTAL="$PWD"
SNAPSHOT=$(mktemp -d "${TMPDIR:-/tmp}/psico-publicacao.XXXXXX")
cp -R dist "$SNAPSHOT/dist"
cp wrangler.jsonc wrangler.legacy.jsonc "$SNAPSHOT/"
WRANGLER="$PORTAL/node_modules/.bin/wrangler"
cd "$SNAPSHOT"
"$WRANGLER" deploy --config wrangler.legacy.jsonc --dry-run --keep-vars
"$WRANGLER" deploy --config wrangler.jsonc --dry-run --keep-vars
```

PowerShell, dentro de `portal-production`, equivalente (sem deploy):

```powershell
$Portal = (Get-Location).Path
$Snapshot = Join-Path $env:TEMP ("psico-publicacao-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $Snapshot | Out-Null
Copy-Item -Recurse dist (Join-Path $Snapshot "dist")
Copy-Item wrangler.jsonc, wrangler.legacy.jsonc $Snapshot
$Wrangler = Join-Path $Portal "node_modules\.bin\wrangler.cmd"
Set-Location $Snapshot
& $Wrangler deploy --config wrangler.legacy.jsonc --dry-run --keep-vars
& $Wrangler deploy --config wrangler.jsonc --dry-run --keep-vars
```

Após aprovar snapshot/dry-runs e autorização de publicação, remover `--dry-run`
dos dois comandos correspondentes: **legado primeiro**, conferir saúde/sessão/SW,
depois principal. Preservar `--keep-vars` e segredos já cadastrados; não enviar
segredos locais sintéticos. Não copiar toda a pasta de desenvolvimento ao snapshot.

Registrar novos IDs, SHA da fonte, fingerprint e versões anteriores. Retorno
apenas se necessário: mesmo executável/config, `rollback ID_ANTERIOR --config
ARQUIVO --yes --message "motivo"`, principal e legado conforme o problema.
**Retorno de código/assets não é restauração de banco**; nunca apagar dados novos.
Voltar ao portal e executar `pnpm test:smoke-public`, GET de `/api/portal/session`
anônimo e `/sw.js` dos dois links. Testes autenticados devem usar ambiente local
sintético, não pacientes reais. Atualizar este documento e o registro de release.

Site/Guia têm fluxo separado: rever diff/testes públicos e enviar somente os
arquivos públicos aprovados para `main`. Não fazer merge integral desta branch
na `main` para publicar ou transportar os scripts do portal.


## 10. Próximo início em cada ambiente

Em qualquer um: abrir o repositório, ler este arquivo e `AGENTS.md`, e seguir a
seção 4 (no Claude Code, `/retomar`). Não reimplementar o que já está publicado.

- **Mac:** pronto. Node em `~/.local/opt/node-v24.22.1-darwin-arm64` (já no
  `~/.zprofile`), dependências, navegadores do Playwright, ambiente sintético e
  login do Cloudflare. É o computador indicado para validar tudo e publicar.
- **Windows:** o PC foi formatado em novembro; começar pela seção 5 como máquina
  nova. Equipamento: ASUS PRIME B450M-GAMING/BR, Ryzen 5 3600. O WSL2 recusou
  instalar o Ubuntu com `HCS_E_HYPERV_NOT_INSTALLED` porque a virtualização
  estava desligada no firmware. Passo físico do Matt, se quiser a suíte completa
  lá: reiniciar, entrar no BIOS com **Del** (F7 para o modo avançado),
  **Advanced → CPU Configuration → SVM Mode → Enabled**, salvar com **F10**
  ([guia ASUS](https://www.asus.com/pt/support/faq/1045141/),
  [diagnóstico Microsoft](https://learn.microsoft.com/en-us/windows/wsl/troubleshooting)).
  Depois, `wsl --install -d Ubuntu-24.04` e clone dentro do Linux. Não usar
  WSL1 nem desativar guardas. Enquanto isso, usar o Mac.
- **Nuvem (Claude Code):** serve para editar e rodar lint, testes gerais e
  integração isolada. Sem WebKit e sem Cloudflare: não valida telas no Safari e
  não publica.

Ao terminar em qualquer ambiente: registrar a sessão na seção 1, commit e push
na branch de trabalho, e confirmar que o SHA local é igual ao remoto.
