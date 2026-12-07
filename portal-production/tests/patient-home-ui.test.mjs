import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import axe from "axe-core";

const baseUrl = process.env.PORTAL_HOME_UI_BASE_URL;
const browserName = process.env.PORTAL_HOME_UI_BROWSER ?? "chromium";
const outputDir = resolve(process.env.PORTAL_HOME_UI_OUTPUT ?? "/tmp/area-paciente-home-ui");
if (!["chromium", "webkit"].includes(browserName)) {
  throw new Error("Use chromium ou webkit para validar o início do paciente.");
}
if (baseUrl) {
  const url = new URL(baseUrl);
  if (!["http:", "https:"].includes(url.protocol)
    || !new Set(["localhost", "127.0.0.1", "::1", "[::1]"]).has(url.hostname)
    || url.username || url.password) {
    throw new Error("Os testes do início aceitam somente um servidor local isolado.");
  }
}

const timestamp = "2026-10-08T12:00:00.000Z";
const syntheticEntries = [
  {
    id: "synthetic-home-private",
    title: "Um registro privado de teste",
    happened: "Conteúdo sintético e neutro para verificar a interface local.",
    body: "", thoughts: "", urge: "", message: "", emotion: "Dúvida", intensity: 4,
    created_at: timestamp, updated_at: timestamp,
    shared_at: null, revoked_at: null, viewed_at: null,
  },
  {
    id: "synthetic-home-viewed",
    title: "Um registro visualizado de teste",
    happened: "Conteúdo sintético e neutro para verificar a interface local.",
    body: "", thoughts: "", urge: "", message: "", emotion: "Alívio", intensity: 3,
    created_at: "2026-10-07T12:00:00.000Z", updated_at: "2026-10-07T12:00:00.000Z",
    shared_at: "2026-10-07T12:05:00.000Z", revoked_at: null, viewed_at: timestamp,
  },
  {
    id: "synthetic-home-awaiting",
    title: "Um registro compartilhado de teste",
    happened: "Conteúdo sintético e neutro para verificar a interface local.",
    body: "", thoughts: "", urge: "", message: "", emotion: "Dúvida", intensity: 5,
    created_at: timestamp, updated_at: timestamp,
    shared_at: timestamp, revoked_at: null, viewed_at: null,
  },
];

// The flow under test is: synthetic patient home -> loaded/pending/error states
// and keyboard navigation -> truthful summaries, readable controls and useful focus.
// Browser plugin not available; use the installed Playwright browsers without
// sending any portal API request to the local backend or to production.
describe("patient home — isolated mocked API only", { skip: !baseUrl }, () => {
  let browser;
  let expect;
  const fixtures = new Set();

  before(async () => {
    const playwright = await import("../../node_modules/@playwright/test/index.mjs");
    expect = playwright.expect;
    browser = await playwright[browserName].launch({ headless: true });
    await mkdir(outputDir, { recursive: true });
  });

  after(async () => {
    for (const fixture of fixtures) {
      fixture.releaseEntries();
      fixture.releaseRefresh();
      await fixture.context.close();
    }
    await browser?.close();
  });

  async function openHome({
    entries = syntheticEntries,
    entriesAfterInitial = entries,
    entriesStatus = 200,
    entriesStatusAfterInitial = entriesStatus,
    pendingEntries = false,
    pendingRefresh = false,
    name = "Paciente Sintético",
    viewport = { width: 1366, height: 900 },
    privacyNoticePending,
  } = {}) {
    const context = await browser.newContext({
      viewport,
      serviceWorkers: "block",
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    let releaseEntries;
    const entriesGate = new Promise((resolveGate) => { releaseEntries = resolveGate; });
    if (!pendingEntries) releaseEntries();
    let releaseRefresh;
    const refreshGate = new Promise((resolveGate) => { releaseRefresh = resolveGate; });
    if (!pendingRefresh) releaseRefresh();
    const controls = {
      entriesRequests: 0,
      unexpected: [],
      foreignRequests: [],
      mutations: [],
      runtimeErrors: [],
      expectedHttpFailures: [],
    };
    const fixture = { context, page, controls, releaseEntries, releaseRefresh };
    fixtures.add(fixture);

    page.on("pageerror", (error) => controls.runtimeErrors.push(error.message));
    page.on("console", (message) => {
      if (!["error", "warning"].includes(message.type())) return;
      const text = message.text();
      if (text === "Service Worker registration blocked by Playwright") return;
      if ((entriesStatus >= 400 || entriesStatusAfterInitial >= 400)
        && /Failed to load resource: the server responded with a status of 503\b/u.test(text)) {
        controls.expectedHttpFailures.push(text);
        return;
      }
      controls.runtimeErrors.push(text);
    });
    const origin = new URL(baseUrl).origin;
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) {
        controls.foreignRequests.push(url.origin);
        await route.abort();
        return;
      }
      await route.continue();
    });
    await page.route("**/api/portal/**", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const path = url.pathname.replace(/^\/api\/portal/u, "");
      const respond = (payload, status = 200) => route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(payload),
      });
      if (url.origin !== origin) {
        controls.foreignRequests.push(url.origin);
        return route.abort();
      }
      if (request.method() !== "GET") {
        controls.mutations.push(`${request.method()} ${path}`);
        if (privacyNoticePending && request.method() === "POST" && path === "/account/privacy-notice") {
          return respond({ ok: true, privacy_notice_pending: false });
        }
        return respond({ error: "Este teste não permite gravações." }, 405);
      }
      if (path === "/config") return respond({
        configured: true, pending: false, privacy_version: "2026-10-08",
        public_site_url: "https://psico-mateus.github.io/",
        guide_url: "https://psico-mateus.github.io/guia-emocoes/",
        care_url: "https://psico-mateus.github.io/cuidados/",
      });
      if (path === "/session") return respond({
        user: {
          id: "synthetic-home-patient", name, role: "patient",
          ...(privacyNoticePending === undefined ? {} : { privacy_notice_pending: privacyNoticePending }),
        },
        csrf: "synthetic-home-csrf",
      });
      if (path === "/entries") {
        controls.entriesRequests += 1;
        const initialRead = controls.entriesRequests === 1;
        const status = initialRead ? entriesStatus : entriesStatusAfterInitial;
        await entriesGate;
        if (!initialRead) await refreshGate;
        return status === 200
          ? respond({ entries: structuredClone(initialRead ? entries : entriesAfterInitial) })
          : respond({ error: "Não foi possível consultar os registros neste teste." }, status);
      }
      if (path === "/notices") return respond({ notices: [], unread_count: 0, next_cursor: null });
      if (path === "/map-sharing") return respond({ shares: [] });
      if (path === "/map-draft") return respond({ content_version: "mapa-pessoal-refinado-ouro-v1", generation: 1, fields: [] });
      controls.unexpected.push(`${request.method()} ${path}`);
      return respond({ error: "Rota não simulada; nenhuma requisição foi encaminhada ao servidor." }, 500);
    });

    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await expect(page).toHaveTitle(/Área do paciente/u);
    await expect(page.getByRole("heading", { level: 1, name: `Olá, ${name}.`, exact: true })).toBeVisible();
    await expect(page.locator(".patient-start, .patient-start-card, .patient-mobile-record")).toHaveCount(0);
    await assertResponsiveRecordAction(page, viewport.width);
    assert.equal(new URL(page.url()).origin, origin);
    await expect(page.locator("vite-error-overlay, nextjs-portal")).toHaveCount(0);
    return fixture;
  }

  async function assertResponsiveRecordAction(page, width) {
    const record = page.locator(".patient-home-record");
    await expect(record).toHaveCount(1);
    await expect(page.getByRole("button", { name: /^Registrar algo/u })).toHaveCount(1);
    await expect(record).toBeVisible();
    await expect(record).toContainText("Guardar uma situação, emoção ou dúvida.");
    await expect(page.locator(".patient-welcome-top #patient-home-title")).toHaveCount(1);
    await expect(page.locator(".patient-welcome-top .patient-home-record")).toHaveCount(1);
    await expect(page.locator(".patient-welcome-bottom .patient-overview")).toHaveCount(1);
    await expect(page.locator(".patient-notices")).toBeVisible();
    const layout = await page.evaluate(() => {
      const record = document.querySelector(".patient-home-record");
      const notices = document.querySelector(".patient-notices");
      const summary = document.querySelector(".patient-welcome-bottom");
      const follows = (first, second) => Boolean(first && second && (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING));
      return {
        record: record?.getBoundingClientRect().toJSON(),
        notices: notices?.getBoundingClientRect().toJSON(),
        summary: summary?.getBoundingClientRect().toJSON(),
        readingOrder: follows(record, notices) && follows(notices, summary),
      };
    });
    assert.ok(layout.record && layout.notices && layout.summary, "Record action, notices and summary must have rendered bounds.");
    assert.equal(layout.readingOrder, true, "Reading and keyboard order: record action, notices, then the summary.");
    if (width <= 900) {
      assert.ok(layout.record.bottom <= layout.notices.top, `At ${width}px, the record action must appear above notices.`);
      assert.ok(layout.notices.bottom <= layout.summary.top, `At ${width}px, notices must appear above the summary.`);
    } else {
      assert.ok(layout.notices.left >= layout.record.right, "On wide screens, notices sit to the right of the welcome card.");
      assert.ok(layout.record.bottom <= layout.summary.top, "On wide screens, the summary continues the welcome card below the record action.");
    }
  }

  async function assertHomeReadability(page) {
    if (await page.locator(".patient-home").count() === 0) return;
    const texts = await page.locator([
      ".patient-hero-copy > p", ".patient-home-privacy", ".patient-home-record-copy > strong",
      ".patient-home-record-copy > span", ".patient-home-areas li", ".patient-overview-metrics strong",
      ".patient-overview-metrics small", ".patient-sharing-state-count", ".patient-sharing-state-copy", ".overview-number",
    ].join(", ")).evaluateAll((elements) => elements.filter((element) =>
      element.getClientRects().length > 0 && window.getComputedStyle(element).visibility !== "hidden",
    ).map((element) => ({ text: element.textContent.trim(), fontSize: Number.parseFloat(window.getComputedStyle(element).fontSize) })));
    assert.ok(texts.length > 0, "Main home text remains rendered.");
    for (const item of texts) assert.ok(item.fontSize >= 16, `${item.text}: main home text must remain at least 16px.`);
    for (const number of await page.locator(".patient-overview .overview-number").all()) {
      await expect(number).toBeVisible();
    }
    for (const state of await page.locator(".patient-overview-metrics small, .patient-sharing-states li").all()) {
      await expect(state).toBeVisible();
    }
    await expect(page.locator(".patient-hero .patient-home-privacy")).toHaveCount(0);
    const privacy = page.locator(".patient-overview-footer .patient-home-privacy");
    await expect(privacy).toHaveCount(1);
    await expect(privacy).toBeVisible();
    await expect(privacy).toHaveText("Seus registros começam privados. Nada é compartilhado automaticamente.");
    await expect(page.locator(".patient-home-privacy")).toHaveCount(1);
    const groupedStates = await page.locator(".patient-sharing-states li").evaluateAll(states => states.map(state => ({
      count: state.querySelectorAll(".patient-sharing-state-count").length,
      copy: state.querySelectorAll(".patient-sharing-state-copy").length,
      paired: Boolean(state.querySelector(".patient-sharing-state-copy")?.contains(state.querySelector(".patient-sharing-state-count"))),
    })));
    assert.ok(groupedStates.every(state => state.count === 1 && state.copy === 1 && state.paired),
      "Each sharing state must group a readable count with its matching label.");
  }

  async function checkHealthy(fixture, label) {
    const { page, controls } = fixture;
    assert.deepEqual(controls.unexpected, [], "Every API call must use a synthetic response.");
    assert.deepEqual(controls.foreignRequests, [], "No production or other foreign network request.");
    assert.deepEqual(controls.mutations, [], "Home browsing and keyboard navigation must be read-only.");
    assert.deepEqual(controls.runtimeErrors, [], "No unexpected browser error or warning.");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "No horizontal overflow.");
    await assertHomeReadability(page);
    await page.addScriptTag({ content: axe.source });
    const violations = await page.evaluate(async () => {
      const result = await window.axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
      });
      return result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }));
    });
    assert.deepEqual(violations, [], "Automated accessibility checks.");
    await page.screenshot({ path: resolve(outputDir, `${label}-${browserName}.png`), fullPage: false });
  }

  for (const viewport of [{ width: 390, height: 844 }, { width: 1366, height: 900 }]) {
    test(`privacy notice update ${viewport.width}px: shown once, readable, and acknowledged only by the explicit action`, async () => {
      const fixture = await openHome({ privacyNoticePending: true, viewport });
      const { page, controls } = fixture;
      const banner = page.locator(".privacy-notice-update");
      await expect(banner).toHaveCount(1);
      await expect(banner).toBeInViewport();
      assert.equal(await banner.evaluate((node) => {
        const workspace = document.querySelector(".patient-home-layout");
        return Boolean(workspace && (node.compareDocumentPosition(workspace) & Node.DOCUMENT_POSITION_FOLLOWING));
      }), true, "The update notice must come before the home workspace in reading order.");
      await expect(banner.getByRole("heading", { level: 2 })).toHaveText("O aviso de privacidade foi atualizado");
      await expect(banner).toContainText("14 de novembro de 2026");
      await expect(banner).toContainText("Nada mudou em quem pode ver seus registros.");
      const link = banner.getByRole("link", { name: /Ler o aviso/u });
      await expect(link).toHaveAttribute("href", "/privacidade/");
      await expect(link).toHaveAttribute("target", "_blank");
      assert.deepEqual(controls.mutations, [], "Opening the home must not acknowledge the notice.");
      await checkHealthy(fixture, `home-privacy-notice-update-${viewport.width}`);
      await banner.getByRole("button", { name: "Entendi", exact: true }).click();
      await expect(banner).toHaveCount(0);
      assert.deepEqual(controls.mutations, ["POST /account/privacy-notice"]);
      assert.deepEqual(controls.unexpected, []);
      assert.deepEqual(controls.runtimeErrors, []);
    });
  }

  test("privacy notice update stays hidden when nothing changed for this patient", async () => {
    const fixture = await openHome({ privacyNoticePending: false });
    await expect(fixture.page.locator(".privacy-notice-update")).toHaveCount(0);
    await checkHealthy(fixture, "home-privacy-notice-current");
  });

  test("pending entries never masquerade as zero records or zero private records", async () => {
    const fixture = await openHome({ pendingEntries: true });
    const overview = fixture.page.locator(".patient-overview");
    await expect(overview.locator(".overview-number")).toHaveText(["…", "…"]);
    await expect(overview).toContainText("Consultando seus registros…");
    await expect(overview).toContainText("Consultando visualizações…");
    await expect(overview).not.toContainText(/Nenhum registro|0 registros|0 registro privado/u);
    await expect(overview.getByRole("button", { name: "Atualizar", exact: true })).toBeDisabled();
    await checkHealthy(fixture, "home-pending-desktop");
    fixture.releaseEntries();
    await expect(overview.locator(".overview-number")).toHaveText(["3", "2"]);
  });

  test("failed initial entries are unavailable, not an empty history", async () => {
    const fixture = await openHome({ entriesStatus: 503 });
    const overview = fixture.page.locator(".patient-overview");
    await expect(overview.locator(".overview-number")).toHaveText(["—", "—"]);
    await expect(overview).toContainText("Resumo indisponível. Tente carregar novamente.");
    await expect(overview).toContainText("Não foi possível consultar os compartilhamentos.");
    await expect(overview).not.toContainText(/Nenhum registro|0 registros/u);
    await expect(fixture.page.getByRole("button", { name: "Tentar carregar os registros novamente" })).toBeVisible();
    await checkHealthy(fixture, "home-unavailable-desktop");
  });

  test("a confirmed empty dataset shows accurate zero counts", async () => {
    const fixture = await openHome({ entries: [] });
    const overview = fixture.page.locator(".patient-overview");
    await expect(overview.locator(".overview-number")).toHaveText(["0", "0"]);
    await expect(overview).toContainText("Nenhum registro está privado.");
    await expect(overview).toContainText("Nenhum registro está visível para Mateus.");
    await expect(overview).not.toContainText("Resumo indisponível");
    await expect(fixture.page.getByRole("button", { name: /^Registrar algo/u })).toBeVisible();
    await checkHealthy(fixture, "home-empty-desktop");
  });

  test("loaded summary separates three records, two shared and one viewed", async () => {
    const fixture = await openHome();
    const overview = fixture.page.locator(".patient-overview");
    await expect(overview.locator(".overview-number")).toHaveText(["3", "2"]);
    await expect(overview).toContainText("1 privado · só você vê.");
    await expect(overview.locator(".patient-sharing-states .patient-sharing-state-count")).toHaveText(["1", "1"]);
    await expect(overview.locator(".patient-sharing-states .patient-sharing-state-copy")).toHaveText(["1 visualizado", "1 aguarda visualização"]);
    await expect(overview).toContainText("Nada é compartilhado automaticamente.");
    await checkHealthy(fixture, "home-loaded-desktop");
  });

  test("plural summary preserves private, viewed and awaiting counts in paired states", async () => {
    const entries = syntheticEntries.flatMap((entry, index) => [
      { ...entry, id: `synthetic-home-plural-${index}-a` },
      { ...entry, id: `synthetic-home-plural-${index}-b` },
    ]);
    const fixture = await openHome({ entries, viewport: { width: 320, height: 844 } });
    const overview = fixture.page.locator(".patient-overview");
    await expect(overview.locator(".overview-number")).toHaveText(["6", "4"]);
    await expect(overview).toContainText("2 privados · só você vê.");
    await expect(overview.locator(".patient-sharing-states .patient-sharing-state-count")).toHaveText(["2", "2"]);
    await expect(overview.locator(".patient-sharing-states .patient-sharing-state-copy")).toHaveText(["2 visualizados", "2 aguardam visualização"]);
    await checkHealthy(fixture, "home-grouped-plural-mobile");
  });

  test("manual summary refresh announces completion without moving focus or creating another request", async () => {
    const fixture = await openHome({ pendingRefresh: true });
    const { page, controls } = fixture;
    const overview = page.locator(".patient-overview");
    const status = page.locator(".patient-dashboard > .sr-status");
    await expect(overview.locator(".overview-number")).toHaveText(["3", "2"]);
    await expect(status).toBeEmpty();
    const refresh = overview.locator(".patient-overview-refresh");
    await expect(refresh).toHaveAccessibleName("Atualizar");
    await refresh.focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => controls.entriesRequests).toBe(2);
    await expect(status).toHaveText("Atualizando seus registros.");
    await expect(refresh).toBeFocused();
    await page.keyboard.press("Enter");
    assert.equal(controls.entriesRequests, 2, "A busy refresh must not issue a duplicate read on keyboard activation.");
    fixture.releaseRefresh();
    await expect(status).toHaveText("Seus registros foram atualizados.");
    await expect(refresh).toBeFocused();
    await expect(overview.locator(".overview-number")).toHaveText(["3", "2"]);
    await expect(page.locator(".patient-home .notice-success")).toHaveCount(0);
    assert.equal(controls.entriesRequests, 2, "Only the initial read and one explicit refresh are allowed.");
    await checkHealthy(fixture, "home-refresh-confirmed");
  });

  test("a failed manual refresh never announces success and preserves the last loaded summary", async () => {
    const fixture = await openHome({ pendingRefresh: true, entriesStatusAfterInitial: 503 });
    const { page, controls } = fixture;
    const overview = page.locator(".patient-overview");
    const status = page.locator(".patient-dashboard > .sr-status");
    await expect(overview.locator(".overview-number")).toHaveText(["3", "2"]);
    await overview.getByRole("button", { name: "Atualizar", exact: true }).click();
    await expect(status).toHaveText("Atualizando seus registros.");
    fixture.releaseRefresh();
    await expect(page.getByRole("button", { name: "Tentar carregar os registros novamente" })).toBeVisible();
    await expect(status).not.toContainText("Seus registros foram atualizados.");
    await expect(overview.locator(".overview-number")).toHaveText(["3", "2"]);
    await expect(overview).toContainText("Este resumo mostra os últimos dados carregados.");
    assert.equal(controls.entriesRequests, 2, "A failed explicit refresh must not retry on its own.");
    await checkHealthy(fixture, "home-refresh-failed");
  });

  test("automatic refresh after returning to the page does not announce manual success", async () => {
    const fixture = await openHome({
      pendingRefresh: true,
      entriesAfterInitial: [...syntheticEntries, { ...syntheticEntries[0], id: "synthetic-home-private-after-return" }],
    });
    const { page, controls } = fixture;
    const status = page.locator(".patient-dashboard > .sr-status");
    await expect(page.locator(".patient-overview .overview-number")).toHaveText(["3", "2"]);
    await page.clock.setFixedTime(new Date(Date.now() + 61_000));
    await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
    await expect.poll(() => controls.entriesRequests).toBe(2);
    await expect(status).toBeEmpty();
    fixture.releaseRefresh();
    await expect(page.locator(".patient-overview .overview-number")).toHaveText(["4", "2"]);
    await expect(status).toBeEmpty();
    assert.equal(controls.entriesRequests, 2, "Returning to the page issues one read, not a polling loop.");
    await checkHealthy(fixture, "home-refresh-automatic");
  });

  for (const width of [320, 390, 640]) {
    test(`long names reflow and controls remain readable and touchable at ${width}px`, async () => {
      const fixture = await openHome({
        name: "Paciente Sintético Com Um Nome Muito Longo Para Conferir A Quebra De Linha Sem Cortes",
        viewport: { width, height: width === 640 ? 450 : 844 },
      });
      await expect(fixture.page.locator(".patient-overview .overview-number")).toHaveText(["3", "2"]);
      const controls = await fixture.page.locator(".patient-navigation button, .patient-home button").evaluateAll((buttons) => buttons.filter((button) => button.getClientRects().length > 0).map((button) => {
        const styles = window.getComputedStyle(button);
        const bounds = button.getBoundingClientRect();
        return { label: button.textContent.trim(), fontSize: Number.parseFloat(styles.fontSize), width: bounds.width, height: bounds.height };
      }));
      assert.ok(controls.length >= 8, "Expected the navigation and all home actions.");
      for (const control of controls) {
        assert.ok(control.fontSize >= 16, `${control.label}: font must be at least 16px, got ${control.fontSize}px`);
        assert.ok(control.width >= 44 && control.height >= 44, `${control.label}: touch target must be at least 44 × 44px`);
      }
      const headingFits = await fixture.page.locator("#patient-home-title").evaluate((heading) => heading.scrollWidth <= heading.clientWidth + 1);
      assert.equal(headingFits, true, "Long names must wrap rather than clip.");
      const motion = await fixture.page.locator(".patient-home-record").evaluateAll((cards) => cards.map((card) => {
        const styles = window.getComputedStyle(card);
        return { transition: styles.transitionProperty, duration: styles.transitionDuration, transform: styles.transform };
      }));
      assert.ok(motion.every((card) => card.transition === "none" && card.transform === "none"), "Home cards have no moving hover transition.");
      await checkHealthy(fixture, `home-reflow-${width}`);
    });
  }

  test("200% text size keeps welcome, notices and summary in one column without horizontal overflow", async () => {
    const fixture = await openHome({ viewport: { width: 1402, height: 1000 } });
    const { page } = fixture;
    await expect(page.locator(".patient-overview .overview-number")).toHaveText(["3", "2"]);
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await expect.poll(() => page.locator(".patient-home-layout").evaluate((layout) =>
      window.getComputedStyle(layout).gridTemplateColumns.trim().split(/\s+/u).length,
    )).toBe(1);
    // Read every bound in the same frame: enlarging text reflows the centered
    // container, so separate browser round trips can observe different frames.
    const bounds = await page.evaluate(() => Object.fromEntries(
      [["welcome", ".patient-welcome-top"], ["notices", ".patient-notices"], ["summary", ".patient-welcome-bottom"]]
        .map(([name, selector]) => [name, document.querySelector(selector)?.getBoundingClientRect().toJSON()]),
    ));
    assert.ok(bounds.welcome && bounds.notices && bounds.summary, "Welcome, notices and summary must have rendered bounds.");
    assert.ok(bounds.welcome.bottom <= bounds.notices.top, "At 200% text size, notices follow the welcome card.");
    assert.ok(bounds.notices.bottom <= bounds.summary.top, "At 200% text size, the summary follows the notices.");
    assert.ok(Math.abs(bounds.notices.x - bounds.welcome.x) <= 1 && Math.abs(bounds.summary.x - bounds.welcome.x) <= 1,
      "At 200% text size, welcome, notices and summary share one column.");
    await checkHealthy(fixture, "home-text-200-percent");
  });

  test("the home title is focused on load without a frame, and the frame returns for keyboard use", async () => {
    const fixture = await openHome();
    const { page } = fixture;
    const title = page.locator("#patient-home-title");
    const outline = () => title.evaluate((heading) => window.getComputedStyle(heading).outlineStyle);
    await expect(title).toBeFocused();
    await expect.poll(outline).toBe("none");
    const navigation = page.getByRole("navigation", { name: "Navegação da Área do paciente" });
    await navigation.getByRole("button", { name: "Início", exact: true }).focus();
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: "Meus registros", exact: true })).toBeFocused();
    await navigation.getByRole("button", { name: "Início", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(title).toBeFocused();
    await expect.poll(outline).not.toBe("none");
    await page.locator(".patient-how-to > summary").click();
    await expect(page.getByRole("heading", { name: "O que há em cada aba", exact: true })).toBeVisible();
    await expect(page.locator(".patient-home-areas li")).toHaveText([
      /^Meus registros: consultar seu histórico e os compartilhamentos\.$/u,
      /^Meu mapa: observar gostos, limites e possibilidades\.$/u,
      /^Recursos: encontrar ferramentas e leituras complementares\.$/u,
    ]);
    await checkHealthy(fixture, "home-title-focus-frame");
  });

  async function holdNavigationFrames(page) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.evaluate(() => {
      const frames = new Map();
      let serial = 1000000;
      const request = window.requestAnimationFrame.bind(window);
      const cancel = window.cancelAnimationFrame.bind(window);
      window.requestAnimationFrame = callback => {
        const id = ++serial;
        frames.set(id, callback);
        return id;
      };
      window.cancelAnimationFrame = id => {
        if (!frames.delete(id)) cancel(id);
      };
      window.__pendingPatientNavigationFrames = () => [...frames.values()].filter(callback => {
        const source = Function.prototype.toString.call(callback);
        return source.includes("scrollIntoView") && source.includes("focus");
      }).length;
      window.__flushPatientNavigationFrames = () => {
        const callbacks = [...frames.values()];
        frames.clear();
        window.requestAnimationFrame = request;
        window.cancelAnimationFrame = cancel;
        delete window.__pendingPatientNavigationFrames;
        delete window.__flushPatientNavigationFrames;
        for (const callback of callbacks) callback(performance.now());
      };
    });
  }

  for (const newerChoice of ["focus", "pointer", "keyboard", "window-blur"]) {
    test(`home navigation: a queued heading focus respects newer ${newerChoice} intent`, async () => {
      const fixture = await openHome();
      const { page } = fixture;
      const navigation = page.getByRole("navigation", { name: "Navegação da Área do paciente" });
      await navigation.getByRole("button", { name: "Meus registros", exact: true }).click();
      await expect(page.locator("#records-title")).toBeFocused();
      await holdNavigationFrames(page);
      try {
        // Native DOM click avoids Playwright pointer actionability's own RAF
        // polling while the application's navigation frame is held deliberately.
        await navigation.getByRole("button", { name: "Início", exact: true }).evaluate(button => button.click());
        await expect(page.locator("#patient-home-title")).toBeVisible();
        await expect.poll(() => page.evaluate(() => window.__pendingPatientNavigationFrames())).toBeGreaterThan(0);
        const refresh = page.locator(".patient-overview-refresh");
        if (newerChoice === "focus") await refresh.focus();
        else if (newerChoice === "pointer") await page.locator(".patient-hero-copy > p").dispatchEvent("pointerdown");
        else if (newerChoice === "keyboard") await page.locator("body").dispatchEvent("keydown", { key: "ArrowDown" });
        else await page.evaluate(() => window.dispatchEvent(new Event("blur")));
        await page.evaluate(() => window.__flushPatientNavigationFrames());
        if (newerChoice === "focus") await expect(refresh).toBeFocused();
        else await expect(page.locator("#patient-home-title")).not.toBeFocused();
        await checkHealthy(fixture, `home-navigation-newer-${newerChoice}`);
      } finally {
        await page.evaluate(() => window.__flushPatientNavigationFrames?.());
      }
    });
  }

  test("keyboard navigation announces the destination and returns useful focus", async () => {
    const fixture = await openHome();
    const { page } = fixture;
    await expect(page.locator(".patient-overview .overview-number")).toHaveText(["3", "2"]);
    const navigation = page.getByRole("navigation", { name: "Navegação da Área do paciente" });
    await navigation.getByRole("button", { name: "Início", exact: true }).focus();
    // macOS WebKit follows Safari's default text-field-only Tab preference;
    // Option-Tab includes native buttons without changing the app's tabindex.
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await expect(navigation.getByRole("button", { name: "Meus registros", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: "Meus registros", exact: true })).toBeFocused();
    await expect(navigation.getByRole("button", { name: "Meus registros", exact: true })).toHaveAttribute("aria-current", "page");
    assert.equal(new URL(page.url()).hash, "#registros");
    await navigation.getByRole("button", { name: "Início", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#patient-home-title")).toBeFocused();
    await navigation.getByRole("button", { name: "Recursos", exact: true }).focus();
    await page.keyboard.press("Space");
    await expect(page.getByRole("heading", { level: 1, name: "Recursos", exact: true })).toBeFocused();
    assert.equal(new URL(page.url()).hash, "#recursos");
    await checkHealthy(fixture, "home-keyboard-to-resources");
  });

  for (const [label, viewport, enlarged] of [
    ["320", { width: 320, height: 844 }, false],
    ["390", { width: 390, height: 844 }, false],
    ["desktop", { width: 1366, height: 900 }, false],
    ["text-200", { width: 1402, height: 1000 }, true],
  ]) {
    test(`resources ${label}: tools and readings retain readable choices and a stable keyboard return`, async () => {
      const fixture = await openHome({ viewport });
      const { page } = fixture;
      if (enlarged) await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.getByRole("navigation", { name: "Navegação da Área do paciente" })
        .getByRole("button", { name: "Recursos", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Recursos", exact: true })).toBeFocused();
      await page.getByRole("button", { name: "Ver leituras", exact: true }).click();
      await expect(page.locator("#education-title")).toBeFocused();
      const readingFonts = await page.locator(".education-privacy-note, .education-card > p, .education-card-meta, .education-card-meta small")
        .evaluateAll(nodes => nodes.map(node => Number.parseFloat(getComputedStyle(node).fontSize)));
      assert.ok(readingFonts.length > 0 && readingFonts.every(size => size >= 16), "Reading summaries and metadata remain readable.");
      const search = page.getByLabel("Buscar na Leitura complementar");
      await search.fill("sono");
      const articleButton = page.locator(".education-card button").first();
      const articleId = await articleButton.getAttribute("id");
      await articleButton.focus();
      await expect(articleButton).toBeFocused();
      const motion = await page.locator(".education-card").first().evaluate(node => {
        const style = getComputedStyle(node);
        return { transform: style.transform, transition: style.transitionProperty };
      });
      assert.deepEqual(motion, { transform: "none", transition: "none" }, "Cards must not jump on focus even without reduced motion.");
      await checkHealthy(fixture, `resources-readings-${label}`);
      await page.keyboard.press("Enter");
      await expect(page.locator("#education-article-title")).toBeFocused();
      await page.locator(".education-article > .back-button").click();
      await expect(page.locator(`#${articleId}`)).toBeFocused();
      await expect(search).toHaveValue("sono");
      await page.getByRole("button", { name: "Voltar aos recursos", exact: true }).click();
      await page.getByRole("button", { name: "Ver ferramentas", exact: true }).click();
      await expect(page.locator("#patient-tools-title")).toBeFocused();
      const targets = await page.locator(".patient-tools-filters button").evaluateAll(nodes => nodes.map(node => {
        const bounds = node.getBoundingClientRect();
        return { fontSize: Number.parseFloat(getComputedStyle(node).fontSize), width: bounds.width, height: bounds.height };
      }));
      assert.ok(targets.length > 1 && targets.every(target => target.fontSize >= 16 && target.width >= 44 && target.height >= 44),
        "Every practical-tool choice must retain readable text and a full touch area.");
      await page.getByRole("group", { name: "Filtrar ferramentas por situação" })
        .getByRole("button", { name: "Estou travado", exact: true }).click();
      const toolButton = page.locator(".patient-tool-card button").first();
      const toolId = await toolButton.getAttribute("id");
      await toolButton.click();
      await expect(page.locator("#patient-tool-detail-title")).toBeFocused();
      await expect(page.getByRole("button", { name: "Voltar às ferramentas", exact: true })).toHaveCount(2);
      await page.locator(".patient-tool-detail > .patient-tool-detail-back").click();
      await expect(page.locator(`#${toolId}`)).toBeFocused();
      await expect(page.getByRole("button", { name: "Estou travado", exact: true })).toHaveAttribute("aria-pressed", "true");
      await checkHealthy(fixture, `resources-tools-${label}`);
    });
  }
});
