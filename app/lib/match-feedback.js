const voice = require('./answer-voice')
const focus = require('./audio-focus')

const chime = '/assets/match.wav'
const retry = '/assets/retry.wav'

function stop(page) {
  voice.stop(page)
  const sound = page.matchSound
  if (sound) {
    page.matchSound = null
    sound.destroy()
  }
}

function speak(page, recording, queue=false) {
  if (!page.answerVoice) page.stopAudio()
  return voice.play(page, recording, failed => {
    if (failed) soundFor(page, true)
  }, {queue})
}

// A failed recording should never block the server-confirmed move.
function soundFor(page, correct) {
  page.stopAudio()
  let sound
  try {
    sound = wx.createInnerAudioContext()
    focus.acquire(page)
    page.matchSound = sound
    sound.onEnded(() => {
      if (page.matchSound === sound) page.stopAudio()
    })
    sound.onError(() => {
      if (page.matchSound !== sound) return
      page.stopAudio()
    })
    sound.src = correct ? chime : retry
    sound.play()
  } catch (error) {
    page.stopAudio()
  }
}

// Keep the two original cards on screen until their feedback finishes, even at a batch boundary.
async function show(page, correct, ids, recording, enabled = true) {
  const quiet = page.data.motion === 'quiet'
  page.setData({matchIds: ids, matchEffect: correct ? 'match-win' : 'match-miss'})
  if (!enabled) page.stopAudio()
  else if (correct && recording) speak(page, recording, true)
  else if (!page.answerVoice) soundFor(page, correct)
  await new Promise(resolve => setTimeout(resolve, quiet ? 170 : 340))
}

module.exports = {show, stop, speak}
