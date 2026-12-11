import { expect, test } from "@playwright/test";

// Revisão completa do Guia (07/12/2026) e visual da Área do paciente.
// Cada teste corresponde a um item da revisão; nenhum texto clínico é alterado.
const guidePath = "/guia-emocoes/";

function contrastRatio(background, foreground) {
  const luminance = (value) => {
    const channels = value.match(/\d+(?:\.\d+)?/g).slice(0, 3).map(Number);
    const linear = channels.map((channel) => {
      const normalized = channel / 255;
      return normalized <= 0.03928
        ? normalized / 12.92
        : ((normalized + 0.055) / 1.055) ** 2.4;
    });
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  };
  const first = luminance(background);
  const second = luminance(foreground);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

async function openGuide(page) {
  await page.goto(guidePath);
  // Espera a página ficar interativa e os ajustes de guide-navigation.js.
  await expect(page.locator(".guide-filter-label")).toHaveCount(1);
}

async function openEmotion(page, name) {
  await page.getByRole("button", { name: `Abrir detalhes de ${name}`, exact: true }).click();
  const dialog = page.getByRole("dialog", { name, exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("C. o detalhe de cada emoção leva à ajuda imediata em 'Quando merece atenção'", async ({ page }) => {
  await openGuide(page);
  for (const name of ["Ansiedade", "Tristeza"]) {
    const dialog = await openEmotion(page, name);
    const section = dialog.locator(".detail-alerts section").filter({
      has: page.getByRole("heading", { name: "Quando merece atenção", exact: true }),
    });
    const link = section.getByRole("link", { name: "Ver contatos de ajuda imediata", exact: true });
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute("href", "/cuidados/");
    const box = await link.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
});

test("C. o começo da exploração guiada mostra o caminho de ajuda urgente", async ({ page }) => {
  await openGuide(page);
  const line = page.locator(".record-intro .guide-record-help");
  await expect(line).toHaveCount(1);
  await expect(line).toHaveText("Se for urgente: Ver contatos de ajuda imediata");
  await expect(line.getByRole("link")).toHaveAttribute("href", "/cuidados/");
});

test("D. cada etapa mostra a pergunta uma vez, e o progresso continua visível", async ({ page }) => {
  await openGuide(page);
  await page.getByRole("link", { name: "Ainda não sei o que sinto", exact: true }).click();
  await expect(page.getByRole("heading", { name: "O que aconteceu?", exact: true })).toBeVisible();
  await expect(page.locator(".record-progress strong")).toBeHidden();
  await expect(page.locator(".record-progress")).toContainText(/ETAPA 1 DE 6/i);
  await expect(page.locator(".progress-track")).toBeVisible();
});

test("E. a janela de instalar usa letra legível nos passos", async ({ page }) => {
  await openGuide(page);
  await page.locator(".install-button").click();
  const sizes = await page.evaluate(() => ({
    steps: [...document.querySelectorAll(".install-steps p")].map((p) => Number.parseFloat(getComputedStyle(p).fontSize)),
    labels: [...document.querySelectorAll(".install-steps span")].map((s) => Number.parseFloat(getComputedStyle(s).fontSize)),
  }));
  expect(sizes.steps.length).toBeGreaterThan(0);
  for (const size of sizes.steps) expect(size).toBeGreaterThanOrEqual(15);
  for (const size of sizes.labels) expect(size).toBeGreaterThanOrEqual(12);
});

test("F. o filtro usa as cores do bloco e cada opção marcada é legível", async ({ page }) => {
  await openGuide(page);
  const tabs = page.locator(".cue-tabs button");
  await expect(tabs).toHaveCount(5);
  const results = [];
  for (let index = 0; index < 5; index++) {
    await tabs.nth(index).click();
    await expect(tabs.nth(index)).toHaveAttribute("aria-pressed", "true");
    results.push(await tabs.nth(index).evaluate((element) => {
      const style = getComputedStyle(element);
      return { label: element.textContent.trim(), background: style.backgroundColor, foreground: style.color };
    }));
  }
  expect(results[0].background).toBe("rgb(121, 90, 35)");
  expect(new Set(results.map(({ background }) => background)).size).toBe(5);
  for (const result of results) {
    expect(contrastRatio(result.background, result.foreground), result.label).toBeGreaterThanOrEqual(4.5);
  }
});

test("F. a contagem de resultados só aparece quando a pessoa digita, mas o leitor de tela continua ouvindo", async ({ page }) => {
  await openGuide(page);
  const count = page.locator(".result-count");
  await expect(count).toHaveAttribute("aria-live", "polite");
  const hidden = await count.evaluate((element) => element.getBoundingClientRect().width <= 1);
  expect(hidden).toBe(true);
  await page.getByRole("searchbox", { name: "Buscar no guia", exact: true }).fill("medo");
  await expect(count).toBeVisible();
  expect(await count.evaluate((element) => element.getBoundingClientRect().width)).toBeGreaterThan(20);
});

test("B. no toque, uma emoção desmarcada não continua parecendo marcada", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "desktop-chromium", "Só existe em telas de toque.");
  await openGuide(page);
  test.skip(!(await page.evaluate(() => matchMedia("(hover: none)").matches)), "Este navegador de teste não simula tela de toque.");
  await openEmotion(page, "Medo");
  await page.getByRole("button", { name: "Usar na exploração guiada", exact: true }).click();
  const pill = page.locator(".emotion-pills").getByRole("button", { name: "Medo", exact: true });
  await expect(pill).toHaveClass(/selected/);
  await pill.tap();
  await expect(pill).not.toHaveClass(/selected/);
  const background = await pill.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(background).toBe("rgba(0, 0, 0, 0)");
});

test("I. em telas de 320 px, o menu do Guia não quebra palavras no meio", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "desktop-chromium", "Menu do celular.");
  await page.setViewportSize({ width: 320, height: 640 });
  await openGuide(page);
  const nav = page.getByRole("navigation", { name: "Atalhos do Guia" });
  await expect(nav).toBeVisible();
  const broken = await nav.evaluate((element) => {
    const words = [];
    for (const link of element.querySelectorAll("a")) {
      const text = link.firstChild;
      if (!text || text.nodeType !== Node.TEXT_NODE) continue;
      let start = 0;
      for (const word of text.textContent.split(" ")) {
        const range = document.createRange();
        range.setStart(text, start);
        range.setEnd(text, start + word.length);
        const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
        if (lines.size > 1) words.push(word);
        start += word.length + 1;
      }
    }
    return words;
  });
  expect(broken).toEqual([]);
});

test("Comparar é uma faixa escura, com selo dourado legível em cada par", async ({ page }) => {
  await openGuide(page);
  const result = await page.evaluate(() => {
    const section = document.querySelector(".compare");
    const badges = [...document.querySelectorAll(".comparison-card > span")].map((badge) => ({
      background: getComputedStyle(badge).backgroundColor,
      foreground: getComputedStyle(badge).color,
    }));
    const title = document.querySelector(".comparison-card h3");
    const card = title.closest(".comparison-card");
    return {
      section: getComputedStyle(section).backgroundColor,
      badges,
      title: { background: getComputedStyle(card).backgroundColor, foreground: getComputedStyle(title).color },
    };
  });
  expect(result.section).toBe("rgb(36, 36, 35)");
  expect(result.badges.length).toBeGreaterThanOrEqual(6);
  expect(new Set(result.badges.map(({ background }) => background)).size).toBe(1);
  for (const badge of result.badges) expect(contrastRatio(badge.background, badge.foreground)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(result.title.background, result.title.foreground)).toBeGreaterThanOrEqual(4.5);
});

test("visual da Área: o bloco 'O que chamou sua atenção?' continua escuro e legível", async ({ page }) => {
  await openGuide(page);
  const colors = await page.locator(".starting-card").evaluate((card) => ({
    background: getComputedStyle(card).backgroundColor,
    title: getComputedStyle(card.querySelector("h2")).color,
    text: getComputedStyle(card.querySelector(".cue-grid small")).color,
  }));
  expect(colors.background).toBe("rgb(36, 36, 35)");
  expect(contrastRatio(colors.background, colors.title)).toBeGreaterThanOrEqual(7);
  expect(contrastRatio(colors.background, colors.text)).toBeGreaterThanOrEqual(4.5);
});

test("cor com sentido: cada emoção e cada caminho do bloco ganham o brilho da sua cor", async ({ page }) => {
  await openGuide(page);
  await expect(page.locator(".emotion-card[data-familia]").first()).toBeVisible();
  const result = await page.evaluate(() => {
    // Um representante de cada família: Ansiedade, Raiva, Tristeza, Vergonha, Alegria.
    const cards = ["alerta", "limite", "perda", "autoavaliacao", "vinculo"].map((family) =>
      document.querySelector(`.emotion-card[data-familia="${family}"]`));
    const tiles = [...document.querySelectorAll(".cue-grid button")];
    return {
      cards: cards.map((card) => getComputedStyle(card).backgroundImage),
      tiles: tiles.map((tile) => getComputedStyle(tile).backgroundImage),
    };
  });
  for (const image of [...result.cards, ...result.tiles]) expect(image).toContain("radial-gradient");
  expect(new Set(result.cards).size).toBe(5);
  expect(new Set(result.tiles).size).toBe(4);
});

test("princípios aparecem como quatro cartões, e o número da etapa é dourado", async ({ page }) => {
  await openGuide(page);
  const principles = await page.locator(".principles > div").evaluateAll((items) =>
    items.map((item) => {
      const style = getComputedStyle(item);
      return { radius: Number.parseFloat(style.borderTopLeftRadius), border: style.borderTopWidth };
    }));
  expect(principles).toHaveLength(4);
  for (const item of principles) {
    expect(item.radius).toBeGreaterThanOrEqual(12);
    expect(item.border).toBe("1px");
  }
  const badge = await page.locator(".question-number").evaluate((element) => {
    const style = getComputedStyle(element);
    return { background: style.backgroundColor, foreground: style.color };
  });
  expect(badge.background).toBe("rgb(121, 90, 35)");
  expect(contrastRatio(badge.background, badge.foreground)).toBeGreaterThanOrEqual(4.5);
});

test("famílias de emoções: a cor diz a família, com legenda e nome no detalhe", async ({ page }) => {
  await openGuide(page);
  await expect(page.locator(".emotion-card[data-familia]").first()).toBeVisible();
  const families = await page.evaluate(() => {
    const byName = {};
    document.querySelectorAll(".emotion-card").forEach((card) => {
      byName[card.querySelector(".card-content strong").textContent.trim()] = {
        family: card.dataset.familia,
        badge: getComputedStyle(card.querySelector(".card-number")).backgroundColor,
      };
    });
    return byName;
  });
  const shown = Object.keys(families);
  for (const name of shown) expect(families[name].family, name).toBeTruthy();
  expect(families.Tristeza.family).toBe("perda");
  expect(families.Tristeza.badge).toBe(families.Saudade?.badge ?? families.Tristeza.badge);
  expect(families.Raiva.family).toBe("limite");
  expect(families.Raiva.badge).not.toBe(families.Alegria?.badge ?? families.Tristeza.badge);
  expect(families.Vergonha.family).toBe("autoavaliacao");

  const legend = page.locator(".guide-families li");
  await expect(legend).toHaveText([
    "Alerta e ameaça",
    "Raiva e limites",
    "Tristeza e perda",
    "Autoavaliação",
    "Alegria e vínculo",
  ]);

  await page.getByRole("button", { name: "Abrir detalhes de Tristeza" }).click();
  const label = page.locator(".emotion-modal .guide-family-label");
  await expect(label).toHaveText("Família: tristeza e perda");
  const contrast = await label.evaluate((element) => {
    const style = getComputedStyle(element);
    return { foreground: style.color, background: getComputedStyle(element.closest(".emotion-modal")).backgroundColor };
  });
  expect(contrastRatio(contrast.background, contrast.foreground)).toBeGreaterThanOrEqual(4.5);
});

test("textos revisados: sem o formato 'isto, não aquilo' nos títulos", async ({ page }) => {
  await openGuide(page);
  await expect(page.getByRole("heading", { name: "O que muda entre elas costuma ser o foco." })).toBeAttached();
  await expect(page.getByRole("heading", { name: "Um mapa para levar à conversa." })).toBeAttached();
  await expect(page.locator(".principles strong").first()).toHaveText("Poucos sinais bastam");
  const body = await page.locator("main").innerText();
  expect(body).not.toContain("não uma prova");
  expect(body).not.toContain("com mais consciência");
  expect(body).not.toContain("interesse genuíno");
});
