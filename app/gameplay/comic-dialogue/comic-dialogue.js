const api=require('../../lib/api')
const {guidedPage}=require('../shared/game-guide')
const route='/practice/rounds'
const game='comic-dialogue'
const idPattern=/^[\w-]{16,96}$/
const key=()=>`comic-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`

guidedPage('comic',{
  data:{loading:true,busy:false,error:'',notice:'',pending:false,limit:false,run:null,options:[],panels:[],
    reader:'',quiet:false},
  onLoad(){this.active=true;this.frames=0;return this.load(false)},
  onUnload(){this.active=false},
  retry(){return this.load(false)},
  restart(){return this.load(true)},
  async load(fresh){
    if(this.data.busy)return
    this.setData({loading:true,busy:true,error:'',notice:''})
    try{
      this.slot=this.slot||`deci.course.comic-dialogue:${api.base()}`
      this.setData({quiet:wx.getStorageSync('deci.ui.appearance')?.motion==='quiet'})
      const saved=!fresh&&!this.startKey&&wx.getStorageSync(this.slot)
      let run
      if(typeof saved==='string'&&idPattern.test(saved)){
        try{
          const current=await api.coursePreview('GET',`${route}/${saved}`)
          if(current.game===game&&current.lesson_no===1)run=current
        }catch(e){if(e.code!=='ROUND_NOT_FOUND')throw e}
      }
      if(!run){
        this.startKey=this.startKey||key()
        run=await api.coursePreview('POST',route,{lesson_no:1,mode:'sentence',game,start_key:this.startKey})
        this.startKey=null
      }
      if(!this.active)return
      if(run.game!==game||(!run.complete&&!run.item))throw new Error('没有收到漫画台词，请重试。')
      this.request=null
      wx.setStorageSync(this.slot,run.id)
      this.present(run)
    }catch(e){if(this.active)this.setData({error:e.message||'漫画暂时打不开。'})}
    finally{if(this.active)this.setData({loading:false,busy:false})}
  },
  present(run){
    const miss=run.last?.verdict==='miss'?run.last:null
    const options=(run.item?.options||[]).map(o=>({...o,miss:o.id===miss?.option_id}))
    this.setData({run,options,reader:'',panels:run.item?[{...run.item,frame:++this.frames}]:[],
      notice:miss?`这句是「${miss.chosen_zh}」，和这一格的情景不一样。`:'',pending:false,limit:false})
  },
  choose(e){
    const value=e.currentTarget.dataset.choice
    if(this.data.options.some(line=>line.id===value))return this.submit('caption',value)
  },
  explain(){
    if(this.data.run?.item&&!this.data.run.item.subtitles)return this.submit('subtitles',null)
  },
  submit(action,value){
    const {run,busy,reader,limit}=this.data
    if(!run?.item||reader||busy||limit||this.request)return
    this.request={id:run.id,item_id:run.item.id,action,value,request_key:key()}
    return this.send()
  },
  async send(){
    if(this.data.busy||!this.request)return
    const {id,...body}=this.request
    this.setData({busy:true,pending:false,notice:''})
    try{
      const run=await api.coursePreview('POST',`${route}/${id}/actions`,body)
      this.request=null
      if(!this.active)return
      this.present(run)
      if(run.last?.verdict==='matched')this.show(run.last.panel,'reaction')
    }catch(e){
      if(!this.active)return
      if(['STALE_CARDS','ROUND_COMPLETE','ROUND_NOT_FOUND'].includes(e.code)){
        this.request=null
        this.setData({busy:false})
        return await this.retry()
      }
      if(e.code==='ROUND_LIMIT'){
        this.request=null
        this.setData({limit:true,notice:'这轮操作次数已到上限，可以重新翻一册。'})
      }else this.setData({pending:true,notice:'刚才没收到回执，重试不会多算一格。'})
    }finally{if(this.active)this.setData({busy:false})}
  },
  show(panel,reader){
    if(panel)this.setData({reader,panels:[{...panel,frame:++this.frames}]})
  },
  openPanel(e){
    const panel=this.data.run?.album.find(row=>row.scene===e.currentTarget.dataset.scene)
    this.show(panel,'album')
  },
  replay(){if(this.data.reader)this.show(this.data.panels[0],this.data.reader)},
  next(){if(this.data.reader)this.present(this.data.run)},
})
