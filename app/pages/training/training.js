const {register,api}=require('../../lib/screen')
const preview=require('../../lib/content-preview'),nav=require('../../lib/student-nav')
register({
 data:{unitPickerOpen:false,unitChoosing:false,contentRows:[],contentLoading:false,contentError:'',contentCursor:null},
 async fetchView(){
  const books=await api.get('/books'),book=books.items.find(b=>b.id===this.query.book)
  if(!book)return {view:'empty',map:{units:[]},preview:[],book:null}
  const node=book.units.find(u=>u.id===this.query.unit)||book.units[0]
  if(!node)return {view:'empty',map:{units:[]},preview:[],book}
  this.query.unit=node.id
  const words=await api.all('/words',{book_id:book.id,unit_id:node.id})
  return {view:'unit',free:true,book,node:{title:node.name,unit_id:node.id},unit:{metrics:{total:words.length}},preview:words.map(w=>({en:w.en||w.headword,zh:w.zh||w.gloss_zh,phonetic:w.phonetic||'',audio_url:w.audio_url,source_word_id:w.source_word_id})),map:{book,units:book.units.map(u=>({unit_id:u.id,title:u.name,total:u.word_count,published:true,unlocked:true}))}}
 },
 ...preview.methods,
 openCourseMatch(){wx.navigateTo({url:'/gameplay/word-match/word-match'})},
 toggleUnitMeanings(){this.setData({unitMeaningsHidden:!this.data.unitMeaningsHidden})},
 unitWordDetail(e){const id=e.currentTarget.dataset.id;if(id)wx.navigateTo({url:'/pages/dictionary/dictionary?id='+encodeURIComponent(id)})},
 openUnitPicker(){const units=this.data.map?.units||[];if(!units.length)return;const i=Math.max(0,units.findIndex(u=>u.unit_id===this.query.unit));this.setData({unitPickerOpen:true,previewUnitIndex:i,previewUnit:units[i],unitPickerBookTitle:[this.data.book.edition,this.data.book.volume].join(' · ')});nav.refresh(this);return preview.load(this,{kind:'textbook',book:this.query.book,unit:units[i].unit_id})},
 previewTrainingUnit(e){const i=Number(e.currentTarget.dataset.i),unit=this.data.map.units[i];if(!unit)return;this.setData({previewUnitIndex:i,previewUnit:unit});return preview.load(this,{kind:'textbook',book:this.query.book,unit:unit.unit_id})},
 closeUnitPicker(){preview.cancel(this);this.setData({unitPickerOpen:false,contentLoading:false});nav.refresh(this)},
 async confirmUnitPreview(){if(this.data.unitChoosing)return;const unit=this.data.map.units.find(u=>u.unit_id===this.data.previewUnit?.unit_id);if(!unit)return;this.setData({unitChoosing:true});try{this.query.unit=unit.unit_id;await this.reload();this.closeUnitPicker()}finally{this.setData({unitChoosing:false})}},
 map(){wx.navigateTo({url:'/pages/route/route?view=material&book='+encodeURIComponent(this.query.book||'')})},
 settings(){wx.navigateTo({url:'/pages/settings/settings?view=material'})},
 onUnload(){preview.cancel(this)}
})
