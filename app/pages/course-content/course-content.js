const {register,api}=require('../../lib/screen')
const books=require('../../lib/course-books')

const study=require('./study')

register({
  ...study.methods,
  data:{view:null,cover:'',imageError:false,expandedWord:''},
  async fetchView(){
    const version=this.sequence
    const view=await books.content(this.query)
    if(version!==this.sequence)return
    if(view.book.self_study){
      const state=study.open(this,view)
      return {view:{book:view.book},...state}
    }
    this.deck=null
    const pages=(view.pages||[]).map(page=>({...page,src:page.image_url?api.resource(page.image_url):''}))
    return {view:{...view,pages},cover:books.bookCover(view.book),imageError:false,expandedWord:''}
  },
  toggleExamples(e){
    const id=e.currentTarget.dataset.id
    this.setData({expandedWord:this.data.expandedWord===id?'':id})
  },
  openUnit(e){
    wx.navigateTo({url:books.contentPage({book:this.query.book,unit:e.currentTarget.dataset.number})})
  },
  openLesson(e){
    wx.navigateTo({url:books.contentPage({book:this.query.book,unit:this.query.unit,lesson:e.currentTarget.dataset.number})})
  },
  openSection(e){
    wx.navigateTo({url:books.contentPage({book:this.query.book,section:e.currentTarget.dataset.id})})
  },
  showPage(e){
    const current=e.currentTarget.dataset.src
    const urls=this.data.view.pages.map(page=>page.src).filter(Boolean)
    if(urls.includes(current))wx.previewImage({current,urls})
  },
  pageImageError(){this.setData({imageError:true})},
  coverError(){this.setData({cover:''})}
})
