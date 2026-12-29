# Tarefa — Priorizar as faltas anuais no InfoSIGAA

Implemente as mudanças abaixo seguindo o `AGENTS.md`. Trabalhe em entregas pequenas e testáveis. Use a arquitetura atual, sem adicionar backend, framework ou coleta automática.

## Problema

No técnico integrado, o aluno precisa abrir Frequência em cada turma e somar as faltas porque o boletim pode demorar para refletir as chamadas. O objetivo é obter essa soma com um clique e saber se a consulta cobriu todas as turmas do ano.

Segundo o [Manual do Estudante do IFFar, seção Frequência](https://www.iffarroupilha.edu.br/component/k2/attachments/download/56548/85b5f1ba35da69d97318aafa979f5da4#page=13), o integrado exige 75% de frequência no conjunto anual. Para outras modalidades, preserve o cálculo por componente. A extensão mostra estimativas e não determina aprovação.

## Ponto de partida

A coleta rápida, a interface compartilhada de frequência e o simulador já estão em `origin/codex/simulador-local` (commits `45ccdf7` e `f2b75f0`). Confira se já chegaram à `main`. Se ainda não, continue nessa branch, incorpore a `main` atualizada e integre o conjunto validado à `main` conforme o fluxo do projeto. Não recrie o simulador. Confira o diff local de `context.md` e preserve edições preexistentes e diferenças de fim de linha.

## 1. Tornar a soma confiável

- Mantenha **Atualizar faltas** independente de Ver Notas. Em ambas as coletas, some uma vez por turma do ano as faltas explícitas em Frequência. Zero é válido. Aceite correções para baixo. Ver Notas é apenas comparação, nunca substituto nem parcela da soma.
- Se uma leitura falhar, preserve a última frequência da mesma matrícula, ano e turma, com data e indicação de dado anterior. Sem leitura anterior, exiba subtotal conhecido. Mostre quantas turmas foram consultadas agora, preservadas ou estão pendentes. Em coleta parcial, não anuncie margem confiável. Falha total, sessão expirada ou cancelamento preservam a última coleta válida.
- Evite que turmas antigas influenciem o ano, o semestre, a cobertura ou a soma atual. Não descarte uma turma do mesmo ano só porque sumiu da lista atual. Se a composição anual for incerta, indique cobertura parcial. O comprovante deve refletir o que foi realmente salvo.
- Calcule o limite estimado com `floor(soma das aulas anuais previstas / 4)`, arredondando uma única vez. Margem = limite menos faltas. Exija carga completa em unidades compatíveis. Sem essa base, mostre as faltas e explique a indisponibilidade do limite. Diferencie consumo do limite de presença nas aulas já ministradas.

## 2. Simplificar o popup e o dashboard

- Permita escolher entre integrado (anual) e por disciplina nas configurações. Explique a diferença e não presuma a modalidade de usuários existentes sem evidência.
- No integrado, abra em Faltas. Destaque total anual, variação desde a última consulta comparável, cobertura, data, barra de consumo, limite e margem em aulas. Uma ação principal atualiza faltas. Mostre por disciplina a contagem, a mudança e eventuais pendências. Remova alertas, barras de limite e ordenação por margem individual nesse modo. Mantenha Notas e Atualizar tudo disponíveis.
- No dashboard, compare Frequência e Ver Notas por turma, com datas. Calcule a diferença global somente para conjuntos equivalentes. Não rotule Ver Notas como boletim oficial sem confirmar que é a mesma fonte. Inclua simulação global de mais aulas perdidas, com margem resultante e sem alterar os dados coletados.
- Diferencie início do ano sem lançamentos, ausência de turmas confirmada, sessão expirada e HTML desconhecido. Uma estrutura inesperada não pode substituir notas salvas por dados vazios. No filtro Sem notas, cubra a tabela com apenas `--` e preserve a nota zero.

## 3. Acompanhamento no dashboard

Depois de validar a soma e o popup, ofereça histórico por data de aula quando a fonte permitir, evolução acumulada e comparação entre avanço das aulas e consumo do limite anual. Separe data da aula de data de detecção. Use os detalhes já coletados. Se só houver totais, registre apenas diferenças observadas, sem inventar dias ou duplicar faltas. Respeite o armazenamento temporário, a troca de matrícula e Limpar dados.

## Aceite antes das aulas

Use o simulador para a UI e respostas HTML sintéticas para o coletor. Acrescente testes aos arquivos existentes quando possível.

| Cenário | Resultado esperado |
| --- | --- |
| 14 turmas, 1.280 aulas, 184 faltas nas chamadas e 142 em Ver Notas | 184 faltas, limite 320, margem 136, consumo 57,5%. Diferença de 42 se as fontes forem comparáveis |
| 1.200 aulas, 300 ou 301 faltas | Limite 300, margem zero ou uma aula acima. Nunca fixar 320 |
| Chamada 6, Ver Notas 4, depois falha da chamada | Preservar 6 como leitura anterior. Não anunciar atualização completa |
| Zero explícito, dado ausente, correção de 184 para 182 | Distinguir zero de pendência e mostrar redução de 2 |
| Virada de ano, troca de aluno, disciplina duplicada ou 12 de 14 consultas válidas | Sem mistura ou dupla contagem. Cobertura e pendências visíveis |
| Simular mais 6 aulas com 184 de 320 | Projeção de 190 e margem 130. Total salvo continua 184 |

Rode a suíte local e confira popup e dashboard no Chromium. Atualize a documentação afetada. Informe commits no GitHub, validações e limites. Deixe para o retorno das aulas a conferência manual da soma, da lista anual, das unidades de carga e do HTML real. Não publique uma nova versão da extensão nesta tarefa.
