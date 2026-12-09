import instrumentCatalog from '../../server/instruments.json';

export const instruments = instrumentCatalog;
export type Instrument = keyof typeof instruments;
export type ScoreRow = {label:string; score:number|null; min?:number; max:number; classification:string; thresholds?:number[]};
export type Application = {
  id:string; instrument:Instrument; date:string; informant:string; normSex:string;
  answers:(number|null)[]; age?:number|null; rows?:ScoreRow[]; rule?:string;
  online?:{receivedAt:string; context:string[]; answers:number[]; informant:string};
  table:boolean; chart:boolean; context?:string[];
};
export type AssessmentSummary = {id:string; title:string; revision:number; finalizedAt:string|null; deletedAt?:string|null; updatedAt:string};
export type ReportResult = Pick<Application, 'instrument' | 'informant' | 'date' | 'rule'> & {title:string; rows:ScoreRow[]};
export type ReportAppearance = {
  header:string; footer:string; accent:string; alignment:'left'|'center';
  showBrand:boolean; letterhead:string; signatureImage:string;
  top:number; bottom:number; left:number; right:number;
  watermark?:string; watermarkOpacity?:number; watermarkWidth?:number;
  headerDetails?:string; headerStyle?:'line'|'band'|'plain';
  footerAlignment?:'left'|'center'|'right'; footerStyle?:'line'|'band'|'plain';
  signatureAlignment?:'left'|'center'|'right'; signatureWidth?:number; signatureLine?:boolean;
};
export const defaultReportAppearance:ReportAppearance = {
  header:'',footer:'',accent:'#0879ac',alignment:'left',showBrand:true,letterhead:'',signatureImage:'',
  top:18,bottom:18,left:17,right:17,
};
export type ReportSigner = {name:string; registry:string};
export type AssessmentInvite = {id:string; instrument:Instrument; expiresAt:number; receivedAt:string|null; revokedAt:string|null};
export type Assessment = AssessmentSummary & { applications:Application[]; invitations?:AssessmentInvite[]; report:string; appearance?:ReportAppearance; signer?:ReportSigner|null; results?:Record<string,ReportResult> };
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

// Autorrelato infantil da ficha brasileira fornecida, com a ordem de cotação original.
export const scaredChildItems = [
  "Quando eu fico com medo, eu tenho dificuldade de respirar.",
  "Eu sinto dor de cabeça quando estou na escola.",
  "Eu não gosto de estar com pessoas que não conheço bem.",
  "Fico com medo quando durmo fora de casa.",
  "Eu me preocupo se outras pessoas gostam de mim.",
  "Quando eu fico com medo, eu sinto como se eu fosse desmaiar.",
  "Eu sou nervoso(a).",
  "Eu sigo a minha mãe ou o meu pai aonde eles vão.",
  "As pessoas me dizem que pareço nervoso(a).",
  "Eu fico nervoso(a) com pessoas que eu não conheço bem.",
  "Eu tenho dor de barriga na escola.",
  "Quando eu fico com medo, eu acho que vou enlouquecer.",
  "Eu tenho medo de dormir sozinho(a).",
  "Eu me preocupo em ser tão bom quanto as outras crianças.",
  "Quando eu fico com medo, tenho a impressão de que as coisas não são reais.",
  "Eu tenho pesadelos com coisas ruins acontecendo com os meus pais.",
  "Eu fico preocupado(a) quando tenho que ir à escola.",
  "Quando eu fico com medo, o meu coração bate rápido.",
  "Quando eu fico nervoso(a), eu tremo de medo.",
  "Eu tenho pesadelos com alguma coisa ruim acontecendo comigo.",
  "Eu fico preocupado(a) se as coisas vão dar certo para mim.",
  "Quando eu fico com medo, eu suo muito.",
  "Eu sou muito preocupado(a).",
  "Eu fico com muito medo sem nenhum motivo.",
  "Eu tenho medo de ficar sozinho(a) em casa.",
  "Eu tenho dificuldades para falar com pessoas que não conheço bem.",
  "Quando eu fico com medo, eu me sinto sufocado.",
  "As pessoas dizem que eu me preocupo demais.",
  "Eu não gosto de ficar longe da família.",
  "Eu tenho medo de ter ataques de ansiedade (ou ataques de pânico).",
  "Eu tenho medo de que alguma coisa ruim aconteça com meus pais.",
  "Eu fico com vergonha na frente de pessoas que não conheço bem.",
  "Eu me preocupo muito com o que vai acontecer no futuro.",
  "Quando eu fico com medo, eu tenho vontade de vomitar.",
  "Eu me preocupo muito em fazer as coisas bem feitas.",
  "Eu tenho medo de ir à escola.",
  "Eu me preocupo com as coisas que já aconteceram.",
  "Quando eu fico com medo, eu me sinto tonto(a).",
  "Fico nervoso(a) quando estou com outras crianças ou adultos e tenho que fazer algo enquanto eles me olham (por exemplo, ler em voz alta, falar, jogar um jogo ou praticar um esporte).",
  "Eu fico nervoso(a) para ir a festas, bailes ou qualquer lugar onde estejam pessoas que não conheço bem.",
  "Eu sou tímido(a).",
];

export const scaredParentItems = [
  "Quando meu/minha filho(a) fica com medo, ele/ela tem dificuldades para respirar.",
  "Meu/minha filho(a) sente dor de cabeça quando está na escola.",
  "Meu/minha filho(a) não gosta de estar com pessoas que não conhece bem.",
  "Meu/minha filho(a) fica com medo quando dorme fora de casa.",
  "Meu/minha filho(a) se preocupa se as outras pessoas gostam dele/dela.",
  "Quando meu/minha filho(a) fica com medo, ele/ela se sente como se fosse desmaiar",
  "Meu/minha filho(a) é nervoso(a).",
  "Meu/minha filho(a) me segue aonde quer que eu vá.",
  "As pessoas me dizem que meu/minha filho(a) parece nervoso(a).",
  "Meu/minha filho(a) fica nervoso(a) com pessoas que ele não conhece bem.",
  "Meu/minha filho(a) tem dor de barriga na escola.",
  "Quando meu/minha filho(a) fica com medo, ele acha que vai enlouquecer.",
  "Meu/minha filho(a) tem medo de dormir sozinho(a).",
  "Meu/minha filho(a) se preocupa em ser tão bom quanto as outras crianças.",
  "Quando meu/minha filho(a) fica com medo, ele/ela tem a impressão de que as coisas não são reais.",
  "Meu/minha filho(a) tem pesadelos com coisas ruins acontecendo com os seus pais.",
  "Meu/minha filho(a) fica preocupado quando tem que ir à escola.",
  "Quando meu/minha filho(a) fica com medo, o seu coração bate rápido.",
  "Quando meu/minha filho(a) fica nervoso, ele treme de medo.",
  "Meu/minha filho(a) tem pesadelos com alguma coisa ruim acontecendo com ele.",
  "Meu/minha filho(a) fica preocupado se as coisas vão dar certo para ele/ela.",
  "Quando meu/minha filho(a) fica com medo, ele sua muito.",
  "Meu/minha filho(a) é muito preocupado(a).",
  "Meu/minha filho(a) fica com muito medo(a) sem nenhum motivo.",
  "Meu/minha filho(a) tem medo de ficar sozinho(a) em casa.",
  "Meu/minha filho(a) tem dificuldade para falar com pessoas que não conhece bem.",
  "Quando meu/minha filho(a) fica com medo, ele se sente sufocado(a).",
  "As pessoas me dizem que meu/minha filho(a) se preocupa demais.",
  "Meu/minha filho(a) não gosta de ficar longe de sua família.",
  "Meu/minha filho(a) tem medo de ter ataques de ansiedade (ou ataques de pânico).",
  "Meu/minha filho(a) tem medo de que alguma coisa ruim possa acontecer comigo ou com o pai / a mãe dele/dela.",
  "Meu/minha filho(a) fica com vergonha na frente de pessoas que não conhece bem.",
  "Meu/minha filho(a) se preocupa muito com o que vai acontecer no futuro.",
  "Quando meu/minha filho(a) fica com medo, ele tem vontade de vomitar.",
  "Meu/minha filho(a) se preocupa muito em fazer as coisas bem feitas.",
  "Meu/minha filho(a) tem medo de ir à escola.",
  "Meu/minha filho(a) se preocupa com as coisas que já aconteceram.",
  "Quando meu/minha filho(a) fica com medo, ele se sente tonto(a).",
  "Meu/minha filho(a) fica nervoso(a) quando está com outras crianças ou adultos e tem que fazer algo enquanto eles lhe olham (por exemplo, ler em voz alta, falar, jogar um jogo ou praticar um esporte).",
  "Meu/minha filho(a) fica nervoso(a) quando vai a festas, bailes ou qualquer lugar onde estejam pessoas que ele não conhece bem.",
  "Meu/minha filho(a) é tímido(a)."
];

export type AssessmentTemplate = {id:string; name:string; report:string; instruments:Instrument[]};
export type AssessmentPatient = {id:string; name:string; birthDate?:string|null};
export type AssessmentCenterItem = Pick<AssessmentSummary,'id'|'title'|'updatedAt'|'finalizedAt'> & {
  patientId:string; patientName:string; status:'tests'|'waiting'|'report'|'finalized';
  pending:number; expired:number; received:number;
};
export type AssessmentCenter = {items:AssessmentCenterItem[]; page:number; pages:number; responsible:string};

export function assessmentPath(patientId:string, assessmentId:string) {
  return `/admin/pacientes/${encodeURIComponent(patientId)}/avaliacoes/${encodeURIComponent(assessmentId)}`;
}
