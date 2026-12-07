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
