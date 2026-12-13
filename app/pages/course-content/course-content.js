const {register,api}=require('../../lib/screen')
const books=require('../../lib/course-books')

register({
  data:{view:null,cover:'',imageError:false},
  async fetchView(){
    const view=await books.content(this.query)
    const pages=(view.pages||[]).map(page=>({...page,src:page.image_url?api.resource(page.image_url):''}))
    return {view:{...view,pages},cover:books.bookCover(view.book),imageError:false}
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
