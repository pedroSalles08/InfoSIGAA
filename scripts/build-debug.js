const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const output = path.join(root, "build", "infosigaa-debug");
const { icons, action, version } = require("../manifest.json");

// Manifesto independente. Nenhum script de coleta ou permissão de host.
const manifest = {
  manifest_version: 3,
  name: "InfoSIGAA • Simulador local",
  version, icons,
  action: { ...action, default_title: "InfoSIGAA • Simulador local" },
  permissions: ["storage"],
  options_page: "painel.html",
  background: { service_worker: "debug-worker.js" },
  content_security_policy: { extension_pages: "script-src 'self'; object-src 'none'; connect-src 'none'" }
};

function build() {
  fs.mkdirSync(path.join(output, "src"), { recursive: true });
  fs.mkdirSync(path.join(output, "icons"), { recursive: true });
  for (const file of [
    ...Object.values(icons), "src/ui-tokens.css", "src/attendance-ui.css", "src/attendance-ui.js",
    "src/academic-model.js", "src/ui-format.js", "src/ui-model.js", "src/privacy-storage.js",
    "src/snapshot.js", "popup.css", "dashboard.css"
  ]) {
    fs.copyFileSync(path.join(root, file), path.join(output, file));
  }
  for (const file of ["painel.html", "painel.css", "painel.js", "cenario.js", "debug-worker.js"]) {
    fs.copyFileSync(path.join(root, "dev", "simulador", file), path.join(output, file));
  }
  for (const page of ["popup", "dashboard"]) {
    for (const ext of ["html", "js"]) {
      const file = page + "." + ext;
      const source = fs.readFileSync(path.join(root, file), "utf8");
      const debug = source.replace(/const PORTAL_URL = "[^"]+";/, 'const PORTAL_URL = chrome.runtime.getURL("painel.html");')
        .replaceAll("Abrir SIGAA", "Simulador")
        .replaceAll("Atualizar tudo", "Simular dados")
        .replaceAll("Atualizar faltas", "Simular faltas")
        .replace(">InfoSIGAA</h1>", ">InfoSIGAA · Local</h1>")
        .replace(">InfoSIGAA</strong>", ">InfoSIGAA · Local</strong>");
      if (debug.includes("https://sig.iffarroupilha.edu.br")) throw new Error("Link externo em " + file);
      fs.writeFileSync(path.join(output, file), debug);
    }
  }
  fs.writeFileSync(path.join(output, "manifest.json"), JSON.stringify(manifest, null, 2));
  return output;
}

if (require.main === module) console.log("Em chrome://extensions, carregue sem compactação a pasta\n" + build());
module.exports = build;
