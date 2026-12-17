const {resource} = require('../../lib/api')
const focus = require('../../lib/audio-focus')

Component({
  properties: {
    src: {type: String, value: '', observer() { this.stopAudio() }},
    term: String,
    iconOnly: Boolean,
    label: {type: String, value: '听发音'}
  },
  data: {playing: false},
  pageLifetimes: {hide() { this.stopAudio() }},
  lifetimes: {detached() { this.stopAudio() }},
  methods: {
    stopAudio() {
      if (!this.player) return
      const player = this.player
      this.player = null
      focus.release(this)
      player.destroy()
      this.setData({playing: false})
    },
    toggle() {
      if (this.player) return this.stopAudio()
      if (!this.data.src) return
      const fail = () => wx.showToast({title: '录音暂时无法播放，请重试', icon: 'none'})
      try {
        const src = resource(this.data.src)
        const player = this.player = wx.createInnerAudioContext()
        focus.acquire(this)
        player.onPlay(() => { if (this.player === player) this.setData({playing: true}) })
        player.onEnded(() => { if (this.player === player) this.stopAudio() })
        player.onError(() => { if (this.player === player) { this.stopAudio(); fail() } })
        player.src = src
        player.play()
      } catch (error) {
        this.stopAudio()
        fail()
      }
    }
  }
})
