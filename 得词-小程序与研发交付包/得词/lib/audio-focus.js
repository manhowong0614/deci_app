// Practice audio and word pronunciation share one speaker across the page stack.
let owner = null
function acquire(next) {
  if (owner && owner !== next) owner.stopAudio()
  owner = next
}
function release(previous) {
  if (owner === previous) owner = null
}
module.exports = {acquire, release}
