<script lang="ts">
  let {
    message,
    onClose,
  }: {
    message: string;
    onClose: () => void;
  } = $props();
</script>

<section class="card stack">
  <p class="screen-kicker">Share link</p>
  <h2>Shared rig</h2>
  <p class="error">{message}</p>
  <p class="muted">No rig was opened from this link.</p>
  <button class="primary" type="button" onclick={onClose}>Back to PoleBench</button>
</section>
