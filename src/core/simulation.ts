import { same, type GameState, type ItemKind, type Position } from './types';
import { findPath, neighbors } from './pathfinding';
import { randomStep } from './random';
export const ITEM_LABELS: Record<ItemKind,string>={add:'+10',multiply:'×2',combo:'+10×2'};
export const ITEM_ORDER='加算 → 乗算';
export function applyItem(value:number,kind:ItemKind):number {return kind==='add'?value+10:kind==='multiply'?value*2:(value+10)*2;}
export function resolveBattle(player:number,enemy:number) {return {player:player-enemy,enemy:enemy-player};}
export function startMove(state:GameState,destination:Position):GameState {
  if(state.status!=='idle')return state;
  const path=findPath(state.maze,state.player.position,destination);
  return path.length?{...state,path,status:'moving',events:['移動中。敵も同時に進みます。']}:state;
}
export function stopMove(state:GameState):GameState {return state.status==='moving'?{...state,path:[],status:'idle',events:['移動を停止しました。']}:state;}
/** One atomic synchronized turn. Idle states are returned unchanged; no clock or DOM dependency. */
export function step(state:GameState):GameState {
  if(state.status!=='moving'||!state.path.length)return state;
  const old=state.player.position,position=state.path[0];let rng=state.rng;
  const events:string[]=[];
  let player={...state.player,position};
  const moved=state.enemies.map(enemy=>{
    let next=enemy.position,cursor=enemy.cursor;
    if(enemy.pattern==='patrol'){cursor=(cursor+1)%enemy.route.length;next=enemy.route[cursor];}
    if(enemy.pattern==='chase')next=findPath(state.maze,enemy.position,old)[0]??enemy.position;
    if(enemy.pattern==='wander') {
      const options=neighbors(state.maze,enemy.position),forward=options.filter(p=>!enemy.previous||!same(p,enemy.previous));
      const choices=forward.length?forward:options;const [r,nextRng]=randomStep(rng);rng=nextRng;
      next=choices[Math.floor(r*choices.length)]??enemy.position;
    }
    return {...enemy,previous:enemy.position,position:next,cursor};
  });
  const enemies:typeof moved=[]; let failed=false;
  // Stable enemy array order resolves multiple simultaneous contacts deterministically.
  for(const enemy of moved) {
    const collision=same(enemy.position,position)||(same(enemy.previous,position)&&same(enemy.position,old));
    if(!failed&&collision) {
      const result=resolveBattle(player.value,enemy.value);player.value=result.player;
      events.push(`戦闘 −${enemy.value}：残り ${Math.max(0,player.value)}`);
      if(result.enemy>0)enemies.push({...enemy,value:result.enemy});
      if(result.player<=0)failed=true;
    }else enemies.push(enemy);
  }
  let items=state.items,keys=state.keys,collectedKeys=state.collectedKeys;
  if(!failed) {
    items=items.filter(item=>{if(!same(item.position,position))return true;player.value=applyItem(player.value,item.kind);events.push(`${ITEM_LABELS[item.kind]} を取得：${player.value}`);return false;});
    keys=keys.filter(key=>{if(!same(key,position))return true;collectedKeys++;events.push('鍵を取得しました。扉へ向かおう。');return false;});
  }
  const clear=!failed&&same(position,state.door)&&collectedKeys>=state.requiredKeys;
  if(clear)events.push('フロアクリア！');
  else if(!failed&&same(position,state.door))events.push('扉を開けるには鍵が必要です。');
  const path=failed||clear?[]:state.path.slice(1);
  return {...state,player,enemies,items,keys,collectedKeys,rng,turn:state.turn+1,path,status:failed?'failed':clear?'cleared':path.length?'moving':'idle',events:events.length?events:['次の目的地を選べます。']};
}
