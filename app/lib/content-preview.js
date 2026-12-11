const api=require('./api')
function cancel(page){page.contentRevision=(page.contentRevision||0)+1}
function row(w,i){return {key:w.entry_id||w.word_id||w.sense_id||w.source_word_id||w.en||w.headword||String(i),en:w.en||w.headword||'',zh:w.zh||w.gloss_zh||'',phonetic:w.phonetic||w.phonetic_uk||'',sourceId:w.source_word_id||w.word_id||null}}
async function load(page,context,append=false){
  const revision=page.contentRevision=(page.contentRevision||0)+1
  page.contentContext={...context}
  const cursor=append?page.data.contentCursor:null
  page.setData({contentLoading:true,contentError:'',...(!append?{contentRows:[],contentCursor:null}:{})})
  try{
    const result=context.kind==='dictionary'
      ?await api.get('/dictionary/words',{book_slug:context.book,limit:30,cursor})
      :await api.get('/words',{book_id:context.book,unit_id:context.unit,cursor})
    if(page.disposed||page.contentRevision!==revision)return
    if(!Array.isArray(result.items))throw new Error('词表暂时无法加载，请重试')
    const items=result.items.map(row)
    page.setData({contentRows:append?page.data.contentRows.concat(items):items,contentCursor:result.next_cursor||null})
  }catch(e){
    if(!page.disposed&&page.contentRevision===revision)page.setData({contentError:e.message||'词表暂时无法加载，请重试'})
  }finally{if(!page.disposed&&page.contentRevision===revision)page.setData({contentLoading:false})}
}
const methods={
  retryContentPreview(){if(this.contentContext)return load(this,this.contentContext)},
  moreContentPreview(){if(!this.data.contentLoading&&this.data.contentCursor&&this.contentContext)return load(this,this.contentContext,true)},
  previewWord(e){const id=e.currentTarget.dataset.id;if(id)wx.navigateTo({url:'/pages/dictionary/dictionary?id='+encodeURIComponent(id)})}
}
module.exports={load,cancel,methods}
