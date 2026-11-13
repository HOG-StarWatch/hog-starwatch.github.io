/* motif - minimal static front-end.
   No dependencies, no external assets, no build step.
   Search hits the BitMidi JSON API directly; everything else is local. */
(function () {
  'use strict';

  var BITMIDI = 'https://bitmidi.com';
  var MAX_UPLOAD = 10 * 1024 * 1024;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function message(err) {
    return err && err.message ? err.message : String(err);
  }

  /* ------------------------------------------------------------------ *
   * Standard MIDI File parser
   * ------------------------------------------------------------------ */

  function chunkId(view, offset) {
    return String.fromCharCode(
      view.getUint8(offset), view.getUint8(offset + 1),
      view.getUint8(offset + 2), view.getUint8(offset + 3)
    );
  }

  function parseMidi(arrayBuffer) {
    var view = new DataView(arrayBuffer);
    if (view.byteLength < 14 || chunkId(view, 0) !== 'MThd') throw new Error('不是 MIDI 文件');

    var headerLength = view.getUint32(4);
    var trackCount = view.getUint16(10);
    var division = view.getUint16(12);
    var smpte = (division & 0x8000) !== 0;
    var ticksPerQuarter = smpte ? 0 : division;
    var ticksPerSecond = smpte ? (256 - (division >> 8)) * (division & 0xff) : 0;
    if (!ticksPerQuarter && !ticksPerSecond) throw new Error('不支持的 MIDI 时间基准');

    var pos = 8 + headerLength;
    var rawTracks = [];
    var tempoEvents = [];

    for (var t = 0; t < trackCount && pos + 8 <= view.byteLength; t++) {
      if (chunkId(view, pos) !== 'MTrk') break;
      var length = view.getUint32(pos + 4);
      var end = pos + 8 + length;
      if (end > view.byteLength) break;

      var cursor = pos + 8;
      var absTick = 0;
      var running = 0;
      var trackName = '';
      var notes = [];
      var open = {};

      while (cursor < end) {
        var delta = 0;
        var byte;
        do {
          byte = view.getUint8(cursor++);
          delta = (delta << 7) | (byte & 0x7f);
        } while (byte & 0x80);
        absTick += delta;

        var status = view.getUint8(cursor++);
        if (status < 0x80) { cursor--; status = running; } else { running = status; }

        if (status === 0xff) {
          var metaType = view.getUint8(cursor++);
          var metaLen = 0;
          do {
            byte = view.getUint8(cursor++);
            metaLen = (metaLen << 7) | (byte & 0x7f);
          } while (byte & 0x80);

          if (metaType === 0x51 && metaLen >= 3) {
            tempoEvents.push({
              tick: absTick,
              us: (view.getUint8(cursor) << 16) | (view.getUint8(cursor + 1) << 8) | view.getUint8(cursor + 2)
            });
          } else if (metaType === 0x03) {
            for (var n = 0; n < metaLen; n++) trackName += String.fromCharCode(view.getUint8(cursor + n));
            trackName = trackName.trim();
          } else if (metaType === 0x2f) {
            cursor += metaLen;
            break;
          }
          cursor += metaLen;
          continue;
        }

        if (status === 0xf0 || status === 0xf7) {
          var sysLen = 0;
          do {
            byte = view.getUint8(cursor++);
            sysLen = (sysLen << 7) | (byte & 0x7f);
          } while (byte & 0x80);
          cursor += sysLen;
          continue;
        }

        var type = status & 0xf0;
        var channel = status & 0x0f;
        if (type === 0x80 || type === 0x90) {
          var pitch = view.getUint8(cursor++);
          var velocity = view.getUint8(cursor++);
          var key = channel + ':' + pitch;
          if (type === 0x90 && velocity > 0) {
            // A repeated note-on for a still-sounding pitch implies a note-off.
            if (open[key]) {
              notes.push({
                tick: open[key].tick,
                ticks: Math.max(1, absTick - open[key].tick),
                pitch: pitch,
                velocity: open[key].velocity,
                channel: channel
              });
            }
            open[key] = { tick: absTick, velocity: velocity / 127 };
          } else if (open[key]) {
            var started = open[key];
            delete open[key];
            notes.push({
              tick: started.tick,
              ticks: Math.max(1, absTick - started.tick),
              pitch: pitch,
              velocity: started.velocity,
              channel: channel
            });
          }
        } else if (type === 0xc0 || type === 0xd0) {
          cursor += 1;
        } else {
          cursor += 2;
        }
      }

      for (var hanging in open) {
        var parts = hanging.split(':');
        notes.push({
          tick: open[hanging].tick,
          ticks: 1,
          pitch: Number(parts[1]),
          velocity: open[hanging].velocity,
          channel: Number(parts[0])
        });
      }

      rawTracks.push({ name: trackName, notes: notes });
      pos = end;
    }

    function ticksToSeconds(ticks, us) {
      if (ticksPerSecond) return ticks / ticksPerSecond;
      return (ticks * us) / 1000000 / ticksPerQuarter;
    }

    var tempos = [{ tick: 0, us: 500000 }];
    for (var e = 0; e < tempoEvents.length; e++) {
      if (tempoEvents[e].tick <= 0) { tempos[0].us = tempoEvents[e].us; continue; }
      tempos.push({ tick: tempoEvents[e].tick, us: tempoEvents[e].us });
    }
    tempos.sort(function (a, b) { return a.tick - b.tick; });

    var marks = [];
    var elapsed = 0;
    for (var m = 0; m < tempos.length; m++) {
      if (m > 0) {
        var prev = tempos[m - 1];
        if (tempos[m].tick === prev.tick) { marks[marks.length - 1].us = tempos[m].us; continue; }
        elapsed += ticksToSeconds(tempos[m].tick - prev.tick, prev.us);
      }
      marks.push({ tick: tempos[m].tick, time: elapsed, us: tempos[m].us });
    }

    function tickToTime(tick) {
      var index = marks.length - 1;
      while (index > 0 && marks[index].tick > tick) index--;
      return marks[index].time + ticksToSeconds(tick - marks[index].tick, marks[index].us);
    }

    var tracks = [];
    var noteCount = 0;
    var first = Infinity;
    var last = 0;

    for (var ti = 0; ti < rawTracks.length; ti++) {
      var raw = rawTracks[ti];
      var list = [];
      for (var r = 0; r < raw.notes.length; r++) {
        var rawNote = raw.notes[r];
        var time = tickToTime(rawNote.tick);
        var duration = Math.max(0.02, tickToTime(rawNote.tick + rawNote.ticks) - time);
        list.push({
          time: time,
          duration: duration,
          pitch: rawNote.pitch,
          velocity: rawNote.velocity,
          track: ti,
          channel: rawNote.channel
        });
      }
      if (!list.length) continue;
      list.sort(function (a, b) { return a.time - b.time; });
      tracks.push({ index: ti, name: raw.name || '音轨 ' + (ti + 1), notes: list });
      noteCount += list.length;
      for (var p = 0; p < list.length; p++) {
        first = Math.min(first, list[p].time);
        last = Math.max(last, list[p].time + list[p].duration);
      }
    }

    if (!isFinite(first)) { first = 0; last = 0; }
    for (var x = 0; x < tracks.length; x++) {
      for (var y = 0; y < tracks[x].notes.length; y++) tracks[x].notes[y].time -= first;
    }

    return {
      tracks: tracks,
      noteCount: noteCount,
      duration: Math.max(0, last - first),
      tempo: Math.round(60000000 / marks[0].us)
    };
  }

  /* ------------------------------------------------------------------ *
   * Role analysis, motif transform and the two synthesis backends
   * ------------------------------------------------------------------ */

  var ROLE_LABELS = {
    bass: '低音', melody: '旋律', drone: '长音',
    ostinato: '固定音型', texture: '织体', accents: '重音'
  };

  var ENGINES = (typeof MotifEngines !== 'undefined') ? MotifEngines : null;

  function requireEngines() {
    if (!ENGINES) throw new Error('引擎模块 engines.js 未加载');
    return ENGINES;
  }

  // Real role analysis ported from the source project: MIDI features in,
  // competitive role assignment (with chord extraction) out.
  function assignRoles(events) {
    var engines = requireEngines();
    var features = new engines.MIDIProcessor().extractFeatures(events);
    var assignments = new engines.RoleMapper().assignRoles(features, events);
    return splitWideTrack(assignments);
  }

  // A single wide-range track (typical of format-0 MIDI) otherwise collapses to
  // one role; split it by pitch so the arrangement still gets a bass and a lead.
  function splitWideTrack(assignments) {
    if (assignments.length !== 1) return assignments;
    var source = assignments[0];
    if (source.events.length < 24) return assignments;

    var pitches = [];
    for (var i = 0; i < source.events.length; i++) pitches.push(source.events[i].pitch);
    pitches.sort(function (a, b) { return a - b; });
    if (pitches[pitches.length - 1] - pitches[0] <= 24) return assignments;

    var cut = pitches[Math.floor(pitches.length * 0.35)];
    var low = [];
    var high = [];
    for (var j = 0; j < source.events.length; j++) {
      if (source.events[j].pitch < cut) low.push(source.events[j]);
      else high.push(source.events[j]);
    }
    if (low.length < 5 || high.length < 5) return assignments;

    return [
      { role: 'bass', sourceTrack: source.sourceTrack, confidence: source.confidence, features: source.features, events: low, chords: extractChords(low) },
      { role: 'melody', sourceTrack: source.sourceTrack, confidence: source.confidence, features: source.features, events: high, chords: extractChords(high) }
    ];
  }

  // Group near-simultaneous notes into chords (50ms window, as RoleMapper does).
  function extractChords(events) {
    var groups = {};
    for (var i = 0; i < events.length; i++) {
      var key = Math.round(events[i].time / 0.05);
      if (!groups[key]) groups[key] = [];
      groups[key].push(events[i]);
    }
    var chords = [];
    for (var k in groups) {
      var group = groups[k];
      if (group.length < 2) continue;
      group.sort(function (a, b) { return a.pitch - b.pitch; });
      var duration = 0;
      var velocity = 0;
      var pitches = [];
      for (var j = 0; j < group.length; j++) {
        duration += group[j].duration;
        velocity += group[j].velocity;
        pitches.push(group[j].pitch);
      }
      chords.push({
        time: group[0].time,
        duration: duration / group.length,
        pitches: pitches,
        velocity: velocity / group.length,
        track: group[0].track
      });
    }
    return chords.sort(function (a, b) { return a.time - b.time; });
  }

  function copyNote(note) {
    return {
      time: note.time,
      duration: note.duration,
      pitch: note.pitch,
      velocity: note.velocity,
      track: note.track,
      channel: note.channel
    };
  }

  // Engines mutate the decks they are handed; always give them a copy.
  function cloneDeck(assignments) {
    var out = [];
    for (var i = 0; i < assignments.length; i++) {
      var a = assignments[i];
      out.push({
        role: a.role,
        sourceTrack: a.sourceTrack,
        confidence: a.confidence,
        features: a.features,
        events: a.events.map(copyNote),
        chords: (a.chords || []).map(function (c) {
          return {
            time: c.time,
            duration: c.duration,
            pitches: c.pitches.slice(),
            velocity: c.velocity,
            track: c.track
          };
        })
      });
    }
    return out;
  }

  function flatten(assignments) {
    var all = [];
    for (var i = 0; i < assignments.length; i++) {
      for (var j = 0; j < assignments[i].events.length; j++) all.push(assignments[i].events[j]);
    }
    return all.sort(function (a, b) { return a.time - b.time; });
  }

  function deckDuration(assignments) {
    var duration = 0;
    for (var i = 0; i < assignments.length; i++) {
      var events = assignments[i].events;
      for (var j = 0; j < events.length; j++) {
        duration = Math.max(duration, events[j].time + events[j].duration);
      }
    }
    return duration;
  }

  function describeLayers(assignments) {
    var parts = [];
    for (var i = 0; i < assignments.length; i++) {
      var a = assignments[i];
      parts.push((ROLE_LABELS[a.role] || a.role) + ' ' + a.events.length);
    }
    return parts.join('  ·  ');
  }

  /* Deterministic "same tune, different arrangement" transform. */
  function makeMotif(assignments) {
    var melody = null;
    var out = [];

    for (var i = 0; i < assignments.length; i++) {
      if (assignments[i].role === 'melody') { melody = assignments[i]; break; }
    }

    for (var a = 0; a < assignments.length; a++) {
      var source = assignments[a];
      var events = [];

      for (var e = 0; e < source.events.length; e++) {
        var note = source.events[e];
        var moved;

        if (source.role === 'bass') {
          var bass = Math.max(24, note.pitch - 12);
          events.push({ time: note.time, duration: Math.min(note.duration, 0.18), pitch: bass, velocity: Math.min(1, note.velocity * 1.1), track: note.track, channel: note.channel });
          if (note.duration > 0.35) {
            events.push({ time: note.time + note.duration / 2, duration: Math.min(note.duration / 2, 0.18), pitch: bass, velocity: note.velocity * 0.7, track: note.track, channel: note.channel });
          }
        } else if (source.role === 'melody') {
          var phrase = Math.floor(e / 8) % 4;
          var shift = phrase === 1 ? 5 : (phrase === 3 ? -3 : 0);
          moved = copyNote(note);
          moved.pitch = clamp(note.pitch + shift, 36, 100);
          events.push(moved);
        } else if (source.role === 'drone') {
          moved = copyNote(note);
          moved.duration = Math.max(note.duration, 0.6);
          events.push(moved);
        } else if (source.role === 'ostinato') {
          moved = copyNote(note);
          moved.duration = Math.min(note.duration, 0.16);
          events.push(moved);
        } else if (source.role === 'texture') {
          moved = copyNote(note);
          moved.duration = Math.min(note.duration, 0.14);
          moved.velocity = note.velocity * 0.9;
          events.push(moved);
        } else {
          moved = copyNote(note);
          moved.duration = Math.min(note.duration, 0.12);
          events.push(moved);
        }
      }

      out.push({
        role: source.role,
        sourceTrack: source.sourceTrack,
        confidence: source.confidence,
        features: source.features,
        events: events,
        chords: extractChords(events)
      });
    }

    // Arpeggio derived from the lead, folded into the ostinato layer so it stays
    // inside the engine's fixed role set.
    if (melody) {
      var arp = [];
      var steps = [12, 7, 12, 4];
      for (var m = 0; m < melody.events.length && arp.length < 900; m++) {
        var lead = melody.events[m];
        if (lead.duration < 0.45) continue;
        var count = Math.min(4, Math.floor(lead.duration / 0.125));
        for (var q = 0; q < count; q++) {
          arp.push({
            time: lead.time + q * 0.125,
            duration: 0.11,
            pitch: clamp(lead.pitch + steps[q % 4], 24, 108),
            velocity: 0.5,
            track: lead.track,
            channel: lead.channel
          });
        }
      }
      if (arp.length) {
        var target = null;
        for (var s = 0; s < out.length; s++) if (out[s].role === 'ostinato') target = out[s];
        if (!target) {
          target = { role: 'ostinato', sourceTrack: -1, confidence: 0.5, features: null, events: [], chords: [] };
          out.push(target);
        }
        target.events = target.events.concat(arp).sort(function (a, b) { return a.time - b.time; });
        target.chords = extractChords(target.events);
      }
    }

    return out;
  }

  /* ------------------------------------------------------------------ *
   * Tone backends
   * ------------------------------------------------------------------ */

  var TONES = {
    pre8bit: { label: 'Pre-8Bit', kind: 'lab', model: 'pre8bit' },
    nes_gb: { label: 'NES/GB', kind: 'lab', model: 'nes_gb' },
    snes: { label: 'SNES', kind: 'lab', model: 'snes' },
    gameboy: { label: 'Game Boy', kind: 'gb' }
  };

  // Output trim per tone, calibrated against live playback (1s-block p75) of a
  // real 6:31 BitMidi file tapped straight off each tone's output node. Before it,
  // the SNES soft-clip stage (tanh(k*x)/tanh(k), k=23.5) added ~27 dB of gain and
  // made that tone roughly 17 dB louder than the rest. These land all four within
  // well under a dB of each other; the value is re-derived from measurement rather
  // than guessed, so re-measure if an engine changes.
  var TONE_GAIN = { pre8bit: 0.65, nes_gb: 0.965, snes: 0.145, gameboy: 1.46 };

  function toneGain(id) {
    var gain = TONE_GAIN[id];
    return typeof gain === 'number' && gain > 0 ? gain : 1;
  }

  // Re-routes a node that already points at the destination through a trim gain.
  function attachTrim(ctx, node, gain) {
    if (!node || gain === 1 || typeof node.disconnect !== 'function') return null;
    // Nodes from another AudioContext cannot be connected: cross-context connect
    // throws InvalidAccessError, which would leave the node orphaned and silent.
    var target = (node.context && node.context !== ctx) ? node.context : ctx;
    var trim = target.createGain();
    trim.gain.value = gain;
    trim.connect(target.destination);
    try {
      node.disconnect();
    } catch (err) {
      return null;
    }
    try {
      node.connect(trim);
    } catch (err) {
      // Never leave the graph without an output path.
      try { node.connect(target.destination); } catch (err2) { /* ignore */ }
      return null;
    }
    return trim;
  }

  // Wraps the source project's TestModelSynthesisEngine (pre8bit / nes_gb / snes).
  function LabTone(ctx, model) {
    this.ctx = ctx;
    this.model = model;
    this.engine = new (requireEngines().TestModelSynthesisEngine)(ctx, model);
    this.engine.maxVoices = Number.MAX_SAFE_INTEGER;
    this.engine.loopIfEnded = function () {};
    this.trim = attachTrim(ctx, this.engine.postGain, toneGain(model));
    this.assignments = [];
    this.duration = 0;
    this.offset = 0;
    this.startedAt = 0;
    this.playing = false;
    this.timer = null;
    this.onTick = null;
    this.filter = null;
  }

  LabTone.prototype.setFilter = function (fn) { this.filter = fn; };

  // Muted roles are dropped from scheduling (and from exports) but stay in the
  // visualisation so you can see what you turned off.
  LabTone.prototype.audibleDeck = function () {
    if (!this.filter) return this.assignments;
    var self = this;
    return this.assignments.filter(function (a) { return self.filter(a.role); });
  };

  LabTone.prototype.load = function (assignments) {
    this.pause();
    this.assignments = assignments;
    this.offset = 0;
    this.duration = deckDuration(assignments);
  };

  LabTone.prototype.position = function () {
    if (!this.playing) return this.offset;
    return clamp(this.ctx.currentTime - this.startedAt, 0, this.duration);
  };

  LabTone.prototype.play = function (from) {
    if (!this.assignments.length || !this.duration || this.playing) return;
    if (typeof from === 'number') this.offset = clamp(from, 0, this.duration);

    var deck = cloneDeck(this.audibleDeck());
    this.engine.setupLayers(deck);

    var startAt = this.ctx.currentTime - this.offset;
    this.engine.start();
    // start() resets the song clock and the per-role cursors; re-seek them.
    this.engine.startTime = startAt;
    for (var i = 0; i < deck.length; i++) {
      var assignment = deck[i];
      var index = 0;
      while (index < assignment.events.length && assignment.events[index].time < this.offset) index++;
      this.engine.nextEventIndex.set(assignment.role, index);
    }

    this.startedAt = startAt;
    this.playing = true;

    var self = this;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = window.setInterval(function () { self.tick(); }, 80);
  };

  LabTone.prototype.tick = function () {
    if (!this.playing) return;
    if (this.onTick) this.onTick(this.position(), this.duration);
    if (this.position() >= this.duration - 0.03) this.stop();
  };

  // Stop the engine's scheduler and fade silently. Deliberately does not call
  // engine.stop(): that schedules a delayed cleanup() which would tear down the
  // layers we recreate on the next play.
  LabTone.prototype.pause = function () {
    if (!this.playing) return;
    this.offset = this.position();
    this.playing = false;
    if (this.timer !== null) { window.clearInterval(this.timer); this.timer = null; }
    this.engine.isPlaying = false;
    if (this.engine.schedulerIntervalId) {
      window.clearInterval(this.engine.schedulerIntervalId);
      this.engine.schedulerIntervalId = null;
    }
    var when = this.ctx.currentTime;
    this.engine.layers.forEach(function (layer) {
      try {
        layer.gainNode.gain.cancelScheduledValues(when);
        layer.gainNode.gain.setValueAtTime(layer.gainNode.gain.value, when);
        layer.gainNode.gain.linearRampToValueAtTime(0, when + 0.04);
      } catch (err) { /* layer already gone */ }
    });
  };

  LabTone.prototype.stop = function () {
    this.pause();
    this.offset = 0;
  };

  LabTone.prototype.seek = function (seconds) {
    var target = clamp(seconds, 0, this.duration);
    var wasPlaying = this.playing;
    this.pause();
    this.offset = target;
    if (wasPlaying) this.play();
  };

  LabTone.prototype.setVolume = function (v) {
    if (this.trim) this.trim.gain.value = toneGain(this.model) * v;
    else this.engine.setVolume(v);
  };

  LabTone.prototype.renderWav = function (sampleRate) {
    return renderLabWav(this.audibleDeck(), this.model, sampleRate);
  };

  LabTone.prototype.getNotes = function () {
    var self = this;
    var notes = [];
    for (var i = 0; i < this.assignments.length; i++) {
      var a = this.assignments[i];
      var muted = this.filter ? !this.filter(a.role) : false;
      for (var j = 0; j < a.events.length; j++) {
        notes.push({
          time: a.events[j].time,
          duration: a.events[j].duration,
          pitch: a.events[j].pitch,
          role: a.role,
          muted: muted
        });
      }
    }
    return notes;
  };

  // Wraps the source project's v2 Game Boy APU player.
  function GameBoyTone(ctx) {
    this.ctx = ctx;
    this.player = new (requireEngines().GameBoyPlayer)({ masterVolume: 0.7 });
    // The engine builds its own AudioContext when none is supplied, which would
    // leave this tone playing on a second, separately-unlocked graph. Rebuild the
    // APU on the shared context instead and drop the stray one.
    var engines = requireEngines();
    if (engines.GameBoyAPU) {
      var stale = this.player.getAPU ? this.player.getAPU() : null;
      try {
        this.player.apu = new engines.GameBoyAPU(ctx, { masterVolume: 0.7 });
      } catch (err) { /* fall back to the engine's own APU */ }
      var live = this.player.getAPU ? this.player.getAPU() : null;
      if (stale && stale !== live && stale.getAudioContext) {
        try { stale.getAudioContext().close(); } catch (err2) { /* ignore */ }
      }
    }
    var apu = this.player.getAPU ? this.player.getAPU() : null;
    this.trim = attachTrim(ctx, apu ? apu.limiter : null, toneGain('gameboy'));
    this.duration = 0;
    this.offset = 0;
    this.startedAt = 0;
    this.playing = false;
    this.timer = null;
    this.onTick = null;
    this.hasContent = false;
    this.filter = null;
    this.allNotes = [];
  }

  GameBoyTone.prototype.setFilter = function (fn) {
    this.filter = fn;
    this.applyFilter();
  };

  // The engine owns channel assignment, so muting happens by shortening the
  // note list it schedules; the untouched list keeps the roll complete.
  GameBoyTone.prototype.applyFilter = function () {
    if (!this.allNotes.length) return;
    var self = this;
    this.player.loadedNotes = this.filter
      ? this.allNotes.filter(function (n) { return self.filter(n.channel); })
      : this.allNotes.slice();
  };

  GameBoyTone.prototype.load = function (midiBuffer) {
    this.player.stop();
    var info = this.player.prepareMIDI(midiBuffer);
    this.allNotes = this.player.loadedNotes ? this.player.loadedNotes.slice() : [];
    this.applyFilter();
    this.duration = info.duration;
    this.offset = 0;
    this.hasContent = true;
    return info;
  };

  GameBoyTone.prototype.position = function () {
    if (!this.playing) return this.offset;
    return clamp(this.ctx.currentTime - this.startedAt, 0, this.duration);
  };

  GameBoyTone.prototype.play = function (from) {
    if (!this.hasContent || !this.duration || this.playing) return;
    if (typeof from === 'number') this.offset = clamp(from, 0, this.duration);
    if (this.player.resume) {
      try { this.player.resume(); } catch (err) { /* resume() is best-effort */ }
    }
    this.player.playFrom(this.offset);
    this.startedAt = this.ctx.currentTime - this.offset;
    this.playing = true;
    var self = this;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = window.setInterval(function () { self.tick(); }, 80);
  };

  GameBoyTone.prototype.tick = function () {
    if (!this.playing) return;
    if (this.onTick) this.onTick(this.position(), this.duration);
    if (this.position() >= this.duration - 0.03) this.stop();
  };

  GameBoyTone.prototype.pause = function () {
    if (!this.playing) return;
    this.offset = this.position();
    this.playing = false;
    if (this.timer !== null) { window.clearInterval(this.timer); this.timer = null; }
    this.player.stop();
  };

  GameBoyTone.prototype.stop = function () {
    if (this.playing) this.pause();
    this.offset = 0;
    this.player.stop();
  };

  GameBoyTone.prototype.seek = function (seconds) {
    var target = clamp(seconds, 0, this.duration);
    var wasPlaying = this.playing;
    this.pause();
    this.offset = target;
    if (wasPlaying) this.play();
  };

  GameBoyTone.prototype.setVolume = function (v) {
    if (this.trim) this.trim.gain.value = toneGain('gameboy') * v;
    else this.player.setVolume(v);
  };

  // The engine's renderToBuffer defaults to a 30s clip, but a full song only
  // takes a few seconds to render (it internally caps the note count), so ask it
  // for the whole thing to match what preview plays.
  // The v2 engine's own channel mapping — pulse / wave / noise per note.
  GameBoyTone.prototype.getNotes = function () {
    var self = this;
    var notes = [];
    for (var i = 0; i < this.allNotes.length; i++) {
      var n = this.allNotes[i];
      notes.push({
        time: n.startTime,
        duration: n.duration,
        pitch: n.midiNote,
        role: n.channel,
        muted: this.filter ? !this.filter(n.channel) : false
      });
    }
    return notes;
  };

  GameBoyTone.prototype.renderWav = function (sampleRate) {
    var seconds = Math.max(1, this.duration);
    return this.player.renderToBuffer(sampleRate || 22050, seconds).then(function (buffer) {
      if (!buffer) throw new Error('没有可导出的内容');
      // The offline APU bypasses the live trim node, so apply the same gain here.
      return audioBufferToWav(buffer, toneGain('gameboy'));
    });
  };

  /* ------------------------------------------------------------------ *
   * Offline render + export
   * ------------------------------------------------------------------ */

  function writeVarLen(value) {
    var v = Math.max(0, Math.floor(value));
    var bytes = [v & 0x7f];
    while ((v >>= 7) > 0) bytes.unshift((v & 0x7f) | 0x80);
    return bytes;
  }

  function noteEventsToMidiBytes(events, ppq, bpm) {
    ppq = ppq || 480;
    bpm = bpm || 120;

    var list = [];
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      if (!isFinite(e.time) || !isFinite(e.duration) || e.duration <= 0) continue;
      list.push(e);
    }
    list.sort(function (a, b) { return a.time - b.time; });

    var ticksPerSecond = (ppq * bpm) / 60;
    var raw = [];
    for (var j = 0; j < list.length; j++) {
      var note = list[j];
      var startTick = Math.max(0, Math.round(note.time * ticksPerSecond));
      var endTick = Math.max(startTick + 1, Math.round((note.time + note.duration) * ticksPerSecond));
      var pitch = clamp(Math.round(note.pitch), 0, 127);
      var velocity = clamp(Math.round((note.velocity || 0.7) * 127), 1, 127);
      raw.push({ tick: startTick, on: true, pitch: pitch, velocity: velocity });
      raw.push({ tick: endTick, on: false, pitch: pitch, velocity: 0 });
    }
    raw.sort(function (a, b) {
      if (a.tick !== b.tick) return a.tick - b.tick;
      if (a.on === b.on) return 0;
      return a.on ? 1 : -1;
    });

    var track = [];
    var mpqn = Math.round(60000000 / Math.max(1, bpm));
    track.push(0x00, 0xff, 0x51, 0x03, (mpqn >> 16) & 0xff, (mpqn >> 8) & 0xff, mpqn & 0xff);

    var lastTick = 0;
    for (var r = 0; r < raw.length; r++) {
      var ev = raw[r];
      var delta = writeVarLen(ev.tick - lastTick);
      for (var d = 0; d < delta.length; d++) track.push(delta[d]);
      track.push(ev.on ? 0x90 : 0x80, ev.pitch, ev.velocity);
      lastTick = ev.tick;
    }
    track.push(0x00, 0xff, 0x2f, 0x00);

    function pushString(target, text) {
      for (var s = 0; s < text.length; s++) target.push(text.charCodeAt(s) & 0xff);
    }
    function pushU16(target, value) {
      target.push((value >> 8) & 0xff, value & 0xff);
    }
    function pushU32(target, value) {
      target.push((value >> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff);
    }

    var out = [];
    pushString(out, 'MThd');
    pushU32(out, 6);
    pushU16(out, 0);
    pushU16(out, 1);
    pushU16(out, ppq);
    pushString(out, 'MTrk');
    pushU32(out, track.length);
    for (var b = 0; b < track.length; b++) out.push(track[b]);
    return new Uint8Array(out);
  }

  var ROLE_CHANNELS = { melody: 0, bass: 1, ostinato: 2, texture: 3, drone: 4, accents: 5 };

  // Multi-track (format 1) writer: one MTrk per role. The v2 Game Boy engine maps
  // tracks to channels, so a single merged track would collapse the whole
  // arrangement onto one channel — this keeps the parts separate.
  function assignmentsToMidiBytes(assignments, ppq, bpm) {
    ppq = ppq || 480;
    bpm = bpm || 120;
    var ticksPerSecond = (ppq * bpm) / 60;
    var mpqn = Math.round(60000000 / Math.max(1, bpm));

    function pushString(target, text) {
      for (var s = 0; s < text.length; s++) target.push(text.charCodeAt(s) & 0xff);
    }
    function pushU16(target, value) { target.push((value >> 8) & 0xff, value & 0xff); }
    function pushU32(target, value) {
      target.push((value >> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff);
    }

    var chunks = [];
    for (var i = 0; i < assignments.length; i++) {
      var assignment = assignments[i];
      var channel = ROLE_CHANNELS[assignment.role] || 0;
      var raw = [];

      for (var j = 0; j < assignment.events.length; j++) {
        var e = assignment.events[j];
        if (!isFinite(e.time) || !isFinite(e.duration) || e.duration <= 0) continue;
        var startTick = Math.max(0, Math.round(e.time * ticksPerSecond));
        var endTick = Math.max(startTick + 1, Math.round((e.time + e.duration) * ticksPerSecond));
        var pitch = clamp(Math.round(e.pitch), 0, 127);
        var velocity = clamp(Math.round((e.velocity || 0.7) * 127), 1, 127);
        raw.push({ tick: startTick, on: true, pitch: pitch, velocity: velocity });
        raw.push({ tick: endTick, on: false, pitch: pitch, velocity: 0 });
      }
      raw.sort(function (x, y) {
        if (x.tick !== y.tick) return x.tick - y.tick;
        if (x.on === y.on) return 0;
        return x.on ? 1 : -1;
      });

      // Track names stay ASCII: SMF names are conventionally Latin-1, so writing
      // multi-byte labels here would show up garbled in most DAWs.
      var name = [];
      pushString(name, assignment.role);
      var track = [0x00, 0xff, 0x03, name.length];
      for (var n = 0; n < name.length; n++) track.push(name[n]);
      if (i === 0) {
        track.push(0x00, 0xff, 0x51, 0x03, (mpqn >> 16) & 0xff, (mpqn >> 8) & 0xff, mpqn & 0xff);
      }

      var lastTick = 0;
      for (var r = 0; r < raw.length; r++) {
        var ev = raw[r];
        var delta = writeVarLen(ev.tick - lastTick);
        for (var d = 0; d < delta.length; d++) track.push(delta[d]);
        track.push((ev.on ? 0x90 : 0x80) | channel, ev.pitch, ev.velocity);
        lastTick = ev.tick;
      }
      track.push(0x00, 0xff, 0x2f, 0x00);

      var chunk = [];
      pushString(chunk, 'MTrk');
      pushU32(chunk, track.length);
      for (var t = 0; t < track.length; t++) chunk.push(track[t]);
      chunks.push(chunk);
    }

    var out = [];
    pushString(out, 'MThd');
    pushU32(out, 6);
    pushU16(out, 1);
    pushU16(out, Math.max(1, chunks.length));
    pushU16(out, ppq);
    for (var c = 0; c < chunks.length; c++) {
      for (var k = 0; k < chunks[c].length; k++) out.push(chunks[c][k]);
    }
    return new Uint8Array(out);
  }

  function audioBufferToWav(buffer, gain) {
    gain = (typeof gain === 'number' && gain > 0) ? gain : 1;
    var channels = Math.min(2, buffer.numberOfChannels);
    var length = buffer.length;
    var blockAlign = channels * 2;
    var dataSize = length * blockAlign;
    var out = new ArrayBuffer(44 + dataSize);
    var view = new DataView(out);
    var offset = 0;

    function writeString(text) {
      for (var i = 0; i < text.length; i++) view.setUint8(offset++, text.charCodeAt(i));
    }
    function writeU16(value) { view.setUint16(offset, value, true); offset += 2; }
    function writeU32(value) { view.setUint32(offset, value, true); offset += 4; }

    writeString('RIFF');
    writeU32(36 + dataSize);
    writeString('WAVE');
    writeString('fmt ');
    writeU32(16);
    writeU16(1);
    writeU16(channels);
    writeU32(buffer.sampleRate);
    writeU32(buffer.sampleRate * blockAlign);
    writeU16(blockAlign);
    writeU16(16);
    writeString('data');
    writeU32(dataSize);

    var data = [];
    for (var c = 0; c < channels; c++) data.push(buffer.getChannelData(c));
    for (var i = 0; i < length; i++) {
      for (var ch = 0; ch < channels; ch++) {
        var sample = clamp((data[ch][i] || 0) * gain, -1, 1);
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }
    return new Uint8Array(out);
  }

  function decimate(events, max) {
    if (events.length <= max) return events;
    var step = events.length / max;
    var out = [];
    for (var i = 0; i < max; i++) out.push(events[Math.round(i * step)]);
    return out;
  }

  // Offline render of a v1-family deck. Reuses the bundled engine's own per-note
  // scheduler against an OfflineAudioContext (the voice cap is lifted because the
  // engine's real-time voice accounting cannot run during an offline render).
  function renderLabWav(assignments, model, sampleRate) {
    sampleRate = sampleRate || 44100;
    var duration = deckDuration(assignments);
    if (duration <= 0) throw new Error('没有可渲染的内容');

    var Ctor = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Ctor) throw new Error('当前浏览器不支持离线音频渲染');
    var frames = Math.ceil((duration + 0.6) * sampleRate);
    var offline = new Ctor(2, frames, sampleRate);

    var engine = new (requireEngines().TestModelSynthesisEngine)(offline, model);
    engine.maxVoices = Number.MAX_SAFE_INTEGER;
    engine.loopIfEnded = function () {};

    var deck = cloneDeck(assignments);
    engine.setupLayers(deck);

    // The engine arms a per-note timer that disconnects the note's envelope once
    // it has finished sounding. That is correct in real time, but an offline
    // render burns through minutes of song in a fraction of that wall time, so
    // those timers would tear nodes down before the renderer ever reaches them
    // (anything longer than a few seconds rendered as silence). Swallow the
    // timers while scheduling; the voice cap is already lifted.
    var realSetTimeout = window.setTimeout;
    window.setTimeout = function () { return 0; };
    try {
      for (var i = 0; i < deck.length; i++) {
        var a = deck[i];
        var useChords = model !== 'pre8bit' && (a.role === 'drone' || a.role === 'texture') && a.chords.length > 0;
        if (useChords) {
          var chords = decimate(a.chords, 400);
          for (var c = 0; c < chords.length; c++) {
            engine.scheduleChord(a.role, chords[c].pitches, Math.max(0.05, chords[c].duration), chords[c].velocity, chords[c].time);
          }
        } else {
          var events = decimate(a.events, 800);
          for (var e = 0; e < events.length; e++) {
            engine.scheduleNote(a.role, events[e].pitch, Math.max(0.05, events[e].duration), events[e].velocity, events[e].time);
          }
        }
      }
    } finally {
      window.setTimeout = realSetTimeout;
    }

    return offline.startRendering().then(function (rendered) {
      return audioBufferToWav(rendered, TONE_GAIN[model]);
    });
  }


  /* ------------------------------------------------------------------ *
   * MIDI search + fetch (browser-direct, BitMidi only)
   * ------------------------------------------------------------------ */

  function tokenize(text) {
    var parts = text.toLowerCase().split(/[^a-z0-9]+/);
    var out = [];
    for (var i = 0; i < parts.length; i++) if (parts[i].length > 1) out.push(parts[i]);
    return out;
  }

  function confidence(title, query) {
    var t = title.toLowerCase();
    var q = query.toLowerCase().trim();
    var score = 0;
    if (!q) return 0.5;
    if (t === q) score += 1;
    else if (t.indexOf(q) >= 0) score += 0.8;
    var tokens = tokenize(q);
    if (tokens.length) {
      var hits = 0;
      for (var i = 0; i < tokens.length; i++) if (t.indexOf(tokens[i]) >= 0) hits++;
      score += 0.6 * (hits / tokens.length);
    }
    if (t.indexOf('karaoke') >= 0) score -= 0.35;
    if (t.indexOf('demo') >= 0) score -= 0.2;
    if (t.indexOf('incomplete') >= 0) score -= 0.4;
    return Math.max(0, Math.min(1, score));
  }

  async function searchBitMidi(query) {
    var response;
    try {
      response = await fetch(BITMIDI + '/api/midi/search?q=' + encodeURIComponent(query), { cache: 'no-store' });
    } catch (err) {
      throw new Error('无法连接 BitMidi。请检查网络，或改用本地上传 .mid 文件。');
    }
    if (!response.ok) throw new Error('BitMidi 搜索失败（HTTP ' + response.status + '）。');

    var data;
    try {
      data = await response.json();
    } catch (err) {
      throw new Error('BitMidi 返回了无法解析的内容。');
    }

    var rows = data && data.result && data.result.results;
    if (!Array.isArray(rows)) return [];

    var seen = {};
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i] || {};
      var id = row.id === undefined || row.id === null ? '' : String(row.id).trim();
      var title = row.name ? String(row.name).trim() : '';
      if (!id || !title) continue;
      var path = row.downloadUrl || ('/uploads/' + id + '.mid');
      var midiUrl = path.indexOf('http') === 0 ? path : BITMIDI + path;
      if (seen[midiUrl]) continue;
      seen[midiUrl] = true;
      out.push({ id: id, title: title, midiUrl: midiUrl, score: confidence(title, query) });
    }
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, 10);
  }

  function isAllowedMidiUrl(url) {
    var parsed;
    try {
      parsed = new URL(url);
    } catch (err) {
      return false;
    }
    if (parsed.protocol !== 'https:') return false;
    var host = parsed.hostname.toLowerCase();
    return host === 'bitmidi.com' || host.endsWith('.bitmidi.com');
  }

  async function fetchMidi(url) {
    if (!isAllowedMidiUrl(url)) throw new Error('该静态页面只允许下载 BitMidi 的文件');
    var response;
    try {
      response = await fetch(url, { cache: 'no-store' });
    } catch (err) {
      throw new Error('下载失败：无法访问该文件');
    }
    if (!response.ok) throw new Error('下载失败（HTTP ' + response.status + '）');
    var buffer = await response.arrayBuffer();
    if (buffer.byteLength < 14) throw new Error('下载的文件不是 MIDI 文件');
    return buffer;
  }

  /* ------------------------------------------------------------------ *
   * UI
   * ------------------------------------------------------------------ */

  var els = {};
  var ctx = null;
  var tone = null;
  var seeking = false;
  var ticker = null;
  var state = {
    buffer: null,
    events: null,
    assignments: null,
    motifAssignments: null,
    motifEvents: null,
    tone: 'nes_gb',
    active: '',
    selected: null
  };

  function show(element, visible) {
    if (element) element.hidden = !visible;
  }

  function setStatus(text) {
    if (els.status) els.status.textContent = text;
  }

  function formatTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) seconds = 0;
    var mins = Math.floor(seconds / 60);
    var secs = Math.floor(seconds % 60);
    return mins + ':' + (secs < 10 ? '0' : '') + secs;
  }

  function audioContext() {
    if (!ctx) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) throw new Error('当前浏览器不支持 Web Audio');
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function destroyTone() {
    if (!tone) return;
    try { tone.stop(); } catch (err) { /* ignore */ }
    tone = null;
  }

  function ensureAudio() {
    var context = audioContext();
    if (!tone || tone.toneId !== state.tone) {
      destroyTone();
      tone = state.tone === 'gameboy' ? new GameBoyTone(context) : new LabTone(context, TONES[state.tone].model);
      tone.toneId = state.tone;
      if (tone.setFilter) tone.setFilter(isAudible);
      if (tone.setVolume) tone.setVolume(masterVolume);
    }
    return tone;
  }

  function download(bytes, fileName, mime) {
    var raw = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    var url = URL.createObjectURL(new Blob([raw], { type: mime }));
    var link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function baseName() {
    if (!state.selected) return 'motif';
    var cleaned = state.selected.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return cleaned || 'motif';
  }

  function markActive(button) {
    var rows = els.resultList.querySelectorAll('li');
    for (var i = 0; i < rows.length; i++) {
      rows[i].classList.toggle('active', rows[i].contains(button));
    }
  }

  function focusPlayer() {
    if (window.innerWidth > 860) return;
    try {
      document.getElementById('player').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { /* ignore */ }
  }

  function renderResults(results) {
    els.resultList.textContent = '';
    if (els.resultsCount) {
      els.resultsCount.textContent = results.length ? '搜索结果 · ' + results.length : '搜索结果';
    }
    if (!results.length) {
      var empty = document.createElement('li');
      empty.className = 'empty';
      empty.textContent = '没有找到 MIDI。';
      els.resultList.appendChild(empty);
      show(els.results, true);
      return;
    }
    for (var i = 0; i < results.length; i++) {
      (function (result) {
        var row = document.createElement('li');
        var name = document.createElement('span');
        name.className = 'name';
        name.textContent = result.title;
        name.title = result.title;
        var src = document.createElement('span');
        src.className = 'src';
        src.textContent = 'bitmidi';
        var use = document.createElement('button');
        use.type = 'button';
        use.className = 'btn';
        use.textContent = '使用';
        use.addEventListener('click', function () { selectResult(result, use); });
        row.appendChild(name);
        row.appendChild(src);
        row.appendChild(use);
        els.resultList.appendChild(row);
      })(results[i]);
    }
    show(els.results, true);
  }

  function setPlayState(playing) {
    if (!els.playBtn) return;
    els.playBtn.classList.toggle('playing', !!playing);
    els.playBtn.classList.toggle('on', !!playing);
    var label = playing ? '暂停' : '播放';
    els.playBtn.title = label;
    els.playBtn.setAttribute('aria-label', label);
    if (els.lbPlayBtn) {
      els.lbPlayBtn.classList.toggle('playing', !!playing);
      els.lbPlayBtn.classList.toggle('on', !!playing);
      els.lbPlayBtn.title = label;
      els.lbPlayBtn.setAttribute('aria-label', label);
    }
  }

  function setPreview(playing) {
    if (!els.previewBtn) return;
    els.previewBtn.textContent = playing ? '停止试听' : '试听原曲';
    els.previewBtn.classList.toggle('on', !!playing);
  }

  function updateVolumeUI() {
    var sliders = [els.volume, els.lbVolume];
    for (var i = 0; i < sliders.length; i++) {
      if (sliders[i]) sliders[i].value = String(Math.round(masterVolume * 100));
    }
  }

  // Playback level only: exports stay at the nominal level so a quiet listen
  // does not produce a quiet file.
  function setMasterVolume(value) {
    masterVolume = clamp(value, 0, 1);
    if (tone && tone.setVolume) tone.setVolume(masterVolume);
    updateVolumeUI();
    try { window.localStorage.setItem(VOLUME_KEY, String(masterVolume)); } catch (err) { /* ignore */ }
  }

  function updateToneButtons() {
    var groups = [els.toneGroup, els.lbTones];
    for (var g = 0; g < groups.length; g++) {
      if (!groups[g]) continue;
      var buttons = groups[g].querySelectorAll('button');
      for (var i = 0; i < buttons.length; i++) {
        buttons[i].classList.toggle('on', buttons[i].getAttribute('data-tone') === state.tone);
      }
    }
  }

  function stopAudio() {
    if (tone) {
      try { tone.pause(); } catch (err) { /* ignore */ }
    }
    setPreview(false);
    syncTransport();
  }

  // Load the arranged motif into a tone backend, from whatever source it needs.
  function loadMotifInto(target) {
    if (state.tone === 'gameboy') {
      var bytes = assignmentsToMidiBytes(state.motifAssignments, 480, state.tempo || 120);
      target.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    } else {
      target.load(state.motifAssignments);
    }
  }

  function loadBuffer(buffer, title, sourceLabel) {
    var parsed;
    try {
      parsed = parseMidi(buffer);
    } catch (err) {
      setStatus('无法解析该 MIDI：' + message(err));
      return;
    }
    if (!parsed.noteCount) {
      setStatus('该 MIDI 没有可播放的音符。');
      return;
    }

    var events = [];
    for (var i = 0; i < parsed.tracks.length; i++) {
      for (var j = 0; j < parsed.tracks[i].notes.length; j++) events.push(parsed.tracks[i].notes[j]);
    }

    stopAudio();
    destroyTone();
    closeLightbox();

    setStatus('正在分析声部…');
    var assignments;
    try {
      assignments = assignRoles(events);
    } catch (err) {
      setStatus('声部分析失败：' + message(err));
      return;
    }

    state.buffer = buffer;
    state.tempo = parsed.tempo || 120;
    state.events = events;
    state.assignments = assignments;
    state.motifAssignments = null;
    state.motifEvents = null;
    state.active = '';
    state.selected = { title: title, source: sourceLabel };

    els.selTitle.textContent = title;
    els.selMeta.textContent = sourceLabel + '  |  ' + parsed.noteCount + ' 音符  |  ' +
      parsed.tracks.length + ' 音轨  |  ' + parsed.tempo + ' BPM  |  ' + formatTime(parsed.duration);
    els.layers.textContent = '声部分析：' + describeLayers(assignments) + '（音符数）';
    show(els.layers, true);

    show(els.player, true);
    show(els.emptyHint, false);
    show(els.gen, false);
    renderRollBase();
    paintRoll();
    els.wavBtn.disabled = true;
    els.midiBtn.disabled = true;
    els.previewBtn.disabled = false;
    els.motifBtn.disabled = false;
    setPlayState(false);
    setPreview(false);
    els.progress.value = '0';
    els.curTime.textContent = '0:00';
    els.durTime.textContent = formatTime(parsed.duration);
    setStatus('已载入。可以试听原曲，或生成 Motif。');
  }

  async function selectResult(result, button) {
    stopAudio();
    var label = button.textContent;
    button.disabled = true;
    button.textContent = '...';
    setStatus('正在下载 ' + result.title + ' …');
    try {
      var buffer = await fetchMidi(result.midiUrl);
      loadBuffer(buffer, result.title, 'bitmidi');
      markActive(button);
      focusPlayer();
    } catch (err) {
      setStatus('无法加载该文件：' + message(err));
      button.textContent = '使用';
      button.disabled = false;
      return;
    }
    button.textContent = label;
    button.disabled = false;
  }

  function handleUpload() {
    var file = els.uploadInput.files && els.uploadInput.files[0];
    els.uploadInput.value = '';
    if (!file) return;

    var lower = (file.name || '').toLowerCase();
    if (!lower.endsWith('.mid') && !lower.endsWith('.midi')) {
      setStatus('请选择 .mid 或 .midi 文件。');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setStatus('文件超过 10 MB。');
      return;
    }

    setStatus('正在读取 ' + file.name + ' …');
    var title = file.name.trim();
    if (lower.endsWith('.midi')) title = title.slice(0, -5);
    else if (lower.endsWith('.mid')) title = title.slice(0, -4);
    title = title.trim() || '未命名 midi';

    file.arrayBuffer().then(function (buffer) {
      loadBuffer(buffer, title, '本地文件');
      focusPlayer();
    }).catch(function (err) {
      setStatus('无法读取该文件：' + message(err));
    });
  }

  async function doSearch() {
    var query = els.songInput.value.trim();
    if (!query) {
      setStatus('请先输入歌曲名。');
      els.songInput.focus();
      return;
    }
    stopAudio();
    els.searchBtn.disabled = true;
    setStatus('搜索中…');
    try {
      var results = await searchBitMidi(query);
      renderResults(results);
      setStatus(results.length ? '找到 ' + results.length + ' 个来源，选一个试试。' : '没有找到“' + query + '”的 MIDI。');
    } catch (err) {
      renderResults([]);
      setStatus('搜索失败：' + message(err));
    }
    els.searchBtn.disabled = false;
  }

  function changeTone(id) {
    if (!TONES[id] || state.tone === id) return;
    stopAudio();
    destroyTone();
    state.tone = id;
    updateToneButtons();
    if (state.motifAssignments) {
      try {
        var t = ensureAudio();
        loadMotifInto(t);
        els.durTime.textContent = formatTime(t.duration);
        renderRollBase();
        paintRoll();
        if (LB.open) renderLightbox();
        syncTransport();
      } catch (err) {
        setStatus('切换音色失败：' + message(err));
        return;
      }
    }
    setStatus('音色：' + TONES[id].label + '。');
  }

  function togglePreview() {
    if (!state.events) return;
    try {
      var t = ensureAudio();
      if (t.playing && state.active === 'preview') {
        t.pause();
        setPreview(false);
        syncTransport();
        return;
      }
      t.pause();
      state.active = 'preview';
      if (state.tone === 'gameboy') t.load(state.buffer);
      else t.load(state.assignments);
      t.onTick = function (position, duration) {
        els.durTime.textContent = formatTime(duration);
        if (duration > 0) show(els.gen, true);
      };
      t.play(0);
      renderRollBase();
      paintRoll();
      if (LB.open) renderLightbox();
      setPreview(true);
      setStatus('正在试听原曲（' + TONES[state.tone].label + '）。');
      syncTransport();
    } catch (err) {
      setStatus('音频错误：' + message(err));
    }
  }

  function generateMotif() {
    if (!state.events) return;
    try {
      var t = ensureAudio();
      t.pause();

      if (!state.motifAssignments) {
        state.motifAssignments = makeMotif(state.assignments);
        state.motifEvents = flatten(state.motifAssignments);
      }

      state.active = 'motif';
      loadMotifInto(t);
      renderRollBase();
      t.onTick = function (position, duration) {
        els.durTime.textContent = formatTime(duration);
      };

      show(els.gen, true);
      if (LB.open) renderLightbox();
      els.wavBtn.disabled = false;
      els.midiBtn.disabled = false;
      els.layers.textContent = 'Motif 声部：' + describeLayers(state.motifAssignments) + '（音符数）';
      els.durTime.textContent = formatTime(t.duration);
      setPreview(false);
      focusPlayer();
      t.play(0);
      syncTransport();
      setStatus('Motif 已生成（' + TONES[state.tone].label + '）。');
    } catch (err) {
      setStatus('生成 Motif 失败：' + message(err));
    }
  }

  function togglePlay() {
    try {
      var t = ensureAudio();
      // The transport is reachable before anything has been played (the lightbox
      // exposes it), so load whatever is current on demand.
      if (!t.duration) {
        if (state.motifAssignments) {
          state.active = 'motif';
          loadMotifInto(t);
        } else if (state.events) {
          state.active = 'preview';
          if (state.tone === 'gameboy') t.load(state.buffer);
          else t.load(state.assignments);
        } else {
          return;
        }
        show(els.gen, true);
        renderRollBase();
        if (LB.open) renderLightbox();
      }
      if (t.playing) t.pause();
      else t.play();
      syncTransport();
    } catch (err) {
      setStatus('音频错误：' + message(err));
    }
  }

  function syncTransport() {
    if (!tone || !tone.duration) {
      setPlayState(false);
      return;
    }
    if (!seeking) {
      var position = tone.position();
      els.progress.value = String(Math.round((position / tone.duration) * 1000));
      els.curTime.textContent = formatTime(position);
      els.durTime.textContent = formatTime(tone.duration);
    }
    setPlayState(tone.playing);
    if (els.lbTime) {
      els.lbTime.textContent = formatTime(tone.position()) + ' / ' + formatTime(tone.duration);
    }
    if (tone.playing) {
      startRoll();
      kickLightbox();
    }
  }

  async function saveWav() {
    if (!state.motifAssignments) return;
    els.wavBtn.disabled = true;
    try {
      var t = ensureAudio();
      if (state.active !== 'motif') loadMotifInto(t);
      setStatus('正在渲染整曲音频…（' + formatTime(t.duration) + '，约需数秒到数十秒）');
      var bytes = await t.renderWav(22050);
      download(bytes, baseName() + '-motif.wav', 'audio/wav');
      setStatus('已导出 ' + baseName() + '-motif.wav');
    } catch (err) {
      setStatus('导出 WAV 失败：' + message(err));
    }
    els.wavBtn.disabled = false;
  }

  function saveMidi() {
    if (!state.motifEvents) return;
    try {
      var bytes = state.motifAssignments
        ? assignmentsToMidiBytes(state.motifAssignments, 480, state.tempo || 120)
        : noteEventsToMidiBytes(state.motifEvents, 480, state.tempo || 120);
      download(bytes, baseName() + '-motif.mid', 'audio/midi');
      setStatus('已导出 ' + baseName() + '-motif.mid');
    } catch (err) {
      setStatus('导出 MIDI 失败：' + message(err));
    }
  }

  /* ------------------------------------------------------------------ *
   * MIDI visualisation — canvas piano roll, doubling as a seek bar
   * ------------------------------------------------------------------ */

  var ROLE_COLORS = {
    bass: '#5b7cfa',
    melody: '#e9e9ec',
    drone: '#8a6bf0',
    ostinato: '#35b48c',
    texture: '#4c4c55',
    accents: '#d99a3d'
  };

  var CHANNEL_COLORS = {
    p1: '#e9e9ec', p2: '#9aa4ff', p3: '#7f8cff', p4: '#6a78e8',
    w1: '#35b48c', w2: '#2c9d7a',
    n1: '#d99a3d', n2: '#c07a2a'
  };

  var CHANNEL_LABELS = {
    p1: '脉冲 1', p2: '脉冲 2', p3: '脉冲 3', p4: '脉冲 4',
    w1: '波形 1', w2: '波形 2', n1: '噪声 1', n2: '噪声 2'
  };

  // Mute / solo by role (v1 family) or by Game Boy channel. Notes stay in the
  // roll, dimmed, so you can see what is turned off.
  var VOLUME_KEY = 'motif.volume';
  var masterVolume = 1;
  (function restoreVolume() {
    try {
      var stored = window.localStorage.getItem(VOLUME_KEY);
      if (stored === null) return;
      var value = Number(stored);
      if (isFinite(value)) masterVolume = clamp(value, 0, 1);
    } catch (err) { /* private mode: fall back to the default */ }
  })();

  var audio = { muted: {}, solo: null };
  var loopState = { enabled: false, start: 0, end: 0 };
  var lbMode = 'seek';

  function isAudible(key) {
    if (audio.solo) return key === audio.solo;
    return !audio.muted[key];
  }

  function audioFilterActive() {
    return audio.solo !== null || Object.keys(audio.muted).length > 0;
  }

  function applyAudioFilter(seekTo) {
    if (tone && tone.setFilter) tone.setFilter(isAudible);
    renderRollBase();
    if (LB.open) renderLightbox();
    if (seekTo !== undefined && seekTo !== null && tone && tone.duration) {
      tone.seek(seekTo);
      syncTransport();
    }
  }

  function cycleKey(key) {
    var wasSolo = audio.solo === key;
    var position = (tone && tone.playing) ? tone.position() : null;

    if (audio.solo && !wasSolo) audio.solo = null;
    if (wasSolo) delete audio.muted[key];
    else if (audio.muted[key]) { delete audio.muted[key]; audio.solo = key; }
    else audio.muted[key] = true;

    applyAudioFilter(position);
  }

  function resetAudioFilter() {
    var position = (tone && tone.playing) ? tone.position() : null;
    audio.muted = {};
    audio.solo = null;
    applyAudioFilter(position);
  }

  var rollState = { base: null, w: 0, h: 0 };
  var rollFrame = null;
  var rollDragging = false;

  var ROLE_COLORS_LIGHT = {
    bass: '#2f56d8', melody: '#16161c', drone: '#5b3fd0',
    ostinato: '#0f8a63', texture: '#bdbdc4', accents: '#a86a12'
  };

  var CHANNEL_COLORS_LIGHT = {
    p1: '#16161c', p2: '#3a45c8', p3: '#5a63d8', p4: '#4a53c0',
    w1: '#0f8a63', w2: '#0c7350', n1: '#a86a12', n2: '#8a5510'
  };

  var THEME_DARK = {
    grid: 'rgba(255,255,255,0.07)', vgrid: 'rgba(255,255,255,0.06)',
    label: '#55555e', sep: 'rgba(255,255,255,0.08)',
    noteAlpha: 0.62, mutedAlpha: 0.1, light: false
  };

  var THEME_LIGHT = {
    grid: 'rgba(0,0,0,0.10)', vgrid: 'rgba(0,0,0,0.07)',
    label: '#8a8a93', sep: 'rgba(0,0,0,0.12)',
    noteAlpha: 0.92, mutedAlpha: 0.16, light: true
  };

  var pngBg = { mode: 'dark', color: '#0b0b0d' };
  var pngRange = 'view';

  function pngBackground() {
    if (pngBg.mode === 'transparent') return null;
    if (pngBg.mode === 'light') return '#ffffff';
    if (pngBg.mode === 'custom') return pngBg.color;
    return '#0b0b0d';
  }

  function isLightColor(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex));
    if (!m) return false;
    var v = parseInt(m[1], 16);
    var r = (v >> 16) & 255;
    var g = (v >> 8) & 255;
    var b = v & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
  }

  function themeFor(background) {
    if (!background) return THEME_DARK;
    return isLightColor(background) ? THEME_LIGHT : THEME_DARK;
  }

  function noteColor(key, byChannel, light) {
    if (byChannel) {
      var channels = light ? CHANNEL_COLORS_LIGHT : CHANNEL_COLORS;
      return channels[key] || (light ? '#6a6a72' : '#8b8b93');
    }
    var roles = light ? ROLE_COLORS_LIGHT : ROLE_COLORS;
    return roles[key] || roles.texture;
  }

  // What the roll should show: whatever is currently loaded in the tone, or the
  // analysed deck before anything has been played.
  function rollNotes() {
    if (tone && tone.duration && tone.getNotes) {
      return {
        notes: tone.getNotes(),
        duration: tone.duration,
        byChannel: state.tone === 'gameboy'
      };
    }
    var deck = (state.active === 'motif' && state.motifAssignments) ? state.motifAssignments : state.assignments;
    if (!deck) return { notes: [], duration: 0, byChannel: false };
    var notes = [];
    for (var i = 0; i < deck.length; i++) {
      for (var j = 0; j < deck[i].events.length; j++) {
        var e = deck[i].events[j];
        notes.push({ time: e.time, duration: e.duration, pitch: e.pitch, role: deck[i].role });
      }
    }
    return { notes: notes, duration: deckDuration(deck), byChannel: false };
  }

  function keyLabel(key, byChannel) {
    return byChannel ? (CHANNEL_LABELS[key] || key) : (ROLE_LABELS[key] || key);
  }

  function buildLegend(box, keys, byChannel) {
    if (!box) return;
    box.textContent = '';
    if (!keys.length) {
      show(box, false);
      return;
    }
    for (var k = 0; k < keys.length; k++) {
      (function (key) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip';
        if (audio.solo === key) chip.classList.add('solo');
        else if (audio.muted[key]) chip.classList.add('muted');
        chip.title = keyLabel(key, byChannel) + ' · 点击：正常 → 静音 → 独奏';

        var dot = document.createElement('i');
        dot.style.background = noteColor(key, byChannel);
        var text = document.createElement('em');
        text.textContent = keyLabel(key, byChannel);
        chip.appendChild(dot);
        chip.appendChild(text);
        if (audio.solo === key) {
          var badge = document.createElement('b');
          badge.textContent = '独奏';
          chip.appendChild(badge);
        }
        chip.addEventListener('click', function () { cycleKey(key); });
        box.appendChild(chip);
      })(keys[k]);
    }

    if (audioFilterActive()) {
      var reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'chip';
      reset.title = '取消全部静音 / 独奏';
      var label = document.createElement('em');
      label.textContent = '重置';
      reset.appendChild(label);
      reset.addEventListener('click', resetAudioFilter);
      box.appendChild(reset);
    }
    show(box, true);
  }

  function uniqueKeys(notes) {
    var keys = [];
    for (var i = 0; i < notes.length; i++) {
      if (keys.indexOf(notes[i].role) < 0) keys.push(notes[i].role);
    }
    return keys;
  }

  function renderRollLegend(notes, byChannel) {
    var keys = uniqueKeys(notes);
    buildLegend(els.rollLegend, keys, byChannel);
    buildLegend(els.lightboxLegend, keys, byChannel);
  }

  // The exported image carries its own legend, including mute / solo state, so it
  // still makes sense once it leaves the page.
  function paintExportLegend(g, w, y, info, theme) {
    var keys = uniqueKeys(info.notes);
    if (!keys.length) return;
    var x = 14;
    var box = 9;
    g.font = '11px system-ui, sans-serif';
    g.textBaseline = 'middle';
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var muted = !isAudible(key);
      var soloed = audio.solo === key;
      var label = keyLabel(key, info.byChannel) + (soloed ? ' (独奏)' : '') + (muted ? ' (静音)' : '');
      g.globalAlpha = muted ? 0.4 : 1;
      g.fillStyle = noteColor(key, info.byChannel, theme.light);
      g.fillRect(x, y - box / 2, box, box);
      x += box + 6;
      g.fillStyle = theme.light ? '#3a3a42' : '#c8c8d0';
      g.fillText(label, x, y);
      x += g.measureText(label).width + 18;
      g.globalAlpha = 1;
      if (x > w - 40) break;
    }
  }

  function renderRollBase() {
    var canvas = els.roll;
    if (!canvas) return;
    var w = canvas.clientWidth;
    var h = canvas.clientHeight;
    if (!w || !h) return;

    var dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!rollState.base) rollState.base = document.createElement('canvas');
    var base = rollState.base;
    base.width = Math.round(w * dpr);
    base.height = Math.round(h * dpr);
    rollState.w = w;
    rollState.h = h;

    var g = base.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    var info = rollNotes();
    var notes = info.notes;
    var duration = info.duration || 1;
    renderRollLegend(notes, info.byChannel);

    if (!notes.length) {
      g.fillStyle = '#3a3a42';
      g.font = '12px system-ui, sans-serif';
      g.fillText('没有可显示的音符', 12, h / 2 + 4);
      return;
    }

    // Use a percentile window so a few extreme notes do not squash the whole roll.
    var sorted = [];
    for (var s = 0; s < notes.length; s++) sorted.push(notes[s].pitch);
    sorted.sort(function (a, b) { return a - b; });
    var low = sorted[Math.floor(sorted.length * 0.02)];
    var high = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.98))];
    if (high - low < 24) {
      var mid = (high + low) / 2;
      low = mid - 12;
      high = mid + 12;
    }

    var padY = 8;
    var top = low - 1;
    var bottom = high + 1;
    var rowH = (h - padY * 2) / (bottom - top);
    var noteH = Math.max(1.5, Math.min(rowH * 0.9, 6));

    g.strokeStyle = 'rgba(255,255,255,0.045)';
    g.lineWidth = 1;
    for (var p = Math.ceil(top / 12) * 12; p <= bottom; p += 12) {
      var gy = padY + (bottom - p) * rowH;
      g.beginPath();
      g.moveTo(0, gy);
      g.lineTo(w, gy);
      g.stroke();
    }

    // Alpha blending turns overlapping notes into density, so busy passages
    // read as brightness instead of one solid block.
    for (var n = 0; n < notes.length; n++) {
      var note = notes[n];
      var x = (note.time / duration) * w;
      var nw = Math.max(1, (note.duration / duration) * w);
      var pitch = clamp(note.pitch, top, bottom);
      var y = padY + (bottom - pitch) * rowH;
      g.globalAlpha = note.muted ? 0.1 : 0.5;
      g.fillStyle = noteColor(note.role, info.byChannel);
      g.fillRect(x, y - noteH / 2, nw, noteH);
    }
    g.globalAlpha = 1;
    rollState.duration = duration;
  }

  function paintRoll() {
    var canvas = els.roll;
    if (!canvas || !rollState.base) return;
    if (canvas.width !== rollState.base.width || canvas.height !== rollState.base.height) {
      canvas.width = rollState.base.width;
      canvas.height = rollState.base.height;
    }
    var g = canvas.getContext('2d');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(rollState.base, 0, 0);

    // Overlays live here, not in the cached base: the loop band and playhead must
    // not be baked into anything the export reuses.
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (rollState.duration) {
      drawLoopBand(g, 0, rollState.w, { start: 0, span: rollState.duration }, rollState.h);
    }

    if (!tone || !tone.duration) return;
    var x = clamp(tone.position() / tone.duration, 0, 1) * rollState.w;
    var glow = g.createLinearGradient(Math.max(0, x - 26), 0, x, 0);
    glow.addColorStop(0, 'rgba(255,255,255,0)');
    glow.addColorStop(1, 'rgba(255,255,255,0.07)');
    g.fillStyle = glow;
    g.fillRect(Math.max(0, x - 26), 0, Math.min(26, x), rollState.h);
    g.fillStyle = 'rgba(255,255,255,0.62)';
    g.fillRect(x, 0, 1, rollState.h);
  }

  function startRoll() {
    if (rollFrame !== null) return;
    rollFrame = window.requestAnimationFrame(function step() {
      paintRoll();
      checkLoop();
      rollFrame = (tone && tone.playing) ? window.requestAnimationFrame(step) : null;
    });
  }

  function seekRoll(clientX) {
    if (!tone || !tone.duration || !els.roll) return;
    var rect = els.roll.getBoundingClientRect();
    var ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    tone.seek(ratio * tone.duration);
    syncTransport();
    paintRoll();
  }

  /* ------------------------------------------------------------------ *
   * Lightbox — enlarged, zoomable piano roll
   * ------------------------------------------------------------------ */

  var LB = {
    open: false, zoom: 1, center: 0, view: null, base: null, plot: null,
    frame: null, follow: true, scrubbing: false, selecting: false, selStart: 0, selEnd: 0
  };
  var MIN_ZOOM = 1;
  var MAX_ZOOM = 64;

  function noteName(pitch) {
    var names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    return names[((pitch % 12) + 12) % 12] + (Math.floor(pitch / 12) - 1);
  }

  function niceTick(span) {
    var steps = [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
    var target = span / 6;
    for (var i = 0; i < steps.length; i++) if (steps[i] >= target) return steps[i];
    return 900;
  }

  // Below one second the mm:ss label would repeat, so show tenths instead.
  function formatTick(seconds, tick) {
    if (tick >= 1) return formatTime(seconds);
    var mins = Math.floor(seconds / 60);
    var secs = seconds - mins * 60;
    return mins + ':' + (secs < 10 ? '0' : '') + secs.toFixed(1);
  }

  function lbDuration() {
    var info = rollNotes();
    return info.duration || 1;
  }

  function lbView() {
    var duration = lbDuration();
    var span = duration / LB.zoom;
    var start = LB.center - span / 2;
    if (start < 0) start = 0;
    if (start + span > duration) start = Math.max(0, duration - span);
    return { start: start, span: span, duration: duration };
  }

  // Draws the roll itself (grid, labels, ruler, notes) with the given theme.
  // Returns the plot rect. Overlays (loop band, playhead) are drawn separately so
  // they never leak into an exported image.
  function paintRollScene(g, w, h, view, info, theme) {
    var gutter = 36;
    var ruler = 18;
    var padY = 6;
    var plotW = Math.max(10, w - gutter);
    var plotH = Math.max(10, h - ruler - padY);
    var plot = { left: gutter, top: ruler, w: plotW, h: plotH };

    var visible = [];
    for (var i = 0; i < info.notes.length; i++) {
      var note = info.notes[i];
      if (note.time + note.duration < view.start) continue;
      if (note.time > view.start + view.span) continue;
      visible.push(note);
    }

    var low = 48;
    var high = 72;
    if (visible.length) {
      var sorted = [];
      for (var s = 0; s < visible.length; s++) sorted.push(visible[s].pitch);
      sorted.sort(function (a, b) { return a - b; });
      low = sorted[Math.floor(sorted.length * 0.02)];
      high = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.98))];
      if (high - low < 12) {
        var mid = (high + low) / 2;
        low = mid - 6;
        high = mid + 6;
      }
    }
    var top = low - 1;
    var bottom = high + 1;
    var rowH = plotH / (bottom - top);
    var noteH = Math.max(1.6, Math.min(rowH * 0.88, 9));

    g.font = '10px system-ui, sans-serif';
    g.textBaseline = 'middle';
    for (var p = Math.ceil(top / 12) * 12; p <= bottom; p += 12) {
      var gy = ruler + (bottom - p) * rowH;
      g.strokeStyle = theme.grid;
      g.beginPath();
      g.moveTo(gutter, gy);
      g.lineTo(w, gy);
      g.stroke();
      g.fillStyle = theme.label;
      g.fillText(noteName(p), 6, gy);
    }

    var tick = niceTick(view.span);
    g.textAlign = 'center';
    for (var t = Math.ceil(view.start / tick) * tick; t <= view.start + view.span; t += tick) {
      var tx = gutter + ((t - view.start) / view.span) * plotW;
      g.strokeStyle = theme.vgrid;
      g.beginPath();
      g.moveTo(tx, ruler);
      g.lineTo(tx, ruler + plotH);
      g.stroke();
      g.fillStyle = theme.label;
      g.fillText(formatTick(t, tick), tx, 9);
    }
    g.textAlign = 'start';

    for (var k = 0; k < visible.length; k++) {
      var item = visible[k];
      var nx = gutter + ((item.time - view.start) / view.span) * plotW;
      var nw = Math.max(1, (item.duration / view.span) * plotW);
      var np = clamp(item.pitch, top, bottom);
      var ny = ruler + (bottom - np) * rowH;
      g.globalAlpha = item.muted ? theme.mutedAlpha : theme.noteAlpha;
      g.fillStyle = noteColor(item.role, info.byChannel, theme.light);
      g.fillRect(nx, ny - noteH / 2, nw, noteH);
    }
    g.globalAlpha = 1;

    g.strokeStyle = theme.sep;
    g.beginPath();
    g.moveTo(gutter, 0);
    g.lineTo(gutter, h);
    g.stroke();

    return plot;
  }

  function renderLightbox() {
    var canvas = els.bigRoll;
    if (!canvas) return;
    var w = canvas.clientWidth;
    var h = canvas.clientHeight;
    if (!w || !h) return;

    var dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!LB.base) LB.base = document.createElement('canvas');
    var base = LB.base;
    base.width = Math.round(w * dpr);
    base.height = Math.round(h * dpr);
    LB.dpr = dpr;
    LB.cssW = w;
    LB.cssH = h;

    var view = lbView();
    LB.view = view;

    var g = base.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    LB.plot = paintRollScene(g, w, h, view, rollNotes(), THEME_DARK);

    paintLightbox();
  }

  function paintLightbox() {
    var canvas = els.bigRoll;
    if (!canvas || !LB.base || !LB.view || !LB.plot) return;
    if (canvas.width !== LB.base.width || canvas.height !== LB.base.height) {
      canvas.width = LB.base.width;
      canvas.height = LB.base.height;
    }
    var g = canvas.getContext('2d');
    var dpr = LB.dpr || 1;
    var h = LB.cssH || canvas.height;

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(LB.base, 0, 0);

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawLoopBand(g, LB.plot.left, LB.plot.w, LB.view, h);

    if (!tone || !tone.duration) return;
    var rel = (tone.position() - LB.view.start) / LB.view.span;
    if (rel < 0 || rel > 1) return;
    var x = LB.plot.left + rel * LB.plot.w;
    g.fillStyle = 'rgba(255,255,255,0.72)';
    g.fillRect(x, 0, 1, h);
  }

  function lightboxLoop() {
    LB.frame = null;
    if (!LB.open) return;
    var busy = (tone && tone.playing) || LB.scrubbing;
    if (busy) {
      if (tone && tone.playing && LB.follow && LB.view) {
        var rel = (tone.position() - LB.view.start) / LB.view.span;
        if (rel < 0.04 || rel > 0.82) {
          LB.center = tone.position() + LB.view.span * 0.28;
          renderLightbox();
        } else {
          paintLightbox();
        }
      } else {
        paintLightbox();
      }
    }
    if (busy) LB.frame = window.requestAnimationFrame(lightboxLoop);
  }

  function kickLightbox() {
    if (LB.open && LB.frame === null) LB.frame = window.requestAnimationFrame(lightboxLoop);
  }

  function updateZoomLabel() {
    if (!els.zoomLabel) return;
    var z = LB.zoom;
    els.zoomLabel.textContent = (z < 10 ? (Math.round(z * 10) / 10) : Math.round(z)) + '×';
  }

  function setZoom(next, anchorRatio) {
    var before = LB.zoom;
    LB.zoom = clamp(next, MIN_ZOOM, MAX_ZOOM);
    if (LB.zoom === before) return;
    var ratio = (anchorRatio === undefined || anchorRatio === null) ? 0.5 : anchorRatio;
    var view = LB.view || lbView();
    var anchorTime = view.start + ratio * view.span;
    var span = lbDuration() / LB.zoom;
    LB.center = anchorTime + (0.5 - ratio) * span;
    renderLightbox();
    updateZoomLabel();
  }

  function seekLightbox(clientX) {
    if (!tone || !tone.duration || !LB.view || !LB.plot || !els.bigRoll) return;
    var rect = els.bigRoll.getBoundingClientRect();
    var ratio = clamp((clientX - rect.left - LB.plot.left) / LB.plot.w, 0, 1);
    tone.seek(LB.view.start + ratio * LB.view.span);
    syncTransport();
    paintLightbox();
  }

  function onLightboxWheel(event) {
    if (!LB.open || !els.bigRoll || !LB.plot) return;
    event.preventDefault();
    var rect = els.bigRoll.getBoundingClientRect();
    var ratio = clamp((event.clientX - rect.left - LB.plot.left) / LB.plot.w, 0, 1);
    setZoom(LB.zoom * (event.deltaY < 0 ? 1.4 : 1 / 1.4), ratio);
  }

  function onLightboxKey(event) {
    if (!LB.open) return;
    var key = event.key;
    if (key === 'Escape') closeLightbox();
    else if (key === '+' || key === '=') setZoom(LB.zoom * 1.6);
    else if (key === '-' || key === '_') setZoom(LB.zoom / 1.6);
    else if (key === ' ' || key === 'Spacebar') {
      var tag = (event.target && event.target.tagName) || '';
      if (tag === 'BUTTON' || tag === 'INPUT') return;
      togglePlay();
    }
    else if (key === 'ArrowRight' || key === 'ArrowLeft') {
      if (!tone) return;
      var step = key === 'ArrowRight' ? 5 : -5;
      tone.seek(clamp(tone.position() + step, 0, tone.duration));
      syncTransport();
      paintLightbox();
      kickLightbox();
    } else {
      return;
    }
    event.preventDefault();
  }

  /* ---- A/B loop ---- */

  function drawLoopBand(g, left, plotW, view, height) {
    if (!loopState.enabled || !view.span) return;
    var x1 = left + ((loopState.start - view.start) / view.span) * plotW;
    var x2 = left + ((loopState.end - view.start) / view.span) * plotW;
    if (x2 < left || x1 > left + plotW) return;
    var a = Math.max(left, x1);
    var b = Math.min(left + plotW, x2);
    g.fillStyle = 'rgba(122,166,255,0.13)';
    g.fillRect(a, 0, b - a, height);
    g.fillStyle = 'rgba(122,166,255,0.55)';
    g.fillRect(a, 0, 1, height);
    g.fillRect(b - 1, 0, 1, height);
  }

  function updateLoopUI() {
    if (!els.lbLoopText) return;
    if (loopState.enabled) {
      els.lbLoopText.textContent = '循环 ' + formatTime(loopState.start) + ' – ' + formatTime(loopState.end);
      show(els.lbLoopClear, true);
    } else {
      els.lbLoopText.textContent = '';
      show(els.lbLoopClear, false);
      pngRange = 'view';
    }
    if (els.pngRange) {
      var buttons = els.pngRange.querySelectorAll('button');
      for (var i = 0; i < buttons.length; i++) {
        var isLoop = buttons[i].getAttribute('data-range') === 'loop';
        if (isLoop) buttons[i].disabled = !loopState.enabled;
        buttons[i].classList.toggle('on', buttons[i].getAttribute('data-range') === pngRange);
      }
    }
  }

  function setLoop(start, end) {
    var duration = lbDuration();
    start = clamp(Math.min(start, end), 0, duration);
    end = clamp(Math.max(start, end), 0, duration);
    if (end - start < 0.3) {
      clearLoop();
      return false;
    }
    loopState.enabled = true;
    loopState.start = start;
    loopState.end = end;
    updateLoopUI();
    renderRollBase();
    if (LB.open) renderLightbox();
    if (tone && tone.playing && (tone.position() < start || tone.position() > end)) {
      tone.seek(start);
      syncTransport();
    }
    return true;
  }

  function clearLoop() {
    loopState.enabled = false;
    loopState.start = 0;
    loopState.end = 0;
    updateLoopUI();
    renderRollBase();
    if (LB.open) renderLightbox();
  }

  function checkLoop() {
    if (!loopState.enabled || !tone || !tone.playing) return;
    if (tone.position() >= loopState.end - 0.02) {
      tone.seek(loopState.start);
      syncTransport();
    }
  }

  function timeFromX(clientX) {
    if (!LB.view || !LB.plot || !els.bigRoll) return 0;
    var rect = els.bigRoll.getBoundingClientRect();
    var ratio = clamp((clientX - rect.left - LB.plot.left) / LB.plot.w, 0, 1);
    return LB.view.start + ratio * LB.view.span;
  }

  function exportLightboxPng() {
    if (!LB.base) return;
    try {
      var background = pngBackground();
      var theme = themeFor(background);
      var dpr = LB.dpr || 1;
      var info = rollNotes();

      // "选区" re-renders the loop range across the full width instead of the
      // current viewport; the pitch window follows whatever is in range.
      var view = LB.view;
      var rangeLabel = '';
      if (pngRange === 'loop' && loopState.enabled) {
        view = { start: loopState.start, span: Math.max(0.3, loopState.end - loopState.start), duration: LB.view.duration };
        rangeLabel = '-loop';
      }

      var legendH = 30;
      var out = document.createElement('canvas');
      out.width = LB.base.width;
      out.height = LB.base.height + Math.round(legendH * dpr);
      var g = out.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (background) {
        g.fillStyle = background;
        g.fillRect(0, 0, LB.cssW, LB.cssH + legendH);
      }
      // Redrawn from the scene rather than the live canvas, so the loop selection
      // and the playhead never end up in the exported image.
      paintRollScene(g, LB.cssW, LB.cssH, view, info, theme);
      paintExportLegend(g, LB.cssW, LB.cssH + legendH / 2, info, theme);
      out.toBlob(function (blob) {
        if (!blob) {
          setStatus('导出图片失败。');
          return;
        }
        var url = URL.createObjectURL(blob);
        var link = document.createElement('a');
        link.href = url;
        link.download = baseName() + '-roll' + rangeLabel + '.png';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        setStatus('已导出 ' + baseName() + '-roll' + rangeLabel + '.png');
      }, 'image/png');
    } catch (err) {
      setStatus('导出图片失败：' + message(err));
    }
  }

  function openLightbox() {
    if (!els.lightbox || !state.assignments) return;
    LB.open = true;
    LB.zoom = 1;
    LB.center = lbDuration() / 2;
    if (els.lightboxTitle) {
      els.lightboxTitle.textContent = (state.selected ? state.selected.title : '钢琴卷帘') + '  ·  ' + TONES[state.tone].label;
    }
    show(els.lightbox, true);
    document.body.classList.add('lightbox-open');
    updateZoomLabel();
    updateLoopUI();
    syncTransport();
    renderLightbox();
    kickLightbox();
    try { els.lightboxClose.focus(); } catch (err) { /* ignore */ }
  }

  function closeLightbox() {
    if (!LB.open) return;
    LB.open = false;
    LB.scrubbing = false;
    show(els.lightbox, false);
    document.body.classList.remove('lightbox-open');
    if (LB.frame !== null) {
      window.cancelAnimationFrame(LB.frame);
      LB.frame = null;
    }
  }

  function boot() {
    els.songInput = document.getElementById('songInput');
    if (!els.songInput) return;

    els.searchBtn = document.getElementById('searchBtn');
    els.uploadBtn = document.getElementById('uploadBtn');
    els.uploadInput = document.getElementById('uploadInput');
    els.status = document.getElementById('status');
    els.results = document.getElementById('results');
    els.resultList = document.getElementById('resultList');
    els.resultsCount = document.getElementById('resultsCount');
    els.emptyHint = document.getElementById('emptyHint');
    els.player = document.getElementById('player');
    els.selTitle = document.getElementById('selTitle');
    els.selMeta = document.getElementById('selMeta');
    els.layers = document.getElementById('layers');
    els.previewBtn = document.getElementById('previewBtn');
    els.motifBtn = document.getElementById('motifBtn');
    els.gen = document.getElementById('gen');
    els.playBtn = document.getElementById('playBtn');
    els.stopBtn = document.getElementById('stopBtn');
    els.progress = document.getElementById('progress');
    els.curTime = document.getElementById('curTime');
    els.durTime = document.getElementById('durTime');
    els.wavBtn = document.getElementById('wavBtn');
    els.midiBtn = document.getElementById('midiBtn');
    els.toneGroup = document.getElementById('toneGroup');
    els.roll = document.getElementById('roll');
    els.rollLegend = document.getElementById('rollLegend');
    els.rollExpand = document.getElementById('rollExpand');
    els.lightbox = document.getElementById('lightbox');
    els.lightboxTitle = document.getElementById('lightboxTitle');
    els.lightboxClose = document.getElementById('lightboxClose');
    els.bigRoll = document.getElementById('bigRoll');
    els.zoomIn = document.getElementById('zoomIn');
    els.zoomOut = document.getElementById('zoomOut');
    els.zoomLabel = document.getElementById('zoomLabel');
    els.followBtn = document.getElementById('followBtn');
    els.lightboxLegend = document.getElementById('lightboxLegend');
    els.lbMode = document.getElementById('lbMode');
    els.lbLoopText = document.getElementById('lbLoopText');
    els.lbLoopClear = document.getElementById('lbLoopClear');
    els.pngBtn = document.getElementById('pngBtn');
    els.lbPlayBtn = document.getElementById('lbPlayBtn');
    els.lbStopBtn = document.getElementById('lbStopBtn');
    els.lbTime = document.getElementById('lbTime');
    els.pngBg = document.getElementById('pngBg');
    els.pngBgColor = document.getElementById('pngBgColor');
    els.pngRange = document.getElementById('pngRange');
    els.lbTones = document.getElementById('lbTones');
    els.volume = document.getElementById('volume');
    els.lbVolume = document.getElementById('lbVolume');

    els.searchBtn.addEventListener('click', function () { doSearch(); });
    els.songInput.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') doSearch();
    });
    els.uploadBtn.addEventListener('click', function () { els.uploadInput.click(); });
    els.uploadInput.addEventListener('change', handleUpload);
    els.previewBtn.addEventListener('click', togglePreview);
    els.motifBtn.addEventListener('click', generateMotif);
    els.playBtn.addEventListener('click', togglePlay);
    els.stopBtn.addEventListener('click', function () {
      if (tone) { tone.stop(); }
      setPreview(false);
      syncTransport();
    });
    els.wavBtn.addEventListener('click', function () { saveWav(); });
    els.midiBtn.addEventListener('click', saveMidi);

    if (els.toneGroup) {
      var buttons = els.toneGroup.querySelectorAll('button');
      for (var i = 0; i < buttons.length; i++) {
        (function (button) {
          button.addEventListener('click', function () { changeTone(button.getAttribute('data-tone')); });
        })(buttons[i]);
      }
    }
    updateToneButtons();
    updateVolumeUI();

    var volumeSliders = [els.volume, els.lbVolume];
    for (var v = 0; v < volumeSliders.length; v++) {
      if (!volumeSliders[v]) continue;
      volumeSliders[v].addEventListener('input', function (event) {
        setMasterVolume(Number(event.target.value) / 100);
      });
    }

    els.progress.addEventListener('input', function () {
      seeking = true;
      if (tone && tone.duration) {
        els.curTime.textContent = formatTime((Number(els.progress.value) / 1000) * tone.duration);
      }
    });
    els.progress.addEventListener('change', function () {
      if (tone && tone.duration) tone.seek((Number(els.progress.value) / 1000) * tone.duration);
      seeking = false;
    });

    if (els.roll) {
      els.roll.addEventListener('pointerdown', function (event) {
        if (!tone || !tone.duration) return;
        rollDragging = true;
        try { els.roll.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
        seekRoll(event.clientX);
      });
      els.roll.addEventListener('pointermove', function (event) {
        if (rollDragging) seekRoll(event.clientX);
      });
      els.roll.addEventListener('pointerup', function () { rollDragging = false; });
      els.roll.addEventListener('pointercancel', function () { rollDragging = false; });
      els.roll.addEventListener('dblclick', function () { openLightbox(); });
    }

    if (els.rollExpand) {
      els.rollExpand.addEventListener('click', function (event) {
        event.stopPropagation();
        openLightbox();
      });
    }

    if (els.lightbox) {
      els.lightbox.addEventListener('click', function (event) {
        if (event.target === els.lightbox) closeLightbox();
      });
      els.bigRoll.addEventListener('pointerdown', function (event) {
        try { els.bigRoll.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
        if (lbMode === 'loop' || event.shiftKey) {
          LB.selecting = true;
          LB.selStart = timeFromX(event.clientX);
          LB.selEnd = LB.selStart;
        } else {
          LB.scrubbing = true;
          seekLightbox(event.clientX);
        }
        kickLightbox();
      });
      els.bigRoll.addEventListener('pointermove', function (event) {
        if (LB.selecting) {
          LB.selEnd = timeFromX(event.clientX);
          setLoop(LB.selStart, LB.selEnd);
          return;
        }
        if (LB.scrubbing) {
          seekLightbox(event.clientX);
          kickLightbox();
        }
      });
      els.bigRoll.addEventListener('pointerup', function () {
        if (LB.selecting) {
          LB.selecting = false;
          if (!loopState.enabled) clearLoop();
          else if (tone) { tone.seek(loopState.start); syncTransport(); }
        }
        LB.scrubbing = false;
      });
      els.bigRoll.addEventListener('pointercancel', function () {
        LB.scrubbing = false;
        LB.selecting = false;
      });
      els.lbLoopClear.addEventListener('click', clearLoop);
      var modeButtons = els.lbMode.querySelectorAll('button');
      for (var m = 0; m < modeButtons.length; m++) {
        (function (button) {
          button.addEventListener('click', function () {
            lbMode = button.getAttribute('data-mode');
            var all = els.lbMode.querySelectorAll('button');
            for (var b = 0; b < all.length; b++) {
              all[b].classList.toggle('on', all[b] === button);
            }
          });
        })(modeButtons[m]);
      }
      els.pngBtn.addEventListener('click', exportLightboxPng);
      els.lbPlayBtn.addEventListener('click', togglePlay);
      els.lbStopBtn.addEventListener('click', function () {
        if (tone) tone.stop();
        setPreview(false);
        syncTransport();
        paintLightbox();
      });
      var bgButtons = els.pngBg.querySelectorAll('button');
      for (var q = 0; q < bgButtons.length; q++) {
        (function (button) {
          button.addEventListener('click', function () {
            pngBg.mode = button.getAttribute('data-bg');
            var all = els.pngBg.querySelectorAll('button');
            for (var b = 0; b < all.length; b++) all[b].classList.toggle('on', all[b] === button);
          });
        })(bgButtons[q]);
      }
      var rangeButtons = els.pngRange.querySelectorAll('button');
      for (var r = 0; r < rangeButtons.length; r++) {
        (function (button) {
          button.addEventListener('click', function () {
            if (button.disabled) return;
            pngRange = button.getAttribute('data-range');
            updateLoopUI();
          });
        })(rangeButtons[r]);
      }
      var lbToneButtons = els.lbTones.querySelectorAll('button');
      for (var z = 0; z < lbToneButtons.length; z++) {
        (function (button) {
          button.addEventListener('click', function () { changeTone(button.getAttribute('data-tone')); });
        })(lbToneButtons[z]);
      }
      els.pngBgColor.addEventListener('input', function () {
        pngBg.mode = 'custom';
        pngBg.color = els.pngBgColor.value;
        var all = els.pngBg.querySelectorAll('button');
        for (var b = 0; b < all.length; b++) all[b].classList.remove('on');
      });
      els.bigRoll.addEventListener('wheel', onLightboxWheel, { passive: false });
      els.lightboxClose.addEventListener('click', closeLightbox);
      els.zoomIn.addEventListener('click', function () { setZoom(LB.zoom * 2); });
      els.zoomOut.addEventListener('click', function () { setZoom(LB.zoom / 2); });
      els.followBtn.addEventListener('click', function () {
        LB.follow = !LB.follow;
        els.followBtn.classList.toggle('on', LB.follow);
      });
      document.addEventListener('keydown', onLightboxKey);
    }

    window.addEventListener('resize', function () {
      renderRollBase();
      paintRoll();
      if (LB.open) renderLightbox();
    });

    ticker = window.setInterval(function () {
      if (tone && tone.playing) syncTransport();
    }, 200);

    if (!ENGINES) {
      setStatus('引擎模块 engines.js 未加载，无法发声。');
    }
  }

  var api = {
    parseMidi: parseMidi,
    assignRoles: assignRoles,
    makeMotif: makeMotif,
    flatten: flatten,
    describeLayers: describeLayers,
    extractChords: extractChords,
    noteEventsToMidiBytes: noteEventsToMidiBytes,
    assignmentsToMidiBytes: assignmentsToMidiBytes,
    audioBufferToWav: audioBufferToWav,
    renderLabWav: renderLabWav,
    TONES: TONES
  };

  if (typeof window !== 'undefined') {
    window.MotifCore = api;
    window.motif = api;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})();
