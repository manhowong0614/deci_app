const test=require('node:test'),assert=require('node:assert/strict')
const {text,labels}=require('../app/lib/companion-copy')
const old='栗'+'\u6817'
test('authored companion labels use Xiaode while IDs and learner-authored values stay unchanged',()=>{
 const source={id:old+'-id',title:old+'的树屋',nickname:old+'同学',questions:[{face:{prompt:'和'+old+'一起出发',choices:[{id:'a',label:'去看'+old}]}}],draft:{text:old,fields:{label:old}},answer:{text:old},steps:['认识'+old]}
 const shown=labels(source)
 assert.equal(shown.title,'小得的树屋');assert.equal(shown.questions[0].face.prompt,'和小得一起出发');assert.equal(shown.questions[0].face.choices[0].label,'去看小得')
 assert.equal(shown.id,source.id);assert.equal(shown.nickname,source.nickname);assert.deepEqual(shown.draft,source.draft);assert.deepEqual(shown.answer,source.answer)
 assert.equal(source.title,old+'的树屋');assert.equal(shown.steps[0],'认识小得')
})
test('backend legacy companion titles are presented consistently on the home and station',()=>{
 const {homeBanners}=require('../app/lib/home-banners'),{stationView}=require('../app/lib/station-view'),{growth}=require('../app/lib/map')
 assert.equal(homeBanners({stationHome:{preview:{title:old+'的第一份故事'}}})[2].title,'小得的第一份故事')
 const home=stationView({adopted:true,story_status:{state:'ready'},plans:[{code:'C01',title:old+'的树屋',status:'active',stage:0,steps:['陪'+old+'读线索']}]})
 assert.equal(home.next.title,'陪小得读线索');assert.equal(home.plans[0].title,'小得的树屋')
 assert.equal(growth({rank_name:old+'旅人',to_next_level:80}).rank,'小得旅人')
 assert.equal(text(undefined),undefined)
})
