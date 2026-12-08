import {useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {api} from '../lib/api';
import {dassItems, instruments, type Application, type Assessment, type AssessmentSummary, type Instrument, type ScoreRow} from '../lib/assessments';
import {RichContent, RichTextEditor} from './RichTextEditor';
import '../styles/assessments.css';

function ResultTable({rows}: {rows: ScoreRow[]}) {
  return <table className="data-table"><thead><tr><th>Subescala</th><th>Escore</th><th>Faixa / limiar</th></tr></thead>
    <tbody>{rows.map(row => <tr key={row.label}><td>{row.label}</td><td>{row.score ?? '—'}</td><td>{row.classification}</td></tr>)}</tbody></table>;
}

function ResultChart({rows}: {rows: ScoreRow[]}) {
  return <figure className="av-score-chart">
    <figcaption>Escore por subescala em relação ao máximo</figcaption>
    {rows.filter(row => row.score !== null).map(row => <label key={row.label}>{row.label}
      <span><meter min={0} max={row.max} value={row.score!} /> {row.score}/{row.max}</span>
    </label>)}
  </figure>;
}

function ApplicationForm({application, locked, onChange, onRemove}: {
  application:Application; locked:boolean; onChange:(app:Application)=>void; onRemove:()=>void;
}) {
  const {instrument, answers} = application;
  const dass = instrument === 'dass21';
  const [expanded,setExpanded] = useState(true);
  const update = (patch:Partial<Application>) => onChange({...application,...patch,rows:undefined,table:false,chart:false});
  const complete = answers.every(answer => answer !== null);
  return <section className="panel av-assessment-panel">
    <header className="av-assessment-actions"><h3>{instruments[instrument].label}</h3>
      <button className="btn btn-secondary btn-sm" onClick={()=>setExpanded(!expanded)} aria-expanded={expanded}>{expanded?'Recolher':'Abrir ficha'}</button>
      {!locked && <button className="btn btn-secondary btn-sm" onClick={()=>{if (window.confirm('Remover esta aplicação do rascunho?')) onRemove();}}>Remover aplicação</button>}
    </header>
    <div className="page-sub">{answers.filter(answer=>answer !== null).length} de {answers.length} respostas</div>
    {expanded && <>
      <fieldset disabled={locked} className="av-assessment-fields">
        <label className="field-label">Data da aplicação<input className="input" type="date" value={application.date}
          onChange={e=>update({date:e.target.value})}/></label>
        <label className="field-label">Informante<input className="input" maxLength={120} value={application.informant}
          onChange={e=>update({informant:e.target.value})}/></label>
        {!dass && <label className="field-label">Tabela normativa
          <select className="input" value={application.normSex} onChange={e=>update({normSex:e.target.value})}>
            <option value="">Sem classificação normativa</option><option value="M">Meninos</option><option value="F">Meninas</option>
          </select>
        </label>}
      </fieldset>
      {dass ? <p>Última semana. 0: não se aplicou, 1: em algum grau, 2: em grau considerável, 3: muito ou na maioria do tempo.</p>
        : <p>Transcreva as respostas do formulário de origem. Na escala de frequência: 0 a 3. No bloco de conduta da Família: Não ou Sim.</p>}
      <fieldset disabled={locked} className="av-assessment-items">
        {answers.map((answer,i) => {
          const binary = instrument === 'family' && i >= 26;
          return <label key={i} className="av-assessment-item">
            <span>{dass ? `${i+1}. ${dassItems[i]}` : binary ? `Conduta · item ${i-25}` : `Sintomas · item ${i+1}`}</span>
            <select className="input" aria-label={binary ? `Conduta ${i-25}` : `Item ${i+1}`} value={answer ?? ''} onChange={e=>{
              const value = e.target.value;
              update({answers:answers.map((old,j)=>i===j ? value === '' ? null : Number(value) : old)});
            }}>
              <option value="">Em branco</option>
              {(binary?[0,1]:[0,1,2,3]).map(option=><option key={option} value={option}>{binary ? option===1?'Sim':'Não' : option}</option>)}
            </select>
          </label>;
        })}
      </fieldset>
    </>}
    {application.rows ? <>
      {application.age != null && !dass && <p>Idade na aplicação: {application.age} anos</p>}
      <ResultTable rows={application.rows}/>
      {complete && <fieldset disabled={locked} className="av-assessment-actions">
        <label><input type="checkbox" checked={application.table} onChange={e=>onChange({...application,table:e.target.checked})}/> Incluir tabela no relatório</label>
        <label><input type="checkbox" checked={application.chart} onChange={e=>onChange({...application,chart:e.target.checked})}/> Incluir gráfico no relatório</label>
      </fieldset>}
    </> : <p className="page-sub">Salve para calcular e revisar os resultados.</p>}
  </section>;
}

export function AssessmentWorkspace({patientId,clinicId,onClose}: {patientId:string;clinicId:string;onClose:()=>void}) {
  const [list,setList] = useState<AssessmentSummary[]>([]);
  const [draft,setDraft] = useState<Assessment|null>(null);
  const [name,setName] = useState('');
  const [busy,setBusy] = useState(true);
  const [dirty,setDirty] = useState(false);
  const [error,setError] = useState('');
  const [status,setStatus] = useState('');

  useEffect(()=>{
    let active = true;
    api.admin.listAssessments(patientId,clinicId).then(result=>{
      if (active) {setList(result.assessments);setName(result.patientName);}
    }).catch(error=>{if (active) setError(error.message);}).finally(()=>{if (active) setBusy(false);});
    return ()=>{active=false;};
  },[patientId,clinicId]);

  function edit(next:Assessment) {setDraft(next);setDirty(true);setStatus('Alterações não salvas');}
  async function open(id?:string) {
    setBusy(true);setError('');setStatus('');
    try {
      setDraft(id ? await api.admin.getAssessment(patientId,id,clinicId) : await api.admin.createAssessment(patientId,clinicId));
      setDirty(false);
    } catch (error) {setError((error as Error).message);}
    finally {setBusy(false);}
  }
  async function save(finalize:boolean) {
    if (!draft || busy) return;
    setBusy(true);setError('');
    try {
      const saved = await api.admin.saveAssessment(patientId,draft,finalize,clinicId);
      setDraft(saved);setDirty(false);
      setList(existing=>[saved,...existing.filter(item=>item.id!==saved.id)]);
      setStatus(finalize?'Relatório finalizado em testes.':'Rascunho salvo. Resultados atualizados.');
    } catch (error) {setError((error as Error).message);}
    finally {setBusy(false);}
  }
  const locked = busy || !!draft?.finalizedAt;
  const ready = !!draft?.applications.length && draft.applications.every(app=>app.informant.trim() && !app.answers.includes(null) && app.rows);
  const report = draft && <article className="av-assessment-report">
    <h2>{draft.title}</h2>
    <p>{name} · Ambiente de testes</p>
    <RichContent html={draft.report}/>
    {draft.applications.filter(app=>app.table || app.chart).map(app=><section key={app.id}>
      <h3>{instruments[app.instrument].label} · {app.informant}</h3>
      <p>{app.date.split('-').reverse().join('/')} · {app.rule}</p>
      {app.table && app.rows && <ResultTable rows={app.rows}/>}
      {app.chart && app.rows && <ResultChart rows={app.rows}/>}
    </section>)}
  </article>;
  return <div className="av-workspace av-assessment">
    <header className="page-head"><div><h1 className="page-title">Avaliações</h1><p className="page-sub">{name} · Ambiente de testes</p></div>
      <button className="btn btn-secondary" disabled={busy} onClick={()=>{if (!dirty || window.confirm('Sair sem salvar as alterações?')) onClose();}}>Voltar ao prontuário</button>
    </header>
    {error && <p className="auth-error" role="alert">{error}</p>}
    {status && <p className="page-sub" role="status">{status}</p>}
    {!draft ? <section className="panel av-assessment-panel">
      <button className="btn btn-primary" disabled={busy} onClick={()=>void open()}>Nova avaliação</button>
      {busy && <p role="status">Carregando avaliações…</p>}
      {list.map(item=><button key={item.id} className="btn btn-secondary" disabled={busy} onClick={()=>void open(item.id)}>
        {item.title} · {item.finalizedAt?'Finalizada':'Rascunho'} · {new Date(item.updatedAt).toLocaleDateString('pt-BR')}
      </button>)}
    </section> : <>
      <section className="panel av-assessment-panel">
        <label className="field-label">Título da avaliação<input className="input" maxLength={160} value={draft.title} disabled={locked}
          onChange={e=>edit({...draft,title:e.target.value})}/></label>
        {!draft.finalizedAt && <div className="av-assessment-actions">{Object.entries(instruments).map(([id,instrument])=>
          <button className="btn btn-secondary" key={id} disabled={locked || draft.applications.length>=12}
            onClick={()=>edit({...draft,applications:[...draft.applications,{id:crypto.randomUUID(),instrument:id as Instrument,
              date:new Date().toLocaleDateString('sv-SE'),informant:id==='dass21'?'Paciente':'',normSex:'',
              answers:Array(instrument.size).fill(null),table:false,chart:false}]})}>Adicionar {instrument.label}</button>)}</div>}
      </section>
      {draft.applications.map(app=><ApplicationForm key={app.id} application={app} locked={locked}
        onRemove={()=>edit({...draft,applications:draft.applications.filter(item=>item.id!==app.id)})}
        onChange={next=>edit({...draft,applications:draft.applications.map(item=>item.id===next.id?next:item)})}/>)}
      {!draft.finalizedAt && <section className="panel"><h2>Texto do relatório</h2>
        <RichTextEditor label="Texto do relatório" value={draft.report} allowImages disabled={locked}
          onChange={report=>edit({...draft,report})}/>
      </section>}
      <section className="panel"><h2>Prévia do relatório</h2>{report}</section>
      <footer className="av-assessment-actions">
        {!draft.finalizedAt && <>
          <button className="btn btn-secondary" disabled={locked} onClick={()=>void save(false)}>Salvar e calcular</button>
          <button className="btn btn-primary" disabled={locked || dirty || !ready} onClick={()=>void save(true)}>Finalizar relatório</button>
        </>}
        {draft.finalizedAt && <button className="btn btn-primary" onClick={()=>window.print()}>Imprimir / salvar PDF</button>}
      </footer>
      {draft.finalizedAt && createPortal(<div className="av-assessment-print">{report}</div>,document.body)}
    </>}
  </div>;
}
