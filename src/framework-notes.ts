/** Notas de conversão HTML → JSX (e layout) devolvidas com os exemplos do catálogo. */
export const frameworkNotes = {
  react: [
    "Em projeto React, converta o HTML dos exemplos para JSX antes de colar no código.",
    "Troque atributos HTML pelos equivalentes React: `class` vira `className`, `for` vira `htmlFor`.",
    "`style` vira um objeto JavaScript, por exemplo `style={{ display: \"flex\" }}`.",
    "Atributos de SVG usam camelCase, como `viewBox`, `strokeWidth` e `strokeLinecap`.",
    "O atributo booleano `popover` sem valor no HTML vira `popover=\"auto\"` no JSX.",
    "Os atributos `aria-valuemin`, `aria-valuemax` e `aria-valuenow` recebem número no JSX: `aria-valuenow={40}`.",
    "Os atributos `command` e `commandfor` ainda não constam nos tipos do React; passe-os por espalhamento:",
    '<button {...{ command: "show-modal", commandfor: "meu-modal" }}>',
  ].join("\n"),
  todos: [
    "No React, no Vue e no Angular, o espaço entre itens soltos lado a lado fica a cargo do app.",
    "Agrupe os elementos em um contêiner com `gap`, por exemplo `gap: var(--ds-space-2)` em `style` ou na folha do projeto.",
  ].join("\n"),
} as const;