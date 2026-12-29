<style scoped lang="scss">
.controller {
  box-sizing: border-box;
  width: 640px;
  height: 480px;
  padding: 22px 32px;
  background: #092823;
  color: #f6fff9;
  font: 14px/1.5 sans-serif;

  header, footer, h1 {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  header {
    justify-content: space-between;
    margin-bottom: 14px;
  }
  h1 {
    margin: 0;
    font-size: 22px;
  }
  svg, .online, .hint {
    color: #a6eed0;
  }
  .status::before {
    content: '';
    display: inline-block;
    width: 8px;
    height: 8px;
    background: currentColor;
    border-radius: 50%;
    margin-right: 7px;
  }
  button, select {
    font: inherit;
    color: inherit;
    background: #163e36;
    border: 1px solid #548379;
    border-radius: 6px;
    padding: 7px 14px;
    &:enabled {
      cursor: pointer;
      &:hover {
        background: #215447;
      }
    }
    &:focus-visible {
      outline: 2px solid #a6eed0;
      outline-offset: 1px;
    }
  }
  select {
    width: 100%;
    height: 38px;
    text-overflow: ellipsis;
    color-scheme: dark;
  }
  .hint {
    margin: 9px 0 12px;
    height: 21px;
  }
  .columns, .binding {
    display: grid;
    grid-template-columns: 64px 1fr 136px 158px;
    align-items: center;
    text-align: center;
    width: 100%;
    box-sizing: border-box;
  }
  .columns {
    color: #acc8c1;
    font-size: 13px;
    padding-bottom: 5px;
    span:first-child {
      grid-column: span 2;
      text-align: left;
      padding-left: 13px;
    }
  }
  .binding {
    height: 37px;
    padding: 0;
    border: 0;
    border-top: 1px solid #305149;
    border-radius: 0;
    background: transparent;
    .key {
      justify-self: center;
      border-radius: 12px;
      min-width: 24px;
      line-height: 24px;
      color: #092823;
      font-size: 13px;
    }
    .A { background: #ff988e; }
    .B { background: #ffdc80; }
    .X { background: #92beff; }
    .Y { background: #91e7b2; }
    .SHIFT {
      padding: 0 6px;
      border-radius: 4px;
      background: #d1dfdb;
      font-size: 11px;
    }
    .description {
      grid-column: 2;
      text-align: left;
    }
    .directions { word-spacing: 5px; }
    .pad {
      margin: 0 5px;
      padding: 4px 0;
      background: #20483f;
      border-radius: 4px;
    }
    &:disabled .pad { color: #b2c8c2; }
    &.pressed .pad, &.waiting .pad {
      background: #a6eed0;
      color: #092823;
    }
  }
  footer {
    margin-top: 15px;
    color: #b3cec7;
    font-size: 13px;
    button {
      color: #f6fff9;
      font-size: 14px;
      &:disabled { opacity: 0.55; }
    }
    .back {
      margin-left: auto;
      color: #092823;
      background: #a6eed0;
      font-weight: bold;
      &:hover { background: #cbffe8; }
    }
  }
  .error { color: #ffb29d; }
}
</style>
<template>
  <div class="controller" @keydown.esc="cancel">
    <header>
      <h1>
        <svg width="36" height="24" viewBox="0 0 18 12" fill="currentColor" aria-hidden="true">
          <path d="M2 0h4v1h6V0h4v1h1v3h1v7h-1v1h-3v-1h-1V9H5v2H4v1H1v-1H0V4h1V1h1Z"/>
          <path fill="#092823" d="M4 3h1v2h2v1H5v2H4V6H2V5h2Zm9 0h1v1h-1Zm0 4h1v1h-1Zm-2-2h1v1h-1Zm4 0h1v1h-1Z"/>
        </svg>
        コントローラー設定
      </h1>
      <span class="status" :class="{ online: pads.length }">{{ status }}</span>
    </header>
    <select v-model="selection" aria-label="使用するコントローラー" :disabled="!pads.length && !selected && !offline.length">
      <option value="auto">自動選択{{ pads.length ? '（' + nameOf(pads[0]) + '）' : '' }}</option>
      <option v-if="selected && !active" value="offline" disabled>未接続（{{ nameOf(selected) }}）</option>
      <option v-for="pad in pads" :key="pad.index" :value="pad.index">{{ nameOf(pad) }}</option>
      <option v-for="id in offline" :key="'saved:' + id" :value="'saved:' + id">未接続（{{ id }}）</option>
    </select>
    <p class="hint" :class="{ error: saveFailed }" role="status">{{ hint }}</p>
    <div class="columns">
      <span>ゲーム内の操作</span><span>キーボード</span><span>コントローラー</span>
    </div>
    <div class="binding">
      <span class="description">移動</span>
      <span class="directions">↑I ↓K ←J →L</span>
      <span>十字キー／左スティック</span>
    </div>
    <button v-for="action in actions" :key="action" class="binding" :disabled="!active"
            :class="{ waiting: waiting === action, pressed: pressed.includes(buttons[action]) }"
            :aria-pressed="waiting === action" @click="begin(action)">
      <strong class="key" :class="action">{{ buttonLabel(action) }}</strong>
      <span class="description">{{ labels[action].name }}</span>
      <span>{{ labels[action].keyboard }}</span>
      <span class="pad">{{ waiting === action ? '入力待ち…' : 'ボタン ' + buttons[action] }}</span>
    </button>
    <footer>
      <button :disabled="!active && !selected" @click="reset">{{ active || !selected ? '初期配置に戻す' : '設定を削除' }}</button>
      <span v-if="!saveFailed">変更は自動保存されます</span>
      <button class="back" @click="back">タイトルへ戻る</button>
    </footer>
  </div>
</template>
<script lang="ts">
import { computed, defineComponent, onMounted, onUnmounted, ref } from '@vue/composition-api'
import {
  ACTIONS, Action, Controller, GamepadSettings, assignButton, buttonsFor, findController,
  isActionButton, loadGamepadSettings, readGamepads, saveGamepadSettings, selectionFor
} from '../GamepadSettings'
import { changeScene, openCurtain } from './Scene'

const labels = {
  A: { name: '武装 A', keyboard: 'Z' },
  B: { name: '武装 B', keyboard: 'X' },
  X: { name: '武装 X', keyboard: 'A' },
  Y: { name: '武装 Y', keyboard: 'S' },
  SHIFT: { name: '必殺技（武器と同時押し）', keyboard: 'Space + 武器キー' }
}

const buttonLabel = (action: Action) => action === 'SHIFT' ? 'SP' : action

export default defineComponent({
  setup () {
    const settings = ref(loadGamepadSettings())
    const selected = computed(() => settings.value.selected)
    const pads = ref<Controller[]>([])
    const unavailable = ref(false)
    const active = computed(() => findController(pads.value, selected.value))
    // 他の機種に切り替えた後でも、未接続の機種を選んで設定を確認・削除できる。
    const offline = computed(() => settings.value.profiles.map(p => p.id).filter(id =>
      id !== selected.value?.id && !pads.value.some(pad => pad.id === id)))
    const buttons = computed(() => buttonsFor(settings.value, selected.value?.id ?? active.value?.id))
    const waiting = ref<Action | null>(null)
    const pressed = ref<number[]>([])
    const message = ref('')
    const saveFailed = ref(false)
    const status = computed(() => pads.value.length ? pads.value.length + ' 台接続中' : '未接続')
    const hint = computed(() => {
      if (saveFailed.value) return '保存できませんでした。ブラウザーの保存設定を確認してください。'
      if (unavailable.value) return 'この環境ではゲームパッドを利用できません。'
      if (waiting.value) return message.value || buttonLabel(waiting.value) + ' に使うボタンを押してください。もう一度行を選ぶとキャンセルします。'
      if (message.value) return message.value
      if (!active.value && pads.value.length) return '使用するコントローラーを選び直すか、選択中の機器を接続してください。'
      if (!active.value) return 'コントローラーを接続し、いずれかのボタンを押してください。'
      if (pads.value.some(p => p.index !== active.value?.index && p.id === active.value?.id)) {
        return '同じ機種は配置を共有します。ボタンを押すと機器番号がわかります。'
      }
      return '変更する行を選び、使いたいボタンを押してください。使用中なら入れ替わります。'
    })

    const cancel = () => {
      waiting.value = null
      message.value = ''
    }
    const save = (next: GamepadSettings) => {
      cancel()
      try {
        saveGamepadSettings(next)
        settings.value = next
        saveFailed.value = false
      } catch {
        saveFailed.value = true
      }
    }
    const selection = computed({
      get: () => selected.value ? active.value?.index ?? 'offline' : 'auto',
      set: (value: string | number) => {
        const pad = pads.value.find(p => p.index === value)
        const savedId = offline.value.find(id => 'saved:' + id === value)
        const choice = pad ? selectionFor(pads.value, pad) : savedId ? { id: savedId } : null
        save({ ...settings.value, selected: choice })
      }
    })
    const reset = () => {
      const id = active.value?.id ?? selected.value?.id
      const profiles = settings.value.profiles.filter(profile => profile.id !== id)
      save({ selected: active.value ? selected.value : null, profiles })
    }
    const begin = (action: Action) => {
      saveFailed.value = false
      message.value = ''
      waiting.value = waiting.value === action ? null : action
    }
    const capture = (pad: Controller, action: Action, index: number) => {
      if (!isActionButton(index)) {
        message.value = '十字キーは移動用です。別のボタンを押してください。'
        return
      }
      const profiles = settings.value.profiles.filter(profile => profile.id !== pad.id)
      profiles.push({ id: pad.id, buttons: assignButton(buttons.value, action, index) })
      save({ selected: selectionFor(pads.value, pad), profiles })
    }

    // 接続の変化と押した瞬間を調べる。Gamepad 本体は Vue のリアクティブ化や保存の対象にしない。
    let frame = 0
    const poll = () => {
      frame = requestAnimationFrame(poll)
      const gamepads = readGamepads()
      unavailable.value = gamepads == null
      const list = gamepads ?? []
      if (list.length !== pads.value.length || list.some((p, i) => p.index !== pads.value[i].index || p.id !== pads.value[i].id)) {
        const previous = active.value
        pads.value = list.map(({ id, index }) => ({ id, index }))
        if (previous?.id !== active.value?.id || previous?.index !== active.value?.index) {
          cancel()
          pressed.value = []
        }
      }
      const pad = active.value
      const current = list.find(p => p.index === pad?.index)
      const down: number[] = []
      current?.buttons.forEach((button, i) => {
        if (button.pressed) down.push(i)
      })
      if (waiting.value && pad) {
        const index = down.find(i => !pressed.value.includes(i))
        if (index != null) capture(pad, waiting.value, index)
      } else {
        const source = list.find(p => p.buttons.some(button => button.pressed))
        message.value = source ? '入力中　#' + (source.index + 1) + '　ボタン ' + source.buttons.findIndex(button => button.pressed) : ''
      }
      if (down.length !== pressed.value.length || down.some((n, i) => n !== pressed.value[i])) {
        pressed.value = down
      }
    }
    onMounted(() => {
      poll()
      openCurtain()
    })
    onUnmounted(() => cancelAnimationFrame(frame))

    return {
      actions: ACTIONS, labels, buttonLabel, pads, selected, active, offline, selection, buttons, status, hint, saveFailed,
      pressed, waiting, begin, cancel, reset,
      nameOf: (pad: { id: string; index?: number }) => pad.index == null ? pad.id : '#' + (pad.index + 1) + '　' + pad.id,
      back: () => {
        cancel()
        changeScene('title')
      }
    }
  }
})
</script>
