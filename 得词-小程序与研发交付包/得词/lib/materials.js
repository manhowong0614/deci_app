// These are navigation labels. Book IDs, editions, volumes and units come from the catalogues.
const goalNames={primary:'小学同步教材',junior:'初中同步教材',senior:'高中同步教材'}
const school=['primary','junior','senior']
const coursePattern = /选择性必修|选修|必修/
const gradePattern = /(?:[一二三四五六七八九十]+|\d+)年级/
const termPattern = /上册|下册|全一册|全册/

function volumeDetails(title, gradeLabel = '') {
  const grade = (gradeLabel.match(gradePattern) || title.match(gradePattern) || [])[0] || ''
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
    grade:book.section_name, course:'', shortTitle:book.leaf_name}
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
    wordCount:book.units.reduce((sum, unit) => sum + unit.word_count, 0)}
}

function unique(list) { return Array.from(new Set(list)) }

function selection(all, goal, state = {}) {
  const available = all.filter(row => row.goal === goal)
  const kinds = unique(available.map(row => row.kind))
  const kind = kinds.includes(state.kind) ? state.kind : kinds[0] || ''
  const rows = available.filter(row => row.kind === kind)
  const groups = unique(rows.map(row => row.group))
  const group = groups.includes(state.group) ? state.group : groups.length === 1 ? groups[0] : ''
  const groupOptions = groups.map(name => ({name, count:rows.filter(row => row.group === name).length}))
  const volumes = rows.filter(row => row.group === group)
  const sections = new Map()
  volumes.forEach((book, index) => {
    const name = [book.grade, book.course].filter(Boolean).join(' · ') || (school.includes(goal) ? '册次与词书' : '具体词书')
    if (!sections.has(name)) sections.set(name, {name, books:[]})
    sections.get(name).books.push({id:book.id, index, title:book.shortTitle, count:book.wordCount, empty:book.wordCount === 0})
  })
  const material = volumes.find(row => row.id === state.id) || null
  const units = material?.units || []
  const unit = units.find(u => u.id === state.unit) || null
  return {goal, kind, kinds, group, groupOptions, volumeSections:Array.from(sections.values()), volumes, material, units, unit,
    unitIndex:units.indexOf(unit)}
}
module.exports = {goalNames, school, sourceMaterial, textbookMaterial, selection, catalogGoals, catalogMaterials}
