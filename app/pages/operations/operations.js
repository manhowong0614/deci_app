const {register,api,confirm}=require('../../lib/screen')
const {stages,stageNames}=require('../../lib/map')

function readJSON(value,kind){
  try{return JSON.parse(value)}catch(e){throw new Error(kind+' JSON 格式有误，请检查括号、逗号和引号')}
}
function revision(value){
  if(!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value)))throw new Error('请填写有效的非负整数版本号')
  return Number(value)
}
register({
  data:{stageNames,stageIndex:0,tab:'book',bookId:'',edition:'',grade:'',volume:'',units:'',
    revision:'0',notice:'',unlocked:false},
  async fetchView(){return {}},
  credential(e){this.entered=e.detail.value},
  connect(){
    this.write=api.staffWriter(this.entered||'')
    this.entered=''
    this.setData({unlocked:true,notice:''})
  },
  disconnect(){this.write=null;this.entered='';this.setData({unlocked:false,notice:''})},
  onUnload(){this.write=null;this.entered=''},
  field(e){
    if(this.working)return
    const name=e.currentTarget.dataset.name
    this.setData({[name]:e.detail.value,notice:''})
  },
  stage(e){if(!this.working)this.setData({stageIndex:Number(e.detail.value),notice:''})},
  async tab(e){
    const tab=e.currentTarget.dataset.tab
    this.setData({tab,notice:''})
    if(tab==='rules'&&!this.data.rules)await this.loadRules()
  },
  refreshRules(){return this.loadRules()},
  async loadRules(){
    const release=await api.get('/rules/current')
    const chapters=Object.entries(release.chapters).map(([id,r])=>({id,name:id+' · '+r.name}))
    const index=Math.max(0,chapters.findIndex(c=>c.id===this.data.chapterId))
    this.setData({rules:release,chapters,ruleIndex:index})
    this.selectRule(index)
  },
  selectRule(index){
    const node=this.data.chapters[index]
    this.setData({ruleIndex:index,chapterId:node?.id||'',rule:node?JSON.stringify(this.data.rules.chapters[node.id],null,2):''})
  },
  chapter(e){if(!this.working)this.selectRule(Number(e.detail.value))},
  async send(method,path,body){
    if(!this.write)throw new Error('请先输入运营令牌')
    try{return await this.write(method,path,body)}
    catch(e){
      if(e.status===401||e.status===403){
        this.disconnect()
        throw new Error(e.status===401?'运营令牌已失效，请重新输入。':'当前凭据没有执行此操作的权限。')
      }
      if(e.code==='STALE_REVISION')throw new Error('服务端当前版本为 '+e.current_revision+'。请核对内容和版本后再提交。')
      throw e
    }
  },
  bookRequest(){
    const id=this.data.bookId.trim()
    if(!/^[a-zA-Z0-9_-]{1,100}$/.test(id))throw new Error('教材标识须为 1 至 100 位字母、数字、下划线或短横线')
    return {id,expected_revision:revision(this.data.revision)}
  },
  async save(){
    const {id,expected_revision}=this.bookRequest()
    const {grade,edition,volume,stageIndex}=this.data
    if(![edition,grade,volume].every(s=>s.trim()))throw new Error('请填写版本、年级和册次')
    const units=readJSON(this.data.units,'单元词表')
    if(!Array.isArray(units)||!units.length)throw new Error('至少需要一个教材单元')
    const saved=await this.send('PUT','/admin/books/'+id+'/draft',{expected_revision,
      stage:stages[stageIndex],grade:grade.trim(),edition:edition.trim(),volume:volume.trim(),units})
    this.setData({revision:String(saved.revision),notice:'草稿已保存 · '+id+' · 版本 '+saved.revision})
  },
  async publish(){
    const {id,expected_revision}=this.bookRequest()
    if(!expected_revision)throw new Error('请先保存草稿，或填写已保存的草稿版本')
    if(!await confirm('发布教材草稿？','将发布 '+id+' 在服务端已保存的第 '+expected_revision+' 版。','确认发布'))return
    const book=await this.send('POST','/admin/books/'+id+'/publish',{expected_revision})
    this.setData({notice:'已发布 '+book.edition+' · '+book.volume+'，共 '+book.units.length+' 个单元。'})
  },
  async publishRule(){
    if(!this.data.chapterId)throw new Error('请选择关卡')
    const rule=readJSON(this.data.rule,'关卡规则')
    if(!rule||typeof rule!=='object'||!rule.name)throw new Error('请填写完整的关卡规则')
    if(!await confirm('发布关卡规则？','后续新开的「'+rule.name+'」挑战将使用这套规则。','确认发布'))return
    const release=await this.send('POST','/admin/rules/'+this.data.chapterId+'/publish',{
      expected_version:this.data.rules.version,rule})
    this.setData({rules:release,chapters:this.data.chapters.map(c=>({...c,name:c.id+' · '+release.chapters[c.id].name})),
      rule:JSON.stringify(release.chapters[this.data.chapterId],null,2),notice:'规则已发布 · 版本 '+release.version})
  }
},['connect','tab','save','publish','publishRule','refreshRules'])
