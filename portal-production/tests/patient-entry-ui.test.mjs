import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import axe from "axe-core";

// Entry screen (signed out): the form comes right after the short welcome on
// phones, the invitation sentence appears once, and reading text stays >= 16px.
// Only a local server is accepted, and every portal API call is simulated.
const baseUrl = process.env.PORTAL_ENTRY_UI_BASE_URL;
if (baseUrl) {
  const url = new URL(baseUrl);
  if (!["http:", "https:"].includes(url.protocol)
    || !new Set(["localhost", "127.0.0.1", "::1", "[::1]"]).has(url.hostname)
    || url.username || url.password) {
    throw new Error("Os testes da tela de entrada aceitam somente um servidor local isolado.");
  }
}

const config = {
  configured: true, pending: false, privacy_version: "2026-10-08",
  public_site_url: "https://psico-mateus.github.io/",
  guide_url: "https://psico-mateus.github.io/guia-emocoes/",
  care_url: "https://psico-mateus.github.io/cuidados/",
};

describe("entry screen — isolated mocked API only", { skip: !baseUrl }, () => {
  let browser;

  before(async () => {
    const playwright = await import("../../node_modules/@playwright/test/index.mjs");
    browser = await playwright.chromium.launch({ headless: true });
  });
  after(async () => { await browser?.close(); });

  async function openEntry(width, height) {
    const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block" });
    const page = await context.newPage();
    const unexpected = [];
    await page.route("**/api/portal/**", (route) => {
      const path = new URL(route.request().url()).pathname.replace(/^\/api\/portal/u, "");
      if (path === "/config") return route.fulfill({ json: config });
      if (path === "/session") return route.fulfill({ json: { user: null } });
      unexpected.push(`${route.request().method()} ${path}`);
      return route.fulfill({ status: 500, json: { error: "Rota não simulada; nada foi enviado ao servidor." } });
    });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await page.locator("#auth-title").waitFor();
    return { context, page, unexpected };
  }

  for (const [width, height] of [[320, 700], [390, 844], [1366, 900]]) {
    test(`${width}px: form right after the welcome, short content, readable text`, async () => {
      const { context, page, unexpected } = await openEntry(width, height);
      try {
        const layout = await page.evaluate(() => {
          const box = (selector) => document.querySelector(selector)?.getBoundingClientRect().toJSON();
          const intro = document.querySelector(".guest-intro");
          const auth = document.querySelector("#acesso");
          const details = document.querySelector(".guest-details");
          const follows = (first, second) => Boolean(first && second && (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING));
          return {
            intro: box(".guest-intro"), auth: box("#acesso"), details: box(".guest-details"),
            readingOrder: follows(intro, auth) && follows(auth, details),
            overflow: document.documentElement.scrollWidth > window.innerWidth,
            invitations: (document.body.innerText.match(/convite enviado/gu) ?? []).length,
          };
        });
        assert.ok(layout.intro && layout.auth && layout.details, "Welcome, form and details must render.");
        assert.equal(layout.readingOrder, true, "Reading and keyboard order: welcome, form, then the details.");
        assert.equal(layout.overflow, false, "No horizontal overflow.");
        assert.equal(layout.invitations, 0, "Signing in does not repeat the invitation sentence.");
        assert.equal(await page.locator(".guest-access-shortcut").count(), 0, "No jump link is needed to reach the form.");
        if (width <= 850) {
          assert.ok(layout.auth.top >= layout.intro.bottom - 1, "On phones the form follows the welcome.");
          assert.ok(layout.details.top >= layout.auth.bottom - 1, "On phones the details follow the form.");
          assert.ok(layout.auth.top < height, `At ${width}px the form must start within the first screen.`);
        } else {
          assert.ok(layout.auth.left >= layout.intro.right, "On wide screens the form sits beside the welcome.");
          assert.ok(layout.details.top >= layout.intro.bottom - 1, "On wide screens the details continue below the welcome.");
        }

        // How the area works stays one tap away, with every original point.
        const how = page.locator("details.guest-how");
        assert.equal(await how.evaluate((details) => details.open), false, "How the area works starts closed.");
        // It must look tappable: a round chevron (the most recognised "opens"
        // signal), a full-height row and a pointer; the chevron turns when open.
        const cue = async () => how.locator("summary").evaluate((summary) => {
          const marker = getComputedStyle(summary, "::after");
          return {
            cursor: getComputedStyle(summary).cursor,
            height: summary.getBoundingClientRect().height,
            markerWidth: Number.parseFloat(marker.width),
            markerImage: marker.backgroundImage,
            markerTurned: marker.transform !== "none",
          };
        });
        const closedCue = await cue();
        assert.equal(closedCue.cursor, "pointer", "The summary row shows a pointer.");
        assert.ok(closedCue.height >= 48, "The summary row is a comfortable touch target.");
        assert.ok(closedCue.markerWidth >= 32, "A visible round chevron, not a small plus sign.");
        assert.match(closedCue.markerImage, /svg/u, "The chevron is drawn, not a text plus sign.");
        assert.equal(closedCue.markerTurned, false, "Closed: the chevron points down.");
        await how.locator("summary").click();
        assert.equal((await cue()).markerTurned, true, "Open: the chevron turns.");
        assert.equal(await how.locator(".principles article").count(), 3, "All three principles remain.");
        assert.match(await how.innerText(), /não confirma diagnóstico/u, "The reading note remains.");
        await page.getByRole("button", { name: "Criar conta", exact: true }).click();
        assert.equal((await page.locator("body").innerText()).match(/convite enviado/gu)?.length ?? 0, 1,
          "Creating an account explains the invitation once.");
        await page.getByRole("button", { name: "Entrar", exact: true }).first().click();

        const small = await page.locator([
          ".guest-intro .lead", ".portal-audience-note", ".auth-audience-note", ".principles p",
          ".education-public-note", ".guide-callout > span", ".guide-callout > strong",
        ].join(", ")).evaluateAll((elements) => elements
          .filter((element) => element.getClientRects().length > 0)
          .map((element) => ({ text: element.textContent.trim().slice(0, 40), size: Number.parseFloat(getComputedStyle(element).fontSize) }))
          .filter((item) => item.size < 16));
        assert.deepEqual(small, [], "Reading text on the entry screen must be at least 16px.");

        const colors = await page.evaluate(() => ({
          submit: getComputedStyle(document.querySelector("#acesso form .primary-button")).backgroundColor,
          activeTab: getComputedStyle(document.querySelector("#acesso .tab-list button.active")).backgroundColor,
        }));
        assert.equal(colors.submit, colors.activeTab, "The submit button and the active tab share the portal's primary color.");

        await page.addScriptTag({ content: axe.source });
        const violations = await page.evaluate(async () => {
          const result = await window.axe.run(document, {
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
          });
          return result.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`);
        });
        assert.deepEqual(violations, [], "No WCAG A/AA violation on the entry screen.");
        assert.deepEqual(unexpected, [], "Every portal API call must be simulated.");
      } finally {
        await context.close();
      }
    });
  }
});
