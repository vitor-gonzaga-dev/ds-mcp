import assert from "node:assert/strict";
import {
  cpSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import vm from "node:vm";
import { resolveLibraryRoot } from "../src/catalog.js";
import { bundleLibraryCss } from "../teste/css.js";
import { repoRoot, tempHostDir } from "./helpers.js";

const publicDir = join(repoRoot, "teste", "public");
const fixture = join(repoRoot, "tests", "fixtures", "library-piloto");

async function views(): Promise<any> {
  return import(pathToFileURL(join(publicDir, "views.js")).href);
}

function withCssFixture(run: (root: string) => void) {
  const root = tempHostDir();
  try {
    cpSync(fixture, root, { recursive: true });
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

describe("CSS completo da biblioteca", () => {
  it("resolve importações aninhadas na ordem e ignora comentários", () => {
    withCssFixture((root) => {
      writeFileSync(
        join(root, "ds.css"),
        '/* @import "ignorado.css"; */\n@import "./src/a.css";\n@import url(./src/components/button.css);',
      );
      writeFileSync(
        join(root, "src", "a.css"),
        '@import "../src/themes/ds.css" screen;\n.a::after { content: "@import texto"; }',
      );
      const css = bundleLibraryCss(root);
      assert.match(css, /@media screen/);
      assert.ok(css.indexOf('[data-brand="ds"]') < css.indexOf(".ds-button"));
      assert.ok(css.includes('content: "@import texto"'));
    });
  });

  it("recusa arquivos fora da biblioteca, links externos e ciclos", () => {
    const outside = tempHostDir();
    try {
      writeFileSync(join(outside, "externo.css"), ".externo {}");
      withCssFixture((root) => {
        for (const target of [
          "https://example.com/a.css",
          join(outside, "externo.css"),
          "../externo.css",
          "./package.json",
        ]) {
          writeFileSync(join(root, "ds.css"), `@import "${target}";`);
          assert.throws(() => bundleLibraryCss(root), target);
        }

        symlinkSync(join(outside, "externo.css"), join(root, "src", "link.css"));
        writeFileSync(join(root, "ds.css"), '@import "./src/link.css";');
        assert.throws(() => bundleLibraryCss(root), /fora da biblioteca/);

        writeFileSync(join(root, "ds.css"), '@import "./src/a.css";');
        writeFileSync(join(root, "src", "a.css"), '@import "../ds.css";');
        assert.throws(() => bundleLibraryCss(root), /circular/);

        mkdirSync(join(root, "src", "vazio"));
        writeFileSync(join(root, "ds.css"), ".a { background: url(https://example.com/a.png); }");
        assert.throws(() => bundleLibraryCss(root), /fora da biblioteca/);
      });
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});

describe("respostas legíveis", () => {
  it("mostra cada ferramenta em seu próprio formato e escapa o conteúdo", async () => {
    const { renderView } = await views();

    const component = renderView("obter_componente", {
      name: "Botão",
      shortDescription: "Dispara uma ação.",
      category: "acao",
      whenToUse: ["Para salvar."],
      whenNotToUse: ["Para navegar."],
      classes: [{ name: "ds-button", description: "<script>alert(1)</script>" }],
      attributes: [{ name: "disabled", values: ["presença"], required: false, setBy: "html" }],
      javascript: { appMustHandle: ["ação do clique"] },
    });
    for (const text of [
      "Botão",
      "Dispara uma ação.",
      "Quando usar",
      "Quando não usar",
      "ds-button",
      "disabled",
      "O que sua aplicação precisa fazer",
      "ds-accordion",
    ]) {
      assert.ok(component.includes(text), text);
    }
    assert.equal(component.includes("<script>"), false);

    const items = Array.from({ length: 12 }, (_, i) => ({
      id: `item-${i}`,
      name: `Item ${i}`,
      shortDescription: "Descrição",
      category: "acao",
    }));
    assert.match(renderView("listar_componentes", { items }), /ds-accordion/);
    assert.match(renderView("listar_componentes", { items: items.slice(0, 2) }), /Item 1/);

    const suggestion = renderView("sugerir_componente", {
      consulta: "botaum",
      items: [{ id: "button", name: "Botão", motivo: "parecido com botão", confianca: 0.83 }],
    });
    assert.match(suggestion, /83%/);
    assert.match(suggestion, /parecido com botão/);

    const tokens = [
      { name: "--ds-color-primary", declared: "var(--ds-color-base)", resolved: "#123456" },
    ];
    const themes = renderView("listar_temas", {
      brands: [{ id: "x", name: "Marca X", tokens }],
      fallback: { id: "fallback", name: "Padrão", tokens: [] },
      notes: [],
    });
    assert.match(themes, /Marca X/);
    assert.match(themes, /data-color="#123456"/);

    const foundation = renderView(
      "obter_fundacao",
      {
        name: "Cores",
        marca: "x",
        guidelines: ["Use as cores do tema."],
        tokenGroups: [{ name: "Principais", tokens }],
      },
      new Map([["x", "Marca X"]]),
    );
    assert.match(foundation, /Tema: Marca X/);
    assert.match(foundation, /data-color="#123456"/);
    assert.match(foundation, /--ds-color-primary/);
  });

  it("traduz as amostras dos temas e mostra os tokens em uma grade completa", async () => {
    const { renderView } = await views();
    const names = ["primary", "bg", "surface", "text", "link", "border"];
    const tokens = names.map((name) => ({ name: `--ds-color-${name}`, resolved: "#123456" }));
    const html = renderView("listar_temas", {
      brands: [{ id: "x", name: "Marca X", tokens }],
    });
    const palette = html.match(/<ul class="teste-palette">([\s\S]*?)<\/ul>/)?.[1] ?? "";
    const labels = ["Primária", "Fundo", "Superfície", "Texto", "Link", "Borda"];
    names.forEach((name, index) => {
      assert.ok(
        palette.includes(
          `<span class="teste-palette__name">${labels[index]}</span><code class="teste-palette__token">--ds-color-${name}</code>`,
        ),
        name,
      );
    });

    const unknown = renderView("listar_temas", {
      brands: [
        {
          id: "x",
          name: "Marca X",
          tokens: [{ name: "<nova-cor>", resolved: "#123456" }],
        },
      ],
    });
    assert.ok(unknown.includes("&lt;nova-cor&gt;"));
    assert.equal(unknown.includes("<nova-cor>"), false);

    const css = readFileSync(join(publicDir, "layout.css"), "utf8");
    assert.match(css, /\.teste-palette\s*\{[^}]*grid-template-columns:\s*repeat\(3,/);
    assert.match(
      css,
      /@media \(min-width: 56rem\)\s*\{\s*\.teste-palette\s*\{[^}]*grid-template-columns:\s*repeat\(6,/,
    );
  });

  it("delimita a prévia e mantém a altura padrão menor", () => {
    const css = readFileSync(join(publicDir, "layout.css"), "utf8");
    const base = css.match(/\.teste-frame\s*\{([^}]*)\}/)?.[1] ?? "";
    const height = Number(base.match(/(?:^|\s)height:\s*([\d.]+)rem/)?.[1]);
    assert.ok(height > 0 && height < 16);
    assert.match(base, /border:\s*1px solid var\(--ds-color-border\)/);
    for (const size of ["media", "ampla", "grande"]) {
      const rule = css.match(
        new RegExp(`\\.teste-frame\\[data-tamanho="${size}"\\]\\s*\\{([^}]*)\\}`),
      )?.[1];
      assert.ok(rule, size);
      assert.ok(Number(rule.match(/height:\s*([\d.]+)rem/)?.[1]) > height, size);
    }
    const html = readFileSync(join(publicDir, "index.html"), "utf8");
    assert.match(html, /<iframe[^>]*id="preview-frame"[^>]*sandbox=""/);
  });

  it("usa somente classes existentes na biblioteca", () => {
    const library = resolveLibraryRoot().root;
    const css =
      readdirSync(join(library, "src", "components"))
        .filter((f) => f.endsWith(".css"))
        .map((f) => readFileSync(join(library, "src", "components", f), "utf8"))
        .join("\n") +
      readdirSync(join(library, "src", "patterns"))
        .map((f) => readFileSync(join(library, "src", "patterns", f), "utf8"))
        .join("\n");
    const defined = new Set([...css.matchAll(/\.(ds-[a-zA-Z0-9_-]+)/g)].map((m) => m[1]));
    for (const file of ["index.html", "app.js", "views.js"]) {
      const text = readFileSync(join(publicDir, file), "utf8");
      for (const match of text.matchAll(/class(?:Name)?\s*=\s*["']([^"']*)["']/g)) {
        for (const name of (match[1] ?? "").split(/\s+/)) {
          if (!name.startsWith("ds-") || name.includes("${")) continue;
          assert.ok(defined.has(name), `${file}: ${name}`);
        }
      }
    }
  });
});

class FakeElement {
  id = "";
  tagName = "";
  hidden = false;
  disabled = false;
  checked = false;
  tabIndex = 0;
  scrollTop = 0;
  name = "";
  type = "";
  className = "";
  srcdoc = "";
  textContent = "";
  style: Record<string, string> = {};
  children: FakeElement[] = [];
  attributes = new Map<string, string>();
  listeners = new Map<string, Array<(event: any) => void>>();
  private html = "";
  private selected = "";

  get value(): string {
    return this.selected;
  }
  set value(value: string) {
    this.selected = value;
  }

  get innerHTML(): string {
    return this.html;
  }
  set innerHTML(value: string) {
    this.html = value;
    this.children = [];
    if (this.tagName === "select") {
      const first = value.match(/<option value="([^"]*)"/);
      this.selected = first?.[1] ?? "";
    }
  }

  append(...items: FakeElement[]) {
    this.children.push(...items);
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value));
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
    if (name === "srcdoc") this.srcdoc = "";
  }
  addEventListener(name: string, listener: (event: any) => void) {
    const list = this.listeners.get(name) ?? [];
    list.push(listener);
    this.listeners.set(name, list);
  }
  async dispatch(name: string, extra: Record<string, unknown> = {}) {
    for (const listener of this.listeners.get(name) ?? []) {
      await listener({ target: this, preventDefault() {}, ...extra });
    }
  }
  querySelectorAll(selector: string): FakeElement[] {
    if (selector === "input, select") {
      return this.children.flatMap((child) =>
        child.children.filter((item) => item.tagName === "input" || item.tagName === "select"),
      );
    }
    return [];
  }
  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  contains() {
    return false;
  }
  closest(): FakeElement | null {
    return null;
  }
  focus() {}
  scrollIntoView() {}
  hidePopover() {}
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

describe("página da aplicação de teste", () => {
  it("embute o CSS uma vez, carrega as marcas e reage à queda do MCP", async () => {
    const html = readFileSync(join(publicDir, "index.html"), "utf8");
    const elements = new Map<string, FakeElement>();
    for (const match of html.matchAll(/<([a-z0-9]+)\b[^>]*\bid="([^"]+)"[^>]*>/g)) {
      const element = new FakeElement();
      element.tagName = match[1]!;
      element.id = match[2]!;
      const controls = match[0].match(/aria-controls="([^"]+)"/);
      if (controls) element.setAttribute("aria-controls", controls[1]!);
      elements.set(element.id, element);
    }
    const get = (id: string) => {
      const element = elements.get(id);
      assert.ok(element, id);
      return element;
    };

    let connected = false;
    let warning: string | null = null;
    let cssRequests = 0;
    let poll: (() => void) | undefined;
    const calls: string[] = [];
    const tools = ["obter_componente", "listar_temas", "obter_fundacao"].map((name) => ({
      name,
      description: "Descrição.",
      inputSchema: {
        properties: name === "obter_componente" ? { nome: { type: "string" } } : {},
      },
    }));

    const toolList = get("ferramentas-lista");
    let toolButtons: FakeElement[] = [];
    let renderedTools = "";
    toolList.querySelectorAll = (selector: string) => {
      if (selector !== "[data-escolher]") return [];
      if (renderedTools !== toolList.innerHTML) {
        renderedTools = toolList.innerHTML;
        toolButtons = [...renderedTools.matchAll(/<button\b([^>]*)>/g)].map((match) => {
          const button = new FakeElement();
          button.tagName = "button";
          for (const attr of match[1]!.matchAll(/([\w-]+)="([^"]*)"/g)) {
            button.setAttribute(attr[1]!, attr[2]!);
          }
          button.closest = () => button;
          button.focus = () => {
            document.activeElement = button as any;
          };
          return button;
        });
      }
      return toolButtons;
    };

    const fetchMock = async (path: string, options?: { body?: string }) => {
      let data: unknown;
      if (path === "/ds-completo.css") {
        cssRequests++;
        const css = '.ds-button { color: red; }\n[data-brand="ds"] {}\n/* </style><script>x</script> */';
        return { ok: true, text: async () => css };
      }
      if (path === "/api/mcp/estado") {
        data = {
          ligado: connected,
          libraryVersion: connected ? "0.2.0" : null,
          detalhesFerramentas: connected ? tools : [],
          aviso: warning,
        };
      } else if (path === "/api/mcp/ligar") {
        connected = true;
        warning = null;
        data = { ligado: true, libraryVersion: "0.2.0", ferramentas: tools };
      } else if (path === "/api/mcp/chamar") {
        const { name } = JSON.parse(options?.body ?? "{}") as { name: string };
        calls.push(name);
        const structuredContent =
          name === "listar_temas"
            ? {
                brands: [
                  { id: "outra", name: "Outra marca", tokens: [] },
                  { id: "ds", name: "DS", tokens: [] },
                ],
                fallback: { id: "fallback", name: "Padrão", tokens: [] },
              }
            : {
                name: "Botão",
                examples: [
                  { id: "a", title: "A", html: '<button class="ds-button">Salvar</button>' },
                  { id: "b", title: "B", html: '<dialog class="ds-modal" open>Modal</dialog>' },
                  { id: "c", title: "C", html: '<div class="ds-drawer">Gaveta</div>' },
                  { id: "d", title: "D", html: '<div class="ds-menu">Menu</div>' },
                  { id: "e", title: "E", html: '<figure class="ds-chart">Gráfico</figure>' },
                  { id: "f", title: "F", html: '<p>Texto sobre ds-modal</p>' },
                ],
              };
        data = { tempoMs: 1, resultado: { structuredContent } };
      } else {
        throw new Error(`Rota inesperada: ${path}`);
      }
      return { ok: true, json: async () => data };
    };

    const document = {
      activeElement: null as FakeElement | null,
      hidden: false,
      getElementById: (id: string) => elements.get(id) ?? null,
      createElement: (tag: string) => {
        const element = new FakeElement();
        element.tagName = tag;
        return element;
      },
      querySelectorAll: (selector: string) =>
        selector.includes('[role=tab]') ? [get("tab-legivel"), get("tab-json")] : [],
      addEventListener() {},
    };
    const context = vm.createContext({
      ...(await views()),
      document,
      window: {
        matchMedia: () => ({ matches: false }),
        addEventListener() {},
      },
      fetch: fetchMock,
      navigator: {},
      history: {},
      setTimeout,
      clearTimeout,
      setInterval: (fn: () => void) => {
        poll = fn;
        return 0;
      },
      console,
    });

    const source = readFileSync(join(publicDir, "app.js"), "utf8").replace(
      /^import\s[\s\S]*?from\s+["'][^"']+["'];\s*/m,
      "",
    );
    // As funções importadas precisam existir no escopo léxico do script.
    vm.runInContext(
      `const { escapeHtml, paintSwatches, renderView } = globalThis;\n${source}`,
      context,
    );
    await tick();

    const toggle = get("mcp-switch");
    toggle.checked = true;
    await toggle.dispatch("change");
    await tick();
    assert.equal(get("estado-badge").textContent, "Ligado");

    await get("tool-form").dispatch("submit");
    await tick();
    const frame = get("preview-frame").srcdoc;
    assert.match(frame, /<style>\.ds-button/);
    assert.match(frame, /data-brand="ds"/);
    assert.equal(frame.includes("<link"), false);
    assert.equal((frame.match(/<\/style>/gi) ?? []).length, 2);
    assert.match(get("marca-preview").innerHTML, /Outra marca/);
    assert.equal(get("marca-preview").value, "ds");

    get("marca-preview").value = "outra";
    await get("marca-preview").dispatch("change");
    await tick();
    assert.match(get("preview-frame").srcdoc, /data-brand="outra"/);
    assert.equal(cssRequests, 1);

    const preview = get("preview-frame");
    assert.equal(preview.getAttribute("data-tamanho"), "compacta");
    for (const [index, size] of [
      [1, "grande"],
      [2, "grande"],
      [3, "grande"],
      [4, "grande"],
      [5, "compacta"],
      [0, "compacta"],
    ] as const) {
      get("exemplo-select").value = String(index);
      await get("exemplo-select").dispatch("change");
      await tick();
      assert.equal(preview.getAttribute("data-tamanho"), size, `exemplo ${index}`);
    }

    assert.equal(html.includes('id="tool-select"'), false);
    const formHtml = html.match(/<form[^>]*id="tool-form"[^>]*>([\s\S]*?)<\/form>/)?.[1] ?? "";
    assert.match(formHtml.trim(), /^<div id="tool-fields"/);
    assert.ok(html.indexOf('id="ferramentas-lista"') < html.indexOf('id="tool-form"'));
    assert.match(toolList.innerHTML, /<button class="ds-list__item" type="button" data-escolher=/);

    const submit = new FakeElement();
    submit.tagName = "button";
    get("tool-form").querySelector = (selector: string) =>
      selector === "button[type=submit]" ? submit : null;

    const buttons = toolList.querySelectorAll("[data-escolher]");
    const current = () => buttons.map((button) => button.getAttribute("aria-current"));
    assert.deepEqual(current(), ["true", "false", "false"]);

    let prevented = false;
    await toolList.dispatch("keydown", {
      key: "ArrowDown",
      target: buttons[0],
      preventDefault() {
        prevented = true;
      },
    });
    assert.equal(prevented, true);
    assert.equal(document.activeElement, buttons[1]);
    await toolList.dispatch("keydown", { key: "End", target: buttons[1] });
    assert.equal(document.activeElement, buttons[2]);
    await toolList.dispatch("keydown", { key: "Home", target: buttons[2] });
    assert.equal(document.activeElement, buttons[0]);
    await toolList.dispatch("keydown", { key: "ArrowUp", target: buttons[0] });
    assert.equal(document.activeElement, buttons[2]);

    await toolList.dispatch("click", { target: buttons[1] });
    assert.deepEqual(current(), ["false", "true", "false"]);
    calls.length = 0;
    await get("tool-form").dispatch("submit");
    await tick();
    assert.deepEqual(calls, ["listar_temas"]);

    await toolList.dispatch("click", { target: buttons[2] });
    assert.deepEqual(current(), ["false", "false", "true"]);
    calls.length = 0;
    await get("tool-form").dispatch("submit");
    await tick();
    assert.deepEqual(calls, ["obter_fundacao"]);

    const shortcut = new FakeElement();
    shortcut.setAttribute("data-atalho", "botao");
    shortcut.closest = () => shortcut;
    await get("atalhos").dispatch("click", { target: shortcut });
    await tick();
    assert.deepEqual(current(), ["true", "false", "false"]);
    assert.equal(get("tool-fields").querySelectorAll("input, select").length, 1);

    connected = false;
    warning = "O MCP parou de funcionar. Ligue o MCP novamente para continuar.";
    assert.ok(poll);
    poll();
    await tick();
    assert.equal(get("estado-badge").textContent, "Desligado");
    assert.equal(toggle.checked, false);
    assert.equal(get("tool-form").hidden, true);
    assert.match(get("conexao-alerta").innerHTML, /O MCP parou de funcionar/);

    toggle.checked = true;
    await toggle.dispatch("change");
    await tick();
    assert.equal(get("estado-badge").textContent, "Ligado");
    assert.equal(get("conexao-alerta").hidden, true);
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
});
