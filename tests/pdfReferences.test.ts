import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import {appendPart, pageAt, pageForFile, pageLabel, pageLayout, pagesForItem, passageStep,
  passagesFor, validIndex, verifyDocument, wrapPassage, type ReaderIndex} from '../services/pdfReferences.ts';
import {quoteRanges} from '../services/quoteRanges.ts';
import {tutorReply} from '../services/aiResponse.ts';

function fixture():ReaderIndex {
  return {version:1, documents:[{
    title:'Guide',sha256:createHash('sha256').update('ABC').digest('hex'),
    bytes:3,offset:1,sizes:[[1,2],[1,1],[2,1]],files:{excerpt:2}
  }],items:{item:[
    {doc:0,page:3,marks:[[[.15,.2,.3,.04]]]},
    {doc:0,page:2,marks:[[[.1,.2,.3,.04],[.5,.2,.3,.04]],[[0,.4,.3,.04]]]},
  ]}};
}

test('PDF references use physical pages and keep a multi-cell row one passage',()=>{
  const idx=fixture(), doc=idx.documents[0];
  assert.ok(validIndex(idx));
  assert.equal(pageLabel(doc,1),'PDF 1');
  assert.equal(pageLabel(doc,2),'1');
  assert.equal(pageForFile(idx,'excerpt')?.page,2);
  assert.equal(pageForFile(idx,'toString'),undefined);
  assert.deepEqual(pagesForItem(idx,'missing'),[]);
  const marks=passagesFor(pagesForItem(idx,'item'));
  assert.deepEqual(marks.map(p=>[p.page,p.boxes.length]),[[2,2],[2,1],[3,1]]);
  assert.equal(idx.items.item[0].page,3);
  const {pages,height}=pageLayout(doc,100);
  assert.equal(height,414);
  assert.equal(pageAt(pages,231),1);
  assert.equal(pageAt(pages,232),2);
  assert.equal(pageAt(pages,height),3);
});

test('reject invalid documents, pages, excerpt pointers and boxes before opening the reader',()=>{
  const a=fixture(),b=fixture(),c=fixture(),d=fixture(),e=fixture();
  a.documents[0].sha256='invalid';
  b.items.item[0].page=4;
  c.documents[0].files.excerpt=0;
  d.items.item[0].marks[0][0]=[.9,.1,.5,.1];
  e.items.item[0].doc=1;
  for(const bad of [null,{},a,b,c,d,e])assert.equal(validIndex(bad),false);
});

test('next and previous wrap and leave browser controls alone while browsing',()=>{
  assert.deepEqual([wrapPassage(-1,-1,3),wrapPassage(-1,1,3),wrapPassage(2,1,3),
    wrapPassage(0,-1,3),wrapPassage(0,1,0)],[2,0,0,2,-1]);
  for(const key of ['ArrowDown','ArrowRight','Enter','ArrowLeft','ArrowUp']){
    assert.equal(passageStep(key,false,'DIV',false),0);
    for(const tag of ['SELECT','INPUT','TEXTAREA'])assert.equal(passageStep(key,true,tag,false),0);
    assert.equal(passageStep(key,true,'DIV',false),['ArrowLeft','ArrowUp'].includes(key)?-1:1);
  }
  assert.equal(passageStep('Enter',true,'DIV',true),-1);
  assert.equal(passageStep('Enter',true,'BUTTON',false),0);
  assert.equal(passageStep('Enter',true,'A',false),0);
});

test('parts are ordered, bounded and verified against the original document',async()=>{
  const bytes=new Uint8Array(3),doc=fixture().documents[0];
  const first=appendPart(bytes,0,0,{part:0,payload:'QUI='});
  assert.equal(first,2);
  await assert.rejects(verifyDocument(doc,bytes));
  assert.throws(()=>appendPart(bytes,first,1,{part:2,payload:'Qw=='}));
  assert.throws(()=>appendPart(bytes,first,1,{part:1,payload:'QUI='}));
  assert.equal(appendPart(bytes,first,1,{part:1,payload:'Qw=='}),3);
  assert.equal(await verifyDocument(doc,bytes),bytes);
  await assert.rejects(verifyDocument({...doc,bytes:2},bytes));
});

test('a quoted passage cannot split a number, range, word or comparator',()=>{
  for(const [text,quote] of [
    ['10.5 units daily','0.5 units daily'],['Maximum daily dose is 50','Maximum daily dose is 5'],
    ['0.5 units','5 units'],['-2 SD below','2 SD below'],['< 5 units','5 units'],
    ['10–20 items','20 items'],['estimate','mate'],['10²','10'],['1 2','12']
  ])assert.deepEqual(quoteRanges([text],quote),[],text);
  assert.deepEqual(quoteRanges(['10.5 units. ','0.5 units.'],'0.5 units'),[{index:1,start:0,end:9}]);
});

test('matches keep the original PDF text offsets across line breaks and ligatures',()=>{
  assert.deepEqual(quoteRanges(['The ﬁrst','word here'],'first word',i=>i===0),
    [{index:0,start:4,end:8},{index:1,start:0,end:4}]);
  assert.deepEqual(quoteRanges(['one','two'],'one two'),[]);
  assert.deepEqual(quoteRanges(['12','.5',' units'],'12.5 units'),[
    {index:0,start:0,end:2},{index:1,start:0,end:2},{index:2,start:0,end:6}
  ]);
});

test('tutor matches use request order and retain literal source text and provider metadata',()=>{
  const files=[{id:'b',name:'Second'},{id:'a',name:'First'}];
  const answer=tutorReply({text:'Review',finding:'partial',analysis:'## Notes',model:'m',modelVersion:'m-2',
    evidence:[{fileId:1,quote:'    * check <5 *'},{fileId:2,quote:'invalid'},{fileId:0,quote:' '}]},files);
  assert.deepEqual(answer.evidence,[{fileId:'a',fileName:'First',quote:'    * check <5 *'}]);
  assert.equal(answer.modelVersion,'m-2');
  assert.equal(answer.finding,'partial');
  assert.equal(answer.analysis,'## Notes');
  for(const value of [null,{}, {text:' '},{text:'Error: temporary'}])assert.throws(()=>tutorReply(value,files));
});
