const {test}=require('node:test')
const assert=require('node:assert/strict')
const {sequence,advance,progress}=require('../app/core/training')
const study=require('../app/core/study')
const {kit}=require('../app/core/ui')

test('从旧的组内回忆进入阅读，保留原有答题记录，翻词不清除错词或计为答对',()=>{
  const item={en:'foot',zh:'脚'}
  const s=study.empty()
  const due=Math.floor(Date.now()/1000)+600
  const attempt={skill:'拼写',mode:'spell',answer:'foo',ok:false,due}
  s.session={...study.begin('new',[item],1),phase:8,attempt}
  const g=study.startReading(s,'new',item)
  assert.equal(g.phase,5)
  assert.equal(g.reading,true)
  const r=s.words[study.canonical(item)]
  assert.equal(r.nextAt,due)
  study.read(s,g,false)
  study.read(s,g,false)
  assert.equal(r.nextAt,due)
  assert.equal(r.errors.拼写.answer,'foo')
  assert.equal(r.streak,0)
  assert.deepEqual(r.skills,{拼写:[0,1]})
  assert.equal(s.days[study.day()].learn.length,1)
})

test('底栏只渲染图标，保留三个入口的朗读名称和当前状态',()=>{
  for(const night of [true,false])for(const id of [1,17,37]){
    const bar=kit(night).tabs(id)
    assert.deepEqual(bar.nodes.map(x=>x.a),['1','17','37'])
    assert.deepEqual(bar.nodes.map(x=>x.label.split('，')[0]),['今日','词库','我的'])
    assert.ok(bar.nodes.find(x=>x.a===String(id)).label.includes('已选中'))
    assert.doesNotMatch(JSON.stringify(bar),/"text":"(今日|词库|我的)"/)
  }
})

test('一至五词分组交替出现，每个有题的词只考一次，限读词不出题',()=>{
  for(let n=1;n<=5;n++)for(let mask=0;mask<2**n;mask++){
    const refs=Array.from({length:n},(_,i)=>({task:!!(mask&(1<<i))}))
    const group=study.begin('new',refs,1)
    const steps=sequence(group,refs)
    group.drill={steps,cursor:0,refs}
    const seen=new Set(),tested=new Set()
    while(group.phase!==13){
      const {index:i}=group
      if(group.phase===5){
        assert(!seen.has(i))
        seen.add(i)
      }else{
        assert.equal(group.phase,7)
        assert(seen.has(i)&&!tested.has(i)&&refs[i].task)
        tested.add(i)
        assert.deepEqual(progress(group),[tested.size,refs.filter(x=>x.task).length])
        group.phase=8
        group.attempt={ok:true}
      }
      advance(group,false)
    }
    assert.equal(group.results.length,n)
    assert.equal(tested.size,refs.filter(x=>x.task).length)
    assert(group.results.every(x=>refs[x.index].task?x.grade===2:x.grade===null))
  }
})

test('熟词跳过回忆，旧组从第四词接续，复练单独结算',()=>{
  const refs=Array.from({length:5},()=>({task:true}))
  const g=study.begin('new',refs,1)
  g.index=3
  g.results=[{index:0,grade:2,skipped:true}]
  g.drill={steps:sequence(g,refs),cursor:0,refs}
  advance(g,true)
  assert.equal(g.index,1)
  assert.equal(g.phase,7)
  assert.deepEqual(g.drill.steps.filter(s=>s.phase===7).map(s=>s.i),[1,2,4])
  const first=JSON.stringify(g.results)
  Object.assign(g.drill,{steps:[{phase:7,i:1}],cursor:0,extra:[]})
  g.attempt={ok:true}
  g.phase=8
  advance(g)
  assert.equal(g.phase,13)
  assert.equal(JSON.stringify(g.results),first)
  assert.equal(g.drill.extra.length,1)
})

