# Handoff — Arquitetura de informação do dashboard

Data de consolidação: 7 de setembro de 2026.

Este documento registra as decisões de produto e UX tomadas após a auditoria das informações do InfoSIGAA e a sessão de `grill-me`. Ele é a referência para a próxima etapa de redesign visual e implementação. Não reabre a auditoria nem propõe decisões novas.

## 1. Escopo e premissas confirmadas

- O público-alvo atual são estudantes dos cursos técnicos integrados do IFFar.
- Nesse escopo, a composição da média anual é válida para todas as disciplinas:
  - 1º semestre: 40%;
  - 2º semestre: 60%.
- Cursos superiores podem usar regras diferentes, mas estão fora do escopo atual.
- O resultado semestral informado pelo SIGAA pode ainda estar parcial. A extensão não deve inferir que o semestre foi encerrado.
- Dados fornecidos pelo SIGAA, cálculos do InfoSIGAA e hipóteses configuradas pelo aluno devem permanecer claramente separados.
- O InfoSIGAA não deve produzir alertas de reprovação nem conclusões acadêmicas que os dados coletados não sustentem.
- A identidade visual atual do InfoSIGAA deve ser preservada. A próxima etapa redesenhará a organização e a experiência, não a identidade do produto.

## 2. Função principal do dashboard

O dashboard será uma **triagem acadêmica comparativa adaptativa**.

Ao abrir a página, o aluno deve conseguir responder rapidamente:

1. A coleta foi completa e os dados apresentados são atuais?
2. O que mudou desde a coleta anterior?
3. Como estão as disciplinas no semestre selecionado?
4. Quais valores são oficiais, ainda não foram informados, não estão disponíveis ou foram preservados de uma coleta anterior?
5. Onde é possível aprofundar uma disciplina ou abrir uma simulação?

A expressão “merece atenção” tem significado estrito. Ela se limita a:

- falha de atualização;
- dado antigo preservado;
- mudança verificável entre coletas;
- valor novo ou removido no SIGAA.

O InfoSIGAA não classificará automaticamente uma disciplina como preocupante com base em:

- resultado parcial abaixo de 7;
- percentual de presença calculado;
- campo ainda não informado;
- ausência de média anual durante o período.

## 3. Arquitetura de informação final

### 3.1. Boletim da coleta

O atual grid de cartões numéricos do bloco `Resumo` será substituído por um boletim contextual da coleta.

O boletim será a primeira informação acadêmica da página e comunicará, conforme o estado:

- coleta completa;
- coleta parcial;
- quantidade e identidade das disciplinas com dados anteriores preservados;
- primeira coleta, ainda sem base para comparação;
- mudanças desde a coleta anterior;
- ausência de mudanças.

Exemplos conceituais aprovados:

- “Todas as 12 disciplinas foram atualizadas.”
- “10 disciplinas atualizadas; 2 exibem dados anteriores.”
- “Primeira coleta concluída — ainda não há comparação.”
- “4 mudanças em 3 disciplinas desde 28/08.”
- “Nenhuma mudança desde a coleta anterior.”

O número de disciplinas só aparece quando ajuda a explicar a integridade da coleta. Ele não será tratado como KPI acadêmico.

### 3.2. Lista comparativa de disciplinas

A estrutura principal será uma **lista comparativa expansível**, em vez de grandes cards independentes e seções separadas para notas e frequência.

Regras fechadas:

- uma linha compacta por disciplina;
- ordem estável, preferencialmente a mesma recebida do SIGAA;
- busca por nome ou código da disciplina;
- nenhuma ordenação automática por nota, faltas ou suposto risco;
- itens do boletim de mudanças podem levar diretamente à disciplina correspondente;
- apenas uma disciplina pode permanecer expandida por vez;
- abrir outra disciplina fecha a anterior;
- a lista compacta é usada para comparação;
- a expansão é usada para aprofundamento.

### 3.3. Conteúdo da linha compacta

Cada linha responderá:

1. Qual é a disciplina?
2. Qual resultado o SIGAA informou para o semestre selecionado?
3. Qual média anual o SIGAA apresenta?
4. Quantas faltas estão registradas?
5. Há mudança, falha ou dado antigo?

Informações visíveis na linha:

- nome da disciplina;
- resultado informado do semestre em foco, com maior destaque;
- média anual no SIGAA, visível de imediato, mas com hierarquia secundária;
- faltas no SIGAA;
- marcador textual de mudança, falha de atualização ou dado preservado;
- situação no SIGAA apenas quando ela não for um estado comum de andamento.

Estados comuns como `CURSANDO` e `MATRICULADO` não precisam ocupar todas as linhas. Qualquer situação diferente ou desconhecida deve ser reproduzida diretamente, sem interpretação do InfoSIGAA.

### 3.4. Conteúdo da expansão

A expansão da disciplina mostrará:

- avaliações individuais do semestre em foco;
- resultado informado do semestre em foco;
- resultado do outro semestre de maneira compacta;
- média anual no SIGAA;
- situação no SIGAA;
- exame, apenas quando o SIGAA expuser esse campo;
- faltas registradas;
- aulas ministradas e aulas previstas;
- data e condição dos dados quando houver falha ou preservação;
- ação contextual `Simular`.

O semestre em foco controla a profundidade:

- o semestre selecionado mostra avaliações e resultado completos;
- o outro semestre mostra somente seu resultado como referência compacta;
- ao trocar o seletor, os papéis dos semestres são invertidos.

## 4. Hierarquia das informações

### Prioridade 1 — confiança e novidade

- integridade da coleta;
- atualização completa ou parcial;
- falhas;
- dados anteriores preservados;
- mudanças verificáveis desde a coleta anterior.

### Prioridade 2 — comparação acadêmica

- disciplina;
- resultado informado do semestre selecionado;
- média anual no SIGAA;
- faltas registradas;
- situação oficial quando diferente do andamento comum.

### Prioridade 3 — aprofundamento

- avaliações individuais;
- resultado do outro semestre;
- situação comum de andamento;
- exame, quando exposto;
- aulas ministradas e previstas;
- detalhes da mudança e da atualização.

### Prioridade 4 — ferramentas

- projeção anual 40%/60%;
- cenários configurados com avaliações.

Ferramentas nunca influenciam a ordenação, os estados ou os alertas da lista acadêmica.

## 5. Notas, resultados e média anual

### Avaliações individuais

- Permanecem.
- Aparecem na expansão da disciplina.
- O semestre em foco determina quais avaliações recebem detalhamento.
- Uma avaliação nova, alterada ou removida também pode aparecer no boletim de mudanças.
- O InfoSIGAA não calcula o resultado semestral a partir das avaliações sem uma composição configurada pelo aluno.

### Resultados semestrais

- Permanecem.
- Devem ser chamados de **“Resultado informado do 1º semestre”** e **“Resultado informado do 2º semestre”**, ou forma compacta equivalente que preserve o sentido.
- O resultado do semestre em foco é o principal indicador de desempenho na linha.
- A existência de um valor não significa que o semestre esteja fechado.
- A interface terá uma explicação geral próxima ao seletor: resultados informados pelo SIGAA podem mudar durante o semestre.
- A interface nunca substituirá um resultado ausente por uma média calculada das avaliações.

### Média anual

- Permanece.
- Deve ser identificada como **“Média anual no SIGAA”**.
- Aparece diretamente na linha, com menos destaque que o resultado semestral.
- Continua visível na expansão.
- Pode ser um valor corrente durante o ano; não deve ser apresentada como resultado definitivo.
- Se estiver vazia, deve receber o estado apropriado, sem cálculo substituto do InfoSIGAA.

### Situação

- Permanece como **“Situação no SIGAA”**.
- É sempre acessível na expansão quando disponível.
- Só aparece na linha quando for diferente dos estados comuns de andamento, como `CURSANDO` e `MATRICULADO`.
- Qualquer valor diferente ou desconhecido é reproduzido como veio do SIGAA, sem classificação adicional.
- Uma alteração de situação entra no boletim de mudanças.

### Campo genérico `Resultado no SIGAA`

- Sai do dashboard e do popup.
- Pode permanecer internamente no modelo para investigação.
- Só deve voltar à interface caso seja demonstrado que possui semântica consistente e utilidade distinta de `Situação`.

### Exame

- Fica apenas na expansão.
- Valor disponível: mostrar “Nota do exame no SIGAA”.
- Coluna exposta, mas vazia: mostrar “Exame — Ainda não informado”.
- Coluna não exposta: não renderizar o campo.
- O InfoSIGAA não calcula nota de exame nem infere encaminhamento para exame.

## 6. Frequência e faltas

A frequência deixa de ser uma seção independente. Ela passa a ser contexto factual da disciplina.

### Permanecem

- **Faltas no SIGAA** na linha compacta;
- **faltas registradas** na expansão;
- **aulas ministradas de aulas previstas** na expansão.

Exemplo conceitual:

> 8 faltas registradas · 72 aulas ministradas de 100 previstas.

### Saem

- seção independente de frequência;
- presença calculada até agora;
- presença máxima possível;
- margem de faltas adicionais;
- limite estimado de faltas;
- alertas ou cores baseados em 75%;
- soma global de faltas;
- indicador global de progresso;
- barras ou porcentagens de carga ministrada como métrica de progresso.

Motivo: os números diretos respondem de forma mais honesta ao que o SIGAA registrou. Percentuais e margens derivados transmitem precisão ou conclusão acadêmica maior do que os dados sustentam.

## 7. Mudanças

`Mudanças` deixa de ser uma seção permanente e passa a integrar o boletim da coleta.

### Alterações incluídas

- avaliação individual informada, alterada ou removida;
- resultado de S1 ou S2 informado, alterado ou removido;
- média anual alterada;
- situação no SIGAA alterada;
- faltas registradas alteradas.

### Alterações excluídas

- aulas ministradas ou previstas;
- percentuais e cálculos do InfoSIGAA;
- valores alterados dentro de simuladores;
- mudanças internas do parser;
- docente;
- código ou simples formatação do nome da disciplina.

### Comunicação

- Com mudanças: lista curta agrupada por disciplina, com valor anterior e atual.
- Sem mudanças: frase compacta, sem reservar uma seção vazia.
- Primeira coleta: informar que ainda não existe base de comparação.
- Atualização parcial: informar quais disciplinas puderam ser comparadas e não reutilizar mudanças antigas como se pertencessem à coleta atual.
- Muitas mudanças: mostrar uma seleção e oferecer acesso à lista completa.
- Descrever mudanças factual­mente, sem classificá-las como melhora, piora ou risco.

## 8. Seletor de semestre

O seletor permanece, mas deixa de parecer um controle global do dashboard.

### Opções

- 1º semestre;
- 2º semestre.

`Visão anual` será removida. Média anual não é um terceiro período e permanecerá visível como informação secundária.

### Escopo

O seletor altera:

- o resultado semestral principal das linhas;
- o conjunto de avaliações detalhadas na expansão;
- qual semestre aparece completo e qual aparece de forma compacta.

O seletor não altera:

- boletim da coleta;
- mudanças;
- frequência e faltas;
- situação no SIGAA;
- integridade ou data da atualização.

### Escolha inicial

- Se houver resultado ou avaliação disponível em S2, iniciar em S2.
- Caso contrário, iniciar em S1.
- Depois de uma escolha manual, persistir e respeitar a preferência durante o ano.
- Não trocar automaticamente uma preferência já definida.
- A seleção inicial é apenas uma preferência de apresentação; não afirma qual é oficialmente o semestre atual.

## 9. Projeções e ferramentas

Não haverá mais uma seção global permanente de cálculos. As ferramentas serão contextuais e abertas por uma ação `Simular` dentro da expansão de cada disciplina.

### 9.1. Projeção anual

Finalidade: responder quanto seria necessário no 2º semestre para atingir uma meta anual, usando a fórmula válida no escopo atual.

- usa o resultado de S1 informado pelo SIGAA;
- aplica S1 × 40% + S2 × 60%;
- começa com meta anual 7;
- a meta é editável;
- o campo deve se chamar **“Meta da simulação”**;
- a linguagem é condicional.

Formulação aprovada:

> Para atingir a meta 7 neste cenário, S2 precisaria ser 6,5.

Formulação descartada:

> Você precisa tirar 6,5.

A simulação deve lembrar que o resultado de S1 informado pelo SIGAA pode ainda mudar.

### 9.2. Cenário com avaliações

O calculador genérico global sai. Sua capacidade é preservada e transformada em um simulador contextual da disciplina.

- avaliações disponíveis são preenchidas automaticamente;
- os valores podem ser editados somente dentro do cenário;
- editar uma hipótese nunca altera o snapshot acadêmico;
- média simples é a composição padrão;
- um menu suspenso permite mudar para média ponderada, soma ou outro modo suportado;
- a interface explicita que a composição foi assumida ou escolhida pelo aluno, e não obtida do SIGAA;
- pesos são solicitados quando a média ponderada é escolhida;
- pode ser adicionada uma próxima avaliação hipotética;
- “Quanto preciso na próxima avaliação?” só aparece quando composição, meta e avaliações restantes oferecem informação suficiente.

Texto conceitual necessário:

> Composição usada neste cenário: média simples. O InfoSIGAA não obteve essa fórmula do SIGAA.

### 9.3. Persistência das configurações

Salvar por disciplina e ano letivo:

- composição escolhida;
- pesos ou estrutura configurada;
- meta da simulação.

Não salvar como dado acadêmico:

- notas hipotéticas;
- resultados calculados do cenário.

No modo compartilhado, as configurações seguem a política de armazenamento temporário da sessão.

### 9.4. Separação dos dados oficiais

- Simulações não aparecem como notas oficiais.
- Simulações não entram em mudanças.
- Simulações não geram alertas.
- Simulações não alteram ordenação ou destaque das disciplinas.
- Valores copiados do SIGAA e valores modificados no cenário devem permanecer distinguíveis.

## 10. Dados ausentes, antigos, parciais ou com falha

A interface usará comunicação em duas camadas: estado curto junto ao dado e explicação detalhada somente quando necessária.

### Vocabulário aprovado

- **Ainda não informado** — o campo existe no SIGAA, mas está vazio.
- **Não disponível** — o SIGAA não expôs aquele campo para a disciplina.
- **Atualização falhou** — a coleta atual não conseguiu obter os dados.
- **Dados de [data]** — valores anteriores foram preservados.
- **Primeira coleta necessária** — ainda não há snapshot acadêmico.

### Regras

- `not_informed` e `not_exposed` não podem continuar reduzidos ao mesmo “Não informado”.
- Dados anteriores podem permanecer visíveis porque ainda são úteis, mas sempre acompanhados de sua data e condição.
- Uma falha deve ser visível já na linha, não somente dentro da expansão.
- O horário global não pode sugerir que todas as disciplinas foram atualizadas quando a coleta foi parcial.
- Resultados semestrais disponíveis não são tratados como finalizados.
- A interface não deve se transformar em uma tela técnica: detalhes de evidência do parser ficam fora da camada principal.

## 11. Docentes

- Remover docentes do dashboard.
- Remover docentes do popup.
- Na implementação, verificar se algum outro recurso depende da coleta pelo atestado de matrícula.
- Se não houver dependência, eliminar também essa requisição adicional.

## 12. Decisões de UI/UX já fechadas

- O topo é contextual, não um conjunto fixo de KPIs.
- A lista comparativa é a espinha dorsal da página.
- A ordem das disciplinas é estável.
- Há busca por nome ou código.
- Apenas uma disciplina fica expandida por vez.
- O semestre selecionado altera consistentemente o conteúdo de desempenho.
- Mudanças e falhas ficam próximas ao contexto da coleta.
- A linha usa poucos campos alinhados para favorecer comparação.
- A média anual aparece imediatamente, mas não compete com o resultado semestral.
- Informações comuns e repetitivas, como `CURSANDO`, não ocupam todas as linhas.
- Ferramentas ficam dentro do contexto da disciplina.
- Alertas não dependem somente de cor e não são inferidos de cálculos acadêmicos frágeis.
- Precisão visual não deve exceder a precisão do dado. Percentuais derivados excessivamente precisos foram eliminados do dashboard.
- A identidade visual existente será mantida na próxima etapa.

## 13. Alternativas explicitamente descartadas

### Manter o resumo atual de cartões

Descartado porque número de disciplinas, médias encontradas e soma de faltas medem principalmente disponibilidade técnica, não orientam decisões do aluno.

### Começar sempre por mudanças

Descartado isoladamente porque a primeira coleta não possui histórico e períodos sem alteração deixariam o topo sem função. Foi escolhida a triagem adaptativa: novidades quando existem, panorama quando não existem.

### Grandes cards por disciplina

Descartados como estrutura principal porque dificultam comparação e produzem rolagem e repetição. A expansão continua oferecendo profundidade.

### Tabela rígida

Descartada porque nomes longos, conteúdo variável e responsividade tornam a experiência frágil. Foi escolhida uma lista comparativa expansível.

### Reordenar automaticamente por atenção, nota ou faltas

Descartado porque desorienta o aluno e pode sugerir uma classificação oficial de risco.

### Mostrar os dois semestres completos simultaneamente

Descartado porque enfraquece o seletor e alonga excessivamente a expansão.

### `Visão anual` como opção do seletor

Descartada porque média anual não é um período equivalente a S1 ou S2 e não precisa de um modo próprio para permanecer visível.

### Seção separada de frequência

Descartada porque repetia dados das disciplinas e elevava cálculos derivados ao mesmo nível de fatos do SIGAA.

### Presença atual, presença máxima e margem de faltas

Descartadas porque acrescentam precisão e conclusões que não ajudam suficientemente o aluno e podem ser interpretadas como avaliação oficial.

### Seção permanente de mudanças

Descartada porque cria espaço vazio quando nada mudou e separa as mudanças do contexto que determina sua confiabilidade.

### Calculadora global genérica

Descartada como seção independente. A capacidade será preservada como simulador contextual, preenchido com dados da disciplina.

### Fórmula de avaliações apresentada como oficial

Descartada porque o SIGAA não fornece ao InfoSIGAA a composição usada pelo professor. Média simples pode ser o padrão do cenário, mas deve aparecer como hipótese editável.

### Docentes como subtítulo

Descartados por baixa utilidade para a função principal e por exigirem uma fonte adicional de coleta.

### Indicador geral de progresso

Descartado porque carga ministrada não equivale a progresso acadêmico e uma agregação entre disciplinas teria significado duvidoso.

## 14. Guardrails para a próxima etapa

1. Não reintroduzir métricas apenas para preencher espaço.
2. Não misturar visualmente dados do SIGAA, cálculos do InfoSIGAA e hipóteses do aluno.
3. Não inferir fechamento de semestre.
4. Não calcular resultado semestral oficial a partir das avaliações.
5. Não gerar alertas de aprovação ou reprovação a partir de notas parciais ou frequência derivada.
6. Não ocultar a idade de dados preservados.
7. Não usar um horário global como prova de atualização de todas as disciplinas.
8. Não fundir `not_informed`, `not_exposed`, falha e dado antigo no mesmo estado visual.
9. Não transformar `Visão anual` em um terceiro semestre.
10. Não permitir que simulações alterem o snapshot, mudanças, alertas ou ordenação.
11. Não assumir que a composição das avaliações é conhecida; média simples é apenas o padrão editável do cenário.
12. Não reintroduzir docentes sem uma necessidade concreta e sem reconsiderar o custo da requisição adicional.
13. Manter uma única fonte clara para cada informação e evitar repetição entre topo, lista e expansão.
14. Preservar a identidade visual existente; mudanças visuais devem servir à hierarquia definida aqui.
15. Tratar o redesign visual e a implementação como etapas posteriores a este handoff.

## 15. Limites deste handoff

Ainda não foram definidos neste documento:

- composição visual final;
- tipografia, espaçamento ou tokens;
- aparência exata de linhas, estados e expansões;
- microcopy definitiva;
- comportamento responsivo detalhado;
- estratégia técnica de migração do modelo persistido;
- implementação ou plano de alterações de código.

Esses itens pertencem à próxima etapa e devem respeitar todas as decisões e guardrails acima.
