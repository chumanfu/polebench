<script lang="ts">
  import { onMount } from "svelte";
  import InputsScreen from "./components/InputsScreen.svelte";
  import ResultScreen from "./components/ResultScreen.svelte";
  import GalleryScreen from "./components/GalleryScreen.svelte";
  import StartScreen from "./components/StartScreen.svelte";
  import SharedRigScreen from "./components/SharedRigScreen.svelte";
  import ShareErrorScreen from "./components/ShareErrorScreen.svelte";
  import LogoMark from "./components/LogoMark.svelte";
  import Wordmark from "./components/Wordmark.svelte";
  import { FIRST_LOAD_OFFLINE, needsFirstConnection } from "./lib/offline";
  import { UPDATE_AVAILABLE, UPDATE_RELOAD } from "./lib/pwa-copy";
  import { applyUpdate, subscribeUpdate, updateAvailable } from "./lib/pwa-update";
  import { listSavedRigs, loadSession, saveSession } from "./lib/persist";
  import { decodeShareHash, isShareHash } from "./lib/share-codec";
  import {
    continueRig,
    createSession,
    goToStart,
    applyRenamedSave,
    forgetDeletedSave,
    hasWorkInProgress,
    openSavedRig,
    setUnit,
    startNewRig,
    type BuilderSession,
    type SavedRigRecord,
  } from "./lib/session";
  import type { DisplayUnit, Rig } from "../engine/index";

  const gallery = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("gallery") === "1";
  let session = $state<BuilderSession>(createSession());
  let saved = $state<SavedRigRecord[]>([]);
  let ready = $state(false);
  let blocked = $state(false);
  let installEvent = $state<BeforeInstallPromptEvent | null>(null);
  let persistError = $state<string | null>(null);
  let showUpdate = $state(false);
  let shareRig = $state<Rig | null>(null);
  let shareError = $state<string | null>(null);
  let shareLoading = $state(false);

  interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
  }

  const landing = $derived(
    ready &&
      !blocked &&
      !shareLoading &&
      !shareRig &&
      !shareError &&
      !gallery &&
      session.screen === "start",
  );

  async function refreshSaved() {
    saved = await listSavedRigs();
  }

  async function persist(next: BuilderSession) {
    session = next;
    try {
      await saveSession(JSON.parse(JSON.stringify(next)) as BuilderSession);
      persistError = null;
    } catch {
      persistError = "The rig in progress was not saved on this device.";
    }
  }

  async function readShareHash() {
    if (!isShareHash(window.location.hash)) {
      shareRig = null;
      shareError = null;
      shareLoading = false;
      return;
    }
    shareLoading = true;
    const decoded = await decodeShareHash(window.location.hash);
    shareLoading = false;
    if (decoded.ok) {
      shareRig = decoded.rig;
      shareError = null;
      return;
    }
    shareRig = null;
    shareError = decoded.message;
  }

  function closeShare() {
    shareRig = null;
    shareError = null;
    history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  }

  onMount(() => {
    const onInstall = (event: Event) => {
      event.preventDefault();
      installEvent = event as BeforeInstallPromptEvent;
    };
    const onHash = () => {
      void readShareHash();
    };
    window.addEventListener("beforeinstallprompt", onInstall);
    showUpdate = updateAvailable();
    const stopUpdate = subscribeUpdate(() => {
      showUpdate = updateAvailable();
    });
    window.addEventListener("hashchange", onHash);

    void (async () => {
      blocked = await needsFirstConnection();
      if (!blocked) {
        const stored = await loadSession();
        if (stored) session = stored;
        await refreshSaved();
        await readShareHash();
      }
      ready = true;
    })();

    return () => {
      window.removeEventListener("beforeinstallprompt", onInstall);
      stopUpdate();
      window.removeEventListener("hashchange", onHash);
    };
  });

  async function installApp() {
    if (!installEvent) return;
    await installEvent.prompt();
    installEvent = null;
  }
</script>

<div class="app" class:landing class:gallery-app={gallery && !shareRig && !shareError && !shareLoading}>
  <a class="skip" href="#main">Skip to content</a>
  {#if showUpdate}
    <div class="update-banner" role="status">
      <p>{UPDATE_AVAILABLE}</p>
      <button class="primary" type="button" onclick={() => void applyUpdate()}>{UPDATE_RELOAD}</button>
    </div>
  {/if}
  <header class="app-header">
    <button class="brand" type="button" onclick={() => persist(goToStart(session))} aria-label="PoleBench home">
      <LogoMark size={40} compact />
      <span class="brand-copy">
        <Wordmark compact />
        <span class="brand-sub">Still-water pole rigs</span>
      </span>
    </button>
    <div class="unit-toggle" role="group" aria-label="Display units">
      <button type="button" class:primary={session.form.displayUnit === "ft-in"} onclick={() => persist(setUnit(session, "ft-in"))}>ft / in</button>
      <button type="button" class:primary={session.form.displayUnit === "m"} onclick={() => persist(setUnit(session, "m" as DisplayUnit))}>metres</button>
    </div>
  </header>

  <main id="main">
    {#if !ready}
      <p>Loading the builder…</p>
    {:else if blocked}
      <p class="error">{FIRST_LOAD_OFFLINE}</p>
    {:else if shareLoading}
      <p>Opening the shared rig…</p>
    {:else if shareError}
      <ShareErrorScreen message={shareError} onClose={closeShare} />
    {:else if shareRig}
      <SharedRigScreen
        rig={shareRig}
        onCopied={refreshSaved}
        onOpenCopy={(record) => {
          closeShare();
          void persist(openSavedRig(session, record));
        }}
        onClose={closeShare}
      />
    {:else if gallery}
      <GalleryScreen />
    {:else}
      {#if persistError}
        <p class="error">{persistError}</p>
      {/if}
      {#if session.message}
        <p class={session.message.toLowerCase().includes("saved") && !session.message.toLowerCase().includes("not") ? "ok" : "error"}>{session.message}</p>
      {/if}

      {#if session.screen === "start"}
        <StartScreen
          {session}
          {saved}
          canContinue={hasWorkInProgress(session) || session.rig !== null}
          canInstall={installEvent !== null}
          onNew={() => persist(startNewRig(session))}
          onContinue={() => persist(continueRig(session))}
          onOpen={(record) => persist(openSavedRig(session, record))}
          onLibraryChanged={refreshSaved}
          onRenamed={(id, name) => persist(applyRenamedSave(session, id, name))}
          onDuplicated={() => undefined}
          onDeleted={(id) => persist(forgetDeletedSave(session, id))}
          onInstall={installApp}
        />
      {:else if session.screen === "inputs"}
        <InputsScreen
          {session}
          onChange={(next) => persist(next)}
          onBack={() => persist(goToStart(session))}
        />
      {:else}
        <ResultScreen
          {session}
          onChange={(next) => persist(next)}
          onSaved={refreshSaved}
        />
      {/if}
    {/if}
  </main>
</div>
