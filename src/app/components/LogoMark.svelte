<script lang="ts">
  let {
    size = 40,
    title = "PoleBench",
    compact = false,
  }: {
    size?: number;
    title?: string;
    compact?: boolean;
  } = $props();
</script>

{#if compact}
  <svg class="logo-mark" width={size} height={size} viewBox="0 0 32 32" role="img" aria-label={title}>
    <defs>
      <clipPath id="pb-disc-small">
        <circle cx="16" cy="16" r="16" />
      </clipPath>
    </defs>
    <circle cx="16" cy="16" r="16" fill="var(--mark-field, #0c333c)" />
    <g clip-path="url(#pb-disc-small)">
      <rect x="0" y="19.2" width="32" height="12.8" fill="#1a5f6e" />
      <rect x="0" y="18.4" width="32" height="1.6" fill="#d7eef2" />
      <rect x="13.6" y="4.2" width="4.8" height="15.2" rx="2.4" fill="#e8a23a" />
      <rect x="13.6" y="8.2" width="4.8" height="2.4" fill="#1a2428" />
      <path
        d="M16 19.4c3.2.6 5.2 2.6 5.2 5.2 0 3.2-2.3 5.2-5.2 5.8-2.9-.6-5.2-2.6-5.2-5.8 0-2.6 2-4.6 5.2-5.2Z"
        fill="#2a8a78"
      />
    </g>
  </svg>
{:else}
  <svg class="logo-mark" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={title}>
    <defs>
      <clipPath id="pb-disc">
        <circle cx="32" cy="32" r="28.6" />
      </clipPath>
    </defs>
    <circle cx="32" cy="32" r="30" fill="var(--mark-field, #0c333c)" />
    <g clip-path="url(#pb-disc)">
    <rect x="0" y="37.2" width="64" height="26.8" fill="#1a5f6e" />
    <path
      d="M8 37.4c5.6-1.8 11 1.6 17.4-.2 6.2-1.6 11.2 1.6 17.4-.2 4.6-1.2 8.6 1.2 12.4.2"
      fill="none"
      stroke="#d7eef2"
      stroke-width="2.2"
      stroke-linecap="round"
    />
    <rect x="29.6" y="11.2" width="4.8" height="27.2" rx="2.4" fill="#e8a23a" />
    <rect x="29.6" y="16.2" width="4.8" height="3.2" fill="#1a2428" />
    <rect x="29.6" y="24.6" width="4.8" height="3.2" fill="#c4452d" />
    <path
      d="M32 38.4c5 1 8 4 8 8.2 0 5-3.6 8.2-8 9.2-4.4-1-8-4.2-8-9.2 0-4.2 3-7.2 8-8.2Z"
      fill="#2a8a78"
    />
    <rect x="20" y="55.6" width="24" height="2.2" rx="1.1" fill="#d7e6e4" />
    </g>
    <circle cx="32" cy="32" r="29.2" fill="none" stroke="#d7e6e4" stroke-width="1.6" />
  </svg>
{/if}
