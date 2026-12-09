import React, { useEffect } from 'react';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import { Node } from "@tiptap/core";
import StarterKit from '@tiptap/starter-kit';
import DOMPurify from 'dompurify';
import {ReportResultNode,ReportPageBreak} from './ReportResults';

const ReportImage = Node.create({
  name:'reportImage', group:'block', atom:true,
  addAttributes() { return {src:{default:null},alt:{default:''}}; },
  parseHTML() { return [{tag:'img[src]'}]; },
  renderHTML({HTMLAttributes}) { return ['img',HTMLAttributes]; },
});
const reportExtensions = [StarterKit.configure({heading:{levels:[1,2,3]}}),ReportImage,ReportResultNode,ReportPageBreak];
const plainExtensions = [StarterKit];

export function RichContent({html, text}: {html?: string; text?: string}) {
  return html ? <div className="av-rich-content" dangerouslySetInnerHTML={{__html:DOMPurify.sanitize(html)}} /> : <div style={{whiteSpace:'pre-wrap'}}>{text}</div>;
}
export function RichTextEditor({label, value, disabled, allowImages, allowHeadings, sidePanel, onChange}: {label:string; value:string; disabled?:boolean; allowImages?:boolean; allowHeadings?:boolean; sidePanel?:(editor:Editor)=>React.ReactNode; onChange:(html:string,text:string)=>void}) {
  const editor=useEditor({extensions:allowImages ? reportExtensions : plainExtensions,content:value,editable:!disabled,editorProps:{attributes:{role:'textbox','aria-label':label,'aria-multiline':'true'}},onUpdate:({editor})=>onChange(editor.getHTML(),editor.getText())});
  useEffect(()=>{ if(editor && value!==editor.getHTML()) editor.commands.setContent(value,{emitUpdate:false}); },[editor,value]);
  useEffect(()=>{editor?.setEditable(!disabled, false);},[editor,disabled]);
  const [imageError,setImageError] = React.useState('');
  async function insertImage(file: File | undefined) {
    if (!file || !editor) return;
    setImageError('');
    if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 350_000) {
      setImageError('Escolha um PNG, JPEG ou WebP de até 350 KB.');
      return;
    }
    if (value.length + Math.ceil(file.size / 3) * 4 > 1_380_000) {
      setImageError('O relatório atingiu o limite de imagens.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setImageError('Não foi possível ler a imagem.');
    reader.onload = () => {
      if (!editor.isDestroyed && editor.isEditable) {
        editor.chain().focus().insertContent({type:'reportImage',attrs:{src:reader.result,alt:file.name}}).run();
      }
    };
    reader.readAsDataURL(file);
  }
  if(!editor) return null;
  return <div className={sidePanel ? "av-report-editor-layout":undefined}><div className="av-editor"><div className="av-toolbar" role="toolbar" aria-label={`Formatação: ${label}`}>
    <button type="button" disabled={disabled} aria-label="Negrito" onClick={()=>editor.chain().focus().toggleBold().run()}><strong>B</strong></button>
    <button type="button" disabled={disabled} aria-label="Itálico" onClick={()=>editor.chain().focus().toggleItalic().run()}><em>I</em></button>
    <button type="button" disabled={disabled} onClick={()=>editor.chain().focus().toggleBulletList().run()}>Lista</button>
    <button type="button" disabled={disabled} onClick={()=>editor.chain().focus().toggleOrderedList().run()}>Lista numerada</button>
    <button type="button" disabled={disabled} onClick={()=>editor.chain().focus().undo().run()}>Desfazer</button>
    <button type="button" disabled={disabled} onClick={()=>editor.chain().focus().redo().run()}>Refazer</button>
    {(allowImages || allowHeadings) && <>
      <button type="button" disabled={disabled} onClick={()=>editor.chain().focus().toggleHeading({level:2}).run()}>Título</button>
      <button type="button" disabled={disabled} onClick={()=>editor.chain().focus().toggleHeading({level:3}).run()}>Subtítulo</button>
      <button type="button" disabled={disabled} onClick={()=>editor.chain().focus().setParagraph().run()}>Parágrafo</button>
      <button type="button" disabled={disabled} onClick={()=>editor.chain().focus().toggleUnderline().run()}>Sublinhar</button>
    </>}
    {allowImages && <>
      <button type="button" disabled={disabled} onClick={()=>editor.chain().focus().insertContent([{type:'reportPageBreak'},{type:'paragraph'}]).run()}>Quebra de página</button>
    </>}
    {allowImages && <label className="btn btn-secondary btn-sm">Inserir imagem
      <input type="file" className="av-report-file" aria-label="Inserir imagem do arquivo" accept="image/png,image/jpeg,image/webp"
        disabled={disabled} onChange={e=>{void insertImage(e.currentTarget.files?.[0]);e.currentTarget.value='';}} />
    </label>}
  </div>{imageError && <p role="alert">{imageError}</p>}<EditorContent editor={editor}/></div>{sidePanel?.(editor)}</div>;
}
