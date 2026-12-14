<script lang="ts">
  let {
    size = 40,
    title = "PoleBench",
  }: {
    size?: number;
    title?: string;
  } = $props();
</script>

<svg
  class="logo-mark"
  width={size}
  height={size}
  viewBox="0 0 64 64"
  role="img"
  aria-label={title}
>
  <rect width="64" height="64" rx="16" fill="var(--mark-field, #0c333c)" />
  <rect x="30.4" y="7" width="3.2" height="15.5" rx="1.6" fill="#e8a23a" />
  <rect x="30.4" y="11.2" width="3.2" height="2.6" fill="#1a2428" />
  <path
    d="M32 21.2c7.4 1.6 11.2 6.6 11.2 13.2 0 8.2-5.2 13.8-11.2 15.6-6-1.8-11.2-7.4-11.2-15.6 0-6.6 3.8-11.6 11.2-13.2Z"
    fill="#2a8a78"
  />
  <path
    d="M28.4 27.4c1.6-1.8 3.4-2.8 3.6-2.8 0 0-2.6 4.2-2.2 10.4.2 3.4 1.2 6.4 2.2 8.4-3.6-1.6-6.4-6.2-6.4-11.2 0-2 .8-3.6 2.8-4.8Z"
    fill="#8fd0c2"
    opacity="0.55"
  />
  <rect x="30.7" y="49.4" width="2.6" height="7.2" rx="1.2" fill="#d7e6e4" />
  <path
    d="M8 36.2c6.4-2.4 12.2 2.2 16.8-.2 4.4-2.2 8.2 2.4 14.2.4 5.4-1.8 10.4 2.2 16.8-.4"
    fill="none"
    stroke="#d7eef2"
    stroke-width="2.2"
    stroke-linecap="round"
  />
  <rect x="16" y="58.2" width="32" height="2.2" rx="1.1" fill="#d7e6e4" />
</svg>
