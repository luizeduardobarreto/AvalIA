/// <reference types="vite/client" />
import {useMemo,useRef,useState} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import DOMPurify from 'dompurify';
import {instruments,type ReportResult,type ReportSigner} from '../lib/assessments';
import {ReportResultBlock,type ResultKind} from './ReportResults';
import reportStyles from '../styles/assessment-document.css?inline';

export function AssessmentReport({title,patient,signer,html,results,onClose}: {
  title:string;patient:string;signer?:ReportSigner|null;html:string;results:Record<string,ReportResult>;onClose:()=>void;
}) {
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
    const intro=renderToStaticMarkup(<header className="av-document-header">
      <div><h1>{title}</h1><p>Paciente: {patient}</p><small>Ambiente de testes</small></div>
      <div className="av-document-brand" role="img" aria-label="AvalIA">
        <img src="/avalia-symbol.webp" alt=""/>
        <img src="/avalia-wordmark.webp" alt=""/>
      </div>
    </header>);
    const main=document.createElement('article');
    main.append(body);
    const signature = signer ? renderToStaticMarkup(<footer className="av-document-signer">
      <strong>{signer.name}</strong><span>{signer.registry}</span>
    </footer>) : '';
    return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'"><title>Relatório de avaliação</title><style>${reportStyles}</style><body><main>${intro}${main.outerHTML}${signature}</main></body></html>`;
  },[title,patient,signer,html,results]);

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

  return <section className="panel av-report-preview">
    <header className="av-assessment-actions"><h2>Prévia para impressão · A4</h2>
      <button className="btn btn-secondary" onClick={onClose}>Fechar prévia</button>
      <button className="btn btn-primary" disabled={!ready} onClick={()=>void print()}>Imprimir / salvar PDF</button>
    </header>
    {error && <p role="alert">{error}</p>}
    <iframe ref={frame} title="Prévia do relatório em A4" sandbox="allow-same-origin allow-modals" srcDoc={srcDoc} onLoad={()=>setReady(true)}/>
  </section>;
}

export function resultLabel(result:ReportResult) {
  return `${result.title} · ${instruments[result.instrument].label} · ${result.informant} · ${result.date.split('-').reverse().join('/')}`;
}
