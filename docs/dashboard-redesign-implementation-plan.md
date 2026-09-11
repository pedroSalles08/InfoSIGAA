# Plano de redesign e implementação do dashboard

Data da reinspeção: 7 de setembro de 2026.

Referência de produto: [`dashboard-information-architecture-handoff.md`](./dashboard-information-architecture-handoff.md).

Este plano parte das decisões já fechadas no handoff. Ele define a composição visual, o comportamento responsivo, os contratos técnicos, a ordem de implementação e os critérios de aceite. Não reabre a arquitetura de informação nem as alternativas descartadas.

## 1. Resultado pretendido

Transformar o dashboard em uma **folha de acompanhamento acadêmico comparativa**: primeiro o aluno entende a confiabilidade e a novidade da coleta; em seguida compara todas as disciplinas numa lista estável; por fim aprofunda uma única disciplina e, se quiser, abre uma simulação claramente separada dos dados oficiais.

A página deve deixar de parecer uma sequência de dashboards independentes. Boletim da coleta, disciplinas e ferramentas passam a formar um único fluxo de leitura.

## 2. Diagnóstico do estado atual

### O que já pode ser aproveitado

- A identidade escura e monocromática está consolidada em `src/ui-tokens.css`.
- O dashboard já usa os modelos acadêmicos semânticos de S1, S2, média anual, situação, exame e valores não classificados.
- O modelo já distingue `available`, `not_informed` e `not_exposed`, embora a interface ainda reduza os dois últimos a “Não informado”.
- O cálculo anual 40%/60% e os modos de cenário já existem em `src/academic-model.js` e `dashboard.js`.
- A ordem original das disciplinas é preservada.
- O popup já contém padrões reaproveitáveis de busca, filtro, chave estável de disciplina e controle de uma expansão por vez.
- Atualização manual, cancelamento, privacidade pessoal/compartilhada e isolamento por matrícula já possuem infraestrutura testada.
- A suíte atual está verde: 16 testes smoke passaram nesta reinspeção.

### O que contradiz o handoff

| Estado atual | Destino fechado |
| --- | --- |
| Cinco cartões de métricas no resumo | Boletim contextual da coleta |
| Frequência em seção própria, com percentuais derivados | Faltas na linha e números diretos na expansão |
| Mudanças em seção permanente | Mudanças dentro do boletim |
| Cards grandes com docentes, frequência e situação comum | Linhas compactas alinhadas para comparação |
| Os dois semestres completos na expansão | Semestre em foco detalhado; outro semestre compacto |
| `Visão anual` como período | Apenas 1º ou 2º semestre |
| Calculadoras globais e seleção duplicada de disciplina | Ação `Simular` dentro da disciplina expandida |
| `Resultado no SIGAA` genérico visível | Campo removido da interface |
| Todos os indisponíveis como “Não informado” | Vocabulário específico por disponibilidade |
| Mais de uma disciplina pode ficar aberta | Uma expansão controlada por vez |
| Não há busca no dashboard | Busca por nome ou código |

### Lacunas técnicas descobertas

1. **Integridade da coleta:** `updatedAt` é global, mas uma atualização de página ativa pode substituir apenas uma disciplina. Hoje o horário pode sugerir atualização integral.
2. **Histórico da comparação:** o snapshot salvo não registra a data-base da comparação. Uma lista vazia de mudanças pode significar tanto primeira coleta quanto nenhuma mudança.
3. **Falha total:** o snapshot válido é corretamente preservado, mas a tentativa que falhou não deixa um comprovante durável para o boletim e para os estados das linhas.
4. **Mudanças fora do contrato:** o comparador semântico inclui exame, resultado anual genérico e dados não classificados, mas o handoff não os inclui no boletim.
5. **Faltas ausentes das mudanças:** diferenças em `summary.faltas` são guardadas em `summaryChanges`, mas não entram na coleção de mudanças renderizada.
6. **Semestre automático:** a preferência atual admite `0` e não distingue “sem escolha manual” de “Visão anual”, impedindo a regra automática S2 → S1.
7. **Configurações de simulação:** ainda não existe persistência por disciplina/ano nem separação entre configuração persistente e hipótese efêmera.
8. **Docentes:** a coleta ainda faz uma requisição ao atestado de matrícula exclusivamente para obter docentes.

## 3. Direção visual

### Conceito

**Boletim de acompanhamento, não mosaico de KPIs.** A página adota o rigor visual de uma pauta/folha de chamada: nomes à esquerda, valores acadêmicos em colunas estáveis, números tabulares e regras horizontais discretas. A profundidade aparece sob a própria linha, sem criar outro card solto.

A escolha distintiva será a **régua de integridade da coleta**: uma linha/rail curta no boletim e nos estados excepcionais conecta visualmente coleta, dado preservado e disciplina afetada. Ela codifica procedência e idade do dado; não é decoração. Toda a ousadia visual fica nesse elemento. O restante permanece silencioso e preciso.

### Paleta e superfícies

Preservar os tokens e a identidade existentes:

- Fundo grafite — `#171717`.
- Superfície principal — `#202020`.
- Superfície interna — `#252525`.
- Texto principal — `#ececec`.
- Texto secundário — `#a3a3a3`.
- Estados semânticos existentes — verde `#6fcf97`, âmbar `#e6ad55`, vermelho `#ef7777` e cinza informativo `#b8c0cc`.

Não adicionar gradientes, sombras pesadas, glassmorphism ou uma cor de marca nova. Cor semântica nunca aparece sem texto ou ícone correspondente.

### Tipografia

- Manter a pilha nativa atual (`Segoe UI`/system-ui) para não alterar a identidade nem criar dependência de rede.
- Usar pesos e tamanhos, não novas famílias, para formar a hierarquia: título 24 px; seção 19–20 px; disciplina 14–15 px; rótulos 10,5–11,5 px; corpo 13–14 px.
- Aplicar `font-variant-numeric: tabular-nums` aos resultados, médias, faltas, datas e valores anterior/atual.
- Reservar caixa alta e tracking apenas a rótulos utilitários curtos. Situações vindas do SIGAA preservam o texto original.

### Espaçamento e forma

- Manter container máximo próximo dos atuais 1180 px.
- Reduzir a distância entre blocos principais; a hierarquia virá de regras, alinhamento e espaço, não de caixas empilhadas.
- Preservar raios de 7 px em controles e 10 px em painéis. Linhas da lista compartilham um único invólucro, evitando “um card por matéria”.
- Conservar transições de 120–180 ms apenas em expansão, hover e troca de ferramenta; respeitar `prefers-reduced-motion`.

### Autocrítica da direção

Uma proposta inicial baseada em “cards de status + tabela” repetiria o dashboard genérico atual e reintroduziria a rigidez explicitamente descartada. A direção foi revisada para uma lista semântica responsiva, com colunas alinhadas apenas quando há espaço. A régua de integridade é específica do problema do InfoSIGAA: ela mostra de onde e de quando vem o dado, em vez de simular prioridade acadêmica.

## 4. Composição da página

```text
┌ InfoSIGAA · modo/última tentativa             Abrir SIGAA  Atualizar ┐
└───────────────────────────────────────────────────────────────────────┘

┌ BOLETIM DA COLETA ───────────────────────────────────────────────────┐
│ ● 10 disciplinas atualizadas; 2 exibem dados anteriores.            │
│   Física · atualização falhou · dados de 28/08                       │
│   Química · atualização falhou · dados de 28/08          [detalhes] │
│   4 mudanças em 3 disciplinas desde 28/08                           │
│   Física · Projeto Integrador: 5,5 → 6,2              [ir à matéria] │
└───────────────────────────────────────────────────────────────────────┘

  Disciplinas                                   1º semestre | 2º semestre
  [ Buscar por nome ou código...                                      ]
  ┌───────────────────────────────────────────────────────────────────┐
  │ Disciplina          Resultado S2     Média anual    Faltas   Estado│
  ├───────────────────────────────────────────────────────────────────┤
  │ Física                    6,2             6,8          4    Mudança│
  ├───────────────────────────────────────────────────────────────────┤
  │ Programação Web II       Ainda não       Ainda não     8          │
  ├───────────────────────────────────────────────────────────────────┤
  │ Química                  7,1             7,0          6    Dados… │
  │ ┌ detalhes da disciplina em foco                                 │
  │ │ avaliações S2 | referência S1 | dados anuais e faltas          │
  │ │                                                [Simular]        │
  │ │ ┌ ferramenta contextual, separada dos dados oficiais           │
  │ └─┴────────────────────────────────────────────────────────────── │
  └───────────────────────────────────────────────────────────────────┘
```

### 4.1. Cabeçalho

- Manter marca, modo de privacidade, abertura do SIGAA, atualização e cancelamento.
- O horário deixa de declarar implicitamente que todos os dados foram atualizados. Exibir a última tentativa e deixar o boletim explicar alcance e integridade.
- Mover o seletor de semestre para o cabeçalho da lista de disciplinas, junto da explicação de que resultados informados podem mudar.
- Manter o status operacional com `aria-live` para progresso, cancelamento e erros transitórios. Ele não substitui o boletim persistido.

### 4.2. Boletim da coleta

Renderizar uma única composição adaptativa a partir do comprovante da coleta:

- **Sem snapshot:** “Primeira coleta necessária”, com ação principal `Atualizar`.
- **Primeira coleta completa:** integridade + “ainda não há comparação”.
- **Completa, sem mudanças:** integridade + ausência de mudanças desde a data-base.
- **Completa, com mudanças:** integridade + contagem factual + lista curta agrupada por disciplina.
- **Parcial:** quantas foram atualizadas, quais preservaram dados anteriores e quais puderam ser comparadas.
- **Falha total:** tentativa falhou; snapshot anterior permanece identificado pela data.

Mostrar até cinco mudanças inicialmente. `Ver todas as N mudanças` expande a própria área, sem criar uma seção paralela. Cada grupo de disciplina é acionável: limpa uma busca incompatível, expande a disciplina, rola até ela e move o foco para seu título.

O boletim usa frase completa como informação principal. Contagens só aparecem quando explicam integridade ou novidade.

### 4.3. Cabeçalho e controles da lista

- Título `Disciplinas` e contagem discreta de resultados da busca.
- Campo de busca por nome normalizado, título original e código; não buscar por docentes.
- Seletor com apenas `1º semestre` e `2º semestre`.
- Texto geral próximo ao seletor: “Resultados informados pelo SIGAA podem mudar durante o semestre.”
- Sem filtros por nota, risco, presença ou faltas e sem ordenação automática.

### 4.4. Linha compacta

Ordem visual em desktop:

1. nome da disciplina;
2. resultado informado do semestre em foco;
3. média anual no SIGAA;
4. faltas no SIGAA;
5. situação excepcional ou marcador factual;
6. controle de expansão.

Regras:

- Dar maior peso e largura ao resultado do semestre em foco.
- Manter média anual visível, com peso secundário.
- Exibir `CURSANDO` e `MATRICULADO` somente na expansão. Qualquer outro valor aparece cru na linha.
- Estados `Mudança`, `Atualização falhou` e `Dados de dd/mm` são textuais e não mudam a ordem.
- Não exibir docentes, frequência percentual, risco, presença, progresso ou resultado anual genérico.
- A linha inteira pode acionar a expansão, mas controles internos continuam independentes e acessíveis.

### 4.5. Expansão

A expansão controlada é um painel associado por `aria-controls`; abrir uma disciplina fecha a anterior. Trocar o semestre preserva a disciplina aberta e atualiza o conteúdo no lugar.

Ordem do conteúdo:

1. aviso de falha/dado preservado com data, quando aplicável;
2. avaliações individuais do semestre em foco;
3. resultado informado do semestre em foco;
4. resultado do outro semestre em uma linha compacta;
5. média anual no SIGAA;
6. situação no SIGAA;
7. nota do exame, somente se o campo foi exposto;
8. “N faltas registradas · X aulas ministradas de Y previstas”;
9. ação `Simular`.

Se o campo de exame foi exposto e está vazio, exibir `Exame — Ainda não informado`. Se não foi exposto, omitir a linha. Dados técnicos de evidência e campos `unclassified` ficam fora da interface principal.

### 4.6. Simulação contextual

`Simular` abre uma área interna visualmente separada por rótulo e superfície. Ela possui dois modos:

- **Média anual:** S1 oficial somente leitura, `Meta da simulação` editável e resultado condicional (“Para atingir a meta 7 neste cenário, S2 precisaria ser 6,5.”). Relembrar que S1 pode mudar.
- **Avaliações:** avaliações conhecidas pré-preenchidas, composição selecionável, pesos quando necessários e próxima avaliação hipotética opcional.

Separação visual dentro do simulador:

- valor copiado do SIGAA: rótulo `Do SIGAA`, somente leitura inicialmente;
- valor alterado no cenário: rótulo `Hipótese neste cenário`;
- resultado produzido: rótulo `Cálculo do InfoSIGAA`.

Editar um valor cria uma hipótese local sem alterar o objeto acadêmico. Fechar ou trocar de disciplina descarta notas hipotéticas e resultados calculados. Persistem apenas composição, pesos/estrutura e meta por `ano + courseId`.

## 5. Comportamento responsivo

### Desktop — 900 px ou mais

- Linha em grid com colunas compartilhadas entre cabeçalho e matérias.
- Boletim pode usar texto principal à esquerda e resumo das exceções à direita, sem virar dois cards.
- Expansão em duas zonas: avaliações em maior largura; fatos anuais/frequência numa coluna estreita. Simulador ocupa a largura da linha.

### Tablet — 620 a 899 px

- Nome ocupa a primeira linha; resultado, média e faltas formam uma segunda grade de três colunas.
- Estado factual aparece abaixo do nome ou após os valores.
- Expansão e simulador passam a uma coluna.

### Mobile — até 619 px

- Busca e seletor empilham, com alvos mínimos de 44 px.
- Cada disciplina vira uma mini-grade: nome em largura total; três métricas rotuladas abaixo; estado em linha própria.
- Não usar rolagem horizontal e não truncar o dado principal. Nomes podem quebrar em até duas linhas na lista e ficam completos na expansão.
- Mudanças usam blocos anterior/atual empilhados, evitando setas espremidas.

## 6. Contratos de dados e persistência

### 6.1. Comprovante da coleta

Criar um registro versionado separado do snapshot acadêmico, salvo na mesma política de armazenamento do modo atual:

```js
{
  schemaVersion: 1,
  attemptedAt: "ISO date",
  finishedAt: "ISO date | null",
  outcome: "complete | partial | failed | cancelled",
  scope: "all | single_course",
  snapshotAt: "ISO date | null",
  comparisonBaseAt: "ISO date | null",
  updatedCourseIds: [],
  preservedCourseIds: [],
  failedCourses: [{ courseId, message }],
  comparableCourseIds: []
}
```

- Em modo pessoal, salvar em `chrome.storage.local`; em modo compartilhado/anônimo, em `chrome.storage.session`.
- Uma falha total ou cancelamento atualiza apenas o comprovante, nunca substitui o snapshot válido.
- Uma coleta parcial mantém `updatedAt` por disciplina e identifica explicitamente dados preservados.
- Uma atualização de disciplina ativa usa `scope: "single_course"`; o dashboard nunca a descreve como coleta completa.
- Snapshots antigos sem comprovante recebem mensagem conservadora: “Dados coletados em [data]. Atualize para verificar a integridade da coleta.” Não inferir primeira coleta nem ausência de mudanças.

### 6.2. Mudanças permitidas

Centralizar a geração de eventos em uma whitelist:

- `assessment`;
- `semester_result` de S1/S2;
- `annual_average`;
- `annual_situation`;
- `summary.faltas`.

Excluir exame, resultado anual genérico, `unclassified`, aulas ministradas/previstas, percentuais, docentes, nome/código, parser e simulações. Registrar disponibilidade anterior/atual para que `Ainda não informado` e `Não disponível` não sejam fundidos. Evitar eventos duplicados de média/situação presentes tanto em `performance` quanto em `summary`.

### 6.3. Preferência de semestre

- Tratar valores legados `0` como preferência ausente, sem renderizar opção anual.
- Criar resolução compartilhada: preferência manual 1/2 vence; sem preferência, usar S2 se houver resultado ou avaliação disponível, senão S1.
- Persistir somente a escolha manual por ano.
- Popup e dashboard usam a mesma função de resolução e se atualizam via `storage.onChanged`.

### 6.4. Configuração das simulações

Criar chave versionada própria, com armazenamento pessoal ou temporário conforme o contexto:

```js
{
  schemaVersion: 1,
  byYearAndCourse: {
    "2026:courseId": {
      composition: "simple | weighted | sum",
      weightsBySourceKey: {},
      target: 7
    }
  }
}
```

Não persistir valores editados, avaliações hipotéticas, resultado calculado ou indicação de “necessário”. `Limpar dados` e troca para modo compartilhado também removem essas configurações do local apropriado.

## 7. Plano de implementação

### Fase 1 — contratos puros e fixtures

Arquivos principais: `src/ui-model.js`, `src/snapshot.js`, `src/privacy-storage.js`, `src/sigaa-fetcher.js` e testes.

- Implementar comprovante de coleta e armazenamento conforme privacidade.
- Fazer o fluxo de coleta declarar escopo, disciplinas atualizadas, preservadas, falhas e data-base.
- Corrigir a whitelist de mudanças e incluir faltas.
- Adicionar formatador de disponibilidade e view-model do boletim/linha.
- Implementar resolução automática do semestre sem `0` visível.
- Criar fixtures para completa, parcial, primeira coleta, falha total e snapshot legado.

Critério de saída: toda frase estrutural do boletim e todo estado de linha podem ser obtidos de funções puras, sem depender do DOM.

### Fase 2 — esqueleto visual e boletim

Arquivos principais: `dashboard.html`, `dashboard.css`, `dashboard.js`.

- Simplificar cabeçalho e mover seletor para a lista.
- Remover métricas, frequência e mudanças como seções independentes.
- Implementar o boletim adaptativo e navegação das mudanças para disciplinas.
- Aplicar tokens, régua de integridade, tipografia numérica e estados com texto.
- Implementar vazios e falhas sem apagar snapshot válido.

Critério de saída: antes de chegar às disciplinas, a página responde se a coleta é confiável, de quando é e o que mudou.

### Fase 3 — lista comparativa e expansão

Arquivos principais: `dashboard.html`, `dashboard.css`, `dashboard.js`, `src/ui-model.js`.

- Implementar busca por nome/código sem alterar ordem.
- Renderizar grid responsivo de linhas, cabeçalho de colunas e situações excepcionais.
- Controlar expansão única por `courseId`, com estado efêmero.
- Renderizar semestre em foco completo, outro compacto, fatos anuais, exame e números de aulas/faltas.
- Remover docentes, presença, percentuais, `Resultado no SIGAA` e dados não classificados da camada principal.

Critério de saída: é possível comparar todas as matérias sem abrir nada; abrir uma matéria não duplica o dashboard nem permite uma segunda abertura simultânea.

### Fase 4 — simuladores contextuais

Arquivos principais: `dashboard.js`, `src/academic-model.js` se necessário, `src/privacy-storage.js` e testes.

- Mover projeção anual e cenário para a expansão.
- Pré-preencher avaliações e S1 por disciplina sem mutar `currentData`.
- Implementar identificação visual de oficial, hipótese e cálculo.
- Persistir apenas configuração por ano/disciplina.
- Mostrar cálculo de próxima avaliação somente quando os dados forem suficientes.
- Revisar todas as frases para linguagem condicional.

Critério de saída: nenhuma hipótese sobrevive como nota nem afeta lista, mudanças, alertas ou snapshot.

### Fase 5 — alinhamento do popup e remoção dos docentes

Arquivos principais: `popup.html`, `popup.js`, `src/ui-model.js`, `src/sigaa-fetcher.js`, testes e documentação.

- Remover `Anual` do seletor do popup e compartilhar a nova resolução inicial.
- Remover docentes e o resultado anual genérico do popup.
- Retirar a requisição do atestado de matrícula e os helpers usados apenas para docentes.
- Manter parsers históricos somente se houver motivo de investigação; não chamá-los na coleta normal.
- Atualizar manifesto/descrições e `context.md` para não prometer frequência derivada no dashboard.

Critério de saída: dashboard e popup não divergem nos conceitos removidos; a coleta completa faz uma requisição a menos.

### Fase 6 — QA e endurecimento

- Teclado: busca, seletor, boletim acionável, expansão e simuladores em ordem lógica.
- Leitor de tela: nomes acessíveis, `aria-expanded`, `aria-controls`, regiões rotuladas e mudanças anunciadas sem duplicação.
- Foco: ao navegar do boletim, focar a disciplina; ao fechar, devolver foco ao acionador.
- Movimento reduzido: expansão instantânea e sem animações residuais.
- Responsividade: 320, 480, 768, 1024 e 1440 px; nomes longos, 1, 12 e muitas disciplinas.
- Contraste: texto, bordas, foco e estados semânticos conforme WCAG AA quando aplicável.
- Desempenho: um único listener delegado para a lista; re-render limitado ao boletim/lista afetada; sem biblioteca externa.

Critério de saída: testes automatizados verdes, inspeção visual em todos os breakpoints e nenhum guardrail do handoff violado.

## 8. Matriz mínima de testes

### View-model e snapshot

- primeira coleta versus nenhuma mudança;
- coleta completa, parcial, de disciplina única, falha total e cancelada;
- lista exata de disciplinas atualizadas/preservadas/falhas;
- mudança nova, alterada e removida nos campos permitidos;
- faltas entram; exame, aulas, docentes, resultado genérico e `unclassified` não entram;
- `not_informed` e `not_exposed` produzem textos diferentes;
- situação comum é omitida na linha e situação desconhecida é reproduzida.

### Semestre

- preferência manual S1 e S2;
- valor legado `0` tratado como ausente;
- escolha automática de S2 por resultado;
- escolha automática de S2 por avaliação mesmo sem resultado;
- fallback para S1;
- sincronização popup/dashboard sem trocar preferência já definida.

### Dashboard

- boletim para cada estado da coleta;
- limite inicial e expansão de muitas mudanças;
- clique em mudança encontra, expande e foca a disciplina mesmo com busca ativa;
- busca por nome sem acento, título original e código;
- ordem permanece a do SIGAA;
- somente uma expansão aberta;
- troca de semestre atualiza linha e detalhe sem confundir média anual;
- exame disponível, ainda não informado e não exposto;
- estados vazios: sem snapshot, sem disciplinas, sem avaliações e sem resultados;
- atualização em progresso, cancelada, parcial e falha com snapshot anterior.

### Simulações e privacidade

- fórmula anual 40%/60% e limites 0–10;
- média simples, ponderada e soma;
- pesos por `sourceKey`, não por índice visual;
- hipóteses nunca mutam snapshot nem mudança;
- apenas configuração é restaurada;
- configurações locais em modo pessoal e temporárias em compartilhado/anônimo;
- `Limpar dados` remove snapshot, comprovante e configurações.

### Regressão

- toda a suíte smoke existente;
- pacote MV3 válido;
- coleta/cancelamento e isolamento por matrícula preservados;
- ausência de gradientes e copy promocional;
- docentes não aparecem e a coleta não abre o atestado.

## 9. Riscos e mitigação

| Risco | Mitigação |
| --- | --- |
| Chamar dados preservados de atuais | Comprovante separado + `updatedAt` por disciplina + marcador textual |
| Perder histórico válido numa falha | Nunca substituir snapshot em falha/cancelamento; salvar apenas o comprovante |
| Duplicar ou inventar mudanças | Whitelist por papel semântico e testes de deduplicação |
| Misturar hipótese com dado oficial | Estado de cenário separado, rótulos de procedência e persistência limitada |
| Quebrar dados legados ao remover visão anual | Migração conservadora de preferência e fallback explícito |
| Tornar a lista uma tabela frágil | Grid semântico que se recompõe em tablet/mobile |
| Dashboard e popup divergirem | Funções compartilhadas de semestre, disponibilidade e situação comum |
| Remover atestado e afetar identidade | Confirmar por teste que matrícula/nome vêm das páginas de notas; retirar somente a dependência de docentes |

## 10. Definição de pronto

O redesign estará concluído quando:

1. a primeira informação acadêmica for o boletim contextual, não um KPI;
2. nenhuma frase sugerir atualização completa sem evidência por disciplina;
3. primeira coleta, ausência de mudanças, parcialidade e falha forem distinguíveis;
4. todas as disciplinas forem comparáveis numa lista estável e pesquisável;
5. somente uma disciplina puder permanecer expandida;
6. o semestre em foco controlar linha e avaliações, sem opção anual;
7. média anual continuar visível como fato secundário do SIGAA;
8. frequência derivada, margens, docentes e resultado genérico não aparecerem;
9. simulações forem contextuais, condicionais e isoladas do snapshot;
10. `not_informed`, `not_exposed`, falha e dado preservado tiverem textos próprios;
11. o dashboard funcionar de 320 a 1440 px, por teclado e com movimento reduzido;
12. a suíte completa, as novas matrizes de estado e a revisão visual estiverem verdes.

## 11. Fora de escopo

- Rebranding, nova paleta, fonte externa ou biblioteca visual.
- Regras para cursos superiores.
- Classificação de risco, aprovação, reprovação ou fechamento de semestre.
- Ordenação automática por nota/faltas.
- Cálculo oficial do resultado semestral.
- Frequência por data, heatmap ou estimativas de presença.
- Backend, conta, sincronização ou atualização automática.

