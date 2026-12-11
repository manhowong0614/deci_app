const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,dialogs}=require('./mini-pages.cjs')

test('recall purchase eligibility and inventory usability are independent; a purchase race refreshes without success or local debit',async()=>{
  const original={get:api.get,post:api.post,toast:wx.showToast},writes=[],toasts=[]
  let reason='NO_PRACTICE_WORDS',balance=30,reads=0
  api.get=async route=>{
    if(route==='/me')return {preferences:{}}
    assert.equal(route,'/shop/goods');reads++
    return {balance,items:[{id:'recall',category:'tool',title:'回想卡',price:18,count:2,usable:true,purchase_blocked_reason:reason}]}
  }
  api.post=async(route,body)=>{
    writes.push(route)
    if(route.endsWith('/use'))return {card:{en:'book',zh:'书'}}
    reason='NO_PRACTICE_WORDS'
    throw Object.assign(new Error('NO_PRACTICE_WORDS'),{status:409,code:'NO_PRACTICE_WORDS'})
  }
  wx.showToast=options=>toasts.push(options.title)
  try{
    const p=await open('/pages/mall/detail?id=recall')
    await p.purchase();assert.deepEqual(writes,[])
    assert.equal(p.data.selected.usable,true)
    await p.useGood();assert.equal(p.data.card.en,'book');p.reveal();assert(p.data.revealed)
    reason=null;balance=5;await p.reload();await p.purchase()
    assert.equal(writes.length,1,'normal balance rule still applies')
    balance=30;await p.reload();const before=reads
    await p.purchase()
    assert.equal(reads,before+1)
    assert.deepEqual(writes,['/shop/goods/recall/use','/shop/goods/recall/buy'])
    assert.equal(p.data.balance,30);assert.equal(p.data.selected.count,2)
    assert.equal(p.data.selected.purchase_blocked_reason,'NO_PRACTICE_WORDS')
    assert.equal(p.data.busy,false);assert.deepEqual(toasts,[])
    assert.match(dialogs.at(-1),/先完成一局有效词汇练习/)
    p.onUnload()
  }finally{api.get=original.get;api.post=original.post;wx.showToast=original.toast}
})
