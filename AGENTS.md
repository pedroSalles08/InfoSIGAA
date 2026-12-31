# InfoSIGAA

Responda em português. Para o técnico integrado do IFFar, priorize o total anual das chamadas de cada turma. O boletim pode estar defasado. Mantenha as notas acessíveis.

## Fluxo de trabalho

1. Confira `git status -sb`, `git remote -v` e `git fetch origin`. Leia a tarefa solicitada, o `README.md` e as partes relevantes de `context.md`. Preserve alterações de terceiros, inclusive as ainda sem commit.
2. Prefira a branch padrão `main`. Nela, atualize com `git pull --ff-only origin main` antes de editar. Faça uma mudança coerente por vez, teste e revise o diff. Inclua no commit somente os arquivos e trechos da mudança.
3. **A cada mudança concluída, faça commit e push para o GitHub** em [pedroSalles08/InfoSIGAA](https://github.com/pedroSalles08/InfoSIGAA). O responsável autorizou esses pushes. Na `main`, use `git push origin main`. Confira o SHA remoto e informe o link do commit, testes e pendências.
4. Se precisar de outra branch, envie cada commit com `git push -u origin HEAD` e integre o trabalho validado à `main` preservando os commits (fast-forward ou merge). Confirme com `git fetch origin` e `git merge-base --is-ancestor <sha> origin/main`. Para contar no perfil, use o e-mail Git já vinculado a `pedroSalles08`. O push isolado em uma branch secundária não basta.
5. Sem push forçado, troca da branch padrão ou inclusão de mudanças alheias. Em conflito ou bloqueio, preserve o trabalho e explique o que falta. Tags, releases, loja e deploy exigem autorização específica. Alterar `website/` ou `.github/workflows/pages.yml` na `main` dispara publicação do site.
6. Ao concluir cada tarefa, termine a resposta com **Prompt para o próximo chat**. Escreva um bloco curto, pronto para copiar, com o que foi feito e validado, os arquivos ou commits relevantes e as pendências. Oriente o próximo agente a ler o `AGENTS.md` e descreva o objetivo e os critérios de aceite da próxima etapa.

## Desenvolvimento e validação

- Extensão Chrome MV3 em JavaScript puro. `src/sigaa-fetcher.js` e `src/sigaa-parser.js` leem o SIGAA. `src/snapshot.js` e `src/privacy-storage.js` cuidam dos dados. Compartilhe regras entre `popup.*` e `dashboard.*` pelos modelos de `src/`.
- Coleta manual. Preserve o último resultado válido em falhas e cancelamentos. Isole matrículas, anos e modos de privacidade. Use dados sintéticos. Nunca envie capturas reais, credenciais ou dados acadêmicos ao GitHub.
- Na raiz, use Node.js 18+. Rode os testes afetados e cubra regressões. O teste de pacote é separado, requer `pwsh` e recria o ZIP em `dist/` com `node tests/package-smoke.js`.
- Para UI, valide no navegador. Com o simulador presente, rode `node scripts/build-debug.js` e carregue `build/infosigaa-debug/` como extensão sem compactação em perfil de teste. Diferencie simulação, teste do parser e validação real.

Suíte local em Bash, exceto empacotamento

```bash
(
  set -e
  for f in tests/*-smoke.js tests/fixtures-privacy.js; do
    [ "$f" = tests/package-smoke.js ] || node "$f"
  done
)
```
