const test = require('node:test')
const assert = require('node:assert/strict')
let component
global.Component = definition => { component = definition }
require('../word-quest-wechat/components/pronounce/index')
const {resource} = require('../word-quest-wechat/lib/api')

test('word and sentence pronunciation follows source, focus and page visibility', () => {
  const errors = []
  global.wx = {
    getExtConfigSync: () => ({apiBase: 'http://localhost:9004/deci/v1'}),
    showToast: message => errors.push(message),
    createInnerAudioContext: () => ({
      onPlay(handler) { this.start = handler }, onEnded(handler) { this.end = handler },
      onError(handler) { this.fail = handler }, play() { this.start() }, destroy() { this.destroyed = true }
    })
  }
  function button(src) {
    return {...component.methods, data: {src, playing: false}, setData(data) { Object.assign(this.data, data) }}
  }
  const word = button('https://audio.example.test/word%20one.mp3?signature=a%2Fb')
  const sentence = button('/deci/static/example.wav')
  word.toggle()
  const first = word.player
  assert.equal(first.src, word.data.src)
  assert.equal(word.data.playing, true)
  sentence.toggle()
  assert.equal(first.destroyed, true)
  first.fail()
  assert.equal(errors.length, 0)
  assert.equal(sentence.player.src, 'http://localhost:9004/deci/static/example.wav')
  component.pageLifetimes.hide.call(sentence)
  assert.equal(sentence.data.playing, false)
  word.toggle()
  component.properties.src.observer.call(word)
  assert.equal(word.player, null)
  word.toggle()
  word.player.end()
  assert.equal(word.data.playing, false)
  word.toggle()
  word.player.fail()
  assert.equal(errors.length, 1)
  word.toggle()
  word.toggle()
  assert.equal(word.player, null)
  word.toggle()
  component.lifetimes.detached.call(word)
  assert.equal(word.player, null)
  const empty = button('')
  empty.toggle()
  assert.equal(empty.player, undefined)
  assert.throws(() => resource('file:///wrong'))
})
