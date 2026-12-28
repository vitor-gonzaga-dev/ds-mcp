export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const e = escapeHtml;
const arr = (value) => (Array.isArray(value) ? value : []);

const categories = {
  acao: "Ação",
  formulario: "Formulário",
  feedback: "Feedback",
  navegacao: "Navegação",
  sobreposicao: "Sobreposição",
  dados: "Dados",
  grafico: "Gráfico",
  layout: "Layout",
};

const setters = {
  html: "Definido no HTML",
  app: "Definido pela aplicação",
  user: "Definido pela pessoa",
  theme: "Definido pelo tema",
  library: "Definido pela biblioteca",
};

const category = (value) => categories[value] ?? value ?? "";
const code = (value) => `<code>${e(value)}</code>`;

function paragraph(value) {
  return value ? `<p>${e(value)}</p>` : "";
}

function badge(value, kind = "") {
  return `<span class="ds-badge${kind ? ` ds-badge--${kind}` : ""}">${e(value)}</span>`;
}

function bullets(values) {
  const list = arr(values);
  if (!list.length) return "";
  return `<ul class="teste-bullets">${list.map((v) => `<li>${e(v)}</li>`).join("")}</ul>`;
}

function section(title, content) {
  if (!content) return "";
  return `<section class="teste-section"><h4 class="teste-heading">${e(title)}</h4>${content}</section>`;
}

function accordion(items) {
  const content = items
    .filter((item) => item && item.content)
    .map(
      (item) =>
        `<details class="ds-accordion__item"${item.open ? " open" : ""}><summary class="ds-accordion__summary"><span class="ds-accordion__label">${e(item.title)}${item.count !== undefined ? ` (${item.count})` : ""}</span><span class="ds-accordion__arrow" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none"><path d="M4 6.5 8 10.5 12 6.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span></summary><div class="ds-accordion__body">${item.content}</div></details>`,
    )
    .join("");
  return content ? `<div class="ds-accordion ds-accordion--boxed">${content}</div>` : "";
}

function list(items) {
  return `<ul class="ds-list ds-list--divided teste-list">${items.join("")}</ul>`;
}

function item(title, text = "", extra = "", end = "") {
  return `<li class="ds-list__item"><div class="ds-list__content"><div class="ds-list__title">${title}</div>${text ? `<div class="ds-list__text">${text}</div>` : ""}${extra}</div>${end ? `<div class="ds-list__end">${end}</div>` : ""}</li>`;
}

function action(tool, args, title, text = "", end = "", extra = "") {
  return `<li><button class="ds-list__item" type="button" data-tool="${e(tool)}" data-args="${e(JSON.stringify(args))}"><span class="ds-list__content"><span class="ds-list__title">${e(title)}</span>${text ? `<span class="ds-list__text">${e(text)}</span>` : ""}${extra}</span>${end ? `<span class="ds-list__end">${end}</span>` : ""}</button></li>`;
}

function collection(title, values, render, open = false) {
  const valuesList = arr(values);
  if (!valuesList.length) return null;
  return { title, count: valuesList.length, content: list(valuesList.map(render)), open };
}

function heading(title, description, badges = "") {
  return `<div class="teste-section"><div class="teste-row"><h3 class="teste-result-title">${e(title)}</h3>${badges}</div>${paragraph(description)}</div>`;
}

function wrap(content) {
  return `<div class="teste-result">${content}</div>`;
}

function empty(text) {
  return `<p class="teste-muted">${e(text)}</p>`;
}

function isColor(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  const v = value.trim();
  if (/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(v)) return true;
  if (/^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i.test(v)) {
    return !/[;{}<>]/.test(v);
  }
  return /^(?:transparent|currentcolor)$/i.test(v);
}

function swatch(token) {
  const value = token?.resolved ?? token?.declared;
  if (!isColor(value)) return "";
  return `<span class="teste-swatch" aria-hidden="true" data-color="${e(value)}"></span>`;
}

function tokenList(tokens) {
  return list(
    arr(tokens).map((token) => {
      const resolved = token.resolved ?? token.declared;
      const declared =
        token.declared && token.declared !== resolved
          ? `<div class="ds-list__text">Referência: ${code(token.declared)}</div>`
          : "";
      return `<li class="ds-list__item teste-token">${swatch(token)}<div class="ds-list__content"><div class="ds-list__title">${code(token.name)}</div><div class="ds-list__text">${resolved === null || resolved === undefined || resolved === "" ? "Sem valor definido" : e(resolved)}</div>${declared}</div></li>`;
    }),
  );
}

const colorNames = new Map([
  ["--ds-color-primary", "Primária"],
  ["--ds-color-primary-hover", "Primária ao passar o mouse"],
  ["--ds-color-bg", "Fundo"],
  ["--ds-color-surface", "Superfície"],
  ["--ds-color-text", "Texto"],
  ["--ds-color-text-muted", "Texto secundário"],
  ["--ds-color-border", "Borda"],
  ["--ds-color-border-strong", "Borda de controle"],
  ["--ds-color-link", "Link"],
  ["--ds-color-link-hover", "Link ao passar o mouse"],
  ["--ds-color-focus", "Foco"],
  ["--ds-button-primary-bg", "Fundo do botão"],
  ["--ds-button-primary-fg", "Texto do botão"],
  ...[1, 2, 3, 4, 5, 6].map((n) => [`--ds-chart-${n}`, `Série ${n}`]),
]);

function palette(tokens) {
  const colors = arr(tokens).filter((t) => isColor(t.resolved ?? t.declared));
  return `<ul class="teste-palette">${colors
    .map(
      (t) =>
        `<li class="teste-palette__item">${swatch(t)}<span class="teste-palette__name">${e(colorNames.get(t.name) ?? "Outra cor")}</span><code class="teste-palette__token">${e(t.name)}</code><span class="teste-muted">${e(t.resolved ?? t.declared)}</span></li>`,
    )
    .join("")}</ul>`;
}

function attribute(a) {
  const details = [];
  if (arr(a.values).length) details.push(`Valores: ${a.values.map(code).join(", ")}`);
  if (a.setBy) details.push(e(setters[a.setBy] ?? a.setBy));
  return item(
    `${code(a.name)} ${a.required ? badge("Obrigatório", "warning") : ""}`,
    e(a.description),
    details.length ? `<div class="ds-list__text">${details.join(" · ")}</div>` : "",
  );
}

function synonyms(value) {
  return [...new Set([...arr(value?.pt), ...arr(value?.en)])];
}

function tags(values) {
  return `<div class="teste-row">${values.map((v) => badge(v)).join("")}</div>`;
}

function component(p) {
  const part = arr(p.parts).find((x) => x.id === p.parte);
  const title = part ? `${p.name}: ${part.name}` : p.name;
  const description =
    p.description && p.description !== p.shortDescription
      ? `${paragraph(p.shortDescription)}${paragraph(p.description)}`
      : paragraph(p.shortDescription || p.description);
  const usage = [
    section("Quando usar", bullets(p.whenToUse)),
    section("Quando não usar", bullets(p.whenNotToUse)),
  ].join("");

  const must = arr(p.javascript?.appMustHandle);
  const app = must.length
    ? section("O que sua aplicação precisa fazer", bullets(must))
    : p.javascript
      ? section("O que sua aplicação precisa fazer", empty("Copie o HTML do exemplo para usar este componente."))
      : "";

  const names = synonyms(p.synonyms);
  const install = p.install;
  const installContent = install
    ? `<div class="teste-stack"><p>Instale a biblioteca:</p><pre class="teste-code" tabindex="0">${e(install.command)}</pre>${
        arr(install.files).length
          ? `<p>Ou carregue estes arquivos, nesta ordem:</p><ol class="teste-bullets teste-ordered">${install.files.map((f) => `<li>${code(f)}</li>`).join("")}</ol>`
          : ""
      }${arr(install.patternClasses).length ? `<p>Classes auxiliares:</p>${tags(install.patternClasses)}` : ""}</div>`
    : "";

  const variant = (v) =>
    item(v.className ? code(v.className) : e(v.id), e(v.description));

  return wrap(
    `<div class="teste-section"><div class="teste-row"><h3 class="teste-result-title">${e(title)}</h3>${p.category ? badge(category(p.category), "primary") : ""}</div>${description}</div>` +
      (usage ? `<div class="teste-two">${usage}</div>` : "") +
      app +
      accordion([
        collection("Classes", p.classes, (c) => item(code(c.name), e(c.description))),
        collection("Atributos", p.attributes, attribute),
        collection("Propriedades CSS", p.cssProperties, attribute),
        collection("Partes", p.parts, (x) =>
          action("obter_componente", { nome: x.id }, x.name, x.shortDescription),
        ),
        collection("Variantes", p.variants, variant),
        collection("Tamanhos", p.sizes, variant),
        collection("Estados", p.states, (s) => item(e(s.id), e(s.how))),
        { title: "Acessibilidade", content: paragraph(p.accessibility) },
        { title: "Instalação", content: installContent },
        {
          title: "Outros nomes e componentes relacionados",
          content:
            names.length || arr(p.related).length || arr(p.dependsOn).length
              ? `<div class="teste-stack">${section("Outros nomes", names.length ? tags(names) : "")}${section(
                  "Precisa de",
                  arr(p.dependsOn).length
                    ? list(p.dependsOn.map((id) => action("obter_componente", { nome: id }, id)))
                    : "",
                )}${section(
                  "Relacionados",
                  arr(p.related).length
                    ? list(p.related.map((id) => action("obter_componente", { nome: id }, id)))
                    : "",
                )}</div>`
              : "",
        },
      ]),
  );
}

function components(p) {
  const items = arr(p.items);
  if (!items.length) return wrap(heading("Componentes") + empty("Nenhum componente encontrado."));
  const groups = new Map();
  for (const c of items) {
    const key = c.category ?? "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(c);
  }
  const render = (c) =>
    action("obter_componente", { nome: c.id }, c.name, c.shortDescription);
  let content;
  if (items.length <= 8) {
    content = list(
      items.map((c) =>
        action(
          "obter_componente",
          { nome: c.id },
          c.name,
          c.shortDescription,
          c.category ? badge(category(c.category)) : "",
        ),
      ),
    );
  } else {
    content = accordion(
      [...groups].map(([key, group]) => ({
        title: category(key) || "Outros",
        count: group.length,
        content: list(group.map(render)),
      })),
    );
  }
  return wrap(
    heading(
      "Componentes",
      `${items.length} ${items.length === 1 ? "componente encontrado" : "componentes encontrados"}. Escolha um para ver os detalhes.`,
    ) + content,
  );
}

function suggestions(p, values = p.items) {
  const items = arr(values);
  const title = p.consulta ? `Sugestões para “${p.consulta}”` : "Sugestões";
  if (!items.length) {
    return wrap(
      heading(title) + empty("Nenhuma sugestão encontrada. Tente descrever o que você precisa com outras palavras."),
    );
  }
  return wrap(
    heading(title, "Escolha um componente para ver os detalhes.") +
      list(
        items.map((s) => {
          const confidence = Number(s.confianca);
          const percent = Number.isFinite(confidence)
            ? Math.round(Math.max(0, Math.min(1, confidence)) * 100)
            : null;
          const progress =
            percent === null
              ? ""
              : `<span class="ds-progress-group"><span class="ds-progress-header"><span class="ds-list__text">Confiança</span><span class="ds-progress-value">${percent}%</span></span><progress class="ds-progress ds-progress--sm" max="100" value="${percent}" aria-label="Confiança: ${percent}%">${percent}%</progress></span>`;
          return action(
            "obter_componente",
            { nome: s.id },
            s.name,
            s.motivo ? `Motivo: ${s.motivo}` : "",
            "",
            progress,
          );
        }),
      ),
  );
}

function themes(p) {
  const brands = arr(p.brands);
  const all = [
    ...brands.filter((b) => b.id === "ds"),
    ...brands.filter((b) => b.id !== "ds"),
    ...(p.fallback ? [p.fallback] : []),
  ];
  const cards = all
    .map((t) => {
      const tokens = arr(t.tokens);
      const main = tokens.filter((x) =>
        [
          "--ds-color-primary",
          "--ds-color-bg",
          "--ds-color-surface",
          "--ds-color-text",
          "--ds-color-link",
          "--ds-color-border",
        ].includes(x.name),
      );
      const shown = main.length ? main : tokens.slice(0, 6);
      return `<section class="ds-card"><div class="ds-card__header"><div class="teste-row"><h4 class="teste-heading">${e(t.name)}</h4>${t.approximateColors ? badge("Cores aproximadas", "warning") : ""}${t === p.fallback ? badge("Usado quando nenhuma marca é escolhida") : ""}</div></div><div class="ds-card__body teste-stack">${palette(shown)}${accordion([
        { title: "Todos os tokens", count: tokens.length, content: tokens.length ? tokenList(tokens) : "" },
      ])}</div></section>`;
    })
    .join("");
  return wrap(
    heading("Temas", "Cores e outros valores de cada marca.") +
      cards +
      accordion([
        { title: "Sobre os temas", content: bullets(p.notes) },
        {
          title: "Como aplicar um tema",
          content: p.apply ? `<pre class="teste-code" tabindex="0">${e(p.apply)}</pre>` : "",
        },
      ]),
  );
}

function foundations(p, themeNames) {
  if (Array.isArray(p.assuntos)) {
    return wrap(
      heading("Fundação", "Escolha um assunto para ver as orientações e os tokens.") +
        (p.assuntos.length
          ? list(
              p.assuntos.map((a) =>
                action("obter_fundacao", { assunto: a.id }, a.name, a.shortDescription),
              ),
            )
          : empty("Nenhum assunto encontrado.")),
    );
  }
  const groups = arr(p.tokenGroups);
  const guidelines = arr(p.guidelines);
  const theme = themeNames?.get(p.marca) ?? p.marca;
  return wrap(
    heading(p.name, p.shortDescription, theme ? badge(`Tema: ${theme}`, "primary") : "") +
      (guidelines.length
        ? guidelines.length <= 4
          ? section("Orientações", bullets(guidelines))
          : accordion([{ title: "Orientações", count: guidelines.length, content: bullets(guidelines) }])
        : "") +
      (groups.length
        ? section(
            "Tokens",
            accordion(
              groups.map((g, index) => ({
                title: g.name,
                count: arr(g.tokens).length,
                open: index === 0 && arr(g.tokens).length <= 6,
                content: `<div class="teste-stack">${paragraph(g.description)}${arr(g.tokens).length ? tokenList(g.tokens) : empty("Nenhum token neste grupo.")}</div>`,
              })),
            ),
          )
        : "") +
      accordion([
        collection("Classes", p.classes, (c) => item(code(c.name), e(c.description))),
      ]),
  );
}

function options(p) {
  const values = arr(p.opcoes);
  if (!values.length) return "";
  return list(
    values.map((o) => {
      if (typeof o === "string") {
        if (p.marca !== undefined && p.assunto === undefined) {
          return item(e(o));
        }
        return action("obter_fundacao", { assunto: o }, o);
      }
      const part = o.parte;
      return action(
        "obter_componente",
        { nome: part ?? o.id },
        part ? `${o.name} (${part})` : o.name,
        "Ver detalhes do componente",
      );
    }),
  );
}

function generic(value) {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) {
    return `<ul class="teste-bullets">${value.map((v) => `<li>${generic(v)}</li>`).join("")}</ul>`;
  }
  if (typeof value === "object") {
    return `<dl class="ds-description-list">${Object.entries(value)
      .filter(([k]) => k !== "libraryVersion" && k !== "catalogOrigin")
      .map(
        ([k, v]) =>
          `<div class="ds-description-list__row"><dt class="ds-description-list__term">${e(k)}</dt><dd class="ds-description-list__value">${generic(v)}</dd></div>`,
      )
      .join("")}</dl>`;
  }
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  return e(value);
}

export function renderView(tool, p, themeNames = new Map()) {
  if (!p || typeof p !== "object") return wrap(paragraph(p));
  if (p.fundacao) {
    return wrap(
      heading("Este assunto faz parte da fundação", "Consulte a fundação para ver as orientações e os valores.") +
        list([action("obter_fundacao", { assunto: p.assunto }, "Ver fundação", p.assunto)]),
    );
  }
  if (p.erro) {
    let content = "";
    if (arr(p.sugestoes).length) content += suggestions(p, p.sugestoes);
    if (arr(p.opcoes).length) content += section("Opções disponíveis", options(p));
    return wrap(content || empty("Confira os dados informados e tente novamente."));
  }
  if (p.ambiguo) {
    return wrap(
      heading(
        `Mais de um componente para “${p.consulta}”`,
        "Escolha qual deles você quer consultar.",
      ) + options(p),
    );
  }
  switch (tool) {
    case "obter_componente":
      return component(p);
    case "listar_componentes":
      return components(p);
    case "sugerir_componente":
      return suggestions(p);
    case "listar_temas":
      return themes(p);
    case "obter_fundacao":
      return foundations(p, themeNames);
    default:
      return wrap(generic(p));
  }
}

export function paintSwatches(root) {
  for (const element of root.querySelectorAll("[data-color]")) {
    element.style.backgroundColor = element.getAttribute("data-color");
  }
}
