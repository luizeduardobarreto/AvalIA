import {scoreAdditionalAssessment} from './additional-assessment-scoring.mjs';

const dassGroups = [
  ['Depressão', [3,5,10,13,16,17,21], [10,14,21,28]],
  ['Ansiedade', [2,4,7,9,15,19,20], [8,10,15,20]],
  ['Estresse', [1,6,8,11,12,14,18], [15,19,26,34]],
];
// SCARED de Birmaher et al., fichas para pais e para crianças da University of Pittsburgh.
const scaredGroups = [
  ['Pânico / sintomas somáticos', [1,6,9,12,15,18,19,22,24,27,30,34,38], 7],
  ['Ansiedade generalizada', [5,7,14,21,23,28,33,35,37], 9],
  ['Ansiedade de separação', [4,8,13,16,20,25,29,31], 5],
  ['Ansiedade social', [3,10,26,32,39,40,41], 8],
  ['Evitação escolar', [2,11,17,36], 3],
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
  const row = (label, items, max, project, classify, thresholds) => {
    const score = items.some(n => value(n) == null) ? null : project(items.map(value));
    return {label, score, max, classification: score === null ? 'Pendente' : classify(score), thresholds};
  };
  const sum = values => values.reduce((total, n) => total + n, 0);
  if (instrument === 'dass21') {
    return dassGroups.map(([label, items, thresholds]) =>
      row(label, items, 42, values => 2 * sum(values), score => levels[thresholds.filter(cutoff => score >= cutoff).length], thresholds));
  }
  if (instrument === 'scaredParent' || instrument === 'scaredChild') {
    const groups = [...scaredGroups, ['Total', indexes(41), 25]];
    return groups.map(([label, items, cutoff]) =>
      row(label, items, items.length * 2, sum,
        score => score >= cutoff ? 'Atinge o limiar de rastreio' : 'Abaixo do limiar de rastreio', [cutoff]));
  }
  if (instrument!=='family' && instrument!=='school') return scoreAdditionalAssessment(instrument,answers);
  const band = age >= 5 && age <= 13 ? Math.floor((age - 5) / 3) : -1;
  const table = age !== null && band >= 0 && normSex ? norms[instrument][band] : null;
  const cutoff = i => table?.[(normSex === 'F' ? 2 : 0) + i];
  const classify = (score, threshold) => threshold === undefined ? 'Sem norma aplicável' :
    score >= threshold ? 'Atinge o limiar' : 'Abaixo do limiar';
  const thresholdRow = (label, items, max, project, threshold) =>
    row(label, items, max, project, score => classify(score,threshold), threshold === undefined ? [] : [threshold]);
  const rows = [
    thresholdRow('Desatenção', indexes(9,1,2), 27, sum, cutoff(0)),
    thresholdRow('Hiperatividade / impulsividade', indexes(9,2,2), 27, sum, cutoff(1)),
    thresholdRow('Oposição', indexes(8,19), 8, values => values.filter(n => n >= 2).length, 4),
  ];
  if (instrument === 'family') rows.push(thresholdRow('Conduta',indexes(15,27),15,sum,3));
  return rows;
}
