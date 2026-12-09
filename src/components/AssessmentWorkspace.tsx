import {useEffect, useState} from 'react';
import {api} from '../lib/api';
import {dassItems, defaultReportAppearance, scaredParentItems, instruments, type Application, type Assessment, type AssessmentSummary, type Instrument, type ReportResult, type ReportSigner} from '../lib/assessments';
import {formContextLabels, formatFormContext} from '../lib/assessmentForms';
import {RichTextEditor} from './RichTextEditor';
import {ReportResultsContext,ResultTable} from './ReportResults';
import {AssessmentReport,resultLabel} from './AssessmentReport';
import '../styles/assessments.css';

const instrumentGroups = {
  barkley:{label:'Barkley',versions:[['family','Pais / família'],['school','Escola / professores']]},
  dass:{label:'DASS-21',versions:[['dass21','Autorrelato']]},
  scared:{label:'SCARED',versions:[['scaredParent','Pais / cuidadores']]},
} as const;
type InstrumentGroup = keyof typeof instrumentGroups;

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
    {application.online && <details>
      <summary>Resposta online recebida em {new Date(application.online.receivedAt).toLocaleString('pt-BR')}</summary>
      <p>Respondente: {application.online.informant}</p>
      {application.online.context.map((value,i)=>value && <p key={i}>
        <strong>{formContextLabels[instrument][i]}:</strong> {formatFormContext(instrument,i,value)}
      </p>)}
      <p>Respostas enviadas: {application.online.answers.join(', ')}</p>
    </details>}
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
  const [group,setGroup] = useState<InstrumentGroup|''>('');
  const [version,setVersion] = useState<Instrument|''>('');
  const [share,setShare] = useState<Record<string,string>>({});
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
  async function createForm() {
    if (!draft || !version || busy) return;
    const current = dirty ? await save(false) : draft;
    if (!current) return;
    setBusy(true);setError('');
    try {
      const result = await api.admin.createAssessmentForm(patientId,current,version,clinicId);
      setDraft(result.assessment);
      setList(existing=>[result.assessment,...existing.filter(item=>item.id!==current.id)]);
      setShare(previous=>({...previous,[result.formId]:window.location.origin+'/responder-avaliacao#'+result.token}));
      setStatus('Link criado. Compartilhe com o respondente antes de sair da avaliação.');
    } catch (failure) {setError((failure as Error).message);}
    finally {setBusy(false);}
  }
  async function revokeForm(formId:string) {
    if (!draft || busy || !window.confirm('Cancelar este link? O respondente perderá o acesso ao formulário.')) return;
    setBusy(true);setError('');
    try {
      const {invitations} = await api.admin.revokeAssessmentForm(patientId,draft.id,formId,clinicId);
      setDraft({...draft,invitations});
      setShare(previous=>Object.fromEntries(Object.entries(previous).filter(([id])=>id!==formId)));
      setStatus('Link cancelado.');
    } catch (failure) {setError((failure as Error).message);}
    finally {setBusy(false);}
  }
  async function refreshForms() {
    if (!draft || busy || (dirty && !window.confirm('Recarregar a avaliação e descartar as alterações locais ainda não salvas?'))) return;
    await open(draft.id);
  }
  async function copyForm(url:string) {
    try {await navigator.clipboard.writeText(url);setStatus('Link copiado.');}
    catch {setError('Selecione o endereço no campo e copie manualmente.');}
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
  const invites = draft?.invitations ?? [];
  const pendingCount = invites.filter(form=>!form.receivedAt && !form.revokedAt && form.expiresAt>Date.now()).length;
  const activeAssessmentId = draft?.id;
  const activeRevision = draft?.revision;
  useEffect(()=>{
    if (!activeAssessmentId || !pendingCount || dirty || busy || tab!=='analysis') return;
    let active = true;
    let checking = false;
    const timer = window.setInterval(async ()=>{
      if (checking || document.hidden) return;
      checking = true;
      try {
        const loaded = await api.admin.getAssessment(patientId,activeAssessmentId,clinicId);
        if (active && loaded.revision!==activeRevision) {
          setDraft(migrateReport(loaded));
          setList(existing=>[loaded,...existing.filter(item=>item.id!==loaded.id)]);
        }
      } catch {
        // A atualização manual continua disponível em caso de falha na conexão.
      } finally {checking=false;}
    },15000);
    return ()=>{active=false;window.clearInterval(timer);};
  },[activeAssessmentId,activeRevision,pendingCount,dirty,busy,tab,patientId,clinicId]);
  const atCapacity = (draft?.applications.length ?? 0)+pendingCount>=12;
  const ready = !!draft && !pendingCount && draft.applications.every(app=>app.informant.trim() && !app.answers.includes(null) && app.rows)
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
        {!draft.finalizedAt && <>
          <h2>Adicionar instrumento</h2>
          <div className="av-assessment-fields">
            <label className="field-label">Instrumento
              <select className="input" disabled={locked} value={group} onChange={event=>{
                const next = event.target.value as InstrumentGroup|'';
                setGroup(next);
                setVersion(next && instrumentGroups[next].versions.length===1 ? instrumentGroups[next].versions[0][0] : '');
              }}>
                <option value="">Selecione o instrumento</option>
                {Object.entries(instrumentGroups).map(([id,item])=><option key={id} value={id}>{item.label}</option>)}
              </select>
            </label>
            {group && <label className="field-label">Versão
              <select className="input" disabled={locked} value={version} onChange={event=>setVersion(event.target.value as Instrument|'')}>
                <option value="">Selecione a versão</option>
                {instrumentGroups[group].versions.map(([id,label])=><option key={id} value={id}>{label}</option>)}
              </select>
            </label>}
          </div>
          <div className="av-assessment-actions">
            <button className="btn btn-secondary" disabled={locked || !version || atCapacity} onClick={()=>{
              if (!version) return;
              edit({...draft,applications:[...draft.applications,{id:crypto.randomUUID(),instrument:version,
                date:new Date().toLocaleDateString('sv-SE'),informant:version==='dass21'?'Paciente':'',normSex:'',
                answers:Array(instruments[version].size).fill(null),table:false,chart:false}]});
            }}>Preencher manualmente</button>
            <button className="btn btn-primary" disabled={locked || !version || atCapacity} onClick={()=>void createForm()}>Gerar link online</button>
          </div>
        </>}
      </section>
      {invites.length>0 && <section className="panel av-assessment-panel av-form-invites">
        <header className="av-assessment-actions"><h2>Formulários online</h2>
          <button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>void refreshForms()}>Atualizar respostas</button>
        </header>
        {invites.map(form=>{
          const state = form.receivedAt ? 'Recebido' : form.revokedAt ? 'Cancelado' : form.expiresAt<=Date.now() ? 'Expirado' : 'Aguardando resposta';
          const url = share[form.id] ?? '';
          const message = 'Preencha o formulário de avaliação enviado pelo seu profissional: '+url;
          return <article className="av-form-invite" key={form.id}>
            <div className="av-assessment-actions"><strong>{instruments[form.instrument].label}</strong><span>{state}</span>
              {state==='Aguardando resposta' && !draft.finalizedAt && <button className="btn btn-secondary btn-sm" disabled={busy}
                onClick={()=>void revokeForm(form.id)}>Cancelar link</button>}
            </div>
            {state==='Aguardando resposta' && <>
              <p className="page-sub">Expira em {new Date(form.expiresAt).toLocaleDateString('pt-BR')}. O respondente confirma a data de nascimento para abrir.</p>
              {url && <>
                <label className="field-label">Link do formulário<input className="input" readOnly value={url} onFocus={event=>event.target.select()}/></label>
                <div className="av-assessment-actions">
                  <button className="btn btn-secondary btn-sm" onClick={()=>void copyForm(url)}>Copiar link</button>
                  <a className="btn btn-secondary btn-sm" href={'mailto:?subject='+encodeURIComponent('Formulário de avaliação')+'&body='+encodeURIComponent(message)}>Compartilhar por e-mail</a>
                  <a className="btn btn-secondary btn-sm" target="_blank" rel="noreferrer" href={'https://wa.me/?text='+encodeURIComponent(message)}>Compartilhar no WhatsApp</a>
                </div>
              </>}
            </>}
          </article>;
        })}
      </section>}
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
