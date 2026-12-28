import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import type {
  CatalogOrigin,
  ComponentRecord,
  InstallRecord,
  LoadedCatalog,
  ThemesRecord,
} from "./types.js";

export const MIN_LIBRARY_VERSION = "0.2.0";

const require = createRequire(import.meta.url);

export class CatalogError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CatalogError";
  }
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map((part) => Number(part));
  const pb = b.split(".").map((part) => Number(part));
  for (let i = 0; i < 3; i += 1) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da - db;
  }
  return 0;
}

export function resolveLibraryRoot(): { root: string; origin: CatalogOrigin } {
  const fromEnv = process.env.DS_COMPONENTS_PATH?.trim();
  if (fromEnv) {
    return { root: resolve(fromEnv), origin: "env" };
  }

  try {
    const pkg = require.resolve("ds-components/package.json");
    return { root: dirname(pkg), origin: "package" };
  } catch {
    throw new CatalogError(
      "Não achei a biblioteca ds-components. Abra o terminal na pasta ds-mcp e rode `npm install` e `npm run build`. Para usar outra cópia, defina DS_COMPONENTS_PATH com o caminho completo da pasta da biblioteca (versão 0.2.0 ou maior, com catalog/) e reinicie o servidor.",
    );
  }
}

function refuse(foundVersion: string | null, reason: string): never {
  const found = foundVersion ?? "ausente";
  throw new CatalogError(
    `${reason} Versão encontrada: ${found}. Versão mínima: ${MIN_LIBRARY_VERSION}.`,
  );
}

export function loadCatalog(): LoadedCatalog {
  const { root, origin } = resolveLibraryRoot();
  const packagePath = join(root, "package.json");
  if (!existsSync(packagePath)) {
    if (origin === "env") {
      throw new CatalogError(
        `Não achei a biblioteca ds-components em DS_COMPONENTS_PATH: ${root}. Essa pasta não tem package.json. Corrija DS_COMPONENTS_PATH para o caminho completo da pasta principal da biblioteca, onde ficam package.json e catalog/, e reinicie o servidor. Para usar a biblioteca padrão, remova DS_COMPONENTS_PATH e rode \`npm install\` e \`npm run build\` na pasta ds-mcp.`,
      );
    }
    refuse(null, `A pasta resolvida não tem package.json: ${root}.`);
  }

  const pkg = readJson<{ version?: string }>(packagePath);
  const packageVersion = pkg.version ?? null;
  if (!packageVersion) {
    refuse(null, "O package.json da biblioteca não declara version.");
  }

  const catalogDir = join(root, "catalog");
  const manifestPath = join(catalogDir, "manifest.json");
  if (!existsSync(catalogDir) || !existsSync(manifestPath)) {
    refuse(
      packageVersion,
      "A biblioteca resolvida não tem catalog/. A v0.1.0 foi publicada sem catálogo. Use a ds-components 0.2.0 ou maior com catálogo. Na pasta ds-mcp, rode `npm install` e `npm run build`, ou corrija DS_COMPONENTS_PATH, e reinicie o servidor.",
    );
  }

  const manifest = readJson<{ libraryVersion?: string }>(manifestPath);
  const manifestVersion = manifest.libraryVersion ?? null;
  if (!manifestVersion) {
    refuse(packageVersion, "catalog/manifest.json não declara libraryVersion.");
  }
  if (manifestVersion !== packageVersion) {
    refuse(
      packageVersion,
      `libraryVersion (${manifestVersion}) diverge de package.json (${packageVersion}).`,
    );
  }
  if (compareSemver(packageVersion, MIN_LIBRARY_VERSION) < 0) {
    refuse(
      packageVersion,
      "A biblioteca resolvida é anterior à versão com catálogo. Na pasta ds-mcp, rode `npm install` e `npm run build`, ou aponte DS_COMPONENTS_PATH para uma cópia atualizada, e reinicie o servidor.",
    );
  }

  const componentsDir = join(catalogDir, "components");
  if (!existsSync(componentsDir)) {
    refuse(packageVersion, "Falta catalog/components/.");
  }

  const components = readdirSync(componentsDir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => readJson<ComponentRecord>(join(componentsDir, name)));

  if (components.length === 0) {
    refuse(packageVersion, "O catálogo não tem nenhum registro de componente.");
  }

  const installPath = join(catalogDir, "install.json");
  const themesPath = join(catalogDir, "themes.json");
  if (!existsSync(installPath) || !existsSync(themesPath)) {
    refuse(packageVersion, "Faltam catalog/install.json ou catalog/themes.json.");
  }

  return {
    libraryRoot: root,
    libraryVersion: packageVersion,
    catalogOrigin: origin,
    components,
    install: readJson<InstallRecord>(installPath),
    themes: readJson<ThemesRecord>(themesPath),
  };
}

export function publicExample(example: ComponentRecord["examples"][number]) {
  return {
    id: example.id,
    title: example.title,
    ...(example.part ? { part: example.part } : {}),
    html: example.html,
  };
}

export function assemblePart(component: ComponentRecord, partId: string) {
  const part = component.parts?.find((item) => item.id === partId);
  if (!part) return null;
  const example = component.examples.find((item) => item.id === part.exampleId);
  if (!example) {
    throw new CatalogError(
      `A parte ${partId} aponta para o exemplo ${part.exampleId}, que não existe em ${component.id}.`,
    );
  }
  return {
    id: part.id,
    name: part.name,
    synonyms: part.synonyms,
    shortDescription: part.shortDescription,
    exampleId: part.exampleId,
    html: example.html,
  };
}

export function buildInstall(catalog: LoadedCatalog, component: ComponentRecord) {
  const needed = new Set<string>([component.id]);
  const queue = [...component.dependsOn];
  while (queue.length > 0) {
    const id = queue.shift();
    if (!id || needed.has(id)) continue;
    needed.add(id);
    const dep = catalog.components.find((item) => item.id === id);
    if (dep) queue.push(...dep.dependsOn);
  }

  const componentFiles = catalog.install.componentOrder
    .filter((id) => needed.has(id))
    .map((id) => {
      const record = catalog.components.find((item) => item.id === id);
      const cssFile = record?.cssFile ?? `src/components/${id}.css`;
      return `ds-components/${cssFile}`;
    });

  const command = catalog.install.installCommandTemplate.replaceAll(
    "{version}",
    catalog.libraryVersion,
  );

  return {
    command,
    files: [...catalog.install.base, ...componentFiles],
    patternClasses: catalog.install.patternClasses,
  };
}
