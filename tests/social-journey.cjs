const {test}=require('node:test')
const assert=require('node:assert/strict')
const env=process.env

test('从战报发起同桌 PK，好友应战后双方看到同一对局，主教材保持不变',
  {skip:!env.DECI_SOCIAL_REPORT},async t=>{
    const {open,request,device}=require('./learning-device.cjs')
    const old=env.DECI_TEST_TOKEN
    t.after(()=>{if(old===undefined)delete env.DECI_TEST_TOKEN;else env.DECI_TEST_TOKEN=old})
    function params(url){
      return Object.fromEntries(new URL(url,'http://localhost').searchParams)
    }
    env.DECI_TEST_TOKEN=env.DECI_SOCIAL_TOKEN
    const desk='pages/desk-pk/desk-pk'
    const report=await open(desk,{report:env.DECI_SOCIAL_REPORT})
    assert(report.data.report.mine)
    assert.notEqual(report.data.report.book,env.DECI_SOCIAL_BOOK)
    report.choose()
    const lobby=await open('pages/course-games/course-games',params(device.target))
    assert(lobby.data.pkOpen)
    assert.equal(lobby.data.pkBook.id,report.data.report.book)
    assert.equal(lobby.data.pkGame.id,report.data.report.game)
    await lobby.startPk()
    const {id}=params(device.target)
    assert(id,lobby.data.pkNotice)
    const host=await open(desk,{id})
    assert(host.data.match.waiting)
    assert.equal(host.data.match.report_id,env.DECI_SOCIAL_REPORT)
    const invite=host.onShareAppMessage()
    assert.equal(params(invite.path).id,id)
    env.DECI_TEST_TOKEN=env.DECI_SOCIAL_FRIEND
    const friend=await open(desk,params(invite.path))
    assert.equal(friend.data.invitation.id,id)
    assert.equal(friend.data.report.mine,false)
    assert.equal(friend.data.match,null)
    await friend.join()
    assert(friend.data.match.joined,friend.data.joinNotice)
    friend.play()
    assert.equal(params(device.target).desk,id)
    env.DECI_TEST_TOKEN=env.DECI_SOCIAL_TOKEN
    await host.onShow()
    assert(host.data.match.joined&&!host.data.match.waiting)
    assert.equal(host.data.match.total,friend.data.match.total)
    assert(host.data.match.total>0)
    assert.equal((await request('/course-route-books')).selected,env.DECI_SOCIAL_BOOK)
  })
