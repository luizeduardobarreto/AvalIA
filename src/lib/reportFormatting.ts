import {Extension,Mark} from '@tiptap/core';
import options from '../../server/report-format.json';

export {options as reportFormatOptions};

export function reportAttribute(key:keyof typeof options) {
  const attr=`data-report-${key}`;
  return {
    default:null,
    parseHTML:(element:HTMLElement)=>{
      const value=element.getAttribute(attr);
      return value && Object.hasOwn(options[key],value) ? value : null;
    },
    renderHTML:(attributes:Record<string,unknown>)=>{
      const value=attributes[key];
      return typeof value==='string' && Object.hasOwn(options[key],value) ? {[attr]:value} : {};
    },
  };
}

export const ReportTextFormat=Mark.create({
  name:'reportTextFormat',
  addAttributes() {return {font:reportAttribute('font'),size:reportAttribute('size'),
    color:reportAttribute('color'),highlight:reportAttribute('highlight')};},
  parseHTML() {return [{tag:'span:is([data-report-font],[data-report-size],[data-report-color],[data-report-highlight])'}];},
  renderHTML({HTMLAttributes}) {return ['span',HTMLAttributes,0];},
});

export const ReportBlockAlign=Extension.create({
  name:'reportBlockAlign',
  addGlobalAttributes() {
    return [{types:['paragraph','heading'],attributes:{align:reportAttribute('align')}}];
  },
});

export const ReportSubscript=Mark.create({
  name:'reportSubscript',excludes:'reportSuperscript',
  parseHTML() {return [{tag:'sub'}];},
  renderHTML() {return ['sub',0];},
});

export const ReportSuperscript=Mark.create({
  name:'reportSuperscript',excludes:'reportSubscript',
  parseHTML() {return [{tag:'sup'}];},
  renderHTML() {return ['sup',0];},
});
