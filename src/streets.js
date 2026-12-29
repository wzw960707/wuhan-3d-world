// Distances are scene units. A counter's point is the vendor's position.
// Approach and exit points are on the pavement, outside the physical model.
export const districts=[
  {id:'hubu',name:'户部巷',area:'武昌',point:[103,62],food:'hotdry',shops:['楚味早点','老街茶馆','汤包馆','桂花糊','巷口小炒','米酒铺'],ink:0x963725},
  {id:'liangdao',name:'粮道街',area:'武昌',point:[122,42],food:'doupi',shops:['糯米鸡','街坊食堂','鱼糊粉','米粑铺','藕汤馆','豆浆铺'],ink:0xb77035},
  {id:'jianghan',name:'江汉路',area:'汉口',point:[-106,-104],food:'soup',shops:['汉口照相馆','江城书局','老洋行','里分咖啡','钟表行','百货商店'],ink:0x286361},
  {id:'jiqing',name:'吉庆街',area:'汉口',point:[-85,-119],food:'duck',shops:['夜市排档','汉味小馆','莲藕汤','街头戏台','小龙虾','凉茶铺'],ink:0xa8292c},
  {id:'zhong',name:'钟家村',area:'汉阳',point:[-128,54],food:'wowo',shops:['知音琴坊','汉阳造','旧物铺','莲花湖茶馆','汽水铺','烧麦铺'],ink:0x824636},
  {id:'optics',name:'光谷步行街',area:'光谷',point:[338,-14],food:'soda',shops:['光影剧场','星河书店','创意集市','光谷咖啡','未来商店','星光影城'],ink:0x155585},
  {id:'eastlake',name:'东湖茶岸',area:'东湖',point:[211,-167],food:'cherry',shops:['磨山茶社','听涛小筑','樱花屋','荷风亭','楚风手作','湖畔邮局'],ink:0x455e4d}
]
const recipes={
  hotdry:['热干面',12,18,0xd9802a,'芝麻酱拌开，撒上葱花和脆萝卜丁。','芝麻香裹着碱水面，趁热拌匀。'],
  doupi:['三鲜豆皮',10,16,0xd48732,'薄蛋皮包住糯米、香菇、肉丁和笋丁。','外皮焦脆，糯米吸足了汤汁。'],
  soup:['糊汤粉',14,20,0x528896,'胡椒鱼汤配细米粉，旁边搁一根油条。','油条浸满鱼汤，胡椒暖到胃里。'],
  duck:['鸭脖',18,14,0x972b25,'香料慢卤，出锅切段，带一点回甜。','先甜后辣，越啃越有味。'],
  wowo:['面窝',4,9,0xd6a44e,'米浆混入黄豆和姜末，小火炸出金圈。','边缘松软，中间又薄又脆。'],
  soda:['二厂汽水',8,12,0x269fc7,'冰桶里刚拿出的橘味汽水。','气泡在舌尖炸开，一口清凉。'],
  cherry:['樱园茶点',9,10,0xd67c89,'一杯清茶，配一块淡粉色的花糕。','茶香清淡，花糕入口即化。']
}
const garnishes={
  hotdry:'加脆萝卜',doupi:'加葱花',soup:'加油条',duck:'加辣椒',wowo:'加芝麻',soda:'加橙片',cherry:'加桂花'
}
export const foodStalls=districts.map(({food:id,name:district,point:[x,z]})=>{
  const [name,price,heal,color,description,taste]=recipes[id]
  return {kind:'food',id,district,name,garnish:garnishes[id],price,heal,color,description,taste,point:[x+3.45,z],approach:[x+.65,z+1.35],yaw:2.05}
})
// Additional breakfast counter at the end of the riverside walk.
foodStalls.push({...foodStalls[0],id:'noodles',district:'江汉路',point:[-102.55,-96],approach:[-105.35,-94.65]})
export const bikeRacks=districts.map(({id,name,point:[x,z]})=>({
  kind:'bike',id:'bike-'+id,name:name+'单车点',point:[x-3.7,z+5.4],approach:[x-1.5,z+5.4],yaw:-Math.PI/2
}))

export const transitNames={bus:'公交',metro:'地铁',ferry:'轮渡'}
export const stops=[]
// A service always has a return platform. Both directions share the track,
// price and running time. The service names and fares are a game timetable.
function service(kind,line,fare,duration,a,b){
  for(const [from,to,reverse] of [[a,b,false],[b,a,true]]){
    const [id,name,point,yaw]=from
    const approach=[point[0]-Math.sin(yaw)*2.45,point[1]-Math.cos(yaw)*2.45]
    stops.push({id,name,kind,line,fare,duration,point,approach,yaw,reverse,
      destinationId:to[0],destinationName:to[1]})
  }
}
const west=-Math.PI/2,east=Math.PI/2
service('bus','521 路',2,15,
  ['bus-hubu','户部巷站',[116,76.9],0],['bus-optics','光谷步行街站',[317,76.9],0])
service('bus','401 路',2,20,
  ['bus-zhong','钟家村站',[-136.9,68],west],['bus-snake','蛇山南站',[128.9,88],east])
service('metro','4 号线',3,11,
  ['metro-jiyuqiao','积玉桥站',[134,42],east],['metro-zhong','钟家村站',[-116,54],east])
service('metro','2 号线',3,10,
  ['metro-hubu','司门口站',[107,48],east],['metro-jianghan','江汉路站',[-106,-121],Math.PI])
service('metro','东湖线',3,11,
  ['metro-optics','光谷广场站',[325,-14],west],['metro-lake','东湖绿道站',[223,-167],east])
service('ferry','江汉航线',1.5,17,
  ['ferry-zhonghua','中华路码头',[49,46],west],['ferry-wuhan','武汉关码头',[-40,-110],east])
export const places=[...foodStalls,...stops,...bikeRacks]
export const byId=new Map(places.map(item=>[item.id,item]))

// Rectangles are shared with paving, navigable decks and the building generator.
export const streets=[]
function pave(x,z,w,d,type='path',height=1.86){streets.push({x,z,w,d,type,height})}
for(const {point:[x,z]} of districts)pave(x,z,11,18,'stone')
pave(96,62,10,4.8)
pave(-89,46,80,4.6)
pave(-51,46,4,4)
pave(103,51,5,23)
pave(105,48,6,4)
pave(118,42,35,5)
pave(77,62,32,5)
pave(69,54,5,21)
pave(59,46,23.36,5,'wood')
pave(103,71,5,11)
pave(115,75,29,5)
pave(128,82,5,17)
pave(-75,-110,72,5)
pave(-42,-110,7.36,5.1,'wood')
pave(-106,-117,5,11)
pave(-106,-96,10,9)
pave(-85,-112,5,5)
pave(-122,54,16,5)
pave(-128,64,5,13)
pave(-132,68,12,5)
pave(332,-14,17,5)
pave(338,-27,5,12)
pave(338,34,5,84)
pave(327,75,27,5)
pave(217,-167,16,5)
pave(211,-177,5.8,8,'stone',1.66)
export const within=(x,z,r,pad=0)=>Math.abs(x-r.x)<=r.w/2+pad&&Math.abs(z-r.z)<=r.d/2+pad
export function onStreet(x,z,pad=0){return streets.find(r=>within(x,z,r,pad))}
export function reserved(x,z,pad=0){
  if(onStreet(x,z,pad)||Math.abs(Math.abs(x)-51)<2+pad&&z>3&&z<46)return true
  if(districts.some(d=>Math.abs(x-d.point[0])<10+pad&&Math.abs(z-d.point[1])<9+pad))return true
  return (x>108-pad&&x<325+pad&&Math.abs(z-80)<3+pad)||
    (x>-145-pad&&x<137+pad&&Math.abs(z-112)<17+pad)||
    (Math.abs(x+140)<4+pad&&z>60-pad&&z<112+pad)||
    (Math.abs(x-132)<4+pad&&z>78-pad&&z<112+pad)
}

// Only build a shop if its whole facade fits beside the lane. This list
// also owns its collision footprint, independently of the visible LOD.
export function shopPlots(district){
  const plots=[]
  for(const side of [-1,1])for(let i=-1;i<=1;i++){
    const x=district.point[0]+side*5.35,z=district.point[1]+i*6
    if(streets.some(r=>Math.abs(x+side*2.25-r.x)<r.w/2+1.94&&Math.abs(z-r.z)<r.d/2+2.93))continue
    const height=district.id==='eastlake'?4.1:
      (district.id==='jianghan'?10.3:district.id==='optics'?8.8:6.42)+.55*(side+i)
    plots.push({x,z,height,side,i})
  }
  return plots
}

// XZ footprints indexed in 12 m cells. Record height as well so a shoulder
// camera can pass over a bench but pulls in before a wall or shop awning.
export function footprints(){
  const cells=new Map()
  const key=(x,z)=>Math.floor(x/12)*1024+Math.floor(z/12)
  function add(x,z,w,d,top){
    const r={x,z,w,d,top}
    for(let i=Math.floor((x-w/2-1)/12);i<=Math.floor((x+w/2+1)/12);i++)
      for(let j=Math.floor((z-d/2-1)/12);j<=Math.floor((z+d/2+1)/12);j++){
        const id=i*1024+j
        if(!cells.has(id))cells.set(id,[])
        cells.get(id).push(r)
      }
  }
  function height(x,z,pad=.3){
    const list=cells.get(key(x,z))
    let h=0
    if(list)for(const r of list)if(within(x,z,r,pad))h=Math.max(h,r.top)
    return h
  }
  for(const [x,z,w,d,h] of [[-75,-92,13.2,23,23],[-69,-23,15,20,14],[-161,-39,45,34,20],
    [89,7,24,20,47],[261,-222,22,22,36],[51,-201,20,20,81],[-95,8,5,5,57]])add(x,z,w,d,h)
  for(const district of districts){
    for(const {x,z,height,side} of shopPlots(district)){
      add(x+side*2.25,z,4.55,5.92,height+1.86)
      add(x-side*.203,z,.471,5.92,4.56)
    }
  }
  for(const item of places){
    const [x,z]=item.point
    const [w,d,h]=item.kind==='food'?[2.22,4,5.12]:item.kind==='bike'?[.82,2.1,3.25]:
      Math.abs(Math.sin(item.yaw))>.5?[1.55,4.6,5.5]:[4.6,1.55,5.5]
    add(x,z,w,d,h)
  }
  return {add,height}
}
