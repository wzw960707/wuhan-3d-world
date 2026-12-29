import {districts,shopPlots,foodStalls} from './streets.js'

const jobs={
  揭笼:['楚味早点','汤包馆','糯米鸡','米粑铺','烧麦铺'],
  掌勺:['巷口小炒','鱼糊粉','夜市排档','汉味小馆','小龙虾'],
  斟茶:['桂花糊','米酒铺','豆浆铺','光谷咖啡','磨山茶社','听涛小筑','荷风亭'],
  翻页:['江城书局','老洋行','樱花屋'],
  调焦:['汉口照相馆','光影剧场','星光影城'],
  校表:['钟表行','汉阳造','旧物铺','未来商店'],
  拨弦:['街头戏台','知音琴坊'],
  盖印:['湖畔邮局','创意集市','百货商店']
}
export const workByShop=new Map(Object.entries(jobs).flatMap(([job,names])=>names.map(name=>[name,job])))

const descriptions={
  揭笼:'掀开竹笼盖，看看刚蒸好的早点。',
  掌勺:'沿锅边转勺，把热腾腾的汤料搅匀。',
  斟茶:'提壶倾注，看茶汤落进杯中。',
  翻页:'捏住页角，沿书脊翻过一页。',
  调焦:'旋转镜头上的调焦环。',
  校表:'拨动指针，校准表盘上的时间。',
  拨弦:'拨片从琴弦上来回扫过。',
  盖印:'对准落款，提起印章再轻轻按下。'
}

// A close-up borrows a viewpoint at the threshold. These are the same
// plots as the street meshes and never participate in proximity purchases.
export const crafts=districts.flatMap(d=>shopPlots(d).map(({x,z,side,i})=>{
  const index=i+1+(side>0?3:0),name=d.shops[index],job=workByShop.get(name)
  // View from the lane. Shift around the food counter at the centre
  // of the east row, keeping the cycle stand and the shop doors clear.
  const lane=x-side*2.62
  const approach=[.22*side,-2.61,2.61].map(dz=>[lane,z+dz]).find(([u,v])=>
    !foodStalls.some(({point:[a,b]})=>Math.abs(a-u)<1.5&&Math.abs(b-v)<2.47))
  const yaw=Math.atan2(x-approach[0],z-approach[1])
  return {approach,yaw,id:'craft-'+d.id+'-'+index,kind:'craft',district:d.name,name,job,
    detail:descriptions[job],point:[x,z],side}
}))

export function frameCraft({point:[x,z],side},eye,target){
  eye.set(x-side*.57,3.558,z+side*.24)
  target.set(x+side*.84,3.216,z+side*.326)
}

// A complete stroke, including the return. The slider and each shop's
// own clock use the same phase, so releasing a pause never snaps a tool.
export function craftCycle(index,now){
  return (now*(1.32+.087*(index%5))+index*2.41)/(2*Math.PI)+.25
}

export function craftPlayer(){
  let current=null,offset=0,held=null
  function read(shop,now){
    if(current!==shop){
      current=shop
      offset=0
      held=null
    }
    if(!shop)return null
    const turns=craftCycle(crafts.indexOf(shop),now)+offset
    return {position:held??(turns-Math.floor(turns)),manual:held!==null}
  }
  return {read,seek(shop,now,value){
    if(!shop)return
    read(shop,now)
    if(value===null&&held!==null){
      offset=held-craftCycle(crafts.indexOf(shop),now)
      held=null
    }else if(Number.isFinite(value))held=Math.min(1,Math.max(0,value))
  }}
}
