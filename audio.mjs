const clips = {
  startup: 'startup.mp3', selected: 'selected.mp3', deselected: 'deselected.mp3',
  takeoff: 'takeoff.mp3', landing: 'landing.mp3', dock: 'dock.mp3', undock: 'undock.mp3',
  ftl: 'ftl-f8a2c473.mp3', orbit: 'env_ship_up.wav'
};
const localClips = new Set(['takeoff', 'landing', 'dock', 'undock', 'ftl', 'orbit']);
const storageKey = 'hyperion.audio.volume';

export function installAudio(doc) {
  const win = doc.defaultView;
  const sliders = [...doc.querySelectorAll('[data-audio-volume]')];
  const buffers = new Map();
  const localSources = new Set();
  let volume = 100;
  let context, output, orbitOutput;
  let localGeneration = 0;
  let terminalReady = false;
  let startupScheduled = false;

  try {
    const saved = win.localStorage.getItem(storageKey);
    if (saved !== null && saved.trim() && Number.isFinite(Number(saved))) {
      volume = Math.min(100, Math.max(0, Number(saved)));
    }
  } catch { /* Storage can be disabled in private browsing. */ }

  function applyVolume() {
    if (output) output.gain.value = volume / 100;
    for (const slider of sliders) {
      slider.value = String(volume);
      slider.setAttribute('aria-valuetext', volume + '%');
      slider.parentElement.querySelector('output').textContent = volume + '%';
    }
  }
  applyVolume();
  for (const slider of sliders) {
    slider.addEventListener('input', () => {
      volume = Number(slider.value);
      applyVolume();
      try { win.localStorage.setItem(storageKey, String(volume)); } catch {}
    });
  }

  function loadClip(name) {
    if (!buffers.has(name)) {
      const url = new URL('./audio/' + clips[name], import.meta.url);
      const pending = win.fetch(url).then(response => {
        if (!response.ok) throw new Error('Audio HTTP ' + response.status);
        return response.arrayBuffer();
      }).then(bytes => context.decodeAudioData(bytes)).catch(error => {
        buffers.delete(name);
        throw error;
      });
      buffers.set(name, pending);
    }
    return buffers.get(name);
  }

  async function emit(name, waitForWake = false) {
    if (!context || !volume || doc.hidden) return;
    const local = localClips.has(name);
    const generation = localGeneration;
    if (context.state !== 'running') {
      // UI selection can fire during the same gesture that unlocks audio.
      // Simulation actions before that gesture should never accumulate.
      if (!waitForWake) return;
      try { await context.resume(); } catch { return; }
    }
    try {
      const buffer = await loadClip(name);
      if (context.state !== 'running' || !volume || doc.hidden || (local && generation !== localGeneration)) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(name === 'orbit' ? orbitOutput : output);
      if (local) localSources.add(source);
      source.onended = () => {
        localSources.delete(source);
        source.disconnect();
      };
      source.start();
    } catch { /* An unavailable clip must not interrupt the simulation. */ }
  }

  function onRunning() {
    if (!terminalReady || context.state !== 'running' || startupScheduled || doc.hidden) return;
    startupScheduled = true;
    void emit('startup');
  }
  function wake() {
    const AudioContext = win.AudioContext || win.webkitAudioContext;
    if (!AudioContext || doc.hidden) return;
    try {
      if (!context) {
        context = new AudioContext();
        output = context.createGain();
        output.connect(context.destination);
        orbitOutput = context.createGain();
        orbitOutput.gain.value = 10 ** (-5 / 20);
        orbitOutput.connect(output);
        applyVolume();
        context.addEventListener('statechange', onRunning);
      }
      if (context.state === 'running') onRunning();
      else context.resume().then(onRunning).catch(() => {});
    } catch { /* A later activation can retry context creation. */ }
  }
  function stopLocal() {
    ++localGeneration;
    for (const source of localSources) source.stop();
    localSources.clear();
  }
  for (const type of ['pointerdown', 'pointerup', 'keydown', 'click']) {
    doc.addEventListener(type, wake, { capture: true, passive: true });
  }
  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden) stopLocal();
    else wake();
  });
  win.addEventListener('pageshow', event => {
    if (event.persisted) {
      startupScheduled = false;
      wake();
    }
  });
  wake();

  // Decoding works even while autoplay is suspended. Never wait for a gesture to open the UI.
  const startupReady = context && volume ? loadClip('startup').catch(() => {}) : Promise.resolve();
  return {
    startupReady,
    openTerminal() {
      terminalReady = true;
      wake();
    },
    play(name) {
      if (terminalReady && name !== 'startup' && Object.hasOwn(clips, name)) {
        void emit(name, !localClips.has(name));
      }
    },
    stopLocal
  };
}
