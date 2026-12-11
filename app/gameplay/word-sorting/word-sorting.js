const api=require('../../lib/api')
const {guidedPage}=require('../shared/game-guide')
const route='/sorting/rounds'
const game='word-sorting'
const idPattern=/^[\w-]{16,96}$/
const key=()=>`shelf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
const symbols={animals:'🐾',colours:'🎨',numbers:'123'}

guidedPage('sorting',{
  data:{loading:true,busy:false,error:'',notice:'',pending:false,limit:false,run:null,selected:'',selectedLabel:'',
    shelves:[],quiet:false},
  onLoad(){this.active=true;return this.load(false)},
  onUnload(){this.active=false},
  retry(){return this.load(false)},
  restart(){return this.load(true)},
  async load(fresh){
    if(this.data.busy)return
    this.setData({loading:true,busy:true,error:'',notice:''})
    try{
      this.slot=this.slot||`deci.course.word-sorting:${api.base()}`
      this.setData({quiet:wx.getStorageSync('deci.ui.appearance')?.motion==='quiet'})
      const saved=!fresh&&!this.startKey&&wx.getStorageSync(this.slot)
      let run
      if(typeof saved==='string'&&idPattern.test(saved)){
        try{
          const current=await api.coursePreview('GET',`${route}/${saved}`)
          if(current.game===game)run=current
        }catch(e){if(e.code!=='ROUND_NOT_FOUND')throw e}
      }
      if(!run){
        this.startKey=this.startKey||key()
        run=await api.coursePreview('POST',route,{start_key:this.startKey})
        this.startKey=null
      }
      if(!this.active)return
      if(run.game!==game||!Array.isArray(run.shelves)||!Array.isArray(run.cards)){
        throw new Error('分类屋没有收到词卡，请重试。')
      }
      this.request=null
      wx.setStorageSync(this.slot,run.id)
      this.present(run)
    }catch(e){if(this.active)this.setData({error:e.message||'分类屋没有打开。'})}
    finally{if(this.active)this.setData({loading:false,busy:false})}
  },
  present(run){
    const last=run.last
    const miss=last?.verdict==='miss'
    const progress=run.shelves.map(shelf=>({...shelf,symbol:symbols[shelf.id],
      blanks:shelf.capacity-shelf.items.length,miss:miss&&last.shelf===shelf.id,
      items:shelf.items.map(word=>({...word,landed:last?.verdict==='stored'&&last.card===word.id}))}))
    const notice=miss?`${last.label} 是「${last.zh}」。留在桌上，再想想放哪个柜子。`:
      last?.verdict==='stored'&&!run.complete?`收好啦！${last.label} · ${last.zh}`:''
    this.setData({run,shelves:progress,notice,pending:false,limit:false,selected:miss?last.card:'',selectedLabel:miss?last.label:''})
  },
  pick(e){
    if(this.data.busy||this.request||this.data.limit)return
    const item=this.data.run?.cards.find(card=>card.id===e.currentTarget.dataset.card)
    if(item)this.setData({selected:item.id,selectedLabel:item.label,notice:'',
      shelves:this.data.shelves.map(shelf=>shelf.miss?{...shelf,miss:false}:shelf)})
  },
  file(e){
    const {run,busy,limit,selected}=this.data
    if(!run||run.complete||busy||limit||this.request)return
    const shelf=e.currentTarget.dataset.shelf
    if(!run.shelves.some(bin=>bin.id===shelf))return
    if(!selected){this.setData({notice:'先点一张英文卡，再选它要进的柜子。'});return}
    this.request={id:run.id,card:selected,shelf,request_key:key()}
    return this.send()
  },
  async send(){
    if(this.data.busy||!this.request)return
    const {id,...body}=this.request
    this.setData({busy:true,pending:false,notice:''})
    try{
      const run=await api.coursePreview('POST',`${route}/${id}/actions`,body)
      this.request=null
      if(this.active)this.present(run)
    }catch(e){
      if(!this.active)return
      if(['STALE_CARDS','ROUND_COMPLETE','ROUND_NOT_FOUND'].includes(e.code)){
        this.request=null
        this.setData({busy:false})
        return await this.retry()
      }
      if(e.code==='ROUND_LIMIT'){
        this.request=null
        this.setData({limit:true,notice:'这轮操作次数已到上限，可以再收纳一轮。'})
      }else this.setData({pending:true,notice:'刚才没收到回执，可以重试这次收纳。'})
    }finally{if(this.active)this.setData({busy:false})}
  },
})
