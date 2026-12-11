const {register}=require('../../lib/screen')
const {create,actions}=require('../../lib/game-session')
const {enhance}=require('./h01-rescue')
register(enhance(create()),actions)
