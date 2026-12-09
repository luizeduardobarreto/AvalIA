import assert from 'node:assert/strict';
import instruments from '../server/instruments.json' with {type:'json'};
import {scoreAssessmentApplication} from '../server/assessment-scoring.mjs';

const scores = (instrument,answers) => scoreAssessmentApplication({instrument,answers,age:25,normSex:''});
const values = (instrument,answers) => scores(instrument,answers).map(row=>row.score);
const fill = (instrument,value) => Array(instruments[instrument].size).fill(value);

assert.deepEqual(scores('dass21',fill('dass21',0)).map(row=>row.thresholds),
  [[10,14,21,28],[8,10,15,20],[15,19,26,34]]);
for (const instrument of ['scaredParent','scaredChild']) {
  assert.deepEqual(scores(instrument,fill(instrument,0)).map(row=>row.thresholds),[[7],[9],[5],[8],[3],[25]]);
}
assert.deepEqual(scores('family',fill('family',0)).map(row=>row.thresholds),[[],[],[4],[3]]);
assert.deepEqual(scoreAssessmentApplication({instrument:'family',answers:fill('family',0),age:11,normSex:'M'})
  .map(row=>row.thresholds),[[18.5],[16],[4],[3]]);
assert.deepEqual(scores('carsBr',fill('carsBr',0)).map(({min,max,thresholds})=>({min,max,thresholds})),
  [{min:15,max:60,thresholds:[30]}]);
assert.deepEqual(scores('catq',fill('catq',0)).map(row=>[row.min,row.max,row.thresholds]),
  [[25,175,[]],[9,63,[]],[8,56,[]],[8,56,[]]]);

assert.deepEqual(values('aq50',fill('aq50',0)),[24,3,5,6,6,4]);
assert.deepEqual(values('aq50',fill('aq50',3)),[26,7,5,4,4,6]);
const aqDisagree = new Set([1,3,8,10,11,14,15,17,24,25,27,28,29,30,31,32,34,36,37,38,40,44,47,48,49,50]);
const positive = Array.from({length:50},(_,i)=>aqDisagree.has(i+1)?2:1);
const negative = positive.map(value=>3-value);
for (let i=0;i<50;i++) {
  const one = [...negative];one[i]=positive[i];
  const result = values('aq50',one);
  assert.equal(result[0],1,`AQ-50 item ${i+1}`);
  assert.equal(result.slice(1).filter(value=>value===1).length,1);
}
assert.deepEqual(values('aq50',positive),[50,10,10,10,10,10]);
for (const total of [31,32,33]) {
  const answers=negative.map((value,i)=>i<total?positive[i]:value);
  assert.equal(scores('aq50',answers)[0].classification.startsWith('Atinge'),total>=32);
}

assert.deepEqual(values('catq',fill('catq',0)),[55,9,20,26]);
assert.deepEqual(values('catq',fill('catq',6)),[145,63,44,38]);
const catReverse = new Set([3,12,19,22,24]);
const catFloor = Array.from({length:25},(_,i)=>catReverse.has(i+1)?6:0);
assert.deepEqual(values('catq',catFloor),[25,9,8,8]);
for (let i=0;i<25;i++) {
  const one=[...catFloor];one[i]=6-one[i];
  const result=values('catq',one);
  assert.equal(result[0],31,`CAT-Q item ${i+1}`);
  assert.equal(result.slice(1).filter((value,j)=>value===[15,14,14][j]).length,1);
}
assert.deepEqual(values('catq',catFloor.map(value=>6-value)),[175,63,56,56]);

for (const instrument of ['snapParent','snapTeacher']) {
  assert.deepEqual(values(instrument,fill(instrument,1)),[9,0,9,0,8,0]);
  assert.deepEqual(values(instrument,fill(instrument,3)),[27,9,27,9,24,8]);
  for (const count of [5,6,7]) {
    const answers=fill(instrument,0);answers.fill(2,0,count).fill(2,9,9+count);
    const rows=scores(instrument,answers);
    assert.equal(rows[1].score,count);assert.equal(rows[3].score,count);
    assert.equal(rows[1].classification.startsWith('Atinge'),count>=6);
    assert.equal(rows[3].classification.startsWith('Atinge'),count>=6);
    assert.equal(rows[5].classification,'Escore bruto');
  }
}
assert.deepEqual(values('carsBr',fill('carsBr',0)),[15]);
assert.deepEqual(values('carsBr',fill('carsBr',6)),[60]);
for (const extra of [0,1,2]) {
  const answers=fill('carsBr',2);answers[0]=1+extra;
  const [result]=scores('carsBr',answers);
  assert.equal(result.score,29.5+extra/2);assert.equal(result.classification.startsWith('Atinge'),extra>=1);
}
for (const count of [14,15,16]) {
  const answers=fill('ata',0);answers.fill(1,0,count-1);answers[22]=1;
  const [result]=scores('ata',answers);
  assert.equal(result.score,count);assert.equal(result.classification.startsWith('Atinge'),count>=15);
}
assert.deepEqual(values('ata',fill('ata',2)),[46]);
assert.deepEqual(values('ybocs',[1,2,3,4,0,0,4,3,2,1]),[10,10,20]);
assert.deepEqual(values('ybocs',fill('ybocs',4)),[20,20,40]);
assert.deepEqual(values('qrshParent',fill('qrshParent',2)),[36]);
const portage = fill('portageLocal',3);
portage.splice(0,3,2,1,0);
assert.deepEqual(values('portageLocal',portage),[50,0,0,0,0]);
assert.equal(scores('portageLocal',portage)[0].classification,'3 de 83 itens avaliados · percentual descritivo');
const savvy = fill('sociallySavvyLocal',4);
savvy.splice(0,3,3,1,0);
assert.deepEqual(values('sociallySavvyLocal',savvy),[44.44,0,0,0,0,0,0]);
assert.deepEqual(values('qiiahsdAdultLocal',fill('qiiahsdAdultLocal',3)),[13,12,15,13,5]);
const infância = fill('ahsdInfanciaLocal',3);
infância[0]=0;infância[11]=2;
const ficha = scores('ahsdInfanciaLocal',infância);
assert.deepEqual(ficha.map(row=>row.score),[2,0,0,0,0,0,0,0,0,0,0]);
assert.equal(ficha[0].classification,'Nunca: 1 · Algumas vezes: 0 · Sempre: 1 · Não observei: 2');
assert.deepEqual(values('qrshTeacher2020',fill('qrshTeacher2020',2)),[46,28,10,8]);
const qrshTeacher = fill('qrshTeacher2020',0);
// Oferece ajuda, participa de grupos e negocia, da tabela 1 da revisão de 2020.
qrshTeacher[1]=2;qrshTeacher[19]=1;qrshTeacher[18]=2;
assert.deepEqual(values('qrshTeacher2020',qrshTeacher),[5,2,1,2]);
assert.deepEqual(values('diva5Summary',[6,3,4,8]),[6,3,4,8]);
assert.ok(scores('diva5Summary',[6,3,4,8]).every(row=>row.classification==='Resultado transcrito'));
for (const instrument of ['sdqParentSummary','sdqTeacherSummary']) {
  assert.deepEqual(values(instrument,[1,2,3,4,5,10]),[1,2,3,4,5,10]);
}
for (const instrument of ['srsPreschoolSummary','srsSchoolSummary','srsAdultSelfSummary','srsAdultOtherSummary']) {
  for (const [score,expected] of [[59,'Dentro dos limites esperados'],[60,'Leve'],[65,'Leve'],[66,'Moderada'],[75,'Moderada'],[76,'Severa'],[90,'Severa']]) {
    const [result]=scores(instrument,[score-30]);
    assert.equal(result.score,score);
    assert.equal(result.classification,expected);
  }
}
assert.deepEqual(values('bpi01',[...Array(52).fill(4),...Array(52).fill(3)]),[60,45,100,75,48,36]);
// Exemplo de Baraldi et al. (2013), apêndice, com os demais itens sem ocorrência.
const bpiPublishedExample=fill('bpi01',0);
bpiPublishedExample[1]=4;
bpiPublishedExample[2]=2;
bpiPublishedExample[53]=3;
bpiPublishedExample[54]=3;
assert.deepEqual(values('bpi01',bpiPublishedExample),[6,6,0,0,0,0]);
const bpi=fill('bpi01',0);[14,15,39,40,51].forEach(i=>{bpi[i]=1;bpi[i+52]=2;});
assert.deepEqual(values('bpi01',bpi),[1,2,2,4,2,4]);

for (const instrument of ['aq50','catq','snapParent','snapTeacher','carsBr','ata','ybocs','qrshParent','bpi01']) {
  assert.ok(scores(instrument,fill(instrument,null)).every(row=>row.score===null && row.classification==='Pendente'));
  const partial=fill(instrument,0);partial[0]=null;
  assert.ok(scores(instrument,partial).some(row=>row.score===null));
}
console.log('PASS: chaves item a item, subescalas, inversões, pontos de referência, meios pontos e respostas incompletas.');
