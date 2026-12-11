const api=require('../../lib/api')
const {guidedPage}=require('../shared/game-guide')
const route='/practice/rounds'
const game='sentence-camera'
const idPattern=/^[\w-]{16,96}$/
const key=()=>`photo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
const scenes={
  name:'？',
  canada:'🍁',
  afternoon:'☀️',
  friend:'👋',
}

guidedPage('camera',{
  data:{loading:true,busy:false,error:'',notice:'',pending:false,limit:false,run:null,mode:'compose',
    slots:[],options:[],album:[],frames:[],quiet:false},
  onLoad(){this.active=true;this.sequence=0;return this.load(false)},
  onUnload(){this.active=false},
  retry(){return this.load(false)},
  restart(){return this.load(true)},
  async load(fresh){
    if(this.data.busy)return
    this.setData({busy:true,loading:true,error:'',notice:''})
    try{
      this.slot=this.slot||`deci.course.sentence-camera:${api.base()}`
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
        run=await api.coursePreview('POST',route,{mode:'sentence',lesson_no:1,game,start_key:this.startKey})
        this.startKey=null
      }
      if(!this.active)return
      if(run.game!==game||!Array.isArray(run.album)||(!run.complete&&!run.item)){
        throw new Error('相机没有收到教材句子，请重试。')
      }
      this.request=null
      wx.setStorageSync(this.slot,run.id)
      this.present(run)
    }catch(e){if(this.active)this.setData({error:e.message||'相机暂时打不开，请重试。'})}
    finally{if(this.active)this.setData({loading:false,busy:false})}
  },
  present(run){
    const item=run.item
    const used=new Set(item?.placed.map(tile=>tile.id))
    const miss=run.last?.verdict==='miss'?run.last.option_id:''
    const slots=item?Array.from({length:item.slots},(_,index)=>({
      id:index,label:item.placed[index]?.label||'',active:index===item.placed.length,
    })):[]
    const options=item?item.options.map(tile=>({
      ...tile,used:used.has(tile.id),hinted:tile.id===item.hint,missed:tile.id===miss,
    })):[]
    this.setData({run,slots,options,frames:[],
      album:run.album.map(photo=>({...photo,symbol:scenes[photo.id]})),notice:miss?'这个词块还没轮到，再选一次。':'',
      pending:false,limit:false,mode:run.complete?'album':'compose'})
  },
  place(e){
    const value=e.currentTarget.dataset.tile
    if(!this.data.options.some(tile=>tile.id===value&&!tile.used))return
    return this.submit('place',value)
  },
  hint(){if(!this.data.run?.item?.hint)return this.submit('focus',null)},
  submit(action,value){
    const {run,busy,mode,limit}=this.data
    if(!run?.item||busy||this.request||mode!=='compose'||limit)return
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
      if(run.last?.verdict==='captured'){
        this.showPhoto(this.data.album.find(photo=>photo.id===run.last.photo_id),'capture')
      }
    }catch(e){
      if(!this.active)return
      if(['STALE_CARDS','ROUND_COMPLETE','ROUND_NOT_FOUND'].includes(e.code)){
        this.request=null
        this.setData({busy:false})
        return await this.retry()
      }
      if(e.code==='ROUND_LIMIT'){
        this.request=null
        this.setData({limit:true,notice:'这轮相机已达到操作上限，可以重新开拍。'})
      }else{
        this.setData({pending:true,notice:'刚才没收到回执，重试不会重复拍照。'})
      }
    }finally{if(this.active)this.setData({busy:false})}
  },
  showPhoto(photo,mode){
    if(photo)this.setData({mode,frames:[{...photo,frame:++this.sequence}]})
  },
  replay(){this.showPhoto(this.data.frames[0],this.data.mode)},
  next(){if(!this.data.busy)this.present(this.data.run)},
  openAlbum(){
    if(!this.data.busy&&this.data.album.length)this.setData({mode:'album',frames:[]})
  },
  openPhoto(e){
    const photo=this.data.album.find(p=>p.id===e.currentTarget.dataset.photo)
    this.showPhoto(photo,'review')
  },
})
