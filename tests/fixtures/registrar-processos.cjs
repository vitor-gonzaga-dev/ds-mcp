// Registra os processos iniciados pela aplicação durante os testes.
const childProcess = require("node:child_process");
const fs = require("node:fs");
const { syncBuiltinESMExports } = require("node:module");

const original = childProcess.spawn;
childProcess.spawn = function (...args) {
  const child = original.apply(this, args);
  child.once("spawn", () => {
    if (process.env.DS_TESTE_PIDS && child.pid) {
      fs.appendFileSync(process.env.DS_TESTE_PIDS, `${child.pid}\n`);
    }
  });
  return child;
};
syncBuiltinESMExports();
