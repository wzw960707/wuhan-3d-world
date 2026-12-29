// All distances and door poses derive from the same clock. Pausing a ride,
// changing cameras or dropping frames must never leave a gangway extended.
const unit=x=>Math.min(1,Math.max(0,x))
const ease=x=>unit(x)**2*(3-2*unit(x))
export const transferSeconds=2
export const approachEnd=.72
export const openEnd=.804
const ramp=.22

// A local service pattern, not a wall clock. A cancelled preview reopens
// the same departure. The next paid trip advances only that direction.
const departures=[
  {leaving:1,boarding:1,queue:1},
  {leaving:1,boarding:2,queue:2},
  {leaving:2,boarding:2,queue:3}
]
export function passengerFlow(item,run=0){
  const initial=item.kind==='metro'?1:item.kind==='ferry'?2:item.line==='521 路'?2:0
  return departures[(initial+Number(!!item.reverse)+run)%departures.length]
}

export function distanceFraction(stop,progress){
  const t=unit((progress*stop.duration-transferSeconds)/(stop.duration-2*transferSeconds))
  // Integrate a trapezoidal speed profile. The cruise section keeps the
  // bridge and river views on screen longer than cubic interpolation.
  const start=x=>x*x/(2*ramp*(1-ramp))
  return t<ramp?start(t):t>1-ramp?1-start(1-t):(t-ramp/2)/(1-ramp)
}

// One normalized acceleration signal drives the body sway and the ferry
// spray. It is derived from travelled distance, so a pause or dropped frame
// cannot leave an actor leaning in the wrong direction.
export function journeyDynamics(move){
  const u=unit(move),edge=Math.min(u,1-u)
  const eased=unit(edge/.22),smooth=eased*eased*(3-2*eased)
  const acceleration=(u<.5?1:-1)*(1-smooth)
  const heave=(u===0||u===1)?0:Math.sin(Math.PI*u)*(.42+.58*smooth)
  return {acceleration,heave}
}

export function passage({item,phase,progress,waiting}){
  const end=progress>=.5
  const dwell=Math.min(progress,1-progress)*item.duration/transferSeconds
  const doors=phase==='waiting'?ease((waiting-approachEnd)/(openEnd-approachEnd)):1-ease((dwell-.67)/.33)
  const alight=phase==='waiting'?unit((waiting-openEnd)/(1-openEnd)):1
  const move=distanceFraction(item,progress)
  const passenger=unit(dwell/.94)
  const speed=Math.min(1,Math.sqrt(Math.min(move,1-move)*2*(1-ramp)/ramp))
  const load=(end?-1:1)*4*speed*(1-speed)
  const dynamics=journeyDynamics(move)
  // Boarding is enabled only once the doors have finished travelling.
  const clear=doors===1&&phase!=='waiting'
  // The distance envelope peaks at both endpoints. Gate its use on
  // actual wheel speed so a seated rider settles while the doors operate.
  const lean=load+.28*dynamics.acceleration*ease(speed/.35)
  const paid=phase==='riding'||phase==='arrived'
  return {end,doors,passenger,speed,move,load,clear,alight,lean,paid,...dynamics}
}

// Short platform cues double as the textual alternative to the doorway
// lights. They follow door travel and the fare transaction, even on resume.
export function travelCue(state){
  const {item,phase}=state
  const ferry=item.kind==='ferry'
  const {doors,end,passenger,speed,clear}=passage(state)
  if(phase==='waiting'){
    if(doors===1)return ferry?'跳板已伸出，乘客离船中':'已开门，乘客下车中'
    return doors>0?(ferry?'跳板伸出':'正在开门'):(ferry?'轮渡靠岸':'即将进站')
  }
  if(phase==='boarding')return ferry?'跳板就位':'车门已开'
  if(phase==='arrived')return ferry?'已靠岸':'已到站'
  if(clear)return end?(ferry?'离船中':'下车中'):(ferry?'登船中':'上车中')
  if(passenger<1||doors>0)return ferry?(end?'放下跳板':'收起跳板'):(end?'正在开门':'正在关门')
  if(speed<1){
    if(!end)return ferry?'驶离码头':'驶离车站'
    if(ferry)return '减速靠岸，请往船头'
    // The carriage faces -Z, the bus faces +Z and swaps boarding sides
    // on the return trip. Announce the real opening side in travel order.
    return '减速进站，'+(item.kind==='metro'||item.reverse?'右':'左')+'侧开门'
  }
  return ferry?'航行中':'下一站'
}
