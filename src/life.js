import {teaDuration,teaPose} from './tea.js'
import {brushDuration,brushPose} from './duck.js'
import {dipDuration,dippingPose} from './cruller.js'
import {nearbySign} from './lane-theatre.js'
import {canStir,stirDuration} from './breakfast.js'
import {crafts} from './crafts.js'
import {approachEnd,openEnd,transferSeconds,travelCue,passengerFlow} from './passage.js'
import {byId, districts, places, transitNames} from './streets.js'

const distance=(pos,[x,z])=>Math.hypot(pos.x-x,pos.z-z)
const limit=value=>Math.min(100,Math.max(0,value))
// Approach, release the doors, then let passengers clear the aisle.
export const waitSeconds=6

// Inventory and the explorer's cached meshes must agree on each variant.
export function foodKey({id,extra,mixed,dipped,topped,glazed}){
  return id+(extra?'-extra':'')+(mixed?'-mixed':'')+(dipped?'-dipped':'')+(topped?'-tea':'')+(glazed?'-glazed':'')
}

// Transactions can only be committed from their preview phase.
export function createLife(){
  let wallet=100,stamina=76,mood=72,bike=false,toast='',remaining=0
  let phase='walk',active=null,age=0,snack=null,extra=false,addedAt=0
  let mixed=false,dipped=false,topped=false,glazed=false,startedAt=0,repeated=false
  const servingKey=()=>foodKey({id:active.id,extra,mixed,dipped,topped,glazed})
  const inventory=new Map(),departures=new Map()
  let flow=null
  function event(message){toast=message;remaining=3.6}
  function nearby(point){
    let closest=null,best=Infinity
    for(const item of places){
      const d=distance(point,item.point)
      const range=item.kind==='food'?3.6:item.kind==='bike'?3:3.8
      if(d<best&&d<=range){best=d;closest=item}
    }
    // Avoid masking a stall, stop or cycle rack at its own approach.
    if(!closest||distance(point,closest.approach)>.98){
      for(const shop of crafts)if(distance(point,shop.approach)<.86)return shop
    }
    return closest
  }
  function enter(next,item=null){
    active=item;phase=next;age=0;toast='';remaining=0;snack=null
    if(next!=='served')extra=mixed=dipped=topped=glazed=repeated=false
    if(next==='walk')flow=null
    if(next==='waiting')flow=passengerFlow(item,departures.get(item.id))
  }
  function cancel(){
    if(phase==='served'){
      const name=active.name
      enter('walk')
      event(name+'已打包，可在美食背包里取用。')
    }else if(['order','waiting','boarding','craft','sign'].includes(phase))enter('walk')
  }
  function readSign(point){
    if(phase!=='walk'||snack)return false
    const sign=nearbySign(point)
    if(!sign)return false
    enter('sign',sign)
    return true
  }
  function inspect(id){
    const shop=crafts.find(c=>c.id===id)
    if(phase!=='walk'||!shop)return false
    enter('craft',shop)
    return true
  }
  function garnish(){
    if(phase==='order'){
      extra=!extra
      // Keep the shower of flakes out of the moving brush. If the order
      // is paid immediately, the served plate still gets the full topping.
      addedAt=brushing()?startedAt+brushDuration:age
    }
  }
  function brushing(){
    return phase==='order'&&glazed&&age-startedAt<brushDuration
  }
  function brush(){
    if(phase!=='order'||active.id!=='duck'||glazed)return false
    glazed=true
    startedAt=age
    return true
  }
  function pouring(){
    return phase==='order'&&topped&&age-startedAt<teaDuration
  }
  function pour(){
    if(phase!=='order'||active.id!=='cherry'||topped)return false
    topped=true
    startedAt=age
    return true
  }
  function dipping(){
    return phase==='order'&&dipped&&age-startedAt<dipDuration
  }
  function dip(){
    if(phase!=='order'||active.id!=='soup'||dipping())return false
    repeated=dipped
    dipped=true
    startedAt=age
    return true
  }
  function stirring(){
    return phase==='order'&&mixed&&age-startedAt<stirDuration
  }
  function stir(){
    if(phase!=='order'||!canStir(active.id)||stirring())return false
    repeated=mixed
    mixed=true
    startedAt=age
    return true
  }
  function eat(key){
    const entry=inventory.get(key)
    if(!entry||phase!=='walk'&&!(phase==='served'&&key===servingKey()))return false
    const food=entry.food
    if(--entry.count===0)inventory.delete(key)
    const gain=Math.min(food.heal,100-stamina)
    stamina=limit(stamina+food.heal);mood=limit(mood+8)
    enter('walk')
    snack=food
    event((bike?'已停车 · ':'')+food.taste+' 体力 +'+Math.round(gain))
    return true
  }
  function interact(position){
    if(phase==='walk'){
      const item=nearby(position)
      if(!item){event('打开街区指南，选择附近的目的地。');return}
      if(item.kind==='craft')enter('craft',item)
      else if(item.kind==='food')enter('order',item)
      else if(item.kind==='bike'){
        bike=!bike
        event(bike?'已借车，左右转向，登乘时自动还车。':'已还车，继续步行。')
      }else enter('waiting',item)
    }else if(phase==='craft'){
      enter('craft',crafts[(crafts.indexOf(active)+1)%crafts.length])
    }else if(phase==='order'){
      if(wallet<active.price){event('零钱不足，可以先逛逛街区。');return}
      wallet-=active.price
      const key=servingKey()
      if(!inventory.has(key))inventory.set(key,{count:0,food:extra||mixed||dipped||topped||glazed?{...active,extra,mixed,dipped,topped,glazed}:active})
      inventory.get(key).count++
      enter('served',active)
    }else if(phase==='served')eat(servingKey())
    else if(phase==='boarding'){
      if(wallet<active.fare){event('零钱不足，无法购票。');return}
      wallet-=active.fare;bike=false
      departures.set(active.id,(departures.get(active.id)??0)+1)
      enter('riding',active)
      event(active.line+' · 已付 ¥'+active.fare+'，余额 ¥'+wallet)
    }else if(phase==='arrived'){
      const stop=byId.get(active.destinationId)
      enter('walk')
      event('已到达'+stop.name+'，欢迎继续逛武汉。')
      return stop
    }
  }
  function update(dt,speed){
    if(remaining>0){
      remaining=Math.max(0,remaining-dt)
      if(!remaining)toast=''
    }
    age+=dt
    if(snack&&(age>=1.8||speed>.1))snack=null
    if(phase==='waiting'&&age>=waitSeconds)enter('boarding',active)
    if(phase==='riding'&&age>=active.duration)enter('arrived',active)
    if(phase==='walk'&&speed>.1)stamina=limit(stamina-dt*speed*(bike?.04:.082))
  }
  function state(point){
    const item=active||nearby(point)
    const district=districts.reduce((a,b)=>distance(point,a.point)<distance(point,b.point)?a:b)
    let action='',prompt='打开街区指南，步行前往摊位或车站。',title=district.name
    if(bike&&!item)prompt='左右转向，前进骑行，按刹车减速。'
    const ferry=item?.kind==='ferry'
    const progress=phase==='arrived'?1:phase==='riding'?age/active.duration:0
    const waiting=phase==='waiting'?age/waitSeconds:1
    if(phase==='sign'){
      title=item.name+' · 巷口'
      prompt=item.stop.line+' → '+item.stop.destinationName+' · ¥'+item.stop.fare+'，登乘时付费'
    }else if(item?.kind==='craft'){
      title=item.name
      prompt=item.district+' · '+item.job+'　'+item.detail
      action=phase==='craft'?'下一家':'近看手艺'
    }else if(item?.kind==='food'){
      title=item.district
      prompt=item.name+' · ¥'+item.price+'　体力 +'+item.heal
      action='点单'
      if(phase==='order'){
        let description=item.description
        if(glazed){
          const brush=brushPose(age-startedAt)
          description=!brushing()?'卤汁已刷好':brush.returning?'收刷':brush.pressure>.1?'刷上卤汁':'蘸卤提刷'
          if(extra&&addedAt>age)description+='，收刷后撒辣椒'
        }
        if(topped){
          const tea=teaPose(age-startedAt)
          description=tea.fill===1?'茶已添好':tea.fill>0?'茶汤入杯':'提壶添茶'
        }
        if(mixed)description=stirring()?'正在拌开芝麻酱':'芝麻酱已拌匀'
        if(dipped)description='油条已蘸汤'
        if(dipping()){
          const elapsed=age-startedAt
          description=dippingPose(elapsed).contact>.5?'油条蘸进鱼汤':elapsed<dipDuration/2?'拿起油条':'提起油条'
        }
        prompt=item.name+(extra?'（'+item.garnish+'）':'')+' · '+description
        action='支付 ¥'+item.price
      }else if(phase==='served'){
        const cue=age<.32?'收款成功':age<.84?'请接好':(item.id==='soda'?'开瓶喝':'现在吃')+'或打包带走'
        prompt=item.name+(extra?'（'+item.garnish+'）':'')+' · 已付 ¥'+item.price+'　'+cue
        action=item.id==='soda'?'现在喝':'现在吃'
      }
    }else if(item?.kind==='bike'){
      prompt=item.name+' · 免费骑行';action=bike?'还车':'骑行'
    }else if(item){
      title=item.name
      const cue=travelCue({item,phase,waiting,progress})
      prompt=item.line+' → '+item.destinationName+' · ¥'+item.fare
      action=ferry?'候船':'候车'
      if(phase==='waiting'){
        const count=waiting>=openEnd?'（'+flow.leaving+' 人）':''
        prompt=cue+count+' · '+item.line+' → '+item.destinationName+' · 候乘免费'
        action=''
      }else if(phase==='boarding'){
        prompt=cue+' · 开往'+item.destinationName+' · '+(ferry?'请扶好栏杆':'请先下后上')+(bike?'，自动还车':'')
        action=(ferry?'登船':'上车')+' ¥'+item.fare
      }else if(phase==='riding'){
        title=transitNames[item.kind]+' · '+item.line
        const left=item.duration-age
        prompt=cue+' · '+item.destinationName+'　'+Math.ceil(left)+' 秒'
        action=''
      }else if(phase==='arrived'){
        title=item.destinationName
        prompt=cue+' · '+item.line+'　已付 ¥'+item.fare+'，站台有 '+flow.queue+' 人候乘，请带好随身物品。'
        action=ferry?'离船':'下车'
      }
    }
    return {wallet,stamina:Math.round(stamina),mood:Math.round(mood),bike,phase,toast,
      glazed,brushAge:glazed&&phase==='order'?Math.min(brushDuration,age-startedAt):null,brushing:brushing(),
      topped,teaAge:topped&&phase==='order'?age-startedAt:null,pouring:pouring(),
      dipped,dipAge:dipped&&phase==='order'?age-startedAt:null,dipping:dipping(),
      mixed,repeated,stirAge:mixed&&phase==='order'?age-startedAt:null,stirring:stirring(),
      extra,garnishAge:extra&&phase==='order'?age-addedAt:null,bag:[...inventory].map(([key,{food,count}])=>({key,id:food.id,count,
        name:food.name+(food.extra?' · '+food.garnish:'')+(food.mixed?' · 已拌':'')+(food.dipped?' · 已蘸汤':'')+(food.topped?' · 已添茶':'')+(food.glazed?' · 已刷卤':'')})),
      item,title,prompt,action,sign:phase==='walk'&&!snack?nearbySign(point):null,progress,waiting,age,snack,flow,ride:phase==='riding'||phase==='arrived',
      traveling:!!flow,cancel:phase==='craft'||phase==='sign'?'返回街面':phase==='served'?'打包':phase==='order'?'取消':phase==='waiting'||phase==='boarding'?'离开':''}
  }
  // Keep short physical actions visible even when software frames are
  // several seconds apart. Cruise and navigation retain the larger step.
  function seasoning(){
    return phase==='order'&&extra&&age-addedAt<.54
  }
  function frameStep(elapsed,checking=false){
    const dt=Math.min(elapsed,1.2)
    // A long frame must still show the final approach and door release.
    if(phase==='waiting'){
      if(age<waitSeconds*approachEnd)return Math.min(dt,waitSeconds*approachEnd-age)
      if(age<waitSeconds*openEnd)return Math.min(dt,.252,waitSeconds*openEnd-age)
      return Math.min(dt,.294)
    }
    if(snack?.id==='soda'&&age<.39)return Math.min(dt,.13)
    if(dipping()||pouring()||brushing())return Math.min(dt,.128)
    if(seasoning()||stirring())return Math.min(dt,.16)
    if(snack||phase==='served'&&age<.9)return Math.min(dt,.3)
    if(phase==='riding'){
      // A slow renderer must still show the hand closing on the rail.
      if(checking&&age<1.28)return Math.min(dt,.36,1.28-age)
      if(age<transferSeconds||age>=active.duration-transferSeconds)return Math.min(dt,.36)
      return Math.min(dt,active.duration-transferSeconds-age)
    }
    return dt
  }
  return {interact,state,inspect,readSign,cancel,update,eat,event,garnish,stir,dip,pour,brush,frameStep,get phase(){return phase},get bike(){return bike},get busy(){return stirring()||dipping()||pouring()||brushing()||seasoning()||phase==='craft'||phase==='sign'||phase==='riding'||phase==='waiting'||phase==='served'&&age<.9||!!remaining}}
}
