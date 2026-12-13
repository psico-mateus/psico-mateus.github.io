import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { after, afterEach, before, describe, test } from "node:test";
import axe from "axe-core";

const baseUrl = process.env.PORTAL_PROFESSIONAL_HISTORY_UI_BASE_URL;
const browserName = process.env.PORTAL_PROFESSIONAL_HISTORY_UI_BROWSER ?? "chromium";
const outputDir = resolve(process.env.PORTAL_PROFESSIONAL_HISTORY_UI_OUTPUT ?? "/tmp/area-paciente-professional-history-ui");
if (!["chromium", "webkit"].includes(browserName)) throw new Error("Use chromium ou webkit para validar o histórico profissional.");
if (baseUrl) {
  const url = new URL(baseUrl);
  if (!["http:", "https:"].includes(url.protocol)
    || !new Set(["localhost", "127.0.0.1", "::1", "[::1]"]).has(url.hostname)
    || url.username || url.password) {
    throw new Error("Os testes do histórico profissional aceitam somente um servidor local isolado.");
  }
}

const timestamp = "2026-10-09T12:00:00.000Z";
const referencePatient = { patient_id: "synthetic-history-patient", patient_name: "Paciente Sintético",
  shared_count: 4, private_count: 2, unread_count: 2, shared_map_count: 4, unread_map_count: 2,
  latest_shared_at: timestamp, latest_map_shared_at: timestamp };
function entry(id, unread, day) {
  const date = `2026-10-${String(day).padStart(2, "0")}T12:00:00.000Z`;
  return { id, title: `Registro sintético ${id}`, happened: `Conteúdo sintético neutro da conta ${id}.`,
    body: "", thoughts: "", urge: "", emotion: "Dúvida", intensity: 4, message: "",
    created_at: date, updated_at: date, shared_at: date, viewed_at: unread ? null : timestamp,
    is_unread: unread ? 1 : 0, thought_review: null };
}
const syntheticEntries = [entry("viewed-new", false, 8), entry("unread-old", true, 1),
  entry("viewed-old", false, 2), entry("unread-new", true, 7)];
const syntheticMaps = syntheticEntries.map((record) => ({ map_id: `map-${record.id}`,
  map_title: `Parte sintética ${record.id}`, map_description: "Descrição sintética para teste local.",
  answers: [{ item_id: "synthetic-map-answer", item_title: "Item sintético", section_title: "Seção sintética",
    response_key: "neutral", response_label: "Resposta sintética", note: "Observação sintética." }],
  shared_at: record.shared_at, viewed_at: record.viewed_at, is_unread: record.is_unread }));

// Browser plugin not available. Installed Playwright exercises only localhost;
// every API response is simulated and all foreign requests are blocked.
// Flow: professional patient list -> one account's shared history -> explicit
// reading confirmation -> stable disclosure, truthful groups and useful focus.
describe("professional history — isolated mocked API only", { skip: !baseUrl }, () => {
  let browser;
  let expect;
  const fixtures = new Set();
  before(async () => {
    const playwright = await import("../../node_modules/@playwright/test/index.mjs");
    expect = playwright.expect;
    browser = await playwright[browserName].launch({ headless: true });
    await mkdir(outputDir, { recursive: true });
  });
  after(async () => { await browser?.close(); });
  afterEach(async () => {
    for (const fixture of fixtures) {
      fixture.releaseMark();
      await fixture.context.close();
    }
    fixtures.clear();
  });

  async function openProfessional({ viewport = { width: 390, height: 844 }, pendingMark = false,
    markFailure = 0, patients = [referencePatient], entriesByPatient, mapsByPatient,
    entries = syntheticEntries, maps = syntheticMaps, selectPatient = true, nameChanges = [] } = {}) {
    const context = await browser.newContext({ viewport, serviceWorkers: "block", reducedMotion: "reduce" });
    const page = await context.newPage();
    let releaseMark;
    const markGate = new Promise((release) => { releaseMark = release; });
    if (!pendingMark) releaseMark();
    const controls = { patients: structuredClone(patients),
      entriesByPatient: structuredClone(entriesByPatient ?? { [referencePatient.patient_id]: entries }),
      mapsByPatient: structuredClone(mapsByPatient ?? { [referencePatient.patient_id]: maps }),
      markFailure, markGates: new Map(), patientsGate: null, entriesGate: null, mapsGate: null,
      patientsFailure: 0, entriesFailure: 0, mapsFailure: 0, nameChanges: structuredClone(nameChanges),
      mutations: [], requests: [], unexpected: [], foreignRequests: [], runtimeErrors: [] };
    const fixture = { context, page, controls, releaseMark };
    fixtures.add(fixture);
    page.on("pageerror", (error) => controls.runtimeErrors.push(error.message));
    page.on("console", (message) => {
      if (!["warning", "error"].includes(message.type())) return;
      const text = message.text();
      if (text === "Service Worker registration blocked by Playwright") return;
      if (/Failed to load resource: the server responded with a status of 503\b/u.test(text)) return;
      controls.runtimeErrors.push(text);
    });
    const origin = new URL(baseUrl).origin;
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) { controls.foreignRequests.push(url.origin); return route.abort(); }
      return route.continue();
    });
    await page.route("**/api/portal/**", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) { controls.foreignRequests.push(url.origin); return route.abort(); }
      const path = url.pathname.replace(/^\/api\/portal/u, "");
      const method = request.method();
      controls.requests.push({ method, path });
      if (method !== "GET") controls.mutations.push({ path, method,
        payload: request.postData() ? request.postDataJSON() : null, csrf: request.headers()["x-csrf-token"] });
      const respond = (payload, status = 200) => route.fulfill({ status,
        contentType: "application/json", body: JSON.stringify(payload) });
      if (path === "/config" && method === "GET") return respond({ configured: true, pending: false,
        privacy_version: "2026-10-09", public_site_url: "https://psico-mateus.github.io/",
        guide_url: "https://psico-mateus.github.io/guia-emocoes/", care_url: "https://psico-mateus.github.io/cuidados/" });
      if (path === "/session" && method === "GET") return respond({
        user: { id: "synthetic-history-therapist", name: "Mateus", role: "therapist" }, csrf: "synthetic-history-csrf" });
      if (path === "/professional/maintenance/record-reencryption" && method === "GET") return respond({ configured: false, remaining: 0 });
      if (path === "/account/mfa-recovery-codes" && method === "GET") return respond({
        remaining: 8, total: 8, generated_at: timestamp });
      if (path === "/professional/patients" && method === "GET") {
        if (controls.patientsGate) await controls.patientsGate;
        return controls.patientsFailure ? respond({ error: "Falha sintética na lista de pacientes." }, controls.patientsFailure)
          : respond({ patients: controls.patients, activity: { total_count: 6, shared_count: 4, private_count: 2 },
            name_changes: controls.nameChanges });
      }
      const nameChangeSeen = path.match(/^\/professional\/patients\/([^/]+)\/name-change\/seen$/u);
      if (nameChangeSeen && method === "POST") {
        if (controls.nameChangeAgain) {
          // O paciente trocou de novo depois que a lista abriu: o servidor recusa.
          controls.nameChanges = controls.nameChangeAgain;
          controls.nameChangeAgain = null;
          return respond({ error: "Este paciente trocou o nome de novo. Confira o nome novo na lista." }, 409);
        }
        controls.nameChanges = controls.nameChanges.filter((change) => change.patient_id !== decodeURIComponent(nameChangeSeen[1]));
        return respond({ ok: true });
      }
      const records = path.match(/^\/professional\/patients\/([^/]+)\/entries$/u);
      if (records && method === "GET") {
        if (controls.entriesGate) await controls.entriesGate;
        return controls.entriesFailure ? respond({ error: "Falha sintética nos registros." }, controls.entriesFailure)
          : respond({ entries: controls.entriesByPatient[decodeURIComponent(records[1])] ?? [] });
      }
      const mapShares = path.match(/^\/professional\/patients\/([^/]+)\/map-shares$/u);
      if (mapShares && method === "GET") {
        if (controls.mapsGate) await controls.mapsGate;
        return controls.mapsFailure ? respond({ error: "Falha sintética no mapa." }, controls.mapsFailure)
          : respond({ shares: controls.mapsByPatient[decodeURIComponent(mapShares[1])] ?? [] });
      }
      const viewedRecord = path.match(/^\/professional\/entries\/([^/]+)\/viewed$/u);
      const viewedMap = path.match(/^\/professional\/patients\/([^/]+)\/map-shares\/([^/]+)\/viewed$/u);
      if ((viewedRecord || viewedMap) && method === "POST") {
        const markKey = viewedMap ? `${decodeURIComponent(viewedMap[1])}:${decodeURIComponent(viewedMap[2])}`
          : decodeURIComponent(viewedRecord[1]);
        await (controls.markGates.get(markKey) ?? markGate);
        if (controls.markFailure) return respond({ error: "Falha sintética ao confirmar a visualização. Tente novamente." }, controls.markFailure);
        const items = viewedRecord ? Object.values(controls.entriesByPatient).flat()
          : controls.mapsByPatient[decodeURIComponent(viewedMap[1])] ?? [];
        const id = decodeURIComponent(viewedRecord ? viewedRecord[1] : viewedMap[2]);
        const item = items.find((candidate) => (viewedRecord ? candidate.id : candidate.map_id) === id);
        if (!item) return respond({ error: "Conteúdo sintético ausente." }, 404);
        item.is_unread = 0;
        item.viewed_at = timestamp;
        return respond({ viewed_at: timestamp });
      }
      controls.unexpected.push(`${method} ${path}`);
      return respond({ error: "Rota não simulada. Nenhum pedido foi enviado ao servidor." }, 500);
    });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await expect(page).toHaveTitle(/Área do paciente/u);
    await expect(page.getByRole("heading", { level: 1, name: "Olá, Mateus.", exact: true })).toBeVisible();
    await expect(page.locator(".patient-summary-card")).toHaveCount(Math.min(patients.length, 15));
    await expect(page.locator("vite-error-overlay, nextjs-portal")).toHaveCount(0);
    assert.equal(new URL(page.url()).origin, origin);
    if (selectPatient) {
      await page.locator(".patient-summary-card").first().getByRole("button").click();
      await expect(page.locator("#selected-patient-title")).toBeVisible();
      await expect(page.getByRole("button", { name: "Atualizar", exact: true })).toBeEnabled();
    }
    return fixture;
  }

  const recordSelector = (id) => `.professional-record-disclosure[data-entry-id="${id}"]`;
  const mapSelector = (id) => `.professional-map-disclosure[data-map-id="${id}"]`;
  async function checkHealthy(fixture, label) {
    const { page, controls } = fixture;
    assert.deepEqual(controls.unexpected, [], "Every API route must be mocked.");
    assert.deepEqual(controls.foreignRequests, [], "No foreign requests.");
    assert.deepEqual(controls.runtimeErrors, [], "No unexpected browser warnings or errors.");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "No horizontal overflow.");
    await expect(page.locator("vite-error-overlay, nextjs-portal")).toHaveCount(0);
    await page.addScriptTag({ content: axe.source });
    const violations = await page.evaluate(async () => {
      const result = await window.axe.run(document, { runOnly: { type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
      return result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }));
    });
    assert.deepEqual(violations, [], "Automated accessibility checks.");
    await page.screenshot({ path: resolve(outputDir, `${label}-${browserName}.png`), fullPage: false });
  }
  async function assertUsefulFocus(page, kind) {
    await expect.poll(() => page.evaluate((type) => {
      const active = document.activeElement;
      const selector = type === "map"
        ? ".professional-map-disclosure > summary, #professional-map-shares-title"
        : ".professional-record-disclosure > summary, .entry-view-toolbar button";
      return active instanceof HTMLElement && active.isConnected && active.matches(selector);
    }, kind)).toBe(true);
  }

  async function holdNavigationFrames(page) {
    // Isolate the scheduled navigation focus from a newer user choice without
    // sleeps, timing retries or changing the product's focus implementation.
    // DOM click is intentional below: Playwright's pointer actionability itself
    // needs animation frames, which this controlled queue temporarily holds.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.evaluate(() => {
      const frames = new Map();
      const focusedIds = [];
      const recordFocus = event => { if (event.target.id) focusedIds.push(event.target.id); };
      let serial = 1000000;
      const request = window.requestAnimationFrame.bind(window);
      const cancel = window.cancelAnimationFrame.bind(window);
      document.addEventListener("focusin", recordFocus, true);
      window.requestAnimationFrame = callback => {
        const id = ++serial;
        frames.set(id, callback);
        return id;
      };
      window.cancelAnimationFrame = id => {
        if (!frames.delete(id)) cancel(id);
      };
      window.__flushProfessionalNavigationFrames = () => {
        const callbacks = [...frames.values()];
        frames.clear();
        window.requestAnimationFrame = request;
        window.cancelAnimationFrame = cancel;
        delete window.__flushProfessionalNavigationFrames;
        for (const callback of callbacks) callback(performance.now());
        document.removeEventListener("focusin", recordFocus, true);
        return { frames: callbacks.length, focusedIds };
      };
    });
  }

  test("patient navigation normally focuses the selected heading and the list heading on return", async () => {
    const fixture = await openProfessional({ selectPatient: false });
    const { page } = fixture;
    await page.locator(".patient-summary-card").getByRole("button").click();
    await expect(page.locator("#selected-patient-title")).toBeFocused();
    await page.getByRole("button", { name: /Voltar aos pacientes/u }).click();
    await expect(page.locator("#professional-patient-list-title")).toBeFocused();
    assert.equal(fixture.controls.mutations.length, 0);
    await checkHealthy(fixture, "professional-navigation-normal-focus");
  });

  for (const direction of ["open", "back"]) {
    for (const newerChoice of ["focus", "pointer"]) {
      test(`patient navigation ${direction}: a queued heading focus respects a newer ${newerChoice} choice`, async () => {
        const fixture = await openProfessional({ selectPatient: direction === "back" });
        const { page, controls } = fixture;
        if (direction === "back") await expect(page.locator("#selected-patient-title")).toBeFocused();
        await holdNavigationFrames(page);
        let newerTarget;
        let movedHeading;
        try {
          if (direction === "open") {
            await page.locator(".patient-summary-card").getByRole("button").evaluate(button => button.click());
            movedHeading = page.locator("#selected-patient-title");
            await expect(movedHeading).toBeVisible();
            newerTarget = page.getByRole("button", { name: "Atualizar", exact: true });
          } else {
            await page.getByRole("button", { name: /Voltar aos pacientes/u }).evaluate(button => button.click());
            movedHeading = page.locator("#professional-patient-list-title");
            await expect(movedHeading).toBeVisible();
            newerTarget = page.getByLabel("Buscar paciente", { exact: true });
          }
          if (newerChoice === "focus") {
            await expect(newerTarget).toBeEnabled();
            await newerTarget.focus();
            await expect(newerTarget).toBeFocused();
          } else {
            // A pointer can express a newer intent even on non-focusable text.
            // Dispatch only pointerdown so no browser default focus is added.
            await movedHeading.locator("..").locator(".section-description").dispatchEvent("pointerdown");
            await expect(movedHeading).not.toBeFocused();
          }
          await page.evaluate(() => window.__flushProfessionalNavigationFrames());
          if (newerChoice === "focus") await expect(newerTarget).toBeFocused();
          else await expect(movedHeading).not.toBeFocused();
          assert.equal(controls.mutations.length, 0);
          await checkHealthy(fixture, `professional-navigation-${direction}-newer-${newerChoice}`);
        } finally {
          await page.evaluate(() => window.__flushProfessionalNavigationFrames?.());
        }
      });
    }
  }

  test("patient navigation cancels the obsolete open frame when returning before it runs", async () => {
    const fixture = await openProfessional({ selectPatient: false });
    const { page } = fixture;
    await holdNavigationFrames(page);
    try {
      await page.locator(".patient-summary-card").getByRole("button").evaluate(button => button.click());
      await expect(page.locator("#selected-patient-title")).toBeVisible();
      await page.getByRole("button", { name: /Voltar aos pacientes/u }).evaluate(button => button.click());
      await expect(page.locator("#professional-patient-list-title")).toBeVisible();
      const result = await page.evaluate(() => window.__flushProfessionalNavigationFrames());
      assert.equal(result.frames, 1, "Only the current return focus frame may remain scheduled.");
      assert.deepEqual(result.focusedIds, ["professional-patient-list-title"]);
      await expect(page.locator("#professional-patient-list-title")).toBeFocused();
      assert.equal(fixture.controls.mutations.length, 0);
      await checkHealthy(fixture, "professional-navigation-replaced-by-return");
    } finally {
      await page.evaluate(() => window.__flushProfessionalNavigationFrames?.());
    }
  });

  test("patient navigation never focuses an obsolete patient heading after entering and leaving privacy mode", async () => {
    const fixture = await openProfessional({ selectPatient: false });
    const { page } = fixture;
    await holdNavigationFrames(page);
    try {
      await page.locator(".patient-summary-card").getByRole("button").evaluate(button => button.click());
      await expect(page.locator("#selected-patient-title")).toBeVisible();
      await page.getByRole("button", { name: "Ocultar dados na tela", exact: true }).evaluate(button => button.click());
      await expect(page.getByRole("heading", { name: "Dados ocultos na tela.", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Mostrar dados na tela", exact: true }).evaluate(button => button.click());
      await expect(page.locator("#selected-patient-title")).toBeVisible();
      const result = await page.evaluate(() => window.__flushProfessionalNavigationFrames());
      assert.equal(result.focusedIds.includes("selected-patient-title"), false,
        "An old patient-opening frame must not focus a heading recreated after privacy mode.");
      await expect(page.getByRole("button", { name: "Ocultar dados na tela", exact: true })).toBeFocused();
      assert.equal(fixture.controls.mutations.length, 0);
      await checkHealthy(fixture, "professional-navigation-cancelled-by-privacy");
    } finally {
      await page.evaluate(() => window.__flushProfessionalNavigationFrames?.());
    }
  });

  async function assertReadingFilterState(page, selectedLabel) {
    // A committed aria-pressed/class change alone does not prove WebKit has
    // resolved the same visual state. Check the actual palette before axe;
    // never retry axe or exclude color-contrast to hide a transient mismatch.
    await expect.poll(() => page.locator(".entry-view-toolbar button").evaluateAll(buttons => buttons.map(button => ({
      label: button.querySelector("span").textContent,
      pressed: button.getAttribute("aria-pressed"),
      background: getComputedStyle(button).backgroundColor,
      labelColor: getComputedStyle(button.querySelector("span")).color,
      countColor: getComputedStyle(button.querySelector("small")).color,
      countBackground: getComputedStyle(button.querySelector("small")).backgroundColor,
    })))).toEqual(["Todos", "Não vistos", "Vistos"].map(label => ({
      label,
      pressed: String(label === selectedLabel),
      // Same palette as the professional tabs: active in dark gold, inactive in ink.
      background: label === selectedLabel ? "rgb(121, 90, 35)" : "rgba(0, 0, 0, 0)",
      labelColor: label === selectedLabel ? "rgb(255, 253, 250)" : "rgb(36, 36, 35)",
      countColor: label === selectedLabel ? "rgb(92, 64, 26)" : "rgb(36, 36, 35)",
      countBackground: label === selectedLabel ? "rgb(255, 253, 250)" : "rgba(36, 36, 35, 0.08)",
    })));
  }

  async function checkReadingFilterContrast(page, state) {
    const result = await page.evaluate(async () => {
      const audit = await window.axe.run(document.querySelector(".entry-view-toolbar"), {
        runOnly: { type: "rule", values: ["color-contrast"] },
      });
      const describe = ({ id, nodes }) => ({ id, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })) });
      return { violations: audit.violations.map(describe), incomplete: audit.incomplete.map(describe),
        ratios: (audit.passes.find(rule => rule.id === "color-contrast")?.nodes ?? []).flatMap(node =>
          node.any.filter(check => check.id === "color-contrast" && typeof check.data?.contrastRatio === "number")
            .map(check => ({ target: node.target, ratio: check.data.contrastRatio }))),
      };
    });
    assert.deepEqual(result.violations, [], `${state}: contrast must pass without retries.`);
    assert.deepEqual(result.incomplete, [], `${state}: every filter label and count must be measurable.`);
    assert.equal(result.ratios.length, 6, `${state}: axe must measure all three labels and counts.`);
    for (const { target, ratio } of result.ratios) assert.ok(ratio >= 4.5, `${state}: ${target} has ${ratio}:1 contrast.`);
  }

  for (const width of [320, 390, 1366]) {
    test(`groups ${width}px: unread records and maps come first, with seen contents separate`, async () => {
      const fixture = await openProfessional({ viewport: { width, height: width > 1000 ? 900 : 844 } });
      const records = fixture.page.locator(".professional-entry-shares");
      const maps = fixture.page.locator(".professional-map-shares");
      for (const [section, selector, attribute, ids] of [
        [records, ".professional-record-disclosure", "data-entry-id", ["unread-new", "unread-old", "viewed-new", "viewed-old"]],
        [maps, ".professional-map-disclosure", "data-map-id", ["map-unread-new", "map-unread-old", "map-viewed-new", "map-viewed-old"]],
      ]) {
        await expect(section.locator('[data-reading-group="pending"]')).toContainText("Ainda não vistos");
        await expect(section.locator('[data-reading-group="viewed"]')).toContainText("Já vistos");
        await expect(section.locator(`[data-reading-group="pending"] ${selector}`)).toHaveCount(2);
        await expect(section.locator(`[data-reading-group="viewed"] ${selector}`)).toHaveCount(2);
        assert.deepEqual(await section.locator(selector).evaluateAll((nodes, name) => nodes.map(node => node.getAttribute(name)), attribute), ids);
      }
      assert.equal(fixture.controls.mutations.length, 0);
      await records.scrollIntoViewIfNeeded();
      await checkHealthy(fixture, `professional-groups-${width}`);
    });
  }

  for (const kind of ["record", "map"]) {
    test(`${kind}: opening never confirms reading; explicit confirmation keeps the same open element until closing`, async () => {
      const fixture = await openProfessional();
      const id = kind === "record" ? "unread-new" : "map-unread-new";
      const selector = kind === "record" ? recordSelector(id) : mapSelector(id);
      const item = fixture.page.locator(selector);
      await item.locator(":scope > summary").click();
      await expect(item).toHaveAttribute("open", "");
      const original = await item.elementHandle();
      assert.equal(fixture.controls.mutations.length, 0, "Opening must not mark seen.");
      await item.getByRole("button", { name: "Concluir visualização", exact: true }).click();
      await expect(item.locator(".record-view-state")).toHaveText("Visto");
      assert.equal(await original.evaluate(node => node.isConnected && node.open), true, "The same open disclosure must remain mounted.");
      await expect(item.locator(".view-confirmed")).toContainText("Ao fechar");
      assert.equal(await item.evaluate(node => node.closest("[data-reading-group]").dataset.readingGroup), "pending");
      await item.locator(":scope > summary").click();
      await expect.poll(() => fixture.page.locator(selector).evaluate(node => node.closest("[data-reading-group]").dataset.readingGroup)).toBe("viewed");
      await expect(fixture.page.locator(selector)).not.toHaveAttribute("open", "");
      assert.equal(fixture.controls.mutations.length, 1);
      assert.equal(fixture.controls.mutations[0].method, "POST");
      assert.equal(fixture.controls.mutations[0].csrf, "synthetic-history-csrf");
      await assertUsefulFocus(fixture.page, kind);
      await checkHealthy(fixture, `professional-held-${kind}`);
    });
  }

  for (const scenario of ["record-all", "record-unread", "map-all"]) {
    test(`${scenario}: closing during a delayed successful confirmation restores useful focus`, async () => {
      const kind = scenario.startsWith("map") ? "map" : "record";
      const fixture = await openProfessional({ pendingMark: true, viewport: { width: scenario === "map-all" ? 320 : 390, height: 844 } });
      const { page } = fixture;
      if (scenario === "record-unread") await page.locator(".entry-view-toolbar button").filter({ hasText: "Não vistos" }).click();
      const selector = kind === "record" ? recordSelector("unread-new") : mapSelector("map-unread-new");
      const item = page.locator(selector);
      await item.locator(":scope > summary").click();
      await item.getByRole("button", { name: "Concluir visualização", exact: true }).click();
      await expect(item.locator(".record-view-state")).toContainText("Salvando visualização");
      await item.locator(":scope > summary").click();
      await expect(item).not.toHaveAttribute("open", "");
      fixture.releaseMark();
      if (scenario === "record-unread") await expect(item).toHaveCount(0);
      else await expect(item.locator(".record-view-state")).toHaveText("Visto");
      await assertUsefulFocus(page, kind);
      assert.equal(fixture.controls.mutations.length, 1);
      await checkHealthy(fixture, `professional-delayed-${scenario}`);
    });
  }

  for (const kind of ["record", "map"]) {
    for (const closePending of [false, true]) {
      test(`${kind}: delayed confirmation respects focus moved to another content${closePending ? " after closing" : ""}`, async () => {
        const fixture = await openProfessional({ pendingMark: true });
        const { page } = fixture;
        const selector = kind === "record" ? recordSelector : mapSelector;
        const prefix = kind === "map" ? "map-" : "";
        const item = page.locator(selector(`${prefix}unread-new`));
        const nextSummary = page.locator(selector(`${prefix}${closePending ? "viewed-old" : "unread-old"}`)).locator(":scope > summary");
        await item.locator(":scope > summary").click();
        await item.getByRole("button", { name: "Concluir visualização", exact: true }).click();
        await expect(item.locator(".record-view-state")).toContainText("Salvando visualização");
        if (closePending) {
          await item.locator(":scope > summary").click();
          await expect(item).not.toHaveAttribute("open", "");
        }
        await nextSummary.focus();
        await expect(nextSummary).toBeFocused();
        fixture.releaseMark();
        await expect(item.locator(".record-view-state")).toHaveText("Visto");
        await expect(nextSummary).toBeFocused();
        assert.equal(fixture.controls.mutations.length, 1);
        await checkHealthy(fixture, `professional-delayed-focus-${kind}-${closePending ? "closed" : "open"}`);
      });
    }
  }

  for (const selected of [false, true]) {
    for (const width of [390, 1366]) {
      test(`manual ${selected ? "contents" : "patients"} refresh ${width}px keeps focus, stays locked through summary loading and announces success`, async () => {
        const fixture = await openProfessional({ selectPatient: selected, viewport: { width, height: 900 } });
        const { page, controls } = fixture;
        const refresh = page.getByRole("button", { name: "Atualizar", exact: true });
        const count = () => controls.requests.filter(item => item.path === "/professional/patients").length;
        const before = count();
        let release;
        controls.patientsGate = new Promise(resolve => { release = resolve; });
        try {
          await refresh.focus();
          await page.keyboard.press("Enter");
          await expect.poll(count).toBe(before + 1);
          const pending = page.getByRole("button", { name: "Atualizando…", exact: true });
          await expect(pending).toBeFocused();
          await expect(pending).toHaveAttribute("aria-disabled", "true");
          await page.keyboard.press("Enter");
          await page.keyboard.press("Enter");
          assert.equal(count(), before + 1);
          release();
          await expect(refresh).toBeFocused();
          await expect(page.getByRole("status").filter({ hasText: selected
            ? "Conteúdos compartilhados atualizados." : "Lista de pacientes atualizada." })).toBeAttached();
          assert.equal(controls.mutations.length, 0);
          await checkHealthy(fixture, `manual-refresh-${selected ? "contents" : "patients"}-${width}`);
        } finally { release(); }
      });
    }
  }

  for (const failure of ["patients", "entries", "maps"]) {
    test(`manual refresh does not announce success after ${failure} failure or lose retained content`, async () => {
      const selected = failure !== "patients";
      const fixture = await openProfessional({ selectPatient: selected });
      const { page, controls } = fixture;
      controls[`${failure}Failure`] = 503;
      await page.getByRole("button", { name: "Atualizar", exact: true }).click();
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(page.getByRole("status").filter({ hasText: selected
        ? "Conteúdos compartilhados atualizados." : "Lista de pacientes atualizada." })).toHaveCount(0);
      if (selected) {
        await expect(page.locator(".professional-record-disclosure")).toHaveCount(4);
        await expect(page.locator(".professional-map-disclosure")).toHaveCount(4);
      } else await expect(page.locator(".patient-summary-card")).toHaveCount(1);
      controls[`${failure}Failure`] = 0;
      const retry = page.getByRole("button", { name: "Tentar atualizar novamente", exact: true });
      await retry.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("button", { name: "Atualizar", exact: true })).toBeFocused();
      await expect(page.getByRole("status").filter({ hasText: selected
        ? "Conteúdos compartilhados atualizados." : "Lista de pacientes atualizada." })).toBeAttached();
      assert.equal(controls.mutations.length, 0);
      await checkHealthy(fixture, `manual-refresh-failure-${failure}`);
    });
  }

  test("selected patient confirms refreshed contents when only the separate patient-list summary fails", async () => {
    const fixture = await openProfessional();
    const { page, controls } = fixture;
    controls.patientsFailure = 503;
    await page.getByRole("button", { name: "Atualizar", exact: true }).click();
    await expect(page.getByRole("button", { name: "Atualizar", exact: true })).toBeEnabled();
    await expect(page.getByRole("status").filter({ hasText: "Conteúdos compartilhados atualizados." })).toBeAttached();
    await expect(page.locator(".professional-record-disclosure")).toHaveCount(4);
    await expect(page.locator(".professional-map-disclosure")).toHaveCount(4);
    await page.getByRole("button", { name: /Voltar aos pacientes/u }).click();
    await expect(page.getByRole("alert")).toContainText("Falha sintética na lista de pacientes.");
    await expect(page.locator(".patient-summary-card")).toHaveCount(1);
    assert.equal(controls.mutations.length, 0);
    await checkHealthy(fixture, "manual-contents-success-summary-failure");
  });

  test("manual patient refresh preserves a search started during a slow response", async () => {
    const fixture = await openProfessional({ selectPatient: false });
    const { page, controls } = fixture;
    let release;
    controls.patientsGate = new Promise(resolve => { release = resolve; });
    try {
      await page.getByRole("button", { name: "Atualizar", exact: true }).click();
      await expect(page.getByRole("button", { name: "Atualizando…", exact: true })).toBeVisible();
      const query = page.getByLabel("Buscar paciente", { exact: true });
      await query.fill("Paciente Sintético");
      release();
      await expect(page.getByRole("button", { name: "Atualizar", exact: true })).toBeVisible();
      await expect(query).toBeFocused();
      await expect(query).toHaveValue("Paciente Sintético");
      await expect(page.locator(".patient-summary-card")).toHaveCount(1);
      assert.equal(controls.mutations.length, 0);
      await checkHealthy(fixture, "manual-refresh-preserves-search");
    } finally { release(); }
  });

  test("collapsing the patient activity list keeps a useful keyboard destination", async () => {
    const patients = Array.from({ length: 22 }, (_, index) => ({ ...referencePatient,
      patient_id: `synthetic-pagination-${index}`, patient_name: `Paciente Sintético ${String(index).padStart(2, "0")}` }));
    const fixture = await openProfessional({ patients, selectPatient: false });
    const { page } = fixture;
    await page.getByRole("button", { name: /Mostrar mais pacientes:/u }).click();
    await expect(page.locator(".patient-summary-card")).toHaveCount(22);
    const less = page.getByRole("button", { name: "Mostrar somente os primeiros 15 pacientes", exact: true });
    await less.focus();
    await less.press("Enter");
    await expect(page.locator(".patient-summary-card")).toHaveCount(15);
    await expect(page.locator("#professional-patient-list-title")).toBeFocused();
    await expect(page.getByRole("button", { name: /Mostrar mais pacientes:/u })).toBeVisible();
    assert.equal(fixture.controls.mutations.length, 0);
    await checkHealthy(fixture, "professional-patient-list-collapse");
  });

  for (const kind of ["record", "map"]) {
    test(`${kind}: a failed delayed confirmation after closing remains unread, with focus and retry available`, async () => {
      const fixture = await openProfessional({ pendingMark: true, markFailure: 503 });
      const item = fixture.page.locator(kind === "record" ? recordSelector("unread-new") : mapSelector("map-unread-new"));
      await item.locator(":scope > summary").click();
      await item.getByRole("button", { name: "Concluir visualização", exact: true }).click();
      await expect(item.locator(".record-view-state")).toContainText("Salvando visualização");
      await item.locator(":scope > summary").click();
      fixture.releaseMark();
      await expect(fixture.page.getByRole("alert")).toContainText("Falha sintética");
      await expect(item.locator(".record-view-state")).toHaveText("Não visto");
      assert.equal(await item.evaluate(node => node.closest("[data-reading-group]").dataset.readingGroup), "pending");
      await expect(fixture.page.getByRole("alert")).toBeFocused();
      await item.locator(":scope > summary").click();
      await expect(item.getByRole("button", { name: "Concluir visualização", exact: true })).toBeEnabled();
      assert.equal(fixture.controls.mutations.length, 1, "No automatic retry or false seen state.");
      await checkHealthy(fixture, `professional-failed-${kind}`);
    });
  }

  for (const viewport of [{ width: 390, height: 844 }, { width: 1366, height: 900 }]) {
    test(`a patient's name change is shown with the previous name until Mateus marks it seen (${viewport.width}px)`, async () => {
      const fixture = await openProfessional({ viewport, selectPatient: false, nameChanges: [{
        patient_id: referencePatient.patient_id, patient_name: referencePatient.patient_name,
        previous_patient_name: "Nome Anterior Sintético", name_changed_at: "2026-12-13T12:00:00.000Z",
      }] });
      const { page, controls } = fixture;
      const section = page.locator(".patient-name-changes");
      await expect(section.getByRole("heading", { level: 3, name: "Um paciente trocou o nome", exact: true })).toBeVisible();
      await expect(section.locator("li")).toHaveCount(1);
      await expect(section.locator("li")).toContainText(`${referencePatient.patient_name} antes: Nome Anterior Sintético · trocou em`);
      assert.deepEqual(controls.mutations, [], "Seeing the name change never marks it as seen.");
      await checkHealthy(fixture, `name-change-${viewport.width}`);
      await section.getByRole("button", { name: `Entendi a troca de nome de ${referencePatient.patient_name}`, exact: true }).click();
      await expect(page.locator(".patient-name-changes")).toHaveCount(0);
      assert.deepEqual(controls.mutations.map(({ method, path, csrf, payload }) => ({ method, path, csrf, payload })), [{
        method: "POST", path: `/professional/patients/${referencePatient.patient_id}/name-change/seen`, csrf: "synthetic-history-csrf",
        payload: { patient_name: referencePatient.patient_name, name_changed_at: "2026-12-13T12:00:00.000Z" },
      }]);
    });
  }

  test("Entendi on a name change the patient changed again keeps the new notice and shows the new name", async () => {
    const shown = { patient_id: referencePatient.patient_id, patient_name: referencePatient.patient_name,
      previous_patient_name: "Nome Anterior Sintético", name_changed_at: "2026-12-13T12:00:00.000Z" };
    const fixture = await openProfessional({ selectPatient: false, nameChanges: [shown] });
    const { page, controls } = fixture;
    controls.nameChangeAgain = [{ ...shown, patient_name: "Nome Mais Novo Sintético", name_changed_at: "2026-12-13T12:05:00.000Z" }];
    const section = page.locator(".patient-name-changes");
    await section.getByRole("button", { name: `Entendi a troca de nome de ${referencePatient.patient_name}`, exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("Este paciente trocou o nome de novo.");
    await expect(section.locator("li")).toHaveCount(1);
    await expect(section.locator("li")).toContainText("Nome Mais Novo Sintético antes: Nome Anterior Sintético");
    await expect(section.getByRole("button", { name: "Entendi a troca de nome de Nome Mais Novo Sintético", exact: true })).toBeEnabled();
    // O navegador registra a resposta 409 esperada; qualquer outro erro continua contando.
    controls.runtimeErrors = controls.runtimeErrors.filter((text) => !/Failed to load resource: the server responded with a status of 409\b/u.test(text));
    await checkHealthy(fixture, "name-change-again");
  });

  test("same-name patients have distinct accessible actions and only their own account contents", async () => {
    const patients = [1, 2].map(number => ({ ...referencePatient, patient_id: `synthetic-homonym-${String(number).padStart(8, "0")}`,
      patient_name: "Paciente Mesmo Nome", shared_count: 1, unread_count: 1, shared_map_count: 0, unread_map_count: 0 }));
    const fixture = await openProfessional({ patients, selectPatient: false,
      entriesByPatient: Object.fromEntries(patients.map((patient, index) => [patient.patient_id, [entry(`account-${index + 1}`, true, 1)]])),
      mapsByPatient: {} });
    const names = await fixture.page.locator(".patient-summary-card button").evaluateAll(nodes => nodes.map(node => node.getAttribute("aria-label")));
    assert.equal(new Set(names).size, 2);
    for (const [index, patient] of patients.entries()) {
      const reference = patient.patient_id.slice(-8);
      await fixture.page.getByRole("button", { name: `Abrir conteúdos compartilhados por ${patient.patient_name}, conta ${reference}`, exact: true }).click();
      await expect(fixture.page.locator("#selected-patient-title")).toHaveText(patient.patient_name);
      await expect(fixture.page.locator(".patient-detail-heading .patient-account-reference")).toContainText(reference);
      await expect(fixture.page.locator(".professional-record-disclosure")).toHaveCount(1);
      await expect(fixture.page.locator(".professional-record-disclosure")).toContainText(`Registro sintético account-${index + 1}`);
      await expect(fixture.page.locator(recordSelector(`account-${index === 0 ? 2 : 1}`))).toHaveCount(0);
      await fixture.page.getByRole("button", { name: "Voltar aos pacientes", exact: false }).click();
    }
    const entryRequests = fixture.controls.requests.filter(request => request.path.endsWith("/entries"));
    assert.deepEqual(entryRequests.map(request => request.path), patients.map(patient => `/professional/patients/${patient.patient_id}/entries`));
    assert.equal(fixture.controls.mutations.length, 0);
    await checkHealthy(fixture, "professional-homonyms");
  });

  for (const viewport of [{ width: 390, height: 844 }, { width: 1366, height: 900 }]) {
    test(`delayed map confirmation ${viewport.width}px never marks a newly selected patient's same theme seen`, async () => {
      const patients = ["A", "B"].map(letter => ({ ...referencePatient,
        patient_id: `synthetic-delayed-${letter}`, patient_name: `Paciente Sintético ${letter}`,
        shared_count: 0, private_count: 0, unread_count: 0, shared_map_count: 1, unread_map_count: 1 }));
      const sharedTheme = { ...syntheticMaps[1], map_id: "meu-jeito", map_title: "Meu jeito" };
      const fixture = await openProfessional({ viewport, patients, selectPatient: false,
        entriesByPatient: Object.fromEntries(patients.map(patient => [patient.patient_id, []])),
        mapsByPatient: Object.fromEntries(patients.map(patient => [patient.patient_id, [structuredClone(sharedTheme)]])) });
      const { page, controls } = fixture;
      let release;
      controls.markGates.set(`${patients[0].patient_id}:meu-jeito`, new Promise(resolve => { release = resolve; }));
      try {
        await page.getByRole("button", { name: `Abrir conteúdos compartilhados por ${patients[0].patient_name}`, exact: true }).click();
        const firstTheme = page.locator(mapSelector("meu-jeito"));
        await firstTheme.locator(":scope > summary").click();
        await firstTheme.getByRole("button", { name: "Concluir visualização", exact: true }).click();
        await expect(firstTheme.locator(".record-view-state")).toContainText("Salvando visualização");
        await page.getByRole("button", { name: "Voltar aos pacientes", exact: false }).click();
        await page.getByRole("button", { name: `Abrir conteúdos compartilhados por ${patients[1].patient_name}`, exact: true }).click();
        const secondTheme = page.locator(mapSelector("meu-jeito"));
        await secondTheme.locator(":scope > summary").click();
        await expect(secondTheme.locator(".record-view-state")).toHaveText("Não visto");
        await expect(secondTheme.getByRole("button", { name: "Concluir visualização", exact: true })).toBeEnabled();
        const response = page.waitForResponse(result => result.url().includes(`/patients/${patients[0].patient_id}/map-shares/meu-jeito/viewed`)
          && result.request().method() === "POST");
        release();
        await response;
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await expect(page.locator("#selected-patient-title")).toHaveText(patients[1].patient_name);
        await expect(secondTheme.locator(".record-view-state")).toHaveText("Não visto");
        await expect(page.getByText("Visualização do mapa confirmada para o paciente.", { exact: true })).toHaveCount(0);
        assert.equal(controls.mapsByPatient[patients[0].patient_id][0].is_unread, 0);
        assert.equal(controls.mapsByPatient[patients[1].patient_id][0].is_unread, 1);
        assert.equal(controls.mutations.length, 1);
        await checkHealthy(fixture, `professional-delayed-other-patient-${viewport.width}`);
      } finally { release(); }
    });
  }

  test("same map ID in two patients has independent in-flight confirmation locks", async () => {
    const patients = ["A", "B"].map(letter => ({ ...referencePatient,
      patient_id: `synthetic-independent-${letter}`, patient_name: `Paciente Independente ${letter}`,
      shared_count: 0, private_count: 0, unread_count: 0, shared_map_count: 1, unread_map_count: 1 }));
    const sharedTheme = { ...syntheticMaps[1], map_id: "meu-jeito", map_title: "Meu jeito" };
    const fixture = await openProfessional({ patients, selectPatient: false,
      entriesByPatient: Object.fromEntries(patients.map(patient => [patient.patient_id, []])),
      mapsByPatient: Object.fromEntries(patients.map(patient => [patient.patient_id, [structuredClone(sharedTheme)]])) });
    const { page, controls } = fixture;
    let release;
    controls.markGates.set(`${patients[0].patient_id}:meu-jeito`, new Promise(resolve => { release = resolve; }));
    try {
      await page.getByRole("button", { name: `Abrir conteúdos compartilhados por ${patients[0].patient_name}`, exact: true }).click();
      await page.locator(mapSelector("meu-jeito")).locator(":scope > summary").click();
      await page.locator(mapSelector("meu-jeito")).getByRole("button", { name: "Concluir visualização", exact: true }).click();
      await expect(page.locator(mapSelector("meu-jeito")).locator(".record-view-state")).toContainText("Salvando visualização");
      await page.getByRole("button", { name: "Voltar aos pacientes", exact: false }).click();
      await page.getByRole("button", { name: `Abrir conteúdos compartilhados por ${patients[1].patient_name}`, exact: true }).click();
      const secondTheme = page.locator(mapSelector("meu-jeito"));
      await secondTheme.locator(":scope > summary").click();
      await expect(secondTheme.getByRole("button", { name: "Concluir visualização", exact: true })).toBeEnabled();
      await secondTheme.getByRole("button", { name: "Concluir visualização", exact: true }).click();
      await expect(secondTheme.locator(".record-view-state")).toHaveText("Visto");
      assert.equal(controls.mapsByPatient[patients[0].patient_id][0].is_unread, 1, "First confirmation remains in flight.");
      assert.equal(controls.mapsByPatient[patients[1].patient_id][0].is_unread, 0);
      assert.equal(controls.mutations.length, 2);
      const response = page.waitForResponse(result => result.url().includes(`/patients/${patients[0].patient_id}/map-shares/meu-jeito/viewed`)
        && result.request().method() === "POST");
      release();
      await response;
      await expect(secondTheme.locator(".record-view-state")).toHaveText("Visto");
      await checkHealthy(fixture, "professional-independent-map-locks");
    } finally { release(); }
  });

  test("pagination and reading filters preserve all shared contents and accurate visible counts", async () => {
    const entries = Array.from({ length: 28 }, (_, index) => entry(`many-${String(index + 1).padStart(2, "0")}`, index % 3 === 0, 28 - index));
    const fixture = await openProfessional({ entries, maps: [], patients: [{ ...referencePatient,
      shared_count: entries.length, unread_count: 10, shared_map_count: 0, unread_map_count: 0 }], viewport: { width: 1366, height: 900 } });
    const { page } = fixture;
    await expect(page.locator(".professional-record-disclosure")).toHaveCount(20);
    await expect(page.locator(".professional-history-result-count")).toHaveText("Exibindo 20 de 28 registros neste filtro.");
    await page.getByRole("button", { name: /Mostrar mais registros/u }).click();
    await expect(page.locator(".professional-record-disclosure")).toHaveCount(28);
    await expect(page.locator(".professional-history-result-count")).toHaveText("Exibindo 28 de 28 registros neste filtro.");
    await page.locator(".entry-view-toolbar button").filter({ hasText: "Não vistos" }).click();
    await expect(page.locator(".professional-record-disclosure")).toHaveCount(10);
    await expect(page.locator('.professional-entry-shares [data-reading-group="viewed"]')).toHaveCount(0);
    await assertReadingFilterState(page, "Não vistos");
    await page.locator(".entry-view-toolbar button").filter({ hasText: /^Vistos/u }).click();
    await expect(page.locator(".professional-record-disclosure")).toHaveCount(18);
    await expect(page.locator(".professional-record-disclosure.is-unread")).toHaveCount(0);
    await assertReadingFilterState(page, "Vistos");
    await page.locator(".entry-view-toolbar button").filter({ hasText: "Todos" }).click();
    await expect(page.locator(".professional-record-disclosure")).toHaveCount(20);
    await assertReadingFilterState(page, "Todos");
    assert.equal(fixture.controls.mutations.length, 0);
    await checkHealthy(fixture, "professional-pagination");
  });

  for (const width of [390, 1366]) {
    test(`reading filters ${width}px: active and inactive labels and counts retain contrast in normal, hover and keyboard focus states`, async () => {
      const fixture = await openProfessional({ viewport: { width, height: width > 1000 ? 900 : 844 } });
      const { page } = fixture;
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.addScriptTag({ content: axe.source });
      const buttons = page.locator(".entry-view-toolbar button");
      for (const selectedLabel of ["Não vistos", "Vistos", "Todos"]) {
        await buttons.filter({ hasText: new RegExp(`^${selectedLabel}`, "u") }).click();
        await assertReadingFilterState(page, selectedLabel);
        for (let index = 0; index < 3; index++) {
          const button = buttons.nth(index);
          await page.mouse.move(0, 0);
          await button.evaluate(node => node.blur());
          assert.equal(await button.evaluate(node => node.matches(":hover, :focus-visible")), false);
          await checkReadingFilterContrast(page, `${selectedLabel}, normal ${index}`);
          await button.hover();
          assert.equal(await button.evaluate(node => node.matches(":hover")), true);
          await checkReadingFilterContrast(page, `${selectedLabel}, hover ${index}`);
          await page.mouse.move(0, 0);
          await buttons.nth(index === 0 ? 1 : index - 1).focus();
          await page.keyboard.press(browserName === "webkit"
            ? (index === 0 ? "Alt+Shift+Tab" : "Alt+Tab")
            : (index === 0 ? "Shift+Tab" : "Tab"));
          await expect(button).toBeFocused();
          assert.equal(await button.evaluate(node => node.matches(":focus-visible")), true);
          await expect(button).toHaveCSS("outline-style", "solid");
          await expect(button).toHaveCSS("outline-width", "3px");
          await checkReadingFilterContrast(page, `${selectedLabel}, keyboard focus ${index}`);
        }
      }
      assert.equal(fixture.controls.mutations.length, 0, "Reading filters never mark contents seen.");
      await checkHealthy(fixture, `professional-filter-states-${width}`);
    });
  }
});
