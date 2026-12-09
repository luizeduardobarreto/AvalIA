import {aqItems,ataAreas,carsAreas,catItems,qrshParentItems,qrshTeacherItems,snapItems} from './additionalAssessmentItems';
import {dassItems, scaredChildItems, scaredParentItems, type Instrument} from './assessments';
import observationForms from '../../server/observation-forms.json';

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
  dass21:[], aq50:[], catq:[], snapParent:[], snapTeacher:[], qrshParent:[], carsBr:[], ata:[], ybocs:[], bpi01:[],
  qrshTeacher2020:[], diva5Summary:[], sdqParentSummary:[], sdqTeacherSummary:[],
  srsPreschoolSummary:[], srsSchoolSummary:[], srsAdultSelfSummary:[], srsAdultOtherSummary:[],
  portageLocal:[], sociallySavvyLocal:[], ahsdInfanciaLocal:[],
  qiiahsdAdultLocal:[
    'Idade em que começou a ler frases','Leituras por interesse e horas por semana','Assuntos e atividades de interesse',
    'Idade dos amigos mais próximos','Áreas em que se destacou na turma',
    'Atividades artísticas ou esportivas de destaque','Distinções ou premiações','Horas semanais dedicadas a essas atividades',
  ],
  scaredParent:['Relação com a criança','Escolaridade','Curso ou série','Tipo de instituição'],
  scaredChild:[],
  family:['Relação com a criança','Idade em que percebeu os primeiros problemas',...familyImpact,
    'Item 13 de conduta — idade de início','Item 14 de conduta — número de vezes','Item 15 de conduta — idade de início'],
  school:['Classes em que leciona para a criança','Horas de observação em um dia letivo típico',...schoolImpact],
};

type Section = {title:string; instructions:string; items:string[]; choices:string[]; start:number; context?:boolean; supplemental?:boolean; numberedItems?:boolean};
function observationSections(instrument:keyof typeof observationForms,instructions:string,choices:string[]):Section[] {
  let start = 0;
  return observationForms[instrument].map(section=>{
    const current = {...section,start,choices,instructions,numberedItems:true};
    start += section.items.length;
    return current;
  });
}
const scaredChoices = ['Nunca ou raramente','Algumas vezes','Bastante ou frequentemente'];
const scoreChoices = (max:number,min=0) => Array.from({length:max-min+1},(_,index)=>String(min+index));
const qrshChoices = ['Não se aplica','Aplica-se um pouco','Certamente se aplica'];
const sdqSummary:Section[] = [
  {title:'Subescalas',instructions:'Transcreva os resultados da correção oficial para o informante selecionado.',start:0,choices:scoreChoices(10),
    items:['Sintomas emocionais','Problemas de conduta','Hiperatividade','Problemas com colegas','Comportamento pró-social']},
  {title:'Total de dificuldades',instructions:'Transcreva o total de dificuldades do mesmo resultado.',start:5,choices:scoreChoices(40),items:['Total de dificuldades']},
];
const srsSummary:Section[] = [
  {title:'Resultado oficial',instructions:'Transcreva o escore T total do relatório da forma selecionada.',start:0,choices:scoreChoices(90,30),items:['Escore T total']},
];
const barkley = (items:string[],impact:string[],family:boolean):Section[] => [
  {title:'Comportamento',instructions:'Marque a opção que melhor descreve o comportamento da criança nos últimos seis meses.',items:items.slice(0,18),choices:frequency,start:0},
  {title:'Impacto nas atividades',instructions:'Indique com que frequência os problemas interferiram em cada área nos últimos seis meses.',items:impact,choices:frequency,start:2,context:true},
  {title:'Outros comportamentos',instructions:'Considere os últimos seis meses.',items:items.slice(18,26),choices:frequency,start:18},
  ...(family ? [{title:'Conduta',instructions:'Indique se cada comportamento ocorreu nos últimos 12 meses.',items:items.slice(26),choices:conditions,start:26,supplemental:true}] : []),
];

export const formSections:Record<Instrument,Section[]> = {
  portageLocal:observationSections('portageLocal','Registre o que foi observado. Use “Não avaliado” para os itens que ficaram fora desta avaliação.',
    ['Não','Às vezes','Sim','Não avaliado']),
  sociallySavvyLocal:observationSections('sociallySavvyLocal','Registre a frequência observada em cada habilidade.',
    ['Raramente ou nunca','Em poucas ocasiões','Sem consistência','De forma consistente','Não se aplica']),
  qiiahsdAdultLocal:observationSections('qiiahsdAdultLocal','Marque a frequência que melhor descreve a sua resposta.',
    ['Nunca','Raramente','Às vezes','Frequentemente','Sempre']),
  ahsdInfanciaLocal:observationSections('ahsdInfanciaLocal','Registre a frequência com que observou cada comportamento.',
    ['Nunca','Algumas vezes','Sempre','Não observei']),
  aq50:[{title:'Autorrelato',instructions:'Indique em que medida concorda com cada afirmação.',items:aqItems,start:0,
    choices:['Concordo totalmente','Concordo ligeiramente','Discordo ligeiramente','Discordo totalmente']}],
  catq:[{title:'Interações sociais',instructions:'Escolha a resposta que melhor descreve suas experiências durante as interações sociais.',items:catItems,start:0,
    choices:['Discordo fortemente','Discordo','Discordo parcialmente','Nem concordo nem discordo','Concordo parcialmente','Concordo','Concordo fortemente']}],
  snapParent:[{title:'Observação da família',instructions:'Considere o comportamento da criança nos últimos seis meses, conforme suas observações.',items:snapItems,start:0,
    choices:['Nem um pouco','Só um pouco','Bastante','Demais']}],
  snapTeacher:[{title:'Observação escolar',instructions:'Considere o comportamento da criança na escola nos últimos seis meses, conforme suas observações.',items:snapItems,start:0,
    choices:['Nem um pouco','Só um pouco','Bastante','Demais']}],
  qrshParent:[{title:'Comportamentos observados',instructions:'Indique em que medida cada comportamento se aplica à criança.',items:qrshParentItems,start:0,
    choices:qrshChoices}],
  qrshTeacher2020:[{title:'Comportamentos observados na escola',instructions:'Indique em que medida cada comportamento se aplica ao aluno.',items:qrshTeacherItems,start:0,choices:qrshChoices}],
  diva5Summary:[{title:'Contagens da entrevista em papel',instructions:'Após aplicar a DIVA-5 oficial para adultos, transcreva as quatro contagens da ficha corrigida. Registre a interpretação clínica no texto da avaliação.',start:0,choices:scoreChoices(9),
    items:['Desatenção na idade adulta','Hiperatividade / impulsividade na idade adulta','Desatenção na infância','Hiperatividade / impulsividade na infância']}],
  sdqParentSummary:sdqSummary,
  sdqTeacherSummary:sdqSummary,
  srsPreschoolSummary:srsSummary,
  srsSchoolSummary:srsSummary,
  srsAdultSelfSummary:srsSummary,
  srsAdultOtherSummary:srsSummary,
  carsBr:[{title:'Áreas observadas',instructions:'Transcreva as pontuações da ficha original CARS-BR. As notas de cada área aceitam meios pontos.',items:carsAreas,start:0,
    choices:['1','1,5','2','2,5','3','3,5','4']}],
  ata:[
    {title:'Subescalas da ATA',instructions:'Após avaliar os indicadores na ficha original, registre quantos estão presentes em cada subescala.',items:ataAreas.slice(0,22),start:0,
      choices:['Nenhum indicador','Um indicador','Dois ou mais indicadores']},
    {title:'Histórico de início',instructions:'Transcreva a pontuação atribuída à subescala XXIII na ficha original.',items:ataAreas.slice(22),start:22,
      choices:['0','1','2']},
  ],
  ybocs:[{title:'Itens de gravidade',instructions:'Transcreva a nota de cada item da Y-BOCS original, conforme suas âncoras específicas.',items:[
    'Tempo ocupado pelas obsessões','Interferência das obsessões','Desconforto com as obsessões','Resistência às obsessões','Controle das obsessões',
    'Tempo ocupado pelas compulsões','Interferência das compulsões','Desconforto relacionado às compulsões','Resistência às compulsões','Controle das compulsões',
  ],start:0,choices:['0','1','2','3','4']}],
  bpi01:[
    {title:'Frequência',instructions:'Transcreva a frequência conforme a ficha IPC-01, na ordem dos itens.',start:0,
      items:Array.from({length:52},(_,i)=>`Item ${i+1}`),choices:['Nunca','Mensalmente','Semanalmente','Diariamente','O tempo todo']},
    {title:'Gravidade',instructions:'Transcreva a gravidade. Para itens marcados “Nunca”, selecione “Sem ocorrência”.',start:52,
      items:Array.from({length:52},(_,i)=>`Item ${i+1}`),choices:['Sem ocorrência','Leve','Moderada','Grave']},
  ],
  dass21:[{title:'Última semana',instructions:'Marque o quanto cada afirmação se aplicou a você durante a última semana.',items:dassItems,start:0,choices:[
    'Não se aplicou de maneira alguma','Aplicou-se em algum grau, ou por pouco de tempo',
    'Aplicou-se em um grau considerável, ou por uma boa parte do tempo','Aplicou-se muito, ou na maioria do tempo',
  ]}],
  scaredParent:[{title:'Últimos três meses',instructions:'Para cada frase, indique com que frequência ela descreveu a criança nos últimos três meses.',items:scaredParentItems,start:0,choices:scaredChoices}],
  scaredChild:[{title:'Últimos três meses',instructions:'Para cada frase, marque a resposta que melhor descreve como você se sentiu nos últimos três meses.',items:scaredChildItems,start:0,choices:scaredChoices}],
  family:barkley(familyItems,familyImpact,true),
  school:barkley(schoolItems,schoolImpact,false),
};

export function isImpactField(instrument:Instrument,index:number) {
  return (instrument==='family' || instrument==='school') && index>=2 && index<(instrument==='family'?10:11);
}

export function formatFormContext(instrument:Instrument,index:number,value:string) {
  return isImpactField(instrument,index) ? frequency[Number(value)] : value;
}
