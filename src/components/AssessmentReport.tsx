/// <reference types="vite/client" />
import {useEffect,useMemo,useRef,useState} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import DOMPurify from 'dompurify';
import {defaultReportAppearance,instruments,type ReportAppearance,type ReportResult,type ReportSigner} from '../lib/assessments';
import {ReportResultBlock,type ResultKind} from './ReportResults';
import reportStyles from '../styles/assessment-document.css?inline';

export function AssessmentReport({title,patient,signer,appearance=defaultReportAppearance,html,results,onClose,onSign,busy,autoPrint,actionError,inline}: {
  title:string;patient:string;signer?:ReportSigner|null;appearance?:ReportAppearance;html:string;results:Record<string,ReportResult>;onClose:()=>void;
  onSign?:(print:boolean)=>void;busy?:boolean;autoPrint?:boolean;actionError?:string;inline?:boolean;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const lastPrinted=useRef(false);
  const frame=useRef<HTMLIFrameElement>(null);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState('');
  const srcDoc=useMemo(()=>{
    const body=DOMPurify.sanitize(html,{RETURN_DOM_FRAGMENT:true,ALLOWED_TAGS:['p','br','strong','em','u','s','ul','ol','li','h1','h2','h3','blockquote','img','div','hr'],ALLOWED_ATTR:['src','alt','data-result-key','data-result-kind','data-page-break'],ALLOW_DATA_ATTR:false}) ?? document.createDocumentFragment();
    for (const img of body.querySelectorAll('img')) {
      if (!/^data:image\/(png|jpeg|webp);base64,/i.test(img.getAttribute('src') || '')) img.remove();
    }
    for (const element of body.querySelectorAll<HTMLElement>('div[data-result-key]')) {
      const result=results[element.dataset.resultKey ?? ''];
      const kind:ResultKind=element.dataset.resultKind==='chart'?'chart':'table';
      const block=document.createElement('template');
      block.innerHTML=renderToStaticMarkup(<ReportResultBlock result={result} kind={kind}/>);
      element.replaceWith(block.content);
    }
    const {header,footer,accent,alignment,showBrand,letterhead,signatureImage,top,bottom,left,right,
      clinicLogo,watermark,watermarkOpacity=12,watermarkWidth=55,headerDetails,headerStyle='line',logoWidth=36,
      footerAlignment='center',footerStyle='line',signatureAlignment='center',signatureWidth=58,signatureLine=true}=appearance;
    const intro=renderToStaticMarkup(<header className={`av-document-header av-style-${headerStyle} ${alignment==='center'?'av-document-centered':''}`}>
      <div>{clinicLogo && <img className="av-clinic-logo" src={clinicLogo} alt="Logotipo da clínica"/>}{header && <strong className="av-document-custom-header">{header}</strong>}{headerDetails && <small className="av-document-contact">{headerDetails}</small>}
        <h1>{title}</h1><p>Paciente: {patient}</p><small>Ambiente de testes</small></div>
      {showBrand && <div className="av-document-brand" role="img" aria-label="AvalIA">
        <img src="/avalia-symbol.webp" alt=""/><img src="/avalia-wordmark.webp" alt=""/>
      </div>}
    </header>);
    const signature = signer ? renderToStaticMarkup(<section className={`av-document-signer av-align-${signatureAlignment}${signatureLine?'':' av-no-line'}`}>
      {signatureImage && <img src={signatureImage} alt="Imagem da assinatura profissional"/>}
      <strong>{signer.name}</strong><span>{signer.registry}</span>
    </section>) : '';
    const footerMarkup=footer ? renderToStaticMarkup(<footer className={`av-document-footer av-align-${footerAlignment} av-style-${footerStyle}`}>{footer}</footer>) : '';
    const background=renderToStaticMarkup(<>
      {letterhead && <img className="av-letterhead" src={letterhead} alt=""/>}
      {watermark && <img className="av-watermark" src={watermark} alt=""/>}
    </>);
    const sections = [document.createElement('article')];
    for (const child of Array.from(body.childNodes)) {
      if (child instanceof HTMLElement && child.matches('hr[data-page-break]')) sections.push(document.createElement('article'));
      else sections.at(-1)!.append(child);
    }
    const sheets=sections.map((article,i)=>`<section class="av-document-sheet">${background}${i===0?intro:''}${article.outerHTML}${i===sections.length-1?signature+footerMarkup:''}</section>`).join('');
    const layout=`:root {--paper-top:${top}mm;--paper-right:${right}mm;--paper-bottom:${bottom}mm;--paper-left:${left}mm;--paper-accent:${accent};--logo-width:${logoWidth}mm;--signature-width:${signatureWidth}mm;--watermark-width:${watermarkWidth}%;--watermark-opacity:${watermarkOpacity/100};}
      ${inline?'@media screen and (max-width:825px){main {zoom:.73}} @media screen and (max-width:620px){main {zoom:.53}} @media screen and (max-width:435px){main {zoom:.4}}':''}`;
    return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'"><title>Relatório de avaliação</title><style>${reportStyles}${layout}</style><body>${background}<main>${sheets}</main></body></html>`;
  },[title,patient,signer,appearance,html,results,inline]);

  useEffect(()=>{dialog.current?.showModal();},[]);

  async function print() {
    const document=frame.current?.contentDocument;
    const target=frame.current?.contentWindow;
    if (!document || !target || !document.querySelector('main h1')) {
      setError('A prévia ainda não carregou. Tente novamente.');return;
    }
    await Promise.allSettled([...document.images].map(image=>image.decode()));
    target.focus();
    target.print();
  }

  useEffect(()=>{
    if (autoPrint && ready && !lastPrinted.current) {
      lastPrinted.current=true;
      void print();
    }
  },[autoPrint,ready]);

  if (inline) return <section className="panel av-report-preview">
    <h2>Prévia A4</h2>
    <iframe title="Prévia da aparência do relatório em A4" sandbox="allow-same-origin" srcDoc={srcDoc}/>
  </section>;

  return <dialog ref={dialog} className="av-report-dialog" aria-label="Prévia para impressão"
    onCancel={event=>{event.preventDefault();if(!busy)onClose();}}>
    <section className="panel av-report-preview">
      <header><h2>Prévia para impressão · A4</h2></header>
      {(error || actionError) && <p role="alert">{error || actionError}</p>}
      <iframe ref={frame} title="Prévia do relatório em A4" sandbox="allow-same-origin allow-modals" srcDoc={srcDoc} onLoad={()=>setReady(true)}/>
      <footer className="av-preview-actions">
        <button className="btn btn-secondary" disabled={busy} onClick={onClose}>{onSign?'Continuar editando':'Fechar prévia'}</button>
        <div className="av-assessment-actions">
          {onSign ? <>
            <button className="btn btn-primary" disabled={busy || !ready || !signer} onClick={()=>onSign(false)}>Assinar e fechar</button>
            <button className="btn btn-primary" disabled={busy || !ready || !signer} onClick={()=>onSign(true)}>Assinar e imprimir</button>
          </> : <button className="btn btn-primary" disabled={!ready} onClick={()=>void print()}>Imprimir / salvar PDF</button>}
        </div>
        {onSign && !signer && <p role="status">Preencha o nome e o registro no conselho em Meu perfil para assinar.</p>}
      </footer>
    </section>
  </dialog>;
}

export function resultLabel(result:ReportResult) {
  return `${result.title} · ${instruments[result.instrument].label} · ${result.informant} · ${result.date.split('-').reverse().join('/')}`;
}
