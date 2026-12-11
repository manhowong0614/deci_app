// Offline asset checks: runtime lookups, JS/WXS parity, covers and retired themes.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'../app')
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):[path.join(dir,e.name)])}
const source=fs.readFileSync(path.join(root,'lib/image-assets.js'),'utf8')
assert.equal(source,fs.readFileSync(path.join(root,'lib/image-assets.wxs'),'utf8'),'JS and WXS image lookups differ')
const context={module:{exports:{}}};vm.runInNewContext(source+';module.exports.paths=Object.keys(objects)',context)
const {image,paths}=context.module.exports
for(const key of paths){
 assert(!/\/(?:themes\/(?:blue|moss|orange|pink)-|skins\/|ui\/(?:blue|moss|orange|pink)\/)/.test(key),'Retired theme asset: '+key)
 assert.match(image(key),/^https:\/\//)
}
const used=new Set()
for(const file of files(root).filter(p=>/\.(js|wxml|wxs)$/.test(p)&&!p.includes('image-assets.'))){
 for(const [,key]of fs.readFileSync(file,'utf8').matchAll(/['"]((?:\/assets|\/gameplay\/assets)\/[^'"\r\n]+\.(?:jpg|png|svg|webp))['"]/g)){
  if(key.includes('{{')){
   const pattern=new RegExp('^'+key.split(/\{\{[^}]+\}\}/).map(part=>part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('[^/]+')+'$')
   const matches=files(root).filter(candidate=>pattern.test('/'+path.relative(root,candidate).replace(/\\/g,'/')))
   assert(matches.length,'Unresolved dynamic image '+key+' in '+file)
   matches.forEach(candidate=>used.add(candidate));continue
  }
  assert(image(key)||fs.existsSync(path.join(root,key)),'Unresolved image '+key+' in '+file)
  if(fs.existsSync(path.join(root,key)))used.add(path.join(root,key))
 }
}
const manifest=require('../docs/design/material-catalog-20261208/cover-sources.json')
const {cover}=require('../app/lib/material-covers')
for(const row of manifest){const expected=image(row.asset)||'https://hdjustice2026.oss-cn-shenzhen.aliyuncs.com/deci/images/'+row.sha256+path.extname(row.asset);assert.equal(cover(row.id),expected);if(fs.existsSync(path.join(root,row.asset)))used.add(path.join(root,row.asset))}
for(const src of Object.values(require('../app/lib/club-art').covers)){assert(fs.existsSync(path.join(root,src)));used.add(path.join(root,src))}
const images=files(root).filter(p=>/\.(png|jpg|jpeg|webp|svg|gif)$/.test(p))
for(const file of images)assert(used.has(file),'Unreferenced local image: '+file)
console.log('PASS '+paths.length+' remote image mappings, '+manifest.length+' book identities, '+images.length+' referenced local covers; no retired theme assets')
