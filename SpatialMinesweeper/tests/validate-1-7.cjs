// node tests/validate-1-7.cjs [optional path to the HTML]
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const htmlPath=process.argv[2]||path.join(__dirname,'../SpatialMinesweeper1-7.html');
const html=fs.readFileSync(htmlPath,'utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
class Element{
 constructor(){this.children=[];this.dataset={};this.attributes={};this.textContent='';this.value='';this.options=[];this.listeners={};this.style={setProperty(){}};const classes=new Set();this.classList={add(...a){a.forEach(v=>classes.add(v))},remove(...a){a.forEach(v=>classes.delete(v))},toggle(v,on){if(on===undefined)on=!classes.has(v);on?classes.add(v):classes.delete(v)},contains(v){return classes.has(v)}}}
 setAttribute(k,v){this.attributes[k]=String(v)}
 append(...items){this.children.push(...items)}appendChild(item){this.append(item)}replaceChildren(...items){this.children=items}
 add(item){this.options.push(item)}addEventListener(k,fn){this.listeners[k]=fn}
 closest(selector){if(selector==='[data-index]'&&this.dataset.index!==undefined||selector==='[data-piece]'&&this.dataset.piece!==undefined)return this;return null}
 getBoundingClientRect(){return {left:20,top:40,width:506,height:506}}setPointerCapture(id){this.capture=id}hasPointerCapture(id){return this.capture===id}releasePointerCapture(){this.capture=null}remove(){this.removed=true}querySelector(){return null}showModal(){this.modal=true}close(){this.modal=false}focus(){}select(){}
}
const elements=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
const document={getElementById(id){assert(elements.has(id),'Missing element '+id);return elements.get(id)},createElement(){return new Element()},documentElement:new Element(),body:new Element(),querySelector(){return null},querySelectorAll(){return []}};
// Run the page's serialized Worker code in real worker_threads, independently
// of the lightweight DOM used to exercise page interactions.
const {Worker:NodeWorker}=require('node:worker_threads'),workers=[],blobs=new Map();let urlIndex=0,clock=100000;
class URLMock extends URL{static createObjectURL(blob){const url='blob:test-'+(++urlIndex);blobs.set(url,blob);return url}static revokeObjectURL(url){blobs.delete(url)}};
class BrowserWorker{
 constructor(url){this.closed=false;workers.push(this);this.ready=blobs.get(url).text().then(source=>{if(this.closed)return;this.thread=new NodeWorker("const {parentPort}=require('node:worker_threads');globalThis.self={postMessage:m=>parentPort.postMessage(m)};"+source+";parentPort.on('message',data=>self.onmessage({data}));",{eval:true});this.thread.on('message',data=>{if(!this.closed)this.onmessage?.({data})});this.thread.on('error',error=>{if(!this.closed)this.onerror?.({message:error.message,preventDefault(){}})})})}
 postMessage(data){this.ready.then(()=>{if(!this.closed)this.thread.postMessage(data)})}terminate(){this.closed=true;this.thread?.terminate()}
}
const intervals=[],media={matches:false,listeners:{},addEventListener(name,fn){this.listeners[name]=fn}},windowListeners={};
const context=vm.createContext({document,assert,console,Blob,URLSearchParams,URL:URLMock,Worker:BrowserWorker,Date:class extends Date{static now(){return clock}},window:{matchMedia:()=>media,addEventListener(name,fn){windowListeners[name]=fn}},Option:function(text,value){this.textContent=text;this.value=value},setInterval(fn){intervals.push(fn)},setTimeout(){},clearTimeout(){},crypto:require('node:crypto').webcrypto});
const run=code=>vm.runInContext(code,context,{timeout:120000});
// Independent exhaustive mine assignments and first-empty-cell exact covers.
function independentMineCount(visible,size,totalMines){
 const state=visible.map(v=>v===null?-1:0),unknown=[],eq=[];
 for(let i=0;i<state.length;i++){if(state[i]===-1)unknown.push(i);if(visible[i]===null)continue;const cells=[];for(let j=0;j<state.length;j++)if(i!==j&&Math.abs(Math.floor(i/size)-Math.floor(j/size))<=1&&Math.abs(i%size-j%size)<=1)cells.push(j);eq.push({cells,n:visible[i]})}
 eq.push({cells:state.map((_,i)=>i),n:totalMines});let count=0;
 function visit(depth){if(count>=2)return;for(const e of eq){let bombs=0,free=0;for(const i of e.cells){if(state[i]===1)bombs++;else if(state[i]===-1)free++}if(bombs>e.n||bombs+free<e.n)return}if(depth===unknown.length){count++;return}const i=unknown[depth];state[i]=0;visit(depth+1);state[i]=1;visit(depth+1);state[i]=-1}
 visit(0);return count;
}
function independentJoint(puzzle){
 const size=puzzle.size,board=Array(size*size).fill(undefined),cache=new Map(),rows=[];let count=0,decoyViolation=false;
 puzzle.pieces.forEach((p,id)=>{const w=Math.max(...p.cells.map(c=>c.x))+1,h=Math.max(...p.cells.map(c=>c.y))+1;for(let y=0;y<=size-h;y++)for(let x=0;x<=size-w;x++)rows.push({id,cells:p.cells.map(c=>({i:(y+c.y)*size+x+c.x,value:c.value}))})});
 function visit(used,decoy){if(count>=2||decoyViolation)return;const empty=board.indexOf(undefined);if(empty<0){const key=JSON.stringify(board);let n=cache.get(key);if(n===undefined){n=independentMineCount(board,size,puzzle.mineCount);cache.set(key,n);count+=n}if(n&&decoy)decoyViolation=true;return}for(const row of rows)if(!used.has(row.id)&&row.cells.some(c=>c.i===empty)&&row.cells.every(c=>board[c.i]===undefined)){used.add(row.id);for(const c of row.cells)board[c.i]=c.value;visit(used,decoy||puzzle.pieces[row.id].isDecoy);for(const c of row.cells)board[c.i]=undefined;used.delete(row.id);if(count>=2||decoyViolation)return}}
 visit(new Set(),false);return {count,decoyViolation};
}
function checkWitness(p,w){
 const size=p.size,board=Array(size*size).fill(undefined),bombs=new Set(w.mines),blocks=p.pieces.filter(b=>!b.isDecoy&&b.id!==w.replacesId);
 const decoy=p.pieces[w.decoyId];assert(decoy.isDecoy);assert.notEqual(w.mineCount,p.mineCount);assert.equal(bombs.size,w.mineCount);
 assert(w.mineCount>=Math.ceil(size*size*.15)&&w.mineCount<=Math.floor(size*size*.60));
 for(const b of [...blocks,decoy]){const pos=b===decoy?w.position:b.home;for(const c of b.cells){const i=(pos.y+c.y)*size+pos.x+c.x;assert.equal(board[i],undefined);board[i]=c.value}}
 assert(board.every(v=>v!==undefined));
 board.forEach((v,i)=>{if(v===null)return;assert(!bombs.has(i));assert.equal(v,[...bombs].filter(j=>i!==j&&Math.abs(Math.floor(i/size)-Math.floor(j/size))<=1&&Math.abs(i%size-j%size)<=1).length)});
}
function gestureChecks(){
 context.pointerEvents=windowListeners;
 run(`(function(){
  const L=[{x:0,y:0,value:1},{x:1,y:0,value:null},{x:0,y:1,value:null}];
  function setup(shape=L,position={x:0,y:0},blocker={x:3,y:2}){
   applyPuzzle({seed:'GEST',size:5,parts:2,decoys:0,mineCount:1,mines:[24],clues:Array(25).fill(null),pieces:[{id:0,cells:shape.map(c=>({...c})),home:{x:0,y:0},pos:null,isDecoy:false},{id:1,cells:[{x:0,y:0,value:null}],home:{x:4,y:4},pos:null,isDecoy:false}],order:[0,1]});
   pieces[0].pos=position?{...position}:null;pieces[1].pos=blocker?{...blocker}:null;render();
  }
  function center(piece,x,y){const m=boardMetrics(),box=bounds(piece.cells);return {clientX:m.left+(x+box.w/2)*m.width,clientY:m.top+(y+box.h/2)*m.height}}
  function event(coords,target,pointerType='mouse',pointerId=10){return {...coords,target,pointerType,pointerId,button:0,isPrimary:true,cancelable:true,preventDefault(){}}}
  function pressBoard(pointerType='mouse'){
   const piece=pieces[0],cell=piece.cells[0],index=(piece.pos.y+cell.y)*N+piece.pos.x+cell.x,m=boardMetrics();
   const target=$('board').children[index],e=event({clientX:m.left+(index%N+.5)*m.width,clientY:m.top+(Math.floor(index/N)+.5)*m.height},target,pointerType);
   pointerEvents.pointerdown(e);$('board').listeners.pointerdown(e);assert(drag);assert(target.hasPointerCapture(10));return e;
  }
  function drop(e,x,y){const end=event(center(pieces[0],x,y),e.target,e.pointerType);pointerEvents.pointermove(end);pointerEvents.pointerup(end);return end}
  for(const type of ['mouse','touch','pen']){
   setup();const started=startTime,initial=JSON.stringify(pieces[0].pos),down=pressBoard(type);
   const ending=drop(down,1,0);assert.equal(JSON.stringify(pieces[0].pos),JSON.stringify({x:1,y:0}));assert.equal(history.length,1);assert.equal(startTime,started);assert.equal(drag,null);assert(!down.target.hasPointerCapture(10));
   // The same drag release must not become a click or a double-click removal.
   const target=$('board').children[1];$('board').listeners.click({...ending,target,detail:1});$('board').listeners.dblclick({...ending,target,detail:2,preventDefault(){}});assert(pieces[0].pos);
   $('undo').onclick();assert.equal(JSON.stringify(pieces[0].pos),initial);assert.equal(history.length,0);
  }
  setup();let down=pressBoard();drop(down,2,2);assert.equal(JSON.stringify(pieces[0].pos),JSON.stringify({x:0,y:0}));assert.equal(history.length,0);
  setup();down=pressBoard();drop(down,4,0);assert.equal(pieces[0].pos.x,0);assert.equal(history.length,0);
  setup();down=pressBoard();const outside=event({clientX:-100,clientY:-100},down.target);pointerEvents.pointermove(outside);pointerEvents.pointerup(outside);assert.equal(pieces[0].pos.x,0);assert.equal(history.length,0);
  setup();down=pressBoard();drop(down,0,0);assert.equal(history.length,0);
  for(const cancel of ['pointercancel','lostpointercapture','blur','escape']){
   setup();down=pressBoard('touch');pointerEvents.pointermove(event(center(pieces[0],1,0),down.target,'touch'));
   if(cancel==='escape')pointerEvents.keydown({key:'Escape',preventDefault(){}});
   else if(cancel==='blur')pointerEvents.blur();else pointerEvents[cancel](down);
   assert.equal(drag,null);assert.equal(pieces[0].pos.x,0);assert.equal(history.length,0);assert(!down.target.hasPointerCapture(10));
  }
  setup();down=pressBoard('touch');const extra={...down,pointerId:11,isPrimary:false};$('board').listeners.pointerdown(extra);pointerEvents.pointermove({...extra,...center(pieces[0],2,0)});pointerEvents.pointerup(extra);assert.equal(drag.pointerId,10);drop(down,1,0);assert.equal(pieces[0].pos.x,1);
  // From-tray touch drags use the same center and commit only once.
  setup(L,null);let card=$('tray').children[0];down=event({clientX:-50,clientY:100},card,'touch');pointerEvents.pointerdown(down);$('tray').listeners.pointerdown(down);drop(down,1,1);assert.equal(JSON.stringify(pieces[0].pos),JSON.stringify({x:1,y:1}));assert.equal(history.length,1);
  // Snapping works for odd/even boxes and a connected U with an empty center.
  const U=[{x:0,y:0},{x:2,y:0},{x:0,y:1},{x:2,y:1},{x:0,y:2},{x:1,y:2},{x:2,y:2}].map(c=>({...c,value:null}));
  for(const shape of [[{x:0,y:0,value:null}],L,[{x:0,y:0,value:null},{x:1,y:0,value:null},{x:2,y:0,value:null}],U]){
   setup(shape,null,null);const coords=center(pieces[0],1,1),point=placementAtPointer(pieces[0],coords.clientX,coords.clientY);assert.equal(point.x,1);assert.equal(point.y,1);
  }
  // Another tile may occupy the U's center without blocking a legal placement.
  setup(U,null,{x:2,y:2});select(0);const coords=center(pieces[0],1,1),target=$('board').children[12],tap=event(coords,target,'touch');pointerEvents.pointerdown(tap);$('board').listeners.pointerdown(tap);assert.equal(drag,null);$('board').listeners.click({...tap,detail:1});assert.equal(pieces[0].pos.x,1);assert.equal(pieces[0].pos.y,1);
  // Negative preview coordinates are clipped safely; invalid cells stay red.
  setup();showGhost(pieces[0],{x:-1,y:0},0);assert($('board').children.some(c=>c.classList.contains('ghost-bad')));clearGhost();
  // Tapping a placed piece without dragging still selects, never relocates.
  setup();down=pressBoard('touch');pointerEvents.pointerup(down);$('board').listeners.click({...down,detail:1});assert.equal(selected,0);assert.equal(history.length,0);assert.equal(pieces[0].pos.x,0);
  $('board').listeners.dblclick({...down,detail:2,preventDefault(){}});assert.equal(pieces[0].pos,null);assert.equal(selected,null);
  // Explicit stage transition: full board remains editable until the button.
  applyPuzzle(fixture);$('answer').onclick();$('auto').onclick();assert.equal(phase,'puzzle');assert.equal($('continueMine').disabled,false);assert(assisted);const started=startTime;
  $('continueMine').onclick();assert.equal(phase,'mine');assert.equal(startTime,started);backToPuzzle();pickup(0);assert.equal(selected,null);assert.equal($('continueMine').disabled,true);$('continueMine').onclick();assert.equal(phase,'puzzle');
  // Mobile layout switching must rebuild independently of selecting a tile.
  mobileLayout.matches=true;singleView=false;renderTray();const total=pieces.length;
  assert.equal($('tray').children.length,total);$('pieceMode').onclick();assert.equal($('tray').children.length,1);assert($('piecesPanel').classList.contains('single-view'));assert.equal($('pieceMode').attributes['aria-checked'],'true');assert.equal(selected,null);
  const oldIndex=carouselIndex;$('nextPiece').onclick();assert.equal(carouselIndex,(oldIndex+1)%order.length);assert.equal($('tray').children.length,1);
  $('pieceMode').onclick();assert.equal($('tray').children.length,total);assert(!$('piecesPanel').classList.contains('single-view'));assert.equal($('pieceMode').attributes['aria-checked'],'false');
  $('pieceMode').onclick();mobileLayout.matches=false;mobileLayout.listeners.change();assert.equal($('tray').children.length,total);mobileLayout.matches=true;mobileLayout.listeners.change();assert.equal($('tray').children.length,1);
  clearPuzzle();assert.equal($('piecesPanel').inert,false);$('pieceMode').onclick();$('pieceMode').onclick();assert.equal($('tray').children.length,0);assert.equal($('pieceMode').attributes['aria-checked'],'true');assert.equal(selected,null);
  mobileLayout.matches=false;singleView=false;renderTray();
 })()`);
 console.log(JSON.stringify({centeredMouseTouchPen:'passed',boardMovementAndUndo:'passed',cancelAndCollision:'passed',manualStageSwitch:'passed',mobileViewSwitch:'passed'}));
}
async function modeChecks(engine){
 let partitions=0,unequalGenerated=0;
 for(let size=3;size<=12;size++)for(let parts=2;parts<=Math.min(size*size,26);parts++)for(const mode of ['equal','unequal']){
  const valid=mode==='equal'?size*size%parts===0:parts<size*size;
  if(!valid){assert.throws(()=>engine.partitionAreas(size*size,parts,mode));continue}
  for(let sample=0;sample<4;sample++){
   const areas=engine.partitionAreas(size*size,parts,mode);assert.equal(areas.length,parts);assert.equal(areas.reduce((a,b)=>a+b),size*size);assert(areas.every(a=>Number.isInteger(a)&&a>=1));
   if(mode==='equal')assert.equal(new Set(areas).size,1);else assert(new Set(areas).size>=2);partitions++;
  }
 }
 for(let size=3;size<=12;size++)for(const decoys of [0,1,2]){
  const p=engine.generate('TEST',size,size,decoys,'unequal');unequalGenerated++;
  const originals=p.pieces.filter(b=>!b.isDecoy);assert(new Set(originals.map(b=>b.cells.length)).size>=2);
  const occupied=new Set();
  for(const b of originals){
   const seen=new Set([0]),queue=[0];while(queue.length){const c=b.cells[queue.pop()];b.cells.forEach((v,i)=>{if(!seen.has(i)&&Math.abs(v.x-c.x)+Math.abs(v.y-c.y)===1){seen.add(i);queue.push(i)}})}assert.equal(seen.size,b.cells.length);
   for(const c of b.cells){const index=(b.home.y+c.y)*size+b.home.x+c.x;assert(!occupied.has(index));occupied.add(index)}
  }
  assert.equal(occupied.size,size*size);
  const proof=engine.verifyJoint(p.pieces,size,p.mineCount);assert(proof.complete&&proof.count===1&&!proof.decoyViolation);p.witnesses.forEach(w=>checkWitness(p,w));
  if(size<=5){const exact=independentJoint(p);assert.equal(exact.count,1);assert.equal(exact.decoyViolation,false)}
 }
 const a=engine.generate('MODES',5,5,1,'equal'),b=engine.generate('MODES',5,5,1,'unequal');
 assert.equal(new Set(a.pieces.map(p=>p.cells.length)).size,1);assert.notEqual(JSON.stringify(a.clues),JSON.stringify(b.clues));
 assert.equal(JSON.stringify(b),JSON.stringify(engine.generate('MODES',5,5,1,'unequal')));
 assert.throws(()=>engine.generate('BAD',5,6,0,'equal'),/大小模式/);assert.throws(()=>engine.generate('BAD',3,9,0,'unequal'),/大小模式/);
 run(`
  clearPuzzle();N=5;TOTAL=25;pieceCount=5;decoyCount=0;sizeMode='equal';clearPuzzle();openSettings();
  assert.equal($('settingsMode').value,'equal');assert.equal($('settingsMode').attributes['aria-checked'],'false');assert.equal($('settingsPieces').children.map(c=>c.value).join(','),'5,25');
  $('settingsMode').onclick();assert.equal($('settingsMode').value,'unequal');assert.equal($('settingsPieces').children.length,23);$('settingsPieces').value='6';$('settingsForm').onsubmit({preventDefault(){}});assert.equal(sizeMode,'unequal');assert.equal(pieceCount,6);assert.equal(phase,'empty');
  openSettings();assert.equal($('settingsPieces').value,'6');$('settingsMode').onclick();assert.equal($('settingsPieces').value,'5');$('settingsForm').onsubmit({preventDefault(){}});assert.equal(sizeMode,'equal');
  openSettings();$('settingsSize').value='3';$('settingsSize').onchange();assert.equal($('settingsPieces').value,'3');assert.equal($('settingsPieces').children.map(c=>c.value).join(','),'3,9');$('settingsPieces').value='9';$('settingsMode').onclick();assert.equal($('settingsPieces').value,'3');assert(!$('settingsPieces').children.some(c=>c.value==='9'));
  function parseMode(values){return parseMinesweeperChallenge(new URLSearchParams({v:'1-7',id:'abc',size:'5',parts:'5',decoys:'0',...values}))}
  assert.equal(parseMode({}).mode,'equal');assert.equal(parseMode({mode:'unequal',parts:'6'}).mode,'unequal');assert.equal(parseMode({mode:'equal',parts:'6'}),null);assert.equal(parseMode({mode:'other'}),null);assert.equal(parseMode({v:'1-6'}),null);
  assert.equal(parseMode({mode:'unequal',size:'3',parts:'9'}),null);
  const link=new URL(publicPuzzleLink(new URLSearchParams({v:'1-7',id:'ABC',size:'5',parts:'6',decoys:'1',mode:'unequal'})));assert(link.pathname.endsWith('/SpatialMinesweeper1-7.html'));assert.equal(link.searchParams.get('mode'),'unequal');
 `);
 assert.equal(await run("generatePuzzle('MODE',5,6,1,'unequal')"),true);
 run("assert.equal(sizeMode,'unequal');assert.equal(pieceCount,6);assert(new Set(pieces.filter(b=>!b.isDecoy).map(b=>b.cells.length)).size>1);assert($('sizeLegend').textContent.includes('不等'));applyPuzzle(fixture)");
 assert(html.includes('<title>拼图扫雷 · Spatial Minesweeper</title>'));assert(html.includes('MINESWEEPER · 空间逻辑游戏'));assert(html.includes('color-scheme:light'));
 console.log(JSON.stringify({areaPartitions:partitions,unequalGenerated,modesAndChallengeLinks:'passed',lightThemeAndTitle:'passed'}));
}
function flagCompatibilityChecks(){
 context.compatibilityEvents=windowListeners;
 context.advanceCompatibilityClock=ms=>{clock+=ms};
 run(`(function(){
  function setup(){
   resetBoardInput();suppressGestureClick=false;N=3;TOTAL=9;near=Array.from({length:9},(_,i)=>neighbors(i));seed='FLAG';mineCount=2;mines=new Set([0,8]);activeClues=Array(9).fill(null);phase='mine';ended=false;flags=new Set();blanks=new Set();renderBoard();
  }
  function event(index,type='touch',extra={}){return {target:$('board').children[index],pointerType:type,pointerId:10,button:0,isPrimary:true,detail:1,preventDefault(){},...extra}}
  function press(index,type='touch'){
   const e=event(index,type);compatibilityEvents.pointerdown(e);$('board').listeners.pointerdown(e);return e;
  }
  function click(index,type='mouse',extra={}){$('board').listeners.click(event(index,type,extra))}
  function assertFlag(index){
   const cell=$('board').children[index];assert(flags.has(index));assert(!blanks.has(index));assert(cell.classList.contains('flagged'));assert(cell.innerHTML.includes('<svg'));assert(cell.innerHTML.includes('viewBox="0 0 24 24"'));assert(cell.innerHTML.includes('aria-hidden="true"'));assert(cell.attributes['aria-label'].includes('标记为旗帜'));assert($('progress').textContent.startsWith(flags.size+' / '));
  }
  // Reproduction: physical touch, followed by a mouse-reported click.
  setup();for(let step=0;step<3;step++){
   let e=press(0);$('board').listeners.touchstart({...e,touches:[{}]});compatibilityEvents.pointerup(e);$('board').listeners.touchend({...e,changedTouches:[{}]});
   $('board').listeners.mousedown(event(0,'mouse'));click(0,'mouse');
   if(step===0)assertFlag(0);else if(step===1){assert(blanks.has(0)&&!flags.has(0));assert(!$('board').children[0].innerHTML)}else assert(!flags.has(0)&&!blanks.has(0));
  }
  // Pointer-only touch and pen gestures take priority over compatibility clicks.
  for(const type of ['touch','pen']){setup();const e=press(0,type);compatibilityEvents.pointerup(e);$('board').listeners.mousedown(event(0,'mouse'));click(0,'mouse');assertFlag(0)}
  // Legacy Touch Events only: compatibility mousedown must not change the source.
  setup();const old=event(0,undefined);delete old.pointerType;delete old.pointerId;
  $('board').listeners.touchstart({...old,touches:[{}]});$('board').listeners.touchend(old);$('board').listeners.mousedown(old);$('board').listeners.click(old);assertFlag(0);
  // A second compatibility click without a new physical press is ignored.
  click(0,'mouse');assertFlag(0);
  // A real subsequent mouse press remains a left-button blank operation.
  let mouse=press(0,'mouse');$('board').listeners.mousedown({...mouse,sourceCapabilities:{firesTouchEvents:false}});compatibilityEvents.pointerup(mouse);click(0,'mouse');assert(!flags.has(0)&&blanks.has(0));
  mouse=press(0,'mouse');$('board').listeners.contextmenu(mouse);assertFlag(0);
  // Fresh touch after a mouse action cycles normally.
  let touch=press(0);compatibilityEvents.pointerup(touch);click(0,'mouse');assert(blanks.has(0)&&!flags.has(0));
  // Rapid independent taps are not mistaken for duplicate compatibility events.
  setup();for(let n=0;n<6;n++){touch=press(0);compatibilityEvents.pointerup(touch);click(0,'mouse')};assert(!flags.has(0)&&!blanks.has(0));
  setup();touch=press(0);advanceCompatibilityClock(3000);compatibilityEvents.pointerup(touch);click(0,'mouse');assertFlag(0);
  // Expired records or other target cells cannot override a click's own type.
  setup();press(0);advanceCompatibilityClock(1501);click(0,'mouse');assert(blanks.has(0)&&!flags.has(0));
  setup();press(0);click(1,'mouse');assert(blanks.has(1)&&!flags.has(1));
  // Keyboard activation always follows the keyboard cycle, despite a mouse press.
  setup();press(0,'mouse');click(0,'mouse',{detail:0});assertFlag(0);
  // Touch-generated capabilities provide a fallback when press events are absent.
  setup();click(0,'mouse',{sourceCapabilities:{firesTouchEvents:true}});assertFlag(0);
  // Canceled gestures cannot turn a trailing compatibility click into a mark.
  setup();touch=press(0);compatibilityEvents.pointercancel(touch);click(0,'mouse');assert.equal(flags.size,0);assert.equal(blanks.size,0);
  touch=press(0);compatibilityEvents.pointerup(touch);click(0,'mouse');assertFlag(0);
  // The next real legacy touch resets drag click suppression.
  setup();suppressGestureClick=true;$('board').listeners.touchstart({...event(0),touches:[{}]});click(0,'mouse');assertFlag(0);
  // Touch long-press context menus never add a flag by themselves.
  setup();touch=press(0);$('board').listeners.contextmenu(event(0,'mouse'));click(0,'mouse');assert.equal(flags.size,0);assert.equal(blanks.size,0);
  // SVG re-renders, cancellation, clearing and submission agree with state.
  setup();mineClick(0);mineClick(8);assertFlag(0);assertFlag(8);renderBoard();assertFlag(0);submitAnswer();assert.equal(phase,'won');assertFlag(8);
  phase='mine';ended=false;$('retry').onclick();assert.equal(flags.size,0);assert(!$('board').children[0].innerHTML);
  applyPuzzle(fixture);
 })()`);
 assert(!html.includes('🚩'));assert(html.includes('.cell .flag-icon'));assert(html.includes('pointer-events:none'));
 console.log(JSON.stringify({touchReportedAsMouse:'passed',legacyTouchAndDuplicateEvents:'passed',mixedInputs:'passed',vectorFlagAndSubmission:'passed'}));
}
async function main(){
 vm.runInContext(script,context,{filename:htmlPath});assert.equal(workers.length,0,'Opening page must not generate');
 run("assert.equal(phase,'empty');assert.equal(startTime,null);assert.equal(seed,'');assert.equal(pieces.length,0);assert.equal($('timer').textContent,'00:00');assert.equal($('seedLabel').textContent,'—');assert($('answer').disabled);assert($('share').disabled)");
 run("openSettings();$('settingsSize').value='3';$('settingsPieces').value='3';$('settingsDecoys').value='1';$('settingsForm').onsubmit({preventDefault(){}});assert.equal(phase,'empty')");assert.equal(workers.length,0);
 run("$('specify').onclick();assert.equal($('seedDialog').modal,true);$('specifiedSeed').value='test'");
 assert.equal(workers.length,0);clock=120000;await run("$('seedForm').onsubmit({preventDefault(){}})");assert.equal(blobs.size,0);
 run("assert.equal(seed,'TEST');assert.equal(phase,'puzzle');assert.equal(startTime,120000);assert.equal($('generationStatus').textContent,'');assert.equal($('seedDialog').modal,false)");
 clock+=5000;intervals[0]();run("assert.equal($('timer').textContent,'00:05')");
 const engine=run('createEngine()');let generated=0,independentChecks=0,witnessChecks=0;
 for(let size=3;size<=12;size++)for(const decoys of [0,1,2]){
  const p=engine.generate('TEST',size,size,decoys);generated++;assert(p.mineCount>=Math.ceil(size*size*.15)&&p.mineCount<=Math.floor(size*size*.60));assert.equal(p.pieces.length,p.parts+decoys);assert.equal(p.witnesses.length,decoys);
  const proof=engine.verifyJoint(p.pieces,size,p.mineCount);assert(proof.complete&&proof.count===1&&!proof.decoyViolation);assert(engine.logicalSolve(p.clues,size,p.mineCount).solved);
  for(const w of p.witnesses){checkWitness(p,w);witnessChecks++}
  if(size<=5){const exact=independentJoint(p);assert.equal(exact.count,1);assert.equal(exact.decoyViolation,false);independentChecks++}
 }
 const totals=new Set();for(let k=0;k<40;k++)totals.add(engine.generate(k.toString(36).toUpperCase(),3,3,0).mineCount);assert(totals.has(4)&&totals.has(5));assert([...totals].every(k=>k>=2&&k<=5));
 const fixture=engine.generate('UI',5,5,2);context.fixture=fixture;
 assert.equal(JSON.stringify(fixture),JSON.stringify(engine.generate('UI',5,5,2)));
 // A decoy identical to a genuine tile must still be rejected, despite layout deduplication.
 const duplicate={...fixture.pieces[0],id:fixture.pieces.length,isDecoy:true};
 const bad=engine.verifyJoint([...fixture.pieces,duplicate],5,fixture.mineCount);assert(bad.complete);assert(bad.decoyViolation||bad.count>=2);
 const singles=Array.from({length:52},(_,id)=>({id,isDecoy:id>=9,cells:[{x:0,y:0,value:null}]}));
 const wide=engine.verifyJoint(singles,3,0);assert(wide.complete&&wide.decoyViolation);
 assert.equal(engine.verifyJoint(singles,3,0,engine.makeBudget(1)).complete,false);
 // IDs 19 and 51 must coexist without 32-bit bitmask aliasing.
 const required=new Set([0,1,2,3,4,5,6,19,51]);
 const sparse=Array.from({length:52},(_,id)=>({id,cells:required.has(id)?[{x:0,y:0,value:0}]:[{x:3,y:0,value:0}]}));
 const sparseProof=engine.verifyJoint(sparse,3,0);assert(sparseProof.complete&&sparseProof.count===1);
 const maximum=engine.generate('LIMIT',12,2,26);assert.equal(maximum.pieces.length,28);assert.equal(maximum.witnesses.length,26);
 maximum.witnesses.forEach(w=>{checkWitness(maximum,w);witnessChecks++});
 assert.throws(()=>engine.generate('LIMIT',3,3,26),/搜索上限/);
 run(`
  applyPuzzle(fixture);assert.equal(pieceName(25),'Z');assert.equal(pieceName(26),'AA');assert.equal(pieceName(51),'AZ');
  const started=startTime;select(0);const firstCard=$('tray').children[0];select(0);assert.equal($('tray').children[0],firstCard);
  const p=pieces[0];place(0,p.home.x,p.home.y);assert.equal(startTime,started);
  const cell=p.cells[0],index=(p.pos.y+cell.y)*N+p.pos.x+cell.x;
  const button=$('board').children[index],card=$('tray').children.find(c=>+c.dataset.piece===0);
  $('board').listeners.click({target:button,detail:1});assert(p.pos);assert.equal($('board').children[index],button);
  $('board').listeners.click({target:button,detail:2});assert(p.pos);
  $('board').listeners.dblclick({target:button,preventDefault(){}});assert.equal(p.pos,null);assert.equal(selected,null);assert($('tray').children.every(c=>c.attributes['aria-pressed']==='false'));
  $('undo').onclick();assert(p.pos);
  const newCard=$('tray').children.find(c=>+c.dataset.piece===0);$('tray').listeners.click({target:newCard,detail:1});assert(p.pos);assert.equal($('tray').children.find(c=>+c.dataset.piece===0),newCard);
  $('tray').listeners.dblclick({target:newCard,preventDefault(){}});assert.equal(p.pos,null);assert.equal(selected,null);assert($('tray').children.every(c=>c.attributes['aria-pressed']==='false'));
  for(const b of pieces.filter(b=>!b.isDecoy))place(b.id,b.home.x,b.home.y);
  assert.equal(phase,'puzzle');assert.equal($('continueMine').disabled,false);$('continueMine').onclick();assert.equal(phase,'mine');assert(pieces.filter(b=>b.isDecoy).every(b=>!b.pos));assert.equal(startTime,started);
  const i=activeClues.findIndex(v=>v===null);mineClick(i);assert(flags.has(i));mineClick(i);assert(blanks.has(i));mineClick(i);assert(!flags.has(i)&&!blanks.has(i));
  for(const i of mines)mineClick(i);assert.equal(phase,'mine');assert.equal(blanks.size,0);submitAnswer();assert.equal(phase,'won');assert.equal(startTime,started);
  // Real event routing: mouse marks directly; touch, pen and keyboard cycle.
  phase='mine';ended=false;activeClues=Array(TOTAL).fill(null);flags.clear();blanks.clear();renderBoard();
  function clickCell(index,pointerType,detail=1){$('board').listeners.click({target:$('board').children[index],pointerType,detail})}
  function rightCell(index,pointerType='mouse'){let prevented=false;$('board').listeners.contextmenu({target:$('board').children[index],pointerType,preventDefault(){prevented=true}});assert(prevented)}
  clickCell(1,'mouse');assert(blanks.has(1));clickCell(1,'mouse');assert(!blanks.has(1));
  rightCell(1);assert(flags.has(1));rightCell(1);assert(!flags.has(1));
  rightCell(1);clickCell(1,'mouse');assert(blanks.has(1)&&!flags.has(1));rightCell(1);assert(flags.has(1)&&!blanks.has(1));rightCell(1);
  for(const type of ['touch','pen','mouse']){
   const detail=type==='mouse'?0:1;
   clickCell(1,type,detail);assert(flags.has(1));clickCell(1,type,detail);assert(blanks.has(1)&&!flags.has(1));clickCell(1,type,detail);assert(!flags.has(1)&&!blanks.has(1));
  }
  rightCell(1,'touch');assert(!flags.has(1));
  $('board').listeners.pointerdown({pointerType:'mouse',button:0});clickCell(1,undefined);assert(blanks.has(1));blanks.clear();
  // Corner/edge/center chords respect eight-neighbor bounds, exact counts,
  // existing flags and numeric cells, without inspecting the hidden solution.
  for(const index of [0,2,12]){
   activeClues=Array(TOTAL).fill(null);activeClues[index]=1;const around=near[index],flag=around[0],numeric=around[1];
   activeClues[numeric]=2;flags.clear();blanks.clear();renderBoard();
   clickCell(index,'mouse');assert.equal(blanks.size,0);
   flags.add(flag);flags.add(around[2]);clickCell(index,'touch');assert.equal(blanks.size,0);
   flags.delete(around[2]);clickCell(index,'mouse');
   assert.equal(blanks.size,around.length-2);assert(flags.has(flag));assert(!blanks.has(numeric));assert(!blanks.has(index));
   const before=blanks.size;clickCell(index,'mouse');assert.equal(blanks.size,before);rightCell(index);assert(!flags.has(index));
  }
  activeClues=Array(TOTAL).fill(null);activeClues[0]=0;flags.clear();blanks.clear();renderBoard();clickCell(0,'touch');assert.equal(blanks.size,3);
  ended=true;clickCell(4,'touch');rightCell(4);assert(!flags.has(4)&&!blanks.has(4));ended=false;
  backToPuzzle();assert.equal(startTime,started);assert(pieces.filter(b=>!b.isDecoy).every(b=>b.pos));
  $('continueMine').onclick();$('retry').onclick();assert.equal(startTime,started);submitAnswer();assert.equal(phase,'mine');
  backToPuzzle();singleView=true;mobileLayout.matches=true;renderTray();
  openSettings();$('settingsDecoys').value='0';$('settingsForm').onsubmit({preventDefault(){}});assert.equal(phase,'empty');assert.equal(startTime,null);assert.equal(pieces.length,0);assert.equal($('timer').textContent,'00:00');assert($('answer').disabled);assert($('share').disabled);
  singleView=false;mobileLayout.matches=false;
 `);
 const before=workers.length;run("openSettings();$('settingsForm').onsubmit({preventDefault(){}})");assert.equal(workers.length,before);
 run('applyPuzzle(fixture)');
 const state=()=>run('JSON.stringify({seed,N,pieceCount,decoyCount,phase,startTime,clues,pieces})');const original=state();
 const pending=run("generatePuzzle('CANCEL',12,26,26)");run("assert.equal($('generationStatus').textContent,'正在生成中…');assert.equal($('cancelGeneration').hidden,false);$('cancelGeneration').onclick()");assert.equal(await pending,false);assert.equal(state(),original);assert.equal(blobs.size,0);
 const fail=await run("generatePuzzle('BAD',2,2,0)");assert.equal(fail,false);assert.equal(state(),original);
 assert.equal(await run("generatePuzzle('LIMIT',3,3,26)"),false);assert.equal(state(),original);
 const old=run("generatePuzzle('OLDER',12,26,26)");
 run("openSettings();$('settingsSize').value='3';$('settingsPieces').value='3';$('settingsDecoys').value='0';$('settingsForm').onsubmit({preventDefault(){}})");
 assert.equal(await old,false);run("assert.equal(phase,'empty');assert.equal(N,3);assert.equal(startTime,null)");
 clock+=10000;run("freshSeed=()=> 'RANDOM'");await run("$('newPuzzle').onclick()");run("assert.equal(seed,'RANDOM');assert.equal(startTime,135000)");
 assert.equal(blobs.size,0);assert(workers.every(w=>w.closed));
 assert(!/generationDialog|id="difficulty"|DEFAULT_DENSITY/.test(html));
 await modeChecks(engine);
 flagCompatibilityChecks();
 gestureChecks();
 console.log(JSON.stringify({generated,independentJointChecks:independentChecks,witnessChecks,mineTotals3x3:[...totals].sort(),workerLifecycle:'passed',timingAndEmptyState:'passed',doubleClick:'passed',manualSubmission:'passed'}));
}
main().catch(error=>{console.error(error);workers.forEach(w=>w.terminate());process.exitCode=1});
