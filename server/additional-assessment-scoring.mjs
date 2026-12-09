import observationForms from './observation-forms.json' with {type:'json'};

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
// Bolsoni-Silva e Loureiro (2020), tabela 1, na ordem da ficha de 23 itens fornecida.
const qrshTeacherDomains = [
  ['Sociabilidade e expressividade emocional',[2,3,4,7,8,9,10,11,12,14,15,16,17,23]],
  ['Iniciativa social',[13,18,20,21,22]],
  ['Busca de suporte',[1,5,6,19]],
];
const range = (length, start=1) => Array.from({length},(_,i)=>start+i);
const sum = values => values.reduce((result,value)=>result+value,0);
const childhoodDomains = [
  ['Capacidade acima da média',[1,12,22,38]],['Criatividade',[4,15,25,36]],
  ['Estilo de trabalho',[10,19,29,33,40]],['Linguístico',[2,13,23,34]],
  ['Lógico-matemático',[3,14,24,35]],['Espacial',[7,18,42]],['Ciências',[9,21,28,39]],
  ['Corporal-cinestésico',[6,17,26,31]],['Musical',[8,27,32,43]],
  ['Intrapessoal',[5,16,37]],['Interpessoal',[11,20,30,41]],
];
function observationGroups(instrument,answers) {
  const groups = new Map();
  let offset = 0;
  for (const {title,items} of observationForms[instrument]) {
    const label = title.split(' · ')[0];
    const group = groups.get(label) ?? [];
    group.push(...answers.slice(offset,offset+items.length));
    groups.set(label,group);
    offset += items.length;
  }
  return groups;
}

function observedPercent(label,values,excluded,weight) {
  if (values.some(value=>value==null)) return {label,max:100,score:null,classification:'Pendente'};
  const applicable = values.filter(value=>value!==excluded);
  if (!applicable.length) return {label:`${label} · itens avaliados`,max:values.length,score:0,classification:'Sem itens avaliados'};
  const score = Math.round(10000*sum(applicable.map(weight))/applicable.length)/100;
  return {label,max:100,score,classification:`${applicable.length} de ${values.length} itens avaliados · percentual descritivo`};
}
export function scoreAdditionalAssessment(instrument, answers) {
  function row(label,items,max,project=sum,{threshold,min=0}={}) {
    const values = items.map(item=>answers[item-1]);
    const score = values.some(value=>value==null) ? null : project(values,items);
    const classification = score===null ? 'Pendente' : threshold===undefined ? 'Escore bruto' :
      score>=threshold ? `Atinge a referência de ${threshold}` : `Abaixo da referência de ${threshold}`;
    return {label,score,min,max,classification,thresholds:threshold===undefined ? [] : [threshold]};
  }
  const recorded = (labels,maxima) => labels.map((label,index)=>{
    const score = answers[index] ?? null;
    return {label,score,max:maxima[index],classification:score===null?'Pendente':'Resultado transcrito'};
  });

  switch (instrument) {
    case 'aq50': {
      const aqScore = (values,items) => values.filter((value,i)=>aqDisagree.has(items[i]) ? value>=2 : value<=1).length;
      return [row('Total',range(50),50,aqScore,{threshold:32}),
        ...aqDomains.map(([label,items])=>row(label,items,10,aqScore))];
    }
    case 'catq': {
      const catScore = (values,items) => sum(values.map((value,i)=>catReversed.has(items[i]) ? 7-value : value+1));
      return [row('Total',range(25),175,catScore,{min:25}),
        ...catDomains.map(([label,items])=>row(label,items,items.length*7,catScore,{min:items.length}))];
    }
    case 'snapParent':
    case 'snapTeacher':
      return snapDomains.flatMap(([label,start,length])=>{
        const items = range(length,start);
        return [row(`${label} · soma`,items,length*3),
          row(`${label} · bastante ou demais`,items,length,values=>values.filter(value=>value>=2).length,{threshold:start===19?undefined:6})];
      });
    case 'carsBr':
      return [row('Total',range(15),60,values=>15+sum(values)/2,{min:15,threshold:30})];
    case 'ata':
      return [row('Total',range(23),46,sum,{threshold:15})];
    case 'ybocs':
      return [row('Obsessões',range(5),20),row('Compulsões',range(5,6),20),row('Total',range(10),40)];
    case 'qrshParent':
      return [row('Total de habilidades sociais',range(18),36)];
    case 'qrshTeacher2020':
      return [row('Total de habilidades sociais',range(23),46),
        ...qrshTeacherDomains.map(([label,items])=>row(label,items,2*items.length))];
    case 'portageLocal':
      return Array.from(observationGroups(instrument,answers),([label,values])=>observedPercent(label,values,3,value=>value/2));
    case 'sociallySavvyLocal':
      return Array.from(observationGroups(instrument,answers),([label,values])=>observedPercent(label,values,4,value=>value/3));
    case 'qiiahsdAdultLocal':
      return Array.from(observationGroups(instrument,answers),([label,values])=>{
        const score = values.some(value=>value==null) ? null : values.filter(value=>value>=3).length;
        return {label,score,max:values.length,classification:score===null?'Pendente':'Respostas frequentemente ou sempre'};
      });
    case 'ahsdInfanciaLocal':
      return childhoodDomains.map(([label,items])=>{
        const values = items.map(item=>answers[item-1]);
        const score = values.some(value=>value==null) ? null : values.filter(value=>value!==3).length;
        const distribution = ['Nunca','Algumas vezes','Sempre','Não observei']
          .map((option,index)=>`${option}: ${values.filter(value=>value===index).length}`).join(' · ');
        return {label:`${label} · itens com frequência registrada`,score,max:items.length,classification:score===null?'Pendente':distribution};
      });
    case 'diva5Summary':
      return recorded(['Desatenção na idade adulta','Hiperatividade / impulsividade na idade adulta','Desatenção na infância','Hiperatividade / impulsividade na infância'],[9,9,9,9]);
    case 'sdqParentSummary':
    case 'sdqTeacherSummary':
      return recorded(['Sintomas emocionais','Problemas de conduta','Hiperatividade','Problemas com colegas','Comportamento pró-social','Total de dificuldades'],[10,10,10,10,10,40]);
    case 'srsPreschoolSummary':
    case 'srsSchoolSummary':
    case 'srsAdultSelfSummary':
    case 'srsAdultOtherSummary': {
      const score = answers[0]==null ? null : 30+answers[0];
      const thresholds = [60,66,76];
      const levels = ['Dentro dos limites esperados','Leve','Moderada','Severa'];
      return [{label:'Escore T total',score,min:30,max:90,thresholds,
        classification:score===null?'Pendente':levels[thresholds.filter(cutoff=>score>=cutoff).length]}];
    }
    case 'bpi01':
      return [['Autoagressão',1,15],['Estereotipias',16,25],['Agressão / destruição',41,12]].flatMap(([label,start,length])=>[
        row(`${label} · frequência`,range(length,start),length*4),
        row(`${label} · gravidade`,range(length,start+52),length*3),
      ]);
    default:
      throw new Error('Instrumento de avaliação sem regra de cotação.');
  }
}
