import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

const guidePath = "/guia-emocoes/";

async function pageScrollState(page) {
  return page.evaluate(() => ({
    bodyClass: document.body.className,
    bodyOverflowY: getComputedStyle(document.body).overflowY,
    bodyPosition: getComputedStyle(document.body).position,
    bodyStyle: document.body.getAttribute("style"),
    htmlOverflowY: getComputedStyle(document.documentElement).overflowY,
    htmlPosition: getComputedStyle(document.documentElement).position,
    htmlStyle: document.documentElement.getAttribute("style"),
    y: window.scrollY,
  }));
}

function expectUnlocked(state) {
  expect(state.bodyClass).not.toContain("modal-open");
  expect(state.bodyOverflowY).not.toBe("hidden");
  expect(state.htmlOverflowY).not.toBe("hidden");
  expect(state.bodyPosition).not.toBe("fixed");
  expect(state.htmlPosition).not.toBe("fixed");
  expect(state.bodyStyle ?? "").not.toMatch(/overflow\s*:\s*hidden|position\s*:\s*fixed/i);
  expect(state.htmlStyle ?? "").not.toMatch(/overflow\s*:\s*hidden|position\s*:\s*fixed/i);
}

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

async function expectPageStillScrolls(page) {
  const before = await page.evaluate(() => window.scrollY);
  await page.evaluate(() => window.scrollBy(0, 420));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);

  const afterDown = await page.evaluate(() => window.scrollY);
  await page.evaluate(() => window.scrollBy(0, -220));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(afterDown);
}

async function waitForScrollToSettle(page) {
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        let previous = window.scrollY;
        let stableFrames = 0;

        const check = () => {
          const current = window.scrollY;
          stableFrames = Math.abs(current - previous) < 1 ? stableFrames + 1 : 0;
          previous = current;

          if (stableFrames >= 5) {
            resolve();
            return;
          }

          window.requestAnimationFrame(check);
        };

        window.requestAnimationFrame(check);
      }),
  );
}

test("no celular, a barra de atalhos não empurra os botões depois que a página aparece", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile"), "A barra de atalhos existe só em telas estreitas.");

  await page.addInitScript(() => {
    window.__guideButtonPositions = [];
    const started = performance.now();
    const sample = () => {
      const link = [...document.querySelectorAll('a[href="#registrar"]')]
        .find((element) => /Ainda não sei o que sinto/u.test(element.textContent));
      if (link) window.__guideButtonPositions.push(Math.round(link.getBoundingClientRect().top + window.scrollY));
      if (performance.now() - started < 6000 && !window.__guideStopSampling) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });

  await page.goto(guidePath);
  await expect(page.locator("main .guide-mobile-nav")).toBeVisible();
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)));
  const positions = await page.evaluate(() => {
    window.__guideStopSampling = true;
    return window.__guideButtonPositions;
  });
  expect(positions.length).toBeGreaterThan(0);
  expect(Math.max(...positions) - Math.min(...positions)).toBeLessThanOrEqual(2);
});

for (const flow of [
  { label: "Explorar emoções", target: "#explorar" },
  { label: "Ainda não sei o que sinto", target: "#registrar" },
]) {
  test(`${flow.label}: marcador não bloqueia a rolagem`, async ({ page }) => {
    const routeRequests = [];
    page.on("request", (request) => {
      if (request.url().includes(".rsc")) routeRequests.push(request.url());
    });

    await page.goto(guidePath);
    await page.getByRole("link", { name: flow.label, exact: true }).click();

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expect(page.locator(flow.target)).toBeVisible();

    const state = await pageScrollState(page);
    expectUnlocked(state);
    expect(routeRequests).toEqual([]);
    await expectPageStillScrolls(page);
  });
}

test("sequência completa mantém âncoras, teclado e navegação liberados", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Fluxo de teclado executado uma vez.");

  const consoleErrors = [];
  const pageErrors = [];
  const routeRequests = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("request", (request) => {
    if (request.url().includes(".rsc")) routeRequests.push(request.url());
  });

  await page.goto(guidePath);

  for (const flow of [
    { label: "Explorar emoções", target: "#explorar" },
    { label: "Ainda não sei o que sinto", target: "#registrar" },
    { label: "Explorar emoções", target: "#explorar" },
    { label: "Ainda não sei o que sinto", target: "#registrar" },
  ]) {
    await page.getByRole("link", { name: flow.label, exact: true }).click();
    await expect(page.locator(flow.target)).toBeVisible();
    expectUnlocked(await pageScrollState(page));
    await expectPageStillScrolls(page);
  }

  const exploreNavigation = page.getByRole("link", { name: "Explorar", exact: true });
  await exploreNavigation.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#explorar")).toBeVisible();
  expectUnlocked(await pageScrollState(page));

  const beforePageDown = await page.evaluate(() => window.scrollY);
  await page.keyboard.press("PageDown");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(beforePageDown);
  await waitForScrollToSettle(page);
  const afterPageDown = await page.evaluate(() => window.scrollY);
  await page.keyboard.press("PageUp");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(afterPageDown);

  const registerNavigation = page.getByRole("link", {
    name: "Exploração guiada",
    exact: true,
  });
  await registerNavigation.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#registrar")).toBeVisible();
  expectUnlocked(await pageScrollState(page));

  expect(routeRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("atalho de sinais leva ao filtro sem abrir o teclado e mantém a página rolável", async ({ page }) => {
  await page.goto(guidePath);
  await page
    .getByRole("button", {
      name: "Corpo Aperto, calor, tremor, peso ou tensão.",
      exact: true,
    })
    .click();

  // O foco vai para a opção marcada no filtro, e não para a busca: no celular,
  // a busca abriria o teclado por cima dos cartões que acabaram de mudar.
  const bodyFilter = page.locator(".cue-tabs").getByRole("button", { name: "Sinais no corpo", exact: true });
  await expect(bodyFilter).toBeFocused();
  await expect(bodyFilter).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("searchbox", { name: "Buscar no guia" })).not.toBeFocused();
  await expect(page.locator(".guide-filter-label")).toBeInViewport();
  const state = await pageScrollState(page);
  expectUnlocked(state);
  await expectPageStillScrolls(page);
});

test("fechar detalhes remove o único bloqueio intencional de rolagem", async ({ page }) => {
  await page.goto(guidePath);
  await page.getByRole("button", { name: "Abrir detalhes de Ansiedade" }).click();
  await expect(page.locator("body")).toHaveClass(/modal-open/);

  await page.getByRole("button", { name: "Fechar detalhes" }).click();
  await expect(page.locator("body")).not.toHaveClass(/modal-open/);
  await expectPageStillScrolls(page);
});

test("modal mantém o foco contido e o devolve ao cartão", async ({ page }) => {
  await page.goto(guidePath);
  const trigger = page.getByRole("button", { name: "Abrir detalhes de Ansiedade" });
  await trigger.click();

  const dialog = page.getByRole("dialog", { name: "Ansiedade" });
  const closeButton = page.getByRole("button", { name: "Fechar detalhes" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveClass(/modal-backdrop/);
  await expect(dialog.locator(":scope > .emotion-modal")).not.toHaveAttribute("role", "dialog");
  await expect(closeButton).toBeFocused();

  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: "Voltar ao guia" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(closeButton).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expectUnlocked(await pageScrollState(page));
});

test("a abertura do guia também identifica o site profissional", async ({ page }) => {
  await page.goto(guidePath);
  const professionalSite = page.getByRole("link", {
    name: "Site profissional",
    exact: true,
  });

  await expect(professionalSite).toBeVisible();
  await expect(professionalSite).toHaveAttribute("href", "/");
  await expect(professionalSite).toHaveClass(/button-secondary/);

  const size = await professionalSite.boundingBox();
  expect(size?.height).toBeGreaterThanOrEqual(44);
});

test("guia apresenta a Área do paciente sem esconder o site profissional", async ({ page }) => {
  await page.goto(guidePath);
  const portalLink = page.getByRole("link", { name: /Acessar a Área do paciente/ }).first();
  const heroPortalLink = page.locator(
    '.hero-actions a[href="https://area-do-paciente.psico-mateus.workers.dev"]',
  );
  const footerPortalLink = page.locator(
    'main > footer a[href="https://area-do-paciente.psico-mateus.workers.dev"]',
  );

  await expect(portalLink).toBeVisible();
  await expect(portalLink).toHaveAttribute("href", "https://area-do-paciente.psico-mateus.workers.dev");
  await expect(heroPortalLink).toHaveText("Área do paciente");
  await expect(footerPortalLink).toHaveText("Acessar a Área do paciente");
  const size = await portalLink.boundingBox();
  expect(size?.height).toBeGreaterThanOrEqual(44);
});

test("atalhos móveis deixam todas as seções visíveis e a rolagem livre", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Matriz móvel executada uma vez.");

  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(guidePath);

    const navigation = page.getByRole("navigation", { name: "Atalhos do Guia" });
    await expect(navigation, `${width}px`).toBeVisible();
    const links = navigation.getByRole("link");
    await expect(links).toHaveCount(4);

    const sizes = await links.evaluateAll((elements) =>
      elements.map((element) => {
        const box = element.getBoundingClientRect();
        return { height: box.height, width: box.width };
      }),
    );
    for (const size of sizes) {
      expect(size.height, `${width}px: alvo de toque`).toBeGreaterThanOrEqual(44);
      expect(size.width, `${width}px: link não colapsa`).toBeGreaterThan(0);
    }

    const dimensions = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    expect(dimensions.scrollWidth, `${width}px: sem rolagem horizontal`).toBeLessThanOrEqual(
      dimensions.clientWidth + 1,
    );

    for (const flow of [
      { label: "Explorar", target: "#explorar" },
      { label: "Exploração guiada", target: "#registrar" },
      { label: "Comparar", target: "#comparar" },
      { label: "Cuidados", target: "#cuidados" },
    ]) {
      await navigation.getByRole("link", { name: flow.label, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${flow.target}$`));
      await expect(page.locator(flow.target)).toBeVisible();
      expectUnlocked(await pageScrollState(page));
      const targetTop = await page.locator(flow.target).evaluate(
        (element) => element.getBoundingClientRect().top,
      );
      expect(targetTop, `${width}px: ${flow.label} não fica atrás dos atalhos`).toBeGreaterThan(110);
      await expectPageStillScrolls(page);
    }
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(guidePath);
  await expect(page.getByRole("navigation", { name: "Atalhos do Guia" })).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Navegação principal" })).toBeVisible();
});

test("ações iniciais: uma ação principal em destaque e as outras claras, todas legíveis", async ({ page }) => {
  await page.goto(guidePath);
  // O script do Guia ajusta os links depois que a página aparece; espera as
  // transições de cor terminarem antes de medir.
  await expect(page.locator(".hero-actions .guide-portal-link")).toBeVisible();
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));

  const labels = [
    "Explorar emoções",
    "Ainda não sei o que sinto",
    "Acessar a Área do paciente, espaço exclusivo para pacientes atuais",
    "Site profissional",
  ];
  const tones = [];

  for (const label of labels) {
    const link = page
      .locator(".hero-actions")
      .getByRole("link", { name: label, exact: true });
    await expect(link).toBeVisible();
    tones.push(
      await link.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          background: style.backgroundColor,
          foreground: style.color,
          radius: style.borderTopLeftRadius,
        };
      }),
    );
  }

  // Como na Área do paciente: o caminho principal em dourado-escuro e os
  // outros três iguais entre si, em branco, com o mesmo formato.
  const [primary, ...others] = tones;
  expect(primary.background).toBe("rgb(121, 90, 35)");
  expect(new Set(others.map(({ background }) => background)).size).toBe(1);
  expect(others[0].background).not.toBe(primary.background);
  expect(new Set(tones.map(({ radius }) => radius)).size).toBe(1);
  for (const tone of tones) {
    expect(contrastRatio(tone.background, tone.foreground)).toBeGreaterThanOrEqual(4.5);
  }
});

test("detalhes pequenos do Guia mantêm contraste confortável", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Auditoria visual executada uma vez.");
  await page.goto(guidePath);

  const pairs = await page.evaluate(() => {
    const effectiveBackground = (element) => {
      let current = element;
      while (current) {
        const color = getComputedStyle(current).backgroundColor;
        if (color !== "transparent" && !color.endsWith(", 0)")) return color;
        current = current.parentElement;
      }
      return getComputedStyle(document.body).backgroundColor;
    };
    const colorPair = (element, backgroundElement = element.parentElement) => ({
      label: element.textContent.trim(),
      background: effectiveBackground(backgroundElement),
      foreground: getComputedStyle(element).color,
      opacity: Number(getComputedStyle(element).opacity),
    });
    const cards = [...document.querySelectorAll(".emotion-card")];
    const cues = [...document.querySelectorAll(".cue-number")];
    const lightEyebrows = [
      document.querySelector(".hero-copy .eyebrow"),
      document.querySelector(".explore .eyebrow"),
      document.querySelector(".record-intro .eyebrow"),
      document.querySelector(".care-main .eyebrow"),
    ];
    const authorCard = document.querySelector(".author-card");
    const footer = document.querySelector("main > footer");

    return [
      ...cards.flatMap((card) => [
        colorPair(card.querySelector(".card-number"), card.querySelector(".card-number")),
        colorPair(card.querySelector(".card-arrow"), card),
      ]),
      ...cues.map((cue) => colorPair(cue, cue)),
      ...lightEyebrows.map((eyebrow) => colorPair(eyebrow, eyebrow.closest("section"))),
      colorPair(authorCard.querySelector(":scope > p"), authorCard),
      colorPair(authorCard.querySelector(":scope > strong"), authorCard),
      ...[...footer.querySelectorAll("a")].map((link) => colorPair(link, footer)),
    ];
  });

  for (const pair of pairs) {
    expect(pair.opacity, `${pair.label}: texto não deve depender de transparência`).toBe(1);
    expect(
      contrastRatio(pair.background, pair.foreground),
      `${pair.label}: ${pair.foreground} sobre ${pair.background}`,
    ).toBeGreaterThanOrEqual(4.5);
  }
});

test("guia oferece atalhos acessíveis, filtros identificáveis e PDF", async ({ page }, testInfo) => {
  await page.goto(guidePath);

  const skipLink = page.getByRole("link", {
    name: "Pular para o conteúdo do Guia",
    exact: true,
  });
  await expect(skipLink).toHaveAttribute("href", "#inicio");
  if (testInfo.project.name === "desktop-chromium") await page.keyboard.press("Tab");
  else await skipLink.focus();
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator("#inicio")).toBeFocused();

  await expect(
    page.getByRole("main", { name: "Conteúdo principal do Guia de Emoções" }),
  ).toBeVisible();
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toHaveCount(0);
  await expect(page.locator("main > header")).toHaveAttribute("role", "group");
  await expect(page.locator("main > footer")).toHaveAttribute("role", "group");
  await expect(page.locator("main .author-card")).toHaveAttribute("role", "presentation");

  const filters = page.getByRole("group", { name: "O que destacar nos cartões" });
  const overview = filters.getByRole("button", { name: "Visão geral", exact: true });
  const bodySignals = filters.getByRole("button", { name: "Sinais no corpo", exact: true });
  await expect(overview).toHaveAttribute("aria-pressed", "true");
  await expect(bodySignals).toHaveAttribute("aria-pressed", "false");
  await bodySignals.click();
  await expect(overview).toHaveAttribute("aria-pressed", "false");
  await expect(bodySignals).toHaveAttribute("aria-pressed", "true");

  const pdfLink = page.getByRole("link", { name: "Baixar versão em PDF", exact: true });
  await expect(pdfLink).toHaveAttribute(
    "href",
    "/assets/downloads/Guia_Pratico_para_Reconhecer_Emocoes.pdf",
  );
  await expect(pdfLink).toHaveAttribute("download", "Guia_Pratico_para_Reconhecer_Emocoes.pdf");

  const filterSize = await bodySignals.boundingBox();
  expect(filterSize?.height).toBeGreaterThanOrEqual(44);
});

test("busca mantém foco visível e campos móveis não provocam autozoom", async ({ page }, testInfo) => {
  await page.goto(guidePath);

  const search = page.getByRole("searchbox", { name: "Buscar no guia" });
  await search.focus();
  const focus = await search.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      visible: element.matches(":focus-visible"),
      outlineStyle: style.outlineStyle,
      outlineWidth: Number.parseFloat(style.outlineWidth),
    };
  });
  expect(focus.visible).toBe(true);
  expect(focus.outlineStyle).not.toBe("none");
  expect(focus.outlineWidth).toBeGreaterThanOrEqual(3);

  if (testInfo.project.name !== "desktop-chromium") {
    const fieldSizes = await page.evaluate(() => ({
      search: Number.parseFloat(getComputedStyle(document.querySelector("#emotion-search")).fontSize),
      textarea: Number.parseFloat(
        getComputedStyle(document.querySelector("#registrar textarea")).fontSize,
      ),
    }));
    expect(fieldSizes.search).toBeGreaterThanOrEqual(16);
    expect(fieldSizes.textarea).toBeGreaterThanOrEqual(16);
  }
});

test("artefatos mantêm a correção de foco, rolagem e atualização do PWA", async () => {
  const [bundle, css, brandCss, navigationScript, serviceWorker, guideHtml] = await Promise.all([
    readFile("assets/EmotionGuideApp-BiKEL11_.js", "utf8"),
    readFile("assets/index-BBQ5DOp1.css", "utf8"),
    readFile("assets/css/guide-brand.css", "utf8"),
    readFile("assets/js/guide-navigation.js", "utf8"),
    readFile("guia-emocoes/sw.js", "utf8"),
    readFile("guia-emocoes/index.html", "utf8"),
  ]);

  expect(bundle).not.toContain("behavior:`smooth`");
  expect(bundle).toContain("behavior:`auto`");
  expect(bundle).toContain("focus({preventScroll:!0})");
  expect(bundle).toContain("updateViaCache:`none`");
  expect(bundle).toContain("MacBook e iMac");
  expect(bundle).toContain("Adicionar ao Dock");
  expect(bundle).toContain("Abrir como App da Web");
  expect(guideHtml).toContain(Buffer.from(bundle).toString("base64"));
  expect(css).toContain("html{scroll-behavior:auto");
  expect(brandCss).toContain("outline: 3px solid #6e4e16");
  expect(brandCss).toContain(".urgent-care-link");
  expect(navigationScript).toContain('immediateHelpLink.href = "/cuidados/"');
  expect(navigationScript).toContain(
    'immediateHelpLink.textContent = "Ver contatos de ajuda imediata"',
  );
  expect(serviceWorker).toContain('CACHE_NAME = "guia-emocoes-scoped-v47"');
  expect(serviceWorker).toContain(
    '"/assets/css/guide-brand.css?v=20261212-aviso-versao"',
  );
  expect(serviceWorker).toContain(
    '"/assets/js/guide-navigation.js?v=20261212-aviso-versao"',
  );
  expect(serviceWorker).toContain('"/assets/js/guide-navigation.js"');
  expect(serviceWorker).toContain(
    '"/assets/downloads/Guia_Pratico_para_Reconhecer_Emocoes.pdf"',
  );
});
