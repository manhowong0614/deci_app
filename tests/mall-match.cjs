const assert=require('node:assert/strict')
const {api,open,device}=require('./learning-device.cjs')
async function main(){
  const p=await open('gameplay/word-match/word-match',{mode:'textbook',book:process.env.DECI_TEST_BOOK})
  try{
    await p.refreshCompass()
    const id=p.data.round.id
    assert.equal(p.data.compassCount,0)
    await p.useCompass()
    assert.match(device.target,/match_hint&from=match/)
    p.onHide()
    const shop=await open('pages/mall/detail',{view:'item',id:'match_hint',from:'match'})
    const item=shop.data.selected
    assert.equal(item.after,30-item.price)
    device.approve=false
    await shop.purchase()
    assert.equal((await api.get('/shop/goods')).balance,30)
    device.approve=true
    await Promise.all([shop.purchase(),shop.purchase()])
    assert.equal(shop.data.selected.count,item.quantity)
    assert.equal(shop.data.balance,30-item.price)
    await shop.useGood()
    assert.equal(device.target,'back')
    shop.onUnload()
    await p.onShow()
    assert.equal(p.data.round.id,id)
    await p.useCompass()
    assert.equal(p.data.compassCount,item.quantity-1)
    assert.equal(Object.keys(p.data.compassMarked).length,2)
    await p.useCompass()
    await p.refreshCompass()
    assert.equal(p.data.compassCount,item.quantity-1)
    assert.equal(p.data.compassActive,true)
  }finally{p.onUnload()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
