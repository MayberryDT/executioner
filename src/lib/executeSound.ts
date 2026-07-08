import executeSoundFile from '@/assets/execute-sound.mp3';

let audioContext: AudioContext | null = null;
let audioBuffer: AudioBuffer | null = null;
let preloadPromise: Promise<void> | null = null;
let unlockPromise: Promise<void> | null = null;
let fallbackAudio: HTMLAudioElement | null = null;

const getAudioContext = () => {
  if (!audioContext) {
    audioContext = new AudioContext();
  }
  return audioContext;
};

const ensureFallbackAudio = () => {
  if (!fallbackAudio) {
    fallbackAudio = new Audio(executeSoundFile);
    fallbackAudio.preload = 'auto';
    fallbackAudio.volume = 0.5;
  }
  return fallbackAudio;
};

export const preloadExecuteSound = () => {
  if (preloadPromise) return preloadPromise;
  preloadPromise = (async () => {
    try {
      const context = getAudioContext();
      const response = await fetch(executeSoundFile);
      const arrayBuffer = await response.arrayBuffer();
      audioBuffer = await context.decodeAudioData(arrayBuffer);
    } catch (error) {
      ensureFallbackAudio().load();
      return;
    }

    ensureFallbackAudio().load();
  })();

  return preloadPromise;
};

export const unlockExecuteSound = () => {
  if (unlockPromise) return unlockPromise;
  unlockPromise = (async () => {
    try {
      const context = getAudioContext();
      if (context.state === 'suspended') {
        await context.resume();
      }

      if (!audioBuffer) {
        await preloadExecuteSound();
      }

      if (audioBuffer) {
        const source = context.createBufferSource();
        const gain = context.createGain();
        gain.gain.value = 0;
        source.buffer = audioBuffer;
        source.connect(gain).connect(context.destination);
        source.start(0);
        source.stop(context.currentTime + 0.01);
      }

      const element = ensureFallbackAudio();
      element.muted = true;
      try {
        await element.play();
        element.pause();
        element.currentTime = 0;
      } catch {
        // Ignore autoplay errors; we only want to unlock on user gesture.
      } finally {
        element.muted = false;
      }
    } catch {
      // Ignore unlock failures; playback will fallback to HTMLAudio.
    }
  })();

  return unlockPromise;
};

export const playExecuteSound = () => {
  try {
    if (audioContext && audioBuffer) {
      if (audioContext.state === 'suspended') {
        void audioContext.resume();
      }
      const source = audioContext.createBufferSource();
      const gain = audioContext.createGain();
      gain.gain.value = 0.5;
      source.buffer = audioBuffer;
      source.connect(gain).connect(audioContext.destination);
      source.start(0);
      return;
    }
  } catch {
    // Fall through to HTMLAudio fallback.
  }

  try {
    const element = ensureFallbackAudio();
    element.currentTime = 0;
    element.volume = 0.5;
    void element.play();
  } catch {
    const fallback = new Audio(executeSoundFile);
    fallback.volume = 0.5;
    void fallback.play();
  }
};
