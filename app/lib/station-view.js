const chapters=[
  {code:'C01',title:'点亮树屋',icon:'home',intro:'沿着枝桥走上平台，给树屋挂起第一盏灯。',skill:'climb',skillName:'攀高',task:'合作出行'},
  {code:'C02',title:'做一只风铃',icon:'settings',intro:'找齐木片和铃铛，让屋檐下响起新的声音。',skill:'assemble',skillName:'组装',task:'修造布置'},
  {code:'C03',title:'帮小鸟找回家',icon:'map',intro:'认物品、读路标，陪小鸟找到溪流另一边的家。',skill:'navigate',skillName:'辨路',task:'线索调查'}
]
const taskKinds=[
  {id:'route',title:'合作出行',icon:'map',intro:'读懂路标，连好路线，把篮子送到目的地。',gate:'点亮树屋'},
  {id:'build',title:'修造布置',icon:'settings',intro:'观察部件与位置，把小物件放到合适的地方。',gate:'做一只风铃'},
  {id:'investigate',title:'线索调查',icon:'search',intro:'观察不同线索，用证据找出共同指向的对象。',gate:'帮小鸟找回家'}
]
const levels={learned:'已学会',helping:'会帮忙',independent:'能独当一面'}
function nextActivity(h,plans){
  if(!h.adopted)return h.eligible?{title:'接小得回家吧',detail:'你已具备领养资格。从第一盏树屋灯开始，留下共同的成长。',label:'接小得回家',action:'adopt'}:{title:'先留下一次学习足迹',detail:'完成一局有效教材练习，就能领养小得，一起开启树屋故事。',label:'去教材练一局',action:'learn'}
  if(h.active_session)return {title:'小得还在原地等你',detail:'上次的题组或任务草稿都还在，继续原来的进度就好。',label:'继续上次进度',action:'resume'}
  const state=h.story_status?.state,plan=plans.find(p=>p.status==='active')
  if(state==='ready'&&plan)return {title:plan.steps?.[plan.stage]||plan.title,detail:plan.title+' · 第 '+(plan.stage+1)+' 阶段'+(h.story_status.count?' · '+h.story_status.count+' 题':''),label:'和小得开始这一段',action:'openStory'}
  const available=plans.find(p=>p.status==='available')
  if(state==='choose'&&available)return {title:'新故事，准备出发',detail:available.intro,label:'开启「'+available.title+'」',action:'choosePlan',id:available.code}
  const wait=h.story_status?.next_day?'下一段故事 '+h.story_status.next_day+' 可继续。':''
  if(state==='no_items')return {title:'多学几个词，再来帮小得',detail:'当前教材暂缺匹配的已学题。已有成果会保留，先回教材积累一点本领。',label:'去教材补练',action:'learn'}
  if(state==='paused')return {title:'故事暂时休息一下',detail:'内容正在维护，原有进度已保留。可以先回教材继续练习。',label:'回教材练习',action:'learn'}
  if((h.board||[]).length)return {title:h.day_counted?'今天已成长，还能一起玩':'用学过的词，做点小事',detail:wait+'任务板有 '+h.board.length+' 张可选任务，去看看今天能帮什么忙。',label:'逛逛任务板',action:'tasks'}
  return {title:state==='completed'?'三份故事，都成为了回忆':state==='attempts_finished'?'今天先练到这里':h.day_counted?'今天的成长，已经收好':'和小得一起积累本领',detail:wait+'常驻任务会根据学过的词和已得本领开放，继续教材学习也很好。',label:'回教材学一会儿',action:'learn'}
}
function stationView(h){
  const authored=require('./companion-copy').labels
  h={...h,plans:(h.plans||[]).map(authored),board:(h.board||[]).map(authored),projects:(h.projects||[]).map(authored),awards:(h.awards||[]).map(authored)}
  const awards=h.awards||[],types=h.types||[]
  const plans=(h.plans||[]).map((p,i)=>({...chapters.find(c=>c.code===p.code),...p,chapter:String(i+1).padStart(2,'0'),stepsView:(p.steps||[]).map((label,i)=>({label,done:i<p.stage,current:i===p.stage&&p.status==='active'}))}))
  const skills=chapters.map((c,i)=>({...c,learned:!!h.skills?.[c.skill],levelText:levels[h.skills?.[c.skill]?.level]||'还在成长',gate:'完成第 '+(i+1)+' 章后学会'}))
  const board=(h.board||[]).map(card=>({...card,icon:taskKinds.find(k=>k.id===card.type)?.icon||'map'}))
  const projects=(h.projects||[]).map(p=>({...p,stageRows:(p.stages||[]).map((label,i)=>({label,done:i<(p.slots||[]).length,current:i===(p.slots||[]).length&&!p.finished_at})),progress:(p.slots||[]).length}))
  const project=projects.find(p=>p.selected&&!p.finished_at)
  const next=nextActivity({...h,board},plans)
  return {...h,days:h.days||0,awards,plans,board,types,projects,next,
    journeyDone:plans.reduce((n,p)=>n+Math.min(3,p.stage||0),0),
    skillsList:Object.values(h.skills||{}).map(s=>({...s,levelText:levels[s.level]})),skillCards:skills,
    taskKinds:taskKinds.map(k=>({...k,unlocked:types.includes(k.id)})),
    chapters:plans.length?plans:chapters.map((c,i)=>({...c,chapter:String(i+1).padStart(2,'0'),status:'locked'})),
    collection:chapters.map(c=>({...c,earned:plans.some(p=>p.code===c.code&&p.status==='completed'),artifact:plans.find(p=>p.code===c.code)?.artifact||({C01:'树屋首灯',C02:'屋檐风铃',C03:'窗边鸟巢牌'}[c.code])})),
    destinations:[{id:'story',title:'成长故事',icon:'book',detail:plans.length?plans.filter(p=>p.status==='completed').length+' / 3 章完成':'三段树屋冒险'},
      {id:'tasks',title:'常驻任务',icon:'map',detail:board.length?board.length+' 张任务可选':types.length?'去看看匹配任务':'随故事逐步开放'},
      {id:'projects',title:'树屋工程',icon:'home',detail:project?project.title+' · '+project.progress+' / 2':h.projects_unlocked?'挑一项树屋工程':'完成三章故事后开放'},
      {id:'history',title:'成长册',icon:'notebook',detail:(h.days||0)+' 个成长日 · '+awards.length+' 件成果'}],
    message:!h.adopted?'我是小得。想不想一起把这间树屋，慢慢变成我们的家？':h.day_counted?'今天已经一起向前走了一步。不着急，我们还可以逛逛树屋。':h.active_session?'我把上次的进度好好收着呢，准备好了就一起继续吧。':'带上学过的词，今天也一起完成一件小事吧。',
    souvenirs:Object.entries(h.keepsake_options||{}).map(([type,options])=>({type,title:taskKinds.find(k=>k.id===type)?.title||type,options})),
    claimed:Object.values(h.keepsakes||{}).filter(Boolean)}
}
module.exports={stationView}
