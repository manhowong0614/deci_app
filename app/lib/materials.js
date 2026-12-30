// These are navigation labels. Book IDs, editions, volumes and units come from the catalogues.
const goalNames={primary:'小学同步教材',junior:'初中同步教材',senior:'高中同步教材'}
const school=['primary','junior','senior']
const {cover}=require('./material-covers')
const coursePattern = /选择性必修|选修|必修/
const gradePattern = /(?:[一二三四五六七八九十]+|\d+)年级/
const termPattern = /上册|下册|全一册|全册/
// These exact slugs identify the older imported school wordbooks, not the
// current curriculum. A newly imported edition must have its own slug.
const legacyWordbook = /^(?:PEPXiaoXue[3-6]_[12]|PEPChuZhong(?:[78]_[12]|9_1)|WaiYanSheChuZhong_[1-6]|(?:PEPGaoZhong|BeiShiGaoZhong)_(?:[1-9]|1[01]))$/

function volumeDetails(title, gradeLabel = '') {
  const grade = (gradeLabel.match(/高[一二三]年级/) || gradeLabel.match(gradePattern) || title.match(gradePattern) || [])[0] || ''
  const course = (title.match(coursePattern) || [])[0] || ''
  const term = (title.match(termPattern) || [])[0]
  // Only shorten titles whose entire suffix identifies this volume.
  const suffix = title.match(/(?:选择性必修|选修|必修)\s*第?\s*[一二三四五六七八九十百\d]+\s*册?$/)
  const shortTitle = grade && term && title.endsWith(grade + term) ? term : suffix?.[0] || title
  return {grade, course, shortTitle}
}

function sourceMaterial(book) {
  return {id:book.book_slug, title:book.title_zh, group:book.series_name, goal:book.category_id,
    goalName:book.category_name, kind:'dictionary', units:[], wordCount:book.word_count,
    grade:book.section_name, course:'', shortTitle:book.leaf_name,cover:cover(book.book_slug,book.self_study?'':book.cover_url),
    catalogOnly:!!book.catalog_only,selfStudy:!!book.self_study,
    editionNote:book.catalog_only?'待审核':book.self_study?'词汇自学 ›':legacyWordbook.test(book.book_slug)?'旧版词表':''}
}

function catalogMaterials(tree) {
  const books=[]
  for (const category of tree.items) {
    for (const series of category.series) {
      for (const section of series.sections) books.push(...section.books.map(sourceMaterial))
    }
  }
  return books
}

function catalogGoals(rows, includeSchool=false) {
  const goals=new Map(includeSchool?Object.entries(goalNames):[])
  for(const row of rows) goals.set(row.goal,row.goalName||goalNames[row.goal]||row.goal)
  return Array.from(goals,([id,name])=>({id,name}))
}

function textbookMaterial(book) {
  const details = volumeDetails(book.volume, book.grade)
  const course = {compulsory:'必修', selective_compulsory:'选择性必修'}[book.course_type]
  return {id:book.id, title:book.volume, group:book.edition, goal:book.stage, kind:'textbook', units:book.units,
    ...details, course:course || details.course || book.course_type || '',
    catalogOnly:!!book.catalog_only,selfStudy:!!book.self_study,editionNote:book.catalog_only?'待审核':book.self_study?'词汇自学 ›':'',
    wordCount:book.self_study?null:book.units.reduce((sum, unit) => sum + unit.word_count, 0),cover:cover(book.id,book.self_study?'':book.cover_url)}
}

function unique(list) { return Array.from(new Set(list)) }

function selection(all, goal, state = {}) {
  const available = all.filter(row => row.goal === goal)
  const kinds = unique(available.map(row => row.kind))
  const kind = kinds.includes(state.kind) ? state.kind : kinds[0] || ''
  const rows = available.filter(row => row.kind === kind)
  const groups = unique(rows.map(row => row.group))
  const group = groups.includes(state.group) ? state.group : groups[0] || ''
  const groupOptions = groups.map(name => ({name, count:rows.filter(row => row.group === name).length}))
  const volumes = rows.filter(row => row.group === group)
  const sections = new Map()
  volumes.forEach((book, index) => {
    const name = [book.grade, book.course].filter(Boolean).join(' · ') || (school.includes(goal) ? '册次与词书' : '具体词书')
    if (!sections.has(name)) sections.set(name, {name, books:[]})
    sections.get(name).books.push({id:book.id, index, title:book.shortTitle, count:book.wordCount, empty:book.wordCount === 0})
  })
  const material = volumes.find(row => row.id === state.id) || null
  const volumeCards=volumes.map((book,index)=>({id:book.id,index,caption:book.grade&&/^(上册|下册|全一册|全册)$/.test(book.shortTitle)?book.grade+book.shortTitle:/^高[一二三]年级$/.test(book.grade)?book.grade+' · '+book.shortTitle:book.title,
    edition:book.group,cover:book.cover,wordCount:book.wordCount,empty:book.wordCount===0,
    catalogOnly:!!book.catalogOnly,statusText:book.wordCount===0?'词表未收录':book.editionNote||''}))
  const units = material?.units || []
  const unit = units.find(u => u.id === state.unit) || null
  return {goal, kind, kinds, group, groupOptions, volumeSections:Array.from(sections.values()), volumeCards,volumes, material, units, unit,
    unitIndex:units.indexOf(unit)}
}
function selectionView(page,patch){
  page.setData({...patch,materialScrollTop:page.materialListTop||0},()=>{if(!page.disposed)page.setData({materialScrollTop:0})})
  page.materialListTop=0
}
function materialScroll(e){this.materialListTop=e.detail.scrollTop||0}
function coverError(e){
  const {i,id}=e.currentTarget.dataset,index=Number(i)
  if(Number.isInteger(index)&&this.data.volumeCards?.[index]?.id===id)this.setData({['volumeCards['+index+'].cover']:''})
}
module.exports = {goalNames, school, sourceMaterial, textbookMaterial, selection, catalogGoals, catalogMaterials,selectionView,materialScroll,coverError}
