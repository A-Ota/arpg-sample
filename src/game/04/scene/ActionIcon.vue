<template>
  <svg viewBox="0 0 24 24" shape-rendering="crispEdges" aria-hidden="true">
    <g v-if="action === 'longSword'">
      <path fill="#7d8fc6" d="M6 15L19 2h4v4L10 19z"/>
      <path fill="#a9ddff" d="M6 15L19 2h4L8 17zM9 17L22 4v2L10 18z"/>
      <path fill="#fffbe7" d="M6 15L19 2h4L8 17z"/>
      <path fill="#74c2e4" d="M8 15L20 3h1L9 15z"/>
      <path fill="#954335" d="M1 20l6-6 3 3-6 6H1z"/>
      <path fill="#ff9072" d="M2 20l4-4 1 1-4 4z"/>
      <path fill="#c57530" d="M3 11h4l6 6v4h-3v-2l-5-5H3zM1 19h2v2h2v2H1z"/>
      <path fill="#ffdc5d" d="M3 11h4l6 6v3h-2v-2l-5-5H3zM1 19h2v2h2v1H1z"/>
      <path fill="#fff5a6" d="M3 11h4v1H3zm8 5h2v1h-2zM1 19h2v1H1z"/>
      <path fill="#8c4229" d="M6 14h4v4H6z"/>
      <path fill="#00a2d2" d="M7 14h3v3H7z"/>
      <path fill="#aeffff" d="M7 14h2v1H7z"/>
    </g>
    <g v-else-if="action === 'knife'">
      <path fill="#8595c4" d="M8 13L19 2h3v5h-1v3h-1v2h-2v2l-5 4z"/>
      <path fill="#dcefff" d="M8 13L19 2h3v4l-11 10z"/>
      <path fill="#ffffff" d="M8 13L19 2h3L10 15z"/>
      <path fill="#bce5f8" d="M12 16l7-7-2 4-4 4z"/>
      <path fill="#974337" d="M2 19l7-7 4 4-7 7H2z"/>
      <path fill="#f08450" d="M3 19l5-5 2 2-5 5z"/>
      <path fill="#ffa72e" d="M5 10h4l6 6v3h-3v-2l-5-5H5zM2 18l4 4H2z"/>
      <path fill="#fff298" d="M5 10h4l6 6v1h-2l-6-6H5zM2 18h2v2H2z"/>
      <path fill="#754359" d="M5 17h2v2H5zm2 2h2v2H7z"/>
    </g>
    <g v-else-if="action === 'largeSword'">
      <path fill="#596dbe" d="M4 12L14 2h9v9L13 21z"/>
      <path fill="#aae2ff" d="M4 12L14 2h9L9 17z"/>
      <path fill="#fffbea" d="M4 12L14 2h8l-1 2h-6l-9 10z"/>
      <path fill="#85caff" d="M11 18L22 7v3l-9 10z"/>
      <path fill="#273766" d="M8 15L19 5v2L10 17z"/>
      <path fill="#b74739" d="M1 20l6-6 3 3-6 6H1z"/>
      <path fill="#e68d2d" d="M1 10h5l8 8v5h-4v-3l-6-6H1zM1 19l4 4H1z"/>
      <path fill="#fff28e" d="M1 10h5l8 8v3h-2v-2l-7-7H1z"/>
      <path fill="#4cbfff" d="M6 14h4v4H6z"/>
    </g>
    <g v-else-if="action === 'spear'">
      <path fill="#a04a34" d="M1 21L16 6l2 2L3 23H1z"/>
      <path fill="#ffc687" d="M1 21L16 6l1 1L2 22H1z"/>
      <path fill="#708cd9" d="M8 9l6-6 9-2-2 9-6 6v-5l-2-2z"/>
      <path fill="#e9ffff" d="M8 9l6-6 9-2-9 8z"/>
      <path fill="#98deff" d="M16 10l6-7-2 7-4 4z"/>
      <path fill="#36a7ed" d="M7 8h5l4 4v5l-3-5z"/>
      <path fill="#ffda6b" d="M10 10h4v4h-4zM1 20l3 3H1z"/>
    </g>
    <g v-else-if="action === 'jump'">
      <path fill="#6992cc" d="M2 18h2v-5h2V9h3V7h5V5h4V3h3V1h2v6h-2v3h-2v3h-3v3h-4v2H7v2H2z"/>
      <path fill="#baf3ff" d="M3 17h2v-5h2V9h3V7h5V5h4V3h3v3h-3v3h-3v2h3v1h-4v2h-5v2H7v2H3z"/>
      <path fill="#fffbe5" d="M4 15v-4h2V9h3V7h5V5h4V3h3V1h2v3h-2v2h-3v2h-4v2h-4v2H7v3zM9 13h4v1H9zm-3 3h3v1H6z"/>
      <path fill="#e78a31" d="M1 21L14 9l-3 5-9 9H1z"/>
      <path fill="#ffec80" d="M1 20L15 8l-4 5-9 9H1z"/>
    </g>
    <g v-else-if="action === 'dash' || action === 'backStep'" :transform="action === 'backStep' ? 'translate(24 0) scale(-1 1)' : ''">
      <path fill="#70ccfd" d="M2 9h9v1H2zM0 13h8v1H0zm2 4h4v1H2z"/>
      <path fill="#974132" d="M7 6h10l-2 7 2 2h4v2h2v4H5v-5l4-5z"/>
      <path fill="#da6434" d="M9 7h7l-2 6 3 2h4v2h1v1H6l5-7z"/>
      <path fill="#ffab4b" d="M12 9h3l-1 3h-2zm4 6h5v2h-5z"/>
      <path fill="#ffcf4d" d="M7 5h11v3H7zM5 18h18v2H5zm5-5h5v2h-5z"/>
      <path fill="#fff3a0" d="M7 5h11v1H7zM5 18h17v1H5z"/>
      <path fill="#84a9ed" d="M2 2l8 4 2 6H7v-2H5V8H3z"/>
      <path fill="#e4ffff" d="M1 1l8 4 2 5-3-3H5V5H3zM3 7h3l4 4H7V9H5z"/>
    </g>
    <g v-else-if="action === 'fireball'">
      <path fill="#d82e25" d="M1 23l4-7H2l3-7 5-6v2l5-4h5v2h2v2h1v8l-3 4h-3l-7 5 1-3z"/>
      <path fill="#ff7923" d="M4 20l5-8-5 3 4-7 6-5h5v2h2v6l-2 4-5 1-2 3v-3z"/>
      <path fill="#ffdb38" d="M7 17l4-8 3-4h5v2h1v5l-4 2h-4z"/>
      <path fill="#ffffbf" d="M12 12l2-5h4v4z"/>
    </g>
    <g v-else-if="action === 'thunderbolt'">
      <path fill="#ff8e21" d="M13 2h8l-6 8h5L4 24l5-10H4z"/>
      <path fill="#ffe53b" d="M13 1h8l-8 8h6L5 22l6-10H4z"/>
      <path fill="#ffffc0" d="M13 1h4L7 11H5zM12 9h5l-7 6 3-5z"/>
    </g>
    <path v-else fill="#555c7e" d="M6 11h12v2H6z"/>
  </svg>
</template>
<script lang="ts">
import { defineComponent } from '@vue/composition-api'

export default defineComponent({
  props: { action: String }
})
</script>
