import {useState} from 'react';
import {defaultReportAppearance,type ReportAppearance} from '../lib/assessments';

export function ReportAppearanceFields({value,disabled,onChange,onSaveDefault}: {
  value:ReportAppearance;disabled:boolean;onChange:(value:ReportAppearance)=>void;onSaveDefault:()=>void;
}) {
  const [error,setError]=useState('');
  const [reading,setReading]=useState(false);
  function file(input:File|undefined,key:'letterhead'|'signatureImage') {
    if (!input) return;
    const limit=key==='letterhead'?1_000_000:200_000;
    if (!['image/png','image/jpeg','image/webp'].includes(input.type) || input.size>limit) {
      setError(`Use uma imagem PNG, JPG ou WebP de até ${key==='letterhead'?'1 MB':'200 KB'}.`);
      return;
    }
    setError('');setReading(true);
    const reader=new FileReader();
    reader.onerror=()=>{setError('Não foi possível ler o arquivo.');setReading(false);};
    reader.onload=()=>{onChange({...value,[key]:String(reader.result)});setReading(false);};
    reader.readAsDataURL(input);
  }
  return <details className="av-report-appearance">
    <summary>Configurações de impressão</summary>
    <fieldset disabled={disabled || reading}>
      <div className="av-assessment-fields">
        <label className="field-label">Cabeçalho <input className="input" value={value.header} maxLength={240} onChange={e=>onChange({...value,header:e.target.value})}/></label>
        <label className="field-label">Rodapé <input className="input" value={value.footer} maxLength={240} onChange={e=>onChange({...value,footer:e.target.value})}/></label>
        <label className="field-label">Estilo do cabeçalho <select className="input" value={value.alignment}
          onChange={e=>onChange({...value,alignment:e.target.value==='center'?'center':'left'})}>
          <option value="left">Alinhado à esquerda</option><option value="center">Centralizado</option>
        </select></label>
        <label className="field-label">Cor de destaque <input type="color" value={value.accent} onChange={e=>onChange({...value,accent:e.target.value})}/></label>
        <label><input type="checkbox" checked={value.showBrand} onChange={e=>onChange({...value,showBrand:e.target.checked})}/> Mostrar marca AvalIA</label>
      </div>
      <div className="av-assessment-fields">
        {(['top','bottom','left','right'] as const).map((key,i)=><label key={key} className="field-label">
          Margem {['superior','inferior','esquerda','direita'][i]} (mm)
          <input type="range" min={8} max={45} value={value[key]} onChange={e=>onChange({...value,[key]:Number(e.target.value)})}/><output>{value[key]} mm</output>
        </label>)}
      </div>
      <div className="av-assessment-fields">
        {(['letterhead','signatureImage'] as const).map(key=><div className="av-report-asset" key={key}>
          <label className="field-label">{key==='letterhead'?'Timbrado A4 (imagem)':'Arquivo de assinatura (imagem)'}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{file(e.target.files?.[0],key);e.target.value='';}}/>
          </label>
          {value[key] && <><img alt={key==='letterhead'?'Timbrado enviado':'Assinatura enviada'} src={value[key]}/>
            <button type="button" className="btn btn-secondary btn-sm" onClick={()=>onChange({...value,[key]:''})}>Remover imagem</button></>}
        </div>)}
      </div>
      <div className="av-assessment-actions">
        <button type="button" className="btn btn-secondary" onClick={()=>onChange({...defaultReportAppearance})}>Restaurar aparência original</button>
        <button type="button" className="btn btn-secondary" onClick={onSaveDefault}>Usar como padrão em novos relatórios</button>
      </div>
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </details>;
}
