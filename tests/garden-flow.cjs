const assert=require('node:assert/strict')
const {api,event,open,request,device,pause}=require('./learning-device.cjs')
async function main(){
  const p=await open('pages/garden/garden')
  const good=id=>p.data.garden.goods.find(item=>item.id===id)
  try{
    const start=p.data.garden.balance
    await p.plotAction(event({action:'plant',crop:'apple'}))
    assert.equal(p.data.selected.crop,'apple')
    await p.prepareInvite()
    const id=p.data.shareInvite.id
    const token=process.env.DECI_TEST_FRIEND_TOKEN
    const friend=await request('/garden/orchard/invites/'+id+'/accept',{},token)
    const farm=await request('/garden/orchard/friends/'+friend.id,null,token)
    assert.equal(farm.plots[0].id,p.data.selected.id)
    await p.plotAction(event({action:'water'}))
    await p.plotAction(event({action:'fertilize'}))
    await pause(Math.max(0,(p.data.selected.ready_at-p.data.garden.at)*1000)+150)
    p.display()
    assert.equal(p.data.selected.status,'ready')
    await p.plotAction(event({action:'harvest'}))
    assert.equal(good('apple').stock,3)
    const reserved=p.data.garden.orders.flatMap(x=>x.items).filter(x=>x.crop==='apple').reduce((n,x)=>n+x.needed,0)
    assert.equal(good('apple').reserved,reserved)
    assert.equal(good('apple').spare,Math.max(0,3-reserved))
    device.approve=false
    await p.marketAction(event({action:'sell',crop:'apple',count:3}))
    assert.ok(device.dialogs.at(-1).includes('订单还需 '+reserved+' 份'))
    assert.equal((await api.get('/garden/orchard')).balance,start)
    device.approve=true
    await p.marketAction(event({action:'sell',crop:'apple',count:1}))
    assert.equal(good('apple').stock,2)
    assert.equal(p.data.garden.balance,start+2)
    await p.marketAction(event({action:'sell',crop:'apple',count:2}))
    await p.marketAction(event({action:'buy_seed',crop:'orange'}))
    assert.equal(good('orange').seeds,1)
    assert.equal(p.data.garden.balance,start+6-good('orange').seed_price)
    await p.reload()
    assert.equal(good('apple').stock,0)
  }finally{p.onUnload()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
