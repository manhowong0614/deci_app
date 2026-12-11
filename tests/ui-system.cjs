const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'../app'),config=require('../app/app.json'),tokens=require('../app/lib/ui-tokens')
const routes=[...config.pages,...config.subPackages.flatMap(p=>p.pages.map(r=>p.root+'/'+r))]
test('all 18 game entries and service pages receive the shared design contract',()=>{
 const gameRoutes=new Set(require('../app/lib/published-games').games.map(g=>g.route.slice(1)))
 assert.match(fs.readFileSync(path.join(root,'app.wxss'),'utf8'),/templates\/deci-surface\.wxss/)
 for(const route of routes){
  const markup=fs.readFileSync(path.join(root,route+'.wxml'),'utf8')
  const css=fs.readFileSync(path.join(root,route+'.wxss'),'utf8').trimEnd()
  if(route==='pages/home/home'){assert.match(markup,/class="pet-lobby\b/);assert.match(css,/home-alive\.wxss/);continue}
  if(gameRoutes.has(route)||route==='gameplay/course-playground/course-playground'){
   assert.match(markup,/deci-play/,route);assert.match(markup,/deci-game-hud/,route)
   assert.match(markup,/deci-action/,route);assert.match(markup,/deciPalette/,route);continue
  }
  if(['pages/session/session','pages/signin/signin'].includes(route)){assert.match(fs.readFileSync(path.join(root,route+'.js'),'utf8'),/(?:redirectTo|switchTab)/);continue}
  assert.match(markup,/deci-surface/,route)
 }
 for(const route of ['pages/mall/mall','pages/mall/detail','pages/shop/shop']){
  assert.match(fs.readFileSync(path.join(root,route+'.wxml'),'utf8'),/boutique-(?:good|panel|transaction)/,route)
 }
 for(const component of ['pronounce','word-preview'])assert.match(fs.readFileSync(path.join(root,'components',component,'index.wxss'),'utf8'),/deci-components\.wxss/)
})
function luminance(hex){const c=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722}
test('page families have distinct native forest scenes, and the mascot has retina-sized frames',()=>{
 const scenery=new Map()
 for(const route of routes){
  const markup=fs.readFileSync(path.join(root,route+'.wxml'),'utf8')
  if(route==='pages/home/home'){assert.match(markup,/class="lobby-world" src="\/assets\/themes\/pet-lobby\.jpg"/);continue}
  assert.doesNotMatch(markup,/pet-lobby\.jpg/,route)
  if(!markup.includes('pet-scene-page'))continue
  assert.match(markup,/templates\/pet-scene\.wxml/,route)
  const name=markup.match(/is="forest-scene" data="\{\{name:(?:deciScene\|\|)?'([a-z]+)'/)?.[1];assert(name,route)
  assert(fs.existsSync(path.join(root,'assets/scenes',name+'.svg')),name)
  scenery.set(route,name)
 }
 assert.equal(new Set(scenery.values()).size,8)
 const primary=['library','mall','station','profile','garden','daily','settings'].map(name=>scenery.get(`pages/${name}/${name}`))
 assert.equal(new Set(primary).size,primary.length)
 assert.doesNotMatch(fs.readFileSync(path.join(root,'templates/pet-scene.wxml'),'utf8'),/pet-lobby\.jpg/)
 const png=fs.readFileSync(path.join(root,'assets/themes/xiaode-alive.png')),width=png.readUInt32BE(16),height=png.readUInt32BE(20);assert.equal(width,height*3);assert(height>=600,'Each mascot pose must remain sharp at 3x phone resolution')
})
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
test('day and night expose the same typography and accessible status colors',()=>{
 for(const theme of require('../app/lib/appearance').themes)for(const mode of ['day','night']){
  const p=theme[mode];for(const [key,value]of Object.entries(tokens))assert.equal(p[key],value,key+' '+mode)
  assert(contrast(p.paper,p.ink)>=7,'body '+mode);assert(contrast(p.key,p.keyInk)>=4.5,'action '+mode)
  for(const state of ['good','bad','hint'])assert(contrast(p[state+'-bg'],p[state+'-ink'])>=4.5,state+' '+mode)
  for(const color of ['sun','coral','mint','aqua'])assert(contrast(p[color],p.ink)>=4.5,color+' '+mode)
 }
})
test('retired 24-game covers cannot re-enter the running registry',()=>{
 const {games}=require('../app/lib/training'),{covers}=require('../app/lib/club-art')
 assert.deepEqual(games,[]);assert.deepEqual(covers,{})
})
