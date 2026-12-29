// Compatibility entry point for the original close-up screenshot command.
import {trails} from '../src/routes.js'
process.env.WIDTH??='1280'
process.env.HEIGHT??='800'
process.env.SHOTS??='test-results/look'
if(process.argv.length===2)process.argv.push('start','explore')
for(let i=2;i<process.argv.length;i++){
  if(Object.hasOwn(trails,process.argv[i]))process.argv[i]='trail-'+process.argv[i]
}
await import('./smoke.mjs')
