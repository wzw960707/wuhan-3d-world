import {readFile,writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {shots} from '../src/cinema.js'
import {distribution} from './probe.mjs'

// Compare the same click-to-submission and inter-frame timings on existing
// and new captures. Never pool ReadPixels profiles with normal runs.
const path=process.env.SHOTS||'test-results'
const round=n=>Number(n.toFixed(1))
const comparison={}
async function measure(name,folder){
  const {result,synchronized,errors,stats}=JSON.parse(await readFile(folder+'/playback.json','utf8'))
  assert.equal(synchronized,false)
  assert.equal(result.stamp,'02:38')
  assert.deepEqual(errors,[])
  const {frames}=result
  const intervals=frames.slice(1).map(({ms},i)=>ms-frames[i].ms)
  const longest=intervals.indexOf(Math.max(...intervals))
  const [first,second]=frames
  const counts=shots.map((_,i)=>frames.filter(f=>f.shot===i).length)
  assert.deepEqual(counts,stats.counts)
  assert.ok(Math.min(...counts)>0)
  const summary={first:round(first.ms),next:round(second.ms-first.ms),second:round(second.ms),
    opening:counts[0],frames:frames.length,...distribution(intervals),max:round(intervals[longest]),
    slowestShot:frames[longest].shot,mirrors:frames.filter(f=>f.passes.mirror).length,
    firstShadow:!!first.passes.shadow,firstMirror:!!first.passes.mirror}
  if(!name.startsWith('before')){
    assert.equal(summary.firstShadow||summary.firstMirror,false)
    assert.equal(stats.cuts.length,shots.length-1)
  }
  comparison[name]=summary
}
const trials=['playback','repeat','third']
const original=process.env.BEFORE
if(original){
  if(existsSync(original+'/playback.json'))await measure('before',original)
  else for(const trial of trials)await measure('before-'+trial,original+'/'+trial)
}
for(const trial of trials)await measure(trial,path+'/'+trial)
console.table(comparison)
await writeFile(path+'/comparison.json',JSON.stringify(comparison,null,2)+'\n')
