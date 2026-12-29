import './style.css'
import { renderUI } from './ui.js'
import { createWorld } from './world.js'

const ui=renderUI(document.getElementById('app'))
try {
  ui.bind(createWorld(ui.stage,ui.hooks))
} catch(error) {
  console.error(error)
  ui.hooks.failure('无法创建 3D 场景。请使用支持 WebGL 2 的浏览器并开启硬件加速。')
}
