const {register}=require('../../lib/screen')
const {create,actions}=require('../../lib/game-session')
register(create(),actions)