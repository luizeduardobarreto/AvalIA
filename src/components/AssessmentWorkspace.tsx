import {AssessmentPatientPicker} from './AssessmentPatientPicker';
import {AssessmentTemplateEditor} from './AssessmentTemplateEditor';
import {assessmentPath,type AssessmentPatient,type AssessmentTemplate} from '../lib/assessments';
import {navigate} from '../lib/router';
import {useEffect, useState} from 'react';
import {api} from '../lib/api';
import {defaultReportAppearance, instruments, type Application, type Assessment, type AssessmentSummary, type Instrument, type ReportResult, type ReportSigner} from '../lib/assessments';
import {formContextLabels, formSections, formatFormContext} from '../lib/assessmentForms';
import {RichTextEditor} from './RichTextEditor';
import {ReportResultsContext,ResultTable} from './ReportResults';
import {FinalizedReportDialog} from './FinalizedReportDialog';
import {AssessmentReport,resultLabel} from './AssessmentReport';
import '../styles/assessments.css';

const instrumentGroups = new Map<string,Instrument[]>();
for (const id of Object.keys(instruments) as Instrument[]) {
  const group = instruments[id].group;
  instrumentGroups.set(group,[...(instrumentGroups.get(group) ?? []),id]);
}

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

function hasActiveInvite(item:NonNullable<Assessment['invitations']>[number],now:number) {
  return !item.receivedAt && !item.revokedAt && item.expiresAt>now;
}

function isReportReady(draft:Assessment) {
  return draft.applications.every(app=>app.informant.trim() && !app.answers.includes(null) && app.rows)
    && (!!draft.applications.length || !!draft.report.replace(/<[^>]+>/g,'').trim() || /<img |data-result-key=/.test(draft.report));
}

function ApplicationForm({application, locked, onChange, onRemove}: {
  application:Application; locked:boolean; onChange:(app:Application)=>void; onRemove:()=>void;
}) {
  const {instrument, answers} = application;
  const dass = instrument === 'dass21';
  const scared = instrument === 'scaredParent' || instrument === 'scaredChild';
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
      {instrument==='qiiahsdAdultLocal' && !application.online && <fieldset className="av-assessment-fields" disabled={locked}>
        {formContextLabels[instrument].map((label,index)=><label className="field-label" key={label}>{label}
          <input className="input" maxLength={120} value={application.context?.[index] ?? ''}
            onChange={e=>update({context:formContextLabels[instrument].map((_,i)=>i===index?e.target.value:application.context?.[i] ?? '')})}/>
        </label>)}
      </fieldset>}
      {!locked && instrument==='portageLocal' && answers.some(answer=>answer===null) &&
        <button type="button" className="btn btn-secondary btn-sm" onClick={()=>update({answers:answers.map(answer=>answer ?? 3)})}>
          Marcar itens em branco como não avaliados
        </button>}
      {formSections[instrument].filter(section=>!section.context).map(section=><section key={section.title}>
        <h4>{section.title}</h4>
        <p className="page-sub">{section.instructions}</p>
        <fieldset disabled={locked} className="av-assessment-items">
          {section.items.map((item,index)=>{
            const position = section.start+index;
            return <label key={position} className="av-assessment-item">
              <span>{instrument==='bpi01' || section.numberedItems ? item : `${position+1}. ${item}`}</span>
              <select className="input" aria-label={`Item ${position+1}`} value={answers[position] ?? ''} onChange={event=>{
                const value = event.target.value;
                update({answers:answers.map((old,i)=>i===position ? value === '' ? null : Number(value) : old)});
              }}>
                <option value="">Em branco</option>
                {section.choices.map((choice,i)=><option key={i} value={i}>{choice}</option>)}
              </select>
            </label>;
          })}
        </fieldset>
      </section>)}

    </>}
    {application.rows ? <>
      {application.age != null && !dass && <p>Idade na aplicação: {application.age} anos</p>}
      <ResultTable rows={application.rows}/>
      {scared && <p className="page-sub">Resultado de rastreio. Requer interpretação clínica.</p>}
    </> : <p className="page-sub">Salve para calcular e revisar os resultados.</p>}
  </section>;
}

export function AssessmentWorkspace({patientId,clinicId,initialAssessmentId,fromCenter,onClose}: {patientId:string;clinicId:string;initialAssessmentId?:string;fromCenter?:boolean;onClose:()=>void}) {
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
  const [finalizedPrompt,setFinalizedPrompt] = useState(false);
  const [review,setReview] = useState(false);
  const [autoPrint,setAutoPrint] = useState(false);
  const [source,setSource] = useState('');
  const [external,setExternal] = useState<Record<string,ReportResult>>({});
  const [chosen,setChosen] = useState('');
  const [group,setGroup] = useState('');
  const [version,setVersion] = useState<Instrument|''>('');
  const [share,setShare] = useState<Record<string,string>>({});
  const [templateEditor,setTemplateEditor] = useState<Partial<AssessmentTemplate>|null>(null);
  const [copyOpen,setCopyOpen] = useState(false);
  const [destination,setDestination] = useState<AssessmentPatient|null>(null);
  const [includeText,setIncludeText] = useState(false);
  const [parts,setParts] = useState({table:true,chart:false});

  useEffect(()=>{
    let active = true;
    Promise.all([api.admin.listAssessments(patientId,clinicId),
      initialAssessmentId ? api.admin.getAssessment(patientId,initialAssessmentId,clinicId) : Promise.resolve(null),
    ]).then(([result,initial])=>{
      if (!active) return;
      setList(result.assessments);setName(result.patientName);setSigner(result.signer);
      if (initial) {
        setDraft(migrateReport(initial));setFinalizedPrompt(!!initial.finalizedAt);
        const now=Date.now();
        const canCompose=fromCenter && isReportReady(initial) && !initial.invitations?.some(item=>hasActiveInvite(item,now));
        setTab(initial.finalizedAt || canCompose || (!initial.applications.length && initial.report) ? 'report' : 'analysis');
      }
    }).catch(error=>{if (active) setError(error.message);}).finally(()=>{if (active) setBusy(false);});
    return ()=>{active=false;};
  },[patientId,clinicId,initialAssessmentId,fromCenter]);

  function edit(next:Assessment) {setDraft(next);setDirty(true);setStatus('Alterações não salvas');}
  async function open(id?:string) {
    setBusy(true);setError('');setStatus('');
    try {
      const loaded = id ? await api.admin.getAssessment(patientId,id,clinicId) : await api.admin.createAssessment(patientId,clinicId);
      setDraft(migrateReport(loaded));setFinalizedPrompt(!!loaded.finalizedAt);
      setTab(loaded.finalizedAt || (!loaded.applications.length && loaded.report) ? 'report' : 'analysis');
      setPreview(false);setReview(false);setAutoPrint(false);setExternal({});setSource('');setChosen('');setTemplateEditor(null);setCopyOpen(false);
      setDirty(false);
    } catch (error) {setError((error as Error).message);}
    finally {setBusy(false);}
  }
  async function changeState(item:AssessmentSummary, action:'reopen'|'delete'|'restore') {
    if (busy) return;
    if (action==='delete' && !window.confirm('Mover esta avaliação para a lixeira? Você poderá restaurá-la no histórico.')) return;
    setBusy(true);setError('');setStatus('');
    try {
      const updated=await api.admin.changeAssessmentState(patientId,item,action,clinicId);
      setList(existing=>[updated,...existing.filter(row=>row.id!==updated.id)]);
      if (action==='reopen') {
        setDraft(migrateReport(updated));setTab('report');setPreview(false);setFinalizedPrompt(false);setExternal({});setSource('');setChosen('');setDirty(false);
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
    setDraft(null);setDirty(false);setPreview(false);setFinalizedPrompt(false);setError('');setStatus('');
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
  async function createForm(instrument:Instrument|''=version) {
    if (!draft || !instrument || busy) return;
    const current = dirty ? await save(false) : draft;
    if (!current) return;
    setBusy(true);setError('');
    try {
      const result = await api.admin.createAssessmentForm(patientId,current,instrument,clinicId);
      setDraft(result.assessment);
      setList(existing=>[result.assessment,...existing.filter(item=>item.id!==current.id)]);
      setShare(previous=>({...previous,[result.formId]:window.location.origin+'/responder-avaliacao#'+result.token}));
      setStatus('Link criado. Você pode reabri-lo nesta avaliação enquanto o convite estiver ativo.');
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
  async function signReport(print:boolean,report:string) {
    if (!draft || !signer) return;
    const saved=await save(true,{...draft,signer,report});
    if (!saved) return;
    setReview(false);
    if (print) setAutoPrint(true);
    else if (fromCenter) onClose();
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
  function openTemplateEditor() {
    if (!draft) return;
    const doc = new DOMParser().parseFromString(draft.report,'text/html');
    const headings = [...doc.querySelectorAll('h1,h2,h3')].map(heading=>heading.outerHTML+'<p></p>').join('');
    setTemplateEditor({report:headings,instruments:[...new Set(draft.applications.map(app=>app.instrument))]});
    setCopyOpen(false);
  }
  async function copyToPatient() {
    if (!draft?.finalizedAt || !destination || busy) return;
    setBusy(true);setError('');
    try {
      const copy = await api.admin.createAssessment(destination.id,clinicId,{copyReportFrom:draft.id,includeText});
      navigate(assessmentPath(destination.id,copy.id));
    } catch (failure) {setError((failure as Error).message);}
    finally {setBusy(false);}
  }
  async function recoverLink(formId:string) {
    if (!draft || busy) return;
    setBusy(true);setError('');
    try {
      const {token} = await api.admin.assessmentFormLink(patientId,draft.id,formId,clinicId);
      setShare(previous=>({...previous,[formId]:window.location.origin+'/responder-avaliacao#'+token}));
    } catch (failure) {setError((failure as Error).message);}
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
  const now=Date.now();
  const pendingCount = invites.filter(form=>hasActiveInvite(form,now)).length;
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
          setDraft(migrateReport(loaded));setFinalizedPrompt(!!loaded.finalizedAt);
          setList(existing=>[loaded,...existing.filter(item=>item.id!==loaded.id)]);
        }
      } catch {
        // A atualização manual continua disponível em caso de falha na conexão.
      } finally {checking=false;}
    },15000);
    return ()=>{active=false;window.clearInterval(timer);};
  },[activeAssessmentId,activeRevision,pendingCount,dirty,busy,tab,patientId,clinicId]);
  const atCapacity = (draft?.applications.length ?? 0)+pendingCount>=12;
  const ready = !!draft && !pendingCount && isReportReady(draft);
  const own = draft ? applicationResults(draft,true) : {};
  const savedExternal = Object.fromEntries(Object.entries(draft?.results ?? {}).filter(([ref])=>!ref.startsWith(draft?.id+':')));
  const results = {...external,...savedExternal,...own};
  const options = Object.entries(source ? external : own).filter(([ref])=>!source || ref.startsWith(source+':'));
  const currentChoice = options.some(([ref])=>ref===chosen) ? chosen : options[0]?.[0] ?? '';
  const history = list.filter(item=>!!item.deletedAt===showDeleted);
  return <div className="av-workspace av-assessment">
    <header className="page-head"><div><h1 className="page-title">Avaliações</h1><p className="page-sub">{name} · Ambiente de testes</p></div>
      <button className="btn btn-secondary" disabled={busy} onClick={()=>{if (!dirty || window.confirm('Sair sem salvar as alterações?')) onClose();}}>{fromCenter?'Voltar às avaliações':'Voltar ao prontuário'}</button>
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
            <button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>void open(item.id)}>{item.finalizedAt?'Abrir relatório':'Editar'}</button>
            <button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>void changeState(item,'delete')}>Excluir</button>
          </>}
        </div>
      </article>)}
    </section> : <>
      {!fromCenter && <button className="btn btn-secondary" disabled={busy} onClick={backToHistory}>Voltar ao histórico</button>}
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
                const next = event.target.value;
                const versions = instrumentGroups.get(next) ?? [];
                setGroup(next);
                setVersion(versions.length===1 ? versions[0] : '');
              }}>
                <option value="">Selecione o instrumento</option>
                {[...instrumentGroups.keys()].map(id=><option key={id} value={id}>{id}</option>)}
              </select>
            </label>
            {group && <label className="field-label">Versão
              <select className="input" disabled={locked} value={version} onChange={event=>setVersion(event.target.value as Instrument|'')}>
                <option value="">Selecione a versão</option>
                {instrumentGroups.get(group)?.map(id=><option key={id} value={id}>{instruments[id].version}</option>)}
              </select>
            </label>}
          </div>
          <div className="av-assessment-actions">
            <button className="btn btn-secondary" disabled={locked || !version || atCapacity} onClick={()=>{
              if (!version) return;
              edit({...draft,applications:[...draft.applications,{id:crypto.randomUUID(),instrument:version,
                date:new Date().toLocaleDateString('sv-SE'),informant:instruments[version].self?'Paciente':'',normSex:'',
                answers:Array(instruments[version].size).fill(null),table:false,chart:false}]});
            }}>Preencher manualmente</button>
            <button className="btn btn-primary" disabled={locked || !version || !instruments[version].online || atCapacity} onClick={()=>void createForm()}>Gerar link online</button>
          </div>
          {version && !instruments[version].online && <p className="page-sub">Preencha a tabela no AvalIA com as pontuações da ficha de referência. Aplicação reservada ao profissional.</p>}
          {version==='diva5Summary' && <p className="page-sub">
            <a href="https://www.divacenter.eu/products/diva-5/brazilian-portuguese/" target="_blank" rel="noreferrer">Ficha oficial DIVA-5 em português brasileiro</a>
          </p>}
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
              {(state==='Expirado' || state==='Cancelado') && !draft.finalizedAt && <button className="btn btn-secondary btn-sm" disabled={busy || atCapacity}
                onClick={()=>void createForm(form.instrument)}>Gerar novo link</button>}
            </div>
            {state==='Aguardando resposta' && <>
              <p className="page-sub">Expira em {new Date(form.expiresAt).toLocaleDateString('pt-BR')}. O respondente confirma a data de nascimento para abrir.</p>
              {!url && <button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>void recoverLink(form.id)}>Mostrar link</button>}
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
          {draft.finalizedAt && <button className="btn btn-secondary" disabled={busy} onClick={()=>{
            setCopyOpen(!copyOpen);setTemplateEditor(null);setDestination(null);setIncludeText(false);
          }}>Copiar para outro paciente</button>}
          <button className="btn btn-secondary" disabled={busy} onClick={openTemplateEditor}>Salvar como modelo</button>
          {!preview && <button className="btn btn-secondary" onClick={()=>draft.finalizedAt ? setFinalizedPrompt(true) : setPreview(true)}>
            {draft.finalizedAt?'Imprimir ou alterar':'Prévia A4'}
          </button>}
        </footer>
        {copyOpen && <section className="panel av-assessment-panel">
          <h2>Copiar para outro paciente</h2>
          <p className="page-sub">A cópia cria um rascunho com os títulos e a formatação. Aplicações, respostas, tabelas de resultados, imagens e assinatura do relatório ficam no original. Revise os títulos antes de reutilizar.</p>
          <AssessmentPatientPicker clinicId={clinicId} excludedId={patientId} selected={destination} onChange={setDestination} disabled={busy}/>
          <label><input type="checkbox" checked={includeText} disabled={busy} onChange={event=>setIncludeText(event.target.checked)}/>
            {' '}Incluir o texto do relatório. Revise nomes e dados do paciente anterior antes de usar a cópia.</label>
          <div className="av-assessment-actions">
            <button className="btn btn-primary" disabled={busy || !destination} onClick={()=>void copyToPatient()}>Criar rascunho no destino</button>
            <button className="btn btn-secondary" disabled={busy} onClick={()=>setCopyOpen(false)}>Cancelar</button>
          </div>
        </section>}
        {templateEditor && <AssessmentTemplateEditor clinicId={clinicId} initial={templateEditor} onClose={()=>setTemplateEditor(null)}
          onSaved={()=>{setTemplateEditor(null);setStatus('Modelo salvo na Central de Avaliações.');}}/>}
        {draft.finalizedAt && (!preview || finalizedPrompt) && <AssessmentReport inline title={draft.title} patient={name}
          signer={draft.signer} appearance={draft.appearance} html={draft.report} results={results}/>}
        {draft.finalizedAt && finalizedPrompt && <FinalizedReportDialog title={draft.title} busy={busy} error={error}
          onClose={()=>setFinalizedPrompt(false)}
          onPrint={()=>{setError('');setFinalizedPrompt(false);setPreview(true);}}
          onEdit={()=>void changeState(draft,'reopen')}/>}
        {preview && <AssessmentReport key={draft.finalizedAt ?? 'draft'} title={draft.title} patient={name}
          signer={review?signer:draft.signer} appearance={draft.appearance} html={draft.report} results={results}
          onClose={report=>{if (report!==undefined && report!==draft.report) edit({...draft,report});closePreview();}}
          onSign={review?(print,report)=>void signReport(print,report):undefined} busy={busy}
          autoPrint={autoPrint} actionError={error}/>}
      </>}
    </>}
  </div>;
}
