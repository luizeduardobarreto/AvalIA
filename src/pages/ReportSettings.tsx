import {useEffect,useState} from 'react';
import {AssessmentReport} from '../components/AssessmentReport';
import {ReportAppearanceFields} from '../components/ReportAppearanceFields';
import {api} from '../lib/api';
import {defaultReportAppearance,type ReportAppearance,type ReportSigner} from '../lib/assessments';
import '../styles/assessments.css';

const sampleReport = '<h2>Descrição da demanda</h2><p>Registro de uma avaliação de acompanhamento. Os dados desta prévia são ilustrativos.</p><h2>Análise</h2><p>O conteúdo do relatório, incluindo tabelas e gráficos, é apresentado nesta área.</p><h2>Conclusão</h2><p>Espaço para a síntese profissional e orientações.</p>';
const sampleSigner = {name:'Nome do profissional',registry:'Conselho de classe'};

export default function ReportSettings({clinicId}:{clinicId:string}) {
  const [appearance,setAppearance]=useState<ReportAppearance>(defaultReportAppearance);
  const [signer,setSigner]=useState<ReportSigner|null>(null);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [status,setStatus]=useState('');
  const [loadFailed,setLoadFailed]=useState(false);
  const [dirty,setDirty]=useState(false);
  useEffect(()=>{
    let active=true;
    api.admin.getReportAppearance(clinicId).then(result=>{
      if (!active) return;
      setAppearance(result.appearance ?? defaultReportAppearance);setSigner(result.signer);
    }).catch(error=>{if(active){setError(error.message);setLoadFailed(true);}})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[clinicId]);
  useEffect(()=>{
    const guard=(event:Event)=>{
      if (saving || (dirty && !window.confirm('Sair das configurações sem salvar as alterações?'))) event.preventDefault();
    };
    window.addEventListener('avalia:before-navigate',guard);
    return ()=>window.removeEventListener('avalia:before-navigate',guard);
  },[dirty,saving]);

  async function save() {
    setSaving(true);setError('');setStatus('');
    try {
      const result=await api.admin.saveReportAppearance(appearance,clinicId);
      setAppearance(result.appearance);setDirty(false);setStatus('Padrão salvo para os próximos relatórios.');
    } catch (error) {setError((error as Error).message);}
    finally {setSaving(false);}
  }
  return <div className="av-workspace av-assessment av-print-settings">
    <header className="page-head"><div><h1 className="page-title">Configurações</h1><p className="page-sub">Aparência dos relatórios</p></div></header>
    {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}
    <div className="av-print-settings-layout">
      <ReportAppearanceFields value={appearance} disabled={loading || saving || loadFailed}
        onChange={value=>{setAppearance(value);setStatus('');setDirty(true);}} onSaveDefault={()=>void save()}/>
      <div className="av-print-settings-preview">
        <AssessmentReport inline title="Relatório de avaliação" patient="Paciente de exemplo" signer={signer ?? sampleSigner}
          appearance={appearance} html={sampleReport} results={{}} onClose={()=>{}}/>
      </div>
    </div>
  </div>;
}
