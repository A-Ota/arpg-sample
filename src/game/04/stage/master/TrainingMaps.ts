import type { EnemySpec } from './StageMasterBase'

// 全トレーニングマップで生き残るカウント数
export const SURVIVAL_COUNT = 60

// 赤線がマップ端に達する位置を増援の出現順に指定。左右は行、上下は列（Tiled の 0 始まり）。
type Entrance = { side: 'top' | 'bottom' | 'left' | 'right'; tile: number }

export type TrainingMap = {
  id: number
  no: string
  name: string
  hint: string
  entrances: Entrance[]
  initial: (EnemySpec & { x: number; y: number })[]
  reinforcements: EnemySpec[]
}

const detour: Pick<TrainingMap, 'entrances' | 'initial' | 'reinforcements'> = {
  entrances: [{ side: 'left', tile: 9 }, { side: 'right', tile: 19 }],
  initial: [],
  reinforcements: [{ enemy: 'slime' }, { enemy: 'bat' }]
}

export const TRAINING_MAPS: TrainingMap[] = [
  {
    id: 7, no: '00', name: '基本', hint: '右と上から交互に',
    entrances: [{ side: 'right', tile: 14 }, { side: 'top', tile: 15 }],
    initial: [],
    reinforcements: [{ enemy: 'slime' }]
    /*
    reinforcements: [
      { enemy: 'slime' },
      { enemy: 'witch', level: 3 }
    ]
    */
  },
  { id: 8, no: '01', name: '壁', hint: '左右から壁を迂回', ...detour },
  { id: 9, no: '02', name: '穴', hint: '左右から穴を迂回', ...detour },
  // 旧 training.json と同じ配置は従来の URL (/stage/6) からも開けるようにする
  {
    id: 6, no: '03', name: '壁と穴', hint: '上下左右から順番に',
    entrances: [
      { side: 'top', tile: 15 }, { side: 'bottom', tile: 15 },
      { side: 'left', tile: 14 }, { side: 'right', tile: 14 }
    ],
    initial: [
      { enemy: 'witch', level: 3, x: 60, y: 240 },
      { enemy: 'student', x: 280, y: 220 },
      { enemy: 'slime', x: 216, y: 380 }
    ],
    reinforcements: [{ enemy: 'slime' }, { enemy: 'slime' }, { enemy: 'witch', level: 3 }]
  }
]
