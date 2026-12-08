import {useState} from 'react';
import {defaultReportAppearance,type ReportAppearance} from '../lib/assessments';

const assets = [
  ['clinicLogo','Logotipo da clínica',500_000],
  ['letterhead','Papel timbrado A4',1_000_000],
  ['signatureImage','Imagem da assinatura',200_000],
  ['watermark','Marca d’água',500_000],
] as const;
type Asset = typeof assets[number];

export function ReportAppearanceFields({value,disabled,onChange,onSaveDefault}: {
  value:ReportAppearance;disabled:boolean;onChange:(value:ReportAppearance)=>void;onSaveDefault:()=>void;
}) {
  const [error,setError]=useState('');
  const [reading,setReading]=useState(false);
  const patch = (changes:Partial<ReportAppearance>) => onChange({...value,...changes});
  function file(input:File|undefined,[key,label,limit]:Asset) {
    if (!input) return;
    if (!['image/png','image/jpeg','image/webp'].includes(input.type) || input.size>limit) {
      setError(`${label}: use PNG, JPG ou WebP de até ${limit/1000} KB.`);
      return;
    }
    setError('');setReading(true);
    const reader=new FileReader();
    reader.onerror=()=>{setError('Não foi possível ler o arquivo.');setReading(false);};
    reader.onload=()=>{patch({[key]:String(reader.result)});setReading(false);};
    reader.readAsDataURL(input);
  }
  function upload(asset:Asset) {
    const [key,label,limit]=asset;
    return <div className="av-settings-asset">
      <label className="field-label">{label}
        <small>PNG, JPG ou WebP · até {limit/1000} KB</small>
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{file(e.target.files?.[0],asset);e.target.value='';}}/>
      </label>
      {value[key] && <div className="av-assessment-actions"><img alt={label} src={value[key]}/>
        <button type="button" className="btn btn-secondary btn-sm" onClick={()=>patch({[key]:''})}>Remover {label.toLocaleLowerCase('pt-BR')}</button></div>}
    </div>;
  }
  function slider(label:string,key:'logoWidth'|'signatureWidth'|'watermarkWidth'|'watermarkOpacity'|'top'|'bottom'|'left'|'right',
    current:number,min:number,max:number,unit:string) {
    return <label className="field-label">{label} <output>{current}{unit}</output>
      <input type="range" min={min} max={max} value={current} onChange={e=>patch({[key]:Number(e.target.value)})}/>
    </label>;
  }
  function alignment(label:string,key:'footerAlignment'|'signatureAlignment') {
    return <label className="field-label">{label} <select className="input" value={value[key] ?? 'center'}
      onChange={e=>patch({[key]:e.target.value as 'left'|'right'|'center'})}>
      <option value="left">Esquerda</option><option value="center">Centro</option><option value="right">Direita</option>
    </select></label>;
  }
  function style(label:string,key:'headerStyle'|'footerStyle') {
    return <label className="field-label">{label} <select className="input" value={value[key] ?? 'line'}
      onChange={e=>patch({[key]:e.target.value as 'line'|'band'|'plain'})}>
      <option value="line">Filete</option><option value="band">Faixa suave</option><option value="plain">Sem filete</option>
    </select></label>;
  }
  return <fieldset className="av-print-settings-controls" disabled={disabled || reading}>
    <section className="panel">
      <h2>Cabeçalho</h2>
      <label className="field-label">Nome da clínica ou serviço
        <input className="input" value={value.header} maxLength={240} onChange={e=>patch({header:e.target.value})}/>
      </label>
      <label className="field-label">Contatos e informações complementares
        <textarea className="input" rows={3} maxLength={400} value={value.headerDetails ?? ''} onChange={e=>patch({headerDetails:e.target.value})}/>
      </label>
      <div className="av-settings-grid">
        <label className="field-label">Alinhamento do cabeçalho <select className="input" value={value.alignment}
          onChange={e=>patch({alignment:e.target.value==='center'?'center':'left'})}>
          <option value="left">Esquerda</option><option value="center">Centro</option>
        </select></label>
        {style('Estilo do cabeçalho','headerStyle')}
      </div>
      {upload(assets[0])}
      {value.clinicLogo && slider('Largura do logotipo','logoWidth',value.logoWidth ?? 36,20,65,' mm')}
      <label><input type="checkbox" checked={value.showBrand} onChange={e=>patch({showBrand:e.target.checked})}/> Mostrar marca AvalIA</label>
    </section>
    <section className="panel">
      <h2>Rodapé</h2>
      <label className="field-label">Texto do rodapé <textarea className="input" rows={3} maxLength={240}
        value={value.footer} onChange={e=>patch({footer:e.target.value})}/></label>
      <div className="av-settings-grid">{alignment('Alinhamento do rodapé','footerAlignment')}{style('Estilo do rodapé','footerStyle')}</div>
    </section>
    <section className="panel">
      <h2>Assinatura</h2>
      {upload(assets[2])}
      {value.signatureImage && slider('Largura da assinatura','signatureWidth',value.signatureWidth ?? 58,25,80,' mm')}
      {alignment('Posição da assinatura','signatureAlignment')}
      <label><input type="checkbox" checked={value.signatureLine!==false} onChange={e=>patch({signatureLine:e.target.checked})}/> Mostrar linha de assinatura</label>
    </section>
    <section className="panel">
      <h2>Papel e marca d’água</h2>
      {upload(assets[1])}
      {upload(assets[3])}
      {value.watermark && <div className="av-settings-grid">
        {slider('Opacidade','watermarkOpacity',value.watermarkOpacity ?? 12,0,50,'%')}
        {slider('Largura na folha','watermarkWidth',value.watermarkWidth ?? 55,25,85,'%')}
      </div>}
      <label className="field-label">Cor de destaque <input type="color" value={value.accent} onChange={e=>patch({accent:e.target.value})}/></label>
      <div className="av-settings-grid">
        {(['top','bottom','left','right'] as const).map((key,i)=><div key={key}>
          {slider(`Margem ${['superior','inferior','esquerda','direita'][i]}`,key,value[key],8,45,' mm')}
        </div>)}
      </div>
    </section>
    {error && <p role="alert">{error}</p>}
    <div className="av-assessment-actions">
      <button type="button" className="btn btn-primary" onClick={onSaveDefault}>Salvar padrão</button>
      <button type="button" className="btn btn-secondary" onClick={()=>onChange({...defaultReportAppearance})}>Restaurar aparência original</button>
    </div>
  </fieldset>;
}
