<template>
  <div class="frame">
    <slot />
    <svg v-for="i in 4" :key="i" :class="'corner c' + i" viewBox="0 0 24 24" shape-rendering="crispEdges" aria-hidden="true">
      <path fill="#130f23" d="M0 0h24v3h-2v1H12v2H8v2H6v4H4v10H3v2H0z"/>
      <path fill="#b0743e" d="M1 1h22v2H11v2H8v3H5v3H3v12H1z"/>
      <path fill="#ffde88" d="M1 1h21v1H10v2H8v1H5v3H4v2H2v12H1z"/>
      <path fill="#fff7bf" d="M1 1h9v1H2v8H1zm12 0h4v1h-4zM1 13h1v4H1z"/>
      <path fill="#191535" d="M2 2h5v5H2z"/>
      <path fill="#2667d4" d="M3 3h3v3H3z"/>
      <path fill="#74ffff" d="M3 3h3v1H4v1H3z"/>
    </svg>
  </div>
</template>
<style scoped lang="scss">
.frame {
  position: relative;
  background: #11152f;
  box-shadow: 0 0 0 2px #130e1f, 0 0 0 4px #f7cf7b, 0 0 0 6px #8e5335, 0 0 0 8px #ffdf8f, 0 0 0 10px #090a1c;
}
.corner {
  position: absolute;
  width: 48px;
  height: 48px;
  pointer-events: none;
}
.c1 { top: -10px; left: -10px; }
.c2 { top: -10px; right: -10px; transform: rotate(90deg); }
.c3 { bottom: -10px; right: -10px; transform: rotate(180deg); }
.c4 { bottom: -10px; left: -10px; transform: rotate(270deg); }
</style>
