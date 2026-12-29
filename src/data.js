// Local scene coordinates. The Yangtze runs towards -Z, the bridge along X.
export const initialView = { eye: [129,38,60], focus: [79,27.5,15.5], fov: 47 }
export const panorama = {eye:[134,145,258],focus:[0,7,-60],fov:49}
export const locations = [
  {id:'crane',name:'黄鹤楼',district:'武昌 · 蛇山',intro:'重檐从树海中层层挑起。沿檐角看去，长江大桥横跨江面，另一端就是龟山。',anchor:[89,47,7],eye:[119,31,53],focus:[89,29,7]},
  {id:'bridge',name:'武汉长江大桥',district:'武昌 · 汉阳',intro:'九孔钢桁梁连接蛇山与龟山。上层通汽车，下层走火车，两端桥头堡遥遥相望。',anchor:[1,11,0],eye:[-37,23,67],focus:[9,11,0]},
  {id:'parrot',name:'鹦鹉洲长江大桥',district:'汉阳 · 武昌',intro:'橘红色三座门形桥塔托起四跨悬索。顺着主缆起伏的弧线远望，老长江大桥就在下游。',anchor:[11,36,112],eye:[86,41,178],focus:[10,14,111]},
  {id:'hills',name:'龟山电视塔',district:'汉阳 · 龟山',intro:'电视塔从龟山林海中升起，环形塔楼俯瞰汉阳老城和两江交汇处。',anchor:[-95,57,8],eye:[-36,40,59],focus:[-95,31,8]},
  {id:'qingchuan',name:'晴川阁',district:'汉阳 · 禹功矶',intro:'重檐朱柱临江而立，回廊朝向长江。隔水对望，便是蛇山上的黄鹤楼。',anchor:[-69,14,-23],eye:[-36,13,-12],focus:[-69,7,-23]},
  {id:'theatre',name:'琴台大剧院',district:'汉阳 · 琴台',intro:'屋顶如一排起伏的琴键，玻璃前厅和金属立柱在暮色里亮起。',anchor:[-161,20,-39],eye:[-127,24,7],focus:[-161,9,-39]},
  {id:'confluence',name:'南岸嘴 · 两江交汇',district:'汉阳 · 汉江口',intro:'汉江从西侧汇入长江，江口北侧是汉口，南侧是汉阳，武昌在长江对岸。',anchor:[-59,8,-40],eye:[53,88,-10],focus:[-68,0,-53]},
  {id:'customs',name:'江汉关钟楼',district:'汉口 · 沿江大道',intro:'石柱撑起临江的长廊，四面钟盘高悬。沿岸向北，江滩灯带一直延伸到天际线下。',anchor:[-75,25,-92],eye:[-37,17,-79],focus:[-75,12,-92]},
  {id:'bund',name:'汉口江滩',district:'汉口 · 江岸',intro:'江滩步道沿岸展开。暮色降临，沿途灯带与游船的倒影在江面交织。',anchor:[-49,5,-127],eye:[-9,23,-72],focus:[-59,9,-146]},
  {id:'finance',name:'汉口金融城',district:'汉口 · 江岸',intro:'成组的写字楼从滨江街区后方拔起，玻璃幕墙映着云层与落日。',anchor:[-118,70,-180],eye:[2,63,-129],focus:[-109,30,-176]},
  {id:'skyline',name:'武汉绿地中心',district:'武昌 · 滨江',intro:'玻璃塔身沿圆角三角形逐渐收分，银色竖肋在弧形塔冠上汇合。',anchor:[51,86,-201],eye:[-28,51,-140],focus:[51,39,-201],fov:54},
  {id:'lake',name:'东湖 · 楚天台',district:'武昌 · 磨山',intro:'湖汊环绕磨山半岛。层叠碧瓦与朱柱从树林间显露，绿道一直延伸到湖心。',anchor:[261,35,-222],eye:[227,30,-267],focus:[261,17,-222]},
  {id:'sakura',name:'东湖樱园',district:'武昌 · 磨山',intro:'曲径沿湖岸穿过樱林。打开樱花天气，可以在临水亭旁看花瓣掠过湖面。',anchor:[311,8,-171],eye:[280,17,-154],focus:[313,4,-171]},
  {id:'optics',name:'光谷星河广场',district:'武昌 · 光谷',intro:'三条钢带绕着广场中心盘旋交错。灯光沿着桁架流动，勾出螺旋轮廓。',anchor:[338,25,-42],eye:[376,18,-11],focus:[338,11,-42]},
  {id:'snake',name:'蛇山步道',district:'武昌 · 蛇山',intro:'石阶从林下直上黄鹤楼。站在山脊上，可沿大桥方向眺望龟山。',anchor:[89,14,24],eye:[104,26,70],focus:[89,19,9]}
]
export const weatherPresets = {
  clear: { name:'晴朗',icon:'Sun' },mist:{ name:'薄雾',icon:'CloudFog' },petals:{ name:'樱花',icon:'Flower2' }
}
export const timePresets = {
  day:{ name:'白昼',hour:13,icon:'Sun' },dusk:{ name:'黄昏',hour:17.5,icon:'Sunset' },
  night:{ name:'夜晚',hour:22,icon:'Moon' },cycle:{ name:'循环',icon:'RefreshCw' }
}
