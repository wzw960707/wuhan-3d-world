import * as T from 'three'
import { initialView,locations } from './data.js'
import { clamp, mix } from './build.js'
import {crossing} from './suspension.js'

// Each shot has its own rail, aim curve, and lens pull. Cuts take the viewer
// between districts without a camera path intersecting the intervening city.
function shot(id,seconds,fovs,eyes,aims,bank=0){
  const curve=points=>new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)))
  return {place:locations.find(l=>l.id===id),seconds,fovs,eye:curve(eyes),aim:curve(aims),bank}
}
export const shots=[
  shot('crane',13,[47,46],
    [initialView.eye,[122,36,61],[111,33,62],[97,32,63]],
    [initialView.focus,[81,27,13],[85,28,10],[91,29,7]]),
  shot('parrot',12,[49,53],
    [[105,48,174],[72,34,152],[40,22,136],[9,14,126]],
    [[3,12,111],[6,15,111],[6,15,109],[-16,13,110]],-.018),
  shot('parrot',10,[64,56],
    [[87,15,112],[42,14,112],[0,13,112],[-48,15,112]],
    [[14,18,112],[-27,17,112],[-69,16,112],[-120,17,112]]),
  shot('bridge',12,[52,45],
    [[-57,16,1],[-23,13,.4],[12,15,-.2],[43,21,-1]],
    [[46,13,0],[63,15,0],[85,22,6],[89,28,7]],.012),
  shot('hills',9,[46,43],
    [[-19,48,61],[-25,49,22],[-29,45,-13]],
    [[-90,26,6],[-94,30,8],[-95,32,9]],.017),
  shot('theatre',8,[47,48],
    [[-146,32,29],[-136,26,14],[-121,24,1]],
    [[-161,10,-39],[-162,9,-39],[-162,11,-39]]),
  shot('qingchuan',8,[47,47],
    [[-38,19,-3],[-37,13,-23],[-44,10,-41]],
    [[-67,8,-23],[-69,7,-23],[-69,7,-24]]),
  shot('confluence',9,[54,49],
    [[28,105,14],[35,83,-33],[32,61,-69]],
    [[-61,1,-61],[-68,2,-60],[-71,4,-63]],-.018),
  shot('customs',8,[44,43],
    [[-32,13,-68],[-38,16,-87],[-32,20,-107]],
    [[-73,11,-95],[-75,12,-92],[-74,13,-91]]),
  shot('bund',10,[53,49],
    [[-28,8,-97],[-31,11,-143],[-28,19,-195]],
    [[-53,8,-171],[-57,14,-202],[-64,21,-240]]),
  shot('finance',8,[47,44],
    [[-12,45,-222],[-6,58,-182],[2,63,-129]],
    [[-107,30,-175],[-110,33,-169],[-109,29,-176]],.012),
  shot('skyline',10,[53,50],
    [[-33,34,-130],[-42,49,-181],[-44,67,-234]],
    [[54,39,-202],[52,41,-202],[51,46,-201]],-.018),
  shot('lake',11,[48,44],
    [[222,13,-297],[233,19,-274],[259,26,-269],[287,32,-275]],
    [[258,14,-222],[260,17,-222],[261,20,-222],[258,18,-220]]),
  shot('sakura',8,[49,51],
    [[280,16,-155],[287,12,-173],[281,10,-195]],
    [[310,4,-173],[307,4,-175],[305,5,-173]]),
  shot('optics',10,[51,49],
    [[377,11,-20],[367,18,-5],[338,26,3],[313,30,-5]],
    [[338,11,-42],[338,11,-42],[338,10,-42],[338,11,-42]],.025),
  shot('bridge',12,[51,46],
    [[-29,59,239],[7,77,213],[59,94,179]],
    [[11,11,16],[8,12,0],[0,12,-41]])
]
export const duration=shots.reduce((sum,shot)=>sum+shot.seconds,0)
export const startOf=index=>shots.slice(0,index).reduce((sum,shot)=>sum+shot.seconds,0)

// On a continuous rail the next shadow map can cover both the present
// subject and the next stretch of the move. Never put the subject more
// than 11 m off centre in the existing 208 m wide map, even at a bend.
export function shadowLead(index,aim,out){
  const end=shots[index].aim.getPointAt(1,out)
  return end.sub(aim).clampLength(0,11).add(aim)
}
// The low pass looks west through three portals. Keep the nearest tower
// sharp until it fills the frame, then pull to the next span before the
// camera crosses it. Interpolate optical power, not linear distance.
const portals=crossing.pylons.map(x=>crossing.x+x).reverse()
function bridgeFocus(eye,aim,distance,far){
  const along=(aim.x-eye.x)/distance,across=(aim.z-eye.z)/distance
  let power=1/far
  for(let i=portals.length-1;i>=0;i--){
    const dx=portals[i]-eye.x
    if(dx>=-10)continue
    const depth=dx*along+(crossing.z-eye.z)*across
    power=mix(power,1/depth,T.MathUtils.smootherstep(-dx,10,27))
  }
  return 1/power
}
export function sampleFilm(time,eye,aim){
  let index=0,elapsed=clamp(time,0,duration)
  while(index<shots.length-1&&elapsed>=shots[index].seconds)elapsed-=shots[index++].seconds
  const {seconds,fovs,eye:rail,aim:subject,bank}=shots[index]
  const p=elapsed/seconds,t=p-.36*Math.sin(2*Math.PI*p)/(2*Math.PI)
  rail.getPointAt(t,eye);subject.getPointAt(t,aim)
  // Let the focus breathe around the subject distance. The motion is small
  // enough to keep skyline details sharp, while a foreground pass can settle
  // before the next cut instead of looking uniformly flat.
  const subjectDistance=eye.distanceTo(aim)
  const natural=subjectDistance*(.965+.035*Math.sin(Math.PI*t))
  const focus=index===2?bridgeFocus(eye,aim,subjectDistance,natural):natural
  return {index,progress:p,fov:mix(...fovs,t),roll:bank*Math.sin(t*Math.PI),focus}
}
