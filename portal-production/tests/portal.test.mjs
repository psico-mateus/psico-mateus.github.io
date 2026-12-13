import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  PASSWORD_ITERATIONS,
  createInvitationCode,
  createRecoveryCode,
  derivePassword,
  decrypt,
  encrypt,
  passwordMatches,
  verifyTotp,
} from "../lib/crypto.ts";
import {
  clearSessionCookie,
  parseCookies,
  sessionCookie,
} from "../lib/session-cookie.ts";
import {
  filterAndSortPatients,
  filterPatientAccesses,
  invitationStatusLabel,
  latestPatientShareAt,
  normalizePatientSearch,
  sharedCountLabel,
  splitInvitations,
  unreadCountLabel,
} from "../app/professional-dashboard-data.ts";
import {
  filterAndSortPatientEntries,
  filterPatientEntries,
  isEntryShared,
  patientEntryViewStatus,
  patientEntryViewSummary,
  remainingCharactersNearLimit,
} from "../app/patient-dashboard-data.ts";
import { copyText } from "../app/copy-text.ts";
import {
  PortalRequestError,
  SLOW_MUTATION_NOTICE_MS,
  formatViewTimestamp,
  portalRequest,
  subscribeToSlowPortalMutations,
} from "../app/portal-client.ts";
import {
  secureTransportRedirect,
  withSecurityHeaders,
} from "../worker/security.ts";

test("production HTTP requests redirect permanently to HTTPS", async () => {
  const redirect = secureTransportRedirect(
    new Request(
      "http://area-do-paciente.psico-mateus.workers.dev/api/portal/session?origem=link",
    ),
  );

  assert.ok(redirect);
  assert.equal(redirect.status, 308);
  assert.equal(
    redirect.headers.get("location"),
    "https://area-do-paciente.psico-mateus.workers.dev/api/portal/session?origem=link",
  );
  assert.equal(
    redirect.headers.get("strict-transport-security"),
    "max-age=31536000",
  );
  assert.equal(await redirect.text(), "");
  assert.equal(
    secureTransportRedirect(
      new Request("https://area-do-paciente.psico-mateus.workers.dev/"),
    ),
    null,
  );
});

test("loopback HTTP remains available for isolated local development", () => {
  for (const url of [
    "http://localhost:3000/",
    "http://127.0.0.1:3000/",
    "http://[::1]:3000/",
  ]) {
    assert.equal(secureTransportRedirect(new Request(url)), null, url);
  }
});

test("security headers include HSTS without changing response semantics", async () => {
  const secured = withSecurityHeaders(
    new Response(JSON.stringify({ ok: true }), {
      status: 503,
      headers: { "content-type": "application/json" },
    }),
    "/api/portal/health",
  );

  assert.equal(secured.status, 503);
  assert.equal(
    secured.headers.get("strict-transport-security"),
    "max-age=31536000",
  );
  assert.equal(secured.headers.get("cache-control"), "no-store, max-age=0");
  assert.match(
    secured.headers.get("content-security-policy") ?? "",
    /frame-ancestors 'none'/u,
  );
  assert.deepEqual(await secured.json(), { ok: true });
});

test("portal requests translate connection and malformed-response failures", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => {
      throw new TypeError("fetch failed");
    };
    await assert.rejects(
      portalRequest("/entries"),
      (error) =>
        error instanceof PortalRequestError &&
        error.status === 0 &&
        error.message ===
          "Não foi possível se conectar. Verifique sua internet e tente novamente.",
    );

    globalThis.fetch = async () =>
      new Response("<html>resposta inesperada</html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    await assert.rejects(
      portalRequest("/entries"),
      (error) =>
        error instanceof PortalRequestError &&
        error.status === 502 &&
        error.message ===
          "A resposta do serviço não pôde ser lida. Tente novamente.",
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("slow mutations warn without aborting or repeating the request", async () => {
  const originalFetch = globalThis.fetch;
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const events = [];
  let timerCallback;
  let resolveFetch;
  let fetchCalls = 0;
  const unsubscribe = subscribeToSlowPortalMutations((pending) => {
    events.push(pending);
  });

  try {
    globalThis.setTimeout = (callback, delay) => {
      assert.equal(delay, SLOW_MUTATION_NOTICE_MS);
      timerCallback = callback;
      return 123;
    };
    globalThis.clearTimeout = () => {};
    globalThis.fetch = async () => {
      fetchCalls += 1;
      return await new Promise((resolve) => {
        resolveFetch = resolve;
      });
    };

    const request = portalRequest("/entries", {
      method: "POST",
      body: JSON.stringify({ title: "conteúdo sintético" }),
    });
    assert.equal(fetchCalls, 1);
    assert.deepEqual(events, []);
    timerCallback();
    assert.deepEqual(events, [true]);
    assert.equal(fetchCalls, 1);

    resolveFetch(new Response(null, { status: 204 }));
    await request;
    assert.deepEqual(events, [true, false]);
    assert.equal(fetchCalls, 1);
  } finally {
    unsubscribe();
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
});

test("read requests do not enter the slow-mutation tracker", async () => {
  const originalFetch = globalThis.fetch;
  const originalSetTimeout = globalThis.setTimeout;
  let timerCalls = 0;
  try {
    globalThis.setTimeout = (...args) => {
      timerCalls += 1;
      return originalSetTimeout(...args);
    };
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ entries: [] }), {
        headers: { "content-type": "application/json" },
      });
    await portalRequest("/entries");
    assert.equal(timerCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalSetTimeout;
  }
});

test("slow-mutation notice remains until every pending action finishes", async () => {
  const originalFetch = globalThis.fetch;
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const events = [];
  const timerCallbacks = [];
  const resolvers = [];
  const unsubscribe = subscribeToSlowPortalMutations((pending) => {
    events.push(pending);
  });

  try {
    globalThis.setTimeout = (callback) => {
      timerCallbacks.push(callback);
      return timerCallbacks.length;
    };
    globalThis.clearTimeout = () => {};
    globalThis.fetch = async () =>
      await new Promise((resolve) => {
        resolvers.push(resolve);
      });

    const first = portalRequest("/first", { method: "POST" });
    const second = portalRequest("/second", { method: "DELETE" });
    timerCallbacks.forEach((callback) => callback());
    assert.deepEqual(events, [true]);

    resolvers[0](new Response(null, { status: 204 }));
    await first;
    assert.deepEqual(events, [true]);

    resolvers[1](new Response(null, { status: 204 }));
    await second;
    assert.deepEqual(events, [true, false]);
  } finally {
    unsubscribe();
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
});

test("session cookies keep secure attributes and tolerate corrupted values", () => {
  const secureCookie = sessionCookie(
    new Request("https://area-do-paciente.psico-mateus.workers.dev/"),
    "token com espaço",
    300,
  );
  assert.equal(
    secureCookie,
    "portal_session=token%20com%20espa%C3%A7o; HttpOnly; SameSite=Strict; Path=/; Max-Age=300; Secure",
  );
  assert.doesNotMatch(
    sessionCookie(new Request("http://localhost:3000/"), "local", 60),
    /;\s*Secure/u,
  );
  assert.equal(
    clearSessionCookie(
      new Request("https://area-do-paciente.psico-mateus.workers.dev/"),
    ),
    "portal_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0; Secure",
  );

  assert.deepEqual(
    parseCookies(
      new Request("https://example.test/", {
        headers: {
          cookie: "portal_session=%E0%A4%A; preference=sim%20por%20favor",
        },
      }),
    ),
    {
      portal_session: "",
      preference: "sim por favor",
    },
  );
});

test("passwords are salted and verified", async () => {
  assert.equal(PASSWORD_ITERATIONS, 100_000);
  const record = await derivePassword("SenhaDeTeste123", undefined, 10_000);
  assert.equal(await passwordMatches("SenhaDeTeste123", record.salt, record.hash, record.iterations), true);
  assert.equal(await passwordMatches("SenhaErrada123", record.salt, record.hash, record.iterations), false);
});

test("password derivation stays compatible with PBKDF2-HMAC-SHA256", async () => {
  const record = await derivePassword("password", "c2FsdA", 1);
  assert.equal(record.hash, "Eg-2z_z4syxD5yJSVsT4N6hlSMkszDVICAWYfLcL4Xs");
});

test("public credentials use a dummy password record before rejecting unknown accounts", async () => {
  const route = await readFile(
    new URL("../app/api/portal/[...segments]/route.ts", import.meta.url),
    "utf8",
  );
  const login =
    route.match(/async function login[\s\S]*?(?=\nasync function register)/u)?.[0] ?? "";

  const recovery =
    route.match(
      /async function recoverAccount[\s\S]*?(?=\nasync function listEntries)/u,
    )?.[0] ?? "";

  assert.match(login, /user\?\.password_salt \?\? DUMMY_PASSWORD_SALT/u);
  assert.match(login, /user\?\.password_hash \?\? DUMMY_PASSWORD_HASH/u);
  assert.match(login, /user\?\.password_iterations \?\? PASSWORD_ITERATIONS/u);
  assert.equal(login.match(/passwordMatches\(/gu)?.length, 1);
  assert.match(login, /if \(!user \|\| !passwordValid\) throw genericError/u);
  assert.doesNotMatch(login, /if \(!user\) throw genericError/u);

  assert.match(recovery, /user\?\.recovery_salt \?\? DUMMY_PASSWORD_SALT/u);
  assert.match(recovery, /user\?\.recovery_hash \?\? DUMMY_PASSWORD_HASH/u);
  assert.match(recovery, /user\?\.password_iterations \?\? PASSWORD_ITERATIONS/u);
  assert.equal(recovery.match(/passwordMatches\(/gu)?.length, 1);
  assert.match(
    recovery,
    /if \(!user \|\| user\.status !== "active" \|\| !recoveryCodeValid\) throw genericError/u,
  );
  assert.doesNotMatch(recovery, /if \(!user \|\| user\.status !== "active"\) throw genericError/u);
});

test("TOTP accepts an RFC vector once and blocks replay", async () => {
  const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  const first = await verifyTotp(secret, "287082", null, 59_000);
  assert.equal(first.valid, true);
  assert.equal(first.counter, 1);
  assert.equal((await verifyTotp(secret, "287082", 1, 59_000)).valid, false);
});

test("professional MFA counters are consumed with compare-and-set", async () => {
  const route = await readFile(
    new URL("../app/api/portal/[...segments]/route.ts", import.meta.url),
    "utf8",
  );

  assert.match(route, /async function consumeActiveTherapistTotpCounter/u);
  assert.match(
    route,
    /totp_enabled = 1 AND last_totp_counter IS \?/u,
  );
  assert.match(route, /return result\.meta\.changes === 1/u);
  assert.match(
    route,
    /status = 'pending_mfa'[\s\S]*?last_totp_counter IS NULL[\s\S]*?activation\.meta\.changes !== 1/u,
  );
  assert.doesNotMatch(
    route,
    /UPDATE users SET last_totp_counter = \? WHERE id = \?/u,
  );
});

test("protected values round-trip and one-time codes are well formed", async () => {
  const secret = "a".repeat(32);
  const encrypted = await encrypt(secret, "valor sensível");
  assert.notEqual(encrypted, "valor sensível");
  assert.equal(await decrypt(secret, encrypted), "valor sensível");
  assert.match(createInvitationCode(), /^[A-Z2-9]{4}(?:-[A-Z2-9]{4}){3}$/);
  assert.match(createRecoveryCode(), /^[A-Z2-9]{5}(?:-[A-Z2-9]{5}){3}$/);
});

test("public UI keeps privacy and safety boundaries visible", async () => {
  const [app, installButton, layout, manifest, privacy, serviceWorker, styles, security] = await Promise.all([
    readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/InstallAppButton.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"),
    readFile(new URL("../app/privacidade/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../public/sw.js", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../worker/security.ts", import.meta.url), "utf8"),
  ]);
  assert.match(app, /Nada é compartilhado automaticamente/);
  assert.match(app, /O restante é opcional/);
  assert.match(app, /O registro começa privado/);
  assert.match(app, /Você escolhe se quer compartilhar/);
  assert.match(app, /Levar para a próxima sessão/);
  assert.match(app, /className="optional-badge">Opcional/);
  assert.match(app, /Este campo não envia mensagem nem pedido de resposta imediata/);
  assert.match(app, /Para salvar, bastam dois campos:[\s\S]*?“Título breve” e “O que aconteceu\?”/);
  assert.match(app, /className="field-label-line"[\s\S]*?Necessário/);
  assert.match(app, /className="entry-step entry-step-details"/);
  assert.match(app, /Corpo, pensamentos e vontade/);
  assert.doesNotMatch(app, /optionalOpen|optionalHasContent|entry-optional-disclosure/u);
  assert.match(app, /Será salvo como privado/);
  assert.match(app, /Continuará compartilhado com Mateus/);
  assert.match(app, /Salvar registro privado/);
  assert.match(app, /\{!editorVisible \? \(\s*<section className="records-section"/);
  assert.match(app, /Seu registro continua guardado/u);
  assert.match(app, /Continuar escrevendo/u);
  assert.match(app, /Descartar/u);
  assert.match(app, /\{!editing \? <AccountPanel role="patient"/);
  assert.match(app, /Você escreve com privacidade/);
  assert.match(app, /Compartilhado com Mateus/);
  assert.match(app, /patient-record-card/);
  assert.match(app, /Filtrar registros por compartilhamento/);
  assert.match(app, /Limpar busca e filtros/);
  assert.match(
    app,
    /href="\/privacidade\/" target="_blank" rel="noreferrer"[\s\S]*?abre em nova aba/u,
  );
  assert.match(app, /Privados/);
  assert.match(app, /Com Mateus/);
  assert.match(app, /não é acompanhado em tempo real/i);
  assert.match(app, /Guia de Emoções/);
  assert.match(app, /InstallAppButton/);
  assert.match(app, /Não são 12 dígitos/);
  assert.match(app, /12 caracteres; espaços também contam/);
  assert.match(
    app,
    /aria-label=\{`\$\{passwordVisible \? "Ocultar" : "Mostrar"\} \$\{label\.toLocaleLowerCase\("pt-BR"\)\}`\}/u,
  );
  assert.match(app, /<details className="professional-login-details">/);
  assert.match(app, /<strong>Acesso profissional<\/strong>/);
  assert.match(app, /<small>uso exclusivo de Mateus<\/small>/);
  assert.match(
    app,
    /Este código é usado somente por Mateus para abrir o painel[\s\S]*?Pacientes podem ignorar esta opção/,
  );
  assert.match(app, /label="Código do aplicativo autenticador"[\s\S]*?name="totp"/);
  assert.match(styles, /\.professional-login-details\{/);
  assert.match(app, /subscribeToSlowPortalMutations\(setPending\)/);
  assert.match(app, /A ação está demorando mais que o normal/);
  assert.match(app, /if \(logoutInFlight\.current\) return/);
  assert.match(app, /logoutBusy \? "Saindo…" : "Sair"/);
  assert.match(styles, /\.slow-mutation-status\{[\s\S]*?width:min\(600px,calc\(100vw - 1\.5rem\)\)/);
  assert.match(app, /addEventListener\("reset", clearRequirements\)/);
  assert.match(app, /user\?\.role !== "therapist"/);
  assert.match(app, /Para pacientes em acompanhamento com Mateus/);
  assert.match(app, /Aberto a qualquer pessoa, sem conta/);
  assert.match(app, /peça a Mateus um novo código de recuperação/i);
  assert.match(app, /onRecoveryCode\(result\.recovery_code\)/);
  assert.match(
    app,
    /Senha alterada\. Guarde o novo código de recuperação antes de entrar\./,
  );
  assert.match(app, /aria-invalid=\{invalid \|\| undefined\}/);
  assert.match(app, /invalid \? errorId : ""/);
  assert.match(
    app,
    /setInvalidField\("confirmation"\)[\s\S]*?formElement\.elements\.namedItem\("confirmation"\)[\s\S]*?confirmation\.focus\(\)/,
  );
  assert.match(app, /id="access-form-message"/);
  assert.match(
    app,
    /focusOnMount=\{!message\.startsWith\("Senha alterada"\) && !invalidField\}/,
  );
  assert.match(
    app,
    /onValueChange=\{\(\) => \{[\s\S]*?setInvalidField\(null\);[\s\S]*?setMessage\(""\)/,
  );
  assert.match(app, /id="setup-form-message"/);
  assert.match(
    app,
    /errorId=\{invalidField === "confirmation" \? "setup-form-message" : undefined\}/,
  );
  assert.match(app, /id="account-password-message"/);
  assert.match(
    app,
    /setInvalidPasswordField\("confirmation"\)[\s\S]*?confirmation\.focus\(\)/,
  );
  assert.match(
    app,
    /focusOnMount=\{messages\.password\.focus && !invalidPasswordField\}/,
  );
  assert.equal(app.match(/confirmation\.focus\(\)/g)?.length, 3);
  assert.doesNotMatch(
    app,
    /Senha alterada\.[^`]*\$\{result\.recovery_code\}/,
  );
  assert.match(
    app,
    /<Guest[\s\S]*?onRecoveryCode=\{setRecovery\}/,
  );
  assert.match(app, /<RecoveryCard code=\{recovery\}/);
  assert.match(
    app,
    /previouslyFocused\?\.isConnected[\s\S]*?document\.getElementById\("conteudo"\)\?\.focus\(\)/,
  );
  assert.match(app, /if \(passwordRequestInFlight\.current\) return/);
  assert.match(app, /if \(recoveryRequestInFlight\.current\) return/);
  assert.match(app, /if \(endSessionsRequestInFlight\.current\) return/);
  assert.match(app, /if \(deleteAccountRequestInFlight\.current\) return/);
  assert.match(app, /aria-busy=\{passwordBusy\}/);
  assert.match(app, /disabled=\{passwordBusy\}/);
  assert.match(app, /Alterando senha…/);
  assert.match(app, /disabled=\{recoveryBusy\}/);
  assert.match(app, /Gerando código…/);
  assert.match(app, /disabled=\{deletingAccount\}/);
  assert.match(app, /Excluindo conta…/);
  assert.equal(
    app.match(/if \(requestInFlight\.current\) return/g)?.length,
    5,
  );
  assert.match(app, /if \(submissionInFlight\.current\) return/);
  assert.equal(
    app.match(/if \(entryActionLocks\.current\.has\(entry\.id\)\) return/g)?.length,
    2,
  );
  assert.match(app, /disabled=\{busy\}>Cancelar/);
  assert.equal(
    app.match(/onChange=\{\(e\) => update\([^\n]+disabled=\{busy\}/g)?.length,
    7,
  );
  assert.match(
    app,
    /id="entry-session-note"[\s\S]*?onChange=\{\(event\) => update\("message", event\.target\.value\)\}[\s\S]*?disabled=\{busy\}/u,
  );
  assert.match(app, /disabled=\{busy \|\| draft\.intensity === 0\}/);
  assert.match(app, /disabled=\{busy \|\| draft\.intensity === 10\}/);
  assert.match(app, /Atualizando compartilhamento…/);
  assert.match(app, /entryAction === "removing" \? "Excluindo…"/);
  assert.match(
    app,
    /card\?\.nextElementSibling\?\.querySelector<HTMLElement>\("summary"\)[\s\S]*?card\?\.previousElementSibling/,
  );
  assert.match(
    app,
    /const focusTarget = adjacentSummary\?\.isConnected[\s\S]*?document\.getElementById\("records-title"\)[\s\S]*?focusTarget\?\.focus\(\)/,
  );
  assert.match(
    app,
    /const \[entriesError, setEntriesError\] = useState\(""\)/,
  );
  assert.match(app, /Nenhum registro foi alterado por esta tentativa/);
  assert.match(app, /Tentar carregar os registros novamente/);
  assert.equal(
    app.match(/entriesError && entries\.length === 0 \? "—"/g)?.length,
    2,
  );
  assert.match(
    app,
    /entriesError && entries\.length === 0 \? null : entries\.length === 0/,
  );
  assert.match(app, /const \[refreshing, setRefreshing\] = useState\(false\)/);
  assert.match(app, /entriesRequestSequence\.current = sequence/);
  assert.match(app, /if \(sequence !== entriesRequestSequence\.current\) return/);
  assert.match(
    app,
    /if \(entriesRefreshLock\.current \|\| entriesRequestsInFlight\.current > 0\) return/,
  );
  assert.match(app, /Atualizando…/);
  assert.match(app, /Atualizando seus registros/);
  assert.match(styles, /\.patient-overview-footer\{/);
  assert.match(styles, /\.patient-overview-refresh\{[\s\S]*?min-height:44px/);
  assert.match(styles, /\.patient-sharing-history-link\{[\s\S]*?min-height:44px/);
  assert.match(styles, /\.patient-how-to a,\.education-safety a\{[\s\S]*?min-height:24px/);
  assert.match(styles, /button,input,textarea,select\{font:inherit\}/);
  assert.match(styles, /\.patient-record-search-row select\{[\s\S]*?height:48px/);
  assert.match(styles, /\.password-visibility-button\{[\s\S]*?min-height:44px/);
  assert.match(styles, /\.range-field input\[type="range"\]\{min-height:44px\}/);
  assert.match(styles, /\.patient-record-content \.record-actions>\*\{width:100%;min-height:44px\}/);
  assert.match(styles, /\.field-help-link\{[\s\S]*?min-height:44px/);
  assert.match(
    app,
    /Sua sessão terminou\. Entre novamente para continuar\./,
  );
  assert.match(app, /sessionMessage=\{sessionMessage\}/);
  assert.match(app, /onSessionLost=\{sessionEnded\}/);
  assert.match(app, /onSessionsEnded=\{sessionEnded\}/);
  assert.match(
    app,
    /mode === "login" && sessionMessage[\s\S]*?<Notice tone="info" message=\{sessionMessage\}/,
  );
  assert.match(installButton, /beforeinstallprompt/);
  assert.match(installButton, /Adicionar à Tela de Início/);
  assert.match(installButton, /MacBook e iMac/);
  assert.match(installButton, /Adicionar ao Dock/);
  assert.match(installButton, /getInstalledRelatedApps/);
  assert.match(installButton, /install-device-grid/);
  const parsedManifest = JSON.parse(manifest);
  assert.equal(parsedManifest.name, "Área do paciente");
  assert.equal(parsedManifest.short_name, "Área do paciente");
  assert.equal(
    parsedManifest.description,
    "Registros privados, compartilhamento opcional e leitura complementar para pacientes atuais.",
  );
  assert.equal(parsedManifest.display, "standalone");
  assert.deepEqual(parsedManifest.related_applications, [
    {
      platform: "webapp",
      url: "/manifest.webmanifest",
      id: "/",
    },
  ]);
  assert.match(serviceWorker, /respondWith\(fetch\(request\)\)/);
  assert.doesNotMatch(serviceWorker, /caches\./);
  assert.match(layout, /Espaço exclusivo para pacientes atuais/);
  assert.match(layout, /compartilhamento opcional e leitura complementar/);
  assert.match(layout, /className="skip-link" href="#conteudo"/);
  assert.match(app, /id="conteudo" tabIndex=\{-1\}/);
  assert.match(privacy, /id="conteudo" tabIndex=\{-1\}/);
  assert.match(
    styles,
    /\.skip-link:focus\{transform:translateY\(0\)\}/,
  );
  assert.match(
    styles,
    /\.install-app-button,\.guide-callout,\.skip-link\{transition:none\}/,
  );
  assert.doesNotMatch(layout, /materiais de apoio/);
  assert.doesNotMatch(installButton, /localStorage|sessionStorage/);
  assert.match(privacy, /não são usados para publicidade/);
  assert.match(security, /Content-Security-Policy/);
  assert.doesNotMatch(security, /script-src[^;"`]*unsafe-inline/u, "script-src sem 'unsafe-inline'");
  assert.match(security, /'nonce-\$\{nonce\}'/u, "scripts liberados só pelo nonce da resposta");
  assert.match(security, /X-Robots-Tag/);
  assert.match(app, /Acompanhe seu processo/);
  assert.doesNotMatch(app, /Guarde o que aconteceu/);
  assert.doesNotMatch(app, /piloto|fictício|ambiente local/i);
});

test("patient access and editing refinements remain accessible and loss-aware", async () => {
  const [app, education, privacy, styles] = await Promise.all([
    readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/PatientEducation.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/privacidade/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(app, /role="group" aria-label="Forma de acesso"/);
  assert.doesNotMatch(app, /role="tablist"/);
  assert.match(
    app,
    /<form className="stack" key=\{mode\} onSubmit=\{submit\} aria-busy=\{busy\}>/,
  );
  assert.match(
    app,
    /aria-pressed=\{mode === "login"\} disabled=\{busy\}/,
  );
  assert.match(
    app,
    /className="text-action" type="button" disabled=\{busy\}/,
  );
  assert.match(app, /inputMode="numeric"/);
  assert.match(app, /autoCapitalize="characters"/);
  assert.match(app, /com ou sem espaços e hífens/);
  assert.match(app, /beforeunload/);
  assert.match(app, /Descartar as alterações que ainda não foram salvas/);
  assert.match(app, /O que você escreveu continua nesta tela por enquanto/);
  assert.match(app, /O que você escreveu continua nesta tela\. Tente salvar novamente/);
  assert.match(app, /setMessage\(entrySaveErrorMessage\(error\)\)/);
  assert.match(
    app,
    /<a className="brand" href="\/" aria-label="Início da Área do paciente">/,
  );
  assert.doesNotMatch(app, /import Link from "next\/link"/);
  assert.match(app, /Alterações salvas\. O compartilhamento com Mateus foi mantido/);
  assert.match(app, /record-\$\{entry\.id\}/);
  assert.match(app, /target="_blank" rel="noopener noreferrer"/);
  assert.match(app, /aria-label="Fechar formulário"[\s\S]*?<span aria-hidden="true">×<\/span>/);
  assert.match(app, /Ajustar intensidade sem arrastar/);
  assert.match(styles, /\.range-adjustments/);
  assert.match(styles, /\.entry-step\{[\s\S]*?border-top:1px solid var\(--line\)[\s\S]*?background:transparent/);
  assert.match(styles, /\.entry-step-optional\{[\s\S]*?box-shadow:none/);
  assert.match(styles, /\.entry-step-emotion\{[\s\S]*?background:transparent/);
  assert.match(styles, /\.optional-fields\{[\s\S]*?grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(styles, /\.optional-fields \.field\{[\s\S]*?min-width:0/);
  assert.match(styles, /\.form-requirements-note\{[\s\S]*?border-left:3px solid var\(--green-2\)/);
  assert.match(styles, /\.form-finish\{[\s\S]*?grid-template-columns:minmax\(0,1fr\) auto[\s\S]*?background:transparent/);
  assert.match(styles, /\.form-finish-copy\{[\s\S]*?border-left:3px solid #9a6d27/);
  assert.match(styles, /@media\(max-width:760px\)\{[\s\S]*?\.site-header\{[\s\S]*?display:grid/);
  assert.match(styles, /\.entry-form-heading \.icon-button>span\{[\s\S]*?translateY\(-1px\)/);
  assert.match(app, /root\.style\.scrollBehavior = "auto"/);
  assert.match(app, /Atualizado após a última visualização/);
  assert.match(education, /target="_blank"/);
  assert.match(education, /rel="noopener noreferrer"/);
  assert.match(app, /Tentar novamente/);
  assert.match(
    app,
    /function isSessionExpiredError\(error: unknown\): boolean[\s\S]*?error instanceof PortalRequestError && error\.status === 401/,
  );
  assert.match(app, /if \(isSessionExpiredError\(error\)\) \{\s*onSessionLost\(\)/);
  assert.match(
    app,
    /function handleAccountError\(error: unknown, action: AccountAction, shouldFocus: boolean\)[\s\S]*?onSessionsEnded\(\)/,
  );
  assert.doesNotMatch(app, /message\.includes\("login"\)/);
  assert.doesNotMatch(app, /Nome novo, mesmo espaço/);
  assert.doesNotMatch(app, /SHOW_AREA_NAME_CHANGE_NOTICE/);
  assert.match(privacy, /entender se o recurso está[\s\S]*?sendo utilizado/u);
  assert.match(privacy, /Mateus conclui deliberadamente a visualização/);
  assert.doesNotMatch(privacy, /acompanhar a adesão|Mateus abre um registro/u);
});

test("new and legacy workers have explicit, fail-closed API modes", async () => {
  const [worker, security, currentConfigText, legacyConfigText, viteConfig] = await Promise.all([
    readFile(new URL("../worker/index.ts", import.meta.url), "utf8"),
    readFile(new URL("../worker/security.ts", import.meta.url), "utf8"),
    readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"),
    readFile(new URL("../wrangler.legacy.jsonc", import.meta.url), "utf8"),
    readFile(new URL("../vite.config.ts", import.meta.url), "utf8"),
  ]);
  const currentConfig = JSON.parse(currentConfigText);
  const legacyConfig = JSON.parse(legacyConfigText);

  assert.equal(currentConfig.vars.PORTAL_API_MODE, "proxy");
  assert.deepEqual(currentConfig.services, [
    { binding: "LEGACY_PORTAL", service: "registros" },
  ]);
  assert.equal(legacyConfig.vars.PORTAL_API_MODE, "local");
  assert.equal(legacyConfig.services, undefined);
  assert.match(worker, /env\.PORTAL_API_MODE === "proxy"/u);
  assert.match(worker, /env\.PORTAL_API_MODE !== "local"/u);
  assert.match(worker, /if \(!env\.LEGACY_PORTAL\)/u);
  assert.match(worker, /status: 503/u);
  assert.match(
    worker,
    /const transportRedirect = secureTransportRedirect\(request\);\s*if \(transportRedirect\) return transportRedirect;/u,
  );
  assert.match(
    worker,
    /try \{[\s\S]*?await env\.LEGACY_PORTAL\.fetch\([\s\S]*?\)[\s\S]*?\} catch \{\s*console\.error\(JSON\.stringify\(\{ event: "legacy_portal_unavailable" \}\)\);\s*return withSecurityHeaders\(\s*Response\.json\([\s\S]*?\{ status: 503 \}[\s\S]*?url\.pathname,\s*\);\s*\}/u,
  );
  assert.doesNotMatch(
    worker.match(/\} catch \{[\s\S]*?legacy_portal_unavailable[\s\S]*?\n        \}/u)?.[0] ?? "",
    /error\.message|error\.stack|String\(error\)/u,
  );
  assert.match(security, /Strict-Transport-Security/u);
  assert.match(security, /status: 308/u);
  assert.match(viteConfig, /PORTAL_TEST_PERSIST_PATH/u);
  assert.match(viteConfig, /persistState: isolatedTestStatePath/u);
});

test("expired-data maintenance is best-effort and cannot replace the requested response", async () => {
  const route = await readFile(
    new URL("../app/api/portal/[...segments]/route.ts", import.meta.url),
    "utf8",
  );
  const dispatch =
    route.match(
      /async function route\(request: Request,[\s\S]*?export const GET = route;/u,
    )?.[0] ?? "";

  assert.match(
    dispatch,
    /if \(Math\.random\(\) < 0\.01\) \{\s*try \{\s*await cleanupExpired\(\);\s*\} catch \(error\) \{[\s\S]*?logMaintenanceFailure\(error\);\s*\}\s*\}/u,
  );
  assert.match(
    dispatch,
    /logMaintenanceFailure\(error\);[\s\S]*?if \(request\.method === "GET"\)/u,
  );
  assert.doesNotMatch(
    dispatch,
    /if \(Math\.random\(\) < 0\.01\) await cleanupExpired\(\)/u,
  );
  assert.match(route, /event: "portal_maintenance_failed"/u);
  assert.match(route, /operation: "cleanup\.expired"/u);
});

test("mutable portal requests require a trusted origin and JSON bodies", async () => {
  const [route, portal] = await Promise.all([
    readFile(
      new URL("../app/api/portal/[...segments]/route.ts", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../lib/portal.ts", import.meta.url), "utf8"),
  ]);

  assert.match(route, /requireTrustedOrigin\(request\)/u);
  assert.match(portal, /TRUSTED_PRODUCTION_ORIGINS/u);
  assert.match(portal, /area-do-paciente\.psico-mateus\.workers\.dev/u);
  assert.match(portal, /registros\.psico-mateus\.workers\.dev/u);
  assert.match(portal, /contentType !== "application\/json"/u);
  assert.match(portal, /status|415/u);
});

test("professional privacy mode renders a sanitized, action-free surface", async () => {
  const dashboard = await readFile(
    new URL("../app/ProfessionalDashboard.tsx", import.meta.url),
    "utf8",
  );
  const privacyBranch =
    dashboard.match(
      /if \(privacyMode\) \{[\s\S]*?(?=\n  const unreadEntryCount)/u,
    )?.[0] ?? "";

  assert.match(dashboard, /useState\(false\)/u);
  assert.match(dashboard, /Ocultar dados na tela/u);
  assert.match(privacyBranch, /Mostrar dados na tela/u);
  assert.match(dashboard, /aria-label="Ocultar dados na tela"/u);
  assert.match(privacyBranch, /aria-label="Mostrar dados na tela"/u);
  assert.match(privacyBranch, /Dados ocultos na tela/u);
  assert.doesNotMatch(
    privacyBranch,
    /user\.name|patient_name|latestCode|recovery\.code|entry\.title/u,
  );
  assert.match(dashboard, /setLatestCode\(""\)/u);
  assert.match(dashboard, /setRecoveryPatient\(null\)/u);
  assert.match(dashboard, /setIssuedRecovery\(null\)/u);
  assert.match(
    dashboard,
    /if \(!recoveryPatient \|\| recoveryRequestLock\.current\) return/u,
  );
  assert.match(dashboard, /recoveryRequestLock\.current = true/u);
  assert.match(dashboard, /recoveryRequestLock\.current = false/u);
  assert.doesNotMatch(dashboard, /localStorage|sessionStorage/u);
});

test("patient sees an honest view status only for currently shared entries", () => {
  const base = {
    shared_at: "2026-07-26T12:00:00.000Z",
    updated_at: "2026-07-26T11:00:00.000Z",
    revoked_at: null,
  };
  assert.deepEqual(
    patientEntryViewStatus({ ...base, shared_at: null, viewed_at: null }),
    { kind: "private" },
  );
  assert.deepEqual(patientEntryViewStatus({ ...base, viewed_at: null }), {
    kind: "unseen",
  });
  assert.deepEqual(
    patientEntryViewStatus({
      ...base,
      viewed_at: "2026-07-26T12:30:00.000Z",
    }),
    { kind: "viewed" },
  );
  assert.deepEqual(
    patientEntryViewStatus({
      ...base,
      updated_at: "2026-07-26T13:00:00.000Z",
      viewed_at: "2026-07-26T12:30:00.000Z",
    }),
    { kind: "updated" },
  );
  assert.deepEqual(
    patientEntryViewStatus({
      ...base,
      shared_at: "2026-07-26T14:00:00.000Z",
      updated_at: "2026-07-26T11:00:00.000Z",
      viewed_at: "2026-07-26T12:30:00.000Z",
    }),
    { kind: "reshared" },
  );
  assert.match(
    formatViewTimestamp("2026-07-26T12:30:00.000Z"),
    /^\d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}$/u,
  );
  assert.equal(patientEntryViewSummary({ kind: "private" }), null);
  assert.equal(
    patientEntryViewSummary({ kind: "unseen" }),
    "Ainda não visualizado",
  );
  assert.equal(
    patientEntryViewSummary({ kind: "viewed" }),
    "Visualizado por Mateus",
  );
  assert.equal(
    patientEntryViewSummary({ kind: "updated" }),
    "Atualizado após visualização",
  );
  assert.equal(
    patientEntryViewSummary({ kind: "reshared" }),
    "Compartilhado novamente · ainda não visualizado",
  );
});

test("patient view state is server-derived and the complete export uses explicit allowlists", async () => {
  const [route, patientExport, mapSharing, app, privacy, updateManager, serviceWorker] = await Promise.all([
    readFile(
      new URL("../app/api/portal/[...segments]/route.ts", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../lib/patient-data-export.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/patient-map-sharing.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/privacidade/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/AppUpdateManager.tsx", import.meta.url), "utf8"),
    readFile(new URL("../public/sw.js", import.meta.url), "utf8"),
  ]);
  const patientList =
    route.match(
      /if \(session\.role === "patient"\)[\s\S]*?return attachThoughtReviews\(await readableEntryRows\(result\.results\)\);/u,
    )?.[0] ?? "";
  const exportHandler =
    route.match(
      /if \(path === "\/export"\)[\s\S]*?(?=\n  throw new PortalError)/u,
    )?.[0] ?? "";

  assert.match(patientList, /entry_views\.viewed_at/);
  assert.match(patientList, /WHERE entries\.patient_id = \?/);
  assert.match(app, /Ainda não visualizado por Mateus/);
  assert.match(app, /Visualizado por Mateus em/);
  assert.match(app, /patient-view-summary/);
  assert.match(
    app,
    /<small className="patient-record-meta"><time dateTime=\{entry\.created_at\}>\{formatDate\(entry\.created_at\)\}[\s\S]*?<span className=\{`patient-view-summary \$\{viewStatus\.kind\}`\}>/u,
  );
  assert.match(app, /patientEntryViewSummary\(viewStatus\)/);
  assert.match(app, /patient-sharing-states/);
  assert.match(app, /Abrir meus registros/);
  assert.match(app, /não é acompanhada em tempo real/);
  assert.match(app, /PATIENT_ENTRIES_AUTO_REFRESH_INTERVAL_MS = 60_000/u);
  assert.match(
    app,
    /window\.addEventListener\("focus", refreshEntriesAfterReturn\)[\s\S]*?window\.addEventListener\("pageshow", refreshEntriesAfterReturn\)[\s\S]*?document\.addEventListener\("visibilitychange", refreshEntriesAfterReturn\)/u,
  );
  assert.match(
    app,
    /entriesRefreshLock\.current \|\| entriesRequestsInFlight\.current > 0/u,
  );
  assert.match(
    app,
    /Date\.now\(\) - lastEntriesRequestAt\.current <[\s\S]*?PATIENT_ENTRIES_AUTO_REFRESH_INTERVAL_MS/u,
  );
  assert.match(privacy, /Essa informação também aparece[\s\S]*?para você/u);
  assert.match(exportHandler, /createPatientDataExport/);
  assert.match(exportHandler, /SELECT display_name, previous_display_name, display_name_changed_at,\s+role, status, privacy_version/);
  assert.match(exportHandler, /readPatientMapDraft\(DB, session\.userId, APP_SECRET\)/);
  assert.match(exportHandler, /listPatientMapShareCopies\(DB, session\.userId, APP_SECRET\)/);
  assert.match(exportHandler, /viewing_link\.status = 'active'/);
  assert.doesNotMatch(exportHandler, /SELECT \*/u);
  assert.match(patientExport, /PATIENT_DATA_EXPORT_VERSION = 4/);
  assert.match(patientExport, /entries: entries\.map\(exportEntry\)/);
  assert.match(patientExport, /patient_map:/);
  assert.match(patientExport, /viewed_at_meaning/);
  assert.match(patientExport, /if \(field\.value === null\) continue/);
  assert.doesNotMatch(patientExport, /password_hash|recovery_hash|totp_secret|therapist_id/u);
  assert.match(mapSharing, /SELECT map_id, content_version, snapshot, shared_at, viewed_at/);
  assert.doesNotMatch(
    mapSharing.match(/export async function listPatientMapShareCopies[\s\S]*?\n\}/u)?.[0] ?? "",
    /therapist_id/u,
  );
  assert.match(app, /Baixar cópia dos meus dados/);
  assert.match(app, /rascunho do Meu mapa/);
  assert.match(privacy, /A cópia não inclui senha/);
  assert.match(updateManager, /updateViaCache: "none"/);
  assert.match(updateManager, /hasUnsavedDraft/);
  assert.match(updateManager, /Atualizar agora/);
  assert.match(serviceWorker, /SKIP_WAITING/);
  assert.doesNotMatch(serviceWorker, /addAll|caches\.open|cache\.put/u);
});

test("patient history filters private and shared entries", () => {
  const entries = [
    { id: "private", shared_at: null, revoked_at: null },
    {
      id: "shared",
      shared_at: "2026-07-23T20:00:00.000Z",
      revoked_at: null,
    },
    {
      id: "revoked",
      shared_at: "2026-07-22T20:00:00.000Z",
      revoked_at: "2026-07-23T20:30:00.000Z",
    },
  ];

  assert.equal(isEntryShared(entries[0]), false);
  assert.equal(isEntryShared(entries[1]), true);
  assert.equal(isEntryShared(entries[2]), false);
  assert.deepEqual(
    filterPatientEntries(entries, "all").map((entry) => entry.id),
    ["private", "shared", "revoked"],
  );
  assert.deepEqual(
    filterPatientEntries(entries, "private").map((entry) => entry.id),
    ["private", "revoked"],
  );
  assert.deepEqual(
    filterPatientEntries(entries, "shared").map((entry) => entry.id),
    ["shared"],
  );
});

test("patient history search stays local, ignores accents and supports ordering", () => {
  const entries = [
    {
      id: "older",
      title: "Reunião difícil",
      emotion: "frustração",
      happened: "Conversa no trabalho",
      body: "",
      thoughts: "",
      urge: "",
      message: "",
      created_at: "2026-07-20T20:00:00.000Z",
      shared_at: null,
      revoked_at: null,
    },
    {
      id: "newer",
      title: "Caminhada",
      emotion: "alívio",
      happened: "Volta no parque",
      body: "",
      thoughts: "",
      urge: "",
      message: "",
      created_at: "2026-07-27T20:00:00.000Z",
      shared_at: "2026-07-27T20:30:00.000Z",
      revoked_at: null,
    },
  ];

  assert.deepEqual(
    filterAndSortPatientEntries(entries, "all", "reuniao", "newest").map(
      (entry) => entry.id,
    ),
    ["older"],
  );
  assert.deepEqual(
    filterAndSortPatientEntries(entries, "shared", "ALIVIO", "newest").map(
      (entry) => entry.id,
    ),
    ["newer"],
  );
  assert.deepEqual(
    filterAndSortPatientEntries(entries, "all", "", "newest").map(
      (entry) => entry.id,
    ),
    ["newer", "older"],
  );
  assert.deepEqual(
    filterAndSortPatientEntries(entries, "all", "", "oldest").map(
      (entry) => entry.id,
    ),
    ["older", "newer"],
  );
});

test("record and map forms associate near-limit counts with their fields", async () => {
  const [app, patientMap] = await Promise.all([
    readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/PatientMapShell.tsx", import.meta.url), "utf8"),
  ]);

  assert.equal(remainingCharactersNearLimit("curto", 120), null);
  assert.equal(remainingCharactersNearLimit("a".repeat(100), 120), 20);
  assert.equal(remainingCharactersNearLimit("a".repeat(119), 120), 1);
  assert.equal(remainingCharactersNearLimit("a".repeat(120), 120), 0);
  assert.equal(remainingCharactersNearLimit("a".repeat(121), 120), 0);
  assert.match(app, /Limite de caracteres atingido/);
  assert.match(app, /hidden=\{remaining === null\}/);
  assert.match(app, /CharacterLimit id="entry-happened-character-limit" value=\{draft\.happened\} maxLength=\{2000\}/);
  assert.match(app, /aria-describedby=\{\[guidance \? "education-entry-guidance" : "", "entry-title-help", "entry-title-character-limit", validationError\?\.field === "title" \? "entry-title-error" : ""\]\.filter\(Boolean\)\.join\(" "\)\}/);
  assert.match(app, /aria-describedby="entry-session-note-help entry-session-note-privacy entry-session-note-character-limit"/);
  assert.match(patientMap, /aria-describedby="patient-map-synthesis-character-limit"/);
  assert.match(patientMap, /id="patient-map-synthesis-character-limit"/);
  assert.match(patientMap, /aria-describedby="patient-map-note-character-limit"/);
  assert.match(patientMap, /id="patient-map-note-character-limit"/);
});

test("patient data copy explains its complete and device-bound contents", async () => {
  const app = await readFile(
    new URL("../app/PortalApp.tsx", import.meta.url),
    "utf8",
  );

  assert.match(app, /Baixar cópia dos meus dados/);
  assert.match(app, /É uma cópia técnica para guardar/);
  assert.match(app, /fetch\("\/api\/portal\/export"/);
  assert.match(app, /URL\.createObjectURL/);
  assert.match(app, /URL\.revokeObjectURL/);
  assert.doesNotMatch(app, /href="\/api\/portal\/export"/);
  assert.match(app, /inclui registros privados/);
  assert.match(app, /rascunho do Meu mapa/);
  assert.match(app, /somente em um aparelho seguro/);
  assert.match(app, /Esta ação apaga permanentemente sua conta/);
});

test("account owner can securely revoke every open session", async () => {
  const [app, route] = await Promise.all([
    readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8"),
    readFile(
      new URL("../app/api/portal/[...segments]/route.ts", import.meta.url),
      "utf8",
    ),
  ]);

  assert.match(app, /Sessões e dispositivos/);
  assert.match(app, /Encerrar em todos os dispositivos/);
  assert.match(app, /Seus registros não serão apagados/);
  assert.match(app, /method: "DELETE"/);
  assert.match(app, /current_password: form\.get\("current_password"\)/);
  assert.match(app, /totp: form\.get\("totp"\)/);
  assert.match(route, /path === "\/account\/sessions"/);
  assert.match(route, /passwordMatches\(/);
  assert.match(route, /user\.role === "therapist"[\s\S]*?verifyTotp\(/u);
  assert.match(route, /DELETE FROM sessions WHERE user_id = \?/);
  assert.match(route, /revoke_all_sessions/);
  assert.match(route, /clearSessionCookie\(request\)/);
});

test("privacy notice explains account closure and data-rights requests", async () => {
  const [app, portal, privacy] = await Promise.all([
    readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/portal.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/privacidade/page.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(app, /Código atual do autenticador/);
  assert.match(app, /aguarde o número exibido mudar/);
  assert.match(portal, /PRIVACY_VERSION = "2026-12-13"/);
  assert.match(privacy, /Versão de 13 de dezembro de 2026/);
  assert.match(privacy, /não\s+apaga automaticamente a conta nem os registros/u);
  assert.match(privacy, /Mateus deixa de acessar também os registros/);
  assert.match(privacy, /Como exercer seus direitos/);
  assert.match(privacy, /acesso, correção das informações\s+de identificação ou exclusão/u);
  assert.match(privacy, /confirmar sua identidade/);
});

test("copy buttons support Safari fallback and keep codes selectable", async () => {
  const [app, clipboard, dashboard, styles] = await Promise.all([
    readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/copy-text.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/ProfessionalDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(app, /copyText\(code\)/);
  assert.match(dashboard, /copyText\(latestCode\)/);
  assert.match(dashboard, /copyText\(recovery\.code\)/);
  assert.match(clipboard, /navigator\.clipboard\?\.writeText/);
  assert.match(clipboard, /document\.execCommand\("copy"\)/);
  assert.match(styles, /-webkit-user-select:all;user-select:all/);
});

test("copy falls back to a temporary selection when Clipboard API is blocked", async () => {
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const originalHTMLElement = Object.getOwnPropertyDescriptor(globalThis, "HTMLElement");
  let clipboardAttempted = false;
  let legacyCopyCalled = false;

  class TestElement {
    focus() {}
  }
  class TestTextArea extends TestElement {
    value = "";
    readOnly = false;
    style = {};
    setAttribute() {}
    select() {}
    setSelectionRange() {}
    remove() {}
  }

  const selection = {
    rangeCount: 0,
    getRangeAt() {
      throw new Error("No range");
    },
    removeAllRanges() {},
    addRange() {},
  };

  try {
    Object.defineProperty(globalThis, "HTMLElement", {
      configurable: true,
      value: TestElement,
    });
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        clipboard: {
          async writeText() {
            clipboardAttempted = true;
            throw new Error("NotAllowedError");
          },
        },
      },
    });
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: {
        activeElement: null,
        getSelection: () => selection,
        createElement: () => new TestTextArea(),
        body: { appendChild() {} },
        execCommand(command) {
          assert.equal(command, "copy");
          legacyCopyCalled = true;
          return true;
        },
      },
    });

    await copyText("TESTE-1234");
    assert.equal(clipboardAttempted, true);
    assert.equal(legacyCopyCalled, true);
  } finally {
    for (const [name, descriptor] of [
      ["navigator", originalNavigator],
      ["document", originalDocument],
      ["HTMLElement", originalHTMLElement],
    ]) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
});

test("professional activity exposes counts without private record fields", async () => {
  const [dashboard, route, privacy] = await Promise.all([
    readFile(new URL("../app/ProfessionalDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/portal/[...segments]/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/privacidade/page.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(dashboard, /Mantidos privados/);
  assert.match(dashboard, /patient\.private_count/);
  assert.match(route, /AS private_count/);
  assert.match(route, /HAVING COUNT\(entries\.id\) > 0/);
  assert.match(privacy, /não vê título, emoção,\s+data nem qualquer parte do conteúdo dos privados/);
});

test("mobile layout keeps the portal within the viewport", async () => {
  const styles = await readFile(
    new URL("../app/globals.css", import.meta.url),
    "utf8",
  );
  const finalMobileRules =
    styles.match(
      /Mantém a entrada do portal[\s\S]*?@media\(max-width:850px\)\{[\s\S]*?@media\(max-width:560px\)\{[\s\S]*$/u,
    )?.[0] ?? "";

  assert.match(finalMobileRules, /grid-template-columns:minmax\(0,1fr\)/);
  assert.match(finalMobileRules, /\.guest-intro,\.auth-card\{[\s\S]*?min-width:0/);
  assert.match(finalMobileRules, /\.guest-layout\{[\s\S]*?padding:0 1rem/);
  assert.match(finalMobileRules, /\.disclosure-action\{[\s\S]*?calc\(100% - 2\.7rem\)/);
  assert.match(finalMobileRules, /#selected-patient-title[\s\S]*?scroll-margin-top:1rem/);
  assert.match(
    styles,
    /@media\(max-width:400px\)\{[\s\S]*?\.patient-navigation\{[\s\S]*?grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/,
  );
  assert.match(
    styles,
    /@media\(min-width:561px\) and \(max-width:700px\)\{[\s\S]*?\.professional-navigation\{[\s\S]*?grid-template-columns:1\.18fr 1\.05fr \.77fr/,
  );
});

test("patient UI adapts to motion, contrast and mobile text preferences", async () => {
  const styles = await readFile(
    new URL("../app/globals.css", import.meta.url),
    "utf8",
  );

  assert.match(styles, /@media\(prefers-reduced-motion:reduce\)[\s\S]*?transition-duration:\.01ms!important/u);
  assert.match(styles, /@media\(prefers-contrast:more\)/u);
  assert.match(styles, /@media\(forced-colors:active\)/u);
  assert.match(styles, /@media\(max-width:560px\)[\s\S]*?input,textarea,select\{font-size:1rem\}/u);
});

test("mobile access shortcut and patient summary remain simple and private", async () => {
  const [app, styles, visualReview] = await Promise.all([
    readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("./manual-visual-review.mjs", import.meta.url), "utf8"),
  ]);

  // The form follows the short welcome in the markup, so phones need no jump link.
  assert.doesNotMatch(app, /guest-access-shortcut/u);
  assert.match(app, /<section className="guest-intro">[\s\S]*?<\/section>\s*<section className="auth-card" id="acesso" tabIndex=\{-1\}[\s\S]*?<section className="guest-details"/u);
  assert.match(app, /Resumo dos registros/u);
  assert.match(app, /privados · só você vê/u);
  assert.match(
    app,
    /sharedViewCounts\.unseen \+ sharedViewCounts\.updated \+ sharedViewCounts\.reshared/u,
  );
  assert.match(
    styles,
    /@media\(max-width:560px\)\{[\s\S]*?\.site-header\{[\s\S]*?position:relative;[\s\S]*?top:auto/u,
  );
  assert.match(visualReview, /PORTAL_VISUAL_BASE_URL/u);
  assert.match(visualReview, /localhost/u);
  assert.match(visualReview, /o formulário de acesso não aparece na primeira tela/u);
  assert.match(visualReview, /window\.axe\.run/u);
  assert.match(visualReview, /wcag22aa/u);
  assert.doesNotMatch(visualReview, /https:\/\/area-do-paciente/u);
});

test("record form keeps optional fields visible and offers early save immediately after the required situation", async () => {
  const [app, styles] = await Promise.all([
    readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  const form = app.slice(app.indexOf("function EntryForm("), app.indexOf("function EntryDetails("));
  const detailsStep = form.match(/<section className="entry-step entry-step-details"[\s\S]*?<\/section>/u)?.[0] ?? "";
  const sessionStep = form.match(/<section className="entry-step entry-step-optional"[\s\S]*?<\/section>/u)?.[0] ?? "";
  const shortcut = form.match(/<div className="optional-save-shortcut">[\s\S]*?<\/div>/u)?.[0] ?? "";
  assert.match(shortcut, /O restante é opcional/u);
  assert.match(form, /Para salvar, bastam dois campos:[\s\S]*?“Título breve” e “O que aconteceu\?”/u);
  assert.match(shortcut, /Você pode salvar aqui ou continuar com os campos abaixo/u);
  assert.match(shortcut, /type="submit"/u);
  assert.match(shortcut, /Salvar agora como privado/u);
  assert.match(shortcut, /Salvar alterações agora/u);
  assert.match(shortcut, /Este registro continuará compartilhado com Mateus/u);
  assert.match(shortcut, /Este registro continuará privado/u);
  assert.doesNotMatch(form, /optionalOpen|optionalHasContent|entry-optional-disclosure|Quer parar por aqui\?/u);
  assert.match(detailsStep, /aria-labelledby="entry-step-three"/u);
  assert.match(detailsStep, /Corpo, pensamentos e vontade/u);
  assert.match(detailsStep, /O que percebeu no corpo\?/u);
  assert.match(detailsStep, /Quais pensamentos apareceram\?/u);
  assert.match(detailsStep, /O que teve vontade de fazer\?/u);
  assert.doesNotMatch(detailsStep, /<details/u);
  assert.equal(detailsStep.match(/<textarea /gu)?.length, 3);
  for (const field of ["body", "thoughts", "urge"]) {
    assert.equal(detailsStep.match(new RegExp(`update\\("${field}", e\\.target\\.value\\)`, "gu"))?.length, 1);
  }
  assert.match(sessionStep, /aria-labelledby="entry-step-four"/u);
  assert.match(sessionStep, /id="entry-session-note"/u);
  assert.match(sessionStep, /O que quero levar/u);
  assert.match(sessionStep, /O que ficou presente desde a última sessão\?/u);
  assert.match(sessionStep, /O que gostaria de levar para a próxima sessão\?/u);
  assert.match(sessionStep, /Nada é compartilhado automaticamente/u);
  assert.equal(sessionStep.match(/update\("message", event\.target\.value\)/gu)?.length, 1);
  const steps = ["entry-step-situation", "optional-save-shortcut", "entry-step-emotion", "entry-step-details", "entry-step-optional"];
  const markup = form.slice(form.indexOf('<form className="entry-form'));
  for (let index = 1; index < steps.length; index += 1) {
    assert.ok(markup.indexOf(steps[index - 1]) >= 0 && markup.indexOf(steps[index - 1]) < markup.indexOf(steps[index]),
      `${steps[index - 1]} must precede ${steps[index]}`);
  }
  assert.match(app, /status session-note">Para a próxima sessão/u);
  assert.match(styles, /\.session-note-block\{/u);
  assert.match(styles, /\.optional-save-shortcut\{/u);
  assert.match(styles, /\.optional-fields\{/u);
  assert.doesNotMatch(styles, /\.entry-optional-disclosure/u);
});

test("patient dynamic states announce changes and restore focus after filters disappear", async () => {
  const [portal, education, patientMap, styles] = await Promise.all([
    readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/PatientEducation.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/PatientMapShell.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(portal, /const entrySearchRef = useRef<HTMLInputElement>\(null\)/u);
  assert.match(portal, /ref=\{entrySearchRef\}/u);
  assert.match(portal, /function focusEntrySearch\(\)[\s\S]*?entrySearchRef\.current\?\.focus\(\)/u);
  assert.equal(portal.match(/focusEntrySearch\(\);/gu)?.length, 3);
  assert.match(education, /const searchRef = useRef<HTMLInputElement>\(null\)/u);
  assert.match(education, /ref=\{searchRef\}/u);
  assert.match(education, /function clearFiltersAndFocusSearch\(\)[\s\S]*?searchRef\.current\?\.focus\(\)/u);
  assert.equal(education.match(/onClick=\{clearFiltersAndFocusSearch\}/gu)?.length, 2);
  assert.match(patientMap, /role=\{needsAttention \? undefined : "status"\}/u);
  assert.match(patientMap, /aria-live=\{needsAttention \? undefined : "polite"\}/u);
  assert.match(patientMap, /patient-map-load-error" role="alert" aria-live="assertive"/u);
  assert.match(portal, /requisito atendido/u);
  assert.match(portal, /ainda falta atender/u);
  assert.match(portal, /requisitos da senha atendidos/u);
  assert.match(styles, /\.modal\{[\s\S]*?max-height:calc\(100dvh - 2rem\)[\s\S]*?overflow-y:auto/u);
});

test("patient views keep one clear top-level heading", async () => {
  const [portal, education] = await Promise.all([
    readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/PatientEducation.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(portal, /<h1 id="records-title"/);
  assert.match(portal, /<h1 id="entry-form-title"/);
  assert.match(education, /<h1 id="education-title"/);
  assert.match(education, /<h1 id="education-article-title"/);
  assert.doesNotMatch(education, /<h4>/);
});

test("public Worker build does not duplicate the Sites database binding", async () => {
  const [viteConfig, packageJson] = await Promise.all([
    readFile(new URL("../vite.config.ts", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);
  const scripts = JSON.parse(packageJson).scripts;

  assert.match(viteConfig, /CLOUDFLARE_PUBLIC_DEPLOY === "1"/);
  assert.match(viteConfig, /d1 && !isPublicWorkerBuild/);
  assert.match(
    viteConfig,
    /\.\.\.\(!isPublicWorkerBuild[\s\S]*?PORTAL_API_MODE: "local"/u,
  );
  assert.match(scripts["build:worker"], /CLOUDFLARE_PUBLIC_DEPLOY=1/);
  assert.match(scripts["deploy:worker"], /pnpm build:worker && wrangler deploy/);
});

test("professional patient search ignores case and accents without merging equal names", () => {
  const patients = [
    {
      patient_id: "patient_beta",
      patient_name: "Álvaro",
      shared_count: 2,
      unread_count: 0,
      latest_shared_at: "2026-07-21T18:00:00.000Z",
    },
    {
      patient_id: "patient_alpha",
      patient_name: "Álvaro",
      shared_count: 1,
      unread_count: 2,
      latest_shared_at: "2026-07-22T18:00:00.000Z",
    },
    {
      patient_id: "patient_gamma",
      patient_name: "Beatriz",
      shared_count: 3,
      unread_count: 1,
      latest_shared_at: "2026-07-20T18:00:00.000Z",
    },
  ];

  assert.equal(normalizePatientSearch("  ÁLVAro "), "alvaro");
  assert.deepEqual(
    filterAndSortPatients(patients, "alv", "alphabetical").map(
      (patient) => patient.patient_id,
    ),
    ["patient_alpha", "patient_beta"],
  );
  assert.deepEqual(
    filterAndSortPatients(patients, "", "recent").map(
      (patient) => patient.patient_id,
    ),
    ["patient_alpha", "patient_beta", "patient_gamma"],
  );
  assert.deepEqual(
    filterAndSortPatients(patients, "", "unread").map(
      (patient) => patient.patient_id,
    ),
    ["patient_alpha", "patient_gamma", "patient_beta"],
  );
  assert.equal(sharedCountLabel(1), "1 registro compartilhado");
  assert.equal(sharedCountLabel(2), "2 registros compartilhados");
  assert.equal(unreadCountLabel(0), "Tudo visto");
  assert.equal(unreadCountLabel(1), "1 registro ainda não visto");
  assert.equal(unreadCountLabel(3), "3 registros ainda não vistos");
  assert.equal(
    latestPatientShareAt({
      latest_shared_at: "2026-07-22T18:00:00.000Z",
      latest_map_shared_at: "2026-07-24T18:00:00.000Z",
    }),
    "2026-07-24T18:00:00.000Z",
  );
  assert.equal(
    latestPatientShareAt({ latest_shared_at: null, latest_map_shared_at: null }),
    null,
  );
});

test("patient access list keeps active accounts first and filters by name", () => {
  const accesses = [
    {
      patient_id: "patient_revoked",
      patient_name: "Beatriz",
      access_status: "revoked",
      created_at: "2026-07-20T10:00:00.000Z",
      revoked_at: "2026-07-22T10:00:00.000Z",
      last_login_at: null,
      shared_count: 0,
    },
    {
      patient_id: "patient_active_b",
      patient_name: "Álvaro",
      access_status: "active",
      created_at: "2026-07-20T10:00:00.000Z",
      revoked_at: null,
      last_login_at: null,
      shared_count: 1,
    },
    {
      patient_id: "patient_active_a",
      patient_name: "Ana",
      access_status: "active",
      created_at: "2026-07-20T10:00:00.000Z",
      revoked_at: null,
      last_login_at: null,
      shared_count: 2,
    },
  ];

  assert.deepEqual(
    filterPatientAccesses(accesses, "").map((patient) => patient.patient_id),
    ["patient_active_b", "patient_active_a", "patient_revoked"],
  );
  assert.deepEqual(
    filterPatientAccesses(accesses, "alv").map((patient) => patient.patient_id),
    ["patient_active_b"],
  );
});

test("invitation status separates active codes from compact history", () => {
  const invitations = [
    {
      id: "invite_active",
      status: "active",
      created_at: "2026-07-22T10:00:00.000Z",
      expires_at: "2026-07-29T10:00:00.000Z",
      used_at: null,
      revoked_at: null,
    },
    {
      id: "invite_used",
      status: "used",
      created_at: "2026-07-20T10:00:00.000Z",
      expires_at: "2026-07-27T10:00:00.000Z",
      used_at: "2026-07-21T10:00:00.000Z",
      revoked_at: null,
    },
    {
      id: "invite_expired",
      status: "expired",
      created_at: "2026-07-01T10:00:00.000Z",
      expires_at: "2026-07-08T10:00:00.000Z",
      used_at: null,
      revoked_at: null,
    },
    {
      id: "invite_revoked",
      status: "revoked",
      created_at: "2026-07-18T10:00:00.000Z",
      expires_at: "2026-07-25T10:00:00.000Z",
      used_at: null,
      revoked_at: "2026-07-19T10:00:00.000Z",
    },
  ];

  const result = splitInvitations(invitations);
  assert.deepEqual(result.active.map((invitation) => invitation.id), ["invite_active"]);
  assert.deepEqual(
    result.history.map((invitation) => invitation.id),
    ["invite_used", "invite_expired", "invite_revoked"],
  );
  assert.equal(invitationStatusLabel("revoked"), "Revogado");
});

test("professional API groups by stable patient id and filters every detail query", async () => {
  const [route, dashboard, portal, security] = await Promise.all([
    readFile(
      new URL("../app/api/portal/[...segments]/route.ts", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../app/ProfessionalDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/portal.ts", import.meta.url), "utf8"),
    readFile(new URL("../worker/security.ts", import.meta.url), "utf8"),
  ]);

  assert.match(route, /GROUP BY users\.id, users\.display_name/);
  assert.match(route, /patient_links\.therapist_id = \?/);
  assert.match(route, /entries\.shared_at IS NOT NULL AND entries\.revoked_at IS NULL/);
  assert.match(route, /patient_links\.patient_id = \?/);
  assert.match(route, /invitations\.expires_at > \?/);
  assert.match(route, /expires_at <= \? THEN 'expired'/);
  assert.match(route, /\/professional\/accesses/);
  assert.match(route, /revoke_patient_access/);
  assert.match(route, /issue_assisted_recovery/);
  assert.match(route, /mark_entry_viewed/);
  assert.match(route, /entry_views/);
  assert.match(route, /viewedEntry = path\.match\([\s\S]*?viewed/u);
  const viewedHandler = route.match(/if \(viewedEntry\)[\s\S]*?(?=\n  const viewedMapShare)/u)?.[0] ?? "";
  const viewedMutation = portal.match(/export async function markSharedEntryViewed[\s\S]*?(?=\nexport async function audit)/u)?.[0] ?? "";
  assert.match(viewedHandler, /requireSession\(request, "therapist"\)/u);
  assert.match(viewedHandler, /requireCsrf\(request, session\)/u);
  assert.match(viewedHandler, /markSharedEntryViewed\([\s\S]*?viewedEntry\[1\], session\.userId, input\.expected_updated_at/u);
  assert.match(viewedMutation, /INSERT INTO entry_views[\s\S]*?SELECT entries\.id/u);
  assert.match(viewedMutation, /patient_links\.therapist_id = \?/u);
  assert.match(viewedMutation, /patient_links\.status = 'active'[\s\S]*?users\.status = 'active'/u);
  assert.match(viewedMutation, /entries\.shared_at IS NOT NULL[\s\S]*?entries\.revoked_at IS NULL/u);
  assert.match(viewedMutation, /\? IS NULL OR entries\.updated_at = \?/u);
  assert.match(viewedMutation, /ON CONFLICT\(entry_id, therapist_id\) DO UPDATE/u);
  assert.match(viewedMutation, /RETURNING viewed_at/u);
  assert.match(route, /assisted_recovery_grants/);
  assert.match(route, /\/recovery-code/);
  assert.match(route, /A senha profissional não confere/);
  assert.match(route, /novo código valerá por 24 horas|24 \* 60 \* 60/u);
  assert.match(
    route,
    /UPDATE assisted_recovery_grants SET expires_at = \? WHERE user_id = \?/u,
  );
  assert.match(route, /DELETE FROM sessions WHERE user_id = \?/);
  assert.match(route, /patient_links\.therapist_id = \? AND patient_links\.patient_id = \?/);
  assert.match(portal, /expires_at > \?/);
  assert.match(security, /Cache-Control", "no-store, max-age=0"/);
  assert.doesNotMatch(
    route.match(/async function listSharedPatients[\s\S]*?return result\.results;/u)?.[0] ?? "",
    /email_hash|password|recovery|totp_secret/u,
  );
  assert.match(dashboard, /useState<ProfessionalArea>\("records"\)/);
  assert.match(dashboard, /Acessos de pacientes/);
  assert.match(dashboard, /Revogar acesso/);
  assert.match(dashboard, /Restaurar acesso/);
  assert.match(dashboard, /Gerar recuperação/);
  assert.match(dashboard, /Com pendências primeiro/);
  assert.match(dashboard, /Não vistos/);
  assert.match(dashboard, /Vistos/);
  assert.match(dashboard, /Salvando visualização/);
  assert.match(dashboard, /Concluir visualização/);
  assert.match(dashboard, /const restoreFocusAfterView = useRef\(false\)/);
  assert.equal(dashboard.match(/const restoreFocusAfterView = useRef\(false\)/g)?.length, 2);
  assert.match(
    dashboard,
    /if \(!restoreFocusAfterView\.current \|\| viewing\) return;[\s\S]*?if \(!unread && receiptFocus\.current\?\.canRestore\(\)\) summaryRef\.current\?\.focus\(\{ preventScroll: true \}\)/,
  );
  assert.match(
    dashboard,
    /restoreFocusAfterView\.current = true;[\s\S]*?onViewed\(entry\.id\)/,
  );
  assert.match(
    dashboard,
    /restoreFocusAfterView\.current = true;[\s\S]*?onViewed\(share\.map_id\)/,
  );
  assert.match(dashboard, /Atividade por paciente/u);
  assert.match(dashboard, /const PATIENT_LIST_PAGE_SIZE = 15/u);
  assert.equal(dashboard.match(/visiblePatients\.slice\(0, visiblePatientLimit\)/gu)?.length, 2);
  assert.equal(dashboard.match(/setVisiblePatientLimit\(PATIENT_LIST_PAGE_SIZE\)/gu)?.length, 5);
  assert.match(dashboard, /Mostrar mais pacientes: próximos/u);
  assert.match(dashboard, /Mostrar mais acessos: próximos/u);
  assert.equal(dashboard.match(/aria-live="polite"[\s\S]*?Exibindo \{displayedPatients\.length\}/gu)?.length, 2);
  assert.match(dashboard, /const latestSharedAt = latestPatientShareAt\(patient\)/u);
  assert.match(dashboard, /unreadCount > 0 \? " has-unread"/u);
  assert.match(dashboard, /Abrir conteúdos compartilhados por \$\{patientName\}/u);
  assert.match(dashboard, /Filtrar somente os registros por leitura/u);
  assert.match(dashboard, /visibleHistory = showAllHistory \? history : history\.slice\(0, 20\)/u);
  assert.match(dashboard, /visibleEntries = filteredEntries\.slice\(0, visibleEntryLimit\)/u);
  assert.match(
    dashboard,
    /setNotice\(null\);[\s\S]*?Visualização confirmada\. O paciente poderá ver essa confirmação no histórico\./,
  );
  assert.match(
    dashboard,
    /onGenerateRecovery\(patient, event\.currentTarget\)/,
  );
  assert.match(
    dashboard,
    /const recoveryTriggerRef = useRef<HTMLButtonElement \| null>\(null\)/,
  );
  assert.match(
    dashboard,
    /if \(trigger\?\.isConnected\)[\s\S]*?trigger\.focus\(\)[\s\S]*?patient-access-title/,
  );
  assert.equal(
    dashboard.match(/restoreRecoveryTriggerFocus\(\);/g)?.length,
    2,
  );
  assert.match(
    dashboard,
    /id="patient-access-title" tabIndex=\{-1\}/,
  );
  assert.match(
    dashboard,
    /const titleRef = useRef<HTMLHeadingElement>\(null\)[\s\S]*?titleRef\.current\?\.focus\(\)/,
  );
  assert.match(
    dashboard,
    /id="issued-recovery-title" ref=\{titleRef\} tabIndex=\{-1\}/,
  );
  assert.match(
    dashboard,
    /onRevoke\(invitation, event\.currentTarget\)/,
  );
  assert.match(
    dashboard,
    /item\?\.nextElementSibling\?\.querySelector<HTMLButtonElement>\("button"\)[\s\S]*?item\?\.previousElementSibling/,
  );
  assert.match(
    dashboard,
    /shouldRestoreFocus = true[\s\S]*?adjacentAction\?\.isConnected[\s\S]*?active-invitations-title[\s\S]*?focusTarget\?\.focus\(\)/,
  );
  assert.match(
    dashboard,
    /id="active-invitations-title" tabIndex=\{-1\}/,
  );
  assert.match(dashboard, /const LATEST_INVITATION_CODE_VISIBLE_MS = 2 \* 60 \* 1000/u);
  assert.match(
    dashboard,
    /if \(nextArea !== "invitations"\) setLatestCode\(""\)/u,
  );
  assert.match(
    dashboard,
    /window\.setTimeout\([\s\S]*?LATEST_INVITATION_CODE_VISIBLE_MS/u,
  );
  assert.match(
    dashboard,
    /document\.addEventListener\("visibilitychange", refreshVisibleInvitations\)/u,
  );
  assert.match(
    dashboard,
    /if \(area === "invitations"\) void loadInvitations\(\)/u,
  );
  const disclosureToggle =
    dashboard.match(/onToggle=\{\(event\) => \{[\s\S]*?\}\}/u)?.[0] ?? "";
  assert.doesNotMatch(disclosureToggle, /onViewed/u);
  assert.match(dashboard, /Sua senha profissional/);
  assert.match(dashboard, /Código atual do autenticador/);
  assert.match(dashboard, /aguarde o número exibido mudar/);
  assert.match(dashboard, /Ele aparece\s+somente agora/u);
  assert.match(dashboard, /AbortController/);
  assert.match(dashboard, /type="search"/);
  assert.doesNotMatch(dashboard, /localStorage|sessionStorage|dangerouslySetInnerHTML/);
  assert.doesNotMatch(`${route}\n${dashboard}`, /BREVO|Brevo/u);
});

test("professional dashboard preserves useful work through partial and transient failures", async () => {
  const dashboard = await readFile(
    new URL("../app/ProfessionalDashboard.tsx", import.meta.url),
    "utf8",
  );
  const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

  assert.match(dashboard, /Promise\.allSettled\(\[/u);
  assert.match(dashboard, /entryResult\.status === "fulfilled"[\s\S]*?setEntries\(/u);
  assert.match(dashboard, /mapResult\.status === "fulfilled"[\s\S]*?setMapShares\(/u);
  assert.match(dashboard, /Os registros não puderam ser \$\{refresh/u);
  assert.match(dashboard, /As partes do mapa não puderam ser \$\{refresh/u);
  assert.equal(dashboard.match(/retained-data-warning/gu)?.length, 4);
  assert.match(styles, /\.retained-data-warning\{min-height:0/u);

  assert.match(dashboard, /const pendingViewedFocus = useRef<string \| null>\(null\)/u);
  assert.match(dashboard, /pendingViewedFocus\.current = entryId/u);
  assert.match(
    dashboard,
    /professional-record-disclosure\.is-unread > summary[\s\S]*?unreadFilterRef\.current/u,
  );
  assert.match(
    dashboard,
    /function showPrivacyMode\(\)[\s\S]*?setEntriesLoading\(false\)[\s\S]*?setEntriesRefreshing\(false\)/u,
  );
  assert.match(
    dashboard,
    /function hidePrivacyMode\(\)[\s\S]*?loadPatientEntries\([\s\S]*?selectedPatient/u,
  );
});

test("registration commits account, invitation, link, session and audit atomically", async () => {
  const [route, portal] = await Promise.all([
    readFile(
      new URL("../app/api/portal/[...segments]/route.ts", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../lib/portal.ts", import.meta.url), "utf8"),
  ]);
  const registration =
    route.match(
      /async function register[\s\S]*?(?=\nasync function recoverAccount)/u,
    )?.[0] ?? "";

  assert.match(registration, /DB\.batch\(registrationStatements\)/);
  assert.match(registration, /session\.statement/);
  assert.match(registration, /prepareAudit\(patientId, "register", "account"\)/);
  assert.match(registration, /UPDATE invitations[\s\S]*?used_at IS NULL/u);
  assert.match(
    registration,
    /SELECT therapist_id[\s\S]*?patient_id = \? AND used_at = \?/u,
  );
  assert.doesNotMatch(registration, /SELECT \* FROM users WHERE id/);
  assert.doesNotMatch(registration, /await createSession/);
  assert.match(portal, /export async function prepareSession/);
  assert.match(portal, /export function prepareAudit/);
});

test("local restore rehearsal stays synthetic and offline", async () => {
  const [rehearsal, packageSource] = await Promise.all([
    readFile(
      new URL("../scripts/rehearse-local-restore.mjs", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);
  const packageJson = JSON.parse(packageSource);

  assert.equal(
    packageJson.scripts["test:restore-local"],
    "node scripts/rehearse-local-restore.mjs",
  );
  assert.match(rehearsal, /mkdtemp/);
  assert.match(rehearsal, /data: "synthetic-only"/);
  assert.match(rehearsal, /production_requests: 0/);
  assert.match(rehearsal, /PRAGMA integrity_check/);
  assert.match(rehearsal, /PRAGMA foreign_key_check/);
  assert.doesNotMatch(
    rehearsal,
    /fetch\(|XMLHttpRequest|WebSocket|https?:\/\/|wrangler|cloudflare/iu,
  );
});

test("public smoke check stays unauthenticated and read-only", async () => {
  const [script, packageText] = await Promise.all([
    readFile(new URL("../scripts/smoke-public.mjs", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);
  const packageJson = JSON.parse(packageText);

  assert.equal(
    packageJson.scripts["test:smoke-public"],
    "node scripts/smoke-public.mjs",
  );
  assert.match(script, /scope: "public-read-only"/u);
  assert.match(script, /authenticated_requests: 0/u);
  assert.match(script, /production_writes: 0/u);
  assert.match(script, /method: "GET"/u);
  assert.match(script, /\/api\/portal\/health/u);
  assert.doesNotMatch(
    script,
    /method:\s*"(?:POST|PUT|PATCH|DELETE)"|authorization|x-csrf-token|cookie\s*:/iu,
  );
});

test("unexpected registration errors emit only bounded technical metadata", async () => {
  const route = await readFile(
    new URL("../app/api/portal/[...segments]/route.ts", import.meta.url),
    "utf8",
  );
  const logger =
    route.match(
      /function logTechnicalFailure[\s\S]*?(?=\nasync function portalOperation)/u,
    )?.[0] ?? "";

  assert.match(logger, /portal_request_failed/);
  assert.match(logger, /occurrence_id/);
  assert.match(logger, /duration_ms/);
  assert.match(logger, /technicalRoute\(path\)/);
  assert.doesNotMatch(logger, /route:\s*path/u);
  assert.doesNotMatch(
    logger,
    /input|email|password|invitation_code|recovery_code|cookie|token|cf-connecting-ip/u,
  );
  assert.doesNotMatch(logger, /console\.error\(\s*error/u);
});

test("registration errors do not confirm an existing account and request bodies stop at the limit", async () => {
  const [route, portal, security] = await Promise.all([
    readFile(
      new URL("../app/api/portal/[...segments]/route.ts", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../lib/portal.ts", import.meta.url), "utf8"),
    readFile(new URL("../../SECURITY.md", import.meta.url), "utf8"),
  ]);
  const registration =
    route.match(
      /async function register[\s\S]*?(?=\nasync function recoverAccount)/u,
    )?.[0] ?? "";
  const routeNormalizer =
    route.match(
      /function technicalRoute[\s\S]*?(?=\nfunction logTechnicalFailure)/u,
    )?.[0] ?? "";

  assert.doesNotMatch(registration, /Já existe uma conta com este e-mail/u);
  assert.match(registration, /Não foi possível criar a conta/);
  assert.match(routeNormalizer, /\/entries\/:entryId/);
  assert.match(routeNormalizer, /\/professional\/patients\/:patientId/);
  assert.match(routeNormalizer, /"\/unknown"/);
  assert.match(portal, /request\.body\?\.getReader\(\)/);
  assert.match(portal, /receivedBytes > maximumBytes/);
  assert.match(portal, /if \(!tooLarge\) raw \+= decoder\.decode/);
  assert.match(portal, /if \(tooLarge\) throw new PortalError\(413/);
  assert.match(security, /Não publique detalhes/);
  assert.doesNotMatch(security, /senha real|token real|código real/iu);
});

test("authentication limits are atomic and include privacy-preserving IP ceilings", async () => {
  const [portal, route] = await Promise.all([
    readFile(new URL("../lib/portal.ts", import.meta.url), "utf8"),
    readFile(
      new URL("../app/api/portal/[...segments]/route.ts", import.meta.url),
      "utf8",
    ),
  ]);
  const limiter =
    portal.match(
      /async function consumeRateLimitWindow[\s\S]*?(?=\nexport async function userByEmail)/u,
    )?.[0] ?? "";

  assert.match(limiter, /INSERT INTO auth_windows/u);
  assert.match(limiter, /ON CONFLICT\(key\) DO UPDATE/u);
  assert.match(limiter, /auth_windows\.count < \?/u);
  assert.match(limiter, /RETURNING count/u);
  assert.doesNotMatch(limiter, /SELECT count|UPDATE auth_windows SET count/u);
  assert.match(limiter, /request\.headers\.get\("cf-connecting-ip"\)/u);
  assert.doesNotMatch(limiter, /x-forwarded-for/iu);
  assert.match(limiter, /hmac\(APP_SECRET, `rate:ip:/u);
  assert.match(route, /"login"[\s\S]*?ipLimit: 60/u);
  assert.match(route, /"register"[\s\S]*?ipLimit: 30/u);
  assert.match(route, /"recover"[\s\S]*?ipLimit: 30/u);
});

test("Meu mapa persistence is migration-gated, patient-only and conflict-safe", async () => {
  const [route, backend, runtime, migration, cleanupMigration, restore] = await Promise.all([
    readFile(
      new URL("../app/api/portal/[...segments]/route.ts", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../lib/patient-map-draft.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/runtime.ts", import.meta.url), "utf8"),
    readFile(
      new URL("../drizzle/0003_patient_map_drafts.sql", import.meta.url),
      "utf8",
    ),
    readFile(
      new URL("../drizzle/0005_patient_map_reset_cleanup.sql", import.meta.url),
      "utf8",
    ),
    readFile(
      new URL("../scripts/rehearse-local-restore.mjs", import.meta.url),
      "utf8",
    ),
  ]);

  assert.match(route, /"\/map-draft"/u);
  assert.match(
    route,
    /path === "\/map-draft"[\s\S]*?requireSession\(request, "patient"\)/u,
  );
  assert.match(route, /patchPatientMapDraft\(DB, session\.userId, input, APP_SECRET\)/u);
  assert.match(route, /resetPatientMapDraft\(DB, session\.userId, input\)/u);
  assert.match(route, /requireCsrf\(request, session\)/u);
  assert.doesNotMatch(route, /patient_map_draft_fields/u);

  assert.match(backend, /map_draft_generation_conflict/u);
  assert.match(backend, /map_draft_field_conflict/u);
  assert.match(backend, /map_draft_request_reused/u);
  assert.match(backend, /base_revision/u);
  assert.match(backend, /new TextEncoder\(\)\.encode[\s\S]*?4_096/u);
  assert.match(backend, /assertExactKeys[\s\S]*?content_version/u);
  assert.match(backend, /field\.type[\s\S]*?field\.id/u);
  assert.match(backend, /patientId/u);
  assert.match(
    backend,
    /database\.batch\(\[[\s\S]*?UPDATE patient_map_draft_fields[\s\S]*?DELETE FROM patient_map_draft_fields/u,
  );
  assert.match(
    backend,
    /DELETE FROM patient_map_shares[\s\S]*?changes\(\) = 1/u,
  );
  assert.match(
    backend,
    /DELETE FROM patient_map_draft_fields[\s\S]*?field_type <> \? AND generation <= \?/u,
  );
  assert.match(route, /result\.ok && !result\.payload\.idempotent/u);
  assert.match(
    backend,
    /state\.generation = \?[\s\S]*?state\.revision = \?[\s\S]*?state\.request_id = \?/u,
  );
  assert.match(
    backend,
    /purgeFieldsFromClearedGeneration[\s\S]*?generation <= \?[\s\S]*?state\.request_id = \?/u,
  );
  assert.doesNotMatch(
    backend,
    /\baudit\b|access_logs|patient_links|therapist|console\./u,
  );

  assert.match(migration, /ON DELETE cascade/u);
  assert.match(migration, /patient_map_draft_request_idx/u);
  assert.match(migration, /WHERE .*request_id.*<> ''/u);
  assert.match(migration, /length\(.*value.*\) <= 4096/u);
  assert.match(migration, /generation.*>= 1/u);
  assert.match(migration, /field_id.*BETWEEN 1 AND 80/u);
  assert.match(cleanupMigration, /DELETE FROM `patient_map_draft_fields`/u);
  assert.match(cleanupMigration, /`field_type` <> 'state'/u);
  assert.match(
    cleanupMigration,
    /`state`\.`generation` <> `patient_map_draft_fields`\.`generation`/u,
  );
  assert.doesNotMatch(runtime, /patient_map_draft_fields/u);
  assert.match(runtime, /Tabelas[\s\S]*?novas não entram aqui/u);
  assert.match(restore, /0003_patient_map_drafts\.sql/u);
  assert.match(restore, /0005_patient_map_reset_cleanup\.sql/u);
  assert.match(restore, /patient_map_draft_fields/u);
});

test("Meu mapa sharing is explicit, revocable and read-only for the professional", async () => {
  const [route, sharing, migration, patientUi, professionalUi, restore] =
    await Promise.all([
      readFile(
        new URL("../app/api/portal/[...segments]/route.ts", import.meta.url),
        "utf8",
      ),
      readFile(new URL("../lib/patient-map-sharing.ts", import.meta.url), "utf8"),
      readFile(
        new URL("../drizzle/0004_patient_map_sharing.sql", import.meta.url),
        "utf8",
      ),
      readFile(new URL("../app/PatientMapShell.tsx", import.meta.url), "utf8"),
      readFile(new URL("../app/ProfessionalDashboard.tsx", import.meta.url), "utf8"),
      readFile(
        new URL("../scripts/rehearse-local-restore.mjs", import.meta.url),
        "utf8",
      ),
    ]);

  assert.match(route, /\/map-sharing\/:mapId/u);
  assert.match(route, /requireSession\(request, "patient"\)/u);
  assert.match(route, /requireSession\(request, "therapist"\)/u);
  assert.match(route, /requireCsrf\(request, session\)/u);
  assert.match(route, /sharePatientMap\(DB, session\.userId/u);
  assert.match(route, /revokePatientMapShare\(DB, session\.userId/u);
  assert.match(route, /markPatientMapShareViewed/u);

  assert.match(sharing, /readPatientMapDraft/u);
  assert.match(sharing, /parts|map\.sections/u);
  assert.match(sharing, /DELETE FROM patient_map_shares/u);
  assert.match(
    sharing,
    /INSERT INTO patient_map_shares[\s\S]*?state\.generation = \?[\s\S]*?draft\.generation/u,
  );
  assert.match(
    sharing,
    /patient_links\.status = 'active'[\s\S]*?if \(!writeResult\.meta\.changes\)/u,
  );
  assert.match(sharing, /patient_links\.status = 'active'/u);
  assert.match(sharing, /viewed_at = NULL/u);
  assert.doesNotMatch(sharing, /console\.|access_logs/u);

  assert.match(migration, /ON DELETE cascade/u);
  assert.match(migration, /patient_map_shares_therapist_idx/u);
  assert.match(migration, /length\(.*snapshot.*\) BETWEEN 2 AND 65536/u);
  assert.match(restore, /0004_patient_map_sharing\.sql/u);
  assert.match(restore, /patient_map_shares/u);

  assert.match(patientUi, /O que Mateus pode ver/u);
  assert.match(patientUi, /Enviar novamente/u);
  assert.match(patientUi, />\s*Parar de compartilhar\s*</u);
  assert.match(patientUi, /Todo o\s+restante do mapa continua privado/iu);
  assert.match(patientUi, /Esta síntese fica privada e não entra no compartilhamento dos temas/iu);
  assert.match(professionalUi, /Somente leitura/u);
  assert.match(professionalUi, /Concluir visualização/u);
});

test("aviso de crise cita 192 e 188 e leva à página de cuidados", async () => {
  const app = await readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8");
  const footer = app.slice(app.indexOf("function EmergencyFooter"));
  assert.match(footer, /não é acompanhado em tempo real/iu);
  assert.match(footer, /ligue 192/u);
  assert.match(footer, /CVV[\s\S]{0,80}188/u);
  assert.match(footer, /careUrl\(config\)/u);
  assert.match(footer, /Cuidados e ajuda imediata/u);

  const editor = app.slice(
    app.indexOf("function EntryForm"),
    app.indexOf("function EntryDetails"),
  );
  assert.match(editor, /entry-safety-note/u);
  assert.match(editor, /não é lido em tempo real/iu);
  assert.match(editor, /192/u);
  assert.match(editor, /188/u);
  assert.match(editor, /Cuidados e ajuda imediata/u);
  // O aviso é fixo: não depende do que a pessoa escreveu.
  assert.doesNotMatch(editor, /draft\.[a-z]+[^\n]*entry-safety-note/u);

  assert.match(app, /new URL\("cuidados\/", config\.public_site_url\)/u);
});

test("aviso de privacidade de 13/12/2026 declara responsável, nuvem, cifra, acesso técnico e cópias", async () => {
  const privacy = (await readFile(
    new URL("../app/privacidade/page.tsx", import.meta.url), "utf8",
  )).replace(/\s+/gu, " ");
  assert.match(privacy, /CRP 08\/38930/u);
  assert.match(privacy, /Cloudflare/u);
  assert.match(privacy, /guardados de forma cifrada no banco de dados/u);
  assert.match(privacy, /A chave fica no mesmo serviço de nuvem/u);
  assert.doesNotMatch(privacy, /formato legível/u);
  assert.match(privacy, /A versão anterior era de 14 de novembro de 2026/u);
  assert.match(privacy, /administrador técnico/u);
  assert.match(privacy, /inclusive depois de o acesso ser desativado/u);
  assert.match(privacy, /cópias automáticas de segurança[^.]*até 30 dias/u);
  assert.match(privacy, /Mudanças neste aviso/u);
  // O que já era prometido continua escrito.
  assert.match(privacy, /Cada novo registro nasce privado/u);
  assert.match(privacy, /por até 180 dias/u);
});

test("mudança do aviso de privacidade é comunicada só a pacientes com versão anterior", async () => {
  const { privacyNoticePending } = await import("../lib/privacy-notice.ts");
  assert.equal(privacyNoticePending("patient", "2026-10-08", "2026-11-14"), true);
  assert.equal(privacyNoticePending("patient", "2026-11-14", "2026-11-14"), false);
  assert.equal(privacyNoticePending("therapist", "2026-10-08", "2026-11-14"), false);
  assert.equal(privacyNoticePending("patient", null, "2026-11-14"), true);

  const [route, portal, app, banner] = await Promise.all([
    readFile(new URL("../app/api/portal/[...segments]/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/portal.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/PrivacyNoticeUpdate.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(portal, /users\.privacy_version AS privacyVersion/u);
  assert.match(route, /privacy_notice_pending/u);
  const handler = route.slice(route.indexOf('if (path === "/account/privacy-notice")'));
  assert.notEqual(handler.length, route.length, "rota de ciência do aviso");
  const block = handler.slice(0, 900);
  assert.match(block, /requireSession\(request, "patient"\)/u);
  assert.match(block, /requireCsrf\(request, session\)/u);
  assert.match(block, /UPDATE users SET privacy_version = \? WHERE id = \?/u);
  assert.match(block, /acknowledge_privacy_notice/u);
  assert.match(app, /<PrivacyNoticeUpdate/u);
  assert.match(banner, /O aviso de privacidade foi atualizado/u);
  assert.match(banner, /href="\/privacidade\/"/u);
  assert.match(banner, /Entendi/u);
  // Ciência do aviso não é guardada no aparelho.
  assert.doesNotMatch(banner, /localStorage|sessionStorage/u);
});
