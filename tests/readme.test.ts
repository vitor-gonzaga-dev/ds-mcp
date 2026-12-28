import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { repoRoot } from "./helpers.js";

function read(path: string): string {
  return readFileSync(join(repoRoot, path), "utf8");
}

function section(readme: string, heading: string): string {
  const lines = readme.split("\n");
  const start = lines.findIndex((line) => line.trim() === heading);
  if (start === -1) return "";
  const level = heading.match(/^#+/)?.[0].length ?? 2;
  let end = lines.length;
  let inCode = false;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (line.startsWith("```")) inCode = !inCode;
    if (inCode) continue;
    const match = line.match(/^(#+)\s/);
    if (match && (match[1]?.length ?? 0) <= level) {
      end = i;
      break;
    }
  }
  return lines.slice(start + 1, end).join("\n");
}

function filesIn(path: string): string[] {
  const absolute = join(repoRoot, path);
  return readdirSync(absolute, { withFileTypes: true }).flatMap((entry) => {
    const child = join(path, entry.name);
    if (entry.isDirectory()) return filesIn(child);
    return entry.isFile() ? [child] : [];
  });
}

describe("README", () => {
  it("o exemplo global não traz DS_COMPONENTS_PATH e o de projeto usa workspaceFolder", () => {
    const readme = read("README.md");
    const globalSection = section(readme, "### Cursor global");
    const projectBlock = section(readme, "### Cursor do projeto");
    const globalJson = globalSection.match(/```json\n([\s\S]*?)```/)?.[1] ?? "";
    const projectJson = projectBlock.match(/```json\n([\s\S]*?)```/)?.[1] ?? "";

    const globalConfig = JSON.parse(globalJson) as {
      mcpServers: Record<string, { command: string; args: string[]; env?: unknown }>;
    };
    const projectConfig = JSON.parse(projectJson) as {
      mcpServers: Record<string, { command: string; args: string[]; env?: Record<string, string> }>;
    };

    assert.equal(globalConfig.mcpServers["ds-components"]?.command, "node");
    assert.deepEqual(globalConfig.mcpServers["ds-components"]?.args, [
      "/caminho/para/ds-mcp/dist/index.js",
    ]);
    assert.equal(globalConfig.mcpServers["ds-components"]?.env, undefined);
    assert.equal(projectConfig.mcpServers["ds-components"]?.command, "node");
    assert.deepEqual(projectConfig.mcpServers["ds-components"]?.args, [
      "/caminho/para/ds-mcp/dist/index.js",
    ]);
    assert.equal(
      projectConfig.mcpServers["ds-components"]?.env?.DS_COMPONENTS_PATH,
      "${workspaceFolder}/node_modules/ds-components",
    );
  });

  it("documenta a porta 7700 e o Inspector oficial", () => {
    const readme = read("README.md");
    assert.match(readme, /127\.0\.0\.1:7700/);
    assert.match(readme, /npm run teste/);
    assert.match(readme, /@modelcontextprotocol\/inspector/);
  });

  it("documenta a instalação e os clientes MCP", () => {
    const readme = read("README.md");
    const installation = section(readme, "## Instalação");
    for (const command of [
      "git clone https://github.com/vitor-gonzaga-dev/ds-mcp.git",
      "cd ds-mcp",
      "npm install",
      "npm run build",
    ]) {
      assert.ok(installation.includes(command), `Falta na instalação: ${command}`);
    }
    assert.match(section(readme, "### Claude Code"), /claude mcp add/);
    assert.match(section(readme, "### Outro cliente com stdio"), /stdio/);
    assert.match(section(readme, "## Como usar outra cópia da biblioteca"), /DS_COMPONENTS_PATH/);
    assert.equal(read(".npmrc").trim(), "allow-git=root");
    assert.match(readme, /allow-git=root/);
  });

  it("documenta todas as ferramentas com uma pergunta de exemplo", () => {
    const tools = section(read("README.md"), "## Ferramentas");
    const names = [...read("src/index.ts").matchAll(/server\.registerTool\(\s*"([^"]+)"/g)].map(
      (match) => match[1],
    );
    assert.equal(names.length, 5);
    for (const name of names) {
      const row = tools.split("\n").find((line) => line.startsWith(`| \`${name}\` |`));
      assert.ok(row, `Falta a ferramenta ${name}`);
      assert.match(row, /\?/);
    }
  });

  it("não expõe caminhos locais nem e-mails pessoais", () => {
    const files = ["README.md", ...filesIn("src"), ...filesIn("teste"), "package.json"];
    const localPath = new RegExp(["", "Users", ""].join("/"), "i");
    const email = /[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/i;

    for (const file of files) {
      const content = read(file);
      const name = relative(repoRoot, join(repoRoot, file));
      assert.equal(localPath.test(content), false, `${name} contém um caminho local`);
      assert.equal(email.test(content), false, `${name} contém um endereço de e-mail`);
    }
  });
});
