const {image}=require('../app/lib/image-assets')
const assert=require('node:assert/strict')
const {api,open,tap,dialogs}=require('./mini-pages.cjs')
const other=require(process.env.DECI_TEST_ANSWERS).other_token
async function main(){
 await api.useDevelopmentToken(process.env.DECI_TEST_TOKEN)
 const settings=await open('/pages/settings/settings?view=appearance')
 assert.equal(settings.data.themes.length,1)
 for(const theme of ['green'])for(const light of ['day','night']){
  await settings.look(tap({field:'themeId',value:theme}));await settings.look(tap({field:'light',value:light}))
  const prefs=(await api.get('/me')).preferences
  assert.equal(prefs.theme,theme);assert.equal(prefs.light,light)
  const home=await open('/pages/home/home'),station=await open('/pages/station/station'),shop=await open('/pages/shop/shop')
  assert.equal(home.data.themeId,theme);assert.equal(home.data.light,light)
  assert.equal(station.data.themeId,theme);assert.equal(station.data.light,light)
  assert.equal(shop.data.themeId,theme);assert.equal(shop.data.light,light)
  assert.equal(shop.data.balance,(await api.get('/me')).balance)
  const scroll=wx.pageScrollTo
  try{let anchor;wx.pageScrollTo=details=>{anchor=details.selector};shop.viewLedger();assert.equal(anchor,'#coin-ledger')}finally{wx.pageScrollTo=scroll}
  assert.equal(home.data.skinScene,image('/assets/themes/green-'+light+'.jpg'))
  home.toggleCatalog();assert.equal(home.data.catalogExpanded,true)
  home.filterGames(tap({category:'W'}));assert.equal(home.data.catalogItems.length,6)
  home.onUnload();station.onUnload();shop.onUnload()
 }
 await api.signOut();await api.useDevelopmentToken(other)
 const otherHome=await open('/pages/home/home');assert.equal(otherHome.data.themeId,'green');assert.equal(otherHome.data.light,'day')
 await api.signOut();await api.useDevelopmentToken(process.env.DECI_TEST_TOKEN)
 const restored=await open('/pages/home/home');assert.equal(restored.data.themeId,'green');assert.equal(restored.data.light,'night')
 assert.deepEqual(dialogs,[]);settings.onUnload();otherHome.onUnload();restored.onUnload()
 console.log('PASS default day/night theme, persistence, account isolation, wallet and game catalog')
}
main().catch(error=>{console.error(error);process.exitCode=1})
