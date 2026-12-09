import {dassItems, scaredParentItems, type Instrument} from './assessments';

// Formulários fornecidos: Barkley e Murphy, pp. 82–88. Ordem pela posição na ficha.
const familyItems = [
  "Não dá muita atenção aos detalhes ou comete erros por descuido em seu trabalho",
  "Mexe o tempo todo com as mãos ou pés ou fica se contorcendo na cadeira",
  "Tem dificuldade para manter sua atenção em tarefas ou em atividades de lazer",
  "Sai de sua cadeira na sala de aula ou em outras situações em que se espera que fique sentado",
  "Não escuta quando se fala com ele diretamente",
  "Parece inquieto",
  "Não segue as instruções e não termina o trabalho",
  "Tem dificuldade para se engajar em atividades de lazer ou fazer coisas divertidas sossegadamente",
  "Tem dificuldade para organizar as tarefas e as atividades",
  "Parece sempre ativo ou como se fosse movido por um motor",
  "Evita, não gosta ou reluta em se envolver em trabalho que requeira esforço mental sustentado",
  "Fala excessivamente",
  "Perde coisas necessárias para as tarefas ou atividades",
  "Dá as respostas antes de as perguntas terminarem de ser formuladas",
  "Distrai-se facilmente",
  "Tem dificuldades para esperar sua vez",
  "É esquecido nas atividades da vida diária",
  "Interrompe ou se intromete com os outros",
  "Perde a calma",
  "Discute com os adultos",
  "Desafia ativamente ou se recusa a obedecer as solicitações ou regras dos adultos",
  "Aborrece deliberadamente as pessoas",
  "Culpa os outros por seus erros ou mau comportamento",
  "Fica melindrado ou facilmente é aborrecido pelos outros",
  "Fica zangado ou ressentido",
  "É malvado ou vingativo",
  "Freqüentemente implica, ameaça ou intimida os outros",
  "Freqüentemente inicia brigas físicas",
  "Usou uma arma que pode causar danos físicos sérios aos outros",
  "Tem sido fisicamente cruel com as pessoas",
  "Tem sido fisicamente cruel com animais",
  "Tem roubado enquanto confronta uma vítima (por exemplo, roubo, furto de bolsa, extorsão ou assalto à mão armada)",
  "Tem obrigado alguém a manter atividade sexual",
  "Tem se envolvido deliberadamente em situações de incêndio com a intenção de danos sérios",
  "Tem destruído deliberadamente propriedades dos outros (de outro modo que não pôr fogo)",
  "Tem invadido a casa ou o prédio ou o carro de outra pessoa",
  "Mente com freqüência para obter bens ou favores ou para evitar obrigações (isto é, trapaceia os outros)",
  "Tem roubado itens de valor considerável sem confrontar a vítima (por exemplo, roubos em lojas, mas sem arrombamento e invasão; falsificação)",
  "Freqüentemente passa a noite fora de casa apesar das proibições dos pais.",
  "Fugiu de casa à noite pelo menos duas vezes enquanto morava com os pais, em lares adotivos ou em lares de grupo",
  "Freqüentemente cabula aula"
];
const schoolItems = [
  "Não dá muita atenção aos detalhes ou comete erros por descuido em seu trabalho",
  "Mexe o tempo todo com as mãos ou pés ou fica se contorcendo na cadeira",
  "Tem dificuldade para manter sua atenção em tarefas ou em atividades de lazer",
  "Sai de sua cadeira na sala de aula ou em outras situações em que se espera que fique sentado",
  "Não escuta quando se fala com ele diretamente",
  "Parece inquieto",
  "Não segue as instruções e não termina o trabalho",
  "Tem dificuldade para se engajar em atividades de lazer ou fazer coisas divertidas sossegadamente",
  "Tem dificuldade para organizar as tarefas e as atividades",
  "Parece sempre ativo ou como se fosse movido por um motor",
  "Evita, não gosta ou reluta em se envolver em trabalho que requeira esforço mental sustentado",
  "Fala excessivamente",
  "Perde coisas necessárias para as tarefas ou atividades",
  "Responde antes de as perguntas terminarem de ser formuladas",
  "Distrai-se facilmente",
  "Tem dificuldades para esperar sua vez",
  "É esquecido nas atividades da vida diária",
  "Interrompe ou se intromete com os outros",
  "Perde a calma",
  "Discute com os adultos",
  "Desafia ativamente ou se recusa a obedecer às solicitações ou regras dos adultos",
  "Aborrece deliberadamente as pessoas",
  "Culpa os outros por seus erros ou mau comportamento",
  "Fica melindrado ou facilmente é aborrecido pelos outros",
  "Fica zangado ou ressentido",
  "É malvado ou vingativo"
];

const frequency = ['Nunca ou raramente','Às vezes','Frequentemente','Muito frequentemente'];
const conditions = ['Não','Sim'];
const familyImpact = [
  'Em sua vida doméstica com a família imediata','Em suas interações sociais com outras crianças',
  'Em suas atividades ou contatos com a comunidade','Na escola','Nos esportes, em clubes ou em outras organizações',
  'Ao aprender a cuidar de si','Em suas atividades de brincadeiras, lazer ou recreativas',
  'Em seu manejo com as tarefas da vida diária ou outras responsabilidades',
];
const schoolImpact = [
  'Ao realizar seu trabalho em classe','Ao realizar suas lições de casa','Em seu comportamento na sala de aula',
  'Em seu comportamento no ônibus escolar','Nos esportes, em clubes ou em outras organizações',
  'Em suas interações com os colegas','Em suas brincadeiras ou atividades recreativas no intervalo',
  'Em seu comportamento no refeitório da escola','Em seu manejo do tempo na escola',
];

export const formContextLabels: Record<Instrument,string[]> = {
  dass21:[],
  scaredParent:['Relação com a criança','Escolaridade','Curso ou série','Tipo de instituição'],
  family:['Relação com a criança','Idade em que percebeu os primeiros problemas',...familyImpact,
    'Item 13 de conduta — idade de início','Item 14 de conduta — número de vezes','Item 15 de conduta — idade de início'],
  school:['Classes em que leciona para a criança','Horas de observação em um dia letivo típico',...schoolImpact],
};

type Section = {title:string; instructions:string; items:string[]; choices:string[]; start:number; context?:boolean; supplemental?:boolean};
const barkley = (items:string[],impact:string[],family:boolean):Section[] => [
  {title:'Comportamento',instructions:'Marque a opção que melhor descreve o comportamento da criança nos últimos seis meses.',items:items.slice(0,18),choices:frequency,start:0},
  {title:'Impacto nas atividades',instructions:'Indique com que frequência os problemas interferiram em cada área nos últimos seis meses.',items:impact,choices:frequency,start:2,context:true},
  {title:'Outros comportamentos',instructions:'Considere os últimos seis meses.',items:items.slice(18,26),choices:frequency,start:18},
  ...(family ? [{title:'Conduta',instructions:'Indique se cada comportamento ocorreu nos últimos 12 meses.',items:items.slice(26),choices:conditions,start:26,supplemental:true}] : []),
];

export const formSections:Record<Instrument,Section[]> = {
  dass21:[{title:'Última semana',instructions:'Marque o quanto cada afirmação se aplicou a você durante a última semana.',items:dassItems,start:0,choices:[
    'Não se aplicou de maneira alguma','Aplicou-se em algum grau, ou por pouco de tempo',
    'Aplicou-se em um grau considerável, ou por uma boa parte do tempo','Aplicou-se muito, ou na maioria do tempo',
  ]}],
  scaredParent:[{title:'Últimos três meses',instructions:'Para cada frase, indique com que frequência ela descreveu a criança nos últimos três meses.',items:scaredParentItems,start:0,choices:[
    'Nunca ou raramente','Algumas vezes','Bastante ou frequentemente',
  ]}],
  family:barkley(familyItems,familyImpact,true),
  school:barkley(schoolItems,schoolImpact,false),
};

export function isImpactField(instrument:Instrument,index:number) {
  return (instrument==='family' || instrument==='school') && index>=2 && index<(instrument==='family'?10:11);
}

export function formatFormContext(instrument:Instrument,index:number,value:string) {
  return isImpactField(instrument,index) ? frequency[Number(value)] : value;
}
