/* eslint-disable @next/next/no-html-link-for-pages */
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacidade",
  description: "Como a Área do paciente trata seus dados.",
};

export default function PrivacyPage() {
  return (
    <main className="dashboard privacy-page" id="conteudo" tabIndex={-1}>
      <a className="privacy-back" href="/">← Voltar à Área do paciente</a>
      <header className="privacy-hero">
        <p className="eyebrow">AVISO DE PRIVACIDADE</p>
        <h1>
          Seus registros, <em>suas escolhas.</em>
        </h1>
        <p className="lead">Versão de 13 de dezembro de 2026.</p>
      </header>
      <details className="privacy-toc">
        <summary>Neste aviso</summary>
        <nav aria-label="Neste aviso">
          <ol>
            <li><a href="#quem-e-responsavel">Quem é responsável</a></li>
            <li><a href="#o-que-este-espaco-guarda">O que este espaço guarda</a></li>
            <li><a href="#para-que-os-dados-sao-usados">Para que os dados são usados</a></li>
            <li><a href="#quem-pode-ver">Quem pode ver</a></li>
            <li><a href="#revisao-de-um-pensamento">Revisão de um pensamento</a></li>
            <li><a href="#meu-mapa">Meu mapa</a></li>
            <li><a href="#avisos-individuais">Avisos individuais</a></li>
            <li><a href="#conteudos-de-apoio-e-buscas">Conteúdos de apoio e buscas</a></li>
            <li><a href="#onde-os-dados-ficam">Onde os dados ficam</a></li>
            <li><a href="#por-quanto-tempo">Por quanto tempo</a></li>
            <li><a href="#seus-controles">Seus controles</a></li>
            <li><a href="#quando-o-acompanhamento-ou-o-acesso-termina">Quando o acompanhamento ou o acesso termina</a></li>
            <li><a href="#como-exercer-seus-direitos">Como exercer seus direitos</a></li>
            <li><a href="#mudancas-neste-aviso">Mudanças neste aviso</a></li>
            <li><a href="#limites-importantes">Limites importantes</a></li>
            <li><a href="#contato">Contato</a></li>
          </ol>
        </nav>
      </details>
      <section className="panel stack privacy-body">
        <h2 id="quem-e-responsavel">Quem é responsável</h2>
        <p>
          Mateus Ribeiro Marcos, psicólogo, CRP 08/38930, é o responsável por
          este espaço e pelas decisões sobre os dados guardados nele.
        </p>
        <h2 id="o-que-este-espaco-guarda">O que este espaço guarda</h2>
        <p>
          Ao criar uma conta, são guardados um identificador técnico do seu
          e-mail, seu nome de preferência, credenciais protegidas, os registros
          que você escrever, as revisões opcionais que salvar junto deles e o
          conteúdo que decidir guardar no “Meu mapa”, além dos avisos individuais
          enviados por Mateus e da data em que você os marcar como lidos. O e-mail não é armazenado
          em texto legível.
        </p>
        <h2 id="para-que-os-dados-sao-usados">Para que os dados são usados</h2>
        <p>
          Os dados servem para manter seu acesso, organizar seu histórico e
          permitir que você compartilhe registros ou temas específicos do “Meu
          mapa” com Mateus Ribeiro Marcos. Eles não são usados para publicidade, venda de dados, diagnóstico
          automático ou treinamento de inteligência artificial. As quantidades de
          registros privados e compartilhados ajudam a entender se o recurso está
          sendo utilizado e se continua fazendo sentido para você, sem mostrar o
          conteúdo dos registros privados.
        </p>
        <h2 id="quem-pode-ver">Quem pode ver</h2>
        <p>
          Cada novo registro nasce privado. Mateus só vê o conteúdo quando você
          escolhe “Compartilhar com Mateus”. Você pode retirar esse compartilhamento
          depois. No painel profissional, ele pode ver quantos registros de cada
          paciente estão compartilhados ou privados, mas não vê título, emoção,
          data nem qualquer parte do conteúdo dos privados. O texto continua
          pertencendo a você e não pode ser editado no acesso profissional. Quando
          Mateus conclui deliberadamente a visualização de um registro compartilhado,
          o portal guarda a data dessa confirmação. Essa informação também aparece
          para você no próprio registro e não significa resposta ou acompanhamento
          em tempo real.
        </p>
        <h2 id="revisao-de-um-pensamento">Revisão de um pensamento</h2>
        <p>
          Você pode salvar uma revisão opcional junto de um registro. Ela segue a
          mesma privacidade do registro: continua privada enquanto ele estiver
          privado e fica visível para Mateus apenas quando o registro estiver
          compartilhado. Retirar o compartilhamento interrompe o acesso ao registro
          e à revisão. Excluir o registro também exclui a revisão anexada. O texto
          original do registro não é substituído.
        </p>
        <h2 id="meu-mapa">Meu mapa</h2>
        <p>
          As respostas, observações, síntese e posição de leitura do “Meu mapa”
          são salvas de forma privada na sua conta para você continuar depois.
          Nada do mapa é compartilhado automaticamente. Você pode escolher um
          tema específico e compartilhar uma cópia das respostas e observações
          daquele tema com Mateus. A síntese geral continua privada, assim como os
          demais temas. Alterações posteriores só aparecem quando você compartilha a
          versão atual do tema novamente. Você pode parar de compartilhar a qualquer momento;
          isso apaga a cópia compartilhada e interrompe o acesso profissional.
          Mateus apenas lê e pode confirmar a visualização, sem editar, interpretar
          automaticamente ou transformar o conteúdo em prontuário. Você pode limpar
          todo o mapa pelo próprio recurso; excluir a conta também remove esse conteúdo.
        </p>
        <h2 id="avisos-individuais">Avisos individuais</h2>
        <p>
          Mateus pode deixar um aviso destinado apenas a você, por exemplo, uma
          orientação sobre o uso deste espaço. Os avisos ficam disponíveis no
          início da sua área e no painel de Mateus, durante o vínculo ativo.
          Você escolhe quando marcar um aviso como lido; abrir a página não registra
          uma leitura automaticamente. Mateus pode consultar essa confirmação e
          retirar um aviso, apagando seu texto. Não há respostas ou conversa por
          aqui, e nenhum texto do aviso aparece em notificações do aparelho.
        </p>
        <h2 id="conteudos-de-apoio-e-buscas">Conteúdos de apoio e buscas</h2>
        <p>
          A área “Leitura complementar” reúne materiais de psicoeducação. O portal
          não guarda quais conteúdos você abriu, as palavras que pesquisou nem
          os filtros que utilizou. Essas informações não aparecem no painel
          profissional e não entram na cópia dos seus dados.
        </p>
        <h2 id="onde-os-dados-ficam">Onde os dados ficam</h2>
        <p>
          Os dados são guardados em serviços de nuvem da empresa Cloudflare, que
          podem armazená-los fora do Brasil. A conexão com este espaço é
          protegida. Senhas e códigos de recuperação são guardados de um modo que
          não permite a leitura, e o e-mail não é guardado em texto legível.
        </p>
        <p>
          Os textos dos registros, das revisões, do “Meu mapa” e dos avisos ficam
          guardados de forma cifrada no banco de dados: quem tivesse uma cópia do
          banco não conseguiria lê-los. A chave fica no mesmo serviço de nuvem,
          então essa proteção não vale contra quem administra a conta do sistema.
          No uso normal, Mateus só vê o que você compartilha, como descrito acima.
          Como administrador técnico do sistema, porém, ele tem meios de acessar
          os dados para manutenção. Ele se compromete a não usar esse acesso para
          ler conteúdo que você não compartilhou.
        </p>
        <h2 id="por-quanto-tempo">Por quanto tempo</h2>
        <p>
          A conta e os registros permanecem guardados enquanto a conta existir,
          inclusive depois de o acesso ser desativado, porque o acompanhamento
          pode ser retomado. Eles são apagados quando você exclui a conta, quando
          pede a exclusão a Mateus ou quando ele decide excluí-la. Depois de uma
          exclusão, cópias automáticas de segurança do banco de dados podem manter
          os dados por até 30 dias, até serem descartadas. Logs técnicos sem o
          conteúdo clínico são mantidos por até 180 dias.
        </p>
        <h2 id="seus-controles">Seus controles</h2>
        <p>
          Na área “Conta e privacidade”, você pode baixar uma cópia dos dados básicos
          da conta, dos registros e das revisões anexadas, do rascunho completo do
          “Meu mapa”, das partes do mapa que estiverem compartilhadas e dos avisos
          que ainda estiverem disponíveis para você. Ela também
          informa quando Mateus marcou
          um conteúdo compartilhado como visualizado, com a explicação de que isso não
          significa resposta nem acompanhamento em tempo real. A cópia não inclui senha,
          códigos de recuperação, sessões ou credenciais. Você também pode
          alterar sua senha, gerar novo código de recuperação, encerrar a conta em
          todos os dispositivos, controlar os compartilhamentos e excluir
          permanentemente sua conta, seus registros, seu mapa e seus avisos.
        </p>
        <p>
          Se você perder a senha e o código de recuperação, pode pedir a Mateus uma
          recuperação assistida. O novo código temporário substitui o anterior e
          encerra as sessões abertas da conta.
        </p>
        <h2 id="quando-o-acompanhamento-ou-o-acesso-termina">Quando o acompanhamento ou o acesso termina</h2>
        <p>
          O acesso à Área do paciente pode ser desativado quando o acompanhamento
          termina. Isso encerra as sessões abertas e impede novas entradas, mas não
          apaga automaticamente a conta nem os registros. Com o vínculo encerrado,
          Mateus deixa de acessar também os registros que estavam compartilhados,
          e as cópias compartilhadas do “Meu mapa” são apagadas. Os avisos também
          deixam de estar acessíveis; seu conteúdo permanece vinculado à conta até
          ser retirado por Mateus ou até a exclusão da conta.
          Para pedir uma cópia ou a exclusão dos dados depois da desativação, use os
          meios de contato indicados abaixo.
        </p>
        <h2 id="como-exercer-seus-direitos">Como exercer seus direitos</h2>
        <p>
          Além dos controles disponíveis na própria conta, você pode pedir
          confirmação sobre o tratamento dos dados, acesso, correção das informações
          de identificação ou exclusão dos dados da Área do paciente. Entre em
          contato pelos meios disponíveis no site profissional e informe que o
          pedido é sobre a Área do paciente. Para evitar que dados sejam entregues ou
          alterados para outra pessoa, Mateus poderá confirmar sua identidade antes
          de atender ao pedido.
        </p>
        <h2 id="mudancas-neste-aviso">Mudanças neste aviso</h2>
        <p>
          Quando este aviso mudar, a Área do paciente mostra um comunicado na sua
          página inicial, com a data da nova versão. A versão anterior era de 14 de
          novembro de 2026.
        </p>
        <h2 id="limites-importantes">Limites importantes</h2>
        <p>
          Este recurso é destinado a maiores de 18 anos e não é acompanhado em
          tempo real. Ele não substitui atendimento de urgência, prontuário clínico
          ou contato direto com o profissional.
        </p>
        <h2 id="contato">Contato</h2>
        <p>
          Para dúvidas sobre este espaço ou sobre seus dados, use os meios de
          contato disponíveis no{" "}
          <a href="https://psico-mateus.github.io/">site profissional</a>.
        </p>
      </section>
    </main>
  );
}
