const assert=require('node:assert/strict')
const {open,event,device,pause,api}=require('./learning-device.cjs')

// The isolated server shortens both timers. All persisted state is server-side.
async function main(){
  const p=await open('pages/garden/garden')
  const start=p.data.garden.balance
  const tab=()=>p.tabTo(event({tab:'coop'}))
  const refreshAt=async time=>{
    await pause(Math.max(0,time-p.data.garden.at)*1000+200)
    p.display()
  }
  try{
    tab()
    const seed=p.data.coop.corn.seed_price
    await p.marketAction(event({action:'buy_seed',crop:'corn'}))
    assert.equal(p.data.coop.corn.seeds,1)
    p.findCorn()
    assert.equal(p.data.plotOpen,true)
    await p.plotAction(event({action:'plant',crop:'corn'}))
    assert.equal(p.data.cornPlanted,true)
    await refreshAt(p.data.selected.ready_at)
    await p.plotAction(event({action:'harvest'}))
    tab()
    assert.equal(p.data.coop.corn.stock,4)
    await Promise.all([p.henAction(event({action:'feed'})),p.henAction(event({action:'feed'}))])
    assert.equal(p.data.coop.corn.stock,3)
    await refreshAt(p.data.garden.coop.ready_at)
    assert.equal(p.data.coop.ready,true)
    await p.henAction(event({action:'collect'}))
    assert.equal(p.data.garden.coop.eggs,1)
    await p.reload()
    const income=p.data.coop.total
    await p.henAction(event({action:'sell'}))
    assert.equal(p.data.garden.coop.eggs,0)
    assert.equal(p.data.garden.balance,start-seed+income)
    assert.equal((await api.get('/wallet')).balance,p.data.garden.balance)
  }finally{p.onUnload()}
  for(const id of ['mint','sky']){
    const detail=await open('pages/mall/detail',{id,view:'item'})
    try{
      const initial=detail.data.balance
      device.approve=false
      await detail.purchase()
      assert.equal(detail.data.balance,initial)
      device.approve=true
      await Promise.all([detail.purchase(),detail.purchase()])
      assert.equal(detail.data.balance,initial-detail.data.selected.price)
      assert.equal(detail.data.selected.count,1)
      await detail.useGood()
      assert.equal(detail.data.selected.equipped,true)
      await detail.removeLook()
      assert.equal(detail.data.selected.equipped,false)
    }finally{detail.onUnload()}
  }
  const receipt=await open('pages/mall/detail',{view:'purchases'})
  try{assert.equal(receipt.data.purchases.length,2)}finally{receipt.onUnload()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
