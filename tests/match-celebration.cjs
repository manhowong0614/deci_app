const test=require('node:test'),assert=require('node:assert/strict')
require('./mini-pages.cjs')
test('the completion dialog uses the round result and stays dismissed until another completed round',()=>{
 const prior=global.Page;let definition;global.Page=p=>{definition=p};delete require.cache[require.resolve('../app/gameplay/word-match/word-match')];require('../app/gameplay/word-match/word-match');global.Page=prior
 const page={...definition,open:true,data:structuredClone(definition.data),setData(patch){Object.assign(this.data,patch)}}
 const done={id:'round-a',complete:true,elapsed:32,total:6,matched:6};page.sync(done);assert.equal(page.data.celebrationOpen,true);assert.equal(page.data.time,'00:32');assert.equal(page.data.round,done)
 page.reviewResult();page.sync(done);assert.equal(page.data.celebrationOpen,false)
 page.sync({...done,id:'round-b',complete:false,matched:0});assert.equal(page.data.celebrationOpen,false)
 page.sync({...done,id:'round-b'});assert.equal(page.data.celebrationOpen,true)
})
