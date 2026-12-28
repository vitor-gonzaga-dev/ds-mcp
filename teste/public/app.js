import { escapeHtml, paintSwatches, renderView } from "./views.js";

const $ = (id) => document.getElementById(id);
const live = $("aviso-vivo");
const mcpSwitch = $("mcp-switch");
const estadoBadge = $("estado-badge");
const versaoBadge = $("versao-badge");
const conexaoAlerta = $("conexao-alerta");
const ferramentasVazio = $("ferramentas-vazio");
const ferramentasLista = $("ferramentas-lista");
const atalhos = $("atalhos");
const toolForm = $("tool-form");
const toolFields = $("tool-fields");
const spinner = $("chamada-spinner");
const tempoChamada = $("tempo-chamada");
const respostaAlerta = $("resposta-alerta");
const respostaVazio = $("resposta-vazio");
const respostaTabs = $("resposta-tabs");
const respostaLegivel = $("resposta-legivel");
const respostaJson = $("resposta-json");
const previewBloco = $("preview-bloco");
const previewAlerta = $("preview-alerta");
const marcaPreview = $("marca-preview");
const exemploSelect = $("exemplo-select");
const previewFrame = $("preview-frame");
const exemploCodigo = $("exemplo-codigo");
const copiarHtml = $("copiar-html");

let ferramentas = [];
let ferramentaAtual = "";
let exemplosAtuais = [];
let ligado = false;
let alterandoConexao = false;
let revisaoConexao = 0;
let verificando = false;
let cssPromise = null;
let temas = [];
let temasPromise = null;
let chamadaAtual = 0;

const descricoes = {
  listar_componentes: "Mostra os componentes disponíveis, com filtro por categoria.",
  obter_componente: "Mostra como usar um componente e traz exemplos prontos.",
  sugerir_componente: "Encontra componentes pelo nome ou pela descrição do que você precisa.",
  listar_temas: "Mostra as marcas e suas cores.",
  obter_fundacao: "Mostra cores, tipografia, espaçamentos e outras regras da biblioteca.",
};

const rotulos = {
  categoria: "Categoria",
  nome: "Nome do componente",
  consulta: "O que você procura?",
  assunto: "Assunto",
  marca: "Marca",
};

const categorias = [
  ["acao", "Ação"],
  ["formulario", "Formulário"],
  ["feedback", "Feedback"],
  ["navegacao", "Navegação"],
  ["sobreposicao", "Sobreposição"],
  ["dados", "Dados"],
  ["grafico", "Gráfico"],
  ["layout", "Layout"],
];

let avisoTimer;
function announce(text) {
  clearTimeout(avisoTimer);
  live.textContent = "";
  avisoTimer = setTimeout(() => {
    live.textContent = text;
  }, 50);
}

function showAlert(target, kind, title, text) {
  target.hidden = false;
  target.innerHTML = `<div class="ds-alert ds-alert--${kind}"><div class="ds-alert__content"><p class="ds-alert__title">${escapeHtml(title)}</p><p class="ds-alert__text">${escapeHtml(text)}</p></div></div>`;
}

function hideAlert(target) {
  target.hidden = true;
  target.innerHTML = "";
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
    ...options,
  });
  const data = await response.json().catch(() => ({ erro: "Resposta inválida do servidor." }));
  if (!response.ok) {
    const error = new Error(data.erro || `Falha HTTP ${response.status}`);
    error.data = data;
    throw error;
  }
  return data;
}

function setEstado(novo, libraryVersion) {
  ligado = novo;
  mcpSwitch.checked = novo;
  estadoBadge.textContent = novo ? "Ligado" : "Desligado";
  estadoBadge.className = novo ? "ds-badge ds-badge--success" : "ds-badge";
  versaoBadge.textContent = `Biblioteca: ${libraryVersion ?? "—"}`;
  versaoBadge.hidden = !novo;
}

function schemaProperties(schema) {
  if (!schema || typeof schema !== "object") return {};
  if (schema.properties && typeof schema.properties === "object") return schema.properties;
  return {};
}

function renderFields(tool) {
  toolFields.innerHTML = "";
  const properties = schemaProperties(tool?.inputSchema);
  const required = new Set(tool?.inputSchema?.required ?? []);
  for (const [name, field] of Object.entries(properties)) {
    const wrap = document.createElement("div");
    wrap.className = "ds-field";
    const id = `campo-${name}`;
    const label = document.createElement("label");
    label.className = "ds-label";
    label.htmlFor = id;
    const title = rotulos[name] ?? name;
    label.textContent = required.has(name) ? title : `${title} (opcional)`;

    let options = null;
    if (tool?.name === "listar_componentes" && name === "categoria") {
      options = [["", "Todas as categorias"], ...categorias];
    } else if (tool?.name === "obter_fundacao" && name === "marca" && temas.length) {
      options = [["", "Tema padrão"], ...temas.map((t) => [t.id, t.name])];
    }

    let input;
    if (options) {
      input = document.createElement("select");
      input.className = "ds-select";
      input.innerHTML = options
        .map(([value, text]) => `<option value="${escapeHtml(value)}">${escapeHtml(text)}</option>`)
        .join("");
    } else {
      input = document.createElement("input");
      input.className = "ds-input";
      input.type = "text";
    }
    input.id = id;
    input.name = name;
    wrap.append(label, input);

    let helpText = field && typeof field === "object" ? field.description : "";
    if (options) helpText = "";
    if (tool?.name === "obter_componente" && name === "nome") {
      helpText = "Digite o nome do componente, por exemplo botão ou modal.";
    } else if (tool?.name === "sugerir_componente" && name === "consulta") {
      helpText = "Digite um nome ou descreva o que você precisa.";
    } else if (tool?.name === "obter_fundacao" && name === "assunto") {
      helpText = "Por exemplo: cores, tipografia ou espaço. Deixe em branco para ver todos os assuntos.";
    }
    if (helpText) {
      input.setAttribute("aria-describedby", `${id}-ajuda`);
      const help = document.createElement("p");
      help.className = "ds-help";
      help.id = `${id}-ajuda`;
      help.textContent = String(helpText);
      wrap.append(help);
    }
    toolFields.append(wrap);
  }
}

function shortDescription(tool) {
  if (descricoes[tool.name]) return descricoes[tool.name];
  const text = String(tool.description ?? "");
  const first = text.match(/^.*?[.!?](?:\s|$)/)?.[0] ?? text;
  return first.trim();
}

function renderTools(tools) {
  ferramentas = tools;
  const temFerramentas = tools.length > 0;
  ferramentasVazio.hidden = temFerramentas;
  ferramentasLista.hidden = !temFerramentas;
  atalhos.hidden = !temFerramentas;
  toolForm.hidden = !temFerramentas;
  ferramentasLista.innerHTML = tools
    .map(
      (tool) =>
        `<li><button class="ds-list__item" type="button" data-escolher="${escapeHtml(tool.name)}" aria-current="${tool === tools[0] ? "true" : "false"}"><span class="ds-list__content"><span class="ds-list__title">${escapeHtml(tool.name)}</span><span class="ds-list__text">${escapeHtml(shortDescription(tool))}</span></span></button></li>`,
    )
    .join("");
  ferramentaAtual = tools[0]?.name ?? "";
  renderFields(tools[0]);
}

function selectTool(name) {
  ferramentaAtual = name;
  for (const button of ferramentasLista.querySelectorAll("[data-escolher]")) {
    button.setAttribute("aria-current", button.getAttribute("data-escolher") === name ? "true" : "false");
  }
  renderFields(ferramentas.find((item) => item.name === name));
}

function payloadOf(result) {
  if (result?.structuredContent && typeof result.structuredContent === "object") {
    return result.structuredContent;
  }
  const text = result?.content?.find((item) => item.type === "text")?.text;
  if (!text) return result;
  try {
    return JSON.parse(text);
  } catch {
    return { texto: text };
  }
}

function collectExamples(payload) {
  if (!payload || typeof payload !== "object") return [];
  if (Array.isArray(payload.examples)) {
    return payload.examples.filter((item) => item && typeof item.html === "string");
  }
  return [];
}

function loadCss() {
  if (!cssPromise) {
    cssPromise = fetch("/ds-completo.css")
      .then(async (response) => {
        if (!response.ok) throw new Error("Não foi possível carregar o visual da biblioteca.");
        return response.text();
      })
      .catch((error) => {
        cssPromise = null;
        throw error;
      });
  }
  return cssPromise;
}

function themeNames() {
  return new Map(temas.map((t) => [t.id, t.name]));
}

function loadThemes() {
  if (temas.length) return Promise.resolve(temas);
  if (!temasPromise) {
    temasPromise = api("/api/mcp/chamar", {
      method: "POST",
      body: JSON.stringify({ name: "listar_temas", arguments: {} }),
    })
      .then((data) => {
        if (data.resultado?.isError) throw new Error("Não foi possível carregar as marcas.");
        setThemes(payloadOf(data.resultado));
        return temas;
      })
      .finally(() => {
        temasPromise = null;
      });
  }
  return temasPromise;
}

function setThemes(payload) {
  if (!payload || !Array.isArray(payload.brands)) return;
  const previous = marcaPreview.value;
  const hadThemes = temas.length > 0;
  const brands = payload.brands.map((b) => ({ id: b.id, name: b.name, value: b.id }));
  temas = [
    ...brands.filter((b) => b.id === "ds"),
    ...brands.filter((b) => b.id !== "ds"),
    ...(payload.fallback
      ? [{ id: payload.fallback.id, name: payload.fallback.name, value: "" }]
      : []),
  ];
  marcaPreview.innerHTML = temas
    .map((t) => `<option value="${escapeHtml(t.value)}">${escapeHtml(t.name)}</option>`)
    .join("");
  const ds = temas.find((t) => t.id === "ds");
  const keep = hadThemes ? temas.find((t) => t.value === previous) : undefined;
  if (keep) marcaPreview.value = keep.value;
  else if (ds) marcaPreview.value = ds.value;
  else if (temas[0]) marcaPreview.value = temas[0].value;
  marcaPreview.disabled = temas.length === 0;
}

const largePreviewClasses = new Set([
  "ds-modal",
  "ds-drawer",
  "ds-menu",
  "ds-chart",
  "ds-gauge",
  "ds-calendar",
  "ds-carousel",
  "ds-sidebar",
  "ds-popover",
  "ds-timeline",
  "ds-accordion",
  "ds-stepper",
  "ds-description-list",
]);

function previewSize(html) {
  const counts = new Map();
  let large = false;
  let openCombobox = false;
  const markup = String(html ?? "").replace(/<!--[\s\S]*?-->/g, "");
  for (const tag of markup.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/gi)) {
    const name = tag[1].toLowerCase();
    if (name === "table" || name === "dialog") large = true;
    const attr = tag[2].match(/(?:^|\s)class\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (!attr) continue;
    const classes = (attr[1] ?? attr[2] ?? attr[3] ?? "").split(/\s+/);
    for (const cls of classes) {
      counts.set(cls, (counts.get(cls) ?? 0) + 1);
      if (largePreviewClasses.has(cls)) large = true;
    }
    if (classes.includes("ds-combobox__list") && !/(?:^|\s)hidden(?:\s|=|$)/i.test(tag[2])) {
      openCombobox = true;
    }
  }
  if (large || openCombobox) return "grande";

  const count = (cls) => counts.get(cls) ?? 0;
  const commonFields = Math.max(
    0,
    count("ds-field") - count("ds-choice") - count("ds-switch-row"),
  );
  const blocks = [
    ["ds-alert", 5],
    ["ds-alert__list", 3],
    ["ds-alert__actions", 3],
    ["ds-card", 8],
    ["ds-choice", 2.5],
    ["ds-choice-group", 3],
    ["ds-switch-row", 2.5],
    ["ds-progress-group", 3],
    ["ds-slider-group", 7],
    ["ds-toast", 4.5],
    ["ds-file--drop", 9],
    ["ds-textarea", 4],
    ["ds-empty", 8],
    ["ds-button-group--vertical", 8],
  ];
  let estimate = 2 + commonFields * 5.5;
  for (const [cls, height] of blocks) estimate += count(cls) * height;
  if (/<h1\b/i.test(markup)) estimate += 5;
  if (estimate > 14) return "grande";
  if (estimate > 9) return "ampla";
  if (
    estimate > 6.5 ||
    ["ds-field", "ds-search", "ds-tooltip", "ds-file", "ds-otp", "ds-placeholder-lines"].some(
      (cls) => count(cls) > 0,
    )
  ) {
    return "media";
  }
  return "compacta";
}

let previewRevision = 0;
async function renderPreview() {
  const revision = ++previewRevision;
  const current = exemplosAtuais[Number(exemploSelect.value) || 0];
  if (!current) {
    previewBloco.hidden = true;
    return;
  }
  previewBloco.hidden = false;
  exemploCodigo.textContent = current.html;
  hideAlert(previewAlerta);

  const [cssResult, themeResult] = await Promise.allSettled([
    loadCss(),
    ligado ? loadThemes() : Promise.resolve(temas),
  ]);
  if (revision !== previewRevision) return;

  const warnings = [];
  if (cssResult.status === "rejected") warnings.push(cssResult.reason.message);
  if (themeResult.status === "rejected") warnings.push("Não foi possível carregar as marcas.");
  if (warnings.length) showAlert(previewAlerta, "error", "A prévia está incompleta", warnings.join(" "));

  const css = cssResult.status === "fulfilled" ? cssResult.value : "";
  const safeCss = css.replace(/<\/(style)/gi, "<\\/$1");
  const brand = marcaPreview.value;
  const brandAttr = brand ? ` data-brand="${escapeHtml(brand)}"` : "";
  previewFrame.setAttribute("data-tamanho", previewSize(current.html));
  previewFrame.srcdoc = `<!DOCTYPE html><html lang="pt-BR"${brandAttr}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${safeCss}</style><style>body{box-sizing:border-box;margin:0;padding:var(--ds-space-3);display:flex;flex-wrap:wrap;align-content:center;align-content:safe center;align-items:center;justify-content:center;gap:var(--ds-space-2);min-height:100vh;background:var(--ds-color-bg);color:var(--ds-color-text);font-family:var(--ds-text-body-family);overflow-wrap:break-word}body>*{max-width:100%}body>.ds-field{flex:1 1 100%}</style></head><body>${current.html}</body></html>`;
}

const tabs = [...document.querySelectorAll("#resposta-tabs [role=tab]")];
function activateTab(tab, focus = true) {
  for (const item of tabs) {
    const selected = item === tab;
    item.setAttribute("aria-selected", selected ? "true" : "false");
    item.tabIndex = selected ? 0 : -1;
    const panel = $(item.getAttribute("aria-controls"));
    if (panel) panel.hidden = !selected;
  }
  if (focus) tab.focus();
}

function showResponse(raw, tempoMs, name) {
  respostaVazio.hidden = true;
  respostaTabs.hidden = false;
  $("resposta-estado").hidden = false;
  tempoChamada.textContent = `Resposta em ${tempoMs} ms`;
  respostaJson.textContent = JSON.stringify(raw, null, 2);
  respostaJson.scrollTop = 0;
  const payload = payloadOf(raw.resultado ?? raw);
  if (name === "listar_temas" && !raw.resultado?.isError) setThemes(payload);
  respostaLegivel.innerHTML = renderView(name, payload, themeNames());
  paintSwatches(respostaLegivel);
  exemplosAtuais = collectExamples(payload);
  if (exemplosAtuais.length > 0) {
    exemploSelect.innerHTML = exemplosAtuais
      .map(
        (item, index) =>
          `<option value="${index}">${escapeHtml(item.title ?? item.id ?? `Exemplo ${index + 1}`)}</option>`,
      )
      .join("");
    exemploSelect.value = "0";
    void renderPreview();
  } else {
    previewRevision++;
    previewBloco.hidden = true;
    previewFrame.removeAttribute("srcdoc");
  }
}

function applyConnected(data) {
  setEstado(true, data.libraryVersion);
  temas = [];
  renderTools(data.ferramentas ?? []);
  void loadThemes().catch(() => {});
}

function applyDisconnected(message, title = "O MCP foi desligado") {
  const active = document.activeElement;
  const lostFocus =
    active &&
    (ferramentasLista.contains(active) || toolForm.contains(active) || atalhos.contains(active));
  setEstado(false, null);
  renderTools([]);
  if (message) {
    showAlert(conexaoAlerta, "warning", title, message);
    announce(message);
  }
  if (lostFocus) mcpSwitch.focus();
}

async function sincronizar() {
  if (alterandoConexao || verificando) return;
  verificando = true;
  const revision = revisaoConexao;
  try {
    const data = await api("/api/mcp/estado");
    if (revision !== revisaoConexao || alterandoConexao) return;
    if (!data.ligado) {
      if (ligado) {
        applyDisconnected(
          data.aviso || "O MCP foi desligado. Ligue o MCP novamente para continuar.",
        );
      } else if (data.aviso && conexaoAlerta.hidden) {
        showAlert(conexaoAlerta, "warning", "O MCP foi desligado", data.aviso);
        announce(data.aviso);
      }
    } else if (!ligado) {
      applyConnected({
        libraryVersion: data.libraryVersion,
        ferramentas: data.detalhesFerramentas ?? [],
      });
      hideAlert(conexaoAlerta);
    }
  } catch {
    if (revision !== revisaoConexao || alterandoConexao) return;
    if (ligado) {
      applyDisconnected(
        "Não foi possível falar com esta aplicação. Verifique se ela ainda está aberta.",
        "Conexão perdida",
      );
    }
  } finally {
    verificando = false;
  }
}

async function ligar() {
  hideAlert(conexaoAlerta);
  const data = await api("/api/mcp/ligar", { method: "POST", body: "{}" });
  applyConnected(data);
  announce("MCP ligado.");
}

async function desligar() {
  hideAlert(conexaoAlerta);
  await api("/api/mcp/desligar", { method: "POST", body: "{}" });
  applyDisconnected();
  announce("MCP desligado.");
}

async function chamar(name, args, focusResult = false) {
  hideAlert(respostaAlerta);
  const id = ++chamadaAtual;
  $("resposta-estado").hidden = false;
  spinner.hidden = false;
  tempoChamada.textContent = "";
  try {
    const data = await api("/api/mcp/chamar", {
      method: "POST",
      body: JSON.stringify({ name, arguments: args }),
    });
    if (id !== chamadaAtual) return;
    showResponse(data, data.tempoMs ?? 0, name);
    if (data.resultado?.isError) {
      const payload = payloadOf(data.resultado);
      if (payload?.fundacao) {
        announce("Este assunto faz parte da fundação.");
      } else {
        showAlert(
          respostaAlerta,
          "error",
          "Não foi possível concluir a consulta",
          payload?.erro || payload?.texto || "Confira os dados informados e tente novamente.",
        );
        announce("A ferramenta devolveu erro.");
      }
    } else {
      announce("Chamada concluída.");
    }
    if (focusResult || window.matchMedia("(max-width: 55.999rem)").matches) {
      const target = $("resposta");
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "start" });
    }
  } catch (error) {
    if (id !== chamadaAtual) return;
    showAlert(respostaAlerta, "error", "Não foi possível chamar a ferramenta", error.message);
    announce(error.message);
    void sincronizar();
  } finally {
    if (id === chamadaAtual) {
      spinner.hidden = true;
      if (!tempoChamada.textContent) $("resposta-estado").hidden = true;
    }
  }
}

function formArgs() {
  const args = {};
  for (const input of toolFields.querySelectorAll("input, select")) {
    if (input.value.trim() !== "") args[input.name] = input.value;
  }
  return args;
}

mcpSwitch.addEventListener("change", async () => {
  if (alterandoConexao) return;
  const desejado = mcpSwitch.checked;
  alterandoConexao = true;
  revisaoConexao++;
  mcpSwitch.setAttribute("aria-disabled", "true");
  try {
    if (desejado) await ligar();
    else await desligar();
  } catch (error) {
    setEstado(ligado, ligado ? versaoBadge.textContent.replace(/^Biblioteca: /, "") : null);
    showAlert(conexaoAlerta, "error", "Falha na conexão", error.message);
    announce(error.message);
  } finally {
    alterandoConexao = false;
    revisaoConexao++;
    mcpSwitch.removeAttribute("aria-disabled");
  }
});

mcpSwitch.addEventListener("click", (event) => {
  if (alterandoConexao) event.preventDefault();
});

ferramentasLista.addEventListener("click", (event) => {
  const button = event.target.closest("[data-escolher]");
  if (!button) return;
  const name = button.getAttribute("data-escolher");
  selectTool(name);
  announce(`Ferramenta escolhida: ${name}.`);
  const first = toolFields.querySelector("input, select");
  (first ?? toolForm.querySelector("button[type=submit]")).focus();
});

ferramentasLista.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const button = event.target.closest("[data-escolher]");
  if (!button) return;
  const buttons = [...ferramentasLista.querySelectorAll("[data-escolher]")];
  const index = buttons.indexOf(button);
  if (index < 0) return;
  let next;
  if (event.key === "ArrowDown") next = (index + 1) % buttons.length;
  else if (event.key === "ArrowUp") next = (index - 1 + buttons.length) % buttons.length;
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = buttons.length - 1;
  else return;
  event.preventDefault();
  buttons[next].focus();
});

toolForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!ferramentaAtual) return;
  void chamar(ferramentaAtual, formArgs());
});

function fillForm(name, args) {
  selectTool(name);
  for (const [key, value] of Object.entries(args)) {
    const input = [...toolFields.querySelectorAll("input, select")].find((el) => el.name === key);
    if (input) input.value = value;
  }
}

atalhos.addEventListener("click", (event) => {
  const button = event.target.closest("[data-atalho]");
  if (!button) return;
  const atalho = button.getAttribute("data-atalho");
  const map = {
    botao: { name: "obter_componente", arguments: { nome: "botao" } },
    select: { name: "obter_componente", arguments: { nome: "select" } },
    bunny: { name: "sugerir_componente", arguments: { consulta: "bunny" } },
    janela: { name: "obter_componente", arguments: { nome: "janela" } },
    cores: { name: "obter_fundacao", arguments: { assunto: "cores", marca: "ds" } },
  };
  const chosen = map[atalho];
  if (!chosen) return;
  fillForm(chosen.name, chosen.arguments);
  void chamar(chosen.name, chosen.arguments);
});

respostaLegivel.addEventListener("click", (event) => {
  const button = event.target.closest("[data-tool]");
  if (!button) return;
  if (!ligado) {
    showAlert(respostaAlerta, "warning", "MCP desligado", "Ligue o MCP para fazer outra consulta.");
    announce("Ligue o MCP para fazer outra consulta.");
    return;
  }
  const name = button.getAttribute("data-tool");
  const args = JSON.parse(button.getAttribute("data-args") || "{}");
  fillForm(name, args);
  void chamar(name, args, true);
});

for (const tab of tabs) {
  tab.addEventListener("click", () => activateTab(tab));
  tab.addEventListener("keydown", (event) => {
    const index = tabs.indexOf(tab);
    let next = null;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = tabs.length - 1;
    if (next !== null) {
      event.preventDefault();
      activateTab(tabs[next]);
    }
  });
}

marcaPreview.addEventListener("change", () => void renderPreview());
exemploSelect.addEventListener("change", () => void renderPreview());
copiarHtml.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(exemploCodigo.textContent ?? "");
    announce("HTML copiado.");
  } catch {
    announce("Não foi possível copiar o HTML.");
  }
});

const menu = $("menu-celular");
const menuToggle = $("menu-toggle");
menu.addEventListener("toggle", (event) => {
  const open = event.newState === "open";
  menuToggle.setAttribute("aria-expanded", String(open));
  if (open) menu.querySelector("a")?.focus();
});
menu.addEventListener("click", (event) => {
  const link = event.target.closest("a[href^='#']");
  if (!link) return;
  event.preventDefault();
  menu.hidePopover();
  const target = $(link.getAttribute("href").slice(1));
  if (target) {
    history.replaceState(null, "", link.getAttribute("href"));
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
  }
});

versaoBadge.hidden = true;
void sincronizar();
setInterval(() => void sincronizar(), 1000);
window.addEventListener("focus", () => void sincronizar());
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void sincronizar();
});
