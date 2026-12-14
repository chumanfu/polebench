<script lang="ts">
  import { GALLERY_HOOK_REFERENCES, GALLERY_HOOK_SHAPES, hookExtent } from "../../graphics/hook-profile";
  import RigHook from "./RigHook.svelte";

  const sizes = [12, 16, 20] as const;
  const uid = "gallery-hooks";
  const photoH = 372;
</script>

<section class="hook-strip">
  <h3>Reference comparison</h3>
  <p class="muted">
    The photo is the shape reference. Left to right: QM1, Pellet Waggler, X-Strong, LWG, LWG Spade.
    Each crop sits beside the drawn hook for that name. The bend is a smooth round U. The point rises as a nearly straight arm, and only the short tip leans in. Wire stays even until that tip.
  </p>
  <div class="compare">
    {#each GALLERY_HOOK_REFERENCES as item (item.label)}
      <figure class="pair">
        <div
          class="crop"
          style="--sx: {item.cropX}; --sw: {item.cropW}; --sh: {photoH}"
          role="img"
          aria-label="Reference photo crop, {item.label}"
        >
          <img src="/reference-guru-hooks.png" alt="" />
        </div>
        <svg class="drawn" viewBox="0 0 72 92" role="img" aria-label="Drawn {item.label}">
          <rect width="72" height="92" rx="6" fill="#efe8d8" />
          <RigHook
            x={22}
            y={92 - hookExtent(item.profile, 12) - 6}
            size={12}
            barbed={false}
            profile={item.profile}
            uid="{uid}-ref-{item.label}"
          />
        </svg>
        <figcaption>{item.label}</figcaption>
      </figure>
    {/each}
  </div>

  <h3>Hook styles</h3>
  <p class="muted">
    Sizes 12, 16 and 20. A higher number is a smaller hook. Where a gallery name matches the photo, that row uses the photo name.
    The library still stores a group, not a brand pattern, so the rig drawing picks the nearest shape. Pole hooks stay on a spade even when the photo reference for that name is eyed.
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
  .compare {
    display: grid;
    gap: 0.8rem;
  }
  .pair {
    margin: 0;
    display: grid;
    grid-template-columns: 7.2rem 4.6rem;
    gap: 0.35rem 0.5rem;
    align-items: end;
  }
  .pair figcaption {
    grid-column: 1 / -1;
    font-size: 0.9rem;
  }
  .crop {
    height: 9rem;
    overflow: hidden;
    position: relative;
    background: #fff;
    border-radius: 6px;
  }
  .crop img {
    position: absolute;
    height: 9rem;
    width: auto;
    max-width: none;
    left: calc(-1 * var(--sx) / var(--sh) * 9rem);
  }
  .drawn {
    width: 4.6rem;
    height: auto;
    display: block;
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
    .compare {
      grid-template-columns: repeat(5, minmax(0, 1fr));
    }
    .hook-row {
      grid-template-columns: 22rem 1fr;
    }
  }
</style>
