import {createContext,useContext} from 'react';
import {Node} from '@tiptap/core';
import {NodeViewWrapper,ReactNodeViewRenderer,type NodeViewProps} from '@tiptap/react';
import {instruments,type ReportResult,type ScoreRow} from '../lib/assessments';

export const ReportResultsContext = createContext<Record<string,ReportResult>>({});
export type ResultKind = 'table' | 'chart';

export function ResultTable({rows}: {rows: ScoreRow[]}) {
  return <table className="av-result-table"><thead><tr><th>Subescala</th><th>Escore</th><th>Faixa / limiar</th></tr></thead>
    <tbody>{rows.map(row => <tr key={row.label}><td>{row.label}</td><td>{row.score ?? '—'}</td><td>{row.classification}</td></tr>)}</tbody></table>;
}

export function ReportResultBlock({result,kind}: {result?:ReportResult;kind:ResultKind}) {
  if (!result) return <p className="av-result-missing">Resultado pendente. Recalcule ou remova este bloco antes de finalizar.</p>;
  return <section className="av-report-result">
    <strong>{instruments[result.instrument].label} · {result.informant}</strong>
    <small>{result.title} · {result.date.split('-').reverse().join('/')} · {result.rule}</small>
    {result.instrument==='scaredParent' && <small>Instrumento de rastreio. O resultado requer interpretação clínica.</small>}
    {kind==='table' ? <ResultTable rows={result.rows}/> : <figure className="av-score-chart">
      <figcaption>Escore por subescala em relação ao máximo</figcaption>
      {result.rows.map(row=><div className="av-score-line" key={row.label}>
        <span>{row.label}</span>
        <svg viewBox="0 0 100 5" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="5" fill="#e2e8f0"/><rect width={(row.score ?? 0)/row.max*100} height="5" fill="#0879ac"/></svg>
        <span>{row.score}/{row.max}</span>
      </div>)}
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
