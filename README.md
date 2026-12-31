# InfoSIGAA

![Painel do InfoSIGAA com matérias, notas, média, faltas e frequência fictícias](docs/assets/infosigaa-preview.png)

Extensão para Chrome que organiza notas, médias, faltas, frequência e mudanças recentes do SIGAA do IFFarroupilha em um painel local no navegador.

[![Última Release](https://img.shields.io/github/v/release/pedroSalles08/InfoSIGAA?label=release)](https://github.com/pedroSalles08/InfoSIGAA/releases/latest)
[![GitHub Pages](https://github.com/pedroSalles08/InfoSIGAA/actions/workflows/pages.yml/badge.svg)](https://github.com/pedroSalles08/InfoSIGAA/actions/workflows/pages.yml)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)](LICENSE)
[![Google Chrome](https://img.shields.io/badge/Google%20Chrome-suportado-4285F4?logo=googlechrome&logoColor=white)](https://pedrosalles08.github.io/InfoSIGAA/instalacao/)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-5f6368)](manifest.json)

> **Aviso de não afiliação:** o InfoSIGAA é um projeto independente, sem vínculo oficial com o SIGAA ou com o Instituto Federal Farroupilha. SIGAA e IFFarroupilha pertencem aos seus respectivos responsáveis.

**[Instalar o InfoSIGAA](https://pedrosalles08.github.io/InfoSIGAA/instalacao/)** · [Acessar o site](https://pedrosalles08.github.io/InfoSIGAA/) · [Política de privacidade](https://pedrosalles08.github.io/InfoSIGAA/privacidade/) · [Suporte](https://pedrosalles08.github.io/InfoSIGAA/suporte/)

## Navegação

- [Instalação e uso](#instalação-para-usuários)
- [Limitações conhecidas](#limitações-conhecidas) e [privacidade](#privacidade)
- [Arquitetura e tecnologias](#arquitetura-resumida)
- [Desenvolvimento e testes](#desenvolvimento-e-testes)
- [Empacotamento e Releases](#empacotamento-e-releases)

## Instalação para usuários

O Google Chrome é o único navegador oficialmente suportado no momento. A instalação é manual e requer uma sessão já autenticada no SIGAA do IFFarroupilha.

1. Acesse o **[guia oficial de instalação](https://pedrosalles08.github.io/InfoSIGAA/instalacao/)** e baixe o pacote ZIP preparado da versão atual.
2. Extraia o pacote em uma pasta permanente.
3. Abra `chrome://extensions`, ative o modo do desenvolvedor e escolha **Carregar sem compactação**.
4. Selecione a pasta extraída que contém o `manifest.json`.
5. Escolha o modo de privacidade e depois **Técnico integrado · anual** ou **Por disciplina**. Use **Escolher depois** para ver só as contagens. Para definir ou mudar a modalidade, abra **Configurações → Regra de frequência**. Quem já configurou o dispositivo mantém as preferências atuais.
6. Entre no SIGAA, abra o Portal do Discente e clique em **Atualizar faltas**. Para incluir as notas, use **Atualizar tudo**.

Não mova nem exclua a pasta enquanto a extensão estiver instalada. As atualizações também são manuais; o guia permanente explica como substituir os arquivos e recarregar a extensão sem criar outra instalação. Para usuários, o pacote correto é o indicado nessa página — não os arquivos automáticos “Source code” do GitHub.

## Funcionalidades e comportamento

- Usa a sessão do SIGAA que já está aberta no navegador; o login continua sendo feito diretamente no sistema da instituição.
- Lê as matérias do período e separa avaliações individuais, resultados semestrais, exame e média anual conforme a estrutura informada pelo SIGAA.
- Exibe um dashboard local em `dashboard.html`, aberto pelo popup, com boletim da coleta, lista comparativa de disciplinas e simuladores contextuais.
- Mantém o popup como consulta rápida autossuficiente, com resumo, busca, filtros, período em foco e cards expansíveis por disciplina; o dashboard concentra panorama, comparação, simuladores e controles avançados.
- O popup abre em **Faltas**. Use **Atualizar faltas** para consultar a chamada sem abrir Ver Notas. A opção **Notas** mostra os dados salvos e destaca **Atualizar tudo**, que consulta as duas fontes. Sem modalidade definida, o atalho no resumo de faltas abre diretamente a regra nas configurações.
- A soma usa apenas o total explícito de Frequência de cada turma. Zero e correções para baixo são válidos. Expanda a disciplina para comparar com Ver Notas e conferir as datas.
- O resumo separa turmas consultadas, leituras anteriores e pendências. Se uma turma desaparecer da lista, o painel mantém a última chamada conhecida da mesma matrícula e ano e marca a cobertura parcial.
- Uma turma sem ano confirmado não bloqueia atualizações das outras. O subtotal anual exclui leituras sem ano e a margem fica indisponível enquanto houver pendências.
- Se a linha de notas não corresponder às colunas do cabeçalho, o painel sinaliza a falha e mantém as notas anteriores. A chamada pode ser atualizada normalmente.
- No modo pessoal, mantém o último resultado válido em `chrome.storage.local` e compara cada atualização com o snapshot anterior.
- No modo compartilhado e em janelas anônimas, mantém dados acadêmicos apenas temporariamente durante a sessão atual do Chrome; o painel pode ser reaberto enquanto essa sessão estiver ativa.
- Oferece controle para limpar notas, frequência e histórico de mudanças sem alterar a sessão do SIGAA.
- Atualiza os dados somente quando o aluno abre o painel e solicita a coleta.
- Durante a atualização, bloqueia a interação nas abas do SIGAA da mesma sessão, mostra o andamento e oferece cancelamento. Cancelamento, recarga, timeout ou reinício não substituem o snapshot válido anterior.
- Destaca notas novas, alteradas ou removidas em relação ao snapshot anterior.
- Calcula projeções anuais pela regra `S1 × 0,40 + S2 × 0,60`; a média oficial continua sendo o valor fornecido pelo SIGAA.
- Permite cenários locais por soma, média simples ou média ponderada sem misturá-los aos dados oficiais.
- Em caso de sessão expirada, cancelamento ou falha total, mantém o último snapshot válido no armazenamento correspondente ao modo atual e orienta o usuário a entrar novamente.
- Se uma matéria falhar, registra o erro apenas nela e mantém o resultado das demais.
- No dashboard, ordene por mais faltas. No modo por disciplina também é possível ordenar pela margem ou filtrar os componentes no limite.

### Como interpretar as faltas

No [técnico integrado do IFFar](https://www.iffarroupilha.edu.br/component/k2/attachments/download/56548/85b5f1ba35da69d97318aafa979f5da4#page=13), a referência de 75% de presença considera o conjunto anual. O limite estimado é a soma das aulas previstas dividida por quatro, arredondada para baixo uma única vez. A margem é o limite menos as faltas. No modo por disciplina, o cálculo vale para cada componente separadamente. São estimativas em aulas, sem determinar aprovação.

Com 184 faltas em 1.280 aulas previstas, o consumo é de 57,5% do limite de 320 e a margem é de 136 aulas. No dashboard, compare esse consumo com o avanço da carga anual. Com 840 aulas ministradas, o ano avançou 65,63% e restam 440 aulas. Sem contagens completas de aulas ministradas, o avanço e as aulas restantes ficam indisponíveis. A presença atual considera somente as aulas ministradas. A simulação de mais 6 faltas projeta 190 e margem de 130, sem alterar a coleta.

Se a lista ou as chamadas estiverem incompletas, confira o subtotal e as datas anteriores. Se a carga em aulas estiver ausente ou incompatível, a extensão suspende a estimativa. Tente atualizar pela Turma Virtual quando houver divergência com a lista do Portal. A diferença global frente a Ver Notas exige as mesmas turmas nas duas fontes.

O **Histórico de faltas** separa o acumulado por data de aula das mudanças de total detectadas entre consultas. Na mesma turma e data, chamadas com quantidades diferentes entram no acumulado. Sem identificador da chamada, linhas com a mesma data e quantidade contam uma vez. O total explícito de Frequência continua valendo. Quando só o total é informado, as datas anteriores compatíveis ficam marcadas como não reconfirmadas. Se a soma delas ultrapassar o novo total, elas saem do acumulado.

A primeira leitura completa estabelece a base de comparação. Se entrar uma disciplina no mesmo ano, as mudanças anteriores continuam no histórico. A comparação anual recomeça com a nova lista completa. Atualizar novamente com o mesmo total não cria outra mudança. O histórico segue o modo de privacidade e é removido com **Limpar dados**.

### O que a extensão não faz

- Não faz login automaticamente nem solicita ou armazena senha.
- Não salva cookies manualmente.
- Não envia notas para um servidor próprio do projeto.
- Não faz verificações periódicas nem consulta o SIGAA sem uma atualização manual solicitada pelo aluno.
- Não envia notificações do sistema operacional.

## Limitações conhecidas

- O suporte oficial atual é restrito ao Google Chrome. Edge, Brave e Opera podem aceitar o pacote por usarem Chromium, mas não foram homologados; o pacote atual não é compatível com Firefox.
- O usuário precisa entrar manualmente no SIGAA antes de atualizar o painel.
- Instalação e atualizações são manuais enquanto o InfoSIGAA não está disponível em uma loja oficial.
- O escopo atual é o SIGAA do IFFarroupilha, conforme o domínio permitido no manifesto.
- A leitura depende da estrutura atual das páginas JSF/RichFaces. Mudanças no SIGAA podem exigir ajustes no parser e no fluxo de navegação.

## Privacidade

O InfoSIGAA usa somente a sessão já aberta no navegador e não possui backend para armazenar notas. No primeiro uso, a extensão pergunta se o dispositivo é pessoal ou compartilhado.

No modo pessoal, o último painel fica salvo no perfil do Chrome. No modo compartilhado, os dados acadêmicos ficam apenas na memória do navegador e podem ser reabertos enquanto a mesma sessão do Chrome estiver ativa; eles são eliminados quando o Chrome é encerrado ou a extensão é recarregada. Logout, cancelamento ou falha de atualização preservam o snapshot temporário anterior. Se uma atualização identificar outra matrícula, o painel anterior não é usado para comparar dados. Janelas anônimas sempre usam essa proteção temporária. O botão **Limpar dados** remove os dados da extensão, mas não encerra a sessão do SIGAA. Consulte a **[política de privacidade completa](https://pedrosalles08.github.io/InfoSIGAA/privacidade/)** para conhecer todos os cuidados recomendados.

## Arquitetura resumida

O fluxo principal usa apenas os módulos incluídos pelo manifesto e pelo pacote de distribuição:

1. O usuário entra no SIGAA e abre uma página do sistema.
2. O popup ou o dashboard envia ao service worker o escopo da coleta manual escolhida.
3. O service worker seleciona a aba SIGAA de origem, bloqueia a interação nas abas da mesma sessão e garante que exista apenas uma atualização por vez.
4. O módulo de busca entra nas Turmas Virtuais e consulta Frequência e, na coleta completa, Ver Notas, com a sessão existente.
5. O parser transforma formulários e HTML do SIGAA no modelo acadêmico v4 sem inferir fechamento de semestre ou fórmulas de avaliações.
6. A matrícula atual é validada antes de qualquer comparação para impedir mistura entre alunos.
7. O resultado é salvo localmente no modo pessoal ou temporariamente no modo compartilhado e então renderizado no dashboard e nos cards do popup.

| Caminho | Responsabilidade |
| --- | --- |
| `manifest.json` | Declara o popup, o service worker, o bloqueio das páginas SIGAA, as permissões e o domínio autorizado. |
| `dashboard.html`, `dashboard.css`, `dashboard.js` | Boletim da coleta, disciplinas comparáveis, detalhes e simuladores contextuais. |
| `popup.html`, `popup.css`, `popup.js` | Consulta rápida por disciplina, busca, filtros, período, atualização, privacidade e abertura do dashboard. |
| `src/academic-model.js` | Define valores acadêmicos, disponibilidade, cálculos anuais 40%/60% e estimativas de frequência. |
| `src/attendance-ui.js`, `src/attendance-ui.css` | Resumo de faltas, barras e detalhes compartilhados pelas duas telas. |
| `src/ui-model.js` | Centraliza nomes, estados, foco semestral, avaliações compactas, filtros e métricas usados pelas duas interfaces. |
| `src/background.js` | Coordena atualização, progresso, cancelamento, timeout, bloqueio das abas e abertura do dashboard. |
| `src/sigaa-lock.js` | Bloqueia interação em todos os frames do SIGAA durante a coleta e mostra o progresso. |
| `src/privacy-storage.js` | Centraliza preferências, modo pessoal/compartilhado, migração, identidade e limpeza dos dados acadêmicos. |
| `src/sigaa-fetcher.js` | Faz as requisições autenticadas, percorre matérias e trata falhas de sessão ou de matéria. |
| `src/sigaa-parser.js` | Interpreta páginas, formulários, avaliações, resultados semestrais, média anual e totais de frequência. |
| `src/snapshot.js` | Mescla atualizações e identifica mudanças por identificadores semânticos. |
| `tests/` | Reúne testes locais de fumaça com fixtures sintéticas. |
| `website/` | Contém o site estático publicado separadamente no GitHub Pages. |

### Por que JSF/RichFaces é um desafio

O SIGAA utiliza JSF/RichFaces, então a integração não se resume a consumir uma API JSON. Parte da navegação ocorre por formulários e requisições `POST`; alguns links visuais representam submissões que carregam parâmetros específicos.

A extensão precisa preservar campos e estados do formulário, como `javax.faces.ViewState`, para reproduzir esse fluxo dentro da sessão existente. O parser também precisa reconhecer estruturas HTML que podem variar entre o Portal do Discente, a Turma Virtual e a tabela de notas.

## Tecnologias

- JavaScript, HTML e CSS, sem framework de interface.
- Chrome Extensions Manifest V3, Chrome Storage API e APIs de abas e scripting.
- Node.js para os testes locais e PowerShell para o empacotamento.
- GitHub Actions para publicação do site e das Releases; GitHub Pages para o website.
- JSF/RichFaces como tecnologia do sistema integrado.

## Desenvolvimento e testes

### Simular notas e faltas sem login

Na raiz do projeto, com Node.js 18 ou superior, execute `node scripts/build-debug.js`. Em `chrome://extensions`, ative **Modo do desenvolvedor**, clique em **Carregar sem compactação** e selecione **build/infosigaa-debug**. O Chrome abre o painel na primeira instalação. Para voltar, use **Detalhes → Opções da extensão** em **InfoSIGAA • Simulador local**.

1. Escolha uma disciplina, edite os valores e clique em **Aplicar simulação** antes de trocar de disciplina. O popup ao lado e o dashboard usam o mesmo cenário salvo.
2. Experimente **No limite** e **Acima do limite**. Esses atalhos aumentam as aulas ministradas se necessário. Deixe **Faltas** vazio para simular falha na chamada. A leitura anterior, quando disponível, é preservada. O valor de **Faltas em Ver Notas** continua separado.
3. Em **Notas**, um zero conta como nota lançada. Uma avaliação vazia fica pendente. O simulador calcula cada semestre pela média simples da prova e do trabalho e a anual pelos pesos de 40% e 60%. Você pode preencher os resultados manualmente.
4. Abra o dashboard e aplique outra simulação para conferir as mudanças. **Restaurar exemplos** reinicia os dados das três disciplinas e a comparação.
5. Em **Cenário**, selecione **14 turmas · 184 faltas**, clique em **Carregar** e escolha o integrado nas configurações do popup. Confira a diferença de +42 frente às 142 faltas de Ver Notas. No dashboard, simule mais 6 aulas. Depois, reduza a primeira chamada de 15 para 13 e confira a mudança de −2 no histórico.
6. Com 1.280 aulas previstas e 840 ministradas, simule 440 faltas adicionais e depois tente 441. A segunda tentativa deve mostrar o intervalo permitido. Sem a contagem completa de aulas ministradas, a simulação usa apenas a carga prevista menos as faltas registradas como teto.

Cada cenário substitui a simulação e seu histórico. Experimente também o início do ano, a cobertura incompleta (12 consultas, uma leitura anterior e uma pendência), a turma sem ano, a correção de 184 para 182, as chamadas no mesmo dia (2, 3 e uma repetição de 2), a entrada da 14ª disciplina, o limite atingido (300 de 300) e o encerramento da carga anual. No último caso, não há mais aulas para simular.

Esta cópia usa armazenamento próprio em modo pessoal e substitui a coleta pelo painel. Ela testa a interface e os cálculos sem consultar o SIGAA. Após editar o código, repita o comando, recarregue a extensão de teste no Chrome e reabra o painel.

Na volta às aulas, confira manualmente a lista anual e a soma das chamadas turma por turma. Verifique se a carga está em aulas, se o HTML real identifica cada turma e se as datas e os totais correspondem ao SIGAA. O simulador e os testes com HTML sintético não verificam essas condições reais.

Para distribuição, use somente o ZIP gerado por `scripts/package-extension.ps1`. A pasta `build/` é ignorada pelo Git e os arquivos em `dev/simulador/` ficam fora da lista de publicação.

### Executar a extensão localmente

Clone o repositório e carregue sua raiz como extensão descompactada:

```bash
git clone https://github.com/pedroSalles08/InfoSIGAA.git
cd InfoSIGAA
```

Depois, abra `chrome://extensions`, ative o modo do desenvolvedor, clique em **Carregar sem compactação** e selecione o diretório clonado. Não há etapa de build nem dependências de runtime para instalar.

### Executar os testes

Com Node.js instalado, execute todos os testes de fumaça existentes:

```bash
node tests/debug-smoke.js
node tests/attendance-smoke.js
node tests/attendance-fetch-smoke.js
node tests/popup-view-smoke.js
node tests/popup-ui-smoke.js
node tests/parser-smoke.js
node tests/academic-model-smoke.js
node tests/ui-model-smoke.js
node tests/dashboard-smoke.js
node tests/teacher-fetch-smoke.js
node tests/snapshot-smoke.js
node tests/active-page-smoke.js
node tests/session-expiry-smoke.js
node tests/privacy-storage-smoke.js
node tests/manual-refresh-smoke.js
node tests/cancel-refresh-smoke.js
node tests/identity-isolation-smoke.js
node tests/privacy-ui-smoke.js
node tests/fixtures-privacy.js
node tests/website-smoke.js
node tests/package-smoke.js
```

Eles verificam parsing de páginas e formulários, classificação acadêmica, disponibilidade dos valores, fórmula 40%/60%, totais e estimativas de frequência, comparação e mesclagem de snapshots, migração v3→v4, atualização manual, bloqueio e cancelamento, expiração de sessão, modos de armazenamento, isolamento entre matrículas, interface do dashboard, privacidade das fixtures, estrutura do website e conteúdo do pacote. São testes locais de fumaça, não uma afirmação de cobertura completa nem uma suíte end-to-end no SIGAA real.

As fixtures públicas são pequenas e sintéticas. Capturas reais usadas para diagnóstico devem ficar em `fixtures/private/`, diretório ignorado pelo Git, e nunca devem ser publicadas com nome, matrícula, cookies, `ViewState` real ou outras informações pessoais.

## Empacotamento e Releases

O script PowerShell lê a versão do `manifest.json`, copia somente os arquivos necessários à extensão, confere o conteúdo do ZIP e gera o checksum SHA-256 ao lado do pacote:

```powershell
./scripts/package-extension.ps1 -ExpectedTag vX.Y.Z
```

Substitua `vX.Y.Z` pela tag correspondente à versão do manifesto. Os artefatos locais são criados em `dist/`:

```text
dist/InfoSIGAA-Chrome-vX.Y.Z.zip
dist/InfoSIGAA-Chrome-vX.Y.Z.zip.sha256
```

O workflow `release-extension.yml` é acionado por tags no formato `vX.Y.Z`, executa os testes de fumaça, rejeita divergências entre a tag e a versão do manifesto, empacota a extensão e publica o ZIP e seu checksum em uma GitHub Release. Esse processo valida Releases; o repositório ainda não possui um workflow de CI geral para pushes e pull requests.

## Site e suporte

O site é estático, multipágina e independente da extensão. Ele é publicado pelo workflow `pages.yml` e reúne o **[guia de instalação](https://pedrosalles08.github.io/InfoSIGAA/instalacao/)**, a **[política de privacidade](https://pedrosalles08.github.io/InfoSIGAA/privacidade/)** e a página de **[suporte](https://pedrosalles08.github.io/InfoSIGAA/suporte/)**.

Para relatar um problema, descreva a mensagem exibida e o comportamento esperado, sem enviar senha, cookies, HTML integral do SIGAA ou capturas com dados pessoais.

## Licença

O InfoSIGAA é distribuído sob a [licença MIT](LICENSE).
