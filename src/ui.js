import {announcement} from './ride-view.js'
import {canStir} from './breakfast.js'
import {sampleRoute} from './transit.js'
import {biteStage} from './cuisine.js'
import {crafts} from './crafts.js'
import {walkLength} from './walk.js'
import {passage} from './passage.js'
import { shots,duration,startOf } from './cinema.js'
import {trails} from './routes.js'
import {places,stops,byId,transitNames,districts} from './streets.js'
import { Bus,TrainFront,Ship,Utensils,Bike,ShoppingBag,Compass,Clapperboard, StepBack, StepForward, SwitchCamera, Waves, Mountain, Trees, RailSymbol, Footprints, SlidersHorizontal, Aperture, Sun, Sunset, Moon, RefreshCw, CloudFog, Flower2, Orbit, MapPinned, MapPin, Navigation, Plus, Minus, LocateFixed, Maximize, Minimize, Map as MapIcon, ChevronRight, ChevronLeft, ChevronUp, X, CircleHelp, Mouse, ArrowUpRight, Pause, Play, Eye, EyeOff, Layers3, Keyboard } from 'lucide'
import { locations, timePresets, weatherPresets } from './data.js'
import { bank, lake, han } from './ground.js'

const icons={ Bus,TrainFront,Ship,Utensils,Bike,ShoppingBag,Compass,Clapperboard,StepBack,StepForward,SwitchCamera,Waves,Mountain,Trees,RailSymbol,Footprints,SlidersHorizontal,Aperture,Sun,Sunset,Moon,RefreshCw,CloudFog,Flower2,Orbit,MapPinned,MapPin,Navigation,Plus,Minus,LocateFixed,Maximize,Minimize,Map:MapIcon,ChevronRight,ChevronLeft,ChevronUp,X,CircleHelp,Mouse,ArrowUpRight,Pause,Play,Eye,EyeOff,Layers3,Keyboard }
const tickIcon='<path d="M4 13l6 6 10-13"/>'
function svg(name,size=18){
  const parts=(icons[name]||[]).map(([tag,props])=>'<'+tag+' '+Object.entries(props).map(([key,v])=>key+'="'+v+'"').join(' ')+'/>').join('') || tickIcon
  return '<svg aria-hidden="true" viewBox="0 0 24 24" width="'+size+'" height="'+size+'" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+parts+'</svg>'
}
const button=(key,label,glyph)=>'<button type="button" class="tool" data-action="'+key+'" aria-label="'+label+'" title="'+label+'">'+svg(glyph,17)+'</button>'
const opts=(group,data,selected)=>Object.entries(data).map(([id,opt])=>'<button type="button" aria-pressed="'+(id===selected)+'" data-'+group+'="'+id+'">'+svg(opt.icon,15)+'<span>'+opt.name+'</span></button>').join('')
const modes={
  cinema:{name:'电影巡游',icon:'Clapperboard'},explore:{name:'自由探索',icon:'Footprints'},
  tour:{name:'地标导览',icon:'MapPinned'},orbit:{name:'全景',icon:'Orbit'},roam:{name:'飞行',icon:'Navigation'}
}
const stamp=value=>[Math.floor(value/60),Math.floor(value%60)].map(x=>String(x).padStart(2,'0')).join(':')

function overview(){
  // +X trends to the southeast so the main bridge is aligned with its mapped bearing.
  const project=(x,z)=>[x*.213-z*.096+66,x*.096+z*.213+81]
  const fmt=p=>p.map(x=>x.toFixed(1)).join(',')
  const poly=(ps,closed=false)=>'M'+ps.map(([x,z])=>fmt(project(x,z))).join('L')+(closed?'Z':'')
  const zs=Array.from({length:72},(_,i)=>-640+i*15)
  const river=poly([...zs.map(z=>[bank(z,-1),z]),...zs.reverse().map(z=>[bank(z,1),z])],true)
  const branch=poly(Array.from({length:23},(_,i)=>[-496+i*20,han(-496+i*20)]))
  const links=poly([[-97,0],[90,0]])+poly([[-69,112],[94,112]])
  const services=stops.filter(s=>!s.reverse).map(stop=>{
    const path=Array.from({length:65},(_,i)=>{
      const {position}=sampleRoute(stop,i/64)
      return [position.x,position.z]
    })
    return '<path class="route-'+stop.kind+'" data-service="'+stop.line+'" d="'+poly(path)+'"/>'
  }).join('')
  const dots=locations.map(l=>{
    const [x,y]=project(l.anchor[0],l.anchor[2]);return '<circle cx="'+x+'" cy="'+y+'" r="3" class="map-dot" data-select="'+l.id+'"><title>'+l.name+'</title></circle>'
  }).join('')
  const html='<svg viewBox="0 0 210 145" aria-label="武汉三镇概览地图" class="map-svg"><defs><pattern id="grid" width="13" height="13" patternUnits="userSpaceOnUse"><path d="M13 0H0V13" fill="none" stroke="#537385" opacity=".22" stroke-width=".65"/></pattern></defs><rect width="210" height="145" fill="#182d3e"/><rect width="210" height="145" fill="url(#grid)"/><path class="map-han" d="'+branch+'"/><path class="map-water" d="'+river+'"/><path class="map-water" d="'+poly(lake.map(p=>[p.x,p.y]),true)+'"/><path class="map-bridge" d="'+links+'"/><text x="35" y="29">汉口</text><text x="23" y="106">汉阳</text><text x="152" y="123">武昌</text><text x="163" y="69" class="map-lake">东湖</text>'+dots+'<g class="services">'+services+'<path id="map-walk"/><circle id="map-destination" r="3.3" hidden/></g><g id="map-camera"><circle r="8" opacity=".22" fill="#ffd69b"/><path d="M0-6 4.1 4 0 2.4-4.1 4Z" fill="#ffd69b" stroke="#243141" stroke-width=".65"/></g><path d="M195 27V14m-3 5 3-5 3 5" fill="none" stroke="#a8bbca" stroke-width=".85"/><text x="192" y="10" class="map-north">N</text></svg>'
  return {html,project,poly}
}
export function renderUI(root){
  const map=overview()
  const logo=import.meta.env.BASE_URL+'wuhan.svg'
  const num=i=>String(i+1).padStart(2,'0')
  const glyph={bus:'Bus',metro:'TrainFront',ferry:'Ship',food:'Utensils',bike:'Bike',craft:'Eye'}
  const locationButtons=locations.map((l,i)=>'<button type="button" class="stop" data-select="'+l.id+'" aria-pressed="'+(i===0)+'"><span class="stop-num">'+num(i)+'</span><span>'+l.name+'</span></button>').join('')
  root.innerHTML=`
    <section class="stage" id="stage" data-mode="cinema" aria-label="武汉三维城市地图">
      <div class="shade" aria-hidden="true"></div>
      <div class="pins" id="pins"></div>
      <div class="stage-status" id="loading" role="status"><span class="spinner"></span>正在加载武汉地景</div>
      <div class="stage-status failure" id="failure" role="alert" hidden></div>
      <div class="crosshair" aria-hidden="true"></div>
    </section>
    <header class="top">
      <div class="brand"><div class="mark"><img src="${logo}" alt=""/></div><div><h1>烟火武汉 <b>3D</b></h1><span>WUHAN  /  FREE  CITY  LIFE</span></div></div>
      <nav class="mode-nav glass" aria-label="视角模式">${opts('mode',modes,'cinema')}</nav>
      <button type="button" class="status glass settings-toggle" aria-expanded="false" aria-controls="setting-body" aria-label="环境与画面设置"><span id="weather-icon">${svg('Sunset',19)}</span><strong id="clock">17:30</strong><i></i><span id="weather">晴朗</span>${svg('SlidersHorizontal',16)}</button>
    </header>
    <section class="cinema-hud" aria-label="电影巡游">
      <div class="shot-heading">
        <div class="shot-kicker"><span id="scene-id">01</span><i></i><span id="scene-place">武昌 · 蛇山</span></div>
        <h2 id="scene-title" aria-live="polite">黄鹤楼</h2>
      </div>
      <div class="transport">
        <button class="watch" type="button" data-action="watch">${svg('Play',18)}<span>播放巡游</span></button>
        ${button('prev-shot','上一镜','StepBack')}${button('next-shot','下一镜','StepForward')}
        <span class="counter"><b id="timecode">00:00</b> <i>/</i> ${stamp(duration)}</span>
        <div class="cinema-actions">
          <button type="button" data-action="place">${svg('MapPin',16)}<span>探索地标</span></button>
          ${button('clean','隐藏界面 (H)','EyeOff')}${button('fullscreen','全屏','Maximize')}${button('help','操作指南','CircleHelp')}
        </div>
      </div>
      <div class="timeline">
        ${shots.map((shot,i)=>'<button type="button" data-shot="'+i+'" style="flex-grow:'+shot.seconds+'" aria-label="第'+(i+1)+'镜 '+shot.place.name+'" title="'+num(i)+' · '+shot.place.name+'"><i></i></button>').join('')}
      </div>
    </section>
    <button type="button" class="restore glass" data-action="clean" aria-label="显示界面">${svg('Eye',18)}</button>
    <div class="trail-hud">
      <div class="trail-district">${svg('MapPin',15)}<span id="area">武汉三镇</span><i></i><span id="route-no">${String(Object.keys(trails).indexOf('city')+1).padStart(2,'0')} / ${String(Object.keys(trails).length).padStart(2,'0')}</span></div>
      <h2 id="route-title" aria-live="polite">全城生活漫步</h2>
      <nav class="trails glass" aria-label="探索路线">${opts('trail',trails,'city')}</nav>
    </div>
    <section class="life-hud glass" aria-label="武汉生活状态">
      <div class="life-stats">
        <strong id="life-zone">户部巷</strong>
        <span id="life-wallet">¥100</span>
        <button data-action="screen" title="近看报站屏（N）" aria-pressed="false" hidden>看报站</button>
        <button data-action="sign" title="近看巷口路牌（L）" hidden>看路牌</button>
        <button data-action="next-sign" title="路牌翻页（R）" hidden>找手艺</button>
        <button data-action="pour" title="免费添茶（R）" hidden>添茶</button>
        <button data-action="brush" title="免费刷卤（R）" hidden>刷卤</button>
        <button data-action="dip" title="用油条蘸鱼汤（R）" hidden>蘸汤</button>
        <button data-action="stir" title="拌开芝麻酱（R）" hidden>拌面</button>
        <button data-action="dish-view" aria-pressed="false" title="近看餐点（V）" hidden>${svg('Aperture',16)}<span>近看</span></button>
        <button id="life-bag" data-action="bag" aria-label="打开美食背包">${svg('ShoppingBag',16)}<span id="bag-count">0</span></button>
      </div>
      <div class="life-vitals"><span>体力 <b id="life-stamina">76</b></span><span>心情 <b id="life-mood">72</b></span><span id="life-bike" hidden>骑行中</span></div>
      <p id="life-prompt"></p>
      <div class="craft-controls" hidden>
        <label for="craft-stroke">动作</label>
        <input id="craft-stroke" type="range" min="0" max="100" value="0" step="1">
        <button data-action="craft-play" type="button">定格</button>
      </div>
      <progress id="ride-progress" max="1" value="0" hidden aria-label="行程进度"></progress>
      <div id="connections" class="exit-walks" role="group" aria-label="离站后步行前往" hidden></div>
      <div class="life-actions">
        <button class="guide-open" data-action="guide">${svg('Compass',16)}街区指南</button>
        <button data-action="cancel" hidden>取消</button>
        <button data-action="turn-sign" title="转到路牌另一面（V）" aria-pressed="false" hidden>看沙盘</button>
        <button class="garnish" data-action="garnish" aria-pressed="false" title="免费加料（G）" hidden><span></span></button>
        <button data-action="plan" aria-expanded="false" aria-controls="connections" hidden>到站步行</button>
        <button class="ride-camera" data-action="ride-view" aria-pressed="false" hidden>${svg('SwitchCamera',17)}<span>乘客视角</span></button>
        <button class="life-interact" data-action="interact"><kbd>E</kbd><span>互动</span></button>
      </div>
    </section>
    <div id="life-toast" role="status" aria-live="polite" hidden></div>
    <dialog class="guide glass" id="guide" aria-label="街区指南">
      <form method="dialog"><button type="submit" class="tool" aria-label="关闭街区指南">${svg('X',19)}</button></form>
      <h2>街区指南</h2>
      <div class="guide-tabs">
        <button data-tab="nearby">${svg('Footprints',16)}<span>步行前往</span></button>
        <button data-tab="districts">${svg('Map',16)}切换街区</button>
        <button data-tab="crafts">${svg('Eye',16)}街边手艺</button>
        <button data-tab="bag">${svg('ShoppingBag',16)}美食背包</button>
      </div>
      <p id="guide-intro"></p>
      <div id="guide-list"></div>
      <p class="guide-note">艺术化城市 · 路线、时间与价格均为游戏模拟</p>
    </dialog>
    <div class="instructions"><span><kbd>WASD</kbd> 移动</span><span><kbd>Shift</kbd> 奔跑</span><span><kbd>M</kbd> 指南</span></div>
    <div class="tools" aria-label="地图工具">
      <div class="glass toolgroup">${button('swap','切换肩位 (V)','SwitchCamera')}${button('zoom-in','放大','Plus')}${button('zoom-out','缩小','Minus')}${button('reset','返回全景','LocateFixed')}</div>
      <div class="glass toolgroup">${button('labels','隐藏地标标签','Eye')}${button('fullscreen','全屏','Maximize')}${button('help','操作指南','CircleHelp')}</div>
    </div>
    <section class="settings glass" id="setting-body" aria-label="环境与画面设置" hidden>
      <div class="setting-body">
        <section><h2>时间</h2><div class="options" role="group" aria-label="时间预设">${opts('time',timePresets,'dusk')}</div></section>
        <section><h2>天气</h2><div class="options" role="group" aria-label="天气预设">${opts('weather',weatherPresets,'clear')}</div></section>
        <section><h2>画面</h2><div class="options">${['dof','rays','bloom'].map((fx,i)=>'<button aria-pressed="true" data-effect="'+fx+'">'+svg(['Aperture','Sun','Layers3'][i],15)+['景深','光束','辉光'][i]+'</button>').join('')}</div></section>
      </div>
    </section>
    <div class="roam-controls" hidden>
      <div class="walk-grid glass" aria-label="触屏漫游方向">
        <button data-walk="KeyW" aria-label="向前">↑</button><button data-walk="KeyA" aria-label="向左">←</button><button data-walk="KeyS" aria-label="向后">↓</button><button data-walk="KeyD" aria-label="向右">→</button>
      </div>
      <div class="walk-action glass"><button data-walk="ShiftLeft">奔跑</button><button data-walk="Space">滑行</button></div>
      <div class="walk-height glass"><button data-walk="KeyE" aria-label="升高">${svg('Plus',19)}</button><button data-walk="KeyQ" aria-label="降低">${svg('Minus',19)}</button></div>
    </div>
    <section class="overview glass" aria-label="小地图">
      <button class="overview-title" type="button" aria-expanded="true" aria-controls="minimap"><span>${svg('Map',15)} 地图概览</span>${svg('ChevronUp',14)}</button>
      <div id="minimap">${map.html}</div>
    </section>
    <aside class="landmark glass" aria-labelledby="landmark-title">
      <div class="landmark-kicker"><span>${svg('MapPin',14)} 地标指南</span><span id="landmark-count">01 / ${num(locations.length-1)}</span></div>
      <div class="landmark-copy" aria-live="polite"><div class="district" id="district"></div><h2 id="landmark-title"></h2><p id="landmark-intro"></p></div>
      <div class="landmark-actions"><button type="button" class="visit" data-action="visit">前往地标 ${svg('ArrowUpRight',17)}</button><button class="tour-play" type="button" data-action="play" aria-label="自动导览" title="自动导览">${svg('Play',17)}</button><button class="landmark-page" type="button" data-action="previous" aria-label="上一地标">${svg('ChevronLeft',17)}</button><button class="landmark-page" type="button" data-action="next" aria-label="下一地标">${svg('ChevronRight',17)}</button></div>
    </aside>
    <footer class="bottom">
      <nav class="stops glass" aria-label="地标列表">${locationButtons}</nav>
      <div class="footer-note"><span id="control-hint">${svg('Mouse',13)} 拖拽旋转 · 滚轮缩放</span><span>武汉三维地景 · 示意比例</span></div>
    </footer>
    <dialog id="help" class="glass help">
      <form method="dialog"><button type="submit" class="tool" aria-label="关闭操作指南">${svg('X',19)}</button></form>
      <h2>操作指南</h2>
      <dl><dt>电影巡游</dt><dd>点击播放巡游，跟随 16 个镜头穿过三镇和双桥。空格暂停，左右键切换镜头。点击进度条选镜，按 H 隐藏或恢复界面。</dd><dt>第三人称探索</dt><dd>选择全城生活漫步，拖动环视，滚轮调整跟随距离。<kbd>WASD</kbd> 或方向键自由穿行，按住 <kbd>Shift</kbd> 奔跑。靠近摊位、公交、地铁、轮渡或共享单车按 <kbd>E</kbd> 互动。<kbd>V</kbd> 切换肩位，触屏可用方向和互动按钮。按 M 打开街区指南，选「步行前往」自动寻路，方向键或 Esc 停止。在巷内按 L 看路牌，按 R 翻页找手艺，按 V 看背面沙盘。亮窗对应当前页店铺，左右以面向路牌为准。点左右两块牌或按 1、2 就能出发。在「街边手艺」里可近看店员操作，拖动滑条分解动作，按 E 看下一家，Esc 返回原位。点单时按 V 近看餐点，拖动或按方向键环视，Home 回正。按 G 可免费加料，再按一次取消。按 R 拌热干面，点糊汤粉时按 R 用油条蘸汤，在东湖茶岸按 R 添茶，在吉庆街按 R 刷卤。付款后可马上吃或打包，按 B 打开背包。骑行时 W/S 前进或后退，A/D 转向，Shift 加速，空格刹车。候车后再次按 E 付费上车，到站按 E 下车，也可直接选择步行去摊位或换乘点。绿灯亮起后按 V 近看验票灯箱，按 E 确认后跟看扶杆动作。登乘前或途中按 N 看报站屏。点屏下方的地点或按 1、2 预选到站步行，再选一次取消。确认离站才会出发。按 V 切换乘客视角，拖动或按方向键环视，Home 回正。离开自由探索会暂停行程。</dd><dt>轨道视角</dt><dd>拖拽旋转，滚轮缩放，右键拖拽平移。触屏可用双指缩放和平移。</dd>
      <dt>飞行漫游</dt><dd>拖拽改变方向。<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 移动，<kbd>Q</kbd><kbd>E</kbd> 降低或升高，按住 <kbd>Shift</kbd> 加速。触屏可使用方向键。</dd>
      <dt>地标导览</dt><dd>点击场景标签、地图圆点或底部地标即可飞往。点击播放可自动游览，每处停留约 9 秒。</dd>
      <dt>环境切换</dt><dd>可设定白昼、黄昏与夜晚，也可循环播放。天气支持晴朗、薄雾与樱花飘落。</dd></dl>
    </dialog>`
  const get=id=>document.getElementById(id)
  const stage=get('stage'),help=get('help'),pinNodes=new Map()
  const clock=get('clock'),mapCamera=get('map-camera'),guide=get('guide')
  const lifeHUD=root.querySelector('.life-hud')
  const lifeButton=lifeHUD.querySelector('[data-action=interact]')
  const guideButton=lifeHUD.querySelector('[data-action=guide]')
  const cancelButton=lifeHUD.querySelector('[data-action=cancel]')
  const stroke=get('craft-stroke'),freeze=root.querySelector('[data-action=craft-play]')
  stroke.addEventListener('input',()=>world?.stroke(stroke.valueAsNumber/100))
  const setText=(node,text)=>{if(node.textContent!==String(text))node.textContent=text}
  const show=(node,visible)=>{if(node.hidden===!!visible)node.hidden=!visible}
  const setTitle=(id,value)=>setText(get(id),value)
  function trail(id){
    sync('trail',id)
    setTitle('area',trails[id].area)
    setTitle('route-title',trails[id].name)
    setTitle('route-no',num(Object.keys(trails).indexOf(id))+' / '+num(Object.keys(trails).length-1))
  }
  function fillGuide(tab){
    const {position,bag,bike}=world.lifeState()
    sync('tab',tab)
    const list=get('guide-list')
    const hints={crafts:'从店门口近看手艺。按 E 看下一家，Esc 返回原位。',nearby:'选择附近地点自动'+(bike?'骑行':'步行')+'，按方向键或 Esc 可停下。',districts:'选择街区直接切换起点，保留零钱与背包。',bag:'选择一份小吃，恢复体力与心情。'}
    setTitle('guide-intro',hints[tab])
    const row=(key,id,icon,name,detail,label)=>'<button data-'+key+'="'+id+'">'+svg(icon,19)+'<span><b>'+name+'</b><small>'+detail+'</small></span><em>'+label+'</em>'+svg('ChevronRight',15)+'</button>'
    if(tab==='nearby'){
      const close=crafts.filter(c=>Math.hypot(position.x-c.approach[0],position.z-c.approach[1])<17)
      const entries=places.concat(close).map(item=>({item,d:Math.hypot(position.x-item.approach[0],position.z-item.approach[1])}))
        .filter(({item,d})=>d<146&&(item.point[0]*position.x>=0||Math.abs(position.x)<54&&position.z>0))
        .sort((a,b)=>a.d-b.d)
      list.innerHTML=entries.map(({item,d})=>{
        const detail=item.kind==='craft'?item.district+' · '+item.job:item.kind==='food'?item.district+' · ¥'+item.price:item.kind==='bike'?'免费借还':item.line+' → '+item.destinationName+' · ¥'+item.fare
        return row('walkto',item.id,item.kind==='craft'?'Eye':glyph[item.kind],(transitNames[item.kind]||'')+' '+item.name,detail,Math.round(d)+' m')
      }).join('')||'<p>这里离街区较远，可切换街区后继续探索。</p>'
    }else if(tab==='crafts'){
      list.innerHTML=crafts.map(c=>row('craft',c.id,'Eye',c.name,c.district+' · '+c.job,'近看')).join('')
    }else if(tab==='districts'){
      list.innerHTML=districts.map(d=>row('district',d.food,'MapPin',d.name,d.area+' · '+byId.get(d.food).name,'前往')).join('')
    }else{
      list.innerHTML=bag.map(({id,key,count,name})=>row('eat',key,'Utensils',name+' × '+count,'体力 +'+byId.get(id).heal+' · 心情 +8',id==='soda'?'喝一瓶':'吃一份')).join('')||'<p>背包还是空的。去附近的摊位打包一份吧。</p>'
    }
    list.scrollTop=0
  }
  function openGuide(tab){
    if(!world||world.lifeState().phase!=='walk')return
    world.pause(true);fillGuide(tab);guide.showModal()
  }
  function life(state){
    const {phase,item,bag,destination,position}=state
    const walking=phase==='walk',guideOn=!!destination
    if(lifeHUD.dataset.phase!==phase){
      lifeHUD.dataset.phase=phase
      get('life-bag').disabled=!walking
      root.querySelectorAll('[data-trail]').forEach(b=>b.disabled=!walking)
      for(const path of root.querySelectorAll('[data-service]'))path.classList.toggle('aboard',state.traveling&&path.dataset.service===item.line)
    }
    show(lifeHUD.querySelector('[data-action=sign]'),!!state.sign&&!guideOn)
    const plan=lifeHUD.querySelector('[data-action=plan]')
    show(plan,phase==='riding')
    const exits=get('connections')
    const expanded=!!state.planning
    const planned=state.connection
    const nextSign=lifeHUD.querySelector('[data-action=next-sign]')
    const turnSign=lifeHUD.querySelector('[data-action=turn-sign]')
    show(turnSign,phase==='sign')
    show(nextSign,phase==='sign')
    if(phase==='sign'){
      turnSign.setAttribute('aria-pressed',String(state.reverseSign))
      setText(turnSign,state.reverseSign?'看走马灯':'看沙盘')
      const last=state.signPage===item.pages.length-1
      setText(nextSign,last?'站点与小吃':state.signPage?'下一页':'找手艺')
    }
    const status=[phase,expanded,planned?.id,state.signPage,state.reverseSign,phase==='sign'?item.id:item?.destinationId].join('-')
    if(exits.dataset.state!==status){
      exits.dataset.state=status
      plan.setAttribute('aria-expanded',String(expanded))
      setText(plan,expanded?'收起':planned?'更改步行':'到站步行')
      show(exits,!!state.walks?.length&&(expanded||phase==='arrived'||phase==='sign'))
      const sign=phase==='sign'
      exits.setAttribute('aria-label',sign?'沿路牌前往':'离站后步行前往')
      exits.innerHTML=(state.walks??[]).map(({item,metres,bearing})=>{
        const title=sign?item.name:item.line|| (item.kind==='bike'?'单车点':item.name)
        const detail=item.district||item.name
        const via=item.job?bearing+' · '+item.job:sign&&state.bike?'骑行':'步行'
        const selected=planned===item
        const label=sign?(state.bike?'骑行':'步行')+'至'+item.name+'，'+metres+' 米'+(bearing?'，面向路牌的'+bearing:''):(expanded?(selected?'取消预选':'预选'):'')+'离站后步行至'+detail+' · '+title+'，'+metres+' 米'
        const pressed=expanded?' aria-pressed="'+selected+'"':''
        return '<button type="button"'+pressed+' data-exit="'+item.id+'" aria-label="'+label+'" title="'+label+'">'+
          svg(glyph[item.kind],16)+'<span>'+title+'<small>'+via+' '+metres+' m</small></span></button>'
      }).join('')
    }
    show(root.querySelector('.roam-controls'),walking)
    const nearby=item?.id||''
    if(lifeHUD.dataset.nearby!==nearby)lifeHUD.dataset.nearby=nearby
    setTitle('life-zone',guideOn?(state.bike?'骑行导航':'步行导航'):state.title)
    lifeHUD.toggleAttribute('data-navigation',guideOn)
    setTitle('life-wallet','¥'+state.wallet)
    setTitle('bag-count',bag.reduce((n,food)=>n+food.count,0))
    get('life-bag').title=bag.map(food=>food.name+' × '+food.count).join('、')||'美食背包'
    setTitle('life-stamina',state.stamina)
    setTitle('life-mood',state.mood)
    show(get('life-bike'),state.bike)
    if(state.bike)setTitle('life-bike',state.snack||phase!=='walk'?'已停车':'骑行中')
    if(lifeHUD.dataset.bike!==String(state.bike)){
      lifeHUD.dataset.bike=String(state.bike)
      setText(get('guide').querySelector('[data-tab=nearby] span'),state.bike?'骑行前往':'步行前往')
      setText(root.querySelector('[data-walk="Space"]'),state.bike?'刹车':'滑行')
      setText(root.querySelector('[data-walk="ShiftLeft"]'),state.bike?'加速':'奔跑')
    }
    const garnish=lifeHUD.querySelector('.garnish')
    show(garnish,phase==='order')
    if(phase==='order'){
      garnish.setAttribute('aria-pressed',String(state.extra))
      setText(garnish.firstElementChild,(state.extra?'✓ ':'')+item.garnish)
      garnish.setAttribute('aria-label',item.garnish+'，免费')
    }
    const brush=lifeHUD.querySelector('[data-action=brush]')
    show(brush,phase==='order'&&item.id==='duck')
    brush.disabled=state.glazed
    setText(brush,state.brushing?'刷卤中':state.glazed?'已刷卤':'刷卤')
    const pour=lifeHUD.querySelector('[data-action=pour]')
    show(pour,phase==='order'&&item.id==='cherry')
    pour.disabled=state.topped
    setText(pour,state.pouring?'添茶中':state.topped?'已添茶':'添茶')
    const dip=lifeHUD.querySelector('[data-action=dip]')
    show(dip,phase==='order'&&item.id==='soup')
    dip.disabled=state.dipping
    setText(dip,state.dipping?'蘸汤中':state.dipped?'再蘸':'蘸汤')
    const stir=lifeHUD.querySelector('[data-action=stir]')
    show(stir,phase==='order'&&canStir(item.id))
    stir.disabled=state.stirring
    setText(stir,state.stirring?'拌面中':state.mixed?'再拌':'拌面')
    const detail=lifeHUD.querySelector('[data-action=dish-view]')
    show(detail,phase==='order')
    detail.setAttribute('aria-pressed',String(!!state.closeDish))
    if(phase==='order'){
      detail.title=(state.closeDish?'回到柜台':'近看'+item.name)+'（V）'
      setText(detail.querySelector('span'),state.closeDish?'回柜台':'近看')
    }
    let prompt=state.prompt
    if(state.closeDish)prompt+='　拖动环视'
    const marker=get('map-destination')
    if(destination){
      const [x,z]=destination.approach
      prompt=destination.name+' · 剩余 '+Math.ceil(walkLength(position,state.path))+' m'
      get('map-walk').setAttribute('d',map.poly([[position.x,position.z],...state.path]))
      const [u,v]=map.project(x,z)
      marker.setAttribute('cx',u);marker.setAttribute('cy',v)
    }
    if(!guideOn)get('map-walk').removeAttribute('d')
    marker.toggleAttribute('hidden',guideOn===false)
    show(stroke.parentNode,!!state.stroke)
    if(state.stroke){
      const {position,manual}=state.stroke
      stroke.value=String(Math.round(position*100))
      stroke.setAttribute('aria-label',item.name+' · '+item.job+'动作进度')
      freeze.setAttribute('aria-pressed',String(manual))
      setText(freeze,manual?'继续演示':'定格')
    }
    if(state.screen&&phase==='boarding')
      prompt='前往'+item.destinationName+' · 登乘时付 ¥'+item.fare
    if(expanded)prompt+=' · 预选步行，再点可取消'
    else if(state.screen)prompt+=planned?' · 离站步行至'+planned.name+'，再点取消':' · 点屏上目的地或按 1 / 2 预选步行'
    else if(phase==='sign'){
      if(state.signPage)prompt='街边手艺 '+state.signPage+' / '+(item.pages.length-1)+' · 到店按 E 近看'
      prompt+=state.reverseSign&&state.signPage?' · 亮窗对应店铺':' · 点牌出发'
    }
    else if(planned)prompt+=' · 离站步行至'+planned.name
    if(state.gateView)prompt+=phase==='boarding'?' · 确认登乘才扣费':' · 已付 ¥'+item.fare
    if(state.windowView)prompt+=' · 拖动环视'
    setTitle('life-prompt',prompt)
    setTitle('life-toast',state.toast)
    show(get('life-toast'),!!state.toast)
    const exchange=phase!=='served'?'':state.age<.32?'paid':state.age<.84?'passing':'received'
    if(lifeHUD.dataset.exchange!==exchange)lifeHUD.dataset.exchange=exchange
    const bite=state.snack?biteStage(state.age):''
    if(lifeHUD.dataset.bite!==bite)lifeHUD.dataset.bite=bite
    const snack=state.snack&&state.age>=.7?state.snack.id:''
    if(lifeHUD.dataset.snack!==snack)lifeHUD.dataset.snack=snack
    const bar=get('ride-progress')
    const motion=state.traveling?passage(state):null
    const screen=lifeHUD.querySelector('[data-action=screen]')
    show(screen,phase==='riding'||phase==='boarding')
    screen.setAttribute('aria-pressed',String(!!state.screen))
    setText(screen,state.screen?(phase==='boarding'?'回站台':'恢复跟拍'):phase==='boarding'?'看换乘':'看报站')
    if(phase==='riding'||phase==='boarding')screen.title=announcement(item,motion)+'（N）'
    const signal=!motion?'':motion.clear?'clear':motion.doors>0?'opening':'closed'
    if(lifeHUD.dataset.signal!==signal)lifeHUD.dataset.signal=signal
    const opening=phase==='waiting'&&motion.doors
    lifeHUD.toggleAttribute('data-opening',opening>.22&&opening<.96)
    lifeHUD.toggleAttribute('data-alighting',opening===1&&motion.alight>0)
    show(bar,phase==='waiting'||state.ride)
    bar.value=phase==='waiting'?state.waiting:state.progress
    if(state.traveling)bar.setAttribute('aria-valuetext',state.prompt)
    const view=lifeHUD.querySelector('.ride-camera')
    show(view,phase==='riding'||phase==='boarding')
    view.setAttribute('aria-pressed',String(!!state.windowView||!!state.gateView))
    const boarding=state.gateView?'回站台':'看验票'
    setText(view.querySelector('span'),phase==='boarding'?boarding:state.windowView||state.gateView?'恢复跟拍':item?.kind==='ferry'?'船头视角':item?.kind==='metro'?'座位视角':'前排视角')
    show(root.querySelector('[data-action=swap]'),walking)
    show(guideButton,walking&&!guideOn)
    show(cancelButton,!!state.cancel)
    setText(cancelButton,state.cancel)
    show(lifeButton,guideOn||!!state.action)
    setText(lifeButton.querySelector('span'),guideOn?'停止导航':state.action)
  }
  let selected=0,mode='cinema',world,showPins=true,playTimer,playing=false
  let shotIndex=0,running=false
  const occupied=[]
  const chapters=[...root.querySelectorAll('[data-shot]')]
  function film(time,pose){
    if(shotIndex!==pose.index||!chapters[shotIndex].hasAttribute('aria-current')){
      shotIndex=pose.index
      const place=shots[shotIndex].place
      get('scene-title').textContent=place.name
      get('scene-title').classList.toggle('brush',place.id==='crane')
      get('scene-place').textContent=place.district
      get('scene-id').textContent=num(shotIndex)
      chapters.forEach((button,index)=>{
        button.setAttribute('aria-current',String(index===shotIndex))
        button.classList.toggle('viewed',index<shotIndex)
      })
    }
    chapters[shotIndex].style.setProperty('--progress',(pose.progress*100).toFixed(2)+'%')
    if(stamp(time)!==get('timecode').textContent)get('timecode').textContent=stamp(time)
  }
  // A click (including a quick second click) should not wait for the
  // software renderer to submit another frame before changing the control.
  function playback(on){
    if(running!==on){
      running=on
      const b=root.querySelector('[data-action=watch]')
      b.innerHTML=svg(on?'Pause':'Play',18)+'<span>'+(on?'暂停巡游':'播放巡游')+'</span>'
      b.setAttribute('aria-pressed',String(on))
    }
  }
  function chapter(index){
    world?.seek(startOf((index+shots.length)%shots.length))
  }
  function renderSelection(){
    const l=locations[selected]
    get('landmark-title').textContent=l.name;get('district').textContent=l.district;get('landmark-intro').textContent=l.intro
    get('landmark-count').textContent=num(selected)+' / '+num(locations.length-1)
    root.querySelectorAll('[data-select]').forEach(node=>{
      const active=node.dataset.select===l.id
      node.classList.toggle('selected',active)
      if(node.matches('button'))node.setAttribute('aria-pressed',String(active))
    })
    root.querySelector('.stops .selected')?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
  }
  locations.forEach(l=>{
    const pin=document.createElement('button');pin.type='button';pin.className='pin';pin.dataset.select=l.id;pin.hidden=true
    pin.innerHTML='<i></i><span>'+l.name+'</span>';pinNodes.set(l.id,pin);get('pins').append(pin)
  })
  function sync(group,value){root.querySelectorAll('[data-'+group+']').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset[group]===value)))}
  function setMode(value){
    mode=value;sync('mode',value);stage.dataset.mode=value
    root.dataset.view=value
    if(value!=='cinema')root.classList.remove('clean')
    if(value==='cinema'&&world)world.playback(true)
    if(value==='tour')renderSelection()
    root.querySelector('.roam-controls').hidden=!['roam','explore'].includes(value)
    get('control-hint').innerHTML=value==='roam'?svg('Keyboard',13)+' WASD 移动 · 拖拽转向':svg('Mouse',13)+' 拖拽旋转 · 滚轮缩放'
    world?.setMode(value)
  }
  function reveal(index){
    selected=(index+locations.length)%locations.length
    setMode('tour')
    world?.go(locations[selected],'tour')
  }
  function play(on){
    playing=on;clearInterval(playTimer)
    const b=root.querySelector('[data-action=play]'),label=on?'暂停导览':'自动导览'
    b.setAttribute('aria-label',label);b.setAttribute('aria-pressed',String(on));b.title=label;b.innerHTML=svg(on?'Pause':'Play',17)
    if(on){reveal(selected);playTimer=setInterval(()=>reveal(selected+1),9000)}
  }
  function sectionToggle(button){
    const expanded=button.getAttribute('aria-expanded')==='true'
    button.setAttribute('aria-expanded',String(!expanded));get(button.getAttribute('aria-controls')).hidden=expanded
  }
  if(matchMedia('(max-width: 1000px)').matches) sectionToggle(root.querySelector('.overview-title'))
  const actions={
    watch:()=>world?.playback(!running),
    clean:()=>root.classList.toggle('clean'),
    place:()=>reveal(locations.indexOf(shots[shotIndex].place)),
    'prev-shot':()=>chapter(shotIndex-1),'next-shot':()=>chapter(shotIndex+1),
    screen:()=>world?.screen(),sign:()=>world?.readSign(),'next-sign':()=>world?.nextSign(),brush:()=>world?.stir(),pour:()=>world?.stir(),dip:()=>world?.stir(),stir:()=>world?.stir(),'dish-view':()=>world?.swap(),
    'craft-play':()=>world?.stroke(freeze.getAttribute('aria-pressed')==='true'?null:stroke.valueAsNumber/100),
    plan:()=>world?.plan(),swap:()=>world?.swap(),'ride-view':()=>world?.swap(),'turn-sign':()=>world?.swap(),
    'zoom-in':()=>world?.zoom(true),'zoom-out':()=>world?.zoom(false),
    reset:()=>{play(false);setMode('orbit');world?.reset()},
    interact:()=>world?.interact(),garnish:()=>world?.garnish(),cancel:()=>world?.cancel(),
    guide:()=>openGuide('nearby'),bag:()=>openGuide('bag'),
    labels:(b)=>{showPins=!showPins;get('pins').hidden=!showPins;b.innerHTML=svg(showPins?'Eye':'EyeOff',17);b.title=showPins?'隐藏地标标签':'显示地标标签';b.setAttribute('aria-label',b.title)},
    fullscreen:async()=>{
      try{if(document.fullscreenElement) await document.exitFullscreen();else if(root.requestFullscreen)await root.requestFullscreen();else root.classList.toggle('fullscreen')}catch{root.classList.toggle('fullscreen')}
      updateFullscreen()
    },
    help:()=>help.showModal(),visit:()=>reveal(selected),play:()=>play(!playing),previous:()=>reveal(selected-1),next:()=>reveal(selected+1),
  }
  function updateFullscreen(){
    const on=document.fullscreenElement||root.classList.contains('fullscreen')
    for(const b of root.querySelectorAll('[data-action=fullscreen]')){
      b.innerHTML=svg(on?'Minimize':'Maximize',17);b.title=on?'退出全屏':'全屏';b.setAttribute('aria-label',b.title)
    }
  }
  document.addEventListener('fullscreenchange',updateFullscreen)
  root.addEventListener('click',e=>{
    const b=e.target.closest('button,[data-select]');if(!b)return
    const {mode,select,time,weather,action,trail,effect}=b.dataset
    if(b.dataset.shot!==undefined){chapter(Number(b.dataset.shot));return}
    if(b.dataset.exit){world?.leaveFor(b.dataset.exit);return}
    if(b.dataset.tab){fillGuide(b.dataset.tab);return}
    for(const [attribute,method] of [['district','visit'],['craft','inspect'],['walkto','walk'],['eat','eat']]){
      if(b.dataset[attribute]){
        guide.close()
        world.pause(false)
        world[method](b.dataset[attribute])
        return
      }
    }
    if(trail){play(false);world?.trail(trail);return}
    if(effect){const on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',String(on));world?.effect(effect,on);return}
    if(select){play(false);reveal(locations.findIndex(l=>l.id===select));return}
    if(mode){
      play(false)
      setMode(mode)
      if(mode==='orbit')world?.reset()
      if(mode==='tour')world?.go(locations[selected],'tour')
      return
    }
    if(time){get('weather-icon').innerHTML=svg(timePresets[time].icon,19);sync('time',time);world?.setTime(time);return}
    if(weather){get('weather').textContent=weatherPresets[weather].name;sync('weather',weather);world?.setWeather(weather);return}
    if(action){actions[action]?.(b);return}
    if(b.matches('[aria-controls]'))sectionToggle(b)
  })
  for(const b of root.querySelectorAll('[data-walk]')){
    b.addEventListener('pointerdown',e=>{b.setPointerCapture(e.pointerId);world?.mobileMove(b.dataset.walk,true)})
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>world?.mobileMove(b.dataset.walk,false))
  }
  guide.addEventListener('close',()=>world?.pause(false))
  help.addEventListener('close',()=>world?.pause(false))
  root.querySelectorAll('[data-action=help]').forEach(b=>b.addEventListener('click',()=>world?.pause(true)))
  window.addEventListener('keydown',e=>{
    if(help.open||guide.open||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return
    if(e.code==='Escape'&&root.classList.contains('clean'))actions.clean()
    if(e.code==='KeyH')actions.clean()
    if(mode==='explore'&&['KeyM','KeyB'].includes(e.code)){
      e.preventDefault();openGuide(e.code==='KeyM'?'nearby':'bag')
    }
    if(mode!=='cinema')return
    const keyMap={ArrowLeft:'prev-shot',ArrowRight:'next-shot',Space:'watch'}
    if(keyMap[e.code]){
      e.preventDefault()
      actions[keyMap[e.code]]()
    }
  })
  root.addEventListener('pointerdown',e=>{
    if(!get('setting-body').hidden&&!e.target.closest('.settings,.settings-toggle'))sectionToggle(root.querySelector('.settings-toggle'))
  })
  root.querySelectorAll('[data-walk]').forEach(b=>b.addEventListener('pointerdown',e=>e.preventDefault()))
  renderSelection();setMode('cinema')
  return {
    stage,bind(value){world=value},
    hooks:{
      film,playback,
      ready(){get('loading').hidden=true;root.dataset.ready='true'},
      failure(reason){get('loading').hidden=true;const el=get('failure');el.hidden=false;el.textContent=reason;root.dataset.ready='false'},
      clock(value){clock.textContent=value},
      life,trail,
      beginPins(){occupied.length=0},
      pin(id,x,y,visible){
        const pin=pinNodes.get(id)
        const w=pin.textContent.length*6.5+18
        const blocked=occupied.some(other=>Math.abs(x-other.x)<w+other.w&&Math.abs(y-other.y)<62)
        pin.hidden=!visible||mode==='explore'||mode==='cinema'||mode==='tour'&&id!==locations[selected].id||
          blocked||y<115||y>innerHeight-96||x<w||x>innerWidth-w
        if(!pin.hidden)occupied.push({x,y,w})
        if(visible)pin.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0) translate(-50%, -100%)'
      },
      map(x,z,angle){
        const [u,v]=map.project(x,z);mapCamera.setAttribute('transform','translate('+Math.max(7,Math.min(203,u)).toFixed(1)+' '+Math.max(7,Math.min(138,v)).toFixed(1)+') rotate('+(angle*180/Math.PI+24).toFixed(1)+')')
      },
    }
  }
}
