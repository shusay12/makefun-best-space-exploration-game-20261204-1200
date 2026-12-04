// Synthesised sound only: every bleep, ping and chime is a WebAudio oscillator,
// no audio files, no network. The context is created on the first user gesture
// (browsers require one); every call before that is a silent no-op, and headless
// screenshot runs never touch it.
export function createAudio() {
  let context = null;
  let muted = false;
  let thrustOsc = null;
  let thrustGain = null;

  /** Call from a user gesture; safe to call any time. */
  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      context = new AudioContext();
      thrustOsc = context.createOscillator();
      thrustOsc.type = 'sawtooth';
      thrustOsc.frequency.value = 52;
      thrustGain = context.createGain();
      thrustGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      thrustOsc.connect(filter);
      filter.connect(thrustGain);
      thrustGain.connect(context.destination);
      thrustOsc.start();
    } catch {
      context = null;
    }
  }

  function tone(frequency, seconds, type, volume, when) {
    if (!context || muted) return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.value = frequency;
      const start = context.currentTime + (when || 0);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(start);
      osc.stop(start + seconds + 0.05);
    } catch {
      // Sound is garnish: a failed note never breaks the game.
    }
  }

  return {
    ensure,
    toggleMute() {
      muted = !muted;
      if (thrustGain) thrustGain.gain.value = 0;
      return muted;
    },
    /** The engine hum follows the thrust key, quiet and low. */
    setThrust(on) {
      if (!context || !thrustGain || muted) return;
      try {
        thrustGain.gain.setTargetAtTime(on ? 0.035 : 0, context.currentTime, 0.08);
      } catch {
        // Ignore.
      }
    },
    /** A scan starting: two rising pings. */
    scanStart() {
      tone(660, 0.14, 'sine', 0.12);
      tone(880, 0.18, 'sine', 0.1, 0.09);
    },
    /** A discovery landing: a small major arpeggio. */
    discovery() {
      tone(523.25, 0.22, 'triangle', 0.14);
      tone(659.25, 0.22, 'triangle', 0.14, 0.1);
      tone(783.99, 0.34, 'triangle', 0.14, 0.2);
    },
    /** The ion thruster upgrade: a bright sweep up. */
    upgrade() {
      tone(440, 0.4, 'sawtooth', 0.06);
      tone(880, 0.4, 'sawtooth', 0.05, 0.12);
      tone(1318.5, 0.5, 'sine', 0.1, 0.24);
    },
    /** Docking at Haven Ring: a soft two-note welcome. */
    dock() {
      tone(392, 0.25, 'sine', 0.12);
      tone(587.33, 0.4, 'sine', 0.12, 0.16);
    },
    /** The survey won: a slow four-note fanfare. */
    win() {
      tone(523.25, 0.3, 'triangle', 0.15);
      tone(659.25, 0.3, 'triangle', 0.15, 0.18);
      tone(783.99, 0.3, 'triangle', 0.15, 0.36);
      tone(1046.5, 0.7, 'triangle', 0.16, 0.54);
    },
    /** The voyage lost: two low notes falling away. */
    lose() {
      tone(220, 0.5, 'sine', 0.14);
      tone(146.83, 0.9, 'sine', 0.14, 0.3);
    },
    /** A click on empty space setting a course: one short tick. */
    tick() {
      tone(1200, 0.05, 'square', 0.04);
    },
  };
}
