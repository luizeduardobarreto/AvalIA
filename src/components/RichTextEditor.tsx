import React, { useEffect } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import DOMPurify from 'dompurify';
export function RichContent({html, text}: {html?: string; text?: string}) {
  return html ? <div className="av-rich-content" dangerouslySetInnerHTML={{__html:DOMPurify.sanitize(html)}} /> : <div style={{whiteSpace:'pre-wrap'}}>{text}</div>;
}
export function RichTextEditor({label, value, disabled, onChange}: {label:string; value:string; disabled?:boolean; onChange:(html:string,text:string)=>void}) {
  const editor=useEditor({extensions:[StarterKit],content:value,editable:!disabled,editorProps:{attributes:{role:'textbox','aria-label':label,'aria-multiline':'true'}},onUpdate:({editor})=>onChange(editor.getHTML(),editor.getText())});
  useEffect(()=>{ if(editor && value!==editor.getHTML()) editor.commands.setContent(value,{emitUpdate:false}); },[editor,value]);
  useEffect(()=>{editor?.setEditable(!disabled, false);},[editor,disabled]);
  if(!editor) return null;
  return <div className="av-editor"><div className="av-toolbar" role="toolbar" aria-label={`Formatação: ${label}`}>
    <button type="button" disabled={disabled} aria-label="Negrito" onClick={()=>editor.chain().focus().toggleBold().run()}><strong>B</strong></button>
    <button type="button" disabled={disabled} aria-label="Itálico" onClick={()=>editor.chain().focus().toggleItalic().run()}><em>I</em></button>
    <button type="button" disabled={disabled} onClick={()=>editor.chain().focus().toggleBulletList().run()}>Lista</button>
    <button type="button" disabled={disabled} onClick={()=>editor.chain().focus().toggleOrderedList().run()}>Lista numerada</button>
    <button type="button" disabled={disabled} onClick={()=>editor.chain().focus().undo().run()}>Desfazer</button>
    <button type="button" disabled={disabled} onClick={()=>editor.chain().focus().redo().run()}>Refazer</button>
  </div><EditorContent editor={editor}/></div>;
}
