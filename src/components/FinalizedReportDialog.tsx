import {useEffect,useRef} from 'react';
import {LockKeyhole,Pencil,Printer,X} from 'lucide-react';

export function FinalizedReportDialog({title,busy,error,onClose,onPrint,onEdit}: {
  title:string;busy:boolean;error:string;onClose:()=>void;onPrint:()=>void;onEdit:()=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{dialog.current?.showModal();},[]);
  return <dialog ref={dialog} className="av-finalized-dialog" aria-labelledby="av-finalized-title"
    aria-describedby="av-finalized-description" onCancel={event=>{event.preventDefault();if (!busy) onClose();}}>
    <button type="button" className="av-finalized-close" aria-label="Fechar" disabled={busy} onClick={onClose}><X size={20}/></button>
    <span className="av-finalized-icon"><LockKeyhole size={25} aria-hidden="true"/></span>
    <h2 id="av-finalized-title">Relatório finalizado</h2>
    <p className="av-finalized-name">{title}</p>
    <p id="av-finalized-description">Abra a versão salva para imprimir ou reabra como rascunho para alterar. A versão finalizada fica guardada.</p>
    {error && <p role="alert" className="auth-error">{error}</p>}
    <div className="av-finalized-actions">
      <button type="button" className="btn btn-primary" disabled={busy} onClick={onPrint}><Printer size={17}/> Visualizar e imprimir</button>
      <button type="button" className="btn btn-secondary" disabled={busy} onClick={onEdit}><Pencil size={17}/> {busy?'Reabrindo…':'Alterar relatório'}</button>
    </div>
  </dialog>;
}
