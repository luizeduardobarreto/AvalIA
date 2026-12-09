/// <reference types="vite/client" />
import {useEffect,useMemo,useRef,useState} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {FileText,Scissors,X} from 'lucide-react';
import DOMPurify from 'dompurify';
import {defaultReportAppearance,instruments,type ReportAppearance,type ReportResult,type ReportSigner} from '../lib/assessments';
import {ReportResultBlock,type ResultKind} from './ReportResults';
import formattingStyles from '../styles/report-formatting.css?inline';
import reportStyles from '../styles/assessment-document.css?inline';

function readPagination(html:string,results:Record<string,ReportResult>) {
  const template=document.createElement('template');
  template.innerHTML=html;
  const selected:number[]=[];
  const blocks:ChildNode[]=[];
  const positions:{index:number;label:string}[]=[];
  for (const block of template.content.childNodes) {
    if (block instanceof HTMLElement && block.matches('hr[data-page-break]')) {
      selected.push(blocks.length);
      continue;
    }
    const index=blocks.push(block)-1;
    if (!(block instanceof HTMLElement)) continue;
    const result=results[block.dataset.resultKey ?? ''];
    const text=block.textContent?.trim();
    const label=result ? `${block.dataset.resultKind==='chart'?'Gráfico':'Tabela'} · ${instruments[result.instrument].label} · ${result.informant}`
      : block.querySelector('img') ? 'Imagem' : text;
    if (label) positions.push({index,label:label.length>64?label.slice(0,61)+'…':label});
    else if (selected.includes(index)) positions.push({index,label:'Quebra do editor'});
  }
  return {blocks,positions,selected:[...new Set(selected)].filter(index=>index<blocks.length)};
}

function splitOversizedCharts(article:HTMLElement,capacity:number) {
  for (const chart of article.querySelectorAll<HTMLElement>(':scope > .av-report-result:has(.av-score-chart)')) {
    if (chart.offsetHeight<=capacity) continue;
    const rows=[...chart.querySelectorAll<HTMLElement>('.av-score-line')];
    const continuation=chart.cloneNode(true) as HTMLElement;
    for (const row of continuation.querySelectorAll('.av-score-line')) row.remove();
    continuation.querySelector('figcaption')?.append(' (continuação)');
    let current=chart;
    for (const row of rows) row.remove();
    for (const row of rows) {
      const figure=current.querySelector('figure')!;
      figure.append(row);
      if (current.offsetHeight<=capacity || figure.querySelectorAll('.av-score-line').length===1) continue;
      const next=continuation.cloneNode(true) as HTMLElement;
      current.after(next);
      next.querySelector('figure')!.append(row);
      current=next;
    }
  }
}

function paginatePreview(doc:Document) {
  const paper=doc.querySelector<HTMLElement>('.av-document-sheet');
  if (!paper) return;
  const main=paper.parentElement!;
  main.style.setProperty('--preview-zoom','1');
  main.classList.add('av-measuring');
  const limit=Math.floor(297*96/25.4)-2;
  const nextPage=doc.createElement('section');
  nextPage.className=paper.className;
  for (const sheet of main.querySelectorAll<HTMLElement>('.av-document-sheet')) {
    let current=sheet;
    const article=sheet.querySelector('article')!;
    const padding=doc.defaultView!.getComputedStyle(sheet);
    splitOversizedCharts(article,limit-parseFloat(padding.paddingTop)-parseFloat(padding.paddingBottom)-30);
    let target=article;
    const items=[...article.childNodes,...sheet.querySelectorAll(':scope > .av-document-signer, :scope > .av-document-footer')];
    for (const item of items) item.remove();
    for (const item of items) {
      if (item.nodeType===3 && !item.textContent?.trim()) continue;
      const element=item.nodeType===1 ? item as Element : null;
      const container=element?.matches('.av-document-signer,.av-document-footer') ? current : target;
      container.append(item);
      if (current.offsetHeight<=limit) continue;
      item.remove();
      const heading=container===target && target.lastElementChild?.matches('h1,h2,h3') &&
        element && !element.matches('h1,h2,h3') ? target.lastElementChild : null;
      const hasContent=target.children.length>(heading?1:0) || current.querySelector('.av-document-header,.av-document-signer,.av-document-footer');
      if (hasContent) {
        const page=nextPage.cloneNode() as HTMLElement;
        for (const background of sheet.querySelectorAll(':scope > .av-letterhead,:scope > .av-watermark')) page.append(background.cloneNode(true));
        target=page.appendChild(doc.createElement('article'));
        if (heading) target.append(heading);
        current.after(page);
        current=page;
      }
      (container.tagName==='ARTICLE'?target:current).append(item);
    }
  }
  const pages=[...main.querySelectorAll<HTMLElement>('.av-document-sheet')];
  const overflow=pages.some(page=>page.offsetHeight>limit);
  main.classList.remove('av-measuring');
  main.style.removeProperty('--preview-zoom');
  return {count:pages.length,overflow};
}

export function AssessmentReport({title,patient,signer,appearance=defaultReportAppearance,html,results,onClose,onSign,busy,autoPrint,actionError,inline}: {
  title:string;patient:string;signer?:ReportSigner|null;appearance?:ReportAppearance;html:string;results:Record<string,ReportResult>;onClose?:(report?:string)=>void;
  onSign?:(print:boolean,report:string)=>void;busy?:boolean;autoPrint?:boolean;actionError?:string;inline?:boolean;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const lastPrinted=useRef(false);
  const frame=useRef<HTMLIFrameElement>(null);
  const pagination=useMemo(()=>readPagination(html,results),[html,results]);
  const [breaks,setBreaks]=useState(pagination.selected);
  const [loaded,setLoaded]=useState('');
  const [pages,setPages]=useState({count:0,overflow:false});
  const [zoom,setZoom]=useState(100);
  const editedHtml=useMemo(()=>{
    if (breaks.length===pagination.selected.length && breaks.every(index=>pagination.selected.includes(index))) return html;
    const template=document.createElement('template');
    pagination.blocks.forEach((block,index)=>{
      if (breaks.includes(index)) template.content.appendChild(document.createElement('hr')).setAttribute('data-page-break','');
      template.content.append(block.cloneNode(true));
    });
    return template.innerHTML;
  },[breaks,html,pagination]);
  const [error,setError]=useState('');
  const srcDoc=useMemo(()=>{
    const body=DOMPurify.sanitize(editedHtml,{RETURN_DOM_FRAGMENT:true,ALLOWED_TAGS:['p','br','strong','em','u','s','ul','ol','li','h1','h2','h3','blockquote','img','div','hr','sup','sub','span'],ALLOWED_ATTR:['src','alt','data-result-key','data-result-kind','data-page-break','data-report-align','data-report-font','data-report-size','data-report-color','data-report-highlight'],ALLOW_DATA_ATTR:false}) ?? document.createDocumentFragment();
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
      watermark,watermarkOpacity=12,watermarkWidth=55,headerDetails,headerStyle='line',
      footerAlignment='center',footerStyle='line',signatureAlignment='center',signatureWidth=58,signatureLine=true}=appearance;
    const intro=renderToStaticMarkup(<header className={`av-document-header av-style-${headerStyle}`}>
      <div className="av-document-logos">
        <img className="av-clinic-logo" src="/clinica-caminhar.png" alt="Clínica Caminhar"/>
        {showBrand && <div className="av-document-brand" role="img" aria-label="AvalIA">
          <img src="/avalia-symbol.webp" alt=""/><img src="/avalia-wordmark.webp" alt=""/>
        </div>}
      </div>
      <div className={alignment==='center'?'av-document-centered':undefined}>
        {header && <strong className="av-document-custom-header">{header}</strong>}
        {headerDetails && <small className="av-document-contact">{headerDetails}</small>}
        <h1>{title}</h1><p>Paciente: {patient}</p><small>Ambiente de testes</small>
      </div>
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
      if (child instanceof HTMLElement && child.matches('hr[data-page-break]')) {
        if (sections.length===1 || sections.at(-1)!.childElementCount) sections.push(document.createElement('article'));
      }
      else sections.at(-1)!.append(child);
    }
    if (sections.length>1 && !sections.at(-1)!.childElementCount) sections.pop();
    const sheets=sections.map((article,i)=>`<section class="av-document-sheet">${background}${i===0?intro:''}${article.outerHTML}${i===sections.length-1?signature+footerMarkup:''}</section>`).join('');
    const layout=`:root {--paper-top:${top}mm;--paper-right:${right}mm;--paper-bottom:${bottom}mm;--paper-left:${left}mm;--paper-accent:${accent};--signature-width:${signatureWidth}mm;--watermark-width:${watermarkWidth}%;--watermark-opacity:${watermarkOpacity/100};}`;
    return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'"><title>Relatório de avaliação</title><style>${reportStyles}${formattingStyles}${layout}</style><body>${background}<main>${sheets}</main></body></html>`;
  },[title,patient,signer,appearance,editedHtml,results]);

  const ready=loaded===srcDoc;
  const applyZoom=(value:number)=>frame.current?.contentDocument?.querySelector('main')?.style.setProperty('--preview-scale',String(value/100));
  useEffect(()=>{dialog.current?.showModal();},[]);
  useEffect(()=>{applyZoom(zoom);},[zoom,loaded]);

  function close() {onClose?.(onSign ? editedHtml : undefined);}

  async function preparePreview(target:HTMLIFrameElement) {
    const doc=target.contentDocument;
    if (!doc?.querySelector('main h1')) return;
    await Promise.allSettled([...doc.images].map(image=>image.decode()));
    if (target.contentDocument!==doc || !target.isConnected) return;
    const pages=paginatePreview(doc);
    if (!pages) return;
    setPages(pages);
    setLoaded(srcDoc);
  }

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

  return <dialog ref={dialog} className="av-report-dialog" aria-labelledby="av-print-title"
    onCancel={event=>{event.preventDefault();if(!busy)close();}}>
    <header className="av-print-header">
      <FileText size={25} aria-hidden="true"/>
      <div><h2 id="av-print-title">Prévia do relatório</h2><p>Confira o documento em A4 antes de finalizar.</p></div>
      <button type="button" aria-label="Fechar prévia" disabled={busy} onClick={close}><X size={21}/></button>
    </header>
    <div className="av-print-layout">
      <aside className="av-print-pagination" aria-label="Paginação">
        <div className="av-print-sidebar-heading"><h3>Paginação</h3><span>{breaks.length} {breaks.length===1?'quebra':'quebras'}</span></div>
        {onSign && <p>Selecione onde começar uma nova página.</p>}
        {onSign && <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !breaks.length} onClick={()=>setBreaks([])}>Limpar quebras</button>}
        <ul>
          {pagination.positions.map(({index,label})=><li key={index}>
            <label title={label}><Scissors size={15} aria-hidden="true"/><span>{label}</span>
              <input type="checkbox" aria-label={`Nova página antes de ${label}`} checked={breaks.includes(index)} disabled={!onSign || busy}
                onChange={event=>setBreaks(event.target.checked?[...breaks,index]:breaks.filter(item=>item!==index))}/>
            </label>
          </li>)}
        </ul>
      </aside>
      <section className="av-print-view" aria-label="Documento em A4">
        <div className="av-print-toolbar">
          <span>{ready ? (pages.overflow ? 'Trechos longos continuam na página seguinte ao imprimir' : `${pages.count} ${pages.count===1?'página':'páginas'} na prévia`) : 'Preparando prévia…'}</span>
          <div className="av-print-zoom">
            <button type="button" aria-label="Reduzir ampliação" disabled={zoom<=60} onClick={()=>setZoom(zoom-10)}>−</button>
            <output aria-label="Ampliação relativa à área de leitura">{zoom}%</output>
            <button type="button" aria-label="Aumentar ampliação" disabled={zoom>=150} onClick={()=>setZoom(zoom+10)}>+</button>
          </div>
        </div>
        <iframe ref={frame} title="Prévia do relatório em A4" sandbox="allow-same-origin allow-modals" srcDoc={srcDoc} onLoad={event=>void preparePreview(event.currentTarget)}/>
      </section>
    </div>
    <footer className="av-preview-actions">
      {(error || actionError) && <p role="alert">{error || actionError}</p>}
      {onSign && !signer && <p role="status">Preencha o nome e o registro no conselho em Meu perfil para assinar.</p>}
      <button className="btn btn-secondary" disabled={busy} onClick={close}>{onSign?'Continuar editando':'Fechar prévia'}</button>
      <div className="av-assessment-actions">
        {onSign ? <>
          <button className="btn btn-primary" disabled={busy || !ready || !signer} onClick={()=>onSign(false,editedHtml)}>Assinar e fechar</button>
          <button className="btn btn-primary" disabled={busy || !ready || !signer} onClick={()=>onSign(true,editedHtml)}>Assinar e imprimir</button>
        </> : <button className="btn btn-primary" disabled={!ready} onClick={()=>void print()}>Imprimir / salvar PDF</button>}
      </div>
    </footer>
  </dialog>;
}

export function resultLabel(result:ReportResult) {
  return `${result.title} · ${instruments[result.instrument].label} · ${result.informant} · ${result.date.split('-').reverse().join('/')}`;
}
