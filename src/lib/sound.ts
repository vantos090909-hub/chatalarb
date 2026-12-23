let context: AudioContext | null = null;

// Browsers keep sound off until the visitor touches the page, so it is prepared on each gesture.
function unlock() {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
  } catch {
    // No audio device: the chat stays silent.
  }
}
window.addEventListener('pointerdown', unlock, { passive: true });
window.addEventListener('keydown', unlock);

/** Two short rising notes: a message or another piece of news. */
export const chime = () => ring([659, 988], 0.13);
/** Three quick high notes: someone called you by name. */
export const callTone = () => ring([1047, 1319, 1568], 0.09);

function ring(notes: number[], gap: number) {
  if (context?.state !== 'running') return;
  const start = context.currentTime;
  notes.forEach((frequency, index) => {
    const at = start + index * gap;
    const tone = context!.createOscillator();
    const volume = context!.createGain();
    tone.type = 'sine';
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(0.16, at + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.32);
    tone.connect(volume).connect(context!.destination);
    tone.start(at);
    tone.stop(at + 0.34);
  });
}
