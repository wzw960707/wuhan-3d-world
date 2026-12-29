// Landscape and mobile previews use the same production server and assertions.
process.env.WIDTH??='1440'
process.env.HEIGHT??='900'
process.env.SHOTS??='test-results/view'
if(process.argv[2]!=='start')process.argv.splice(2,0,'start')
await import('./smoke.mjs')
