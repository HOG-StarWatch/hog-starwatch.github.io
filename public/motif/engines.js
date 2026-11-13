"use strict";
var MotifEngines = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // .cache/engines/entry.ts
  var entry_exports = {};
  __export(entry_exports, {
    GameBoyAPU: () => GameBoyAPU,
    GameBoyPlayer: () => GameBoyPlayer,
    MIDIProcessor: () => MIDIProcessor,
    RoleMapper: () => RoleMapper,
    TestModelSynthesisEngine: () => TestModelSynthesisEngine
  });

  // scripts/tonejs-midi-shim.js
  function parser() {
    var core = globalThis.MotifCore;
    if (!core || typeof core.parseMidi !== "function") {
      throw new Error("MotifCore.parseMidi is unavailable");
    }
    return core;
  }
  var Midi = class {
    constructor(buffer) {
      var parsed = parser().parseMidi(buffer);
      this.duration = parsed.duration;
      this.header = { tempos: [{ bpm: parsed.tempo || 120 }], timeSignatures: [] };
      var tracks = [];
      for (var t = 0; t < parsed.tracks.length; t++) {
        var track = parsed.tracks[t];
        var byChannel = {};
        var order = [];
        for (var i = 0; i < track.notes.length; i++) {
          var note = track.notes[i];
          var channel = typeof note.channel === "number" ? note.channel : 0;
          if (!byChannel[channel]) {
            byChannel[channel] = [];
            order.push(channel);
          }
          byChannel[channel].push(note);
        }
        for (var o = 0; o < order.length; o++) {
          var ch = order[o];
          var notes = byChannel[ch];
          var suffix = " ch" + (ch + 1);
          tracks.push({
            channel: ch,
            name: track.name ? track.name + suffix : suffix.replace(" ", ""),
            notes: notes.map(function(n) {
              return { midi: n.pitch, time: n.time, duration: n.duration, velocity: n.velocity };
            })
          });
        }
      }
      this.tracks = tracks;
    }
  };

  // src-v2/audio/synthesis/DutyCycle.ts
  var DUTY_RATIOS = [0.125, 0.25, 0.5, 0.75];
  function createDutyWave(dutyIndex, audioContext) {
    const dutyRatio = DUTY_RATIOS[dutyIndex];
    const numHarmonics = 64;
    const real = new Float32Array(numHarmonics);
    const imag = new Float32Array(numHarmonics);
    real[0] = 0;
    imag[0] = 0;
    for (let n = 1; n < numHarmonics; n++) {
      const coefficient = 2 / (Math.PI * n) * Math.sin(Math.PI * n * dutyRatio);
      imag[n] = coefficient;
      real[n] = 0;
    }
    return audioContext.createPeriodicWave(real, imag, {
      disableNormalization: false
    });
  }
  function createAllDutyWaves(audioContext) {
    return [
      createDutyWave(0, audioContext),
      createDutyWave(1, audioContext),
      createDutyWave(2, audioContext),
      createDutyWave(3, audioContext)
    ];
  }

  // src-v2/audio/synthesis/FrequencyCalc.ts
  var PULSE_FREQ_BASE = 131072;
  var WAVE_FREQ_BASE = 65536;
  var MAX_PERIOD = 2047;
  var NOISE_DIVISORS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4];
  function midiToStandardFrequency(midiNote) {
    return 440 * Math.pow(2, (midiNote - 69) / 12);
  }
  function frequencyToPulsePeriod(frequency) {
    const period = Math.round(2048 - PULSE_FREQ_BASE / frequency);
    return Math.max(0, Math.min(MAX_PERIOD, period));
  }
  function pulsePeriodToFrequency(period) {
    if (period >= 2048) return 0;
    return PULSE_FREQ_BASE / (2048 - period);
  }
  function calculatePulseFrequency(midiNote) {
    const standardFreq = midiToStandardFrequency(midiNote);
    const period = frequencyToPulsePeriod(standardFreq);
    return pulsePeriodToFrequency(period);
  }
  function frequencyToWavePeriod(frequency) {
    const period = Math.round(2048 - WAVE_FREQ_BASE / frequency);
    return Math.max(0, Math.min(MAX_PERIOD, period));
  }
  function wavePeriodToFrequency(period) {
    if (period >= 2048) return 0;
    return WAVE_FREQ_BASE / (2048 - period);
  }
  function calculateWaveFrequency(midiNote) {
    const standardFreq = midiToStandardFrequency(midiNote);
    const period = frequencyToWavePeriod(standardFreq);
    return wavePeriodToFrequency(period);
  }
  function calculateNoiseFrequency(divisorCode, clockShift) {
    const divisor = NOISE_DIVISORS[divisorCode % 8];
    const shift = Math.max(0, Math.min(14, clockShift));
    return 524288 / divisor / Math.pow(2, shift + 1);
  }
  function midiToNoiseParams(midiNote) {
    const normalized = Math.max(0, Math.min(72, midiNote - 24));
    const clockShift = Math.floor(14 - normalized / 72 * 14);
    const divisorCode = Math.floor(normalized % 8);
    return { divisorCode, clockShift };
  }

  // src-v2/audio/apu/PulseChannel.ts
  var PulseChannel = class {
    constructor(audioContext, outputNode, hasSweep = false) {
      __publicField(this, "audioContext");
      __publicField(this, "dutyWaves");
      __publicField(this, "currentDuty", 2);
      // Default to 50%
      __publicField(this, "hasSweep");
      __publicField(this, "outputNode");
      this.audioContext = audioContext;
      this.outputNode = outputNode;
      this.hasSweep = hasSweep;
      this.dutyWaves = createAllDutyWaves(audioContext);
    }
    /**
     * Set the duty cycle for subsequent notes.
     */
    setDutyCycle(duty) {
      this.currentDuty = duty;
    }
    /**
     * Get current duty cycle.
     */
    getDutyCycle() {
      return this.currentDuty;
    }
    /**
     * Play a note on this channel.
     * 
     * @param midiNote - MIDI note number (0-127)
     * @param duration - Note duration in seconds
     * @param velocity - Note velocity (0-127)
     * @param startTime - When to start (audioContext.currentTime based)
     * @returns Objects for manual cleanup if needed
     */
    playNote(midiNote, duration, velocity = 100, startTime) {
      const now = startTime ?? this.audioContext.currentTime;
      const osc = this.audioContext.createOscillator();
      osc.setPeriodicWave(this.dutyWaves[this.currentDuty]);
      const frequency = calculatePulseFrequency(midiNote);
      osc.frequency.setValueAtTime(frequency, now);
      const gain = this.audioContext.createGain();
      const maxGain = velocity / 127 * 0.8;
      const attackTime = 5e-3;
      const releaseTime = 0.02;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(maxGain, now + attackTime);
      const releaseStart = now + Math.max(attackTime, duration - releaseTime);
      gain.gain.setValueAtTime(maxGain, releaseStart);
      const stopTime = now + duration + releaseTime;
      gain.gain.linearRampToValueAtTime(1e-3, stopTime);
      osc.connect(gain);
      gain.connect(this.outputNode);
      osc.start(now);
      osc.stop(stopTime + 0.01);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
        }
      };
      return { oscillator: osc, gainNode: gain, stopTime };
    }
    /**
     * Play a note with a specific duty cycle (doesn't change default).
     */
    playNoteWithDuty(midiNote, duration, velocity, duty, startTime) {
      const now = startTime ?? this.audioContext.currentTime;
      const osc = this.audioContext.createOscillator();
      osc.setPeriodicWave(this.dutyWaves[duty]);
      const frequency = calculatePulseFrequency(midiNote);
      osc.frequency.setValueAtTime(frequency, now);
      const gain = this.audioContext.createGain();
      const maxGain = velocity / 127 * 0.8;
      const attackTime = 5e-3;
      const releaseTime = 0.02;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(maxGain, now + attackTime);
      const releaseStart = now + Math.max(attackTime, duration - releaseTime);
      gain.gain.setValueAtTime(maxGain, releaseStart);
      const stopTime = now + duration + releaseTime;
      gain.gain.linearRampToValueAtTime(1e-3, stopTime);
      osc.connect(gain);
      gain.connect(this.outputNode);
      osc.start(now);
      osc.stop(stopTime + 0.01);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
        }
      };
      return { oscillator: osc, gainNode: gain, stopTime };
    }
    /**
     * Check if this channel has sweep capability.
     */
    canSweep() {
      return this.hasSweep;
    }
    /**
     * Play a note with pitch sweep (if sweep enabled).
     * Sweep goes from startNote to endNote over the duration.
     */
    playNoteWithSweep(startNote, endNote, duration, velocity = 100, startTime) {
      if (!this.hasSweep) {
        console.warn("PulseChannel: Sweep not available on this channel");
        return null;
      }
      const now = startTime ?? this.audioContext.currentTime;
      const osc = this.audioContext.createOscillator();
      osc.setPeriodicWave(this.dutyWaves[this.currentDuty]);
      const startFreq = calculatePulseFrequency(startNote);
      const endFreq = calculatePulseFrequency(endNote);
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.linearRampToValueAtTime(endFreq, now + duration);
      const gain = this.audioContext.createGain();
      const maxGain = velocity / 127 * 0.8;
      const attackTime = 5e-3;
      const releaseTime = 0.02;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(maxGain, now + attackTime);
      const releaseStart = now + Math.max(attackTime, duration - releaseTime);
      gain.gain.setValueAtTime(maxGain, releaseStart);
      const stopTime = now + duration + releaseTime;
      gain.gain.linearRampToValueAtTime(1e-3, stopTime);
      osc.connect(gain);
      gain.connect(this.outputNode);
      osc.start(now);
      osc.stop(stopTime + 0.01);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
        }
      };
      return { oscillator: osc, gainNode: gain, stopTime };
    }
  };

  // src-v2/audio/synthesis/WaveTable.ts
  var WAVE_TABLE_SIZE = 32;
  var MAX_SAMPLE_VALUE = 15;
  var VOLUME_MULTIPLIERS = {
    0: 0,
    1: 1,
    2: 0.5,
    3: 0.25
  };
  var WaveTable = class {
    constructor() {
      __publicField(this, "samples");
      this.samples = new Uint8Array(WAVE_TABLE_SIZE);
      this.samples.fill(8);
    }
    /**
     * Quantize a float value (0-1) to 4-bit (0-15).
     */
    quantize(value) {
      const clamped = Math.max(0, Math.min(1, value));
      return Math.floor(clamped * MAX_SAMPLE_VALUE);
    }
    /**
     * Load a waveform from a float array (0-1 range).
     * Values are quantized to 4-bit resolution.
     */
    loadFromFloats(waveform) {
      for (let i = 0; i < WAVE_TABLE_SIZE; i++) {
        const value = i < waveform.length ? waveform[i] : 0.5;
        this.samples[i] = this.quantize(value);
      }
    }
    /**
     * Load raw 4-bit samples directly.
     */
    loadFromBytes(samples) {
      for (let i = 0; i < WAVE_TABLE_SIZE; i++) {
        const value = i < samples.length ? samples[i] : 8;
        this.samples[i] = Math.max(0, Math.min(MAX_SAMPLE_VALUE, Math.floor(value)));
      }
    }
    /**
     * Get the raw sample array.
     */
    getSamples() {
      return this.samples;
    }
    /**
     * Create a Web Audio buffer from this wavetable.
     * The buffer is one cycle of the waveform.
     */
    createBuffer(audioContext) {
      const buffer = audioContext.createBuffer(1, WAVE_TABLE_SIZE, audioContext.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < WAVE_TABLE_SIZE; i++) {
        data[i] = this.samples[i] / MAX_SAMPLE_VALUE * 2 - 1;
      }
      return buffer;
    }
    /**
     * Create an extended buffer for better audio quality.
     * Repeats the waveform multiple times to avoid pitch artifacts.
     */
    createExtendedBuffer(audioContext, repetitions = 256) {
      const totalSamples = WAVE_TABLE_SIZE * repetitions;
      const buffer = audioContext.createBuffer(1, totalSamples, audioContext.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < totalSamples; i++) {
        const sampleIndex = i % WAVE_TABLE_SIZE;
        data[i] = this.samples[sampleIndex] / MAX_SAMPLE_VALUE * 2 - 1;
      }
      return buffer;
    }
  };
  function generateTriangleWave() {
    const wave = new Uint8Array(WAVE_TABLE_SIZE);
    for (let i = 0; i < WAVE_TABLE_SIZE; i++) {
      const position = i / WAVE_TABLE_SIZE;
      let value;
      if (position < 0.5) {
        value = position * 2;
      } else {
        value = 2 - position * 2;
      }
      wave[i] = Math.floor(value * MAX_SAMPLE_VALUE);
    }
    return wave;
  }
  function generateSawtoothWave() {
    const wave = new Uint8Array(WAVE_TABLE_SIZE);
    for (let i = 0; i < WAVE_TABLE_SIZE; i++) {
      wave[i] = Math.floor(i / (WAVE_TABLE_SIZE - 1) * MAX_SAMPLE_VALUE);
    }
    return wave;
  }
  function generateSineWave() {
    const wave = new Uint8Array(WAVE_TABLE_SIZE);
    for (let i = 0; i < WAVE_TABLE_SIZE; i++) {
      const angle = i / WAVE_TABLE_SIZE * Math.PI * 2;
      const sine = (Math.sin(angle) + 1) / 2;
      wave[i] = Math.floor(sine * MAX_SAMPLE_VALUE);
    }
    return wave;
  }
  function generateSquareWave() {
    const wave = new Uint8Array(WAVE_TABLE_SIZE);
    for (let i = 0; i < WAVE_TABLE_SIZE; i++) {
      wave[i] = i < WAVE_TABLE_SIZE / 2 ? MAX_SAMPLE_VALUE : 0;
    }
    return wave;
  }
  function generateBassWave() {
    return generateTriangleWave();
  }
  function generatePadWave() {
    return generateSineWave();
  }
  function generateLeadWave() {
    const wave = new Uint8Array(WAVE_TABLE_SIZE);
    for (let i = 0; i < WAVE_TABLE_SIZE; i++) {
      const position = i / WAVE_TABLE_SIZE;
      const angle = position * Math.PI * 2;
      const saw = position;
      const tri = position < 0.5 ? position * 2 : 2 - position * 2;
      const value = saw * 0.6 + tri * 0.4;
      wave[i] = Math.floor(value * MAX_SAMPLE_VALUE);
    }
    return wave;
  }
  var WAVE_PRESETS = {
    triangle: generateTriangleWave,
    sawtooth: generateSawtoothWave,
    sine: generateSineWave,
    square: generateSquareWave,
    bass: generateBassWave,
    pad: generatePadWave,
    lead: generateLeadWave
  };
  function createPeriodicWaveFromTable(samples, audioContext, maxHarmonics = 16) {
    const n = samples.length;
    const normalized = [];
    for (let i = 0; i < n; i++) {
      const sample = typeof samples[i] === "number" ? samples[i] : 0;
      normalized.push(sample / MAX_SAMPLE_VALUE * 2 - 1);
    }
    const numHarmonics = Math.min(maxHarmonics, 32);
    const real = new Float32Array(numHarmonics);
    const imag = new Float32Array(numHarmonics);
    real[0] = 0;
    imag[0] = 0;
    for (let k = 1; k < numHarmonics; k++) {
      let realSum = 0;
      let imagSum = 0;
      for (let i = 0; i < n; i++) {
        const angle = 2 * Math.PI * k * i / n;
        realSum += normalized[i] * Math.cos(angle);
        imagSum -= normalized[i] * Math.sin(angle);
      }
      const rolloff = 1 / (1 + k * 0.1);
      real[k] = 2 * realSum / n * rolloff;
      imag[k] = 2 * imagSum / n * rolloff;
    }
    return audioContext.createPeriodicWave(real, imag, {
      disableNormalization: false
    });
  }

  // src-v2/audio/apu/WaveChannel.ts
  var WaveChannel = class {
    constructor(audioContext, outputNode, preset = "bass") {
      __publicField(this, "audioContext");
      __publicField(this, "waveTable");
      __publicField(this, "periodicWave", null);
      __publicField(this, "volume", 1);
      // Default to 100%
      __publicField(this, "outputNode");
      __publicField(this, "currentPreset");
      this.audioContext = audioContext;
      this.outputNode = outputNode;
      this.currentPreset = preset;
      this.waveTable = new WaveTable();
      this.loadPreset(preset);
    }
    /**
     * Load a preset waveform.
     */
    loadPreset(preset) {
      this.currentPreset = preset;
      const waveform = WAVE_PRESETS[preset]();
      this.waveTable.loadFromBytes(Array.from(waveform));
      this.periodicWave = createPeriodicWaveFromTable(
        this.waveTable.getSamples(),
        this.audioContext
      );
    }
    /**
     * Load custom waveform data (32 samples, 0-15 each).
     */
    loadCustomWaveform(samples) {
      this.waveTable.loadFromBytes(samples);
      this.periodicWave = createPeriodicWaveFromTable(
        this.waveTable.getSamples(),
        this.audioContext
      );
    }
    /**
     * Set volume level (GB style: 0=mute, 1=100%, 2=50%, 3=25%).
     */
    setVolume(volume) {
      this.volume = volume;
    }
    /**
     * Get current volume level.
     */
    getVolume() {
      return this.volume;
    }
    /**
     * Get current preset name.
     */
    getPreset() {
      return this.currentPreset;
    }
    /**
     * Play a note on this channel.
     * 
     * @param midiNote - MIDI note number
     * @param duration - Note duration in seconds
     * @param velocity - Note velocity (0-127)
     * @param startTime - When to start (audioContext.currentTime based)
     */
    playNote(midiNote, duration, velocity = 100, startTime) {
      const now = startTime ?? this.audioContext.currentTime;
      if (!this.periodicWave) {
        this.periodicWave = createPeriodicWaveFromTable(
          this.waveTable.getSamples(),
          this.audioContext
        );
      }
      const oscillator = this.audioContext.createOscillator();
      oscillator.setPeriodicWave(this.periodicWave);
      const frequency = calculateWaveFrequency(midiNote);
      oscillator.frequency.setValueAtTime(frequency, now);
      const gain = this.audioContext.createGain();
      const velocityGain = velocity / 127 * 0.8;
      const volumeMultiplier = VOLUME_MULTIPLIERS[this.volume];
      const finalGain = velocityGain * volumeMultiplier;
      const attackTime = 2e-3;
      const releaseTime = 0.01;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(finalGain, now + attackTime);
      const releaseStart = now + Math.max(attackTime, duration - releaseTime);
      gain.gain.setValueAtTime(finalGain, releaseStart);
      const stopTime = now + duration + releaseTime;
      gain.gain.linearRampToValueAtTime(1e-3, stopTime);
      oscillator.connect(gain);
      gain.connect(this.outputNode);
      oscillator.start(now);
      oscillator.stop(stopTime + 0.01);
      oscillator.onended = () => {
        try {
          oscillator.disconnect();
          gain.disconnect();
        } catch {
        }
      };
      return { oscillator, gainNode: gain, stopTime };
    }
    /**
     * Play a note with a specific preset (doesn't change default).
     */
    playNoteWithPreset(midiNote, duration, velocity, preset, startTime) {
      const now = startTime ?? this.audioContext.currentTime;
      const waveform = WAVE_PRESETS[preset]();
      const tempWave = createPeriodicWaveFromTable(waveform, this.audioContext);
      const oscillator = this.audioContext.createOscillator();
      oscillator.setPeriodicWave(tempWave);
      const frequency = calculateWaveFrequency(midiNote);
      oscillator.frequency.setValueAtTime(frequency, now);
      const gain = this.audioContext.createGain();
      const velocityGain = velocity / 127 * 0.8;
      const volumeMultiplier = VOLUME_MULTIPLIERS[this.volume];
      const finalGain = velocityGain * volumeMultiplier;
      const attackTime = 2e-3;
      const releaseTime = 0.01;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(finalGain, now + attackTime);
      const releaseStart = now + Math.max(attackTime, duration - releaseTime);
      gain.gain.setValueAtTime(finalGain, releaseStart);
      const stopTime = now + duration + releaseTime;
      gain.gain.linearRampToValueAtTime(1e-3, stopTime);
      oscillator.connect(gain);
      gain.connect(this.outputNode);
      oscillator.start(now);
      oscillator.stop(stopTime + 0.01);
      oscillator.onended = () => {
        try {
          oscillator.disconnect();
          gain.disconnect();
        } catch {
        }
      };
      return { oscillator, gainNode: gain, stopTime };
    }
    /**
     * Get the raw wavetable samples for visualization.
     */
    getWaveformSamples() {
      return this.waveTable.getSamples();
    }
  };

  // src-v2/audio/synthesis/LFSR.ts
  var INITIAL_SEED = 32767;
  var LFSR = class {
    constructor(mode = "15bit") {
      __publicField(this, "lfsr");
      __publicField(this, "mode");
      this.mode = mode;
      this.lfsr = INITIAL_SEED;
    }
    /**
     * Clock the LFSR once and return the output bit.
     * 
     * Algorithm:
     * 1. XOR bits 0 and 1 to get new bit
     * 2. Output is current bit 0 (before shift)
     * 3. Shift register right by 1
     * 4. Put XOR result into bit 14
     * 5. If 7-bit mode, also put XOR result into bit 6
     * 
     * @returns 0 or 1
     */
    clock() {
      const output = this.lfsr & 1;
      const bit0 = this.lfsr & 1;
      const bit1 = this.lfsr >> 1 & 1;
      const xorResult = bit0 ^ bit1;
      this.lfsr >>= 1;
      this.lfsr |= xorResult << 14;
      if (this.mode === "7bit") {
        this.lfsr &= ~(1 << 6);
        this.lfsr |= xorResult << 6;
      }
      return output;
    }
    /**
     * Reset LFSR to initial state.
     */
    reset() {
      this.lfsr = INITIAL_SEED;
    }
    /**
     * Set the LFSR mode.
     * 7-bit mode produces more tonal, metallic sounds.
     * 15-bit mode produces fuller noise.
     */
    setMode(mode) {
      this.mode = mode;
    }
    /**
     * Get current mode.
     */
    getMode() {
      return this.mode;
    }
    /**
     * Get current register value (for debugging/visualization).
     */
    getValue() {
      return this.lfsr;
    }
    /**
     * Generate a sequence of n output bits.
     * Useful for verification against known GB sequences.
     */
    generateSequence(length) {
      const sequence = [];
      for (let i = 0; i < length; i++) {
        sequence.push(this.clock());
      }
      return sequence;
    }
  };
  function generateNoiseBuffer(audioContext, duration, frequency, mode = "15bit") {
    const sampleRate = audioContext.sampleRate;
    const bufferLength = Math.ceil(duration * sampleRate);
    const buffer = audioContext.createBuffer(1, bufferLength, sampleRate);
    const data = buffer.getChannelData(0);
    const lfsr = new LFSR(mode);
    const samplesPerClock = sampleRate / frequency;
    let clockAccumulator = 0;
    let currentOutput = 0;
    for (let i = 0; i < bufferLength; i++) {
      clockAccumulator += 1;
      if (clockAccumulator >= samplesPerClock) {
        currentOutput = lfsr.clock();
        clockAccumulator -= samplesPerClock;
      }
      data[i] = currentOutput * 2 - 1;
    }
    return buffer;
  }

  // src-v2/audio/apu/NoiseChannel.ts
  var NoiseChannel = class {
    constructor(audioContext, outputNode, mode = "15bit") {
      __publicField(this, "audioContext");
      __publicField(this, "mode");
      __publicField(this, "outputNode");
      // Cache recently used noise buffers
      __publicField(this, "bufferCache", []);
      __publicField(this, "maxCacheSize", 8);
      this.audioContext = audioContext;
      this.outputNode = outputNode;
      this.mode = mode;
    }
    /**
     * Set the LFSR mode.
     * '7bit' = more tonal, metallic sound (good for snares)
     * '15bit' = fuller noise (good for hihats, white noise effects)
     */
    setMode(mode) {
      this.mode = mode;
    }
    /**
     * Get current mode.
     */
    getMode() {
      return this.mode;
    }
    /**
     * Get or create a noise buffer with the given parameters.
     */
    getNoiseBuffer(frequency, duration, mode) {
      const cached = this.bufferCache.find(
        (c) => c.frequency === frequency && c.mode === mode && c.duration >= duration
      );
      if (cached) {
        return cached.buffer;
      }
      const buffer = generateNoiseBuffer(
        this.audioContext,
        duration + 0.1,
        // Extra time for envelope tail
        frequency,
        mode
      );
      this.bufferCache.push({ buffer, frequency, mode, duration });
      while (this.bufferCache.length > this.maxCacheSize) {
        this.bufferCache.shift();
      }
      return buffer;
    }
    /**
     * Play noise with raw frequency control.
     * 
     * @param duration - Duration in seconds
     * @param frequency - LFSR clock frequency in Hz
     * @param velocity - Velocity (0-127)
     * @param startTime - When to start
     */
    playNoise(duration, frequency, velocity = 100, startTime) {
      const now = startTime ?? this.audioContext.currentTime;
      const buffer = this.getNoiseBuffer(frequency, duration, this.mode);
      const source = this.audioContext.createBufferSource();
      source.buffer = buffer;
      source.loop = false;
      const gain = this.audioContext.createGain();
      const maxGain = velocity / 127 * 0.3;
      const attackTime = 1e-3;
      const decayTime = 0.05;
      const sustainLevel = maxGain * 0.6;
      const releaseTime = 0.03;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(maxGain, now + attackTime);
      gain.gain.linearRampToValueAtTime(sustainLevel, now + attackTime + decayTime);
      const releaseStart = now + Math.max(attackTime + decayTime, duration - releaseTime);
      gain.gain.setValueAtTime(sustainLevel, releaseStart);
      const stopTime = now + duration + releaseTime;
      gain.gain.linearRampToValueAtTime(1e-3, stopTime);
      source.connect(gain);
      gain.connect(this.outputNode);
      source.start(now);
      source.stop(stopTime + 0.01);
      source.onended = () => {
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
        }
      };
      return { source, gainNode: gain, stopTime };
    }
    /**
     * Play noise mapped from a MIDI note.
     * Lower notes = lower frequency noise (boomy)
     * Higher notes = higher frequency noise (hissy)
     * 
     * @param midiNote - MIDI note (affects noise frequency)
     * @param duration - Duration in seconds
     * @param velocity - Velocity (0-127)
     * @param startTime - When to start
     */
    playNote(midiNote, duration, velocity = 100, startTime) {
      const { divisorCode, clockShift } = midiToNoiseParams(midiNote);
      const frequency = calculateNoiseFrequency(divisorCode, clockShift);
      return this.playNoise(duration, frequency, velocity, startTime);
    }
    /**
     * Play a kick drum sound.
     * Short, low-frequency noise burst.
     */
    playKick(velocity = 100, startTime) {
      const now = startTime ?? this.audioContext.currentTime;
      const buffer = this.getNoiseBuffer(500, 0.15, "7bit");
      const source = this.audioContext.createBufferSource();
      source.buffer = buffer;
      const gain = this.audioContext.createGain();
      const maxGain = velocity / 127 * 0.4;
      gain.gain.setValueAtTime(maxGain, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
      source.connect(gain);
      gain.connect(this.outputNode);
      source.start(now);
      source.stop(now + 0.15);
      source.onended = () => {
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
        }
      };
      return { source, gainNode: gain, stopTime: now + 0.15 };
    }
    /**
     * Play a snare drum sound.
     * Mid-frequency noise with some sustain.
     */
    playSnare(velocity = 100, startTime) {
      const now = startTime ?? this.audioContext.currentTime;
      const buffer = this.getNoiseBuffer(2e3, 0.2, "7bit");
      const source = this.audioContext.createBufferSource();
      source.buffer = buffer;
      const gain = this.audioContext.createGain();
      const maxGain = velocity / 127 * 0.3;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(maxGain, now + 5e-3);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
      source.connect(gain);
      gain.connect(this.outputNode);
      source.start(now);
      source.stop(now + 0.2);
      source.onended = () => {
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
        }
      };
      return { source, gainNode: gain, stopTime: now + 0.2 };
    }
    /**
     * Play a hihat sound.
     * High-frequency noise, very short.
     */
    playHihat(velocity = 100, open = false, startTime) {
      const now = startTime ?? this.audioContext.currentTime;
      const duration = open ? 0.3 : 0.08;
      const buffer = this.getNoiseBuffer(8e3, duration, "15bit");
      const source = this.audioContext.createBufferSource();
      source.buffer = buffer;
      const gain = this.audioContext.createGain();
      const maxGain = velocity / 127 * 0.2;
      gain.gain.setValueAtTime(maxGain, now);
      if (open) {
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
      } else {
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);
      }
      source.connect(gain);
      gain.connect(this.outputNode);
      source.start(now);
      source.stop(now + duration);
      source.onended = () => {
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
        }
      };
      return { source, gainNode: gain, stopTime: now + duration };
    }
    /**
     * Clear the buffer cache.
     */
    clearCache() {
      this.bufferCache = [];
    }
  };

  // src-v2/audio/effects/GameBoyColorizer.ts
  var DEFAULT_CONFIG = {
    enabled: true,
    lowpassFreq: 1e4,
    // GB natural rolloff (slightly higher)
    bitDepth: 8,
    // Less aggressive bit crushing (4 was too harsh)
    sampleRateReduction: 1,
    // No sample rate reduction (was causing artifacts)
    saturation: 0.08,
    // Very subtle - avoid clipping artifacts
    highpassFreq: 20
    // LOW - allow bass through!
  };
  var GameBoyColorizer = class {
    constructor(audioContext, config = {}) {
      __publicField(this, "audioContext");
      __publicField(this, "config");
      // Audio nodes
      __publicField(this, "inputGain");
      __publicField(this, "outputGain");
      __publicField(this, "highpassFilter");
      __publicField(this, "lowpassFilter");
      __publicField(this, "bitCrusher", null);
      __publicField(this, "waveshaper");
      __publicField(this, "limiter");
      __publicField(this, "isInitialized", false);
      this.audioContext = audioContext;
      this.config = { ...DEFAULT_CONFIG, ...config };
      this.inputGain = audioContext.createGain();
      this.outputGain = audioContext.createGain();
      this.highpassFilter = audioContext.createBiquadFilter();
      this.highpassFilter.type = "highpass";
      this.highpassFilter.frequency.value = this.config.highpassFreq;
      this.highpassFilter.Q.value = 0.7;
      this.lowpassFilter = audioContext.createBiquadFilter();
      this.lowpassFilter.type = "lowpass";
      this.lowpassFilter.frequency.value = this.config.lowpassFreq;
      this.lowpassFilter.Q.value = 0.7;
      this.waveshaper = audioContext.createWaveShaper();
      this.waveshaper.curve = this.createSaturationCurve(this.config.saturation);
      this.waveshaper.oversample = "2x";
      this.limiter = audioContext.createDynamicsCompressor();
      this.limiter.threshold.value = -12;
      this.limiter.knee.value = 3;
      this.limiter.ratio.value = 20;
      this.limiter.attack.value = 1e-3;
      this.limiter.release.value = 0.05;
      this.initializeBasicChain();
    }
    /**
     * Initialize the basic audio chain without bit crusher.
     */
    initializeBasicChain() {
      this.inputGain.connect(this.highpassFilter);
      this.highpassFilter.connect(this.lowpassFilter);
      this.lowpassFilter.connect(this.waveshaper);
      this.waveshaper.connect(this.limiter);
      this.limiter.connect(this.outputGain);
      this.isInitialized = true;
    }
    /**
     * Initialize with bit crusher using ScriptProcessor (fallback).
     * Call this after user interaction for iOS compatibility.
     */
    initializeBitCrusher() {
      if (this.bitCrusher) return;
      this.lowpassFilter.disconnect();
      const bufferSize = 4096;
      const crusher = this.audioContext.createScriptProcessor(bufferSize, 1, 1);
      const bitDepth = this.config.bitDepth;
      const sampleRateReduction = this.config.sampleRateReduction;
      const levels = Math.pow(2, bitDepth);
      let lastSample = 0;
      let sampleCounter = 0;
      crusher.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0);
        const output = event.outputBuffer.getChannelData(0);
        for (let i = 0; i < input.length; i++) {
          sampleCounter++;
          if (sampleCounter >= sampleRateReduction) {
            sampleCounter = 0;
            const sample = input[i];
            lastSample = Math.round(sample * levels) / levels;
          }
          output[i] = lastSample;
        }
      };
      this.bitCrusher = crusher;
      this.lowpassFilter.connect(crusher);
      crusher.connect(this.waveshaper);
    }
    /**
     * Create a saturation curve for the waveshaper.
     */
    createSaturationCurve(amount) {
      const samples = 44100;
      const curve = new Float32Array(samples);
      const deg = Math.PI / 180;
      for (let i = 0; i < samples; i++) {
        const x = i * 2 / samples - 1;
        if (amount === 0) {
          curve[i] = x;
        } else {
          const k = 2 * amount / (1 - amount);
          curve[i] = (1 + k) * x / (1 + k * Math.abs(x));
        }
      }
      return curve;
    }
    /**
     * Get the input node (connect your audio source to this).
     */
    getInput() {
      return this.inputGain;
    }
    /**
     * Get the output node (connect this to destination or other effects).
     */
    getOutput() {
      return this.outputGain;
    }
    /**
     * Enable/disable the colorizer.
     */
    setEnabled(enabled) {
      this.config.enabled = enabled;
      this.inputGain.gain.value = enabled ? 1 : 0;
    }
    /**
     * Update configuration.
     */
    setConfig(config) {
      this.config = { ...this.config, ...config };
      this.highpassFilter.frequency.value = this.config.highpassFreq;
      this.lowpassFilter.frequency.value = this.config.lowpassFreq;
      this.waveshaper.curve = this.createSaturationCurve(this.config.saturation);
    }
    /**
     * Get current configuration.
     */
    getConfig() {
      return { ...this.config };
    }
    /**
     * Create the default GB configuration.
     * Simple, clean Game Boy sound.
     */
    static createPreset(_preset) {
      return {
        enabled: true,
        lowpassFreq: 8e3,
        // Natural GB rolloff
        bitDepth: 8,
        // Clean enough to avoid harshness
        sampleRateReduction: 1,
        // No SR reduction (causes artifacts)
        saturation: 0.05,
        // Very subtle warmth
        highpassFreq: 30
        // Let bass through
      };
    }
  };

  // src-v2/types/index.ts
  var DEFAULT_V2_CONFIG = {
    masterVolume: 0.7,
    lookaheadTime: 0.1,
    scheduleInterval: 25
  };

  // src-v2/audio/apu/APU.ts
  var CHANNEL_CONFIG = {
    pulse: [
      { id: "p1", hasSweep: true, defaultDuty: 2 },
      { id: "p2", hasSweep: true, defaultDuty: 2 },
      { id: "p3", hasSweep: false, defaultDuty: 1 },
      { id: "p4", hasSweep: false, defaultDuty: 1 }
    ],
    wave: [
      { id: "w1", preset: "bass" },
      { id: "w2", preset: "pad" }
    ],
    noise: [
      { id: "n1", mode: "7bit" },
      { id: "n2", mode: "15bit" }
    ]
  };
  var GameBoyAPU = class {
    constructor(audioContext, config) {
      __publicField(this, "audioContext");
      __publicField(this, "config");
      // Master output chain
      __publicField(this, "masterGain");
      __publicField(this, "limiter");
      __publicField(this, "colorizer");
      // Individual channel instances
      __publicField(this, "pulseChannels", /* @__PURE__ */ new Map());
      __publicField(this, "waveChannels", /* @__PURE__ */ new Map());
      __publicField(this, "noiseChannels", /* @__PURE__ */ new Map());
      // Per-channel gain nodes for mixing
      __publicField(this, "channelGains", /* @__PURE__ */ new Map());
      // Channel state tracking
      __publicField(this, "channelStates", /* @__PURE__ */ new Map());
      // Note scheduling stats (no limit - Web Audio handles scheduling)
      __publicField(this, "scheduledNoteCount", 0);
      // Track active audio nodes for stop functionality
      __publicField(this, "activeNodes", /* @__PURE__ */ new Set());
      this.audioContext = audioContext || new AudioContext();
      this.config = { ...DEFAULT_V2_CONFIG, ...config };
      this.colorizer = new GameBoyColorizer(
        this.audioContext,
        GameBoyColorizer.createPreset()
      );
      this.masterGain = this.audioContext.createGain();
      this.masterGain.gain.value = this.config.masterVolume;
      this.limiter = this.audioContext.createDynamicsCompressor();
      this.limiter.threshold.value = -6;
      this.limiter.knee.value = 3;
      this.limiter.ratio.value = 20;
      this.limiter.attack.value = 1e-3;
      this.limiter.release.value = 0.1;
      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.audioContext.destination);
      this.initializeChannels();
    }
    /**
     * Initialize all 8 channels with their gain nodes.
     * 
     * Gain staging: Keep total well under 1.0 to leave headroom
     * Notes stack when overlapping, so we use conservative values
     * The limiter will catch peaks, but we want to minimize its work
     */
    initializeChannels() {
      for (const config of CHANNEL_CONFIG.pulse) {
        const gain = this.createChannelGain(config.id, 0.12);
        const channel = new PulseChannel(this.audioContext, gain, config.hasSweep);
        channel.setDutyCycle(config.defaultDuty);
        this.pulseChannels.set(config.id, channel);
        this.initChannelState(config.id);
      }
      for (const config of CHANNEL_CONFIG.wave) {
        const gain = this.createChannelGain(config.id, 0.15);
        const channel = new WaveChannel(this.audioContext, gain, config.preset);
        this.waveChannels.set(config.id, channel);
        this.initChannelState(config.id);
      }
      for (const config of CHANNEL_CONFIG.noise) {
        const gain = this.createChannelGain(config.id, 0);
        const channel = new NoiseChannel(this.audioContext, gain, config.mode);
        this.noiseChannels.set(config.id, channel);
        this.initChannelState(config.id);
      }
    }
    // Total max: 0.48 + 0.30 + 0.08 = 0.86 (limiter handles peaks)
    /**
     * Create a gain node for a channel and connect to master.
     */
    createChannelGain(id, defaultGain) {
      const gain = this.audioContext.createGain();
      gain.gain.value = defaultGain;
      gain.connect(this.masterGain);
      this.channelGains.set(id, gain);
      return gain;
    }
    /**
     * Initialize channel state tracking.
     */
    initChannelState(id) {
      this.channelStates.set(id, {
        id,
        isBusy: false,
        busyUntil: 0,
        currentGain: this.channelGains.get(id)?.gain.value || 0
      });
    }
    /**
     * Get the AudioContext.
     */
    getAudioContext() {
      return this.audioContext;
    }
    /**
     * Resume audio context if suspended.
     *
     * iOS/Safari will not start a suspended context on resume() alone. The
     * reliable unlock is to play a one-sample silent buffer synchronously inside
     * the user gesture, then resume. Without this the scheduler and channel
     * visuals run (the UI "flashes") but no sound is produced.
     */
    async resume() {
      const ctx = this.audioContext;
      if (ctx.state === "running") return;
      try {
        const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
        source.stop(1e-3);
      } catch {
      }
      if (ctx.state === "suspended") {
        try {
          await ctx.resume();
        } catch {
        }
      }
      if (ctx.state !== "running") {
        await new Promise((resolve) => {
          let waited = 0;
          const tick = () => {
            if (ctx.state === "running" || waited >= 500) {
              resolve();
              return;
            }
            waited += 50;
            ctx.resume().catch(() => {
            });
            setTimeout(tick, 50);
          };
          tick();
        });
      }
    }
    /**
     * Schedule a note on a specific channel.
     * 
     * Web Audio handles scheduling of future notes efficiently, so we don't
     * limit the number of scheduled notes. The browser will automatically
     * manage memory for nodes that have finished playing.
     */
    scheduleNote(note) {
      const { channel, midiNote, startTime, duration, velocity } = note;
      if (channel.startsWith("p")) {
        this.schedulePulseNote(channel, midiNote, duration, velocity, startTime);
      } else if (channel.startsWith("w")) {
        this.scheduleWaveNote(channel, midiNote, duration, velocity, startTime);
      } else if (channel.startsWith("n")) {
        this.scheduleNoiseNote(channel, midiNote, duration, velocity, startTime);
      }
      this.updateChannelBusy(channel, startTime + duration);
      this.scheduledNoteCount++;
    }
    /**
     * Schedule a pulse channel note.
     */
    schedulePulseNote(channelId, midiNote, duration, velocity, startTime) {
      const channel = this.pulseChannels.get(channelId);
      if (!channel) return;
      const result = channel.playNote(midiNote, duration, velocity, startTime);
      this.trackNode(result.oscillator, result.stopTime);
    }
    /**
     * Schedule a wave channel note.
     */
    scheduleWaveNote(channelId, midiNote, duration, velocity, startTime) {
      const channel = this.waveChannels.get(channelId);
      if (!channel) return;
      const result = channel.playNote(midiNote, duration, velocity, startTime);
      this.trackNode(result.oscillator, result.stopTime);
    }
    /**
     * Schedule a noise channel note.
     */
    scheduleNoiseNote(channelId, midiNote, duration, velocity, startTime) {
      const channel = this.noiseChannels.get(channelId);
      if (!channel) return;
      const result = channel.playNote(midiNote, duration, velocity, startTime);
      this.trackNode(result.source, result.stopTime);
    }
    /**
     * Track an audio node for stop functionality.
     */
    trackNode(node, stopTime) {
      this.activeNodes.add(node);
      const cleanup = () => {
        this.activeNodes.delete(node);
      };
      node.onended = cleanup;
    }
    /**
     * Update channel busy state.
     */
    updateChannelBusy(channelId, busyUntil) {
      const state = this.channelStates.get(channelId);
      if (state) {
        state.isBusy = true;
        state.busyUntil = Math.max(state.busyUntil, busyUntil);
      }
    }
    /**
     * Check if a channel is free at a given time.
     */
    isChannelFree(channelId, atTime) {
      const time = atTime ?? this.audioContext.currentTime;
      const state = this.channelStates.get(channelId);
      if (!state) return false;
      return time >= state.busyUntil;
    }
    /**
     * Find a free pulse channel.
     */
    findFreePulseChannel(atTime) {
      const time = atTime ?? this.audioContext.currentTime;
      for (const id of ["p1", "p2", "p3", "p4"]) {
        if (this.isChannelFree(id, time)) {
          return id;
        }
      }
      return null;
    }
    /**
     * Find a free wave channel.
     */
    findFreeWaveChannel(atTime) {
      const time = atTime ?? this.audioContext.currentTime;
      for (const id of ["w1", "w2"]) {
        if (this.isChannelFree(id, time)) {
          return id;
        }
      }
      return null;
    }
    /**
     * Find a free noise channel.
     */
    findFreeNoiseChannel(atTime) {
      const time = atTime ?? this.audioContext.currentTime;
      for (const id of ["n1", "n2"]) {
        if (this.isChannelFree(id, time)) {
          return id;
        }
      }
      return null;
    }
    /**
     * Set duty cycle for a pulse channel.
     */
    setPulseDuty(channelId, duty) {
      const channel = this.pulseChannels.get(channelId);
      if (channel) {
        channel.setDutyCycle(duty);
      }
    }
    /**
     * Set preset for a wave channel.
     */
    setWavePreset(channelId, preset) {
      const channel = this.waveChannels.get(channelId);
      if (channel) {
        channel.loadPreset(preset);
      }
    }
    /**
     * Set mode for a noise channel.
     */
    setNoiseMode(channelId, mode) {
      const channel = this.noiseChannels.get(channelId);
      if (channel) {
        channel.setMode(mode);
      }
    }
    /**
     * Set individual channel volume.
     */
    setChannelVolume(channelId, volume) {
      const gain = this.channelGains.get(channelId);
      if (gain) {
        gain.gain.value = Math.max(0, Math.min(1, volume));
      }
    }
    /**
     * Set master volume.
     */
    setMasterVolume(volume) {
      this.masterGain.gain.value = Math.max(0, Math.min(1, volume));
      this.config.masterVolume = volume;
    }
    /**
     * Get master volume.
     */
    getMasterVolume() {
      return this.config.masterVolume;
    }
    /**
     * Get a pulse channel instance.
     */
    getPulseChannel(id) {
      return this.pulseChannels.get(id);
    }
    /**
     * Get a wave channel instance.
     */
    getWaveChannel(id) {
      return this.waveChannels.get(id);
    }
    /**
     * Get a noise channel instance.
     */
    getNoiseChannel(id) {
      return this.noiseChannels.get(id);
    }
    /**
     * Get all channel states.
     */
    getChannelStates() {
      return new Map(this.channelStates);
    }
    /**
     * Get current time from audio context.
     */
    getCurrentTime() {
      return this.audioContext.currentTime;
    }
    /**
     * Reset all channel states.
     */
    reset() {
      for (const id of this.channelStates.keys()) {
        this.initChannelState(id);
      }
      this.scheduledNoteCount = 0;
    }
    /**
     * Stop all currently playing and scheduled sounds immediately.
     */
    stopAll() {
      const now = this.audioContext.currentTime;
      for (const node of this.activeNodes) {
        try {
          node.stop(now);
        } catch {
        }
      }
      this.activeNodes.clear();
      this.reset();
    }
    /**
     * Get scheduled note count.
     */
    getScheduledNoteCount() {
      return this.scheduledNoteCount;
    }
    // ===== COLORIZER CONTROLS =====
    /**
     * Get the colorizer instance.
     */
    getColorizer() {
      return this.colorizer;
    }
    /**
     * Set colorizer preset.
     */
    setColorizerPreset(preset) {
      this.colorizer.setConfig(GameBoyColorizer.createPreset(preset));
    }
    /**
     * Enable/disable the colorizer.
     */
    setColorizerEnabled(enabled) {
      this.colorizer.setEnabled(enabled);
    }
    /**
     * Initialize bit crusher (call after user interaction).
     */
    initializeBitCrusher() {
      this.colorizer.initializeBitCrusher();
    }
  };

  // src-v2/audio/midi/TrackAnalyzer.ts
  var TrackAnalyzer = class {
    /**
     * Analyze a single MIDI track and determine its characteristics.
     */
    analyzeTrack(track, trackIndex) {
      const notes = track.notes;
      if (notes.length === 0) {
        return this.createEmptyAnalysis(trackIndex, track.channel);
      }
      const noteRange = this.calculateNoteRange(notes);
      const noteDensity = this.calculateNoteDensity(notes);
      const avgVelocity = this.calculateAverageVelocity(notes);
      const avgDuration = this.calculateAverageDuration(notes);
      const complexity = this.calculateComplexity(notes);
      const hasChords = this.detectChords(notes);
      const isDrums = track.channel === 9 || this.detectDrums(notes);
      const isPercussive = this.detectPercussive(notes);
      const role = this.detectRole(notes, noteRange, isDrums, noteDensity, hasChords, avgDuration);
      const priority = this.calculatePriority(role, noteDensity, avgVelocity, notes.length);
      return {
        trackIndex,
        channel: track.channel,
        isDrums,
        isPercussive,
        noteRange,
        noteDensity,
        complexity,
        hasChords,
        avgVelocity,
        avgDuration,
        noteCount: notes.length,
        role,
        priority
      };
    }
    /**
     * Analyze multiple tracks and return sorted by priority.
     */
    analyzeTracks(tracks) {
      const analyses = tracks.map((track, index) => this.analyzeTrack(track, index));
      return analyses.sort((a, b) => b.priority - a.priority);
    }
    /**
     * Create an empty analysis for a track with no notes.
     */
    createEmptyAnalysis(trackIndex, channel) {
      return {
        trackIndex,
        channel,
        isDrums: false,
        isPercussive: false,
        noteRange: { min: 0, max: 0, avg: 0 },
        noteDensity: 0,
        complexity: 0,
        hasChords: false,
        avgVelocity: 0,
        avgDuration: 0,
        noteCount: 0,
        role: "fx",
        priority: 0
      };
    }
    /**
     * Calculate the note range (min, max, average pitch).
     */
    calculateNoteRange(notes) {
      if (notes.length === 0) {
        return { min: 0, max: 0, avg: 0 };
      }
      let min = 127;
      let max = 0;
      let sum = 0;
      for (const note of notes) {
        min = Math.min(min, note.midi);
        max = Math.max(max, note.midi);
        sum += note.midi;
      }
      return {
        min,
        max,
        avg: sum / notes.length
      };
    }
    /**
     * Calculate note density (notes per second).
     */
    calculateNoteDensity(notes) {
      if (notes.length < 2) return 0;
      const startTime = notes[0].time;
      const endTime = notes[notes.length - 1].time + notes[notes.length - 1].duration;
      const duration = endTime - startTime;
      if (duration <= 0) return 0;
      return notes.length / duration;
    }
    /**
     * Calculate average velocity.
     */
    calculateAverageVelocity(notes) {
      if (notes.length === 0) return 0;
      const sum = notes.reduce((acc, note) => acc + note.velocity, 0);
      return sum / notes.length;
    }
    /**
     * Calculate average note duration.
     */
    calculateAverageDuration(notes) {
      if (notes.length === 0) return 0;
      const sum = notes.reduce((acc, note) => acc + note.duration, 0);
      return sum / notes.length;
    }
    /**
     * Calculate complexity score (0-1).
     * Based on pitch variation, rhythm variation, and density.
     */
    calculateComplexity(notes) {
      if (notes.length < 2) return 0;
      const range = this.calculateNoteRange(notes);
      const pitchVariation = Math.min(1, (range.max - range.min) / 36);
      const timeDiffs = [];
      for (let i = 1; i < notes.length; i++) {
        timeDiffs.push(notes[i].time - notes[i - 1].time);
      }
      if (timeDiffs.length === 0) return pitchVariation * 0.5;
      const avgTimeDiff = timeDiffs.reduce((a, b) => a + b, 0) / timeDiffs.length;
      const timeVariance = timeDiffs.reduce((acc, t) => acc + Math.pow(t - avgTimeDiff, 2), 0) / timeDiffs.length;
      const rhythmVariation = Math.min(1, Math.sqrt(timeVariance) / avgTimeDiff);
      return pitchVariation * 0.6 + rhythmVariation * 0.4;
    }
    /**
     * Detect if notes contain chords (multiple simultaneous notes).
     */
    detectChords(notes) {
      const tolerance = 0.01;
      const timeSlots = /* @__PURE__ */ new Map();
      for (const note of notes) {
        const slot = Math.floor(note.time / tolerance);
        timeSlots.set(slot, (timeSlots.get(slot) || 0) + 1);
      }
      let chordSlots = 0;
      for (const count of timeSlots.values()) {
        if (count >= 2) chordSlots++;
      }
      return chordSlots > timeSlots.size * 0.1;
    }
    /**
     * Detect if this is a drums track (based on note patterns, not just channel).
     */
    detectDrums(notes) {
      if (notes.length < 4) return false;
      const avgDuration = this.calculateAverageDuration(notes);
      const range = this.calculateNoteRange(notes);
      const shortNotes = avgDuration < 0.1;
      const drumPitchRange = range.min >= 35 && range.max <= 81 && range.max - range.min < 30;
      const pitchCounts = /* @__PURE__ */ new Map();
      for (const note of notes) {
        pitchCounts.set(note.midi, (pitchCounts.get(note.midi) || 0) + 1);
      }
      const uniquePitches = pitchCounts.size;
      const highRepetition = uniquePitches < 10 && notes.length > 20;
      return shortNotes && (drumPitchRange || highRepetition);
    }
    /**
     * Detect if track is percussive (short, rhythmic).
     */
    detectPercussive(notes) {
      const avgDuration = this.calculateAverageDuration(notes);
      return avgDuration < 0.15;
    }
    /**
     * Determine the musical role of the track.
     */
    detectRole(notes, range, isDrums, density, hasChords, avgDuration) {
      if (isDrums) return "drums";
      if (range.avg < 52 || range.max < 55) return "bass";
      if (range.avg > 58 && density > 2) return "lead";
      if (density < 1.5 && avgDuration > 0.5) return "pad";
      if (hasChords) return "harmony";
      if (density > 8) return "fx";
      return "lead";
    }
    /**
     * Calculate priority for channel assignment.
     * Higher priority = assigned first to best channels.
     */
    calculatePriority(role, density, avgVelocity, noteCount) {
      let priority = 50;
      switch (role) {
        case "drums":
          priority += 30;
          break;
        case "bass":
          priority += 25;
          break;
        case "lead":
          priority += 20;
          break;
        case "harmony":
          priority += 15;
          break;
        case "pad":
          priority += 10;
          break;
        case "fx":
          priority += 5;
          break;
      }
      priority += Math.min(20, density * 2);
      priority += avgVelocity / 127 * 10;
      priority += Math.min(10, Math.log10(noteCount + 1) * 3);
      return priority;
    }
  };

  // src-v2/audio/midi/ChannelMapper.ts
  var DEFAULT_CONFIG2 = {
    maxTracks: 8,
    // Full 8 GB channels
    arpeggiateHarmony: true,
    // Re-enabled for classic GB sound
    leadDuty: 2,
    // 50% for full sound
    harmonyDuty: 1
    // 25% for thinner, less intrusive sound
  };
  var CHANNEL_POOLS = {
    pulse: ["p1", "p2", "p3", "p4"],
    wave: ["w1", "w2"],
    noise: ["n1", "n2"]
  };
  var ChannelMapper = class {
    constructor(config = {}) {
      __publicField(this, "analyzer");
      __publicField(this, "config");
      this.analyzer = new TrackAnalyzer();
      this.config = { ...DEFAULT_CONFIG2, ...config };
    }
    /**
     * Update configuration.
     */
    setConfig(config) {
      this.config = { ...this.config, ...config };
    }
    /**
     * Map MIDI tracks to GB channels.
     * Returns an array of channel assignments.
     */
    mapTracks(tracks) {
      const analyses = this.analyzer.analyzeTracks(tracks);
      const nonEmptyAnalyses = analyses.filter((a) => a.noteCount > 0);
      const usedChannels = /* @__PURE__ */ new Set();
      const assignments = [];
      for (const analysis of nonEmptyAnalyses) {
        if (assignments.length >= this.config.maxTracks) break;
        const assignment = this.assignChannel(analysis, usedChannels);
        if (assignment) {
          assignments.push(assignment);
          usedChannels.add(assignment.channelId);
        }
      }
      return assignments;
    }
    /**
     * Assign a single track to a channel.
     */
    assignChannel(analysis, usedChannels) {
      const { role, hasChords } = analysis;
      switch (role) {
        case "drums":
          return this.assignDrums(analysis, usedChannels);
        case "bass":
          return this.assignBass(analysis, usedChannels);
        case "lead":
          return this.assignLead(analysis, usedChannels);
        case "harmony":
          return this.assignHarmony(analysis, usedChannels, hasChords);
        case "pad":
          return this.assignPad(analysis, usedChannels);
        case "fx":
          return this.assignFX(analysis, usedChannels);
        default:
          return this.assignToAnyPulse(analysis, usedChannels);
      }
    }
    /**
     * Assign drums to noise channels.
     */
    assignDrums(analysis, usedChannels) {
      const channel = this.findFreeChannel(CHANNEL_POOLS.noise, usedChannels);
      if (!channel) return null;
      const noiseMode = "7bit";
      return {
        trackIndex: analysis.trackIndex,
        channelId: channel,
        shouldArpeggiate: false,
        noiseMode
      };
    }
    /**
     * Assign bass to wave channel.
     */
    assignBass(analysis, usedChannels) {
      if (!usedChannels.has("w1")) {
        return {
          trackIndex: analysis.trackIndex,
          channelId: "w1",
          shouldArpeggiate: false,
          wavePreset: "bass"
        };
      }
      if (!usedChannels.has("w2")) {
        return {
          trackIndex: analysis.trackIndex,
          channelId: "w2",
          shouldArpeggiate: false,
          wavePreset: "bass"
        };
      }
      const pulseChannel = this.findFreeChannel(CHANNEL_POOLS.pulse, usedChannels);
      if (pulseChannel) {
        return {
          trackIndex: analysis.trackIndex,
          channelId: pulseChannel,
          shouldArpeggiate: false,
          dutyCycle: 2
          // 50% for fuller bass
        };
      }
      return null;
    }
    /**
     * Assign lead melody to pulse channels.
     */
    assignLead(analysis, usedChannels) {
      for (const channelId of ["p1", "p2"]) {
        if (!usedChannels.has(channelId)) {
          return {
            trackIndex: analysis.trackIndex,
            channelId,
            shouldArpeggiate: false,
            dutyCycle: this.config.leadDuty
          };
        }
      }
      const channel = this.findFreeChannel(["p3", "p4"], usedChannels);
      if (channel) {
        return {
          trackIndex: analysis.trackIndex,
          channelId: channel,
          shouldArpeggiate: false,
          dutyCycle: this.config.leadDuty
        };
      }
      return null;
    }
    /**
     * Assign harmony to pulse channels (with optional arpeggio).
     */
    assignHarmony(analysis, usedChannels, hasChords) {
      const channel = this.findFreeChannel(["p3", "p4", "p1", "p2"], usedChannels);
      if (!channel) return null;
      return {
        trackIndex: analysis.trackIndex,
        channelId: channel,
        shouldArpeggiate: this.config.arpeggiateHarmony && hasChords,
        dutyCycle: this.config.harmonyDuty
      };
    }
    /**
     * Assign pad to wave channel.
     */
    assignPad(analysis, usedChannels) {
      if (!usedChannels.has("w2")) {
        return {
          trackIndex: analysis.trackIndex,
          channelId: "w2",
          shouldArpeggiate: false,
          wavePreset: "pad"
        };
      }
      if (!usedChannels.has("w1")) {
        return {
          trackIndex: analysis.trackIndex,
          channelId: "w1",
          shouldArpeggiate: false,
          wavePreset: "pad"
        };
      }
      const pulseChannel = this.findFreeChannel(CHANNEL_POOLS.pulse, usedChannels);
      if (pulseChannel) {
        return {
          trackIndex: analysis.trackIndex,
          channelId: pulseChannel,
          shouldArpeggiate: false,
          dutyCycle: 2
        };
      }
      return null;
    }
    /**
     * Assign FX/incidental to any available pulse channel.
     */
    assignFX(analysis, usedChannels) {
      const channel = this.findFreeChannel(CHANNEL_POOLS.pulse, usedChannels);
      if (!channel) return null;
      return {
        trackIndex: analysis.trackIndex,
        channelId: channel,
        shouldArpeggiate: false,
        dutyCycle: 0
        // 12.5% for thin, effects-like sound
      };
    }
    /**
     * Assign to any available pulse channel.
     */
    assignToAnyPulse(analysis, usedChannels) {
      const channel = this.findFreeChannel(CHANNEL_POOLS.pulse, usedChannels);
      if (!channel) return null;
      return {
        trackIndex: analysis.trackIndex,
        channelId: channel,
        shouldArpeggiate: false,
        dutyCycle: 2
      };
    }
    /**
     * Find the first free channel from a pool.
     */
    findFreeChannel(pool, usedChannels) {
      for (const channel of pool) {
        if (!usedChannels.has(channel)) {
          return channel;
        }
      }
      return null;
    }
    /**
     * Get the analyzer for external use.
     */
    getAnalyzer() {
      return this.analyzer;
    }
    /**
     * Analyze tracks without mapping (useful for UI display).
     */
    analyzeTracks(tracks) {
      return this.analyzer.analyzeTracks(tracks);
    }
  };

  // src-v2/audio/midi/Arpeggiator.ts
  var DEFAULT_CONFIG3 = {
    speed: 1 / 32,
    // 32nd notes
    bpm: 120,
    pattern: "up",
    minNotes: 2
  };
  var Arpeggiator = class {
    constructor(config = {}) {
      __publicField(this, "config");
      this.config = { ...DEFAULT_CONFIG3, ...config };
    }
    /**
     * Update configuration.
     */
    setConfig(config) {
      this.config = { ...this.config, ...config };
    }
    /**
     * Get current configuration.
     */
    getConfig() {
      return { ...this.config };
    }
    /**
     * Calculate the duration of one arp step in seconds.
     */
    getStepDuration() {
      const beatDuration = 60 / this.config.bpm;
      return beatDuration * this.config.speed;
    }
    /**
     * Convert an array of notes to arpeggiated output.
     * Single notes pass through unchanged.
     * Chords are converted to fast arpeggios.
     */
    arpeggiate(notes) {
      if (notes.length === 0) return [];
      const chords = this.groupIntoChords(notes);
      const result = [];
      for (const chord of chords) {
        if (chord.notes.length < this.config.minNotes) {
          result.push(...chord.notes);
        } else {
          result.push(...this.arpeggiateChord(chord));
        }
      }
      return result.sort((a, b) => a.time - b.time);
    }
    /**
     * Group notes into chords based on timing.
     */
    groupIntoChords(notes) {
      const tolerance = 0.02;
      const sorted = [...notes].sort((a, b) => a.time - b.time);
      const chords = [];
      let currentChord = null;
      for (const note of sorted) {
        if (!currentChord || note.time - currentChord.startTime > tolerance) {
          currentChord = {
            startTime: note.time,
            notes: [note]
          };
          chords.push(currentChord);
        } else {
          currentChord.notes.push(note);
        }
      }
      return chords;
    }
    /**
     * Arpeggiate a single chord.
     */
    arpeggiateChord(chord) {
      const stepDuration = this.getStepDuration();
      const sortedNotes = this.sortNotesForPattern(chord.notes);
      const maxDuration = Math.max(...chord.notes.map((n) => n.duration));
      const cycleLength = sortedNotes.length * stepDuration;
      const numCycles = Math.max(1, Math.floor(maxDuration / cycleLength));
      const result = [];
      let noteIndex = 0;
      let direction = 1;
      for (let cycle = 0; cycle < numCycles; cycle++) {
        for (let i = 0; i < sortedNotes.length; i++) {
          const originalNote = sortedNotes[noteIndex];
          const time = chord.startTime + (cycle * sortedNotes.length + i) * stepDuration;
          if (time < chord.startTime + maxDuration) {
            result.push({
              midiNote: originalNote.midiNote,
              time,
              duration: stepDuration * 0.9,
              // Slight gap between notes
              velocity: originalNote.velocity
            });
          }
          if (this.config.pattern === "updown") {
            noteIndex += direction;
            if (noteIndex >= sortedNotes.length - 1) {
              direction = -1;
              noteIndex = sortedNotes.length - 1;
            } else if (noteIndex <= 0) {
              direction = 1;
              noteIndex = 0;
            }
          } else if (this.config.pattern === "random") {
            noteIndex = Math.floor(Math.random() * sortedNotes.length);
          } else {
            noteIndex = (noteIndex + 1) % sortedNotes.length;
          }
        }
      }
      return result;
    }
    /**
     * Sort notes based on the arpeggio pattern.
     */
    sortNotesForPattern(notes) {
      const sorted = [...notes];
      switch (this.config.pattern) {
        case "up":
        case "updown":
          sorted.sort((a, b) => a.midiNote - b.midiNote);
          break;
        case "down":
          sorted.sort((a, b) => b.midiNote - a.midiNote);
          break;
        case "random":
          for (let i = sorted.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
          }
          break;
      }
      return sorted;
    }
    /**
     * Check if a set of notes would be arpeggiated.
     */
    wouldArpeggiate(notes) {
      const chords = this.groupIntoChords(notes);
      return chords.some((chord) => chord.notes.length >= this.config.minNotes);
    }
    /**
     * Set BPM (updates timing calculations).
     */
    setBPM(bpm) {
      this.config.bpm = Math.max(20, Math.min(300, bpm));
    }
    /**
     * Set arpeggio speed.
     */
    setSpeed(speed) {
      this.config.speed = speed;
    }
    /**
     * Set arpeggio pattern.
     */
    setPattern(pattern) {
      this.config.pattern = pattern;
    }
  };

  // src-v2/audio/arranger/GameBoyArranger.ts
  var DEFAULT_CONFIG4 = {
    enhanceBass: true,
    enhanceDrums: false,
    // Disabled - no phantom drums/hi-hats
    doubleMelody: true,
    fillGaps: true,
    minGapToFill: 0.5,
    targetUtilization: 0.7,
    hihatRate: 1,
    bpm: 120
  };
  var GameBoyArranger = class {
    constructor(config = {}) {
      __publicField(this, "config");
      this.config = { ...DEFAULT_CONFIG4, ...config };
    }
    /**
     * Set configuration.
     */
    setConfig(config) {
      this.config = { ...this.config, ...config };
    }
    /**
     * Set BPM for timing calculations.
     */
    setBPM(bpm) {
      this.config.bpm = bpm;
    }
    /**
     * Arrange and enhance notes for fuller GB sound.
     */
    arrange(notes, assignments, duration) {
      const originalCount = notes.length;
      let enhanced = [...notes];
      const byChannel = this.groupByChannel(enhanced);
      if (this.config.enhanceBass) {
        const bassChannels = ["w1", "w2"];
        for (const channelId of bassChannels) {
          if (byChannel.has(channelId)) {
            const bassNotes = byChannel.get(channelId);
            const enhancedBass = this.enhanceBass(bassNotes, duration);
            byChannel.set(channelId, enhancedBass);
          }
        }
      }
      if (this.config.enhanceDrums) {
        const noiseChannels = ["n1", "n2"];
        for (const channelId of noiseChannels) {
          const drumNotes = byChannel.get(channelId) || [];
          const enhancedDrums = this.enhanceDrums(drumNotes, duration, channelId);
          byChannel.set(channelId, enhancedDrums);
        }
      }
      if (this.config.doubleMelody) {
        const pulseChannels = ["p1", "p2", "p3", "p4"];
        const usedPulse = pulseChannels.filter(
          (c) => byChannel.has(c) && byChannel.get(c).length > 0
        );
        const sparePulse = pulseChannels.filter((c) => !usedPulse.includes(c));
        if (sparePulse.length > 0 && usedPulse.length > 0) {
          const leadChannel = this.findLeadChannel(byChannel, usedPulse);
          if (leadChannel && byChannel.get(leadChannel)) {
            const doubled = this.doubleMelody(
              byChannel.get(leadChannel),
              sparePulse[0]
            );
            byChannel.set(sparePulse[0], doubled);
          }
        }
      }
      if (this.config.fillGaps) {
        for (const [channelId, channelNotes] of byChannel) {
          const filled = this.fillGaps(channelNotes, duration, channelId);
          byChannel.set(channelId, filled);
        }
      }
      enhanced = [];
      for (const channelNotes of byChannel.values()) {
        enhanced.push(...channelNotes);
      }
      enhanced.sort((a, b) => a.startTime - b.startTime);
      const utilization = this.calculateUtilization(byChannel, duration);
      return {
        notes: enhanced,
        stats: {
          originalNotes: originalCount,
          addedNotes: enhanced.length - originalCount,
          channelUtilization: utilization
        }
      };
    }
    /**
     * Group notes by channel.
     */
    groupByChannel(notes) {
      const grouped = /* @__PURE__ */ new Map();
      for (const note of notes) {
        if (!grouped.has(note.channel)) {
          grouped.set(note.channel, []);
        }
        grouped.get(note.channel).push(note);
      }
      for (const channelNotes of grouped.values()) {
        channelNotes.sort((a, b) => a.startTime - b.startTime);
      }
      return grouped;
    }
    /**
     * Enhance bass to be more rhythmically active.
     * GB bass doesn't just play root notes - it has rhythmic variation.
     */
    enhanceBass(notes, duration) {
      if (notes.length === 0) return notes;
      const enhanced = [];
      const beatDuration = 60 / this.config.bpm;
      for (const note of notes) {
        enhanced.push(note);
        if (note.duration > beatDuration * 1.5) {
          const bounceTime = note.startTime + note.duration / 2;
          enhanced.push({
            ...note,
            startTime: bounceTime,
            duration: Math.min(beatDuration * 0.5, note.duration / 4),
            velocity: note.velocity * 0.7
          });
        }
        if (note.duration > beatDuration * 2 && Math.random() > 0.6) {
          enhanced.push({
            ...note,
            midiNote: note.midiNote + 12,
            // Octave up
            startTime: note.startTime + beatDuration,
            duration: beatDuration * 0.4,
            velocity: note.velocity * 0.6
          });
        }
      }
      return enhanced.sort((a, b) => a.startTime - b.startTime);
    }
    /**
     * Enhance drums with hi-hats and fills.
     * GB drums are BUSY - hi-hats on every 8th note.
     */
    enhanceDrums(notes, duration, channelId) {
      const enhanced = [...notes];
      const beatDuration = 60 / this.config.bpm;
      const subdivisionDuration = beatDuration / this.config.hihatRate;
      if (channelId === "n2") {
        for (let time = 0; time < duration; time += subdivisionDuration) {
          const hasNote = notes.some(
            (n) => Math.abs(n.startTime - time) < subdivisionDuration * 0.3
          );
          if (!hasNote) {
            enhanced.push({
              channel: channelId,
              midiNote: 66,
              // High pitch = high frequency noise
              startTime: time,
              duration: subdivisionDuration * 0.4,
              velocity: 40 + Math.random() * 15
              // Quieter, sits back in mix
            });
          }
        }
      } else if (channelId === "n1") {
        const kickTimes = this.getKickTimes(notes);
        const snareTimes = this.getSnareTimes(notes);
        for (let beat = 0; beat < duration / beatDuration; beat++) {
          const beatTime = beat * beatDuration;
          if (beat % 4 === 0 || beat % 4 === 2) {
            if (!kickTimes.some((t) => Math.abs(t - beatTime) < beatDuration * 0.2)) {
              enhanced.push({
                channel: channelId,
                midiNote: 36,
                // Low pitch = low frequency noise (kick)
                startTime: beatTime,
                duration: 0.15,
                velocity: 100
              });
            }
          }
          if (beat % 4 === 1 || beat % 4 === 3) {
            if (!snareTimes.some((t) => Math.abs(t - beatTime) < beatDuration * 0.2)) {
              enhanced.push({
                channel: channelId,
                midiNote: 48,
                // Mid pitch (snare)
                startTime: beatTime,
                duration: 0.1,
                velocity: 90
              });
            }
          }
        }
      }
      return enhanced.sort((a, b) => a.startTime - b.startTime);
    }
    /**
     * Get times of kick-like notes.
     */
    getKickTimes(notes) {
      return notes.filter((n) => n.midiNote < 45 && n.velocity > 80).map((n) => n.startTime);
    }
    /**
     * Get times of snare-like notes.
     */
    getSnareTimes(notes) {
      return notes.filter((n) => n.midiNote >= 45 && n.midiNote < 55 && n.velocity > 70).map((n) => n.startTime);
    }
    /**
     * Double the melody an octave up on a spare channel.
     */
    doubleMelody(leadNotes, targetChannel) {
      return leadNotes.map((note) => ({
        ...note,
        channel: targetChannel,
        midiNote: note.midiNote + 12,
        // Octave up
        velocity: Math.round(note.velocity * 0.5)
        // Quieter
      }));
    }
    /**
     * Find the lead channel (highest average pitch, most notes).
     */
    findLeadChannel(byChannel, candidates) {
      let bestChannel = null;
      let bestScore = 0;
      for (const channelId of candidates) {
        const notes = byChannel.get(channelId);
        if (!notes || notes.length === 0) continue;
        const avgPitch = notes.reduce((sum, n) => sum + n.midiNote, 0) / notes.length;
        const noteCount = notes.length;
        const score = avgPitch / 127 * 0.5 + Math.min(1, noteCount / 100) * 0.5;
        if (score > bestScore) {
          bestScore = score;
          bestChannel = channelId;
        }
      }
      return bestChannel;
    }
    /**
     * Fill gaps in a channel with sustain notes or echoes.
     */
    fillGaps(notes, duration, channelId) {
      if (notes.length === 0) return notes;
      const enhanced = [...notes];
      const minGap = this.config.minGapToFill;
      for (let i = 0; i < notes.length - 1; i++) {
        const current = notes[i];
        const next = notes[i + 1];
        const gapStart = current.startTime + current.duration;
        const gapDuration = next.startTime - gapStart;
        if (gapDuration > minGap) {
          enhanced.push({
            channel: channelId,
            midiNote: current.midiNote,
            startTime: gapStart + 0.1,
            duration: Math.min(gapDuration - 0.2, 0.3),
            velocity: Math.round(current.velocity * 0.4)
            // Quiet echo
          });
        }
      }
      const lastNote = notes[notes.length - 1];
      const endGap = duration - (lastNote.startTime + lastNote.duration);
      if (endGap > minGap * 2) {
        enhanced.push({
          channel: channelId,
          midiNote: lastNote.midiNote,
          startTime: lastNote.startTime + lastNote.duration + 0.1,
          duration: 0.3,
          velocity: Math.round(lastNote.velocity * 0.3)
        });
      }
      return enhanced.sort((a, b) => a.startTime - b.startTime);
    }
    /**
     * Calculate channel utilization (0-1 for each channel).
     */
    calculateUtilization(byChannel, duration) {
      const utilization = {};
      for (const [channelId, notes] of byChannel) {
        const totalNoteTime = notes.reduce((sum, n) => sum + n.duration, 0);
        utilization[channelId] = Math.min(1, totalNoteTime / duration);
      }
      return utilization;
    }
  };

  // src-v2/core/GameBoyPlayer.ts
  var DEFAULT_PLAYER_CONFIG = {
    autoResume: true,
    defaultBPM: 120,
    masterVolume: 0.7,
    enableArranger: false,
    // OFF by default - too many overlapping notes causes clipping
    arrangerConfig: {}
  };
  var GameBoyPlayer = class {
    // Check every 250ms
    constructor(config = {}) {
      __publicField(this, "apu");
      __publicField(this, "mapper");
      __publicField(this, "arpeggiator");
      __publicField(this, "arranger");
      __publicField(this, "config");
      __publicField(this, "isPlaying", false);
      __publicField(this, "currentPlaybackInfo", null);
      __publicField(this, "playbackStartTime", 0);
      // Progressive scheduling state
      __publicField(this, "pendingNotes", []);
      __publicField(this, "scheduleIndex", 0);
      // Cache of the last arranged song so pause/resume/seek can restart from an
      // offset without re-parsing and (importantly) re-randomising the arrangement.
      __publicField(this, "loadedNotes", []);
      __publicField(this, "loadedDuration", 0);
      __publicField(this, "loadedAssignments", []);
      __publicField(this, "schedulerInterval", null);
      __publicField(this, "SCHEDULE_AHEAD_TIME", 2);
      // Schedule 2 seconds ahead
      __publicField(this, "SCHEDULER_INTERVAL_MS", 250);
      this.config = { ...DEFAULT_PLAYER_CONFIG, ...config };
      this.apu = new GameBoyAPU(void 0, this.config);
      this.mapper = new ChannelMapper();
      this.arpeggiator = new Arpeggiator({ bpm: this.config.defaultBPM });
      this.arranger = new GameBoyArranger(this.config.arrangerConfig);
    }
    /**
     * Get the APU instance for direct channel control.
     */
    getAPU() {
      return this.apu;
    }
    /**
     * Parse and play a MIDI file.
     * 
     * @param midiData - MIDI file as ArrayBuffer
     * @returns Playback information
     */
    async playMIDI(midiData, startOffset = 0) {
      if (this.config.autoResume) {
        await this.apu.resume();
      }
      if (this.isPlaying) {
        this.stop();
      }
      const info = this.prepare(midiData);
      this.startFromOffset(startOffset);
      return info;
    }
    /**
     * Parse, map and arrange a MIDI into GB channel notes and cache the result,
     * WITHOUT starting playback. Lets the WAV export render without a sound.
     */
    prepareMIDI(midiData) {
      return this.prepare(midiData);
    }
    prepare(midiData) {
      const midi = new Midi(midiData);
      const bpm = midi.header.tempos[0]?.bpm || this.config.defaultBPM;
      this.arpeggiator.setBPM(bpm);
      this.arranger.setBPM(bpm);
      const tracks = this.convertMIDITracks(midi);
      const assignments = this.mapper.mapTracks(tracks);
      let gbNotes = this.convertToGBNotes(tracks, assignments);
      if (this.config.enableArranger) {
        const result = this.arranger.arrange(gbNotes, assignments, midi.duration);
        gbNotes = result.notes;
      }
      this.loadedNotes = gbNotes;
      this.loadedDuration = midi.duration;
      this.loadedAssignments = assignments;
      const info = {
        duration: midi.duration,
        assignments,
        noteCount: gbNotes.length
      };
      this.currentPlaybackInfo = info;
      return info;
    }
    /**
     * (Re)start playback of the currently loaded song from a time offset in
     * seconds. This is the primitive that pause/resume and seeking are built on.
     */
    playFrom(offsetSec) {
      if (this.loadedNotes.length === 0) return;
      this.startFromOffset(Math.max(0, offsetSec));
    }
    /**
     * Render the currently loaded song to an AudioBuffer offline (faster than
     * real time). Used to export a WAV. Returns null if nothing is loaded.
     */
    async renderToBuffer(sampleRate = 22050, maxSeconds = 30) {
      if (this.loadedNotes.length === 0) return null;
      const clipSeconds = Math.min(this.loadedDuration, maxSeconds);
      const totalDuration = clipSeconds + 0.5;
      let notes = this.loadedNotes.filter((n) => n.startTime < clipSeconds);
      const MAX_NOTES = 1500;
      if (notes.length > MAX_NOTES) {
        const step = notes.length / MAX_NOTES;
        notes = Array.from({ length: MAX_NOTES }, (_, i) => notes[Math.round(i * step)]);
      }
      const offline = new OfflineAudioContext(2, Math.ceil(totalDuration * sampleRate), sampleRate);
      const offlineApu = new GameBoyAPU(offline, this.config);
      for (const a of this.loadedAssignments) {
        if (a.channelId.startsWith("p") && a.dutyCycle !== void 0) {
          offlineApu.setPulseDuty(a.channelId, a.dutyCycle);
        } else if (a.channelId.startsWith("w") && a.wavePreset) {
          offlineApu.setWavePreset(a.channelId, a.wavePreset);
        } else if (a.channelId.startsWith("n") && a.noiseMode) {
          offlineApu.setNoiseMode(a.channelId, a.noiseMode);
        }
      }
      for (const note of notes) {
        offlineApu.scheduleNote(note);
      }
      return offline.startRendering();
    }
    startFromOffset(offsetSec) {
      this.stopScheduler();
      this.apu.stopAll();
      this.pendingNotes = this.loadedNotes;
      let idx = 0;
      while (idx < this.pendingNotes.length && this.pendingNotes[idx].startTime < offsetSec) {
        idx++;
      }
      this.scheduleIndex = idx;
      const startTime = this.apu.getCurrentTime() + 0.1 - offsetSec;
      this.playbackStartTime = startTime;
      this.isPlaying = true;
      this.scheduleNextBatch();
      this.startScheduler();
      const stopDelay = (this.loadedDuration - offsetSec + 1) * 1e3;
      setTimeout(() => {
        if (this.isPlaying && this.playbackStartTime === startTime) {
          this.isPlaying = false;
        }
      }, Math.max(0, stopDelay));
    }
    /**
     * Convert tonejs/midi tracks to our format.
     */
    convertMIDITracks(midi) {
      return midi.tracks.map((track, index) => ({
        channel: track.channel,
        name: track.name,
        notes: track.notes.map((note) => ({
          midi: note.midi,
          time: note.time,
          duration: note.duration,
          velocity: Math.round(note.velocity * 127)
        }))
      }));
    }
    /**
     * Convert MIDI notes to GB channel notes using assignments.
     */
    convertToGBNotes(tracks, assignments) {
      const gbNotes = [];
      for (const assignment of assignments) {
        const track = tracks[assignment.trackIndex];
        if (!track || track.notes.length === 0) continue;
        this.applyChannelSettings(assignment);
        let notes = track.notes.map((n) => ({
          midiNote: n.midi,
          time: n.time,
          duration: n.duration,
          velocity: n.velocity
        }));
        if (assignment.shouldArpeggiate) {
          notes = this.arpeggiator.arpeggiate(notes);
        }
        for (const note of notes) {
          gbNotes.push({
            channel: assignment.channelId,
            midiNote: note.midiNote,
            startTime: note.time,
            duration: note.duration,
            velocity: note.velocity
          });
        }
      }
      return gbNotes.sort((a, b) => a.startTime - b.startTime);
    }
    /**
     * Apply channel-specific settings from assignment.
     */
    applyChannelSettings(assignment) {
      const { channelId, dutyCycle, wavePreset, noiseMode } = assignment;
      if (channelId.startsWith("p") && dutyCycle !== void 0) {
        this.apu.setPulseDuty(channelId, dutyCycle);
      }
      if (channelId.startsWith("w") && wavePreset) {
        this.apu.setWavePreset(channelId, wavePreset);
      }
      if (channelId.startsWith("n") && noiseMode) {
        this.apu.setNoiseMode(channelId, noiseMode);
      }
    }
    /**
     * Schedule notes progressively - only schedule notes within the lookahead window.
     */
    scheduleNextBatch() {
      if (!this.isPlaying && this.scheduleIndex > 0) return;
      const currentTime = this.apu.getCurrentTime();
      const elapsedTime = currentTime - this.playbackStartTime;
      const scheduleUntil = elapsedTime + this.SCHEDULE_AHEAD_TIME;
      let scheduledCount = 0;
      while (this.scheduleIndex < this.pendingNotes.length) {
        const note = this.pendingNotes[this.scheduleIndex];
        if (note.startTime > scheduleUntil) {
          break;
        }
        this.apu.scheduleNote({
          ...note,
          startTime: this.playbackStartTime + note.startTime
        });
        this.scheduleIndex++;
        scheduledCount++;
      }
      if (scheduledCount > 0) {
        console.log(`Scheduled ${scheduledCount} notes (${this.scheduleIndex}/${this.pendingNotes.length})`);
      }
    }
    /**
     * Start the progressive scheduler.
     */
    startScheduler() {
      this.stopScheduler();
      this.schedulerInterval = setInterval(() => {
        if (!this.isPlaying) {
          this.stopScheduler();
          return;
        }
        this.scheduleNextBatch();
        if (this.scheduleIndex >= this.pendingNotes.length) {
          this.stopScheduler();
        }
      }, this.SCHEDULER_INTERVAL_MS);
    }
    /**
     * Stop the progressive scheduler.
     */
    stopScheduler() {
      if (this.schedulerInterval) {
        clearInterval(this.schedulerInterval);
        this.schedulerInterval = null;
      }
    }
    /**
     * Stop playback.
     */
    stop() {
      this.isPlaying = false;
      this.stopScheduler();
      this.pendingNotes = [];
      this.scheduleIndex = 0;
      this.apu.stopAll();
      console.log("Playback stopped");
    }
    /**
     * Check if currently playing.
     */
    getIsPlaying() {
      return this.isPlaying;
    }
    /**
     * Get current playback info.
     */
    getPlaybackInfo() {
      return this.currentPlaybackInfo;
    }
    /**
     * Get elapsed playback time in seconds.
     */
    getElapsedTime() {
      if (!this.isPlaying) return 0;
      return this.apu.getCurrentTime() - this.playbackStartTime;
    }
    /**
     * Set master volume.
     */
    setVolume(volume) {
      this.apu.setMasterVolume(volume);
    }
    /**
     * Get master volume.
     */
    getVolume() {
      return this.apu.getMasterVolume();
    }
    /**
     * Resume audio context (required after user interaction in most browsers).
     */
    async resume() {
      await this.apu.resume();
    }
    /**
     * Enable or disable the arranger.
     */
    setArrangerEnabled(enabled) {
      this.config.enableArranger = enabled;
      console.log(`Arranger ${enabled ? "enabled" : "disabled"}`);
    }
    /**
     * Check if arranger is enabled.
     */
    isArrangerEnabled() {
      return this.config.enableArranger ?? true;
    }
    /**
     * Get the arranger instance for configuration.
     */
    getArranger() {
      return this.arranger;
    }
    /**
     * Parse MIDI without playing (for analysis/preview).
     */
    analyzeMIDI(midiData) {
      const midi = new Midi(midiData);
      const tracks = this.convertMIDITracks(midi);
      const assignments = this.mapper.mapTracks(tracks);
      return {
        duration: midi.duration,
        trackCount: midi.tracks.length,
        noteCount: midi.tracks.reduce((sum, t) => sum + t.notes.length, 0),
        bpm: midi.header.tempos[0]?.bpm || this.config.defaultBPM,
        assignments
      };
    }
    /**
     * Get detailed track analysis.
     */
    getTrackAnalysis(midiData) {
      const midi = new Midi(midiData);
      const tracks = this.convertMIDITracks(midi);
      return this.mapper.analyzeTracks(tracks);
    }
  };

  // src/synthesis/TestModelSynthesisEngine.ts
  var TestModelSynthesisEngine = class {
    constructor(audioContext, model) {
      __publicField(this, "audioContext");
      __publicField(this, "model");
      __publicField(this, "masterGain");
      __publicField(this, "postGain");
      __publicField(this, "layers", /* @__PURE__ */ new Map());
      __publicField(this, "roleAssignments", /* @__PURE__ */ new Map());
      __publicField(this, "isPlaying", false);
      __publicField(this, "schedulerIntervalId", null);
      __publicField(this, "startTime", 0);
      __publicField(this, "nextEventIndex", /* @__PURE__ */ new Map());
      __publicField(this, "activeVoiceCount", 0);
      __publicField(this, "maxVoices");
      // Simplified scheduling (fine for the lab page)
      __publicField(this, "lookaheadTime", 0.12);
      __publicField(this, "scheduleInterval", 25);
      __publicField(this, "fadeTime", 0.05);
      // SNES-only sample bank (generated in-memory; no downloads)
      __publicField(this, "snesBank", null);
      this.audioContext = audioContext;
      this.model = model;
      this.masterGain = audioContext.createGain();
      this.postGain = audioContext.createGain();
      this.postGain.connect(audioContext.destination);
      this.masterGain.gain.value = 0.3;
      this.postGain.gain.value = 1;
      this.maxVoices = model === "pre8bit" ? 2 : model === "snes" ? 8 : 8;
      if (model === "snes") {
        this.snesBank = this.createSnesSampleBank();
      }
      this.configureMasterChain();
    }
    setVolume(volume) {
      this.masterGain.gain.value = Math.max(0, Math.min(1, volume));
    }
    setupLayers(assignments) {
      this.cleanupLayers();
      this.activeVoiceCount = 0;
      const filtered = this.filterAssignments(assignments);
      let earliestTime = Infinity;
      for (const assignment of filtered) {
        if (assignment.events.length > 0) earliestTime = Math.min(earliestTime, assignment.events[0].time);
        if (assignment.chords.length > 0) earliestTime = Math.min(earliestTime, assignment.chords[0].time);
      }
      if (earliestTime !== Infinity && earliestTime > 0) {
        for (const assignment of filtered) {
          for (const e of assignment.events) e.time -= earliestTime;
          for (const c of assignment.chords) c.time -= earliestTime;
        }
      }
      for (const assignment of filtered) {
        const layer = this.createSynthLayer(assignment.role);
        this.layers.set(assignment.role, layer);
        this.roleAssignments.set(assignment.role, assignment);
        this.nextEventIndex.set(assignment.role, 0);
      }
    }
    start() {
      if (this.isPlaying) return;
      this.isPlaying = true;
      this.startTime = this.audioContext.currentTime;
      for (const role of this.roleAssignments.keys()) {
        this.nextEventIndex.set(role, 0);
      }
      this.schedulerIntervalId = window.setInterval(() => this.scheduleEvents(), this.scheduleInterval);
    }
    stop() {
      if (!this.isPlaying) return;
      this.isPlaying = false;
      if (this.schedulerIntervalId) {
        clearInterval(this.schedulerIntervalId);
        this.schedulerIntervalId = null;
      }
      this.fadeOutAllLayers();
    }
    configureMasterChain() {
      try {
        this.masterGain.disconnect();
      } catch {
      }
      if (this.model !== "snes") {
        const dry = this.audioContext.createGain();
        dry.gain.value = 1;
        this.masterGain.connect(dry);
        dry.connect(this.postGain);
        return;
      }
      const colorIn = this.audioContext.createGain();
      const hp = this.audioContext.createBiquadFilter();
      const lp = this.audioContext.createBiquadFilter();
      const shaper = this.audioContext.createWaveShaper();
      const limiter = this.audioContext.createDynamicsCompressor();
      hp.type = "highpass";
      hp.frequency.value = 45;
      hp.Q.value = 0.7;
      lp.type = "lowpass";
      lp.frequency.value = 5200;
      lp.Q.value = 0.7;
      shaper.curve = this.makeSoftClipCurve(0.75);
      shaper.oversample = "2x";
      limiter.threshold.value = -14;
      limiter.knee.value = 18;
      limiter.ratio.value = 12;
      limiter.attack.value = 3e-3;
      limiter.release.value = 0.12;
      this.masterGain.connect(colorIn);
      colorIn.connect(hp);
      hp.connect(lp);
      lp.connect(shaper);
      shaper.connect(limiter);
      limiter.connect(this.postGain);
      const wet = this.audioContext.createGain();
      const delay = this.audioContext.createDelay(1);
      const feedback = this.audioContext.createGain();
      const fbFilter = this.audioContext.createBiquadFilter();
      wet.gain.value = 0.22;
      delay.delayTime.value = 0.165;
      feedback.gain.value = 0.28;
      fbFilter.type = "lowpass";
      fbFilter.frequency.value = 2200;
      fbFilter.Q.value = 0.7;
      lp.connect(delay);
      delay.connect(wet);
      wet.connect(this.postGain);
      delay.connect(fbFilter);
      fbFilter.connect(feedback);
      feedback.connect(delay);
    }
    filterAssignments(assignments) {
      if (this.model !== "pre8bit") return assignments;
      const keep = ["melody", "bass"];
      const kept = assignments.filter((a) => keep.includes(a.role));
      if (kept.length > 0) return kept.slice(0, 2);
      return assignments.slice(0, 1);
    }
    createSynthLayer(role) {
      const gainNode = this.audioContext.createGain();
      const filterNode = this.audioContext.createBiquadFilter();
      if (this.model === "snes") {
        filterNode.type = "lowpass";
        filterNode.frequency.value = 2600;
        filterNode.Q.value = 0.9;
      } else {
        filterNode.type = "lowpass";
        filterNode.frequency.value = 5200;
        filterNode.Q.value = 0.8;
      }
      filterNode.connect(gainNode);
      gainNode.connect(this.masterGain);
      this.configureLayerForRole(gainNode, filterNode, role);
      return { role, oscillators: [], gainNode, filterNode };
    }
    configureLayerForRole(gain, filter, role) {
      switch (role) {
        case "bass":
          gain.gain.value = this.model === "pre8bit" ? 0.55 : 0.4;
          filter.type = "lowpass";
          filter.frequency.value = this.model === "snes" ? 260 : 220;
          break;
        case "drone":
          gain.gain.value = this.model === "pre8bit" ? 0 : 0.2;
          filter.type = "bandpass";
          filter.frequency.value = this.model === "snes" ? 520 : 400;
          break;
        case "ostinato":
          gain.gain.value = this.model === "pre8bit" ? 0.25 : 0.3;
          filter.type = "highpass";
          filter.frequency.value = this.model === "snes" ? 220 : 300;
          break;
        case "texture":
          gain.gain.value = this.model === "pre8bit" ? 0 : 0.1;
          filter.type = "bandpass";
          filter.frequency.value = this.model === "snes" ? 900 : 800;
          break;
        case "accents":
          gain.gain.value = this.model === "pre8bit" ? 0.35 : 0.5;
          filter.type = "peaking";
          filter.frequency.value = this.model === "snes" ? 1200 : 1e3;
          break;
        case "melody":
          gain.gain.value = this.model === "pre8bit" ? 0.42 : 0.35;
          filter.type = "lowpass";
          filter.frequency.value = this.model === "snes" ? 3200 : 4200;
          break;
      }
    }
    midiToFrequency(midiNote) {
      return 440 * Math.pow(2, (midiNote - 69) / 12);
    }
    scheduleEvents() {
      if (!this.isPlaying) return;
      const currentTime = this.audioContext.currentTime;
      const scheduleUntil = currentTime + this.lookaheadTime;
      for (const [role, assignment] of this.roleAssignments) {
        this.scheduleRoleEvents(role, assignment, scheduleUntil);
      }
    }
    scheduleRoleEvents(role, assignment, scheduleUntil) {
      const events = assignment.events;
      const chords = assignment.chords;
      if (!events.length && !chords.length) return;
      if (this.model === "pre8bit") {
        this.scheduleSingleEvents(role, events, scheduleUntil);
        return;
      }
      if ((role === "drone" || role === "texture") && chords.length > 0) {
        this.scheduleChordEvents(role, chords, scheduleUntil);
      } else {
        this.scheduleSingleEvents(role, events, scheduleUntil);
      }
    }
    scheduleChordEvents(role, chords, scheduleUntil) {
      let chordIndex = this.nextEventIndex.get(role) || 0;
      while (chordIndex < chords.length) {
        const chord = chords[chordIndex];
        const eventTime = this.startTime + chord.time;
        if (eventTime > scheduleUntil) break;
        if (eventTime >= this.audioContext.currentTime) {
          this.scheduleChord(role, chord.pitches, Math.max(0.05, chord.duration), chord.velocity, eventTime);
        }
        chordIndex++;
      }
      this.nextEventIndex.set(role, chordIndex);
      if (chordIndex >= chords.length) this.loopIfEnded(chords.length);
    }
    scheduleSingleEvents(role, events, scheduleUntil) {
      let eventIndex = this.nextEventIndex.get(role) || 0;
      while (eventIndex < events.length) {
        const event = events[eventIndex];
        const eventTime = this.startTime + event.time;
        if (eventTime > scheduleUntil) break;
        if (eventTime >= this.audioContext.currentTime) {
          this.scheduleNote(role, event.pitch, Math.max(0.05, event.duration), event.velocity, eventTime);
        }
        eventIndex++;
      }
      this.nextEventIndex.set(role, eventIndex);
      if (eventIndex >= events.length) this.loopIfEnded(events.length);
    }
    loopIfEnded(length) {
      if (length <= 0) return;
      if (Array.from(this.nextEventIndex.values()).every((idx) => idx === 0 || idx >= length)) {
        for (const role of this.nextEventIndex.keys()) this.nextEventIndex.set(role, 0);
        this.startTime = this.audioContext.currentTime;
      }
    }
    scheduleNote(role, pitch, duration, velocity, when) {
      const layer = this.layers.get(role);
      if (!layer) return;
      if (this.model === "pre8bit") {
        if (role !== "bass" && role !== "melody") return;
      }
      if (this.activeVoiceCount >= this.maxVoices) return;
      const envelope = this.audioContext.createGain();
      if (this.model === "pre8bit") {
        const osc = this.audioContext.createOscillator();
        osc.frequency.value = this.midiToFrequency(pitch);
        osc.type = role === "bass" ? "triangle" : "square";
        osc.connect(envelope);
        osc.start(when);
        osc.stop(when + duration + 0.5);
      } else if (this.model === "snes") {
        const sample = this.getSnesSampleForRole(role);
        if (!sample || !sample.buffer) return;
        const src = this.audioContext.createBufferSource();
        src.buffer = sample.buffer;
        src.loop = sample.loop;
        if (sample.loop) {
          src.loopStart = sample.loopStart;
          src.loopEnd = sample.loopEnd;
        }
        const base = sample.baseMidi;
        const rate = Math.pow(2, (pitch - base) / 12);
        src.playbackRate.setValueAtTime(rate, when);
        src.detune.value = (Math.random() - 0.5) * 6;
        const pan = this.audioContext.createStereoPanner();
        pan.pan.value = sample.pan;
        src.connect(pan);
        pan.connect(envelope);
        src.start(when);
        src.stop(when + duration + 0.5);
      } else {
        const osc = this.audioContext.createOscillator();
        osc.frequency.value = this.midiToFrequency(pitch);
        if (role === "bass") osc.type = "square";
        else if (role === "drone") osc.type = "sawtooth";
        else if (role === "ostinato") osc.type = "triangle";
        else if (role === "melody") osc.type = "triangle";
        else osc.type = "sine";
        osc.connect(envelope);
        osc.start(when);
        osc.stop(when + duration + 0.5);
      }
      envelope.connect(layer.filterNode);
      const gainValue = velocity * 0.5;
      const attackBase = this.model === "pre8bit" ? 3e-3 : this.model === "snes" ? 8e-3 : 5e-3;
      const releaseBase = this.model === "pre8bit" ? 8e-3 : this.model === "snes" ? 0.18 : 0.01;
      const sustainLevel = this.model === "snes" ? 0.65 : 1;
      const attackTime = Math.max(attackBase, Math.min(0.06, duration * 0.1));
      const releaseTime = Math.max(releaseBase, Math.min(this.model === "snes" ? 0.28 : 0.12, duration * 0.3));
      const decayTime = this.model === "snes" ? Math.max(0.01, Math.min(0.12, duration * 0.15)) : 0.02;
      envelope.gain.setValueAtTime(0, when);
      envelope.gain.linearRampToValueAtTime(gainValue, when + attackTime);
      envelope.gain.linearRampToValueAtTime(gainValue * sustainLevel, when + attackTime + decayTime);
      envelope.gain.setValueAtTime(gainValue * sustainLevel, when + Math.max(attackTime + decayTime, duration - releaseTime));
      envelope.gain.exponentialRampToValueAtTime(1e-3, when + duration + releaseTime);
      this.activeVoiceCount++;
      setTimeout(() => {
        try {
          envelope.disconnect();
        } catch {
        }
        this.activeVoiceCount = Math.max(0, this.activeVoiceCount - 1);
      }, (duration + releaseTime + 0.1) * 1e3);
    }
    scheduleChord(role, pitches, duration, velocity, when) {
      const layer = this.layers.get(role);
      if (!layer) return;
      if (this.activeVoiceCount >= this.maxVoices) return;
      const chordPitches = this.model === "snes" ? pitches.slice(0, 4) : pitches.slice(0, 3);
      for (const pitch of chordPitches) {
        if (this.activeVoiceCount >= this.maxVoices) break;
        const envelope = this.audioContext.createGain();
        if (this.model === "snes") {
          const sample = this.getSnesSampleForRole(role);
          if (!sample || !sample.buffer) continue;
          const src = this.audioContext.createBufferSource();
          src.buffer = sample.buffer;
          src.loop = sample.loop;
          if (sample.loop) {
            src.loopStart = sample.loopStart;
            src.loopEnd = sample.loopEnd;
          }
          const base = sample.baseMidi;
          const rate = Math.pow(2, (pitch - base) / 12);
          src.playbackRate.setValueAtTime(rate, when);
          src.detune.value = (Math.random() - 0.5) * 6;
          const pan = this.audioContext.createStereoPanner();
          pan.pan.value = sample.pan;
          src.connect(pan);
          pan.connect(envelope);
          src.start(when);
          src.stop(when + duration + 0.5);
        } else {
          const osc = this.audioContext.createOscillator();
          osc.frequency.value = this.midiToFrequency(pitch);
          osc.type = role === "bass" ? "square" : role === "drone" ? "sawtooth" : "triangle";
          osc.connect(envelope);
          osc.start(when);
          osc.stop(when + duration + 0.5);
        }
        envelope.connect(layer.filterNode);
        const gainValue = velocity * 0.3 / Math.max(chordPitches.length * 0.5, 1);
        const attackBase = this.model === "snes" ? 0.01 : 5e-3;
        const releaseBase = this.model === "snes" ? 0.16 : 0.01;
        const attackTime = Math.max(attackBase, Math.min(0.06, duration * 0.1));
        const releaseTime = Math.max(releaseBase, Math.min(this.model === "snes" ? 0.24 : 0.12, duration * 0.3));
        const sustainLevel = this.model === "snes" ? 0.65 : 1;
        const decayTime = this.model === "snes" ? Math.max(0.01, Math.min(0.12, duration * 0.15)) : 0.02;
        envelope.gain.setValueAtTime(0, when);
        envelope.gain.linearRampToValueAtTime(gainValue, when + attackTime);
        envelope.gain.linearRampToValueAtTime(gainValue * sustainLevel, when + attackTime + decayTime);
        envelope.gain.setValueAtTime(gainValue * sustainLevel, when + Math.max(attackTime + decayTime, duration - releaseTime));
        envelope.gain.exponentialRampToValueAtTime(1e-3, when + duration + releaseTime);
        this.activeVoiceCount++;
        setTimeout(() => {
          try {
            envelope.disconnect();
          } catch {
          }
          this.activeVoiceCount = Math.max(0, this.activeVoiceCount - 1);
        }, (duration + releaseTime + 0.1) * 1e3);
      }
    }
    getSnesSampleForRole(role) {
      if (!this.snesBank) return null;
      switch (role) {
        case "bass":
          return this.snesBank.bass;
        case "melody":
          return this.snesBank.lead;
        case "drone":
          return this.snesBank.pad;
        case "ostinato":
          return this.snesBank.pluck;
        case "texture":
          return this.snesBank.pad;
        case "accents":
          return this.snesBank.noise;
        default:
          return this.snesBank.lead;
      }
    }
    createSnesSampleBank() {
      const sr = this.audioContext.sampleRate;
      const lead = this.makeHarmonicSample({ seconds: 0.7, sr, baseMidi: 69, harmonics: [1, 0.55, 0.28, 0.14], attack: 8e-3, decay: 0.12, sustain: 0.55, release: 0.22, loopStart: 0.1, loopEnd: 0.62 });
      const bass = this.makeHarmonicSample({ seconds: 0.8, sr, baseMidi: 45, harmonics: [1, 0.35, 0.12], attack: 0.01, decay: 0.14, sustain: 0.6, release: 0.28, loopStart: 0.12, loopEnd: 0.7 });
      const pad = this.makeHarmonicSample({ seconds: 1.2, sr, baseMidi: 60, harmonics: [1, 0.75, 0.45, 0.22, 0.12], attack: 0.04, decay: 0.3, sustain: 0.75, release: 0.45, loopStart: 0.2, loopEnd: 1.05 });
      const pluck = this.makeHarmonicSample({ seconds: 0.6, sr, baseMidi: 72, harmonics: [1, 0.4, 0.2], attack: 3e-3, decay: 0.18, sustain: 0, release: 0.12, loopStart: 0, loopEnd: 0 });
      const noise = this.makeNoiseHit({ seconds: 0.22, sr, baseMidi: 60 });
      return {
        lead: { ...lead, pan: 0.15 },
        bass: { ...bass, pan: -0.08 },
        pad: { ...pad, pan: -0.18 },
        pluck: { ...pluck, pan: 0.22 },
        noise: { ...noise, pan: 0 }
      };
    }
    makeHarmonicSample(args) {
      const length = Math.max(1, Math.floor(args.seconds * args.sr));
      const buf = this.audioContext.createBuffer(1, length, args.sr);
      const data = buf.getChannelData(0);
      const f0 = this.midiToFrequency(args.baseMidi);
      const twoPi = Math.PI * 2;
      for (let i = 0; i < length; i++) {
        const t = i / args.sr;
        let s = 0;
        for (let h = 0; h < args.harmonics.length; h++) {
          const amp = args.harmonics[h];
          const n = h + 1;
          s += amp * Math.sin(twoPi * f0 * n * t);
        }
        s = Math.tanh(s * 1.2);
        const env = this.adsrAt(t, args.attack, args.decay, args.sustain, args.release, args.seconds);
        data[i] = s * env * 0.9;
      }
      const loop = args.loopEnd > args.loopStart && args.loopEnd > 0;
      return {
        buffer: buf,
        baseMidi: args.baseMidi,
        loop,
        loopStart: loop ? args.loopStart : 0,
        loopEnd: loop ? args.loopEnd : 0,
        pan: 0
      };
    }
    makeNoiseHit(args) {
      const length = Math.max(1, Math.floor(args.seconds * args.sr));
      const buf = this.audioContext.createBuffer(1, length, args.sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        const t = i / args.sr;
        const n = Math.random() * 2 - 1;
        const env = Math.exp(-t * 18);
        data[i] = n * env * 0.8;
      }
      return { buffer: buf, baseMidi: args.baseMidi, loop: false, loopStart: 0, loopEnd: 0, pan: 0 };
    }
    adsrAt(t, a, d, s, r, total) {
      const endSustain = Math.max(0, total - r);
      if (t < 0) return 0;
      if (t < a) return a > 0 ? t / a : 1;
      if (t < a + d) {
        const u2 = (t - a) / Math.max(d, 1e-6);
        return 1 + (s - 1) * u2;
      }
      if (t < endSustain) return s;
      const u = (t - endSustain) / Math.max(r, 1e-6);
      return s * Math.max(0, 1 - u);
    }
    makeSoftClipCurve(amount) {
      const k = 1 + amount * 30;
      const n = 2048;
      const curve = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = i * 2 / (n - 1) - 1;
        curve[i] = Math.tanh(k * x) / Math.tanh(k);
      }
      return curve;
    }
    fadeOutAllLayers() {
      const when = this.audioContext.currentTime;
      for (const layer of this.layers.values()) {
        layer.gainNode.gain.linearRampToValueAtTime(0, when + this.fadeTime);
      }
      setTimeout(() => this.cleanupLayers(), this.fadeTime * 1e3 + 100);
    }
    cleanupLayers() {
      for (const layer of this.layers.values()) {
        for (const osc of layer.oscillators) {
          try {
            osc.stop();
            osc.disconnect();
          } catch {
          }
        }
        try {
          layer.gainNode.disconnect();
        } catch {
        }
        try {
          layer.filterNode.disconnect();
        } catch {
        }
      }
      this.layers.clear();
      this.roleAssignments.clear();
      this.nextEventIndex.clear();
    }
  };

  // src/core/RoleMapper.ts
  var RoleMapper = class {
    assignRoles(features, events) {
      const assignments = [];
      const trackEvents = this.groupEventsByTrack(events);
      const roleScores = /* @__PURE__ */ new Map();
      for (const [trackId, trackNotes] of trackEvents) {
        const trackFeatures = this.extractTrackFeatures(trackNotes);
        const scores = this.calculateRoleScores(trackFeatures, features);
        features.trackFeatures.set(trackId, trackFeatures);
        roleScores.set(trackId, scores);
      }
      const assignedRoles = this.allocateRoles(roleScores, trackEvents);
      for (const [trackId, role] of assignedRoles) {
        const trackNotes = trackEvents.get(trackId);
        const trackFeatures = features.trackFeatures.get(trackId);
        const chords = this.extractChords(trackNotes);
        const confidence = roleScores.get(trackId).get(role);
        assignments.push({
          role,
          sourceTrack: trackId,
          events: trackNotes,
          chords,
          confidence,
          features: trackFeatures
        });
      }
      console.log("Role assignments:", Array.from(assignedRoles.entries()));
      return this.mergeSameRole(assignments);
    }
    /**
     * Combine assignments that share a role (e.g. multiple `texture` tracks) into
     * one, so the synthesis layer for that role plays all of their notes instead
     * of only the last (the layer map is keyed by role, so duplicates used to
     * overwrite each other and silently drop tracks). Roles that are already
     * unique pass through unchanged, so the common case is unaffected.
     */
    mergeSameRole(assignments) {
      const byRole = /* @__PURE__ */ new Map();
      for (const a of assignments) {
        const existing = byRole.get(a.role);
        if (!existing) {
          byRole.set(a.role, { ...a, events: [...a.events], chords: [...a.chords] });
          continue;
        }
        existing.events = existing.events.concat(a.events).sort((x, y) => x.time - y.time);
        existing.chords = existing.chords.concat(a.chords).sort((x, y) => x.time - y.time);
        if (a.confidence > existing.confidence) {
          existing.confidence = a.confidence;
          existing.features = a.features;
          existing.sourceTrack = a.sourceTrack;
        }
      }
      return Array.from(byRole.values());
    }
    extractTrackFeatures(events) {
      if (events.length === 0) {
        return this.getDefaultTrackFeatures();
      }
      const pitches = events.map((e) => e.pitch).sort((a, b) => a - b);
      const medianPitch = pitches[Math.floor(pitches.length / 2)];
      const pitchRange = Math.max(...pitches) - Math.min(...pitches);
      const duration = Math.max(...events.map((e) => e.time + e.duration)) - Math.min(...events.map((e) => e.time));
      const noteDensity = events.length / Math.max(duration, 1);
      const polyphonyRatio = this.calculatePolyphony(events);
      const averageDuration = events.reduce((sum, e) => sum + e.duration, 0) / events.length;
      const repetitionScore = this.calculateRepetition(events);
      const isMonophonic = polyphonyRatio < 0.1;
      const hasPhraseContinuity = this.detectPhraseContinuity(events);
      let register;
      if (medianPitch < 48) register = "low";
      else if (medianPitch < 72) register = "mid";
      else register = "high";
      return {
        medianPitch,
        pitchRange,
        noteDensity,
        polyphonyRatio,
        averageDuration,
        repetitionScore,
        isMonophonic,
        hasPhraseContinuity,
        register
      };
    }
    calculateRoleScores(features, _globalFeatures) {
      const scores = /* @__PURE__ */ new Map();
      let bassScore = 0;
      if (features.register === "low") bassScore += 0.6;
      if (features.isMonophonic) bassScore += 0.2;
      if (features.averageDuration < 1) bassScore += 0.2;
      if (features.repetitionScore > 0.3) bassScore += 0.1;
      scores.set("bass", Math.min(bassScore, 1));
      let melodyScore = 0;
      if (features.isMonophonic) melodyScore += 0.4;
      if (features.hasPhraseContinuity) melodyScore += 0.3;
      if (features.register === "mid" || features.register === "high") melodyScore += 0.2;
      if (features.pitchRange > 12) melodyScore += 0.1;
      scores.set("melody", Math.min(melodyScore, 1));
      let droneScore = 0;
      if (features.averageDuration > 2) droneScore += 0.5;
      if (features.polyphonyRatio > 0.3) droneScore += 0.2;
      if (features.noteDensity < 2) droneScore += 0.2;
      if (features.repetitionScore < 0.2) droneScore += 0.1;
      scores.set("drone", Math.min(droneScore, 1));
      let ostinatoScore = 0;
      if (features.repetitionScore > 0.5) ostinatoScore += 0.4;
      if (features.averageDuration < 0.8) ostinatoScore += 0.2;
      if (features.noteDensity > 3) ostinatoScore += 0.2;
      if (features.pitchRange < 12) ostinatoScore += 0.1;
      scores.set("ostinato", Math.min(ostinatoScore, 1));
      let textureScore = 0;
      if (features.polyphonyRatio > 0.2) textureScore += 0.3;
      if (features.register === "mid") textureScore += 0.2;
      if (features.noteDensity > 1 && features.noteDensity < 4) textureScore += 0.2;
      if (features.averageDuration > 0.5 && features.averageDuration < 3) textureScore += 0.1;
      if (features.repetitionScore < 0.4) textureScore += 0.1;
      scores.set("texture", Math.min(textureScore, 1));
      let accentsScore = 0;
      if (features.noteDensity < 1) accentsScore += 0.3;
      if (features.averageDuration < 0.5) accentsScore += 0.3;
      if (features.register === "high") accentsScore += 0.2;
      scores.set("accents", Math.min(accentsScore, 1));
      return scores;
    }
    allocateRoles(roleScores, _trackEvents) {
      const assignments = /* @__PURE__ */ new Map();
      const assignedRoles = /* @__PURE__ */ new Set();
      const trackRolePrefs = Array.from(roleScores.entries()).map(([trackId, scores]) => {
        const bestRole = Array.from(scores.entries()).reduce((a, b) => a[1] > b[1] ? a : b);
        return { trackId, role: bestRole[0], score: bestRole[1] };
      }).sort((a, b) => b.score - a.score);
      for (const { trackId, role, score } of trackRolePrefs) {
        if (score < 0.3) continue;
        if (!assignedRoles.has(role) || role === "texture" || role === "ostinato") {
          assignments.set(trackId, role);
          assignedRoles.add(role);
        } else {
          const scores = roleScores.get(trackId);
          const alternatives = Array.from(scores.entries()).filter(([r]) => !assignedRoles.has(r) || r === "texture").sort((a, b) => b[1] - a[1]);
          if (alternatives.length > 0 && alternatives[0][1] > 0.2) {
            assignments.set(trackId, alternatives[0][0]);
            assignedRoles.add(alternatives[0][0]);
          } else {
            assignments.set(trackId, "texture");
          }
        }
      }
      if (!Array.from(assignments.values()).includes("melody")) {
        let bestTrack = -1;
        let bestMelodyScore = 0;
        for (const [trackId, scores] of roleScores) {
          const melodyScore = scores.get("melody") ?? 0;
          if (melodyScore > bestMelodyScore) {
            bestMelodyScore = melodyScore;
            bestTrack = trackId;
          }
        }
        const MELODY_THRESHOLD = 0.3;
        if (bestTrack !== -1 && bestMelodyScore >= MELODY_THRESHOLD) {
          assignments.set(bestTrack, "melody");
        }
      }
      return assignments;
    }
    extractChords(events) {
      const chords = [];
      const timeGrouping = 0.05;
      const timeGroups = /* @__PURE__ */ new Map();
      for (const event of events) {
        const timeKey = Math.round(event.time / timeGrouping) * timeGrouping;
        if (!timeGroups.has(timeKey)) {
          timeGroups.set(timeKey, []);
        }
        timeGroups.get(timeKey).push(event);
      }
      for (const [time, groupEvents] of timeGroups) {
        if (groupEvents.length > 1) {
          groupEvents.sort((a, b) => a.pitch - b.pitch);
          const avgDuration = groupEvents.reduce((sum, e) => sum + e.duration, 0) / groupEvents.length;
          const avgVelocity = groupEvents.reduce((sum, e) => sum + e.velocity, 0) / groupEvents.length;
          chords.push({
            time,
            duration: avgDuration,
            pitches: groupEvents.map((e) => e.pitch),
            velocity: avgVelocity,
            track: groupEvents[0].track
          });
        }
      }
      return chords.sort((a, b) => a.time - b.time);
    }
    calculatePolyphony(events) {
      let simultaneousCount = 0;
      let totalChecks = 0;
      for (let i = 0; i < events.length; i++) {
        const event = events[i];
        let concurrent = 0;
        for (let j = 0; j < events.length; j++) {
          if (i === j) continue;
          const other = events[j];
          if (other.time < event.time + event.duration && other.time + other.duration > event.time) {
            concurrent++;
          }
        }
        simultaneousCount += concurrent;
        totalChecks++;
      }
      return totalChecks > 0 ? simultaneousCount / totalChecks : 0;
    }
    calculateRepetition(events) {
      if (events.length < 4) return 0;
      let repetitions = 0;
      const windowSize = 4;
      for (let i = 0; i <= events.length - windowSize * 2; i++) {
        const pattern1 = events.slice(i, i + windowSize).map((e) => e.pitch);
        for (let j = i + windowSize; j <= events.length - windowSize; j++) {
          const pattern2 = events.slice(j, j + windowSize).map((e) => e.pitch);
          if (this.arraysEqual(pattern1, pattern2)) {
            repetitions++;
            break;
          }
        }
      }
      return repetitions / Math.max(events.length - windowSize, 1);
    }
    detectPhraseContinuity(events) {
      if (events.length < 8) return false;
      let stepwiseMotion = 0;
      for (let i = 1; i < events.length; i++) {
        const interval = Math.abs(events[i].pitch - events[i - 1].pitch);
        if (interval >= 1 && interval <= 4) {
          stepwiseMotion++;
        }
      }
      return stepwiseMotion / (events.length - 1) > 0.4;
    }
    arraysEqual(a, b) {
      return a.length === b.length && a.every((v, i) => v === b[i]);
    }
    groupEventsByTrack(events) {
      const tracks = /* @__PURE__ */ new Map();
      for (const event of events) {
        if (!tracks.has(event.track)) {
          tracks.set(event.track, []);
        }
        tracks.get(event.track).push(event);
      }
      return tracks;
    }
    getDefaultTrackFeatures() {
      return {
        medianPitch: 60,
        pitchRange: 12,
        noteDensity: 2,
        polyphonyRatio: 0,
        averageDuration: 0.5,
        repetitionScore: 0.2,
        isMonophonic: true,
        hasPhraseContinuity: false,
        register: "mid"
      };
    }
  };

  // src/midi/MIDIProcessor.ts
  var MIDIProcessor = class {
    extractFeatures(events) {
      if (events.length === 0) {
        return this.getDefaultFeatures();
      }
      const tempo = this.estimateTempo(events);
      const totalDuration = Math.max(...events.map((e) => e.time + e.duration));
      const noteDensity = this.calculateDensity(events, totalDuration);
      const registerDistribution = this.analyzeRegisterDistribution(events);
      return {
        tempo,
        totalDuration,
        noteDensity,
        registerDistribution,
        trackRoles: /* @__PURE__ */ new Map(),
        trackFeatures: /* @__PURE__ */ new Map()
      };
    }
    estimateTempo(events) {
      const onsets = events.map((e) => e.time).sort((a, b) => a - b);
      const intervals = [];
      for (let i = 1; i < Math.min(onsets.length, 20); i++) {
        intervals.push(onsets[i] - onsets[i - 1]);
      }
      if (intervals.length === 0) return 120;
      intervals.sort((a, b) => a - b);
      const medianInterval = intervals[Math.floor(intervals.length / 2)];
      return 60 / Math.max(medianInterval, 0.1);
    }
    calculateDensity(events, duration) {
      const windows = Math.ceil(duration / 4);
      const density = new Array(windows).fill(0);
      for (const event of events) {
        const windowIndex = Math.floor(event.time / 4);
        if (windowIndex < windows) {
          density[windowIndex]++;
        }
      }
      return density;
    }
    analyzeRegisterDistribution(events) {
      let low = 0, mid = 0, high = 0;
      for (const event of events) {
        if (event.pitch < 48) low++;
        else if (event.pitch < 72) mid++;
        else high++;
      }
      const total = events.length;
      return {
        low: low / total,
        mid: mid / total,
        high: high / total
      };
    }
    getDefaultFeatures() {
      return {
        tempo: 120,
        totalDuration: 30,
        noteDensity: [4, 4, 4, 4, 4, 4, 4, 4],
        registerDistribution: { low: 0.3, mid: 0.5, high: 0.2 },
        trackRoles: /* @__PURE__ */ new Map(),
        trackFeatures: /* @__PURE__ */ new Map()
      };
    }
  };
  return __toCommonJS(entry_exports);
})();
