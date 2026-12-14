<script lang="ts">
  import { GALLERY_HOOK_SHAPES, hookExtent } from "../../graphics/hook-profile";
  import RigHook from "./RigHook.svelte";

  const sizes = [12, 16, 20] as const;
  const uid = "gallery-hooks";
</script>

<section class="hook-strip">
  <h3>Hook styles</h3>
  <p class="muted">
    Sizes 12, 16 and 20. A higher number is a smaller hook. Shapes follow the Guru pages and retailer notes beside each row.
    The library still stores a group, not a brand pattern, so the rig drawing picks the nearest shape.
  </p>
  {#each GALLERY_HOOK_SHAPES as profile (profile.shape)}
    <article class="hook-row">
      <svg
        class="hook-board"
        viewBox="0 0 220 92"
        role="img"
        aria-label="{profile.label}, sizes 12, 16 and 20"
      >
        <rect width="220" height="92" rx="8" fill="#efe8d8" />
        {#each sizes as size, index (size)}
          {@const extent = hookExtent(profile, size)}
          <RigHook
            x={28 + index * 68}
            y={92 - extent - 8}
            {size}
            barbed={profile.shape === "pole-special"}
            {profile}
            uid="{uid}-{profile.shape}-{size}"
          />
          <text x={28 + index * 68} y="86" text-anchor="middle" font-size="10" fill="#243036">{size}</text>
        {/each}
      </svg>
      <div>
        <strong>{profile.label}</strong>
        <p class="muted">{profile.note}</p>
      </div>
    </article>
  {/each}
</section>

<style>
  .hook-strip {
    display: grid;
    gap: 0.8rem;
    margin: 1rem 0 1.4rem;
  }
  .hook-row {
    display: grid;
    gap: 0.6rem;
    align-items: center;
  }
  .hook-board {
    width: 100%;
    max-width: 22rem;
    height: auto;
    display: block;
  }
  .hook-row p {
    margin: 0.2rem 0 0;
  }
  @media (min-width: 800px) {
    .hook-row {
      grid-template-columns: 22rem 1fr;
    }
  }
</style>
