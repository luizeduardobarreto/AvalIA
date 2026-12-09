import assert from 'node:assert/strict';
import {createServer} from 'vite';
import instruments from '../server/instruments.json' with {type:'json'};
import {scoreAssessmentApplication} from '../server/assessment-scoring.mjs';

const vite = await createServer({
  configFile:false,
  server:{middlewareMode:true,watch:null},
  optimizeDeps:{noDiscovery:true,include:[]},
  appType:'custom',
});
try {
  const {formSections,formContextLabels,isImpactField,formatFormContext} = await vite.ssrLoadModule('/src/lib/assessmentForms.ts');
  const snapContinuations = [
    [4,'tarefas ou obrigações.'],
    [6,'esforço mental prolongado.'],
    [7,'deveres da escola, lápis ou livro).'],
    [12,'isto é inapropriado.'],
    [13,'atividades de lazer de forma calma.'],
    [16,'antes delas terem sido terminadas.'],
  ];
  for (const id of ['snapParent','snapTeacher']) {
    const [section] = formSections[id];
    assert.match(section.instructions,/últimos seis meses/,id);
    for (const [item,ending] of snapContinuations) {
      assert.ok(section.items[item-1].endsWith(ending),`${id} item ${item}`);
    }
  }
  assert.deepEqual(Object.keys(formSections).sort(),Object.keys(instruments).sort());
  assert.deepEqual(Object.keys(formContextLabels).sort(),Object.keys(instruments).sort());
  for (const [id,instrument] of Object.entries(instruments)) {
    const sections = formSections[id];
    const answerPositions = [];
    const impactPositions = [];
    const context = formContextLabels[id];
    assert.equal(context.length,instrument.context,id);
    for (const section of sections) {
      assert.ok(section.title.trim() && section.instructions.trim(),id);
      assert.ok(section.items.length && section.items.every(text=>text.trim()),id);
      assert.ok(section.choices.every(text=>text.trim()),id);
      assert.equal(new Set(section.choices).size,section.choices.length,id);
      for (const [offset] of section.items.entries()) {
        const index = section.start + offset;
        if (section.context) {
          assert.ok(isImpactField(id,index),id);
          section.choices.forEach((text,value)=>assert.equal(formatFormContext(id,index,String(value)),text,id));
          impactPositions.push(index);
        } else {
          const max = id==='family' && index>=26 ? 1 : id==='bpi01' && index>=52 ? 3 :
            (id==='sdqParentSummary' || id==='sdqTeacherSummary') && index<5 ? 10 : instrument.max;
          assert.equal(section.choices.length,max+1,`${id} item ${index+1}`);
          answerPositions.push(index);
        }
      }
    }
    assert.deepEqual(answerPositions,Array.from({length:instrument.size},(_,index)=>index),id);
    assert.deepEqual(impactPositions,context.flatMap((_,index)=>isImpactField(id,index)?[index]:[]),id);
    const rows = scoreAssessmentApplication({instrument:id,answers:Array(instrument.size).fill(null),age:12,normSex:'F'});
    assert.ok(rows.length && rows.every(row=>row.score===null && row.classification==='Pendente'),id);
  }
  console.log(`PASS: ${Object.keys(instruments).length} formulários, numeração contínua, opções, contexto e resultados pendentes.`);
} finally {
  await vite.close();
}
