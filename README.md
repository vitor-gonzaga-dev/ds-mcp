# ds-mcp

O `ds-mcp` é um servidor MCP que liga assistentes de IA, como o Cursor e o Claude Code, à biblioteca [ds-components](https://github.com/vitor-gonzaga-dev/ds-components). Essa biblioteca oferece componentes em CSS para Angular, React, Vue e HTML.

Com o servidor ligado, o assistente pode consultar os componentes, os exemplos de HTML, os temas e as regras de cores e tipografia da biblioteca. O servidor roda no seu computador e só lê essas informações: ele não altera a biblioteca nem o seu projeto.

Projeto de estudo, sem vínculo, patrocínio ou aprovação de Itaú, Nubank, B3 e Mercado Pago. Os nomes e as marcas são dos donos. Os temas só usam cores próximas às dessas marcas. A licença MIT vale para o código, não para as marcas.

## Requisitos

- Node.js 20 ou maior, que já vem com o npm.
- Git.
- Conexão com a internet durante a instalação, para baixar o projeto e suas dependências.

Para conferir as versões instaladas:

```sh
node --version
git --version
```

## Instalação

```sh
git clone https://github.com/vitor-gonzaga-dev/ds-mcp.git
cd ds-mcp
npm install
npm run build
```

O `npm install` também baixa a biblioteca `ds-components`, na versão compatível. O `npm run build` cria o arquivo `dist/index.js`, que é o servidor.

O arquivo `.npmrc` contém `allow-git=root`, que permite ao npm 12 instalar do GitHub as dependências diretas deste projeto, como a `ds-components`.

Para atualizar, rode dentro da pasta `ds-mcp`:

```sh
git pull
npm install
npm run build
```

Depois, reinicie o assistente para usar a nova versão.

## Como ligar no seu assistente

Em todos os exemplos, troque `/caminho/para/ds-mcp` pelo caminho completo da pasta `ds-mcp` no seu computador. Para descobrir esse caminho, abra o terminal dentro da pasta e rode `pwd` no macOS ou Linux, ou `cd` no Prompt de Comando do Windows. No Windows, use barras `/` nos caminhos dos arquivos JSON, por exemplo `C:/projetos/ds-mcp/dist/index.js`.

### Cursor global

Para usar em todos os projetos, crie ou edite o arquivo `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "ds-components": {
      "type": "stdio",
      "command": "node",
      "args": ["/caminho/para/ds-mcp/dist/index.js"]
    }
  }
}
```

Se o arquivo já tiver outros servidores, acrescente `ds-components` dentro de `mcpServers`. Essa configuração usa a biblioteca instalada junto com o `ds-mcp`.

### Cursor do projeto

Para usar em um único projeto, crie ou edite o arquivo `.cursor/mcp.json` na pasta desse projeto:

```json
{
  "mcpServers": {
    "ds-components": {
      "type": "stdio",
      "command": "node",
      "args": ["/caminho/para/ds-mcp/dist/index.js"],
      "env": {
        "DS_COMPONENTS_PATH": "${workspaceFolder}/node_modules/ds-components"
      }
    }
  }
}
```

Esse exemplo consulta a cópia da biblioteca instalada no seu projeto. `${workspaceFolder}` é a pasta aberta no Cursor. Se o seu projeto ainda não tiver a biblioteca instalada, remova o bloco `env` para usar a biblioteca instalada junto com o `ds-mcp`.

Depois de salvar, confira nas configurações de MCP do Cursor se o servidor `ds-components` está ativo.

### Claude Code

Para disponibilizar o servidor em todos os seus projetos:

```sh
claude mcp add --scope user ds-components -- node "/caminho/para/ds-mcp/dist/index.js"
```

Para disponibilizar só no projeto atual, use:

```sh
claude mcp add ds-components -- node "/caminho/para/ds-mcp/dist/index.js"
```

Confira a conexão com:

```sh
claude mcp list
```

### Outro cliente com stdio

Em qualquer cliente MCP que aceite o transporte stdio, informe:

- Transporte: `stdio`
- Comando: `node`
- Argumento: `/caminho/para/ds-mcp/dist/index.js`
- Variável de ambiente opcional: `DS_COMPONENTS_PATH`

O próprio cliente inicia o servidor e se comunica com ele pela entrada e saída padrão.

## Como testar

### Página de teste

Na pasta `ds-mcp`, rode:

```sh
npm run teste
```

Abra [http://127.0.0.1:7700](http://127.0.0.1:7700) no navegador. Ative **Ligar o MCP**, escolha uma ferramenta, preencha os campos quando houver e clique em **Chamar ferramenta**.

A página só aceita conexões do próprio computador e usa sempre a porta 7700. Para encerrar, volte ao terminal e aperte `Ctrl+C`.

### MCP Inspector

Na pasta `ds-mcp`, depois de compilar o projeto, rode:

```sh
npx @modelcontextprotocol/inspector node /caminho/para/ds-mcp/dist/index.js
```

O Inspector é a ferramenta oficial de testes do MCP. Na primeira vez, o `npx` baixa essa ferramenta. Abra o endereço mostrado no terminal, conecte ao servidor e abra a lista de ferramentas (**Tools**) para experimentar cada uma.

### Testes automáticos

```sh
npm test
```

Feche a aplicação de teste antes: os testes usam a mesma porta 7700.

## Ferramentas

Depois de ligar o servidor, você pode fazer perguntas normais ao assistente.

| Ferramenta | O que faz | Exemplo de pergunta |
| --- | --- | --- |
| `listar_componentes` | Lista os componentes disponíveis. Pode filtrar por categoria: `acao`, `formulario`, `feedback`, `navegacao`, `sobreposicao`, `dados`, `grafico` ou `layout`. | "Quais componentes do ds-components posso usar em um formulário?" |
| `obter_componente` | Mostra a documentação, a instalação, exemplos de HTML e notas para converter o HTML em JSX (`frameworkNotes`). | "Como faço um botão com o ds-components? Mostre o HTML." |
| `listar_temas` | Lista os temas de cores e explica como aplicar cada um. | "Quais temas o ds-components tem e como uso o tema do Nubank?" |
| `obter_fundacao` | Mostra as regras e os valores de cores, tipografia, espaço, foco, animações e contraste. | "Quais são as regras de tipografia do ds-components?" |
| `sugerir_componente` | Sugere até três componentes quando você não sabe o nome ou escreve o nome errado. | "Qual componente do ds-components mostra um aviso que some sozinho?" |

## Como usar outra cópia da biblioteca

Por padrão, o servidor usa a biblioteca instalada junto com o `ds-mcp`. Para consultar outra cópia, defina `DS_COMPONENTS_PATH` com o caminho completo da pasta principal dessa cópia, onde ficam `package.json` e a pasta `catalog`. A biblioteca precisa estar na versão `0.2.0` ou maior e ter o catálogo.

No Cursor ou em outro cliente, acrescente `env` à configuração do servidor:

```json
{
  "mcpServers": {
    "ds-components": {
      "type": "stdio",
      "command": "node",
      "args": ["/caminho/para/ds-mcp/dist/index.js"],
      "env": {
        "DS_COMPONENTS_PATH": "/caminho/para/ds-components"
      }
    }
  }
}
```

No Claude Code:

```sh
claude mcp add --scope user ds-components -e DS_COMPONENTS_PATH="/caminho/para/ds-components" -- node "/caminho/para/ds-mcp/dist/index.js"
```

Se você já adicionou o servidor ao Claude Code, remova a configuração anterior com `claude mcp remove --scope user ds-components` antes de adicioná-lo de novo.

Para testar outra cópia na página de teste, no macOS ou Linux:

```sh
DS_COMPONENTS_PATH="/caminho/para/ds-components" npm run teste
```

No PowerShell do Windows:

```powershell
$env:DS_COMPONENTS_PATH = "C:/caminho/para/ds-components"
npm run teste
```

Para voltar à biblioteca padrão, remova `DS_COMPONENTS_PATH` da configuração e reinicie o assistente. No PowerShell, remova a variável do terminal com `Remove-Item Env:DS_COMPONENTS_PATH`.

## Problemas comuns

### A porta 7700 está ocupada

A página de teste usa sempre a porta 7700. Feche a outra aplicação de teste com `Ctrl+C` no terminal em que ela está rodando, ou encerre o programa que usa essa porta.

Para ver qual programa está usando a porta, no macOS ou Linux:

```sh
lsof -i :7700
```

No Windows:

```powershell
netstat -ano | findstr :7700
```

Depois de liberar a porta, rode `npm run teste` de novo.

### A biblioteca está em uma versão antiga

O servidor precisa da `ds-components` `0.2.0` ou maior, com a pasta `catalog`. A versão `0.1.0` não tem esse catálogo.

Se você usa a biblioteca instalada com o `ds-mcp`, atualize o projeto com `git pull`, `npm install` e `npm run build`. Se você definiu `DS_COMPONENTS_PATH`, atualize essa cópia da biblioteca ou remova a variável para usar a biblioteca padrão. No seu próprio projeto, você pode instalar a versão compatível com:

```sh
npm install --allow-git=root github:vitor-gonzaga-dev/ds-components#v0.2.1
```

### O caminho está errado

Troque os caminhos de exemplo pelos caminhos completos do seu computador. Confira se o arquivo `/caminho/para/ds-mcp/dist/index.js` existe. Se não existir, rode `npm run build` dentro da pasta `ds-mcp`.

`DS_COMPONENTS_PATH` deve apontar para a pasta principal da biblioteca, e não para um arquivo ou para a pasta `src`. Se a biblioteca não for encontrada, rode `npm install` na pasta `ds-mcp` e confira essa variável.

Se o assistente disser que não encontrou o comando `node`, use o caminho completo do Node.js no campo `command`. Para descobri-lo, rode `which node` no macOS ou Linux, ou `where node` no Windows.

### O npm 12 bloqueia a instalação do GitHub

O npm 12 bloqueia, por padrão, dependências baixadas do GitHub (`allow-git=none`). O arquivo `.npmrc` deste projeto permite instalar as dependências diretas com `allow-git=root`.

Se a instalação for bloqueada, confira se você está na pasta `ds-mcp` e se o `.npmrc` existe e contém essa configuração. Depois, rode `npm install` de novo. Uma configuração global do npm ou uma opção passada no terminal pode se sobrepor ao arquivo do projeto; nesse caso, rode na pasta `ds-mcp`:

```sh
npm install --allow-git=root
```

Para instalar a biblioteca diretamente em outro projeto com o npm 12, use `npm install --allow-git=root github:vitor-gonzaga-dev/ds-components#v0.2.1` na pasta desse projeto.

## Licença

O código está sob a licença MIT. O texto está em [LICENSE](LICENSE). A licença vale para o código, não para as marcas de Itaú, Nubank, B3 e Mercado Pago.
