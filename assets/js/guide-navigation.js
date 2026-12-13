(() => {
  "use strict";

  const PDF_PATH = "/assets/downloads/Guia_Pratico_para_Reconhecer_Emocoes.pdf";
  const PORTAL_PATH = "https://area-do-paciente.psico-mateus.workers.dev";

  // Famílias de emoções (11/12/2026). A cor de cada cartão passa a dizer a que
  // família a emoção pertence, em vez de seguir a ordem da lista. Base:
  // Shaver, Schwartz, Kirson e O'Connor (1987), hierarquia de protótipos
  // (medo, raiva, tristeza, alegria/amor, surpresa); Tracy e Robins (2004),
  // emoções autoconscientes (vergonha, culpa, orgulho) como grupo próprio.
  const EMOTION_FAMILIES = [
    ["alerta", "Alerta e ameaça", ["Ansiedade", "Medo", "Insegurança", "Surpresa"]],
    ["limite", "Raiva e limites", ["Raiva", "Frustração", "Nojo", "Ciúme", "Inveja"]],
    ["perda", "Tristeza e perda", ["Tristeza", "Decepção", "Solidão", "Rejeição", "Desânimo", "Mágoa", "Saudade"]],
    ["autoavaliacao", "Autoavaliação", ["Vergonha", "Culpa", "Orgulho"]],
    ["vinculo", "Alegria e vínculo", ["Alegria", "Alívio", "Esperança", "Amor", "Gratidão", "Empatia"]],
  ];
  const familyOfEmotion = new Map(
    EMOTION_FAMILIES.flatMap(([id, , emotions]) => emotions.map((emotion) => [emotion, id])),
  );
  const familyName = new Map(EMOTION_FAMILIES.map(([id, name]) => [id, name]));

  // Textos revisados em 11/12/2026: soavam escritos por IA ("isto, não aquilo",
  // "com mais consciência", "genuíno"). O Guia é compilado sem fonte neste
  // repositório, então a troca acontece na tela, só quando o texto antigo aparece.
  const REVISED_TEXTS = new Map([
    ["A diferença costuma aparecer no foco, não só na intensidade.", "O que muda entre elas costuma ser o foco."],
    ["Um mapa para a conversa, não uma prova.", "Um mapa para levar à conversa."],
    [
      "Este guia é um recurso de apoio, não um teste ou instrumento diagnóstico. Use as páginas como hipóteses de compreensão, não para provar o que você deveria sentir. Sinais físicos também podem ter outras causas. Conteúdo revisado em novembro de 2026.",
      "Este guia é um recurso de apoio e não serve como teste nem como instrumento diagnóstico. Leia o que encontrar aqui como hipóteses para compreender o que sente. Ele não diz o que você deveria sentir. Sinais físicos também podem ter outras causas. Conteúdo revisado em dezembro de 2026.",
    ],
    [
      "Comece pelo que está mais fácil de observar. O nome só precisa ajudar você a compreender melhor o momento e escolher o próximo passo com mais consciência.",
      "Comece pelo que está mais fácil de observar. O nome serve para ajudar você a entender o momento e decidir o próximo passo.",
    ],
    [
      "Envolve vínculo, cuidado, interesse genuíno e proximidade sem apagar a individualidade.",
      "Envolve vínculo, cuidado, interesse pelo outro e proximidade, sem apagar a individualidade de cada um.",
    ],
    ["Uma hipótese para levar à conversa, não uma conclusão definitiva.", "Uma hipótese para levar à conversa e rever com o tempo."],
    ["Não é um checklist", "Poucos sinais bastam"],
  ]);

  const reviseGuideTexts = () => {
    document.querySelectorAll("main h2, main p, main small, main strong, .emotion-modal p").forEach((element) => {
      if (element.childElementCount) return;
      const revised = REVISED_TEXTS.get(element.textContent);
      if (revised) element.textContent = revised;
    });
  };

  const markEmotionFamilies = () => {
    document.querySelectorAll(".emotion-card").forEach((card) => {
      const family = familyOfEmotion.get(card.querySelector(".card-content strong")?.textContent.trim());
      if (family && card.dataset.familia !== family) card.dataset.familia = family;
    });

    const modalAccent = document.querySelector(".emotion-modal .modal-accent");
    const modalTitle = document.getElementById("emotion-modal-title");
    const family = familyOfEmotion.get(modalTitle?.textContent.trim());
    if (modalAccent && family) {
      if (modalAccent.dataset.familia !== family) modalAccent.dataset.familia = family;
      let label = modalAccent.parentElement.querySelector(".guide-family-label");
      if (!label) {
        label = document.createElement("p");
        label.className = "guide-family-label";
        modalAccent.insertAdjacentElement("afterend", label);
      }
      const text = `Família: ${familyName.get(family).toLowerCase()}`;
      if (label.textContent !== text) label.textContent = text;
      if (label.dataset.familia !== family) label.dataset.familia = family;
    }

    // A legenda fica logo acima dos cartões, longe das bolinhas dos filtros,
    // que usam cores parecidas com outro sentido (o caminho escolhido).
    let legend = document.querySelector(".guide-families");
    if (!legend) {
      legend = document.createElement("div");
      legend.className = "guide-families";
      const title = document.createElement("p");
      title.id = "guide-families-title";
      title.textContent = "Cores por família:";
      const list = document.createElement("ul");
      list.setAttribute("aria-labelledby", title.id);
      EMOTION_FAMILIES.forEach(([id, name]) => {
        const item = document.createElement("li");
        item.dataset.familia = id;
        item.textContent = name;
        list.append(item);
      });
      legend.append(title, list);
    }
    const grid = document.querySelector("main .emotion-grid");
    if (grid && legend.nextElementSibling !== grid) grid.before(legend);
    const hidden = !grid?.querySelector(".emotion-card");
    if (legend.hidden !== hidden) legend.hidden = hidden;
  };

  const hashTarget = (hash) => {
    if (!hash || hash === "#") return document.documentElement;

    let id;
    try {
      id = decodeURIComponent(hash.slice(1));
    } catch {
      id = hash.slice(1);
    }

    return document.getElementById(id);
  };

  const scrollToHash = (hash) => {
    if (!hash || hash === "#") {
      window.scrollTo({ top: 0, behavior: "auto" });
      return true;
    }

    const target = hashTarget(hash);
    if (!target) return false;
    target.scrollIntoView({ behavior: "auto", block: "start" });
    return true;
  };

  const dialogSelector = '[role="dialog"][aria-modal="true"]';
  const focusableSelector = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(",");
  let activeDialog = null;
  let dialogTrigger = null;
  let semanticsReady = false;
  let navigationGeometryReady = false;
  let pendingExplorationNavigation = null;
  let explorationNavigationTimer = null;
  const dialogBackgroundState = new Map();
  const dialogFallbackFocusState = new Map();

  const explorationView = () => {
    const heading = document.querySelector(".question-copy h3, .record-summary h3");
    if (!heading) return null;
    return {
      heading,
      token: `${heading.closest(".record-summary") ? "summary" : "question"}:${heading.textContent}`,
    };
  };

  const requestExplorationNavigation = (kind) => {
    if (explorationNavigationTimer !== null) {
      window.clearTimeout(explorationNavigationTimer);
      explorationNavigationTimer = null;
    }
    pendingExplorationNavigation = { kind, token: explorationView()?.token };
  };

  const focusPendingExplorationNavigation = () => {
    const request = pendingExplorationNavigation;
    const view = explorationView();
    if (!request || !view || document.querySelector(dialogSelector)) return;
    if (request.kind !== "emotion" && request.token === view.token) return;
    pendingExplorationNavigation = null;

    view.heading.focus({ preventScroll: true });
    const scrollToQuestion = () => {
      if (!view.heading.isConnected || explorationView()?.token !== view.token) return;
      // Não interrompe quem já passou a digitar ou escolher uma opção.
      if (document.activeElement !== view.heading) return;
      view.heading.closest(".record-card")?.scrollIntoView({ behavior: "auto", block: "start" });
    };
    if (request.kind !== "emotion") {
      scrollToQuestion();
      return;
    }

    // A aplicação atual conclui o salto do modal após 80 ms.
    // Só a rolagem desse caminho espera; o foco já segue para a nova pergunta.
    explorationNavigationTimer = window.setTimeout(() => {
      explorationNavigationTimer = null;
      scrollToQuestion();
    }, 110);
  };

  const ensureNavigationGeometry = (header) => {
    const navigation = document.querySelector(".guide-mobile-nav");
    if (navigationGeometryReady || !header || !navigation) return;
    navigationGeometryReady = true;

    const measure = () => {
      document.documentElement.style.setProperty("--guide-header-height", `${header.offsetHeight}px`);
      document.documentElement.style.setProperty("--guide-nav-height", `${navigation.offsetHeight}px`);
    };

    measure();
    if (typeof ResizeObserver === "function") {
      const observer = new ResizeObserver(measure);
      observer.observe(header);
      observer.observe(navigation);
    } else {
      window.addEventListener("resize", measure, { passive: true });
    }
  };

  const ensureMobileSectionNavigation = (header) => {
    if (!header || document.querySelector(".guide-mobile-nav")) return;

    const navigation = document.createElement("nav");
    navigation.className = "guide-mobile-nav";
    navigation.setAttribute("aria-label", "Atalhos do Guia");

    [
      ["#explorar", "Explorar"],
      ["#registrar", "Exploração guiada"],
      ["#comparar", "Comparar"],
      ["#cuidados", "Cuidados"],
    ].forEach(([href, label]) => {
      const link = document.createElement("a");
      link.href = href;
      link.textContent = label;
      navigation.append(link);
    });

    header.insertAdjacentElement("afterend", navigation);
  };

  const dialogFocusable = (dialog) =>
    Array.from(dialog.querySelectorAll(focusableSelector)).filter(
      (element) => element.tabIndex >= 0 &&
        !element.closest('[inert], [hidden], [aria-hidden="true"]') &&
        element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden",
    );

  const restoreDialogBackground = () => {
    dialogBackgroundState.forEach((state, element) => {
      if (state.inert === null) element.removeAttribute("inert");
      else element.setAttribute("inert", state.inert);
      if (state.ariaHidden === null) element.removeAttribute("aria-hidden");
      else element.setAttribute("aria-hidden", state.ariaHidden);
    });
    dialogBackgroundState.clear();
    dialogFallbackFocusState.forEach((tabindex, element) => {
      if (tabindex === null) element.removeAttribute("tabindex");
      else element.setAttribute("tabindex", tabindex);
    });
    dialogFallbackFocusState.clear();
  };

  const isolateDialogBackground = (dialog) => {
    // Isola os irmãos em cada nível, nunca um ancestral que contenha o diálogo.
    // A posição do modal pode mudar sem esconder seu próprio conteúdo.
    let branch = dialog;
    while (branch.parentElement && branch !== document.body) {
      Array.from(branch.parentElement.children).forEach((element) => {
        if (element === branch) return;
        if (!dialogBackgroundState.has(element)) {
          dialogBackgroundState.set(element, {
            inert: element.getAttribute("inert"),
            ariaHidden: element.getAttribute("aria-hidden"),
          });
        }
        const supportsInert = "inert" in element;
        element.setAttribute("inert", "");
        element.setAttribute("aria-hidden", "true");
        if (supportsInert) return;

        [
          ...(element.matches(focusableSelector) ? [element] : []),
          ...element.querySelectorAll(focusableSelector),
        ].forEach((focusable) => {
          if (dialogFallbackFocusState.has(focusable)) return;
          dialogFallbackFocusState.set(focusable, focusable.getAttribute("tabindex"));
          focusable.setAttribute("tabindex", "-1");
        });
      });
      branch = branch.parentElement;
    }
  };

  // Comparar começa com poucos cartões (4 no celular, 6 no computador); os demais abrem com um toque.
  // O CSS só esconde cartões quando este botão existe (data-recolhida).
  const ensureComparisonToggle = () => {
    const grid = document.querySelector("main .comparison-grid");
    if (!grid || grid.parentElement?.querySelector(".comparison-more")) return;

    const total = grid.querySelectorAll(".comparison-card").length;
    if (total <= 6) return;

    if (!grid.id) grid.id = "comparacoes-lista";
    grid.setAttribute("data-recolhida", "");

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "comparison-more";
    toggle.setAttribute("aria-controls", grid.id);

    const update = (open) => {
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open
        ? "Mostrar menos comparações"
        : `Ver todas as ${total} comparações`;
    };

    toggle.addEventListener("click", () => {
      const open = grid.hasAttribute("data-recolhida");
      if (open) grid.removeAttribute("data-recolhida");
      else grid.setAttribute("data-recolhida", "");
      update(open);
    });

    update(false);
    grid.after(toggle);
  };

  const createImmediateHelpLink = () => {
    const link = document.createElement("a");
    link.className = "guide-help-link";
    link.href = "/cuidados/";
    link.textContent = "Ver contatos de ajuda imediata";
    return link;
  };

  const enhanceGuideSemantics = () => {
    const main = document.querySelector("main");
    const header = document.querySelector("main > header");
    const footer = document.querySelector("main > footer");
    const authorCard = document.querySelector("main .author-card");
    const urgentCare = document.querySelector("main .urgent-care");
    const target = document.getElementById("inicio");
    const guidedExploration = document.getElementById("registrar");

    ensureMobileSectionNavigation(header);
    ensureNavigationGeometry(header);
    ensureComparisonToggle();
    reviseGuideTexts();
    markEmotionFamilies();

    if (main) {
      main.setAttribute("aria-label", "Conteúdo principal do Guia de Emoções");
    }
    // O build atual mantém cabeçalho, autoria e rodapé dentro do <main>.
    // O papel explícito evita criar landmarks aninhados sem retirar conteúdo.
    if (header) header.setAttribute("role", "group");
    if (footer) footer.setAttribute("role", "group");
    if (authorCard) authorCard.setAttribute("role", "presentation");

    if (urgentCare && !urgentCare.querySelector(".urgent-care-link")) {
      const immediateHelpLink = document.createElement("a");
      immediateHelpLink.className = "urgent-care-link";
      immediateHelpLink.href = "/cuidados/";
      immediateHelpLink.textContent = "Ver contatos de ajuda imediata";
      urgentCare.append(immediateHelpLink);
    }

    // Ajuda imediata a um toque onde ela mais faz falta: em "Quando merece
    // atenção" de cada emoção e no começo da exploração guiada.
    const attentionSection = Array.from(
      document.querySelectorAll(".emotion-modal .detail-alerts section"),
    ).find((section) => section.querySelector("h3")?.textContent.trim() === "Quando merece atenção");
    if (attentionSection && !attentionSection.querySelector(".guide-help-link")) {
      attentionSection.append(createImmediateHelpLink());
    }
    const localSaveNote = document.querySelector(".record-intro .local-save-note");
    if (localSaveNote && !document.querySelector(".guide-record-help")) {
      const urgentLine = document.createElement("p");
      urgentLine.className = "guide-record-help";
      urgentLine.append("Se for urgente: ", createImmediateHelpLink());
      localSaveNote.insertAdjacentElement("afterend", urgentLine);
    }
    document
      .querySelectorAll(".record-progress[aria-label]")
      .forEach((progress) => progress.setAttribute("role", "group"));

    const questionHeading = document.querySelector(".question-copy h3");
    if (questionHeading) questionHeading.tabIndex = -1;
    const questionHelp = document.querySelector(".question-copy p");
    if (questionHelp) {
      questionHelp.id = "guide-step-instructions";
      document.querySelector(".question-panel textarea")?.setAttribute("aria-describedby", questionHelp.id);
      document.querySelector(".emotion-pills")?.setAttribute("aria-describedby", questionHelp.id);
    }
    document.querySelector(".emotion-pills")?.setAttribute("role", "group");
    const summaryHeading = document.querySelector(".record-summary h3");
    if (summaryHeading) summaryHeading.tabIndex = -1;

    const finalStepAction = document.querySelector(".record-actions button:last-child");
    if (finalStepAction?.textContent === "Ver meu registro") {
      finalStepAction.textContent = "Ver resumo";
    }
    const progressTitle = document.querySelector(".record-progress strong");
    if (summaryHeading && progressTitle?.textContent === "Seu registro") {
      progressTitle.textContent = "Resumo da exploração";
    }

    document
      .querySelectorAll(".modal-backdrop > .emotion-modal, .modal-backdrop > .install-modal")
      .forEach((modal) => {
        const backdrop = modal.parentElement;
        if (!backdrop) return;
        const labelledBy = modal.getAttribute("aria-labelledby");
        backdrop.setAttribute("role", "dialog");
        backdrop.setAttribute("aria-modal", "true");
        if (labelledBy) backdrop.setAttribute("aria-labelledby", labelledBy);
        modal.removeAttribute("role");
        modal.removeAttribute("aria-modal");
        modal.removeAttribute("aria-labelledby");
      });
    if (target) target.setAttribute("tabindex", "-1");

    const guidedExplorationLink = header?.querySelector('nav a[href="#registrar"]');
    if (guidedExplorationLink && guidedExplorationLink.textContent !== "Exploração guiada") {
      guidedExplorationLink.textContent = "Exploração guiada";
    }

    const guidedExplorationEyebrow = guidedExploration?.querySelector(".eyebrow");
    if (guidedExplorationEyebrow && guidedExplorationEyebrow.textContent !== "EXPLORAÇÃO GUIADA") {
      guidedExplorationEyebrow.textContent = "EXPLORAÇÃO GUIADA";
    }

    const privacyCopy = document.querySelector(".privacy-note p");
    if (privacyCopy?.textContent.includes("O que você escreve no registro")) {
      Array.from(privacyCopy.childNodes).forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          node.textContent = node.textContent.replace(
            "O que você escreve no registro",
            "O que você escreve nesta exploração",
          );
        }
      });
    }

    if (!document.querySelector(".guide-skip-link")) {
      const skipLink = document.createElement("a");
      skipLink.className = "guide-skip-link";
      skipLink.href = "#inicio";
      skipLink.textContent = "Pular para o conteúdo do Guia";
      document.body.prepend(skipLink);
    }

    const cueTabs = document.querySelector(".cue-tabs");
    if (cueTabs) {
      cueTabs.setAttribute("role", "group");
      if (!cueTabs.parentElement.querySelector(".guide-filter-label")) {
        const label = document.createElement("p");
        label.className = "guide-filter-label";
        label.textContent = "O que você quer ver nos cartões?";
        cueTabs.insertAdjacentElement("beforebegin", label);
      }
      cueTabs.querySelectorAll("button").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.classList.contains("active")));
      });
    }

    const searchPanel = document.querySelector(".search-panel");
    if (searchPanel && !searchPanel.querySelector(".guide-explore-tip")) {
      const tip = document.createElement("p");
      tip.className = "guide-explore-tip";
      tip.textContent = "Selecione uma emoção abaixo para ver os detalhes.";
      searchPanel.append(tip);
    }
    const exploreTip = searchPanel?.querySelector(".guide-explore-tip");
    if (exploreTip) exploreTip.hidden = !document.querySelector(".emotion-card");

    const exploreHeading = document.querySelector(".explore .section-heading h2");
    if (exploreHeading?.textContent === "Use o nome ou um sinal como ponto de partida.") {
      exploreHeading.textContent = "Explore as emoções";
    }
    const searchHelp = document.querySelector(".explore .section-heading > p");
    if (searchHelp?.textContent === "Busque por algo concreto, como “aperto no peito”, “fugir”, “chorar” ou “comparação”.") {
      searchHelp.textContent = "Busque uma emoção ou um sinal: “aperto no peito”, “fugir”, “chorar” ou “comparação”.";
    }

    const localSave = document.querySelector(".local-save-note > div");
    if (localSave && !localSave.querySelector(".guide-optional-note")) {
      const optionalNote = document.createElement("small");
      optionalNote.className = "guide-optional-note";
      optionalNote.textContent = "Você pode deixar perguntas em branco.";
      localSave.append(optionalNote);
    }

    // Distingue a exploração local do histórico na Área do paciente.
    document.querySelectorAll(".emotion-modal .modal-actions button").forEach((button) => {
      if (button.textContent === "Usar no meu registro") {
        button.textContent = "Usar na exploração guiada";
      }
    });

    const footerLinks = document.querySelector("main > footer .footer-links");
    if (footerLinks && !footerLinks.querySelector(`a[href="${PDF_PATH}"]`)) {
      const pdfLink = document.createElement("a");
      pdfLink.href = PDF_PATH;
      pdfLink.download = "Guia_Pratico_para_Reconhecer_Emocoes.pdf";
      pdfLink.textContent = "Baixar versão em PDF";
      footerLinks.append(pdfLink);
    }

    if (footerLinks && !footerLinks.querySelector('a[href="/privacidade/"]')) {
      const privacyLink = document.createElement("a");
      privacyLink.href = "/privacidade/";
      privacyLink.textContent = "Privacidade";
      footerLinks.append(privacyLink);
    }

    const heroActions = document.querySelector(".hero-actions");
    const professionalSiteLink = heroActions?.querySelector('a[href="/"]');
    if (professionalSiteLink && !professionalSiteLink.classList.contains("guide-professional-link")) {
      professionalSiteLink.classList.remove("button-quiet");
      professionalSiteLink.classList.add("button-secondary", "guide-professional-link");
      professionalSiteLink.textContent = "Site profissional";
    }

    const heroPortalLink = heroActions?.querySelector(`a[href="${PORTAL_PATH}"]`);
    if (heroActions) {
      const portalLink = heroPortalLink || document.createElement("a");
      if (
        !portalLink.classList.contains("button") ||
        !portalLink.classList.contains("button-secondary") ||
        !portalLink.classList.contains("guide-portal-link") ||
        portalLink.classList.contains("button-quiet")
      ) {
        portalLink.classList.add("button", "button-secondary", "guide-portal-link");
        portalLink.classList.remove("button-quiet");
      }
      portalLink.href = PORTAL_PATH;
      if (portalLink.textContent !== "Área do paciente") {
        portalLink.textContent = "Área do paciente";
      }
      portalLink.setAttribute(
        "aria-label",
        "Acessar a Área do paciente, espaço exclusivo para pacientes atuais",
      );
      if (!heroPortalLink) {
        heroActions.insertBefore(portalLink, professionalSiteLink || null);
      }
    }

    const footerPortalLink = footerLinks?.querySelector(`a[href="${PORTAL_PATH}"]`);
    if (footerLinks) {
      const portalLink = footerPortalLink || document.createElement("a");
      portalLink.href = PORTAL_PATH;
      if (portalLink.textContent !== "Acessar a Área do paciente") {
        portalLink.textContent = "Acessar a Área do paciente";
      }
      portalLink.setAttribute(
        "aria-label",
        "Acessar a Área do paciente, espaço exclusivo para pacientes atuais",
      );
      if (!footerPortalLink) footerLinks.append(portalLink);
    }
  };

  document.addEventListener(
    "click",
    (event) => {
      const possibleDialogTrigger = event.target.closest(
        ".emotion-card, .install-button",
      );
      if (possibleDialogTrigger) dialogTrigger = possibleDialogTrigger;

      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const resetButton = event.target.closest(".summary-actions .button-danger");
      if (resetButton) {
        if (!window.confirm("Apagar o rascunho deste aparelho e começar outro? Esta ação não pode ser desfeita.")) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        requestExplorationNavigation("reset");
      } else if (event.target.closest(".record-actions button:not([disabled])")) {
        requestExplorationNavigation("step");
      } else if (event.target.closest(".emotion-modal .modal-actions .button-primary")) {
        requestExplorationNavigation("emotion");
      }

      const link = event.target.closest('a[href^="#"]');
      if (!link) return;

      const hash = link.getAttribute("href");
      if (!scrollToHash(hash)) return;

      event.preventDefault();
      event.stopPropagation();
      window.history.pushState(null, "", hash);

      if (link.classList.contains("guide-skip-link")) {
        const target = hashTarget(hash);
        window.requestAnimationFrame(() => target?.focus({ preventScroll: true }));
      }
    },
    true,
  );

  // Ao tocar num item de "O que chamou sua atenção?", o app liga o filtro e põe
  // o cursor na busca; no celular isso abre o teclado por cima do resultado.
  // Aqui o cursor não vai para a busca: a tela para no filtro, com o foco na
  // opção escolhida (que já aparece marcada).
  document.addEventListener(
    "click",
    (event) => {
      if (!event.target.closest?.(".cue-grid button")) return;
      const search = document.querySelector("#emotion-search");
      if (search) {
        search.focus = () => {};
        window.setTimeout(() => {
          delete search.focus;
        }, 0);
      }
      window.setTimeout(() => {
        const active = document.querySelector(".cue-tabs button.active");
        const label =
          document.querySelector(".guide-filter-label") || document.querySelector(".cue-tabs");
        if (!active || !label) return;
        const stickyBottom = Array.from(document.querySelectorAll(".site-header, .guide-mobile-nav"))
          .filter((element) => element.getClientRects().length && getComputedStyle(element).position === "sticky")
          .reduce((bottom, element) => Math.max(bottom, element.getBoundingClientRect().bottom), 0);
        window.scrollTo({
          top: label.getBoundingClientRect().top + window.scrollY - stickyBottom - 16,
          behavior: "auto",
        });
        active.focus({ preventScroll: true });
      }, 0);
    },
    true,
  );

  window.addEventListener("popstate", () => {
    scrollToHash(window.location.hash);
  });

  document.addEventListener(
    "focusin",
    (event) => {
      if (!activeDialog || activeDialog.contains(event.target)) return;
      (dialogFocusable(activeDialog)[0] || activeDialog).focus({ preventScroll: true });
    },
    true,
  );

  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Tab" || !activeDialog) return;

      const focusable = dialogFocusable(activeDialog);
      if (!focusable.length) {
        event.preventDefault();
        activeDialog.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!activeDialog.contains(document.activeElement)) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    },
    true,
  );

  const dialogObserver = new MutationObserver(() => {
    if (semanticsReady) enhanceGuideSemantics();
    const dialog = document.querySelector(dialogSelector);

    if (dialog && dialog !== activeDialog) {
      restoreDialogBackground();
      if (!dialogTrigger) dialogTrigger = document.activeElement;
      activeDialog = dialog;
      if (!activeDialog.hasAttribute("tabindex")) activeDialog.tabIndex = -1;
      const first = dialogFocusable(activeDialog)[0] || activeDialog;
      // Retira o foco do fundo antes de ocultá-lo das tecnologias assistivas.
      first.focus({ preventScroll: true });
      isolateDialogBackground(activeDialog);
      return;
    }

    if (!dialog && activeDialog) {
      activeDialog = null;
      restoreDialogBackground();
      const trigger = dialogTrigger;
      dialogTrigger = null;
      if (pendingExplorationNavigation?.kind !== "emotion") {
        window.requestAnimationFrame(() => {
          if (trigger?.isConnected) trigger.focus({ preventScroll: true });
        });
      }
    }
    if (dialog && activeDialog) isolateDialogBackground(activeDialog);
    focusPendingExplorationNavigation();
  });

  dialogObserver.observe(document.body, {
    attributes: true,
    attributeFilter: ["class"],
    childList: true,
    subtree: true,
  });

  const startSemanticEnhancements = () => {
    if (semanticsReady) return;
    semanticsReady = true;
    enhanceGuideSemantics();
    window.setTimeout(enhanceGuideSemantics, 150);
  };

  const waitForHydration = (startedAt = performance.now()) => {
    const hydratedAt = Number(window.__VINEXT_HYDRATED_AT || 0);
    if (
      (hydratedAt > 0 && performance.now() - hydratedAt >= 250) ||
      performance.now() - startedAt >= 5_000
    ) {
      startSemanticEnhancements();
      return;
    }
    window.requestAnimationFrame(() => waitForHydration(startedAt));
  };

  // Aviso de versão nova (12/12/2026). Quem abre o Guia já recebe a versão
  // nova, mas uma janela que ficou aberta no celular (ou o app instalado)
  // continua na antiga. Quando o service worker de uma publicação nova assume
  // esta página, aparece uma linha discreta para atualizar. Na primeira visita
  // não aparece nada. O rascunho fica salvo no aparelho a cada mudança e
  // continua lá depois de atualizar.
  const setupUpdateNotice = () => {
    const container = navigator.serviceWorker;
    if (!container) return;
    let hadController = Boolean(container.controller);

    const showUpdateNotice = () => {
      if (document.querySelector(".guide-update-notice")) return;
      const notice = document.createElement("div");
      notice.className = "guide-update-notice";
      notice.setAttribute("role", "status");
      document.body.append(notice);

      const message = document.createElement("span");
      message.className = "guide-update-message";
      message.textContent = "Há uma versão nova do Guia.";
      const update = document.createElement("button");
      update.type = "button";
      update.className = "guide-update-button";
      update.textContent = "Atualizar";
      update.addEventListener("click", () => window.location.reload());
      const close = document.createElement("button");
      close.type = "button";
      close.className = "guide-update-close";
      close.setAttribute("aria-label", "Fechar aviso de versão nova");
      close.textContent = "×";
      close.addEventListener("click", () => notice.remove());
      // O texto entra depois da região de aviso já existir, para o leitor de
      // tela anunciar.
      window.requestAnimationFrame(() => notice.append(message, update, close));
    };

    container.addEventListener("controllerchange", () => {
      if (hadController) showUpdateNotice();
      hadController = true;
    });

    // Ao voltar para o Guia (outra aba, outro app, tela desbloqueada), pede ao
    // navegador para procurar uma publicação nova.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      container
        .getRegistration("/guia-emocoes/")
        .then((registration) => registration?.update())
        .catch(() => undefined);
    });
  };

  setupUpdateNotice();

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      () => waitForHydration(),
      { once: true },
    );
  } else {
    waitForHydration();
  }
})();
