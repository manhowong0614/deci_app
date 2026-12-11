const assert=require('node:assert/strict')
const {api,open,tap,dialogs,navigate}=require('./mini-pages.cjs')
const personal=require('../app/lib/personal')
let identity='first',loginCount=0
wx.login=({success})=>{loginCount++;success({code:identity})}
wx.navigateBack=()=>{}
wx.showActionSheet=({success})=>success({tapIndex:1})
const pages=[]
async function page(url){const p=await open(url);pages.push(p);return p}
async function main(){
  assert.equal((await page('/pages/home/home')).data.guestPreview,true)
  assert.equal((await page('/pages/profile/profile')).data.guest,true)
  await page('/pages/account/account?view=terms')
  await page('/pages/account/account?view=privacy')
  assert.equal(loginCount,0)
  const signin=await page('/pages/home/home');signin.openSignin()
  await signin.confirmAuth();assert(signin.data.authError)
  signin.toggleAuthAgreement();await signin.confirmAuth();assert.equal(signin.data.authError,'');assert.equal(signin.data.authOpen,false)
  const settings=await page('/pages/settings/settings')
  await settings.chooseAvatar();assert.equal(settings.data.me.avatar,'owl')
  const modal=wx.showModal
  wx.showModal=opts=>opts.editable?opts.success({confirm:true,content:'学词小鹿'}):modal(opts)
  await settings.nickname();assert.equal(settings.data.me.nickname,'学词小鹿')
  await settings.sound({...tap({id:'game_sound'}),detail:{value:false}})
  await settings.goal();assert.equal(settings.data.prefs.daily_goal,10)
  await settings.savePreference('daily_goal',20)
  await settings.voice();assert.equal(personal.cache().voice_style,'bright')
  assert.equal(personal.cache().game_sound,false)
  assert.equal(personal.cache().daily_goal,20)
  const profile=await page('/pages/profile/profile')
  assert(profile.data.stats.learned>=6);assert.equal(profile.data.stats.streak,1)
  const feedback=await page('/pages/account/account?view=feedback')
  feedback.input({...tap({key:'message'}),detail:{value:'建议增加更多练习'}})
  await feedback.send();assert(feedback.data.receipt.id)
  const closure=await page('/pages/account/account?view=close_account')
  wx.showModal=opts=>opts.success({confirm:false})
  await closure.closeAccount();assert(!closure.data.receipt)
  wx.showModal=modal
  await closure.closeAccount();assert(closure.data.receipt.id)
  assert.equal((await api.get('/me')).nickname,'学词小鹿')
  let subscriptions=0
  wx.requestSubscribeMessage=opts=>{subscriptions++;opts.success({[opts.tmplIds[0]]:'reject'})}
  await settings.reminder();assert.equal((await api.get('/me/reminder')).scheduled,false)
  wx.requestSubscribeMessage=opts=>{subscriptions++;opts.success({[opts.tmplIds[0]]:'accept'})}
  await settings.reminder();assert.equal(settings.data.reminder.scheduled,true)
  await settings.reminder();assert.equal(subscriptions,2)
  assert.equal(dialogs.length,2)
  assert(dialogs.every(text=>text.includes('学习提醒')))
  dialogs.length=0
  const host=await page('/pages/friends/friends')
  const before=await api.get('/me'),overview=await api.get('/me/overview')
  await host.create();assert.equal(host.data.duel.total,5)
  const share=host.onShareAppMessage(),deck=[]
  for(let i=0;i<5;i++){
    const q=host.data.duel.current;deck.push(q)
    await host.answer(tap({id:q.choices[0].id}))
  }
  assert.equal(host.data.duel.finished,false)
  assert.equal(host.data.duel.friend_score,null)
  assert.deepEqual(await api.get('/me/overview'),overview)
  assert.equal((await api.get('/me')).balance,before.balance)
  assert.deepEqual((await api.get('/me')).growth,before.growth)
  await api.signOut();assert.equal(personal.cache().daily_goal,10)
  await assert.rejects(api.get('/me'),e=>e.code==='LOGIN_REQUIRED')
  identity='second';await api.signIn(true)
  const other=await page('/pages/settings/settings')
  assert.equal(other.data.prefs.game_sound,true)
  assert.equal(other.data.prefs.daily_goal,10)
  assert.equal(personal.cache().game_sound,true)
  const guest=await page(share.path);assert.equal(guest.data.duel,null)
  await guest.accept()
  for(const q of deck){
    assert.deepEqual(guest.data.duel.current,q)
    await guest.answer(tap({id:q.choices[0].id}))
  }
  assert.equal(guest.data.duel.finished,true)
  assert.equal(guest.data.duel.score,guest.data.duel.friend_score)
  const partner=await page('/pages/account/account?view=partner')
  partner.setData({plan:{name:'测试联系人',wechat:'test_plan_contact',note:'希望合作开展教学'},selectedChannels:{school:true},adult:true,terms:true})
  await partner.send();assert(partner.data.receipt.id)
  await api.signOut();identity='first';await api.signIn(true)
  const restored=await page('/pages/settings/settings')
  assert.equal(restored.data.me.nickname,'学词小鹿')
  assert.equal(restored.data.me.avatar,'owl')
  assert.equal(restored.data.prefs.daily_goal,20)
  assert.equal(restored.data.prefs.game_sound,false)
  assert.deepEqual(dialogs,[])
  console.log('PASS guest, consent, profile, isolated preferences, overview, support, closure, reminders, five-question duel and relogin')
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{for(const p of pages)p.onUnload?.()})
