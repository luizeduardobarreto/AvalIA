import {AlignCenter,AlignJustify,AlignLeft,AlignRight,Bold,Image,Italic,List,ListOrdered,Redo2,Scissors,Strikethrough,Subscript,Superscript,Underline,Undo2} from 'lucide-react';
import type {ReactNode} from 'react';
import type {Editor} from '@tiptap/react';
import {reportFormatOptions} from '../lib/reportFormatting';

export function ReportFormattingToolbar({editor,disabled,onImage}: {
  editor:Editor;disabled?:boolean;onImage:(file?:File)=>void;
}) {
  const text=editor.getAttributes('reportTextFormat');
  const heading=editor.getAttributes('heading');
  const align=heading.align ?? editor.getAttributes('paragraph').align ?? 'left';
  function tool(label:string,icon:ReactNode,run:()=>void,active?:boolean,unavailable=false) {
    return <button type="button" title={label} aria-label={label} aria-pressed={active} disabled={disabled || unavailable}
      onMouseDown={event=>event.preventDefault()} onClick={run}>{icon}</button>;
  }
  const mark=(name:string,label:string,icon:ReactNode)=>tool(label,icon,()=>editor.chain().focus().toggleMark(name).run(),editor.isActive(name));
  const alignments=[['left',AlignLeft],['center',AlignCenter],['right',AlignRight],['justify',AlignJustify]] as const;
  const textSelects=[['font','Fonte','Fonte padrão'],['size','Tamanho','Tamanho padrão'],['color','Cor do texto','Cor padrão'],['highlight','Realce','Sem realce']] as const;
  return <div className="av-toolbar av-report-toolbar" role="group" aria-label="Formatação do relatório">
    <div className="av-format-group">
      {tool('Desfazer',<Undo2 size={17}/>,()=>editor.chain().focus().undo().run(),undefined,!editor.can().undo())}
      {tool('Refazer',<Redo2 size={17}/>,()=>editor.chain().focus().redo().run(),undefined,!editor.can().redo())}
    </div>
    <div className="av-format-group">
      {mark('bold','Negrito',<Bold size={17}/>)}
      {mark('italic','Itálico',<Italic size={17}/>)}
      {mark('underline','Sublinhar',<Underline size={17}/>)}
      {mark('strike','Tachado',<Strikethrough size={17}/>)}
      {mark('reportSubscript','Subscrito',<Subscript size={17}/>)}
      {mark('reportSuperscript','Sobrescrito',<Superscript size={17}/>)}
    </div>
    <div className="av-format-group">
      {alignments.map(([value,Icon])=><div key={value}>{tool(`Alinhar · ${reportFormatOptions.align[value]}`,<Icon size={17}/>,()=>{
        editor.chain().focus().updateAttributes('paragraph',{align:value}).updateAttributes('heading',{align:value}).run();
      },align===value)}</div>)}
    </div>
    <div className="av-format-group">
      {tool('Lista com marcadores',<List size={17}/>,()=>editor.chain().focus().toggleBulletList().run(),editor.isActive('bulletList'))}
      {tool('Lista numerada',<ListOrdered size={17}/>,()=>editor.chain().focus().toggleOrderedList().run(),editor.isActive('orderedList'))}
    </div>
    <div className="av-format-selects">
      <select aria-label="Estilo de parágrafo" title="Estilo de parágrafo" disabled={disabled}
        value={editor.isActive('heading') ? heading.level : 'p'} onChange={event=>{
          const level=event.target.value;
          if (level==='p') editor.chain().focus().setParagraph().run();
          else editor.chain().focus().setHeading({level:Number(level) as 1|2|3}).run();
        }}>
        <option value="p">Parágrafo</option><option value="1">Título 1</option><option value="2">Título 2</option><option value="3">Título 3</option>
      </select>
      {textSelects.map(([key,label,placeholder])=><select key={key} aria-label={label} title={label} disabled={disabled}
        value={text[key] ?? ''} onChange={event=>editor.chain().focus().setMark('reportTextFormat',{[key]:event.target.value || null}).run()}>
        <option value="">{placeholder}</option>
        {Object.entries(reportFormatOptions[key]).map(([value,name])=><option key={value} value={value}>{name}</option>)}
      </select>)}
    </div>
    <div className="av-format-group">
      {tool('Quebra de página',<Scissors size={17}/>,()=>editor.chain().focus().insertContent([{type:'reportPageBreak'},{type:'paragraph'}]).run())}
      <label className="av-format-image" title="Inserir imagem">
        <Image size={17} aria-hidden="true"/>
        <input type="file" className="av-report-file" aria-label="Inserir imagem do arquivo" accept="image/png,image/jpeg,image/webp"
          disabled={disabled} onChange={event=>{onImage(event.currentTarget.files?.[0]);event.currentTarget.value='';}}/>
      </label>
    </div>
  </div>;
}
