// Offline delivery checks. Native WXML/WXSS compilation is a separate step.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'../app')
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):[path.join(dir,e.name)])}
const all=files(root)
for(const file of all.filter(f=>/\.(js|json|wxml|wxss)$/.test(f))){
 const bytes=fs.readFileSync(file);assert(!bytes.subarray(0,3).equals(Buffer.from([239,187,191])),'UTF-8 BOM: '+file)
 const text=bytes.toString('utf8')
 if(file.endsWith('.json'))JSON.parse(text)
 if(file.endsWith('.js'))cp.execFileSync(process.execPath,['--check',file],{stdio:'pipe'})
 if(/\.(wxml|wxss)$/.test(file))for(const match of text.matchAll(/(?:src\s*=\s*|@import\s*)(["'])([^"']+)\1/g)){
  const target=match[2];if(target.includes('{{')||/^(https?:|data:)/.test(target))continue
  assert(fs.existsSync(target.startsWith('/')?path.join(root,target):path.resolve(path.dirname(file),target)),'Missing local resource: '+target+' in '+file)
 }
}
const config=JSON.parse(fs.readFileSync(path.join(root,'app.json')))
for(const route of [...config.pages,...(config.subPackages||[]).flatMap(p=>p.pages.map(r=>p.root+'/'+r))])for(const ext of ['js','json','wxml'])assert(fs.existsSync(path.join(root,route+'.'+ext)),'Missing page: '+route+'.'+ext)
assert(fs.readFileSync(path.join(root,'pages/session/session.js'),'utf8').includes("wx.redirectTo({url:'/gameplay/word-match/word-match'"),'Legacy scene entry must redirect to the gameplay package')
const size=group=>group.reduce((s,f)=>s+fs.statSync(f).size,0),game=all.filter(f=>f.startsWith(path.join(root,'gameplay')+path.sep)),main=all.filter(f=>!game.includes(f))
assert(size(main)<2*1024*1024,'Main package over 2 MiB');assert(size(game)<2*1024*1024,'Game package over 2 MiB')
console.log('PASS source syntax, JSON, UTF-8, routes, local resources and legacy scene forwarding')
console.log('Main '+size(main)+' bytes; gameplay '+size(game)+' bytes')
