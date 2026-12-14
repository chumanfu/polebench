<script lang="ts">
  import { onMount } from "svelte";
  import InputsScreen from "./components/InputsScreen.svelte";
  import ResultScreen from "./components/ResultScreen.svelte";
  import GalleryScreen from "./components/GalleryScreen.svelte";
  import StartScreen from "./components/StartScreen.svelte";
  import { FIRST_LOAD_OFFLINE, needsFirstConnection } from "./lib/offline";
  import { UPDATE_AVAILABLE, UPDATE_RELOAD } from "./lib/pwa-copy";
  import { applyUpdate, subscribeUpdate, updateAvailable } from "./lib/pwa-update";
  import { listSavedRigs, loadSession, saveSession } from "./lib/persist";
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
  import type { DisplayUnit } from "../engine/index";

  const gallery = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("gallery") === "1";
  let session = $state<BuilderSession>(createSession());
  let saved = $state<SavedRigRecord[]>([]);
  let ready = $state(false);
  let blocked = $state(false);
  let installEvent = $state<BeforeInstallPromptEvent | null>(null);
  let persistError = $state<string | null>(null);
  let showUpdate = $state(false);

  interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
  }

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

  onMount(() => {
    const onInstall = (event: Event) => {
      event.preventDefault();
      installEvent = event as BeforeInstallPromptEvent;
    };
    window.addEventListener("beforeinstallprompt", onInstall);
    showUpdate = updateAvailable();
    const stopUpdate = subscribeUpdate(() => {
      showUpdate = updateAvailable();
    });

    void (async () => {
      blocked = await needsFirstConnection();
      if (!blocked) {
        const stored = await loadSession();
        if (stored) session = stored;
        await refreshSaved();
      }
      ready = true;
    })();

    return () => {
      window.removeEventListener("beforeinstallprompt", onInstall);
      stopUpdate();
    };
  });

  async function installApp() {
    if (!installEvent) return;
    await installEvent.prompt();
    installEvent = null;
  }
</script>

<div class="app" class:gallery-app={gallery}>
  {#if showUpdate}
    <div class="update-banner" role="status">
      <p>{UPDATE_AVAILABLE}</p>
      <button class="primary" type="button" onclick={() => void applyUpdate()}>{UPDATE_RELOAD}</button>
    </div>
  {/if}
  <header class="app-header">
    <div>
      <h1>PoleBench</h1>
      <p class="muted">Still-water pole rig builder</p>
    </div>
    <div class="choice">
      <button type="button" class:primary={session.form.displayUnit === "ft-in"} onclick={() => persist(setUnit(session, "ft-in"))}>ft / in</button>
      <button type="button" class:primary={session.form.displayUnit === "m"} onclick={() => persist(setUnit(session, "m" as DisplayUnit))}>metres</button>
    </div>
  </header>

  {#if gallery}
    <GalleryScreen />
  {:else if !ready}
    <p>Loading the builder…</p>
  {:else if blocked}
    <p class="error">{FIRST_LOAD_OFFLINE}</p>
  {:else}
    {#if persistError}
      <p class="error">{persistError}</p>
    {/if}
    {#if session.message}
      <p class="error">{session.message}</p>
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
</div>
