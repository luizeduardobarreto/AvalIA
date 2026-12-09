# Roteiro do piloto do AvalIA

Use os três prontuários fictícios com o prefixo **Piloto fictício**. Evite inserir nomes, documentos, contatos ou respostas de pacientes reais.

## Abrir a demonstração

No Terminal, na pasta desta versão do AvalIA, execute `npm run pilot`. O comando cria um banco temporário e prepara os três relatórios. Abra [AvalIA em demonstração](http://127.0.0.1:4327/admin?demo) e consulte **Avaliações**. Cada execução usa um banco novo. Ao encerrar o piloto com **Control + C**, os dados desta sessão são descartados.

Para testar a entrada de dados, crie outra avaliação no prontuário fictício correspondente. Para o teste por link, abra os links no mesmo computador, em janela privada. Os links deste ambiente local só funcionam nesse computador.

## Caso 1 — SNAP-IV Família e Escola

**Paciente de teste:** Piloto fictício SNAP, nascido em 15/03/2016.

1. Gere os links de Família e de Escola na mesma avaliação. Em cada link, confirme a data de nascimento e use um nome fictício diferente para o informante.
2. Em **Família**, marque 2 nos itens 1–6, 10–14 e 19–21. Em **Escola**, marque 3 nos itens 1–5 e 2 nos itens 10–15 e 19–22. Marque 0 nos itens restantes de cada formulário.
3. Confirme que aparecem duas aplicações, com os informantes corretos. Insira as duas tabelas e os dois gráficos no relatório.

| Medida | Família | Escola |
| --- | ---: | ---: |
| Desatenção · soma | 12 | 15 |
| Desatenção · bastante ou demais | 6 | 5 |
| Hiperatividade / impulsividade · soma | 10 | 12 |
| Hiperatividade / impulsividade · bastante ou demais | 5 | 6 |
| Oposição / desafio · soma | 6 | 8 |
| Oposição / desafio · bastante ou demais | 3 | 4 |

Confira que o limiar numérico de 6 aparece apenas nas contagens de desatenção e hiperatividade. Desatenção da Família e hiperatividade da Escola atingem essa referência.

## Caso 2 — SCARED no limite de rastreio

**Paciente de teste:** Piloto fictício SCARED, nascido em 20/04/2014.

1. Gere os links de Pais e de Autorrelato infantil. Marque 2 nos itens 1–9, 14 e 21 de ambas as versões.
2. No Autorrelato, marque 1 nos itens 10, 11 e 12. Na versão Pais, marque 1 nos itens 10 e 12. Marque 0 nos demais itens.

| Medida | Pais | Autorrelato | Limiar |
| --- | ---: | ---: | ---: |
| Pânico / sintomas somáticos | 7 | 7 | 7 |
| Ansiedade generalizada | 8 | 8 | 9 |
| Ansiedade de separação | 4 | 4 | 5 |
| Ansiedade social | 3 | 3 | 8 |
| Evitação escolar | 2 | 3 | 3 |
| Total | 24 | 25 | 25 |

O total de Pais fica abaixo do limiar de rastreio. O total de Autorrelato atinge o limiar. Confira também o item de evitação escolar no gráfico, pois a diferença de um ponto altera essa classificação.

## Caso 3 — DIVA-5, transcrição profissional

**Paciente de teste:** Piloto fictício DIVA, nascido em 12/05/1990.

Selecione **DIVA-5 → Adultos · registro de resultado** e lance as quatro contagens fictícias abaixo, simulando a transcrição de uma ficha oficial já corrigida.

| Medida | Escore |
| --- | ---: |
| Desatenção na idade adulta | 5 |
| Hiperatividade / impulsividade na idade adulta | 4 |
| Desatenção na infância | 6 |
| Hiperatividade / impulsividade na infância | 2 |

O relatório apresenta as quatro contagens com o rótulo **Resultado transcrito**. A interpretação clínica, quando aplicável, é inserida pelo profissional no texto.

## Conferir o relatório e registrar o retorno

Em cada caso, abra **Prévia A4**, use **Imprimir** e escolha **Salvar como PDF** no seu navegador. Compare o PDF com a tabela acima, incluindo instrumento, informante, valor, faixa quando houver e ordem dos resultados.

Para cada divergência, anote o caso, a versão do instrumento, o passo em que ocorreu, **o que esperava ver**, **o que viu** e, se útil, uma captura apenas com dados fictícios.

Referências de cotação e transcrição: [MTA-SNAP-IV](https://doi.org/10.1590/S0101-81082006000300008), [SCARED](https://pediatricbipolar.pitt.edu/sites/default/files/assets/SCAREDChildVersion_1.19.18.pdf#page=3) e [DIVA-5](https://www.divacenter.eu/more-information/instructions-for-diva-5/).
