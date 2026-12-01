import { createGame } from '../core/mazeGenerator';
import { findPath } from '../core/pathfinding';
import { ITEM_LABELS, startMove, step, stopMove } from '../core/simulation';
import { same, type Position } from '../core/types';
const statusLabels={idle:'入力待ち · 時間停止',moving:'移動中 · 時間進行',cleared:'フロアクリア',failed:'ゲームオーバー'};
const svgNS='http://www.w3.org/2000/svg';
export function mount(root:HTMLDivElement) {
  let state=createGame('nummaze-01'),selected:Position|undefined,timer:ReturnType<typeof setTimeout>|undefined;
  let speed=340;
  let previousTokens=new Map<string,Position>();
  root.innerHTML=`<main class="game"><header><div><span class="eyebrow">NUMBER MAZE / PROTOTYPE</span><h1>NUM<span>MAZE</span></h1></div><button id="help" class="icon" aria-label="遊び方を表示">?</button></header>
  <section class="stats" aria-label="ゲーム情報"><div><span>あなたの数字</span><strong id="power"></strong></div><div><span>鍵</span><strong id="keys"></strong></div><div><span>フロア</span><strong id="floor"></strong></div></section>
  <div class="statusbar"><span id="status"></span><span id="turn"></span></div>
  <section class="boardwrap" aria-label="迷路"><svg id="board" role="group" aria-label="目的地のマスを選択"></svg><div id="result" hidden></div></section>
  <section class="controls"><p id="hint"></p><div class="actions"><button id="move" class="primary">目的地を選択</button><button id="stop">停止</button></div></section>
  <div id="events" class="events" role="status" aria-live="polite"></div>
  <section class="legend"><span><i class="player-dot"></i>あなた</span><span><i class="enemy-dot"></i>敵</span><span><i class="item-dot"></i>強化</span><span>◆ 鍵</span><span>▣ 扉</span></section>
  <details id="rules"><summary>遊び方・計算ルール</summary><p>目的地をタップすると最短経路を表示。「移動する」で出発します。青い数字があなた。移動中だけ敵も1マスずつ動きます。敵の右下の記号は 巡＝巡回、歩＝徘徊、追＝追跡です。</p><p>戦闘は互いの数字を同時に引き算。あなたの数字が0以下なら失敗。同じ数字でも相打ちになります。すれ違いでも戦闘します。</p><p>戦闘の後にアイテムを取得。+10×2 は (現在値 + 10) × 2。鍵を取って扉へ着くとクリア。停止中はゆっくり考えられます。</p></details>
  <footer><label>シード<input id="seed" maxlength="60" value="nummaze-01" aria-label="生成シード"></label><div class="footerbuttons"><button id="retry">同じ盤面で再挑戦</button><button id="new">新しく生成</button></div><label class="speed">移動速度<select id="speed"><option value="500">ゆっくり</option><option value="340" selected>標準</option><option value="190">速い</option></select></label></footer></main>`;
  const el=<T extends HTMLElement>(id:string)=>root.querySelector<T>(`#${id}`)!;
  const board=root.querySelector<SVGSVGElement>('#board')!;
  function svg(tag:string,attrs:Record<string,string|number>,text?:string) {
    const node=document.createElementNS(svgNS,tag);for(const [key,value]of Object.entries(attrs))node.setAttribute(key,String(value));if(text)node.textContent=text;return node;
  }
  function render() {
    el('power').textContent=String(state.player.value);el('keys').textContent=`${state.collectedKeys} / ${state.requiredKeys}`;el('floor').textContent=String(state.floor).padStart(2,'0');
    el('status').textContent=statusLabels[state.status];el('status').dataset.status=state.status;el('turn').textContent=`TURN ${String(state.turn).padStart(3,'0')}`;
    const preview=selected?findPath(state.maze,state.player.position,selected):[];
    el('hint').textContent=state.status==='moving'?`目的地まで ${state.path.length} マス`:preview.length?`選択した目的地まで ${preview.length} マス`:'マスをタップして、進む道を選ぼう。';
    const move=el<HTMLButtonElement>('move');move.disabled=state.status!=='idle'||!preview.length;move.textContent=preview.length?'移動する':'目的地を選択';el<HTMLButtonElement>('stop').disabled=state.status!=='moving';
    el('events').textContent=state.events.join(' / ');
    board.setAttribute('viewBox',`-3 -3 ${state.maze.width*48+6} ${state.maze.height*48+6}`);board.replaceChildren();
    const route=state.status==='moving'?state.path:preview;
    for(let y=0;y<state.maze.height;y++)for(let x=0;x<state.maze.width;x++) {
      const p={x,y},group=svg('g',{'data-x':x,'data-y':y,role:'button',tabindex:state.status==='idle'?0:-1,'aria-disabled':state.status!=='idle'?'true':'false','aria-label':`${x+1}列 ${y+1}行${same(p,state.door)?' 扉':''}${state.keys.some(k=>same(k,p))?' 鍵':''}`});
      group.append(svg('rect',{x:x*48,y:y*48,width:48,height:48,fill:(x+y)%2?'#16212d':'#192633',class:'cell'}));board.append(group);
    }
    if(route.length)board.append(svg('polyline',{points:[state.player.position,...route].map(p=>`${p.x*48+24},${p.y*48+24}`).join(' '),fill:'none',stroke:'#68d5ed','stroke-width':4,'stroke-dasharray':'3 7','stroke-linecap':'round','pointer-events':'none'}));
    const currentTokens=new Map<string,Position>();
    function token(p:Position,label:string,color:string,shape='rect',sub='',id='') {
      const g=svg('g',{'pointer-events':'none',class:'token'});
      if(id){currentTokens.set(id,p);const prev=previousTokens.get(id);if(prev&&!same(prev,p)&&!matchMedia('(prefers-reduced-motion: reduce)').matches){const animation=svg('animateTransform',{attributeName:'transform',type:'translate',from:`${(prev.x-p.x)*48} ${(prev.y-p.y)*48}`,to:'0 0',dur:`${Math.min(speed*.65,220)}ms`,fill:'freeze'});g.append(animation);}}
      g.append(shape==='circle'?svg('circle',{cx:p.x*48+24,cy:p.y*48+24,r:19,fill:color}):svg('rect',{x:p.x*48+5,y:p.y*48+7,width:38,height:34,rx:9,fill:color}));
      g.append(svg('text',{x:p.x*48+24,y:p.y*48+26,'text-anchor':'middle','dominant-baseline':'middle',fill:'#0e1821','font-size':label.length>4?10:label.length>3?12:17,'font-weight':800},label));
      if(sub)g.append(svg('text',{x:p.x*48+38,y:p.y*48+42,'text-anchor':'middle',fill:'#fff','font-size':10},sub));board.append(g);
    }
    token(state.door,state.collectedKeys>=state.requiredKeys?'▣':'▤','#8c9ab5');
    for(const key of state.keys)token(key,'◆','#f6cd69');
    for(const item of state.items)token(item.position,ITEM_LABELS[item.kind],'#9ee8b5');
    for(const enemy of state.enemies)token(enemy.position,String(enemy.value),'#ff8b8b','circle',{patrol:'巡',wander:'歩',chase:'追'}[enemy.pattern],enemy.id);
    token(state.player.position,String(state.player.value),'#71d9ef','circle','','player');
    previousTokens=currentTokens;
    // Walls are drawn on cell edges, never as occupied cells.
    for(let y=0;y<state.maze.height;y++)for(let x=0;x<state.maze.width;x++) {
      const walls=state.maze.cells[y*state.maze.width+x].walls;
      const lines:number[][]=[];if(walls.n)lines.push([x*48,y*48,(x+1)*48,y*48]);if(walls.w)lines.push([x*48,y*48,x*48,(y+1)*48]);
      if(x===state.maze.width-1&&walls.e)lines.push([(x+1)*48,y*48,(x+1)*48,(y+1)*48]);if(y===state.maze.height-1&&walls.s)lines.push([x*48,(y+1)*48,(x+1)*48,(y+1)*48]);
      for(const [x1,y1,x2,y2]of lines)board.append(svg('line',{x1,y1,x2,y2,stroke:'#8293a4','stroke-width':3,'stroke-linecap':'round','pointer-events':'none'}));
    }
    const result=el('result');result.hidden=!['failed','cleared'].includes(state.status);
    if(!result.hidden) {
      result.replaceChildren();const heading=document.createElement('h2');heading.textContent=state.status==='cleared'?'FLOOR CLEAR':'GAME OVER';const p=document.createElement('p');p.textContent=state.status==='cleared'?`${state.turn} ターンで突破！`:'数字が足りなかった。別の道を試そう。';
      const button=document.createElement('button');button.className='primary';button.textContent=state.status==='cleared'?'次のフロアへ':'同じ盤面で再挑戦';button.onclick=()=>reset(state.seed,state.status==='cleared'?state.floor+1:state.floor);result.append(heading,p,button);
    }
  }
  function schedule(){clearTimeout(timer);if(state.status==='moving')timer=setTimeout(()=>{state=step(state);render();schedule();},speed);}
  function reset(seed:string,floor=1){clearTimeout(timer);previousTokens.clear();state=createGame(seed,floor);selected=undefined;el<HTMLInputElement>('seed').value=seed;render();}
  function select(x:number,y:number){if(state.status!=='idle')return;selected={x,y};render();}
  board.addEventListener('click',event=>{const target=(event.target as Element).closest('[data-x]');if(target)select(Number(target.getAttribute('data-x')),Number(target.getAttribute('data-y')));});
  board.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();const target=(event.target as Element).closest('[data-x]');if(target)select(Number(target.getAttribute('data-x')),Number(target.getAttribute('data-y')));}});
  el('move').onclick=()=>{if(selected){state=startMove(state,selected);selected=undefined;render();schedule();}};
  el('stop').onclick=()=>{clearTimeout(timer);state=stopMove(state);render();};
  el('retry').onclick=()=>reset(state.seed,state.floor);
  el('new').onclick=()=>{const input=el<HTMLInputElement>('seed').value.trim();reset(input&&input!==state.seed?input:`maze-${Date.now().toString(36)}`);};
  el('help').onclick=()=>{el<HTMLDetailsElement>('rules').open=!el<HTMLDetailsElement>('rules').open;el('rules').scrollIntoView({behavior:'smooth',block:'nearest'});};
  el('speed').onchange=()=>{speed=Number(el<HTMLSelectElement>('speed').value);schedule();};
  render();
}
