/**
 * Studio Guitar Web Audio Engine
 * Physical-modeling Karplus-Strong guitar synthesis (Acoustic Steel & Electric),
 * Capo pitch shift, Effects Pedalboard (Drive, Tone, Delay, Reverb),
 * Lo-fi Studio Drumbeat / Metronome, MIDI accompaniment synth, and WAV recorder.
 */
(function (global) {
  'use strict';

  // Standard 6-string guitar tuning (string 6 low E2 -> string 1 high E4)
  const STANDARD_TUNING = [40, 45, 50, 55, 59, 64]; // E2, A2, D3, G3, B3, E4

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function makeDistortionCurve(amount) {
    const samples = 2048;
    const curve = new Float32Array(samples);
    const k = 1 + amount * 36;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      // Asymmetric warm tube-like soft clipping
      const shifted = x + 0.08 * amount;
      const y = Math.tanh(k * shifted) - Math.tanh(k * 0.08 * amount);
      curve[i] = y / Math.tanh(k * (1 + 0.08 * amount));
    }
    return curve;
  }

  function createStudioReverbIR(ctx, duration = 1.65, decay = 2.6) {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        // Subtle early room reflections in first 45ms
        const white = (Math.random() * 2 - 1);
        lp = lp * 0.55 + white * 0.45;
        let sample = lp * env;
        if (i === Math.floor(rate * (0.014 + ch * 0.003))) sample += 0.45;
        if (i === Math.floor(rate * (0.029 + ch * 0.004))) sample += 0.28;
        if (i === Math.floor(rate * (0.047 - ch * 0.002))) sample += 0.16;
        data[i] = sample * 0.72;
      }
    }
    return impulse;
  }

  /**
   * Generate a realistic Karplus-Strong plucked guitar string buffer
   * with exact allpass fractional-delay tuning and pluck-position comb filtering.
   */
  function synthesizeStringBuffer(ctx, midi, guitarType, muted) {
    const sr = ctx.sampleRate;
    const freq = midiToFreq(midi);
    const duration = muted ? 0.24 : (guitarType === 'electric' ? 3.2 : 2.9);
    const totalSamples = Math.floor(sr * duration);
    const buffer = ctx.createBuffer(1, totalSamples, sr);
    const out = buffer.getChannelData(0);

    // Loop lowpass stiffness (0.5 = classic KS damping, lower = brighter sustain)
    const s = muted ? 0.65 : (guitarType === 'electric' ? 0.34 : 0.46);

    const period = sr / freq;
    // Account for exact low-frequency phase delay (s samples) of the 2-point loop filter
    const exactDelay = Math.max(2.0, period - s);
    const N = Math.floor(exactDelay);
    const alpha = exactDelay - N;
    const apCoeff = (1 - alpha) / (1 + alpha);

    // Build initial string pluck excitation
    const excLen = N + 2;
    const exc = new Float32Array(excLen);
    // Pick position ratio along string (comb filter creates real guitar harmonic warmth)
    const pickRatio = guitarType === 'electric' ? 0.16 : 0.24;
    const pickOffset = Math.max(1, Math.floor(N * pickRatio));

    // Seed filtered noise burst (softer lowpass for acoustic warmth, crisper for electric)
    const noiseSmooth = guitarType === 'electric' ? 0.42 : 0.56;
    let prevNoise = 0;
    const rawNoise = new Float32Array(excLen);
    for (let i = 0; i < excLen; i++) {
      const r = Math.random() * 2 - 1;
      prevNoise = prevNoise * noiseSmooth + r * (1 - noiseSmooth);
      rawNoise[i] = prevNoise;
    }

    // Apply pick-position comb filter & gentle fundamental warmth
    let mean = 0;
    for (let i = 0; i < excLen; i++) {
      const delayed = i >= pickOffset ? rawNoise[i - pickOffset] : 0;
      const sineBody = 0.22 * Math.sin((2 * Math.PI * i) / period);
      const val = (rawNoise[i] - 0.72 * delayed) + sineBody;
      exc[i] = val;
      mean += val;
    }
    mean /= excLen;
    for (let i = 0; i < excLen; i++) {
      exc[i] -= mean;
    }

    // Frequency-dependent loop attenuation (higher notes decay naturally faster)
    const pitchNorm = Math.min(1, Math.max(0, (midi - 40) / 44));
    let rho;
    if (muted) {
      rho = 0.905 - pitchNorm * 0.03;
    } else if (guitarType === 'electric') {
      rho = 0.9978 - pitchNorm * 0.0022;
    } else {
      rho = 0.9964 - pitchNorm * 0.0032;
    }

    // Fill initial period
    for (let i = 0; i < excLen && i < totalSamples; i++) {
      out[i] = exc[i];
    }

    // Karplus-Strong loop with first-order allpass fractional delay
    let apPrevIn = 0;
    let apPrevOut = 0;
    let dcPrevIn = 0;
    let dcPrevOut = 0;

    for (let i = excLen; i < totalSamples; i++) {
      const y1 = out[i - N];
      const y2 = out[i - N - 1];
      const lp = (1 - s) * y1 + s * y2;
      const apOut = apCoeff * (lp - apPrevOut) + apPrevIn;
      apPrevIn = lp;
      apPrevOut = apOut;
      const damped = apOut * rho;
      // Mild DC blocker
      const dcOut = damped - dcPrevIn + 0.997 * dcPrevOut;
      dcPrevIn = damped;
      dcPrevOut = dcOut;
      out[i] = dcOut;
    }

    // Normalize + subtle pick attack click + smooth tail fade-out
    let peak = 0;
    for (let i = 0; i < totalSamples; i++) {
      const a = Math.abs(out[i]);
      if (a > peak) peak = a;
    }
    const targetPeak = muted ? 0.58 : (0.76 - pitchNorm * 0.14);
    const scale = peak > 0.0001 ? targetPeak / peak : 1;

    const fadeSamples = Math.min(Math.floor(sr * 0.08), totalSamples);
    const fadeStart = totalSamples - fadeSamples;
    const attackSamples = Math.floor(sr * 0.0035);

    for (let i = 0; i < totalSamples; i++) {
      let v = out[i] * scale;
      if (i < attackSamples) {
        v *= i / attackSamples;
      }
      if (i >= fadeStart) {
        v *= (totalSamples - i) / fadeSamples;
      }
      out[i] = v;
    }

    return buffer;
  }

  class StudioAudioEngine {
    constructor() {
      this.ctx = null;
      this.initialized = false;
      this.guitarType = 'acoustic'; // 'acoustic' | 'electric'
      this.capo = 0; // 0..7 semitones
      this.masterVolume = 0.85;

      // Effects state
      this.fx = {
        driveOn: false,
        drive: 0.35, // 0..1
        tone: 0.72,  // 0..1
        delayOn: false,
        delayMix: 0.28,
        delayTime: 0.32,
        reverbOn: true,
        reverbMix: 0.26
      };

      // Synthesis buffer cache
      this.bufferCache = new Map();
      // Active guitar voices per string (for choke/mute & re-pluck realism)
      this.activeVoices = [];
      this.stringVoices = new Array(6).fill(null);

      // Drumbeat / Metronome state
      this.drumStyle = 'off'; // 'off' | 'metronome' | 'lofi' | 'folk'
      this.bpm = 92;
      this.drumTimer = null;
      this.drumStep = 0;
      this.nextDrumTime = 0;
      this.onDrumHit = null;

      // Recording state
      this.isRecording = false;
      this.recLeft = [];
      this.recRight = [];
      this.recLength = 0;
      this.recorderNode = null;
      this.recStartTime = 0;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
        this._buildGraph();
        this.initialized = true;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return this.ctx;
    }

    _buildGraph() {
      const ctx = this.ctx;

      // Input bus for guitar voices
      this.guitarInput = ctx.createGain();
      this.guitarInput.gain.value = 1.0;

      // Acoustic body resonance EQ
      this.bodyLow = ctx.createBiquadFilter();
      this.bodyLow.type = 'peaking';
      this.bodyLow.frequency.value = 112;
      this.bodyLow.Q.value = 1.3;

      this.bodyMid = ctx.createBiquadFilter();
      this.bodyMid.type = 'peaking';
      this.bodyMid.frequency.value = 235;
      this.bodyMid.Q.value = 1.5;

      this.bodyPresence = ctx.createBiquadFilter();
      this.bodyPresence.type = 'peaking';
      this.bodyPresence.frequency.value = 2600;
      this.bodyPresence.Q.value = 0.9;

      // Drive pedal (clean path vs driven path)
      this.driveDry = ctx.createGain();
      this.driveWet = ctx.createGain();
      this.drivePre = ctx.createGain();
      this.driveShaper = ctx.createWaveShaper();
      this.driveShaper.oversample = '2x';
      this.driveCab = ctx.createBiquadFilter();
      this.driveCab.type = 'lowpass';
      this.driveCab.frequency.value = 4200;
      this.driveCab.Q.value = 0.85;
      this.drivePost = ctx.createGain();

      // Tone pedal
      this.toneFilter = ctx.createBiquadFilter();
      this.toneFilter.type = 'lowpass';
      this.toneFilter.Q.value = 0.7;

      // Delay pedal
      this.delayNode = ctx.createDelay(1.2);
      this.delayFeedback = ctx.createGain();
      this.delayFilter = ctx.createBiquadFilter();
      this.delayFilter.type = 'lowpass';
      this.delayFilter.frequency.value = 2400;
      this.delayWet = ctx.createGain();
      this.delayDry = ctx.createGain();
      this.delayDry.gain.value = 1.0;

      // Reverb pedal
      this.reverbConvolver = ctx.createConvolver();
      this.reverbConvolver.buffer = createStudioReverbIR(ctx);
      this.reverbWet = ctx.createGain();
      this.reverbDry = ctx.createGain();
      this.reverbDry.gain.value = 1.0;

      // Guitar channel post-FX
      this.guitarPost = ctx.createGain();
      this.guitarPost.gain.value = 1.0;

      // Separate buses for drums and MIDI accompaniment
      this.drumBus = ctx.createGain();
      this.drumBus.gain.value = 0.58;

      this.accompBus = ctx.createGain();
      this.accompBus.gain.value = 0.42;

      // Master compressor & gain & analyser
      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3.5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;

      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.82;
      this.analyserData = new Uint8Array(this.analyser.frequencyBinCount);

      // Wire Guitar Chain:
      // guitarInput -> bodyLow -> bodyMid -> bodyPresence -> [driveDry | drivePre->driveShaper->driveCab->drivePost->driveWet] -> toneFilter
      this.guitarInput.connect(this.bodyLow);
      this.bodyLow.connect(this.bodyMid);
      this.bodyMid.connect(this.bodyPresence);

      this.bodyPresence.connect(this.driveDry);
      this.driveDry.connect(this.toneFilter);

      this.bodyPresence.connect(this.drivePre);
      this.drivePre.connect(this.driveShaper);
      this.driveShaper.connect(this.driveCab);
      this.driveCab.connect(this.drivePost);
      this.drivePost.connect(this.driveWet);
      this.driveWet.connect(this.toneFilter);

      // toneFilter -> Delay (parallel dry + wet) -> postDelay
      this.postDelay = ctx.createGain();
      this.toneFilter.connect(this.delayDry);
      this.delayDry.connect(this.postDelay);

      this.toneFilter.connect(this.delayNode);
      this.delayNode.connect(this.delayFilter);
      this.delayFilter.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      this.delayFilter.connect(this.delayWet);
      this.delayWet.connect(this.postDelay);

      // postDelay -> Reverb (parallel dry + wet) -> guitarPost
      this.postDelay.connect(this.reverbDry);
      this.reverbDry.connect(this.guitarPost);

      this.postDelay.connect(this.reverbConvolver);
      this.reverbConvolver.connect(this.reverbWet);
      this.reverbWet.connect(this.guitarPost);

      // Mix all buses into compressor -> masterGain -> analyser -> destination
      this.guitarPost.connect(this.compressor);
      this.drumBus.connect(this.compressor);
      this.accompBus.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(ctx.destination);

      // Set up PCM recorder tap (silent output so no audio doubling)
      this._setupRecorderTap();
      this._applyGuitarCharacter();
      this._applyEffects();
    }

    _setupRecorderTap() {
      const ctx = this.ctx;
      try {
        const proc = ctx.createScriptProcessor(4096, 2, 2);
        const silent = ctx.createGain();
        silent.gain.value = 0;
        this.masterGain.connect(proc);
        proc.connect(silent);
        silent.connect(ctx.destination);
        proc.onaudioprocess = (ev) => {
          if (!this.isRecording) return;
          const inL = ev.inputBuffer.getChannelData(0);
          const inR = ev.inputBuffer.numberOfChannels > 1
            ? ev.inputBuffer.getChannelData(1)
            : inL;
          this.recLeft.push(new Float32Array(inL));
          this.recRight.push(new Float32Array(inR));
          this.recLength += inL.length;
        };
        this.recorderNode = proc;
      } catch (e) {
        console.warn('Recorder node unavailable:', e);
      }
    }

    _applyGuitarCharacter() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (this.guitarType === 'acoustic') {
        this.bodyLow.frequency.setTargetAtTime(112, t, 0.02);
        this.bodyLow.gain.setTargetAtTime(3.6, t, 0.02);
        this.bodyMid.frequency.setTargetAtTime(240, t, 0.02);
        this.bodyMid.gain.setTargetAtTime(2.2, t, 0.02);
        this.bodyPresence.frequency.setTargetAtTime(3400, t, 0.02);
        this.bodyPresence.gain.setTargetAtTime(2.6, t, 0.02);
      } else {
        // Electric guitar pickup midrange punch
        this.bodyLow.frequency.setTargetAtTime(160, t, 0.02);
        this.bodyLow.gain.setTargetAtTime(1.8, t, 0.02);
        this.bodyMid.frequency.setTargetAtTime(860, t, 0.02);
        this.bodyMid.gain.setTargetAtTime(3.8, t, 0.02);
        this.bodyPresence.frequency.setTargetAtTime(2350, t, 0.02);
        this.bodyPresence.gain.setTargetAtTime(3.2, t, 0.02);
      }
    }

    _applyEffects() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;

      // Drive
      if (this.fx.driveOn) {
        this.driveShaper.curve = makeDistortionCurve(this.fx.drive);
        this.drivePre.gain.setTargetAtTime(1.3 + this.fx.drive * 4.2, t, 0.02);
        this.drivePost.gain.setTargetAtTime(0.62 - this.fx.drive * 0.16, t, 0.02);
        this.driveCab.frequency.setTargetAtTime(4800 - this.fx.drive * 1400, t, 0.02);
        this.driveDry.gain.setTargetAtTime(0.08, t, 0.02);
        this.driveWet.gain.setTargetAtTime(1.0, t, 0.02);
      } else {
        this.driveDry.gain.setTargetAtTime(1.0, t, 0.02);
        this.driveWet.gain.setTargetAtTime(0.0, t, 0.02);
      }

      // Tone
      const toneFreq = 1200 * Math.pow(9.5, this.fx.tone); // ~1.2kHz -> ~11.4kHz
      this.toneFilter.frequency.setTargetAtTime(toneFreq, t, 0.02);

      // Delay
      this.delayNode.delayTime.setTargetAtTime(this.fx.delayTime, t, 0.03);
      this.delayFeedback.gain.setTargetAtTime(this.fx.delayOn ? 0.36 : 0.0, t, 0.03);
      this.delayWet.gain.setTargetAtTime(this.fx.delayOn ? this.fx.delayMix : 0.0, t, 0.03);

      // Reverb
      this.reverbWet.gain.setTargetAtTime(this.fx.reverbOn ? this.fx.reverbMix * 1.15 : 0.0, t, 0.03);
      this.reverbDry.gain.setTargetAtTime(1.0 - (this.fx.reverbOn ? this.fx.reverbMix * 0.25 : 0), t, 0.03);
    }

    setGuitarType(type) {
      this.guitarType = type === 'electric' ? 'electric' : 'acoustic';
      this._applyGuitarCharacter();
    }

    setCapo(semitones) {
      this.capo = Math.max(0, Math.min(7, Math.round(semitones)));
    }

    setEffect(name, value) {
      this.fx[name] = value;
      this._applyEffects();
    }

    setMasterVolume(vol) {
      this.masterVolume = Math.max(0, Math.min(1, vol));
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.02);
      }
    }

    _getBuffer(midi, muted) {
      const key = `${this.guitarType}:${midi}:${muted ? 1 : 0}`;
      let buf = this.bufferCache.get(key);
      if (!buf) {
        buf = synthesizeStringBuffer(this.ctx, midi, this.guitarType, muted);
        // Keep cache bounded
        if (this.bufferCache.size > 260) {
          const firstKey = this.bufferCache.keys().next().value;
          this.bufferCache.delete(firstKey);
        }
        this.bufferCache.set(key, buf);
      }
      return buf;
    }

    /**
     * Play a single guitar note (applies current Capo automatically unless ignoreCapo is true).
     */
    playNote(midi, opts = {}) {
      const ctx = this.ensureContext();
      const {
        velocity = 0.85,
        stringIndex = null,
        muted = false,
        delaySec = 0,
        ignoreCapo = false
      } = opts;

      const actualMidi = Math.max(36, Math.min(92, midi + (ignoreCapo ? 0 : this.capo)));
      const now = ctx.currentTime + delaySec;

      // Gently damp previous voice on the same physical string (realistic monophonic string)
      if (stringIndex !== null && stringIndex >= 0 && stringIndex < 6) {
        const prev = this.stringVoices[stringIndex];
        if (prev && prev.gain) {
          try {
            prev.gain.gain.cancelScheduledValues(now);
            prev.gain.gain.setValueAtTime(prev.gain.gain.value, now);
            prev.gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
            prev.src.stop(now + 0.032);
          } catch (_) {}
        }
      }

      const buf = this._getBuffer(actualMidi, muted);
      const src = ctx.createBufferSource();
      src.buffer = buf;

      // Tiny human micro-detune (±1.5 cents) for organic feel
      src.detune.value = (Math.random() - 0.5) * 3;

      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(Math.max(0.05, velocity * 0.72), now);

      // Stereo pan slightly across strings (bass slightly left, treble slightly right)
      let panner = null;
      if (ctx.createStereoPanner && stringIndex !== null) {
        panner = ctx.createStereoPanner();
        panner.pan.value = ((stringIndex - 2.5) / 2.5) * 0.22;
        src.connect(voiceGain);
        voiceGain.connect(panner);
        panner.connect(this.guitarInput);
      } else {
        src.connect(voiceGain);
        voiceGain.connect(this.guitarInput);
      }

      src.start(now);

      const voiceObj = { src, gain: voiceGain, startTime: now };
      this.activeVoices.push(voiceObj);
      if (stringIndex !== null && stringIndex >= 0 && stringIndex < 6) {
        this.stringVoices[stringIndex] = voiceObj;
      }

      src.onended = () => {
        const idx = this.activeVoices.indexOf(voiceObj);
        if (idx >= 0) this.activeVoices.splice(idx, 1);
      };

      return actualMidi;
    }

    /**
     * Strum a 6-string chord voicing (array of 6 fret numbers, -1 = muted/not played).
     * direction: 'down' (string 6 -> 1) | 'up' (string 1 -> 6)
     */
    strumChord(frets, direction = 'down', opts = {}) {
      this.ensureContext();
      const { muted = false, velocity = 0.88, speed = 0.022 } = opts;
      const order = direction === 'up' ? [5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5];
      let step = 0;
      const playedStrings = [];

      for (const sIdx of order) {
        const fret = frets[sIdx];
        if (fret === null || fret === undefined || fret < 0) continue;
        const midi = STANDARD_TUNING[sIdx] + fret;
        const vel = velocity * (direction === 'up' ? (0.78 + step * 0.03) : (0.95 - step * 0.035));
        this.playNote(midi, {
          velocity: Math.max(0.45, vel),
          stringIndex: sIdx,
          muted,
          delaySec: step * (muted ? 0.012 : speed)
        });
        playedStrings.push({ stringIndex: sIdx, fret, delayMs: step * (muted ? 12 : speed * 1000) });
        step++;
      }
      return playedStrings;
    }

    /**
     * Pluck a single string from a chord voicing (stringIndex 0=6th low E .. 5=1st high E).
     */
    pluckChordString(frets, stringIndex, velocity = 0.88) {
      const fret = frets[stringIndex];
      if (fret === null || fret === undefined || fret < 0) {
        // Fallback to nearest playable string
        return null;
      }
      const midi = STANDARD_TUNING[stringIndex] + fret;
      this.playNote(midi, { velocity, stringIndex });
      return { stringIndex, fret, midi };
    }

    /**
     * Palm mute / choke all currently ringing guitar strings.
     */
    chokeAll(playClick = true) {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      for (const v of this.activeVoices) {
        try {
          v.gain.gain.cancelScheduledValues(now);
          v.gain.gain.setValueAtTime(Math.max(0.001, v.gain.gain.value), now);
          v.gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.038);
          v.src.stop(now + 0.045);
        } catch (_) {}
      }
      this.activeVoices = [];
      this.stringVoices.fill(null);

      // Soft percussive palm slap sound
      if (playClick) {
        this._playPercussiveChoke(now);
      }
    }

    _playPercussiveChoke(time) {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * 0.045);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = this.guitarType === 'electric' ? 950 : 620;
      flt.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.value = 0.26;
      src.connect(flt);
      flt.connect(g);
      g.connect(this.guitarPost);
      src.start(time);
    }

    /**
     * Play warm electric-piano accompaniment note for imported MIDI backing tracks.
     */
    playAccompNote(midi, durationSec = 0.5, velocity = 0.55) {
      const ctx = this.ensureContext();
      const now = ctx.currentTime;
      const actualMidi = Math.max(30, Math.min(96, midi + this.capo));
      const freq = midiToFreq(actualMidi);

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, now);
      osc2.frequency.setValueAtTime(freq * 2, now);

      const g2 = ctx.createGain();
      g2.gain.value = 0.14;

      const env = ctx.createGain();
      const dur = Math.max(0.15, Math.min(2.4, durationSec));
      const peak = Math.min(0.45, velocity * 0.32);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.012);
      env.gain.exponentialRampToValueAtTime(peak * 0.45, now + dur * 0.5);
      env.gain.exponentialRampToValueAtTime(0.0008, now + dur + 0.12);

      osc1.connect(env);
      osc2.connect(g2);
      g2.connect(env);
      env.connect(this.accompBus);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.15);
      osc2.stop(now + dur + 0.15);
    }

    // ========== Drumbeat / Metronome Engine ==========
    setDrumStyle(style) {
      this.drumStyle = style;
      if (style === 'off') {
        this.stopDrums();
      } else {
        this.ensureContext();
        this.startDrums();
      }
    }

    setBpm(bpm) {
      this.bpm = Math.max(48, Math.min(180, Math.round(bpm)));
    }

    startDrums() {
      if (this.drumStyle === 'off') return;
      const ctx = this.ensureContext();
      if (this.drumTimer) return;
      this.drumStep = 0;
      this.nextDrumTime = ctx.currentTime + 0.05;
      this.drumTimer = setInterval(() => this._scheduleDrums(), 30);
    }

    stopDrums() {
      if (this.drumTimer) {
        clearInterval(this.drumTimer);
        this.drumTimer = null;
      }
    }

    _scheduleDrums() {
      if (!this.ctx || this.drumStyle === 'off') return;
      const eighthSec = 60 / this.bpm / 2; // 8th-note grid (8 steps per 4/4 bar)
      while (this.nextDrumTime < this.ctx.currentTime + 0.12) {
        this._triggerDrumStep(this.drumStep, this.nextDrumTime);
        this.nextDrumTime += eighthSec;
        this.drumStep = (this.drumStep + 1) % 8;
      }
    }

    _triggerDrumStep(step, time) {
      let hitType = null;
      if (this.drumStyle === 'metronome') {
        if (step % 2 === 0) {
          const isAccent = step === 0;
          this._synthRim(time, isAccent ? 1040 : 760, isAccent ? 0.52 : 0.3);
          hitType = isAccent ? 'accent' : 'tick';
        }
      } else if (this.drumStyle === 'lofi') {
        // Cozy Lo-fi boom-bap groove
        if (step === 0 || step === 5) {
          this._synthKick(time, step === 0 ? 0.85 : 0.58);
          hitType = 'kick';
        }
        if (step === 2 || step === 6) {
          this._synthSnare(time, 0.55);
          hitType = 'snare';
        }
        this._synthHat(time, step % 2 === 0 ? 0.22 : 0.12);
        if (!hitType) hitType = 'hat';
      } else if (this.drumStyle === 'folk') {
        // Light acoustic cajon/folk rhythm
        if (step === 0 || step === 3 || step === 4) {
          this._synthKick(time, step === 0 ? 0.78 : 0.45);
          hitType = 'kick';
        }
        if (step === 2 || step === 6) {
          this._synthRim(time, 680, 0.46);
          hitType = 'snare';
        }
        if (step % 2 === 1) {
          this._synthHat(time, 0.16);
          if (!hitType) hitType = 'hat';
        }
      }

      if (hitType && typeof this.onDrumHit === 'function') {
        const delayMs = Math.max(0, (time - this.ctx.currentTime) * 1000);
        const s = step;
        setTimeout(() => this.onDrumHit(hitType, s), delayMs);
      }
    }

    _synthKick(time, vol) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(128, time);
      osc.frequency.exponentialRampToValueAtTime(44, time + 0.11);
      g.gain.setValueAtTime(vol, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
      osc.connect(g);
      g.connect(this.drumBus);
      osc.start(time);
      osc.stop(time + 0.24);
    }

    _synthSnare(time, vol) {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * 0.13);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 1750;
      hp.Q.value = 0.8;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(vol * 0.65, time);
      noise.connect(hp);
      hp.connect(ng);
      ng.connect(this.drumBus);
      noise.start(time);

      const body = ctx.createOscillator();
      const bg = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(195, time);
      body.frequency.exponentialRampToValueAtTime(115, time + 0.06);
      bg.gain.setValueAtTime(vol * 0.5, time);
      bg.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
      body.connect(bg);
      bg.connect(this.drumBus);
      body.start(time);
      body.stop(time + 0.1);
    }

    _synthRim(time, freq, vol) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, time + 0.035);
      g.gain.setValueAtTime(vol, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
      osc.connect(g);
      g.connect(this.drumBus);
      osc.start(time);
      osc.stop(time + 0.05);
    }

    _synthHat(time, vol) {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * 0.045);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.2));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6800;
      const g = ctx.createGain();
      g.gain.value = vol;
      src.connect(hp);
      hp.connect(g);
      g.connect(this.drumBus);
      src.start(time);
    }

    // ========== Visual Energy Meter ==========
    getOutputLevel() {
      if (!this.analyser || !this.analyserData) return 0;
      this.analyser.getByteTimeDomainData(this.analyserData);
      let sum = 0;
      for (let i = 0; i < this.analyserData.length; i++) {
        const v = (this.analyserData[i] - 128) / 128;
        sum += v * v;
      }
      return Math.min(1, Math.sqrt(sum / this.analyserData.length) * 3.4);
    }

    // ========== WAV Audio Recorder ==========
    startRecording() {
      this.ensureContext();
      this.recLeft = [];
      this.recRight = [];
      this.recLength = 0;
      this.recStartTime = performance.now();
      this.isRecording = true;
    }

    stopRecording() {
      this.isRecording = false;
      if (this.recLength === 0 || !this.ctx) return null;
      const sampleRate = this.ctx.sampleRate;
      const wavBlob = this._encodeWav(this.recLeft, this.recRight, this.recLength, sampleRate);
      const durationSec = this.recLength / sampleRate;
      this.recLeft = [];
      this.recRight = [];
      this.recLength = 0;
      return { blob: wavBlob, url: URL.createObjectURL(wavBlob), durationSec };
    }

    _encodeWav(leftChunks, rightChunks, totalLen, sampleRate) {
      const numChannels = 2;
      const bytesPerSample = 2;
      const dataSize = totalLen * numChannels * bytesPerSample;
      const buffer = new ArrayBuffer(44 + dataSize);
      const view = new DataView(buffer);

      const writeStr = (offset, str) => {
        for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
      };

      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + dataSize, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true); // PCM
      view.setUint16(22, numChannels, true);
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
      view.setUint16(32, numChannels * bytesPerSample, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, dataSize, true);

      let offset = 44;
      for (let c = 0; c < leftChunks.length; c++) {
        const L = leftChunks[c];
        const R = rightChunks[c];
        for (let i = 0; i < L.length; i++) {
          const sL = Math.max(-1, Math.min(1, L[i]));
          const sR = Math.max(-1, Math.min(1, R[i]));
          view.setInt16(offset, sL < 0 ? sL * 0x8000 : sL * 0x7FFF, true);
          offset += 2;
          view.setInt16(offset, sR < 0 ? sR * 0x8000 : sR * 0x7FFF, true);
          offset += 2;
        }
      }
      return new Blob([buffer], { type: 'audio/wav' });
    }
  }

  global.StudioAudioEngine = StudioAudioEngine;
  global.GUITAR_STANDARD_TUNING = STANDARD_TUNING;
})(window);
