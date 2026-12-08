export type Instrument = 'dass21' | 'family' | 'school';
export type ScoreRow = {label:string; score:number|null; max:number; classification:string};
export type Application = {
  id:string; instrument:Instrument; date:string; informant:string; normSex:string;
  answers:(number|null)[]; age?:number|null; rows?:ScoreRow[]; rule?:string;
  table:boolean; chart:boolean;
};
export type AssessmentSummary = {id:string; title:string; revision:number; finalizedAt:string|null; updatedAt:string};
export type ReportResult = Pick<Application, 'instrument' | 'informant' | 'date' | 'rule'> & {title:string; rows:ScoreRow[]};
export type Assessment = AssessmentSummary & { applications:Application[]; report:string; results?:Record<string,ReportResult> };
export const instruments = {
  dass21:{label:'DASS-21',size:21},
  family:{label:'Barkley · Família',size:41},
  school:{label:'Barkley · Escola',size:26},
};
// Formulário brasileiro: Vignola e Tucci (2014), versão publicada pela UNSW.
export const dassItems = [
  "Achei difícil me acalmar",
  "Senti minha boca seca",
  "Não consegui vivenciar nenhum sentimento positivo",
  "Tive dificuldade em respirar em alguns momentos (ex. respiração ofegante, falta de ar, sem ter feito nenhum esforço físico)",
  "Achei difícil ter iniciativa para fazer as coisas",
  "Tive a tendência de reagir de forma exagerada às situações",
  "Senti tremores (ex. nas mãos)",
  "Senti que estava sempre nervoso",
  "Preocupei-me com situações em que eu pudesse entrar em pânico e parecesse ridículo (a)",
  "Senti que não tinha nada a desejar",
  "Senti-me agitado",
  "Achei difícil relaxar",
  "Senti-me depressivo (a) e sem ânimo",
  "Fui intolerante com as coisas que me impediam de continuar o que eu estava fazendo",
  "Senti que ia entrar em pânico",
  "Não consegui me entusiasmar com nada",
  "Senti que não tinha valor como pessoa",
  "Senti que estava um pouco emotivo/sensível demais",
  "Sabia que meu coração estava alterado mesmo não tendo feito nenhum esforço físico (ex. aumento da frequência cardíaca, disritmia cardíaca)",
  "Senti medo sem motivo",
  "Senti que a vida não tinha sentido"
];
