import { expect, test } from "@playwright/test";

// Aviso de versão nova do Guia (12/12/2026): só aparece quando uma publicação
// nova assume uma janela que já estava aberta, e atualizar mantém o rascunho.
test.use({ serviceWorkers: "allow" });

const notice = (page) => page.locator(".guide-update-notice");

test("primeira visita não mostra aviso de versão nova", async ({ page }) => {
  await page.goto("/guia-emocoes/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.waitForTimeout(300);
  await expect(notice(page)).toHaveCount(0);
});

test("versão nova assumindo a janela mostra o aviso; atualizar mantém o rascunho", async ({ page }) => {
  await page.goto("/guia-emocoes/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await expect(notice(page)).toHaveCount(0);

  await page.getByRole("link", { name: "Ainda não sei o que sinto", exact: true }).click();
  const happened = page.getByRole("textbox", { name: "O que aconteceu?", exact: true });
  await happened.fill("Rascunho fictício do teste do aviso de versão.");

  // Simula o service worker de uma publicação nova assumindo esta janela.
  await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event("controllerchange")));
  await expect(notice(page)).toBeVisible();
  await expect(notice(page)).toHaveAttribute("role", "status");
  await expect(notice(page)).toContainText("Há uma versão nova do Guia.");
  const update = notice(page).getByRole("button", { name: "Atualizar", exact: true });
  const close = notice(page).getByRole("button", { name: "Fechar aviso de versão nova", exact: true });
  for (const button of [update, close]) {
    const box = await button.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
  const fits = await notice(page).evaluate((element) => {
    const box = element.getBoundingClientRect();
    return box.left >= 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight &&
      document.documentElement.scrollWidth <= window.innerWidth;
  });
  expect(fits).toBe(true);

  // Um segundo aviso não se empilha.
  await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event("controllerchange")));
  await expect(notice(page)).toHaveCount(1);

  await update.click();
  await page.waitForLoadState("load");
  await expect(notice(page)).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "O que aconteceu?", exact: true }))
    .toHaveValue("Rascunho fictício do teste do aviso de versão.");
});

test("fechar o aviso o remove sem recarregar a página", async ({ page }) => {
  await page.goto("/guia-emocoes/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.evaluate(() => {
    window.__semRecarregar = true;
    navigator.serviceWorker.dispatchEvent(new Event("controllerchange"));
  });
  await notice(page).getByRole("button", { name: "Fechar aviso de versão nova", exact: true }).click();
  await expect(notice(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.__semRecarregar)).toBe(true);
});
