import {useEffect, useState} from 'react';
import {api} from '../lib/api';
import {dassItems, defaultReportAppearance, scaredParentItems, instruments, type Application, type Assessment, type AssessmentSummary, type Instrument, type ReportResult, type ReportSigner} from '../lib/assessments';
import {RichTextEditor} from './RichTextEditor';
import {ReportResultsContext,ResultTable} from './ReportResults';
import {AssessmentReport,resultLabel} from './AssessmentReport';
import '../styles/assessments.css';

function applicationResults(assessment:Assessment, own=false): Record<string,ReportResult> {
  return Object.fromEntries(assessment.applications.flatMap(app=>
    app.informant.trim() && app.rows?.length && app.rows.every(row=>row.score!==null)
      ? [[`${assessment.id}:${app.id}:${own?0:assessment.revision}`,{
        title:assessment.title,instrument:app.instrument,informant:app.informant,date:app.date,rows:app.rows,rule:app.rule,
      }]] : []));
}

function migrateReport(assessment:Assessment):Assessment {
  if (assessment.results) return assessment;
  const blocks = assessment.applications.flatMap(app=>['table','chart'].filter(kind=>app[kind as 'table'|'chart']).map(kind=>
    `<div data-result-key="${assessment.id}:${app.id}:0" data-result-kind="${kind}"></div>`));
  return {...assessment,report:assessment.report+blocks.join('')};
}

function ApplicationForm({application, locked, onChange, onRemove}: {
  application:Application; locked:boolean; onChange:(app:Application)=>void; onRemove:()=>void;
}) {
  const {instrument, answers} = application;
  const dass = instrument === 'dass21';
  const scared = instrument === 'scaredParent';
  const barkley = instrument === 'family' || instrument === 'school';
  const [expanded,setExpanded] = useState(true);
  const update = (patch:Partial<Application>) => onChange({...application,...patch,rows:undefined,table:false,chart:false});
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
        {barkley && <label className="field-label">Tabela normativa
          <select className="input" value={application.normSex} onChange={e=>update({normSex:e.target.value})}>
            <option value="">Sem classificação normativa</option><option value="M">Meninos</option><option value="F">Meninas</option>
          </select>
        </label>}
      </fieldset>
      {dass ? <p>Última semana. 0: não se aplicou, 1: em algum grau, 2: em grau considerável, 3: muito ou na maioria do tempo.</p>
        : scared ? <p>Considere os últimos 3 meses. 0: nunca ou raramente, 1: algumas vezes, 2: bastante ou frequentemente.</p>
        : <p>Transcreva as respostas do formulário de origem. Na escala de frequência: 0 a 3. No bloco de conduta da Família: Não ou Sim.</p>}
      <fieldset disabled={locked} className="av-assessment-items">
        {answers.map((answer,i) => {
          const binary = instrument === 'family' && i >= 26;
          return <label key={i} className="av-assessment-item">
            <span>{dass ? `${i+1}. ${dassItems[i]}` : scared ? `${i+1}. ${scaredParentItems[i]}` : binary ? `Conduta · item ${i-25}` : `Sintomas · item ${i+1}`}</span>
            <select className="input" aria-label={binary ? `Conduta ${i-25}` : `Item ${i+1}`} value={answer ?? ''} onChange={e=>{
              const value = e.target.value;
              update({answers:answers.map((old,j)=>i===j ? value === '' ? null : Number(value) : old)});
            }}>
              <option value="">Em branco</option>
              {(binary?[0,1]:scared?[0,1,2]:[0,1,2,3]).map(option=><option key={option} value={option}>{binary ? option===1?'Sim':'Não' : option}</option>)}
            </select>
          </label>;
        })}
      </fieldset>
    </>}
    {application.rows ? <>
      {application.age != null && !dass && <p>Idade na aplicação: {application.age} anos</p>}
      <ResultTable rows={application.rows}/>
      {scared && <p className="page-sub">Resultado de rastreio. Requer interpretação clínica.</p>}
    </> : <p className="page-sub">Salve para calcular e revisar os resultados.</p>}
  </section>;
}

export function AssessmentWorkspace({patientId,clinicId,initialAssessmentId,onClose}: {patientId:string;clinicId:string;initialAssessmentId?:string;onClose:()=>void}) {
  const [list,setList] = useState<AssessmentSummary[]>([]);
  const [showDeleted,setShowDeleted] = useState(false);
  const [draft,setDraft] = useState<Assessment|null>(null);
  const [name,setName] = useState('');
  const [signer,setSigner] = useState<ReportSigner|null>(null);
  const [busy,setBusy] = useState(true);
  const [dirty,setDirty] = useState(false);
  const [error,setError] = useState('');
  const [status,setStatus] = useState('');
  const [tab,setTab] = useState<'analysis'|'report'>('analysis');
  const [preview,setPreview] = useState(false);
  const [review,setReview] = useState(false);
  const [autoPrint,setAutoPrint] = useState(false);
  const [source,setSource] = useState('');
  const [external,setExternal] = useState<Record<string,ReportResult>>({});
  const [chosen,setChosen] = useState('');
  const [parts,setParts] = useState({table:true,chart:false});

  useEffect(()=>{
    let active = true;
    Promise.all([api.admin.listAssessments(patientId,clinicId),
      initialAssessmentId ? api.admin.getAssessment(patientId,initialAssessmentId,clinicId) : Promise.resolve(null),
    ]).then(([result,initial])=>{
      if (!active) return;
      setList(result.assessments);setName(result.patientName);setSigner(result.signer);
      if (initial) {setDraft(migrateReport(initial));setTab(initial.finalizedAt?'report':'analysis');}
    }).catch(error=>{if (active) setError(error.message);}).finally(()=>{if (active) setBusy(false);});
    return ()=>{active=false;};
  },[patientId,clinicId,initialAssessmentId]);

  function edit(next:Assessment) {setDraft(next);setDirty(true);setStatus('Alterações não salvas');}
  async function open(id?:string) {
    setBusy(true);setError('');setStatus('');
    try {
      const loaded = id ? await api.admin.getAssessment(patientId,id,clinicId) : await api.admin.createAssessment(patientId,clinicId);
      setDraft(migrateReport(loaded));
      setTab(loaded.finalizedAt?'report':'analysis');
      setPreview(false);setExternal({});setSource('');setChosen('');
      setDirty(false);
    } catch (error) {setError((error as Error).message);}
    finally {setBusy(false);}
  }
  async function changeState(item:AssessmentSummary, action:'reopen'|'delete'|'restore') {
    if (busy) return;
    if (action==='reopen' && !window.confirm('Reabrir como rascunho? A versão finalizada anterior será preservada.')) return;
    if (action==='delete' && !window.confirm('Mover esta avaliação para a lixeira? Você poderá restaurá-la no histórico.')) return;
    setBusy(true);setError('');setStatus('');
    try {
      const updated=await api.admin.changeAssessmentState(patientId,item,action,clinicId);
      setList(existing=>[updated,...existing.filter(row=>row.id!==updated.id)]);
      if (action==='reopen') {
        setDraft(migrateReport(updated));setTab('analysis');setPreview(false);setExternal({});setSource('');setChosen('');setDirty(false);
      }
      setStatus(action==='reopen'?'Avaliação reaberta.':action==='delete'?'Avaliação movida para a lixeira.':'Avaliação restaurada.');
    } catch (error) {
      setError((error as Error).message);
      const refreshed=await api.admin.listAssessments(patientId,clinicId).catch(()=>null);
      if (refreshed) setList(refreshed.assessments);
    } finally {setBusy(false);}
  }
  function backToHistory() {
    if (dirty && !window.confirm('Voltar ao histórico sem salvar as alterações?')) return;
    setDraft(null);setDirty(false);setPreview(false);setError('');setStatus('');
  }
  async function save(finalize:boolean, report=draft) {
    if (!report || busy) return;
    setBusy(true);setError('');
    try {
      const saved = await api.admin.saveAssessment(patientId,report,finalize,clinicId);
      setDraft(saved);setDirty(false);
      setList(existing=>[saved,...existing.filter(item=>item.id!==saved.id)]);
      setStatus(finalize?'Relatório finalizado em testes.':'Rascunho salvo. Resultados atualizados.');
      return saved;
    } catch (error) {setError((error as Error).message);}
    finally {setBusy(false);}
  }
  function closePreview() {setPreview(false);setReview(false);setAutoPrint(false);}
  async function signReport(print:boolean) {
    if (!draft || !signer) return;
    const saved=await save(true,{...draft,signer});
    if (!saved) return;
    setReview(false);
    if (print) setAutoPrint(true);
    else {closePreview();setDraft(null);}
  }
  async function applyAppearanceDefault() {
    if (!draft || busy) return;
    setBusy(true);setError('');
    try {
      const {appearance}=await api.admin.getReportAppearance(clinicId);
      edit({...draft,appearance:appearance ?? defaultReportAppearance});
      setStatus('Padrão aplicado. Salve o rascunho para guardar a aparência.');
    } catch (error) {setError((error as Error).message);}
    finally {setBusy(false);}
  }
  async function loadSource(id:string) {
    setSource(id);setChosen('');setError('');
    if (!id) return;
    setBusy(true);
    try {
      const assessment=await api.admin.getAssessment(patientId,id,clinicId);
      const found=applicationResults(assessment);
      setExternal(previous=>({...previous,...found}));
      setChosen(Object.keys(found)[0] ?? '');
      if (!Object.keys(found).length) setError('Esta avaliação ainda não tem aplicações completas e salvas.');
    } catch (error) {setError((error as Error).message);}
    finally {setBusy(false);}
  }
  async function editableCopy() {
    if (!draft || busy) return;
    setBusy(true);setError('');
    try {
      const saved=await api.admin.createAssessment(patientId,clinicId,draft.id);
      setDraft(migrateReport(saved));setList(existing=>[saved,...existing]);setTab('report');setPreview(false);setDirty(false);
      setStatus('Cópia editável criada.');
    } catch (error) {setError((error as Error).message);}
    finally {setBusy(false);}
  }
  const locked = busy || !!draft?.finalizedAt;
  const ready = !!draft && draft.applications.every(app=>app.informant.trim() && !app.answers.includes(null) && app.rows)
    && (!!draft.applications.length || !!draft.report.replace(/<[^>]+>/g,'').trim() || /<img |data-result-key=/.test(draft.report));
  const own = draft ? applicationResults(draft,true) : {};
  const savedExternal = Object.fromEntries(Object.entries(draft?.results ?? {}).filter(([ref])=>!ref.startsWith(draft?.id+':')));
  const results = {...external,...savedExternal,...own};
  const options = Object.entries(source ? external : own).filter(([ref])=>!source || ref.startsWith(source+':'));
  const currentChoice = options.some(([ref])=>ref===chosen) ? chosen : options[0]?.[0] ?? '';
  const history = list.filter(item=>!!item.deletedAt===showDeleted);
  return <div className="av-workspace av-assessment">
    <header className="page-head"><div><h1 className="page-title">Avaliações</h1><p className="page-sub">{name} · Ambiente de testes</p></div>
      <button className="btn btn-secondary" disabled={busy} onClick={()=>{if (!dirty || window.confirm('Sair sem salvar as alterações?')) onClose();}}>Voltar ao prontuário</button>
    </header>
    {error && <p className="auth-error" role="alert">{error}</p>}
    {status && <p className="page-sub" role="status">{status}</p>}
    {!draft ? <section className="panel av-assessment-panel">
      <div className="av-assessment-actions">
        <h2>{showDeleted?'Lixeira':'Histórico de avaliações'}</h2>
        {!showDeleted && <button className="btn btn-primary" disabled={busy} onClick={()=>void open()}>Nova avaliação</button>}
        <button className="btn btn-secondary" disabled={busy} onClick={()=>setShowDeleted(!showDeleted)}>{showDeleted?'Voltar ao histórico':'Ver lixeira'}</button>
      </div>
      {busy && <p role="status">Carregando avaliações…</p>}
      {!busy && !history.length && <p className="page-sub">{showDeleted?'A lixeira está vazia.':'Nenhuma avaliação registrada.'}</p>}
      {history.map(item=><article key={item.id} className="av-assessment-history-row">
        <div><strong>{item.title}</strong><p className="page-sub">
          {item.finalizedAt?'Finalizada':'Rascunho'} · {new Date(item.updatedAt).toLocaleDateString('pt-BR')}
        </p></div>
        <div className="av-assessment-actions">
          {showDeleted ? <button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>void changeState(item,'restore')}>Restaurar</button> : <>
            <button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>void open(item.id)}>{item.finalizedAt?'Visualizar':'Editar'}</button>
            {item.finalizedAt && <button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>void changeState(item,'reopen')}>Reabrir para editar</button>}
            <button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>void changeState(item,'delete')}>Excluir</button>
          </>}
        </div>
      </article>)}
    </section> : <>
      <button className="btn btn-secondary" disabled={busy} onClick={backToHistory}>Voltar ao histórico</button>
      <nav className="av-assessment-actions" aria-label="Etapas da avaliação">
        <button className={`btn ${tab==='analysis'?'btn-primary':'btn-secondary'}`} onClick={()=>{setTab('analysis');setPreview(false);}}>1. Análise</button>
        <button className={`btn ${tab==='report'?'btn-primary':'btn-secondary'}`} onClick={()=>setTab('report')}>2. Montar relatório</button>
      </nav>
      {tab==='analysis' && <><section className="panel av-assessment-panel">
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
      {!draft.finalizedAt && <button className="btn btn-primary" disabled={locked} onClick={()=>void save(false)}>Salvar e calcular</button>}
      </>}
      {tab==='report' && <>
        {!draft.finalizedAt && <section className="panel av-assessment-panel">
          <header><h2>Montar relatório</h2><p className="page-sub">Escreva sua análise e insira resultados na posição do cursor.</p></header>
          <div className="av-assessment-fields">
            <label className="field-label">Título do relatório<input className="input" maxLength={160} value={draft.title} disabled={locked}
              onChange={e=>edit({...draft,title:e.target.value})}/></label>
          </div>
          <ReportResultsContext.Provider value={results}>
            <RichTextEditor key={draft.id} label="Corpo do relatório" value={draft.report} allowImages disabled={locked}
              onChange={report=>edit({...draft,report})}
              sidePanel={editor=><aside className="av-report-insert" aria-label="Resultados para o relatório">
                <h3>Gráficos e tabelas</h3>
                <label>Avaliação <select className="input" value={source} disabled={busy} onChange={e=>void loadSource(e.target.value)}>
                  <option value="">Avaliação atual</option>
                  {list.filter(item=>item.id!==draft.id && !item.deletedAt).map(item=><option key={item.id} value={item.id}>{item.title} · {new Date(item.updatedAt).toLocaleDateString('pt-BR')}</option>)}
                </select></label>
                <label>Resultado <select className="input" value={currentChoice} disabled={!options.length || locked} onChange={e=>setChosen(e.target.value)}>
                  {!options.length && <option value="">Sem resultados salvos</option>}
                  {options.map(([key,result])=><option key={key} value={key}>{resultLabel(result)}</option>)}
                </select></label>
                <label><input type="checkbox" checked={parts.table} disabled={locked} onChange={e=>setParts({...parts,table:e.target.checked})}/> Tabela</label>
                <label><input type="checkbox" checked={parts.chart} disabled={locked} onChange={e=>setParts({...parts,chart:e.target.checked})}/> Gráfico</label>
                <button type="button" disabled={locked || !currentChoice || (!parts.table && !parts.chart)} onClick={()=>{
                  const blocks=(['table','chart'] as const).filter(kind=>parts[kind]).map(kind=>({type:'reportResult',attrs:{resultKey:currentChoice,kind}}));
                  editor.chain().focus().insertContent([...blocks,{type:'paragraph'}]).run();
                }}>Inserir no texto</button>
              </aside>}
            />
          </ReportResultsContext.Provider>
          <button type="button" className="btn btn-secondary" disabled={locked} onClick={()=>void applyAppearanceDefault()}>Aplicar padrão atual de impressão</button>
          <div>
            <label><input type="checkbox" checked={!!draft.signer} disabled={locked || (!signer && !draft.signer)}
              onChange={e=>edit({...draft,signer:e.target.checked ? signer : null})}/> Incluir assinatura profissional no relatório</label>
            {draft.signer ? <p className="page-sub">{draft.signer.name} · {draft.signer.registry}</p>
              : !signer && <p className="page-sub">Vincule um profissional à conta e informe o registro no conselho em Meu perfil.</p>}
          </div>
        </section>}
        <footer className="av-assessment-actions">
          {!draft.finalizedAt && <>
            <button className="btn btn-secondary" disabled={locked} onClick={()=>void save(false)}>Salvar rascunho</button>
            <button className="btn btn-primary" disabled={locked || !ready} onClick={()=>{setError('');setReview(true);setPreview(true);}}>Finalizar relatório</button>
          </>}
          {draft.finalizedAt && <button className="btn btn-secondary" disabled={busy} onClick={()=>void editableCopy()}>Criar cópia editável</button>}
          {!preview && <button className="btn btn-secondary" onClick={()=>setPreview(true)}>Prévia A4</button>}
        </footer>
        {preview && <AssessmentReport key={draft.finalizedAt ?? 'draft'} title={draft.title} patient={name}
          signer={review?signer:draft.signer} appearance={draft.appearance} html={draft.report} results={results}
          onClose={closePreview} onSign={review?print=>void signReport(print):undefined} busy={busy}
          autoPrint={autoPrint} actionError={error}/>}
      </>}
    </>}
  </div>;
}
