import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("layout profissional: estilo próprio, explicação de revogar recolhida e termos simples", async () => {
  const [dashboard, css] = await Promise.all([
    read("../app/ProfessionalDashboard.tsx"),
    read("../app/professional-layout.css"),
  ]);
  assert.match(dashboard, /import "\.\/professional-layout\.css";/u);
  // A explicação continua inteira, mas começa fechada (sem o atributo open).
  assert.match(dashboard, /<details className="panel access-guidance">\s*<summary>O que acontece ao revogar\?<\/summary>/u);
  assert.match(dashboard, /“Excluir conta” em um acesso já revogado\./u);
  assert.doesNotMatch(dashboard, /secure-chip">MFA ativo/u);
  assert.match(dashboard, /secure-chip">Autenticador ativo/u);
  // A aba ativa usa o mesmo dourado-escuro das abas do paciente.
  assert.match(css, /\.professional-navigation button\.active \{\s*background: var\(--green-2\);\s*color: #fffdfa;/u);
  // Mesma ordem do Início do paciente: abas primeiro, depois o cartão do "Olá".
  const main = dashboard.slice(dashboard.indexOf('<main className="dashboard professional-dashboard" id="conteudo"'));
  assert.ok(main.indexOf("<ProfessionalNavigation") < main.indexOf('<section className="dashboard-hero professional">'));
  assert.doesNotMatch(dashboard, /ACESSO PROFISSIONAL|USO DO PORTAL|CONTROLE DE ACESSO/u);
  assert.match(css, /\.dashboard-hero\.professional \{[^}]*background: var\(--card\);/u);
  assert.match(css, /\.primary-button \{\s*border-color: var\(--green-2\);/u);
  // Só apresentação: nada de armazenamento nem de conteúdo clínico no CSS.
  assert.doesNotMatch(css, /content:\s*"[^"+−]{2,}"/u);
});
