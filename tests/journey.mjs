import {laneStops} from '../src/alley.js'
import {signs} from '../src/lane-theatre.js'
import {strict as assert} from 'node:assert'
import {crafts} from '../src/crafts.js'
import {passengerFlow} from '../src/passage.js'
import {byId,foodStalls} from '../src/streets.js'

// Exercise the rendered panels by pointer coordinates, independently of
// the alternate HUD controls. Check that intervening HTML is not hit.
async function pointAtPanel(page,right,street=false,touch=false){
  const {width,height}=page.viewportSize()
  const x=Math.round(width*(.5+(right?1:-1)*(street?.195:.206)))
  const y=Math.round(height*(street?(width<height?.409:.254):(width<height?.514:.557)))
  const canvas=await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.classList.contains('world-canvas'),[x,y])
  assert.ok(canvas,'panel hidden by HUD at '+x+','+y)
  if(touch)await page.touchscreen.tap(x,y)
  else await page.mouse.click(x,y)
}

export async function journey({page,snapshot,click,after,frame,log},extra=false){
  const hud=page.locator('.life-hud')
  const money=()=>page.locator('#life-wallet').textContent()
  const bag=()=>page.locator('#bag-count').textContent()
  const marker=()=>page.locator('#map-camera').getAttribute('transform')
  const phase=async required=>{
    await page.locator('.life-hud[data-phase="'+required+'"]').waitFor({timeout:240000})
    assert.equal(await hud.getAttribute('data-phase'),required)
  }
  const near=async id=>{
    await page.waitForFunction(id=>{
      const h=document.querySelector('.life-hud')
      return h.dataset.nearby===id&&h.dataset.phase==='walk'&&
        !document.querySelector('#life-zone').textContent.endsWith('导航')
    },id,{timeout:300000})
  }
  const button=()=>page.locator('[data-action=interact]')
  const e=()=>page.keyboard.press('e')
  const goto=async id=>{
    log('start walk',id)
    await click('[data-action=guide]',false)
    const bike=(await hud.getAttribute('data-bike'))==='true'
    assert.equal(await page.locator('[data-tab=nearby]').textContent(),bike?'骑行前往':'步行前往')
    assert.equal(await page.locator('#guide').isVisible(),true)
    await click('[data-walkto="'+id+'"]',false)
    await near(id)
    log('walked to',id)
  }
  const district=async id=>{
    await page.keyboard.press('m')
    await click('[data-tab=districts]',false)
    await click('[data-district="'+id+'"]')
    await near(id)
  }
  async function ride(id,{testResume=false,here=false,name,at=.22}={}){
    const stop=byId.get(id)
    if(here)await near(id)
    else await goto(id)
    const before=Number((await money()).slice(1))
    if(!extra){
      await e()
      await phase('waiting')
      await page.keyboard.press('Escape')
      await phase('walk')
      assert.equal(await money(),'¥'+before)
    }
    if(!extra)await page.evaluate(()=>window.captureOpening(true))
    try{
      await e()
      if(!extra){
        await page.waitForFunction(()=>window.openingReady,null,{polling:100})
        assert.equal(await hud.getAttribute('data-phase'),'waiting')
        assert.equal(await hud.getAttribute('data-signal'),'opening')
        assert.match(await page.locator('#life-prompt').textContent(),/候乘免费/)
        assert.equal(await money(),'¥'+before)
        await snapshot(stop.kind+'-opening')
        await page.evaluate(()=>window.captureOpening('alight'))
        await page.waitForFunction(()=>window.openingReady,null,{polling:100})
        await phase('waiting')
        const cue=await page.locator('#ride-progress').getAttribute('aria-valuetext')
        assert.match(cue,/下车中|离船中/)
        assert.ok(cue.includes('（'+passengerFlow(stop).leaving+' 人）'),cue)
        assert.ok(await button().isHidden())
        await e()
        await phase('waiting')
        assert.equal(await money(),'¥'+before)
        await snapshot(stop.kind+'-alight')
      }
    }finally{
      if(!extra)await page.evaluate(()=>window.captureOpening(false))
    }
    await phase('boarding')
    assert.equal(await hud.getAttribute('data-signal'),'clear')
    log('boarding',id)
    if(!here||id==='metro-optics')await snapshot((name||stop.kind)+'-boarding')
    assert.equal(await money(),'¥'+before)
    if(!extra){
      // Review the fare and two onward walks before committing to a ride.
      const screen=page.locator('[data-action=screen]')
      await page.keyboard.press('n')
      await after(await frame())
      assert.equal(await screen.getAttribute('aria-pressed'),'true')
      assert.ok((await screen.getAttribute('title')).includes('¥'+stop.fare))
      await snapshot(stop.kind+'-preview')
      await pointAtPanel(page,false)
      await after(await frame())
      await snapshot(stop.kind+'-preview-selected')
      assert.match(await page.locator('#life-prompt').textContent(),/离站步行至/)
      assert.equal(await hud.getAttribute('data-navigation'),null)
      await page.keyboard.press('1')
      assert.doesNotMatch(await page.locator('#life-prompt').textContent(),/离站步行至/)
      assert.equal(await money(),'¥'+before)
      await phase('boarding')
      await click('[data-action=screen]')
    }
    const inspect=['bus-zhong','metro-zhong','ferry-wuhan'].includes(id)
    const gate=page.locator('[data-action=ride-view]')
    if(inspect){
      const prior=await frame()
      await page.keyboard.press('v')
      await after(prior)
      assert.equal(await gate.getAttribute('aria-pressed'),'true')
      assert.equal(await money(),'¥'+before)
      await snapshot(stop.kind+'-validator')
    }
    const start=await marker()
    assert.match(await button().textContent(),new RegExp(stop.kind==='ferry'?'登船':'上车'))
    const paid='¥'+(before-stop.fare)
    async function capture(name,threshold,stationary=false){
      await page.waitForFunction(at=>document.getElementById('ride-progress').value>=at,
        threshold,{timeout:240000,polling:100})
      const progress=await page.locator('#ride-progress').evaluate(node=>node.value)
      assert.ok(progress<=threshold+1.2/stop.duration+.001,name+' skipped capture range')
      if(!stationary)assert.notEqual(await marker(),start)
      log('ride frame',name,progress.toFixed(3))
      await snapshot(name)
    }
    async function captureGrip(next){
      const grip=1.27/stop.duration
      await page.evaluate(at=>window.captureAt(at),grip)
      await capture(stop.kind+'-grip',grip,true)
      assert.equal(await gate.getAttribute('aria-pressed'),'true')
      await page.evaluate(at=>window.captureAt(at),next)
    }
    const steps={
      'ferry-zhonghua':['ferry-step',.018],'ferry-wuhan':['ferry-return-step',.018],
      'bus-zhong':['401-ramp',.262],'bus-snake':['401-return-ramp',.248],
      'metro-jianghan':['metro-step',.049],'bus-hubu':['bus-step',.036]
    }
    const first=steps[id]
    const stamp=.1/stop.duration
    await page.evaluate(at=>window.captureAt(at),inspect?stamp:first?.[1]??at)
    try{
      await e()
      await phase('riding')
      await e()
      assert.equal(await money(),paid)
      assert.equal(await page.locator('[data-trail=city]').isDisabled(),true)
      if(inspect){
        await capture(stop.kind+'-accepted',stamp,true)
        assert.match(await page.locator('#life-prompt').textContent(),/已付 ¥/)
        if(stop.kind==='ferry')await page.evaluate(at=>window.captureAt(at),first[1])
        else await captureGrip(first?.[1]??at)
      }
      if(first){
        await capture(first[0],first[1],first[1]<.1)
        if(stop.kind==='ferry'){
          await page.evaluate(()=>window.captureAt(.043))
          await capture(first[0]+'-deck',.043,true)
        }
        if(!extra){
          const screen=page.locator('[data-action=screen]')
          if(stop.kind==='bus')await page.keyboard.press('n')
          else await click('[data-action=screen]',false)
          assert.equal(await screen.getAttribute('aria-pressed'),'true')
          await page.evaluate(()=>window.captureAt(.131))
          await capture(stop.kind+'-screen',.131,true)
          assert.ok((await screen.getAttribute('title')).includes(stop.destinationName))
          const plan=page.locator('[data-action=plan]')
          for(const right of [false,true,true]){
            await pointAtPanel(page,right)
            if(!right)assert.equal(await plan.textContent(),'更改步行')
          }
          assert.equal(await plan.textContent(),'到站步行')
          assert.equal(await hud.getAttribute('data-navigation'),null)
          assert.equal(await money(),paid)
          await page.keyboard.press('n')
          assert.equal(await screen.getAttribute('aria-pressed'),'false')
        }
        if(inspect&&stop.kind==='ferry')await captureGrip(at)
        else await page.evaluate(at=>window.captureAt(at),at)
      }
      await capture(name||stop.kind,at)
      if(inspect)assert.equal(await gate.getAttribute('aria-pressed'),'false')
      if(!extra){
        // While the compositor holds this frame, change the connection
        // twice. Input must respond immediately without starting the walk.
        const plan=page.locator('[data-action=plan]')
        const toggle=()=>click('[data-action=plan]',false)
        await toggle()
        const options=page.locator('#connections [data-exit]')
        assert.equal(await options.count(),2)
        assert.equal(await plan.getAttribute('aria-expanded'),'true')
        const pick=async i=>options.nth(i).evaluate(b=>b.click())
        await pick(0)
        await toggle()
        assert.equal(await options.first().getAttribute('aria-pressed'),'true')
        await pick(1)
        await toggle()
        assert.equal(await options.last().getAttribute('aria-pressed'),'true')
        await snapshot('plan-'+stop.kind)
        await pick(1)
        assert.equal(await plan.textContent(),'到站步行')
        assert.equal(await money(),paid)
        assert.equal(await hud.getAttribute('data-phase'),'riding')
        assert.equal(await hud.getAttribute('data-navigation'),null)
      }
      if(id==='ferry-zhonghua'){
        await page.evaluate(()=>window.captureAt(.419))
        await capture('ferry-bridge',.419)
      }
      const views={'ferry-zhonghua':['ferry-deck',.575],'bus-zhong':['401-front',.547],
        'metro-jianghan':['metro-seat',.602],'ferry-wuhan':['ferry-return-bridge',.64]}
      if(views[id]){
        const [shot,point]=views[id]
        const change=page.locator('[data-action=ride-view]')
        assert.equal(await change.getAttribute('aria-pressed'),'false')
        if(id==='bus-zhong')await page.keyboard.press('v')
        else await click('[data-action=ride-view]',false)
        assert.equal(await change.getAttribute('aria-pressed'),'true')
        await page.evaluate(at=>window.captureAt(at),point)
        await capture(shot,point)
        if(id!=='ferry-wuhan'){
          assert.match(await page.locator('#life-prompt').textContent(),/拖动环视/)
          // Turn while the current frame is held. Releasing it allows
          // the app to advance normally to the next submitted pose.
          const cursor={x:Math.round(page.viewportSize().width*.5),y:Math.round(page.viewportSize().height*.43)}
          const current=await page.locator('#ride-progress').evaluate(node=>node.value)
          await page.mouse.move(cursor.x,cursor.y)
          await page.mouse.down()
          await page.mouse.move(cursor.x+133,cursor.y+36,{steps:3})
          await page.mouse.up()
          await page.evaluate(at=>window.captureAt(at),current+.002)
          await capture(shot+'-look',current+.002)
          await page.keyboard.press('Home')
        }
        assert.equal(await money(),paid)
        await page.keyboard.press('v')
        assert.equal(await change.getAttribute('aria-pressed'),'false')
      }
      if(['ferry-wuhan','metro-jianghan','bus-hubu'].includes(id)){
        for(const [action,remaining] of [['turn',1.74],['exit',.59]]){
          const mark=1-remaining/stop.duration
          await page.evaluate(at=>window.captureAt(at),mark)
          await capture(stop.kind+'-'+action,mark)
          assert.equal(await money(),paid)
        }
      }
    }finally{
      if(!page.isClosed())await page.evaluate(()=>window.captureAt(null))
    }
    if(testResume){
      await click('[data-mode=orbit]')
      await click('button[data-mode=explore]')
      assert.equal(await money(),paid)
      assert.ok(['riding','arrived'].includes(await hud.getAttribute('data-phase')))
    }
    await phase('arrived')
    assert.equal(await hud.getAttribute('data-signal'),'clear')
    if(id==='ferry-zhonghua'||id==='bus-zhong'||id==='metro-lake')await snapshot((name||stop.kind)+'-arrived')
    assert.equal(await page.locator('#life-zone').textContent(),stop.destinationName)
    const legs=page.locator('[data-exit]')
    assert.equal(await legs.count(),2)
    for(const leg of await legs.all()){
      const label=await leg.getAttribute('aria-label')
      assert.match(label,/离站后步行至.+[1-9][0-9]* 米/)
      assert.doesNotMatch(label,/undefined|NaN/)
      assert.notEqual(await leg.getAttribute('data-exit'),stop.destinationId)
    }
    const queue=passengerFlow(stop).queue
    assert.ok((await page.locator('#life-prompt').textContent()).includes(queue+' 人候乘'))
    assert.ok(await page.locator('[data-action=ride-view]').isHidden())
    await e()
    await near(stop.destinationId)
    assert.equal(await money(),paid)
    assert.equal(await page.locator('[data-trail=city]').isDisabled(),false)
    log('arrived',stop.destinationName,paid)
  }
  async function connections(){
    const balance=Number((await money()).slice(1))
    await district('wowo')
    await click('[data-time=night]')
    await snapshot('zhong-night')
    await goto('bike-zhong')
    await e()
    assert.equal(await hud.getAttribute('data-bike'),'true')
    const first=await marker()
    try{
      await page.keyboard.down('d')
      await page.waitForFunction(prev=>{
        const angle=v=>Number(v.split('rotate(')[1].slice(0,-1))
        const next=document.querySelector('#map-camera').getAttribute('transform')
        return Math.abs(angle(next)-angle(prev))>54
      },first)
    }finally{await page.keyboard.up('d')}
    const position=(await marker()).split('rotate')[0]
    try{
      await page.keyboard.down('w')
      await page.waitForFunction(origin=>document.querySelector('#map-camera').getAttribute('transform').split('rotate')[0]!==origin,position)
    }finally{await page.keyboard.up('w')}
    await page.keyboard.down('Space')
    try{await after(await frame())}finally{await page.keyboard.up('Space')}
    await snapshot('cycle')
    await goto('bike-zhong')
    await e()
    assert.equal(await hud.getAttribute('data-bike'),'false')
    await e()
    assert.equal(await hud.getAttribute('data-bike'),'true')
    await ride('bus-zhong',{name:'401-bridge',at:.43})
    assert.equal(await hud.getAttribute('data-bike'),'false')
    await ride('bus-snake',{name:'401-return',here:true,at:.43})
    await ride('metro-zhong',{name:'line4',at:.42})
    await ride('metro-jiyuqiao',{name:'line4-return',at:.42,here:true})
    await click('[data-time=dusk]')
    await district('soda')
    await goto('bike-optics')
    await e()
    await goto('soda')
    const startBalance=Number((await money()).slice(1))
    await e()
    await page.keyboard.press('g')
    await e()
    await phase('served')
    assert.match(await button().textContent(),/现在喝/)
    await snapshot('orange-soda')
    await click('[data-action=cancel]',false)
    await phase('walk')
    // Start a real route, open the bag after the bike has moved and
    // choose a drink before reaching the end of the narrow shopping lane.
    async function startCycling(id,name){
      await click('[data-action=guide]',false)
      await page.evaluate(()=>window.captureRoute(true))
      try{
        await click('[data-walkto="'+id+'"]',false)
        await page.waitForFunction(()=>window.routeReady,null,{polling:100})
        assert.equal(await page.locator('#life-zone').textContent(),'骑行导航')
        await snapshot(name)
        if(name==='cycling-route'){
          await page.keyboard.press('b')
          assert.equal(await page.locator('#guide').isVisible(),true)
        }
      }finally{await page.evaluate(()=>window.captureRoute(false))}
    }
    await startCycling('bus-optics','cycling-route')
    const parked=(await marker()).split('rotate')[0]
    await page.evaluate(()=>window.captureMeal('soda'))
    try{
      assert.match(await page.locator('[data-eat=soda-extra]').textContent(),/加橙片/)
      await click('[data-eat=soda-extra]',false)
      await page.waitForFunction(()=>window.mealReady,null,{polling:100})
      assert.equal(await hud.getAttribute('data-bike'),'true')
      assert.equal(await page.locator('#life-bike').textContent(),'已停车')
      assert.equal(await money(),'¥'+(startBalance-byId.get('soda').price))
      assert.equal(await bag(),'0')
      assert.equal(await hud.getAttribute('data-navigation'),null)
      await snapshot('parked-soda')
      await page.keyboard.press('v')
      await page.evaluate(()=>window.captureMeal('soda'))
      await page.waitForFunction(()=>window.mealReady,null,{polling:100})
      assert.equal((await marker()).split('rotate')[0],parked)
      assert.equal(await page.locator('#life-bike').textContent(),'已停车')
      await snapshot('parked-swap')
    }finally{await page.evaluate(()=>window.captureMeal(null))}
    await page.waitForFunction(()=>document.getElementById('life-bike').textContent==='骑行中')
    await snapshot('remounted')
    await startCycling('metro-optics','cycling-restart')
    await near('metro-optics')
    await ride('metro-optics',{name:'lake-line',at:.42,here:true})
    assert.equal(await hud.getAttribute('data-bike'),'false')
    await ride('metro-lake',{name:'lake-return',at:.42,here:true})
    await goto('bus-optics')
    await ride('bus-optics',{name:'521-return',here:true})
    await ride('metro-hubu',{name:'line2-return',at:.42})
    await ride('ferry-wuhan',{name:'ferry-return',at:.521})
    await click('[data-time=night]')
    await district('hotdry')
    await snapshot('hubu-night')
    assert.equal(await money(),'¥'+(balance-30.5))
    assert.equal(await bag(),'0')
    log('connections PASS',await money())
  }
  if(await page.locator('#stage').getAttribute('data-mode')!=='explore')await click('button[data-mode=explore]')
  if(extra)return connections()
  await click('[data-trail=city]')
  await near('hotdry')
  assert.equal(await money(),'¥100')
  const stamina=Number(await page.locator('#life-stamina').textContent())
  await e()
  await phase('order')
  await after(await frame())
  await snapshot('order')
  const garnish=page.locator('[data-action=garnish]')
  assert.match(await garnish.textContent(),/脆萝卜/)
  await page.keyboard.press('g')
  assert.equal(await garnish.getAttribute('aria-pressed'),'true')
  await page.keyboard.press('Escape')
  await phase('walk')
  assert.equal(await money(),'¥100')
  await e()
  assert.equal(await garnish.getAttribute('aria-pressed'),'false')
  await click('[data-action=garnish]')
  assert.equal(await money(),'¥100')
  assert.equal(await garnish.getAttribute('aria-pressed'),'true')
  await snapshot('order-extra')
  await page.evaluate(()=>window.captureExchange('paid'))
  try{
    await page.keyboard.down('e')
    await page.keyboard.down('e')
    await page.keyboard.up('e')
    await phase('served')
    for(const step of ['paid','passing','received']){
      if(step!=='paid')await page.evaluate(step=>window.captureExchange(step),step)
      await page.waitForFunction(()=>window.exchangeReady,null,{polling:100})
      assert.equal(await hud.getAttribute('data-exchange'),step)
      assert.match(await page.locator('#life-prompt').textContent(),
        {paid:/收款成功/,passing:/请接好/,received:/打包带走/}[step])
      assert.equal(await money(),'¥88')
      assert.equal(await bag(),'1')
      await snapshot(step==='received'?'breakfast':step)
    }
  }finally{await page.evaluate(()=>window.captureExchange(null))}
  await click('[data-action=cancel]',false)
  log('packed breakfast')
  await page.keyboard.press('b')
  await page.evaluate(()=>window.captureMeal('hotdry'))
  try{
    assert.match(await page.locator('[data-eat=hotdry-extra]').textContent(),/加脆萝卜/)
    await click('[data-eat=hotdry-extra]',false)
    await page.waitForFunction(()=>window.mealReady,null,{polling:100})
    await snapshot('tasting')
  }finally{await page.evaluate(()=>window.captureMeal(null))}
  assert.equal(await bag(),'0')
  assert.equal(await page.locator('#life-stamina').textContent(),String(stamina+18))
  await ride('ferry-zhonghua',{testResume:true})
  await goto('noodles')
  await e();await e()
  await phase('served')
  assert.equal(await money(),'¥74.5')
  await e()
  await phase('walk')
  assert.equal(await bag(),'0')
  await snapshot('jianghan')
  await goto('duck')
  await snapshot('jiqing')
  await e();await e();await e()
  assert.equal(await money(),'¥56.5')
  await ride('metro-jianghan',{at:.42})
  assert.equal(await money(),'¥53.5')
  await goto('doupi')
  await e();await e()
  await snapshot('doupi')
  await e()
  assert.equal(await money(),'¥43.5')
  await ride('bus-hubu')
  await goto('soda')
  await snapshot('guanggu')
  await district('wowo')
  await goto('bike-zhong')
  await e()
  assert.equal(await page.locator('#life-bike').isVisible(),true)
  await e()
  assert.equal(await page.locator('#life-bike').isVisible(),false)
  await district('cherry')
  await snapshot('eastlake')
  await click('[data-trail=bund]')
  await goto('soup')
  assert.equal(await money(),'¥41.5')
  const saved=await marker()
  await click('button[data-mode=tour]')
  await click('button[data-mode=explore]')
  await near('soup')
  assert.equal((await marker()).split('rotate')[0],saved.split('rotate')[0])
  await snapshot('bund-walk')
  log('journey PASS')
}

export async function touch({page,snapshot,after,frame}){
  await page.setViewportSize({width:390,height:844})
  await page.locator('button[data-mode=explore]').tap()
  await page.locator('[data-trail=city]').tap()
  const hud=page.locator('.life-hud')
  await hud.waitFor()
  const tap=()=>page.locator('[data-action=interact]').tap()
  await tap()
  await page.setViewportSize({width:320,height:640})
  await page.locator('[data-action=stir]').tap()
  await after(await frame())
  await snapshot('mobile-stir-320')
  assert.equal(await page.locator('#life-wallet').textContent(),'¥100')
  await page.setViewportSize({width:390,height:844})
  await page.locator('[data-action=garnish]').tap()
  assert.equal(await page.locator('[data-action=garnish]').getAttribute('aria-pressed'),'true')
  await tap()
  await after(await frame())
  await snapshot('mobile-served')
  assert.equal(await hud.getAttribute('data-phase'),'served')
  assert.equal(await page.locator('#life-wallet').textContent(),'¥88')
  await tap()
  await page.locator('[data-action=guide]').tap()
  await page.locator('[data-tab=districts]').tap()
  await page.locator('[data-district=duck]').tap()
  await after(await frame())
  assert.equal(await hud.getAttribute('data-nearby'),'duck')
  await snapshot('mobile-life')
  for(const width of [320,360,390,430]){
    await page.setViewportSize({width,height:width===320?640:844})
    const occluded=await page.evaluate(()=>[...document.querySelectorAll('.life-hud button,.trails button,.roam-controls button,.mode-nav button')].filter(b=>{
      const r=b.getBoundingClientRect()
      if(!r.width||!r.height)return false
      return !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    }).map(b=>b.outerHTML.slice(0,90)))
    assert.deepEqual(occluded,[],'touch targets at '+width+'px')
    if(width===320){
      await page.locator('[data-action=sign]').tap()
      await after(await frame())
      await snapshot('mobile-sign-320')
      assert.equal(await hud.getAttribute('data-phase'),'sign')
      await page.locator('[data-action=next-sign]').tap()
      await after(await frame())
      assert.match(await page.locator('#life-prompt').textContent(),/街边手艺/)
      await snapshot('mobile-shops-320')
      await page.locator('[data-action=turn-sign]').tap()
      await after(await frame())
      assert.equal(await page.locator('[data-action=turn-sign]').getAttribute('aria-pressed'),'true')
      await snapshot('mobile-plan-320')
      await page.locator('[data-action=cancel]').tap()
      await page.locator('[data-action=sign]').tap()
      await after(await frame())
      await pointAtPanel(page,true,true,true)
      await page.locator('.life-hud[data-phase=walk][data-nearby=duck]:not([data-navigation])').waitFor()
      assert.equal(await page.locator('#life-wallet').textContent(),'¥88')
      await page.locator('[data-action=guide]').tap()
      await page.locator('[data-tab=crafts]').tap()
      await page.locator('[data-craft="craft-eastlake-2"]').tap()
      await after(await frame())
      assert.equal(await page.locator('#life-zone').textContent(),'樱花屋')
      await snapshot('mobile-craft-320')
      const slider=page.locator('#craft-stroke')
      const box=await slider.boundingBox()
      await slider.tap({position:{x:box.width*.51,y:box.height*.5}})
      await after(await frame())
      const held=Number(await slider.inputValue())
      assert.ok(held>44&&held<56)
      const play=page.locator('[data-action=craft-play]')
      assert.equal(await play.getAttribute('aria-pressed'),'true')
      await snapshot('mobile-page-320')
      assert.equal(Number(await slider.inputValue()),held)
      await play.tap()
      assert.equal(await play.getAttribute('aria-pressed'),'false')
      await tap()
      assert.equal(await page.locator('#life-zone').textContent(),'荷风亭')
      await page.locator('[data-action=cancel]').tap()
      assert.equal(await hud.getAttribute('data-nearby'),'duck')
      await tap()
      await after(await frame())
      assert.equal(await hud.getAttribute('data-phase'),'order')
      await page.locator('[data-action=garnish]').tap()
      assert.match(await page.locator('[data-action=garnish]').textContent(),/加辣椒/)
      await snapshot('mobile-order-320')
      const close=page.locator('[data-action=dish-view]')
      await close.tap()
      await after(await frame())
      assert.equal(await close.getAttribute('aria-pressed'),'true')
      await snapshot('mobile-dish-320')
      await page.locator('[data-action=brush]').tap()
      await after(await frame())
      assert.ok(await page.locator('[data-action=brush]').isDisabled())
      assert.equal(await page.locator('[data-action=garnish]').getAttribute('aria-pressed'),'true')
      await page.locator('[data-action=cancel]').tap()
      assert.equal(await page.locator('#life-wallet').textContent(),'¥88')
    }
  }
  await page.setViewportSize({width:390,height:844})
  await page.locator('[data-action=guide]').tap()
  await page.locator('[data-tab=districts]').tap()
  await page.locator('[data-district=hotdry]').tap()
  await page.locator('[data-action=guide]').tap()
  await page.locator('[data-walkto=metro-hubu]').tap()
  await page.locator('.life-hud[data-nearby=metro-hubu]:not([data-navigation])').waitFor()
  await tap()
  await page.locator('.life-hud[data-phase=boarding][data-signal=clear]').waitFor()
  await snapshot('mobile-platform')
  await page.locator('[data-action=ride-view]').tap()
  await after(await frame())
  assert.equal(await page.locator('[data-action=ride-view]').getAttribute('aria-pressed'),'true')
  await snapshot('mobile-validator')
  assert.match(await page.locator('#life-prompt').textContent(),/车门已开/)
  await page.locator('[data-action=screen]').tap()
  await after(await frame())
  await pointAtPanel(page,true,false,true)
  await after(await frame())
  assert.match(await page.locator('#life-prompt').textContent(),/离站步行至/)
  await snapshot('mobile-preview')
  await page.locator('[data-action=cancel]').tap()
  assert.equal(await hud.getAttribute('data-phase'),'walk')
  assert.equal(await page.locator('#life-wallet').textContent(),'¥88')
  await tap()
  await page.locator('.life-hud[data-phase=boarding]').waitFor()
  assert.equal(await page.locator('[data-action=screen]').getAttribute('aria-pressed'),'false')
  assert.doesNotMatch(await page.locator('#life-prompt').textContent(),/离站步行至/)
  await page.locator('[data-action=cancel]').tap()
  assert.equal(await page.locator('#life-wallet').textContent(),'¥88')
}

// Frame a corner in each district through normal guide and drag controls.
// Keep the player still and use the minimap bearing to confirm each turn.
export async function corners({page,click,frame,after,snapshot}){
  const hud=page.locator('.life-hud')
  const wallet=page.locator('#life-wallet')
  const bearing=()=>page.locator('#map-camera').getAttribute('transform')
  await click('button[data-mode=explore]')
  const initial=await wallet.textContent()
  for(const [district,id,light] of [
    ['hubu','hotdry','day'],['liangdao','doupi','day'],['jianghan','soup','dusk'],
    ['jiqing','duck','night'],['zhong','wowo','dusk'],['optics','soda','night'],['eastlake','cherry','day']
  ]){
    await click('[data-action=guide]',false)
    await click('[data-tab=districts]',false)
    await click('[data-district="'+id+'"]')
    assert.equal(await hud.getAttribute('data-nearby'),id)
    await click('button[data-time="'+light+'"]')
    const start=await bearing()
    const from=await page.evaluate(()=>{
      const canvas=document.querySelector('canvas.world-canvas')
      for(const y of [.41,.49,.35])for(const x of [.76,.69,.61]){
        const p={x:Math.round(innerWidth*x),y:Math.round(innerHeight*y)}
        if(document.elementFromPoint(p.x,p.y)===canvas)return p
      }
    })
    assert.ok(from,'no open camera drag area')
    await page.mouse.move(from.x,from.y)
    await page.mouse.down()
    const prior=await frame()
    try{
      await page.mouse.move(from.x-441,from.y-85)
      await after(prior)
    }finally{await page.mouse.up()}
    await page.waitForFunction(before=>document.getElementById('map-camera').getAttribute('transform')!==before,start)
    assert.equal(await hud.getAttribute('data-nearby'),id)
    assert.equal(await wallet.textContent(),initial)
    await snapshot('corner-'+district)
    const point=(await bearing()).split('rotate')[0]
    if(district==='hubu'){
      const before=await frame()
      await page.keyboard.press('l')
      await after(before)
    }else await click('[data-action=sign]')
    const stop=byId.get(laneStops[district])
    assert.equal(await hud.getAttribute('data-phase'),'sign')
    assert.ok((await page.locator('#life-prompt').textContent()).includes(stop.line))
    assert.equal(await page.locator('#connections [data-exit]').count(),2)
    assert.match(await page.locator('[data-exit="'+stop.id+'"]').getAttribute('aria-label'),/步行至.+[1-9][0-9]* 米/)
    await snapshot('sign-'+district)
    const sign=signs.find(s=>s.food.id===id)
    for(let i=1;i<sign.pages.length;i++){
      const prev=await frame()
      if(i===1)await page.keyboard.press('r')
      else await click('[data-action=next-sign]',false)
      await after(prev)
      assert.deepEqual(await page.locator('#connections [data-exit]').evaluateAll(items=>items.map(b=>b.dataset.exit)),
        sign.pages[i].map(item=>item.id))
      if(i===1){
        await snapshot('shops-'+district)
        const label=()=>page.locator('#connections [data-exit]').first().getAttribute('aria-label')
        const before=await label(),prior=await frame()
        await page.keyboard.press('v')
        await after(prior)
        assert.equal(await page.locator('[data-action=turn-sign]').getAttribute('aria-pressed'),'true')
        assert.match(await label(),before.includes('左侧')?/右侧/:/左侧/)
        assert.equal(await wallet.textContent(),initial)
        await snapshot('plan-'+district)
      }
      assert.equal((await bearing()).split('rotate')[0],point)
    }
    if(district==='hubu'){
      const shop=sign.pages.at(-1)[0]
      await pointAtPanel(page,false,true)
      await page.locator('.life-hud[data-phase=walk][data-nearby="'+shop.id+'"]:not([data-navigation])').waitFor()
      await click('[data-action=interact]')
      assert.equal(await hud.getAttribute('data-phase'),'craft')
      assert.equal(await page.locator('#life-zone').textContent(),shop.name)
      await snapshot('sign-craft-arrival')
      await click('[data-action=cancel]')
      assert.equal(await wallet.textContent(),initial)
      continue
    }
    await click('[data-action=next-sign]')
    assert.equal(await page.locator('#connections [data-exit]').first().getAttribute('data-exit'),stop.id)
    if(district==='eastlake'){
      await pointAtPanel(page,false,true)
      await page.locator('.life-hud[data-phase=walk][data-nearby="'+stop.id+'"]:not([data-navigation])').waitFor()
      assert.notEqual((await bearing()).split('rotate')[0],point)
      await snapshot('sign-arrival')
    }else{
      await page.keyboard.press('Escape')
      assert.equal(await hud.getAttribute('data-phase'),'walk')
      assert.equal((await bearing()).split('rotate')[0],point)
    }
    assert.equal(await wallet.textContent(),initial)
  }
}

// Visit every counter in one session. The second noodle stall is reached
// on foot from Jianghan Road. Keep a plain hot dry noodle order until the
// very end to detect collisions with the garnished key and the other stall.
export async function breakfastTour({page,click,frame,after,snapshot}){
  const hud=page.locator('.life-hud')
  const bag=page.locator('#bag-count'),wallet=page.locator('#life-wallet')
  const guide=page.locator('#guide')
  let balance=100
  await click('button[data-mode=explore]')
  await click('[data-trail=city]')
  for(const item of foodStalls){
    const id=item.id
    if(id!=='hotdry'){
      await page.keyboard.press('m')
      await click('[data-tab=districts]',false)
      await click('[data-district="'+(id==='noodles'?'soup':id)+'"]')
      if(id==='noodles'){
        await page.keyboard.press('m')
        await click('[data-walkto="noodles"]',false)
        await page.locator('.life-hud[data-nearby="noodles"]:not([data-navigation])').waitFor()
      }
    }
    assert.equal(await hud.getAttribute('data-nearby'),id)
    if(id==='hotdry'){
      await click('[data-action=interact]')
      await click('[data-action=interact]')
      await click('[data-action=cancel]')
      balance-=item.price
      assert.equal(await bag.textContent(),'1')
    }
    await click('[data-action=interact]')
    assert.equal(await hud.getAttribute('data-phase'),'order')
    const view=page.locator('[data-action=dish-view]')
    assert.equal(await view.getAttribute('aria-pressed'),'false')
    await click('[data-action=dish-view]')
    assert.equal(await view.getAttribute('aria-pressed'),'true')
    await snapshot('dish-'+id)
    const prev=await frame()
    await page.keyboard.press('ArrowLeft')
    await after(prev)
    await click('[data-action=garnish]')
    assert.ok((await page.locator('#life-prompt').textContent()).includes(item.garnish))
    await snapshot('garnish-'+id)
    const brush=page.locator('[data-action=brush]')
    assert.equal(await brush.isVisible(),id==='duck')
    if(id==='duck'){
      await page.evaluate(()=>window.captureBrush(true))
      try{
        await page.keyboard.press('r')
        await page.waitForFunction(()=>window.brushReady,null,{polling:100})
        assert.ok(await brush.isDisabled())
        assert.equal(await wallet.textContent(),'¥'+balance)
        await snapshot('brushing-duck')
      }finally{await page.evaluate(()=>window.captureBrush(false))}
      await page.waitForFunction(()=>document.querySelector('[data-action=brush]').textContent==='已刷卤')
      await snapshot('glazed-duck')
    }
    const pour=page.locator('[data-action=pour]')
    assert.equal(await pour.isVisible(),id==='cherry')
    if(id==='cherry'){
      await page.evaluate(()=>window.capturePour(true))
      try{
        await page.keyboard.press('r')
        await page.waitForFunction(()=>window.pourReady,null,{polling:100})
        assert.ok(await pour.isDisabled())
        assert.equal(await wallet.textContent(),'¥'+balance)
        await snapshot('pouring-tea')
      }finally{await page.evaluate(()=>window.capturePour(false))}
      await page.waitForFunction(()=>document.querySelector('[data-action=pour]').textContent==='已添茶')
      assert.match(await page.locator('#life-prompt').textContent(),/茶已添好/)
      await snapshot('filled-tea')
    }
    const dip=page.locator('[data-action=dip]')
    assert.equal(await dip.isVisible(),id==='soup')
    if(id==='soup'){
      await page.evaluate(()=>window.captureDip(true))
      try{
        await page.keyboard.press('r')
        await page.waitForFunction(()=>window.dipReady,null,{polling:100})
        assert.ok(await dip.isDisabled())
        assert.equal(await wallet.textContent(),'¥'+balance)
        await snapshot('dipping-soup')
      }finally{await page.evaluate(()=>window.captureDip(false))}
      await page.waitForFunction(()=>document.querySelector('[data-action=dip]').textContent==='再蘸')
      await snapshot('dipped-soup')
      await click('[data-action=dip]',false)
    }
    const stir=page.locator('[data-action=stir]')
    const mix=id==='hotdry'||id==='noodles'
    assert.equal(await stir.isVisible(),mix)
    if(mix){
      await snapshot('plain-'+id)
      if(id==='hotdry')await page.keyboard.press('r')
      else await click('[data-action=stir]',false)
      await page.waitForFunction(()=>document.querySelector('[data-action=stir]').textContent==='再拌')
      assert.match(await page.locator('#life-prompt').textContent(),/芝麻酱已拌匀/)
      await snapshot('mixed-'+id)
    }
    if(id==='hotdry'||id==='soda'){
      await page.mouse.move(455,268)
      await page.mouse.down()
      const prior=await frame()
      await page.mouse.move(612,206,{steps:2})
      await page.mouse.up()
      await after(prior)
      await snapshot('dish-turn-'+id)
      await page.keyboard.press('Home')
      await page.keyboard.press('v')
      assert.equal(await view.getAttribute('aria-pressed'),'false')
    }
    assert.equal(await wallet.textContent(),'¥'+balance)
    await click('[data-action=interact]')
    await page.locator('.life-hud[data-exchange="received"]').waitFor()
    balance-=item.price
    assert.equal(await wallet.textContent(),'¥'+balance)
    assert.equal(await bag.textContent(),'2')
    await snapshot('counter-'+id)
    await click('[data-action=cancel]')
    await page.keyboard.press('b')
    await guide.waitFor()
    assert.ok(await page.locator('[data-eat="hotdry"]').isVisible())
    const variant=mix?'-mixed':id==='soup'?'-dipped':id==='cherry'?'-tea':id==='duck'?'-glazed':''
    const packed='[data-eat="'+id+'-extra'+variant+'"]'
    const label=await page.locator(packed).textContent()
    assert.ok(label.includes(item.garnish))
    assert.equal(label.includes('已拌'),mix)
    assert.equal(label.includes('已蘸汤'),id==='soup')
    assert.equal(label.includes('已添茶'),id==='cherry')
    assert.equal(label.includes('已刷卤'),id==='duck')
    const capture=step=>page.evaluate(([id,step])=>window.captureMeal(id,step),[id,step])
    await capture('lift')
    try{
      await click(packed,false)
      await page.waitForFunction(()=>window.mealReady,null,{polling:100})
      assert.equal(await hud.getAttribute('data-bite'),'lift')
      await snapshot('lift-'+id)
      await capture('taste')
      await page.waitForFunction(()=>window.mealReady,null,{polling:100})
      assert.equal(await hud.getAttribute('data-bite'),'taste')
      assert.equal(await hud.getAttribute('data-snack'),id)
      assert.equal(await bag.textContent(),'1')
      await snapshot('taste-'+id)
      await capture('lower')
      await page.waitForFunction(()=>window.mealReady,null,{polling:100})
      assert.equal(await hud.getAttribute('data-bite'),'lower')
      assert.equal(await bag.textContent(),'1')
      await snapshot('lower-'+id)
    }finally{await page.evaluate(()=>window.captureMeal(null))}
    await page.waitForFunction(()=>!document.querySelector('.life-hud').dataset.snack)
    assert.equal(await wallet.textContent(),'¥'+balance)
  }
  await page.keyboard.press('b')
  await click('[data-eat="hotdry"]',false)
  await after(await frame())
  assert.equal(await bag.textContent(),'0')
  assert.equal(await wallet.textContent(),'¥'+balance)
  assert.equal(balance,1)
}


// Inspect all plots without moving the player, including a full wrap,
// a direct list selection, both exit controls and a paid item in the bag.
export async function craftTour({page,click,snapshot,after,frame}){
  const hud=page.locator('.life-hud')
  await click('button[data-mode=explore]')
  await click('[data-trail=city]')
  await click('[data-action=interact]')
  await click('[data-action=interact]')
  await click('[data-action=cancel]')
  // Reach the first shop through the normal walking UI before cycling
  // the complete list. A direct visit must restore this pavement spot.
  await page.keyboard.press('m')
  await click('[data-walkto="craft-hubu-0"]',false)
  await hud.locator('button[data-action=interact] span',{hasText:'近看手艺'}).waitFor()
  assert.equal(await hud.getAttribute('data-nearby'),'craft-hubu-0')
  const saved=await page.locator('#map-camera').getAttribute('transform')
  await click('[data-action=interact]')
  await snapshot('walk-in')
  await click('[data-action=cancel]')
  await page.keyboard.press('m')
  await click('[data-tab=crafts]',false)
  assert.equal(await page.locator('[data-craft]').count(),32)
  await click('[data-craft="'+crafts[0].id+'"]')
  const explored=new Set(),slider=page.locator('#craft-stroke'),play=page.locator('[data-action=craft-play]')
  for(const shop of crafts){
    assert.equal(await hud.getAttribute('data-phase'),'craft')
    assert.equal(await hud.getAttribute('data-nearby'),shop.id)
    assert.equal(await page.locator('#life-zone').textContent(),shop.name)
    assert.ok((await page.locator('#life-prompt').textContent()).includes(shop.detail))
    assert.equal(await page.locator('#life-wallet').textContent(),'¥88')
    assert.equal(await page.locator('#bag-count').textContent(),'1')
    assert.ok(await page.locator('#ride-progress').isHidden())
    await snapshot(shop.id)
    assert.equal(await play.getAttribute('aria-pressed'),'false')
    if(!explored.has(shop.job)){
      explored.add(shop.job)
      const number=explored.size
      await click('[data-action=craft-play]')
      assert.equal(await play.getAttribute('aria-pressed'),'true')
      await slider.focus()
      await slider.press('Home')
      await after(await frame())
      assert.equal(await slider.inputValue(),'0')
      assert.equal(await play.getAttribute('aria-pressed'),'true')
      await snapshot('stroke-'+number+'-start')
      const box=await slider.boundingBox()
      // The ladle and plectrum both cross the same point twice.
      const phase=['掌勺','拨弦'].includes(shop.job)?.25:.5
      await slider.click({position:{x:8+(box.width-16)*phase,y:box.height*.5}})
      await after(await frame())
      const held=Number(await slider.inputValue())
      assert.ok(Math.abs(held-100*phase)<=3)
      await snapshot('stroke-'+number+'-finish')
      assert.equal(Number(await slider.inputValue()),held)
      await click('[data-action=craft-play]')
      assert.equal(await play.getAttribute('aria-pressed'),'false')
    }
    const n=await frame()
    await page.keyboard.press('e')
    await after(n)
  }
  assert.equal(explored.size,8)
  assert.equal(await hud.getAttribute('data-nearby'),crafts[0].id)
  await page.keyboard.press('Escape')
  await after(await frame())
  assert.equal(await hud.getAttribute('data-nearby'),crafts[0].id)
  assert.ok(await slider.isHidden())
  assert.equal((await page.locator('#map-camera').getAttribute('transform')).split('rotate')[0],saved.split('rotate')[0])
  await click('[data-action=guide]',false)
  await click('[data-tab=crafts]',false)
  await click('[data-craft="'+crafts.at(-1).id+'"]')
  await click('[data-time=night]')
  await snapshot('craft-night')
  await click('[data-action=cancel]')
  assert.equal(await hud.getAttribute('data-phase'),'walk')
  assert.equal(await page.locator('#life-wallet').textContent(),'¥88')
  assert.equal(await page.locator('#bag-count').textContent(),'1')
}


// A single uninterrupted door-to-door walk, with no district jumps.
// At the narrowest touch size, follow a train with a ferry, a bus and
// a food purchase. No script writes to the wallet, playhead or route.
export async function links({page,after,frame,snapshot,log}){
  await page.setViewportSize({width:320,height:640})
  const tap=async selector=>page.locator(selector).tap()
  const wallet=()=>page.locator('#life-wallet').textContent()
  const hud=page.locator('.life-hud')
  const arrivedAt=async id=>page.locator('.life-hud[data-phase=walk][data-nearby="'+id+'"]:not([data-navigation])').waitFor({timeout:240000})
  const act=()=>tap('[data-action=interact]')
  await tap('button[data-mode=explore]')
  await tap('[data-action=guide]')
  await tap('[data-walkto=metro-hubu]')
  let balance=100
  for(const [start,next] of [['metro-hubu','ferry-wuhan'],['ferry-wuhan','bus-hubu'],['bus-hubu','soda']]){
    const stop=byId.get(start)
    await arrivedAt(start)
    assert.equal(await wallet(),'¥'+balance)
    await act()
    await page.locator('.life-hud[data-phase=boarding]').waitFor({timeout:240000})
    assert.equal(await wallet(),'¥'+balance)
    if(stop.kind==='bus'){
      await tap('[data-action=screen]')
      await after(await frame())
      await pointAtPanel(page,false,false,true)
      await after(await frame())
      await snapshot('mobile-before-payment')
      assert.ok((await page.locator('#life-prompt').textContent()).includes(byId.get(next).name))
      assert.equal(await wallet(),'¥'+balance)
    }
    await act()
    balance-=stop.fare
    await page.locator('.life-hud[data-phase=riding]').waitFor()
    const screen=page.locator('[data-action=screen]')
    assert.equal(await screen.getAttribute('aria-pressed'),'false')
    await screen.tap()
    assert.equal(await screen.getAttribute('aria-pressed'),'true')
    await after(await frame())
    await snapshot('mobile-screen-'+stop.kind)
    assert.equal(await wallet(),'¥'+balance)
    const preselect=start!=='ferry-wuhan'
    if(preselect){
      if(stop.kind==='metro'){
        await pointAtPanel(page,true,false,true)
        assert.equal(await page.locator('[data-action=plan]').textContent(),'更改步行')
        await after(await frame())
        await snapshot('mobile-preselected')
      }else{
        assert.equal(await page.locator('[data-action=plan]').textContent(),'更改步行')
        await tap('[data-action=plan]')
        assert.equal(await page.locator('[data-exit="'+next+'"]').getAttribute('aria-pressed'),'true')
        await tap('[data-exit="'+next+'"]')
        await tap('[data-action=plan]')
        await tap('[data-exit="'+next+'"]')
      }
      assert.equal(await wallet(),'¥'+balance)
      assert.ok((await page.locator('#life-prompt').textContent()).includes('离站步行至'+byId.get(next).name))
      assert.equal(await hud.getAttribute('data-navigation'),null)
    }
    await page.locator('.life-hud[data-phase=arrived]').waitFor({timeout:240000})
    assert.equal(await wallet(),'¥'+balance)
    assert.equal(await page.locator('#life-zone').textContent(),stop.destinationName)
    assert.ok(await screen.isHidden())
    assert.equal(await screen.getAttribute('aria-pressed'),'false')
    const exit=page.locator('[data-exit="'+next+'"]')
    const metres=Number((await exit.locator('small').textContent()).match(/[0-9]+/)[0])
    await snapshot('exit-'+start)
    const hit=await exit.evaluate(b=>{
      const r=b.getBoundingClientRect()
      return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    })
    assert.ok(hit)
    if(preselect){
      assert.match(await page.locator('[data-action=interact]').textContent(),/并步行/)
      await act()
    }else await exit.tap()
    await page.locator('.life-hud[data-navigation]').waitFor()
    assert.equal(await hud.getAttribute('data-phase'),'walk')
    assert.equal(await page.locator('.exit-walks').isVisible(),false)
    assert.equal(await wallet(),'¥'+balance)
    const cue=await page.locator('#life-prompt').textContent()
    assert.ok(cue.startsWith(byId.get(next).name+' · 剩余'))
    assert.ok(Number(cue.match(/剩余 (\d+)/)[1])<=metres)
    assert.ok((await page.locator('#map-walk').getAttribute('d')).includes('L'))
    await after(await frame())
    await snapshot('walk-'+next)
    await arrivedAt(next)
    assert.equal(await page.locator('#map-walk').getAttribute('d'),null)
    assert.equal(await wallet(),'¥'+balance)
    log('walk from',stop.destinationName,'to',next,metres,'m',balance)
  }
  await act()
  await tap('[data-action=dish-view]')
  await tap('[data-action=garnish]')
  await after(await frame())
  await snapshot('mobile-orange-320')
  await act()
  await page.locator('.life-hud[data-phase=served]').waitFor()
  assert.equal(await wallet(),'¥85.5')
  await act()
  assert.equal(await page.locator('#bag-count').textContent(),'0')
  assert.equal(await wallet(),'¥85.5')
  log('links PASS')
}
