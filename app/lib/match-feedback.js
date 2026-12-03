const {resource} = require('./api')
const focus = require('./audio-focus')

const chime = '/assets/match.wav'
const retry = '/assets/retry.wav'

function stop(page) {
  const sound = page.matchSound
  if (sound) {
    page.matchSound = null
    sound.destroy()
  }
}

// A failed recording should never block the server-confirmed move.
function soundFor(page, correct, recording) {
  page.stopAudio()
  let sound
  try {
    const hasVoice = correct && recording
    const src = hasVoice ? resource(recording) : correct ? chime : retry
    sound = wx.createInnerAudioContext()
    focus.acquire(page)
    page.matchSound = sound
    sound.onEnded(() => {
      if (page.matchSound === sound) page.stopAudio()
    })
    sound.onError(() => {
      if (page.matchSound !== sound) return
      page.stopAudio()
      if (hasVoice) soundFor(page, true, null)
    })
    sound.src = src
    sound.play()
  } catch (error) {
    page.stopAudio()
  }
}

// Keep the two original cards on screen until their feedback finishes, even at a batch boundary.
async function show(page, correct, ids, recording, enabled = true) {
  const quiet = page.data.motion === 'quiet'
  page.setData({matchIds: ids, matchEffect: correct ? 'match-win' : 'match-miss'})
  if (enabled) soundFor(page, correct, recording)
  else page.stopAudio()
  await new Promise(resolve => setTimeout(resolve, quiet ? 170 : 340))
}

module.exports = {show, stop}
