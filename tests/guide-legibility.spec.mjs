import { expect, test } from "@playwright/test";

// Guia: o aviso de ajuda imediata e o rodapé precisam ser lidos sem esforço, e a
// parte "Comparar" começa recolhida para a página não ficar longa demais no
// celular. Nenhum texto é removido: todas as comparações continuam a um toque.
const guidePath = "/guia-emocoes/";

async function openGuide(page) {
  await page.goto(guidePath);
  await expect(page.locator(".comparison-more")).toBeVisible();
}

test("aviso de ajuda imediata e rodapé usam letra legível", async ({ page }) => {
  await openGuide(page);

  const sizes = await page.evaluate(() => {
    const size = (selector) =>
      [...document.querySelectorAll(selector)]
        .filter((element) => element.getClientRects().length > 0)
        .map((element) => ({
          text: element.textContent.trim().slice(0, 40),
          size: Number.parseFloat(getComputedStyle(element).fontSize),
        }));
    return {
      urgent: size(".urgent-care strong, .urgent-care p, .urgent-care .urgent-care-link"),
      footer: size("footer .footer-links a, footer p, footer div > span"),
      footnote: size(".starting-footnote"),
    };
  });

  expect(sizes.urgent.length).toBe(3);
  for (const item of sizes.urgent) expect(item.size, item.text).toBeGreaterThanOrEqual(16);
  expect(sizes.footer.length).toBeGreaterThanOrEqual(5);
  for (const item of sizes.footer) expect(item.size, item.text).toBeGreaterThanOrEqual(15);
  for (const item of sizes.footnote) expect(item.size, item.text).toBeGreaterThanOrEqual(14);
});

test("comparações começam recolhidas e abrem e fecham com um toque", async ({ page }, testInfo) => {
  await openGuide(page);

  const grid = page.locator(".comparison-grid");
  const cards = grid.locator(".comparison-card");
  const button = page.locator(".comparison-more");
  const total = await cards.count();
  const initiallyVisible = testInfo.project.name === "desktop-chromium" ? 6 : 4;

  expect(total).toBe(14);
  await expect(grid.locator(".comparison-card:visible")).toHaveCount(initiallyVisible);
  await expect(button).toHaveRole("button");
  await expect(button).toHaveText("Ver todas as 14 comparações");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(button).toHaveAttribute("aria-controls", (await grid.getAttribute("id")) ?? "sem-id");

  await button.click();
  await expect(grid.locator(".comparison-card:visible")).toHaveCount(total);
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(button).toHaveText("Mostrar menos comparações");

  await button.click();
  await expect(grid.locator(".comparison-card:visible")).toHaveCount(initiallyVisible);
  await expect(button).toHaveAttribute("aria-expanded", "false");

  // Pelo teclado o foco continua no botão, que troca de texto no mesmo lugar.
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(grid.locator(".comparison-card:visible")).toHaveCount(total);
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(grid.locator(".comparison-card:visible")).toHaveCount(initiallyVisible);
  await expect(button).toBeFocused();

  // Só um botão, mesmo depois das melhorias rodarem mais de uma vez.
  await page.waitForTimeout(300);
  await expect(page.locator(".comparison-more")).toHaveCount(1);

  const layout = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > window.innerWidth,
    buttonHeight: document.querySelector(".comparison-more").getBoundingClientRect().height,
  }));
  expect(layout.overflow).toBe(false);
  expect(layout.buttonHeight).toBeGreaterThanOrEqual(44);
});

test("no celular o começo fica em 2 × 2 sem esconder texto", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "desktop-chromium", "Arranjo próprio do celular.");
  await openGuide(page);

  const layout = await page.evaluate(() => {
    const columns = (selector) =>
      getComputedStyle(document.querySelector(selector)).gridTemplateColumns.split(" ").length;
    const visibleText = (selector) =>
      [...document.querySelectorAll(selector)].every(
        (element) => element.getClientRects().length > 0 && element.textContent.trim().length > 0,
      );
    return {
      cueColumns: columns(".cue-grid"),
      principleColumns: columns(".principles"),
      cues: document.querySelectorAll(".cue-grid button").length,
      principles: document.querySelectorAll(".principles > div").length,
      cueText: visibleText(".cue-grid strong, .cue-grid small"),
      principleText: visibleText(".principles strong, .principles span"),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });

  expect(layout).toEqual({
    cueColumns: 2,
    principleColumns: 2,
    cues: 4,
    principles: 4,
    cueText: true,
    principleText: true,
    overflow: false,
  });
});

function contrastRatio(background, foreground) {
  const luminance = (value) => {
    const channels = value.match(/\d+(?:\.\d+)?/g).slice(0, 3).map(Number);
    const linear = channels.map((channel) => {
      const normalized = channel / 255;
      return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
    });
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  };
  const first = luminance(background);
  const second = luminance(foreground);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

test("lista de emoções: número num selo colorido e cartão enxuto", async ({ page }, testInfo) => {
  await openGuide(page);

  const cards = await page.locator(".emotion-card").evaluateAll((elements) =>
    elements.map((card) => {
      const badge = card.querySelector(".card-number");
      const style = getComputedStyle(badge);
      const box = badge.getBoundingClientRect();
      return {
        text: card.querySelector("strong").textContent.trim(),
        badgeText: badge.textContent.trim(),
        width: box.width,
        height: box.height,
        background: style.backgroundColor,
        foreground: style.color,
        cardHeight: card.getBoundingClientRect().height,
      };
    }),
  );

  expect(cards).toHaveLength(25);
  for (const card of cards) {
    expect(card.badgeText, card.text).toMatch(/^\d{2}$/u);
    expect(card.width, `${card.text}: selo visível`).toBeGreaterThanOrEqual(28);
    expect(card.height, `${card.text}: selo visível`).toBeGreaterThanOrEqual(28);
    expect(card.background, `${card.text}: selo com cor própria`).not.toMatch(/rgba\(0, 0, 0, 0\)|transparent/u);
    expect(contrastRatio(card.background, card.foreground), `${card.text}: número legível no selo`).toBeGreaterThanOrEqual(4.5);
  }
  // Cartão sem altura mínima sobrando: no celular cabe mais da lista em cada tela.
  if (testInfo.project.name !== "desktop-chromium") {
    expect(cards[0].cardHeight, "Ansiedade: cartão enxuto no celular").toBeLessThanOrEqual(146);
  }
});

test("no celular o título do começo ocupa no máximo duas linhas", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "desktop-chromium", "Ajuste próprio do celular.");
  await openGuide(page);

  const title = await page.locator(".hero-copy h1").evaluate((element) => ({
    height: element.getBoundingClientRect().height,
    lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight),
    fontSize: Number.parseFloat(getComputedStyle(element).fontSize),
    overflow: document.documentElement.scrollWidth > window.innerWidth,
  }));
  expect(title.fontSize, "Título continua grande o bastante").toBeGreaterThanOrEqual(32);
  expect(title.height / title.lineHeight, "No máximo duas linhas").toBeLessThan(2.5);
  expect(title.overflow).toBe(false);
});

test("no computador o rodapé mostra o título numa linha e os links embaixo", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Arranjo do computador.");
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await openGuide(page);
    const footer = await page.locator("main > footer").evaluate((element) => {
      const title = element.querySelector("strong");
      const links = element.querySelector(".footer-links");
      return {
        titleLines: title.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(title).lineHeight),
        titleBottom: title.getBoundingClientRect().bottom,
        linksTop: links.getBoundingClientRect().top,
        linkCount: links.querySelectorAll("a").length,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(footer.titleLines, `${width}px: título do rodapé numa linha`).toBeLessThan(1.5);
    expect(footer.linksTop, `${width}px: links abaixo do título`).toBeGreaterThanOrEqual(footer.titleBottom);
    expect(footer.linkCount).toBeGreaterThanOrEqual(5);
    expect(footer.overflow).toBe(false);
  }
});
