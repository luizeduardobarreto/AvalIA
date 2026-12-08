const dassGroups = [
  ['Depressão', [3,5,10,13,16,17,21], [9,13,20,27]],
  ['Ansiedade', [2,4,7,9,15,19,20], [7,9,14,19]],
  ['Estresse', [1,6,8,11,12,14,18], [14,18,25,33]],
];
const levels = ['Normal','Leve','Moderada','Severa','Extremamente severa'];
// Barkley & Murphy, 3ª ed., Artmed, 2008, pp. 25–26.
const norms = {
  family: [[15,17,12,13],[15,15,12,9],[18.5,16,12.8,9]],
  school: [[22,22,21,21],[25,25,21,16.7],[24,18,19,14.8]],
};
const indexes = (count, first = 1, step = 1) => Array.from({length:count}, (_, i) => first + i * step);

export function scoreAssessmentApplication({instrument, answers, age, normSex}) {
  const value = n => answers[n - 1];
  const row = (label, items, max, project, classify) => {
    const score = items.some(n => value(n) == null) ? null : project(items.map(value));
    return {label, score, max, classification: score === null ? 'Pendente' : classify(score)};
  };
  const sum = values => values.reduce((total, n) => total + n, 0);
  if (instrument === 'dass21') {
    return dassGroups.map(([label, items, bounds]) =>
      row(label, items, 42, values => 2 * sum(values), score => levels[bounds.filter(bound => score > bound).length]));
  }
  const band = age >= 5 && age <= 13 ? Math.floor((age - 5) / 3) : -1;
  const table = age !== null && band >= 0 && normSex ? norms[instrument][band] : null;
  const cutoff = i => table?.[(normSex === 'F' ? 2 : 0) + i];
  const classify = (score, threshold) => threshold === undefined ? 'Sem norma aplicável' :
    score >= threshold ? 'Atinge o limiar' : 'Abaixo do limiar';
  const rows = [
    row('Desatenção', indexes(9,1,2), 27, sum, score => classify(score,cutoff(0))),
    row('Hiperatividade / impulsividade', indexes(9,2,2), 27, sum, score => classify(score,cutoff(1))),
    row('Oposição', indexes(8,19), 8, values => values.filter(n => n >= 2).length, score => classify(score,4)),
  ];
  if (instrument === 'family') rows.push(row('Conduta',indexes(15,27),15,sum,score => classify(score,3)));
  return rows;
}
