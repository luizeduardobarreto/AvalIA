import {createContext,useContext} from 'react';
import {Node} from '@tiptap/core';
import {NodeViewWrapper,ReactNodeViewRenderer,type NodeViewProps} from '@tiptap/react';
import {instruments,type ReportResult,type ScoreRow} from '../lib/assessments';

export const ReportResultsContext = createContext<Record<string,ReportResult>>({});
export type ResultKind = 'table' | 'chart';
const scoreFormat = new Intl.NumberFormat('pt-BR');

export function ResultTable({rows}: {rows: ScoreRow[]}) {
  return <table className="av-result-table"><thead><tr><th>Subescala</th><th>Escore</th><th>Faixa / limiar</th></tr></thead>
    <tbody>{rows.map(row => <tr key={row.label}><td>{row.label}</td><td>{row.score ?? '—'}</td><td>{row.classification}</td></tr>)}</tbody></table>;
}

function ScoreChartRow({row}: {row:ScoreRow}) {
  const min = row.min ?? 0;
  const position = (value:number) => Math.min(100,Math.max(0,100*(value-min)/(row.max-min)));
  const thresholds = row.thresholds ?? [];
  const score = row.score === null ? null : position(row.score);
  return <div className="av-score-line">
    <strong>{row.label}</strong>
    <span>{row.score === null ? '—' : scoreFormat.format(row.score)} · {row.classification}</span>
    <svg viewBox="-1 0 102 10" preserveAspectRatio="none" aria-hidden="true">
      <rect y="2" width="100" height="6" fill="#e2e8f0"/>
      {score !== null && <rect y="2" width={score} height="6" fill="#0879ac"/>}
      {thresholds.map(value=><line key={value} x1={position(value)} x2={position(value)} y2="10" stroke="#334155" vectorEffect="non-scaling-stroke"/>)}
      {score !== null && <line x1={score} x2={score} y1="1" y2="9" stroke="#075985" strokeWidth="2" vectorEffect="non-scaling-stroke"/>}
    </svg>
    <small>Escala {scoreFormat.format(min)}–{scoreFormat.format(row.max)}
      {thresholds.length > 0 && <> · {thresholds.length===1 ? 'Referência' : 'Limiares'} {thresholds.map(value=>scoreFormat.format(value)).join(' / ')}</>}
    </small>
  </div>;
}

export function ReportResultBlock({result,kind}: {result?:ReportResult;kind:ResultKind}) {
  if (!result) return <p className="av-result-missing">Resultado pendente. Recalcule ou remova este bloco antes de finalizar.</p>;
  return <section className="av-report-result">
    <strong>{instruments[result.instrument].label} · {result.informant}</strong>
    <small>{result.title} · {result.date.split('-').reverse().join('/')} · {result.rule}</small>
    {(result.instrument==='scaredParent' || result.instrument==='scaredChild') && <small>Instrumento de rastreio. O resultado requer interpretação clínica.</small>}
    {kind==='table' ? <ResultTable rows={result.rows}/> : <figure className="av-score-chart">
      <figcaption>Escore na escala de cada medida</figcaption>
      {result.rows.map(row=><ScoreChartRow row={row} key={row.label}/>)}
    </figure>}
  </section>;
}

function ResultNodeView({node,deleteNode,editor}: NodeViewProps) {
  const results = useContext(ReportResultsContext);
  return <NodeViewWrapper className="av-editor-result" contentEditable={false}>
    <ReportResultBlock result={results[node.attrs.resultKey]} kind={node.attrs.kind}/>
    {editor.isEditable && <button type="button" className="btn btn-secondary btn-sm" onClick={deleteNode}>Remover bloco</button>}
  </NodeViewWrapper>;
}

export const ReportResultNode = Node.create({
  name:'reportResult', group:'block', atom:true, draggable:true,
  addAttributes() {
    return {
      resultKey:{default:null, parseHTML:element=>element.getAttribute('data-result-key'),
        renderHTML: attrs=>({'data-result-key':attrs.resultKey})},
      kind:{default:'table',parseHTML:element=>element.getAttribute('data-result-kind'),
        renderHTML: attrs=>({'data-result-kind':attrs.kind})},
    };
  },
  parseHTML() { return [{tag:'div[data-result-key][data-result-kind]'}]; },
  renderHTML({HTMLAttributes}) {return ['div',HTMLAttributes];},
  addNodeView() {return ReactNodeViewRenderer(ResultNodeView);},
});

export const ReportPageBreak = Node.create({
  name:'reportPageBreak',group:'block',atom:true,
  parseHTML() {return [{tag:'hr[data-page-break]',priority:100}];},
  renderHTML() {return ['hr',{'data-page-break':'true'}];},
});
