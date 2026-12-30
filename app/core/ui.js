const {cover:originalCover}=require('../lib/material-covers')
const atlas=require('./icons')
const {image}=require('../lib/image-assets')
const {span}=require('./learning')
const {week,day}=require('./study')
function children(content){
  return [content].flat(5).filter(x=>x!==false&&x!=null&&x!=='').map((x,key)=>
    typeof x==='object'?{...x,key}:{key,c:'dc-text',text:String(x)})
}
function v(classes,body,action,style){
  const c=(classes+(action?' go a':'')).trim().split(/ +/).map(x=>'dc-'+x).join(' ')
  const out={c}
  if(action)out.a=String(action)
  if(style)out.s=style
  if(Array.isArray(body)||body&&typeof body==='object')out.nodes=children(body)
  else out.text=body==null||body===false?'':String(body)
  return out
}
const rpx=n=>Math.round(n*750/390)+'rpx'
function kit(night,failedCovers){
  function ic(name,size=18,tone='ink',action){
    const i=atlas.names.indexOf(name)
    const colour={ink:night?2:0,key:night?3:1,muted:night?5:4,lit:night?0:2,gold:3,white:2}[tone]
    const len=rpx(size*10/9)
    const node=v('svg','',null,'width:'+len+';height:'+len)
    node.icon='width:800%;height:'+atlas.rows*600+'%;left:-'+(i%8)*100+'%;top:-'+(Math.floor(i/8)+colour*atlas.rows)*100+'%'
    if(action){
      const hit=v('hitTarget',node,action)
      hit.label=({pen:'我的笔记',calendar:'学习记录',save:'收藏',saved:'取消收藏',sound:'播放发音',tune:'学习计划',back:'上个月',next:'下个月',minus:'减少',plus:'增加'})[name]||name
      return hit
    }
    return node
  }
  function mark(size,inverse=false){
    const len=rpx(size)
    const node=v('svg','',null,'width:'+len+';height:'+len)
    const theme=night?'night':'day'
    node.brand=image('/assets/brand/rixing-'+theme+(inverse?'-inverse':'')+'.png')
    return node
  }
  const space=v('spacer'),pad=b=>v('pad',b),flex=b=>v('flex',b),mid=b=>v('center',b)
  const k=s=>v('k',s),gold=s=>v('gold',s),mut=s=>v('muted',s),note=s=>v('note',s)
  const bt=(a,b)=>v('between',[v('left',a),v('right',b)])
  const card=(b,c='')=>v('card '+c,b),line=(b,a)=>v('line',b,a),en=s=>v('en',s)
  const label=(l,r='',action)=>v('label',[l,v('muted',[r,action&&ic('next',13,'key')],action)])
  const title=(t,sub)=>v('title',[sub&&k(sub),v('h1',t)])
  const header=h=>v('top',h?v('back',[ic('back',21),h],'back'):'')
  const buttons=(...pairs)=>v('actions',pairs.filter(Boolean).map(([act,t],i,arr)=>v('btn'+(i===arr.length-1?' dark':''),t,act)))
  const actions=(...pairs)=>[space,buttons(...pairs)]
  const tabs=n=>v('tabs',[[1,'house','今日'],[17,'shelf','词库'],[37,'profile','我的']].map(([id,shape,title])=>{
    const icon=v('navIcon '+shape,[v('first'),v('second'),shape==='shelf'&&v('third')])
    const item=v('tab'+(n===id?' on':''),[icon,n===id&&v('navDot')],id)
    item.label=title+(n===id?'，已选中':'')
    return item
  }))
  function row(action,t,r,i,sub){
    return v('row',[i&&ic(i,19),v('trim',[t,sub&&v('small',sub)]),v('meta',[r,action&&ic('next',15,'muted')])],action)
  }
  const rows=(arr,thin=false)=>v('rows'+(thin?' thin':''),arr.map(x=>row(...x)))
  const stats=(arr,c='')=>v('stat '+c,arr.map(([n,t,a])=>v('cell',[v('strong',n),v('span',t)],a)))
  const bar=p=>v('bar',v('i','',null,'width:'+Math.max(0,Math.min(100,p||0))+'%'))
  const track=(n,total,t)=>v('track',[bt(k(t),[n,v('small text',' / '+total)]),bar(total?100*n/total:0)])
  const dots=s=>v('week',week().map((d,i)=>v(d===day()?'now':s.days[d]?'hit':'dayDot',['MTWTFSS'[i],v('b')],15)))
  const seg=(ar,pos)=>v('segment',ar.map(([t,a],i)=>v(i===pos?'on':'option',t,a)))
  const check=yes=>v('check'+(yes?' on':''),yes?ic('check',13,'lit'):'')
  const choice=(a,t,sub,yes)=>v('choice'+(yes?' selected':''),[v('trim',[v('h3',t),sub&&mut(sub)]),check(yes)],a)
  const grid=ar=>v('grid',ar.map(([a,i,t,d])=>v('card',[ic(i,23,'key'),t,v('small',d)],a)))
  function cover(b){
    // Saved plans can predate the edition's original cover.
    const url=originalCover(b.id)||b.cover
    if(url&&!failedCovers?.has(url)){
      return {...v('cover printed'),cover:url,label:b.title+'封面'}
    }
    return v('cover placeholder',ic('book',21,'muted'))
  }
  const book=(b,desc,progress,a=3)=>v('card feature',[cover(b),v('trim',[v('h2',b.title),mut(desc),progress!=null&&bar(progress)])],a)
  const search=(name,hint,value)=>v('finder',[ic('search',18,'muted'),{c:'dc-trim',field:name,value:value||'',hint}])
  const cols=(values,labels,h)=>v('columns',values.map((x,i)=>v(h===i?'strong':'column',[x,v('b','',null,'height:'+rpx(77*x/Math.max(1,...values))),labels[i]])))
  const wave=()=>v('wave',[5,9,14,10,24,37,24,16,34,50,57,32,20,14,26,19,11,18,31,43,32,28,46,36,28,16,9,19,28,11,6].map(x=>v('i','',null,'height:'+rpx(x))))
  const sound=()=>v('audio',[v('sound',ic('sound',28,'lit')),mut('点击重听')],'sound')
  const term=w=>[v('big'+(w.en.length>14?' compact':w.en.length>10?' medium':''),w.en),
    (w.audio||w.ipa)&&v('phon',[w.audio&&v('pill',[/gb|uk/i.test(w.locale)?'英':/us/i.test(w.locale)?'美':'',ic('sound',15,'muted')],'sound'),w.ipa&&'/'+w.ipa.replace(/^\/|\/$/g,'')+'/'])]
  const pair=(l,r)=>v('pair',[l,v('small',r)])
  function sentence(e,target,action='example'){
    if(!e)return []
    const word=e.form||target
    const hit=span(e.en,word)
    const end=hit&&hit.start+hit.term.length
    const text=!hit?e.en:[e.en.slice(0,hit.start),v('b text',hit.term),
      e.sharedEnd>0&&v('shared text',e.en.slice(end,e.sharedEnd)),e.en.slice(e.sharedEnd||end)]
    return [v('example',text,e.audio?action:null),v('trans',e.zh)]
  }
  const meaning=w=>v('def',[w.pos&&v('i text',w.pos),w.zh])
  const toggle=yes=>v('switch'+(yes?'':' off'),v('i'))
  return {v,ic,mark,space,pad,flex,mid,k,gold,mut,note,bt,card,line,en,label,title,header,buttons,actions,tabs,row,rows,stats,bar,track,dots,seg,check,choice,grid,cover,book,search,cols,wave,sound,term,pair,sentence,meaning,toggle}
}
module.exports={kit,children,atlas}
