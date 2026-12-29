import * as T from 'three'
import {V,clamp,movingGroup,mainViewOnly} from './build.js'
import {passengerFlow,transferSeconds} from './passage.js'
import {passenger,sampleTransfer,footfalls} from './passenger.js'
import {gangway,landing,plankShoe} from './gangway.js'

const {pier,deck,lip}=gangway
const paths={
  // Separate the waiting rider from the exit stream. Bus X is mirrored
  // for the opposite curb. Keep both shoes inside the extended step.
  bus:{
    out:[[.76,.4155,-.296],[1.49,.4155,-.296],[1.98,.32,-.91],[2.04,.32,-1.46]],
    in:[[2.13,.32,.968],[1.645,.32,-.235],[1.06,.4155,-.335],[.34,.4155,-.369],[.111,.4155,-.72]],
    wait:[[2.03,.32,1.95],[2.03,.32,.98]],
    behind:[.014,.4155,-.296],clear:[2.04,.32,-2.27],spacing:.79
  },
  metro:{
    out:[[1.25,0,-.62],[1.97,0,-.62],[2.33,0,-.99],[2.34,0,-1.73]],
    in:[[2.33,0,1.39],[2.16,0,.84],[1.31,0,.79],[.61,0,.98],[.55,0,1.78]],
    wait:[[2.35,0,-3.66],[2.35,0,-1.44]],
    behind:[.46,0,-.62],clear:[2.34,0,-2.54],spacing:-.82
  },
  ferry:{
    out:[[-.405,deck,-4.16],[-.405,deck,-lip],[-.405,pier,-landing],[-.57,pier,-7.09],[-1.18,pier,-7.11]],
    in:[[-.26,pier,-7.63],[-.405,pier,-landing],[-.405,deck,-lip],[-.405,deck,-4.04],[-1.62,deck,-3.73]],
    wait:[[-.42,pier,9.52],[-.42,pier,7.48]],
    behind:[-.405,deck,-3.414],clear:[-1.18,pier,-7.99],spacing:.81
  }
}

// A short acceleration and deceleration keep a nearly constant walking
// speed on the ramp. Arc length drives the stride as well as translation.
function walk(actor,path,t,side,offset,surface,yaw){
  const u=clamp(t,0,1),r=.1
  const start=x=>x*x/(2*r*(1-r))
  const p=u<r?start(u):u>1-r?1-start(1-u):(u-r/2)/(1-r)
  const a=sampleTransfer(path,.89*p,false,yaw)
  actor.pose(side*a.x,a.y,a.z+offset,side*a.yaw,0,a.stride,null,surface,null,null,
    footfalls(path,a,false,yaw,side,offset))
}

// The departing passenger and the receiving queue belong to the station.
// Only the passenger who boards remains in vehicle space while in motion.
// Metro platforms move past a fixed carriage, outdoor stops stay in world space.
export function platformFlow(vehicle,platform,lit,kind,surface){
  const indoor=kind==='metro',ferry=kind==='ferry'
  const fixed=movingGroup(new T.Group())
  fixed.name='站台 · 客流'
  platform.add(fixed)
  const out=passenger(fixed,lit,0x6a5269)
  const following=passenger(fixed,lit,0x396282)
  const queue=[0x317577,0x913d32,0x466043].map((coat,i)=>passenger(fixed,lit,coat,false,i===1?'pack':null))
  const aboard=passenger(vehicle,lit,0xc38637,false,'pack')
  out.root.name='站台 · 下客'
  following.root.name='站台 · 后续下客'
  queue.forEach(({root},i)=>root.name=i?'站台 · 队尾 '+i:'站台 · 候乘')
  aboard.root.name='同行 · 上客'
  if(!indoor){mainViewOnly(fixed);mainViewOnly(aboard.root)}
  const path=paths[kind],floor=ferry?plankShoe:surface
  // The second rider starts one stride farther inside. The lead rider
  // clears the same extra distance past the turn, leaving the ramp free.
  const leading=[...path.out,path.clear],trailing=[path.behind,...path.out]
  const wait=queue.map((_,i)=>path.wait.map(([x,y,z])=>[x,y,z+i*path.spacing]))
  const axis=V(0,1,0)
  return {fixed,update(state,motion,approach,stop){
    const {end,alight,lean}=motion
    const flow=state.flow??passengerFlow(state.item)
    const busy=flow.leaving>1
    const side=kind==='bus'&&state.item.reverse?-1:1
    const seconds=state.progress*state.item.duration
    if(!indoor){
      fixed.position.copy(stop.position)
      fixed.quaternion.setFromAxisAngle(axis,Math.atan2(stop.forward.x,stop.forward.z))
    }
    fixed.visible=indoor||vehicle.position.distanceToSquared(fixed.position)<28**2
    out.root.visible=!end
    following.root.visible=!end&&busy
    queue.forEach(({root},i)=>root.visible=end&&i<flow.queue)
    if(fixed.visible){
      if(end){
        const left=state.item.duration-seconds
        // Join from the back, each person moving only after the one in
        // front. All feet are at rest by the time the player steps off.
        for(let i=0;i<flow.queue;i++){
          const t=(transferSeconds-left-i*.18)/(transferSeconds-i*.18)
          walk(queue[i],wait[i],t,side,0,floor,ferry?Math.PI:-Math.PI/2)
        }
      }else{
        // Before the vehicle reaches its stop, the exiting passenger
        // travels with it. Then their feet stay planted on the platform.
        const yaw=ferry?-Math.PI/2:Math.PI
        walk(out,busy?leading:path.out,alight,side,-approach,floor,yaw)
        if(busy)walk(following,trailing,alight,side,-approach,floor,yaw)
      }
    }
    // The companion follows the player through the door. The wide gangway
    // has room for two lanes and is crossed in parallel on the port side.
    aboard.root.visible=flow.boarding>1
    const t=ferry?seconds/1.76:indoor?(seconds-.45)/1.24:(seconds-.55)/1.255
    walk(aboard,path.in,t,side,approach,floor,ferry?Math.PI:kind==='bus'?Math.PI:0)
    aboard.sway((indoor?.078:ferry?-.048:-.081)*lean,ferry?vehicle.rotation.z*.82:0)
  }}
}
