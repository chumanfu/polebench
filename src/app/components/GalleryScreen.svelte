<script lang="ts">
  import { galleryRigs } from "../graphics/gallery-rigs";
  import HookStrip from "./rig/HookStrip.svelte";
  import RigDiagram from "./RigDiagram.svelte";

  const items = galleryRigs();
</script>

<section class="gallery-page">
  <h2>Rig drawing gallery</h2>
  <p class="muted">Dev page. Open it with <code>?gallery=1</code>. These drawings are the still rig view, not the later animation.</p>
  <HookStrip />
  <div class="gallery-grid">
    {#each items as item (item.id)}
      <article class="card stack">
        <h3>{item.title}</h3>
        <p class="muted">{item.note}</p>
        <RigDiagram rig={item.rig} />
      </article>
    {/each}
  </div>
</section>
