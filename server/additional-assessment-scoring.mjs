// Cotação das versões descritas em docs/instrumentos-lote-2.md.
const aqDisagree = new Set([1,3,8,10,11,14,15,17,24,25,27,28,29,30,31,32,34,36,37,38,40,44,47,48,49,50]);
const aqDomains = [
  ['Habilidades sociais',[1,11,13,15,22,36,44,45,47,48]],
  ['Alternância de atenção',[2,4,10,16,25,32,34,37,43,46]],
  ['Atenção a detalhes',[5,6,9,12,19,23,28,29,30,49]],
  ['Comunicação',[7,17,18,26,27,31,33,35,38,39]],
  ['Imaginação',[3,8,14,20,21,24,40,41,42,50]],
];
const catReversed = new Set([3,12,19,22,24]);
const catDomains = [
  ['Compensação',[1,4,5,8,11,14,17,20,23]],
  ['Mascaramento',[2,6,9,12,15,18,21,24]],
  ['Assimilação',[3,7,10,13,16,19,22,25]],
];
const snapDomains = [['Desatenção',1,9],['Hiperatividade / impulsividade',10,9],['Oposição / desafio',19,8]];
const range = (length, start=1) => Array.from({length},(_,i)=>start+i);
const sum = values => values.reduce((result,value)=>result+value,0);
const raw = () => 'Escore bruto';
const reference = cutoff => score => score>=cutoff ? `Atinge a referência de ${cutoff}` : `Abaixo da referência de ${cutoff}`;

export function scoreAdditionalAssessment(instrument, answers) {
  function row(label,items,max,project=sum,classify=raw) {
    const values = items.map(item=>answers[item-1]);
    const score = values.some(value=>value==null) ? null : project(values,items);
    return {label,score,max,classification:score===null?'Pendente':classify(score)};
  }

  switch (instrument) {
    case 'aq50': {
      const aqScore = (values,items) => values.filter((value,i)=>aqDisagree.has(items[i]) ? value>=2 : value<=1).length;
      return [row('Total',range(50),50,aqScore,reference(32)),
        ...aqDomains.map(([label,items])=>row(label,items,10,aqScore))];
    }
    case 'catq': {
      const catScore = (values,items) => sum(values.map((value,i)=>catReversed.has(items[i]) ? 7-value : value+1));
      return [row('Total',range(25),175,catScore),
        ...catDomains.map(([label,items])=>row(label,items,items.length*7,catScore))];
    }
    case 'snapParent':
    case 'snapTeacher':
      return snapDomains.flatMap(([label,start,length])=>{
        const items = range(length,start);
        return [row(`${label} · soma`,items,length*3),
          row(`${label} · bastante ou demais`,items,length,values=>values.filter(value=>value>=2).length,start===19?raw:reference(6))];
      });
    case 'carsBr':
      return [row('Total',range(15),60,values=>15+sum(values)/2,reference(30))];
    case 'ata':
      return [row('Total',range(23),46,sum,reference(15))];
    case 'ybocs':
      return [row('Obsessões',range(5),20),row('Compulsões',range(5,6),20),row('Total',range(10),40)];
    case 'qrshParent':
      return [row('Total de habilidades sociais',range(18),36)];
    case 'bpi01':
      return [['Autoagressão',1,15],['Estereotipias',16,25],['Agressão / destruição',41,12]].flatMap(([label,start,length])=>[
        row(`${label} · frequência`,range(length,start),length*4),
        row(`${label} · gravidade`,range(length,start+52),length*3),
      ]);
    default:
      throw new Error('Instrumento de avaliação sem regra de cotação.');
  }
}
