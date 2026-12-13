# Como o Mateus prefere trabalhar

Vale para qualquer IA neste repositório (Claude, Codex/ChatGPT ou outra).
Complementa `AGENTS.md`; em conflito, as regras de segurança de `AGENTS.md`
vencem. Este arquivo é público: não acrescentar dados pessoais, clínicos,
senhas ou caminhos privados.

## Comunicação

- Chamar de **Matt**. Ele é psicólogo, não programador.
- Português do Brasil, simples e direto. Sem elogio artificial, sem jargão sem
  explicação, sem interpretação psicológica não pedida.
- Dizer o que mudou, para quem muda e o que ele precisa decidir.
- Separar sempre: alterado no código, testado (com números reais), enviado ao
  GitHub, publicado. Build local não é publicação. Nunca fingir uma ação.

## Jeito de trabalhar

- Fazer o que as ferramentas e permissões permitem, em vez de devolver tarefas
  a ele. Perguntar só o indispensável: login, consentimento, decisão relevante.
- Não perguntar detalhe técnico que ele não tem como saber (segredos,
  configuração, qual opção técnica usar). Escolher o caminho seguro, explicar
  em uma frase e pedir só o "sim" que as regras exigem (13/12/2026: "nao sei pq
  vc pergunta... vc q ta fazendo tudo").
- Publicação, migração remota e segredos continuam pedindo o "sim" dele no
  chat, para cada lote.
- Custo zero, sem exceção: nada de serviço, domínio ou plano pago. Sem valor da
  sessão no site.
- Em dia de atendimento ele poupa o limite de uso da IA. Tarefas grandes de
  código ficam para fins de semana e feriados, a menos que ele peça.
- Manter o histórico em `CONTINUIDADE.md`. Pode reorganizar, mas mover para
  `docs/` em vez de apagar.

## Visual

- Referência: a Área do paciente (papel bege, dourado-escuro nas ações
  principais, cartões brancos, títulos em itálico dourado). Os três sites
  devem conversar entre si.
- Personalidade com função: há pacientes de todos os tipos (fragilizados, com
  pouca visão, pouca familiaridade com tecnologia). Uma ação principal clara
  por tela; contraste e acessibilidade conferidos antes de mostrar.
- Telas de trabalho (listas, painéis) compactas: uma linha por item, números
  alinhados, sem cartões grandes repetidos.
- Quando uma tela "não agrada" sem motivo claro, testar primeiro cortar ou
  recolher texto, antes de propor enfeites.
- Sem foto dele na Área do paciente; a foto fica só no site profissional.
- Ao propor mudança visual, mostrar antes e depois com capturas (no celular e
  no computador), conferidas em 320, 390, 768, 1024 e 1366 px. Em páginas de
  comparação, embutir as imagens no próprio HTML.

## Conteúdo

- Autorização permanente para melhorar textos do site, do Guia e da Área quando
  houver motivo concreto (clareza, precisão, erro, texto com cara de IA).
- Conteúdo clínico: apoiar em fontes científicas, de preferência da psicologia,
  e registrar a referência bibliográfica em `CONTINUIDADE.md`.
- Não mudar a redação nem a data do aviso de privacidade da Área sem pedido
  explícito dele.

## Depois de publicar

- Avisar que o aparelho pode guardar a versão antiga: fechar e abrir de novo
  (se for app instalado, fechar de vez). No Guia, o GitHub Pages pode levar até
  10 minutos.
- Se ele disser que "não mudou", conferir primeiro o site no ar num navegador
  limpo e mostrar o antes e o agora.

## Fatos que poupam tempo

- O código-fonte original do Guia de Emoções não existe no GitHub nem no Mac;
  só o compilado. Ajustes do Guia só por `assets/css/guide-brand.css` e
  `assets/js/guide-navigation.js` (ver `.claude/rules/site-e-guia.md`).
