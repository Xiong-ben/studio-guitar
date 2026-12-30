/**
 * Zero-dependency Standard MIDI File (.mid) parser,
 * Numbered Notation (简谱) parser, and Chord Sheet (和弦谱) parser.
 */
(function (global) {
  'use strict';

  const WHITE_KEY_PCS = new Set([0, 2, 4, 5, 7, 9, 11]);
  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const DEGREE_TO_SEMITONE = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11 };

  function midiToName(midi) {
    const octave = Math.floor(midi / 12) - 1;
    return NOTE_NAMES[((midi % 12) + 12) % 12] + octave;
  }

  /**
   * Standard Guitar Chord Voicings Library
   * frets: [6th(E), 5th(A), 4th(D), 3rd(G), 2nd(B), 1st(e)], -1 = muted
   * bass: 0-based string index of root bass note
   */
  const CHORD_LIBRARY = {
    'C':    { name: 'C',    frets: [-1, 3, 2, 0, 1, 0], bass: 1, label: '大三' },
    'G':    { name: 'G',    frets: [3, 2, 0, 0, 0, 3],  bass: 0, label: '大三' },
    'Am':   { name: 'Am',   frets: [-1, 0, 2, 2, 1, 0], bass: 1, label: '小三' },
    'Em':   { name: 'Em',   frets: [0, 2, 2, 0, 0, 0],  bass: 0, label: '小三' },
    'F':    { name: 'F',    frets: [1, 3, 3, 2, 1, 1],  bass: 0, label: '大三' },
    'Fmaj7':{ name: 'Fmaj7',frets: [-1, -1, 3, 2, 1, 0],bass: 2, label: '大七' },
    'Dm':   { name: 'Dm',   frets: [-1, -1, 0, 2, 3, 1],bass: 2, label: '小三' },
    'Dm7':  { name: 'Dm7',  frets: [-1, -1, 0, 2, 1, 1],bass: 2, label: '小七' },
    'E':    { name: 'E',    frets: [0, 2, 2, 1, 0, 0],  bass: 0, label: '大三' },
    'E7':   { name: 'E7',   frets: [0, 2, 0, 1, 0, 0],  bass: 0, label: '属七' },
    'G7':   { name: 'G7',   frets: [3, 2, 0, 0, 0, 1],  bass: 0, label: '属七' },
    'D':    { name: 'D',    frets: [-1, -1, 0, 2, 3, 2],bass: 2, label: '大三' },
    'D7':   { name: 'D7',   frets: [-1, -1, 0, 2, 1, 2],bass: 2, label: '属七' },
    'A':    { name: 'A',    frets: [-1, 0, 2, 2, 2, 0], bass: 1, label: '大三' },
    'A7':   { name: 'A7',   frets: [-1, 0, 2, 0, 2, 0], bass: 1, label: '属七' },
    'Bm':   { name: 'Bm',   frets: [-1, 2, 4, 4, 3, 2], bass: 1, label: '小三' },
    'Bm7':  { name: 'Bm7',  frets: [-1, 2, 0, 2, 0, 2], bass: 1, label: '小七' },
    'F#m':  { name: 'F#m',  frets: [2, 4, 4, 2, 2, 2],  bass: 0, label: '小三' },
    'Cadd9':{ name: 'Cadd9',frets: [-1, 3, 2, 0, 3, 3], bass: 1, label: '加九' },
    'Am7':  { name: 'Am7',  frets: [-1, 0, 2, 0, 1, 0], bass: 1, label: '小七' },
    'Em7':  { name: 'Em7',  frets: [0, 2, 2, 0, 3, 0],  bass: 0, label: '小七' },
    'Cmaj7':{ name: 'Cmaj7',frets: [-1, 3, 2, 0, 0, 0], bass: 1, label: '大七' },
    'Bb':   { name: 'Bb',   frets: [-1, 1, 3, 3, 3, 1], bass: 1, label: '大三' },
    'Fm':   { name: 'Fm',   frets: [1, 3, 3, 1, 1, 1],  bass: 0, label: '小三' }
  };

  function resolveChord(name) {
    if (!name) return CHORD_LIBRARY['C'];
    const clean = name.trim();
    if (CHORD_LIBRARY[clean]) return CHORD_LIBRARY[clean];
    // Case-insensitive match
    const lower = clean.toLowerCase();
    for (const k of Object.keys(CHORD_LIBRARY)) {
      if (k.toLowerCase() === lower) return CHORD_LIBRARY[k];
    }
    return null;
  }

  // ========== 1. Standard MIDI File Parser ==========
  function parseMidiArrayBuffer(arrayBuffer, fileName = 'Imported MIDI') {
    const view = new DataView(arrayBuffer);
    let pos = 0;

    function readStr(len) {
      let s = '';
      for (let i = 0; i < len; i++) s += String.fromCharCode(view.getUint8(pos++));
      return s;
    }
    function readU32() { const v = view.getUint32(pos); pos += 4; return v; }
    function readU16() { const v = view.getUint16(pos); pos += 2; return v; }
    function readU8() { return view.getUint8(pos++); }
    function readVLQ() {
      let val = 0;
      while (true) {
        const b = readU8();
        val = (val << 7) | (b & 0x7f);
        if ((b & 0x80) === 0) break;
      }
      return val;
    }

    if (readStr(4) !== 'MThd') {
      throw new Error('不是有效的 MIDI (.mid) 文件（缺少 MThd 文件头）');
    }
    const headerLen = readU32();
    const format = readU16();
    const numTracks = readU16();
    const division = readU16();
    if (headerLen > 6) pos += headerLen - 6;

    const tpq = (division & 0x8000) ? 480 : division;
    const tempoEvents = [{ tick: 0, usPerBeat: 500000 }]; // Default 120 BPM
    const rawTracks = [];

    for (let t = 0; t < numTracks && pos < view.byteLength; t++) {
      const chunkId = readStr(4);
      const chunkLen = readU32();
      const chunkEnd = Math.min(view.byteLength, pos + chunkLen);
      if (chunkId !== 'MTrk') {
        pos = chunkEnd;
        continue;
      }

      let tick = 0;
      let runningStatus = 0;
      let trackName = `音轨 ${t + 1}`;
      const activeNotes = new Map(); // key: ch*128+note -> {tick, vel, ch, midi}
      const notes = [];
      let percussionCount = 0;

      while (pos < chunkEnd) {
        const delta = readVLQ();
        tick += delta;
        if (pos >= chunkEnd) break;

        let status = view.getUint8(pos);
        if (status < 0x80) {
          status = runningStatus;
        } else {
          pos++;
          if (status < 0xF0) runningStatus = status;
        }

        if (status === 0xFF) {
          // Meta event
          const metaType = readU8();
          const len = readVLQ();
          if (metaType === 0x51 && len === 3) {
            const us = (view.getUint8(pos) << 16) | (view.getUint8(pos + 1) << 8) | view.getUint8(pos + 2);
            tempoEvents.push({ tick, usPerBeat: us });
          } else if (metaType === 0x03 && len > 0) {
            let name = '';
            for (let i = 0; i < len && pos + i < chunkEnd; i++) {
              const c = view.getUint8(pos + i);
              if (c >= 32 && c <= 126) name += String.fromCharCode(c);
            }
            if (name.trim()) trackName = name.trim();
          }
          pos += len;
        } else if (status === 0xF0 || status === 0xF7) {
          const len = readVLQ();
          pos += len;
        } else {
          const type = status & 0xF0;
          const ch = status & 0x0F;
          if (type === 0x90 || type === 0x80) {
            const midi = readU8();
            const vel = readU8();
            if (ch === 9) {
              percussionCount++;
              continue;
            }
            const key = ch * 128 + midi;
            if (type === 0x90 && vel > 0) {
              if (activeNotes.has(key)) {
                const prev = activeNotes.get(key);
                notes.push({
                  midi: prev.midi,
                  startTick: prev.tick,
                  endTick: Math.max(prev.tick + 1, tick),
                  velocity: prev.vel / 127
                });
              }
              activeNotes.set(key, { tick, vel, ch, midi });
            } else {
              const prev = activeNotes.get(key);
              if (prev) {
                notes.push({
                  midi: prev.midi,
                  startTick: prev.tick,
                  endTick: Math.max(prev.tick + 1, tick),
                  velocity: prev.vel / 127
                });
                activeNotes.delete(key);
              }
            }
          } else if (type === 0xA0 || type === 0xB0 || type === 0xE0) {
            pos += 2;
          } else if (type === 0xC0 || type === 0xD0) {
            pos += 1;
          }
        }
      }

      // Close hanging notes
      for (const prev of activeNotes.values()) {
        notes.push({
          midi: prev.midi,
          startTick: prev.tick,
          endTick: prev.tick + tpq,
          velocity: prev.vel / 127
        });
      }

      pos = chunkEnd;
      if (notes.length > 0) {
        notes.sort((a, b) => a.startTick - b.startTick || b.midi - a.midi);
        rawTracks.push({
          index: rawTracks.length,
          name: trackName,
          notes,
          percussionCount
        });
      }
    }

    if (rawTracks.length === 0) {
      throw new Error('MIDI 文件里没有解析到可用的旋律音符');
    }

    // Build tick -> seconds map from tempoEvents
    tempoEvents.sort((a, b) => a.tick - b.tick);
    const mergedTempos = [];
    for (const te of tempoEvents) {
      if (mergedTempos.length && mergedTempos[mergedTempos.length - 1].tick === te.tick) {
        mergedTempos[mergedTempos.length - 1] = te;
      } else {
        mergedTempos.push(te);
      }
    }

    let accSec = 0;
    let lastTick = 0;
    let lastUs = mergedTempos[0].usPerBeat;
    const tempoSegments = [{ tick: 0, sec: 0, usPerBeat: lastUs }];
    for (let i = 1; i < mergedTempos.length; i++) {
      const te = mergedTempos[i];
      accSec += ((te.tick - lastTick) / tpq) * (lastUs / 1e6);
      lastTick = te.tick;
      lastUs = te.usPerBeat;
      tempoSegments.push({ tick: te.tick, sec: accSec, usPerBeat: lastUs });
    }

    function tickToSec(tk) {
      let seg = tempoSegments[0];
      for (let i = 1; i < tempoSegments.length; i++) {
        if (tempoSegments[i].tick <= tk) seg = tempoSegments[i];
        else break;
      }
      return seg.sec + ((tk - seg.tick) / tpq) * (seg.usPerBeat / 1e6);
    }

    // Convert notes to seconds and compute melody heuristics
    const tracks = rawTracks.map((tr) => {
      const timed = tr.notes.map((n) => {
        const time = tickToSec(n.startTick);
        const end = tickToSec(n.endTick);
        return {
          midi: n.midi,
          time,
          duration: Math.max(0.12, end - time),
          velocity: n.velocity
        };
      });
      let sumMidi = 0;
      let simultaneous = 0;
      for (let i = 0; i < timed.length; i++) {
        sumMidi += timed[i].midi;
        if (i > 0 && Math.abs(timed[i].time - timed[i - 1].time) < 0.03) simultaneous++;
      }
      const avgMidi = sumMidi / timed.length;
      const monoRatio = 1 - simultaneous / Math.max(1, timed.length);
      // Melody score: prefers mid-high pitch (55..82), reasonable count, and monophonic lead
      const pitchScore = avgMidi >= 56 && avgMidi <= 84 ? 1.0 : 0.45;
      const countScore = Math.min(1, timed.length / 40);
      const melodyScore = pitchScore * 40 + monoRatio * 35 + countScore * 25;
      return {
        index: tr.index,
        name: tr.name,
        noteCount: timed.length,
        avgMidi: Math.round(avgMidi),
        melodyScore,
        notes: timed
      };
    });

    // Pick best default lead track
    let bestLeadIdx = 0;
    for (let i = 1; i < tracks.length; i++) {
      if (tracks[i].melodyScore > tracks[bestLeadIdx].melodyScore) bestLeadIdx = i;
    }

    const bpm = Math.round(60e6 / mergedTempos[0].usPerBeat);
    const title = fileName.replace(/\.(mid|midi)$/i, '');

    return { title, bpm, format, tracks, bestLeadIdx };
  }

  /**
   * Build a playable song object from a parsed MIDI file with selected lead track
   * and optional smart transpose (to fit C3..B5 white keys comfortably).
   */
  function buildMidiPlayableSong(parsedMidi, leadTrackIndex, autoTransposeWhite = true) {
    const leadTrack = parsedMidi.tracks[leadTrackIndex] || parsedMidi.tracks[0];
    // For polyphonic lead tracks (e.g., solo piano MIDI), keep top melody voice when notes collide within 30ms
    const rawLead = leadTrack.notes.slice().sort((a, b) => a.time - b.time || b.midi - a.midi);
    const leadNotes = [];
    const extraAccomp = [];
    for (const n of rawLead) {
      const last = leadNotes[leadNotes.length - 1];
      if (last && Math.abs(n.time - last.time) < 0.035) {
        if (n.midi > last.midi) {
          extraAccomp.push(last);
          leadNotes[leadNotes.length - 1] = n;
        } else {
          extraAccomp.push(n);
        }
      } else {
        leadNotes.push(n);
      }
    }

    // Collect backing tracks
    const accompNotes = extraAccomp.slice();
    for (let i = 0; i < parsedMidi.tracks.length; i++) {
      if (i === leadTrackIndex) continue;
      for (const n of parsedMidi.tracks[i].notes) {
        accompNotes.push(n);
      }
    }
    accompNotes.sort((a, b) => a.time - b.time);

    // Find optimal transpose shift
    let bestShift = 0;
    if (autoTransposeWhite && leadNotes.length > 0) {
      let bestWhiteScore = -1;
      for (let s = -6; s <= 5; s++) {
        let whiteCount = 0;
        for (const n of leadNotes) {
          const pc = ((n.midi + s) % 12 + 12) % 12;
          if (WHITE_KEY_PCS.has(pc)) whiteCount++;
        }
        if (whiteCount > bestWhiteScore) {
          bestWhiteScore = whiteCount;
          bestShift = s;
        }
      }
    }

    // Center octaves into comfortable guitar playable range (C3=48 .. B5=83, center ~66)
    let avg = 64;
    if (leadNotes.length > 0) {
      avg = leadNotes.reduce((a, n) => a + (n.midi + bestShift), 0) / leadNotes.length;
    }
    let octaveShift = 0;
    while (avg + octaveShift < 57) octaveShift += 12;
    while (avg + octaveShift > 74) octaveShift -= 12;

    const totalShift = bestShift + octaveShift;

    // Normalize start time so song begins at t = 1.2s (gives smooth lead-in)
    let minTime = Infinity;
    for (const n of leadNotes) if (n.time < minTime) minTime = n.time;
    for (const n of accompNotes) if (n.time < minTime) minTime = n.time;
    if (!isFinite(minTime)) minTime = 0;
    const offset = 1.2 - minTime;

    const finalLead = leadNotes.map((n) => ({
      midi: clampToPlayable(n.midi + totalShift),
      time: +(n.time + offset).toFixed(3),
      duration: +n.duration.toFixed(3),
      velocity: n.velocity
    }));

    const finalAccomp = accompNotes.map((n) => ({
      midi: Math.max(36, Math.min(88, n.midi + totalShift)),
      time: +(n.time + offset).toFixed(3),
      duration: +n.duration.toFixed(3),
      velocity: n.velocity
    }));

    const maxTime = Math.max(
      finalLead.length ? finalLead[finalLead.length - 1].time + 1.5 : 4,
      finalAccomp.length ? finalAccomp[finalAccomp.length - 1].time + 1.0 : 4
    );

    return {
      id: 'midi-' + Date.now(),
      title: parsedMidi.title,
      artist: `MIDI 导入 · 移调 ${totalShift >= 0 ? '+' : ''}${totalShift} 半音`,
      mode: 'melody',
      bpm: parsedMidi.bpm || 100,
      difficulty: 'MIDI',
      notes: finalLead,
      accomp: finalAccomp,
      duration: maxTime,
      transposeShift: totalShift,
      isCustom: true
    };
  }

  function clampToPlayable(midi) {
    let m = midi;
    while (m < 48) m += 12;
    while (m > 83) m -= 12;
    return m;
  }

  // ========== 2. Numbered Notation (简谱) Parser ==========
  /**
   * Parses intuitive Chinese Jianpu text:
   *  1..7 = middle octave (C4..B4)
   *  (1) or +1 or 1' = high octave (C5..B5)
   *  [1] or -1 or 1, = low octave (C3..B3)
   *  #4 / b7 = sharp / flat
   *  - = extend previous note by 1 beat
   *  / = half beat (eighth note), e.g. 1/ 2/ or 1_ 2_
   *  . = dotted note (1.5x) when after a digit like 3.
   *  0 = rest
   *  | = barline (ignored)
   */
  function parseJianpuText(text, title = '自定义简谱', bpm = 96) {
    const beatSec = 60 / Math.max(40, Math.min(200, bpm));
    // Normalize brackets & punctuation
    const clean = text
      .replace(/[｜]/g, '|')
      .replace(/[（]/g, '(')
      .replace(/[）]/g, ')')
      .replace(/[【\[]/g, '[')
      .replace(/[】\]]/g, ']')
      .replace(/,/g, ',')
      .replace(/\r/g, '\n');

    const tokens = clean.split(/[\s|]+/).filter(Boolean);
    const notes = [];
    let curTime = 1.0;

    for (const rawTok of tokens) {
      let tok = rawTok.trim();
      if (!tok || tok === '|') continue;

      // Sustain dash
      if (/^-+$/.test(tok)) {
        const extraBeats = tok.length;
        if (notes.length > 0) {
          notes[notes.length - 1].duration += extraBeats * beatSec;
        }
        curTime += extraBeats * beatSec;
        continue;
      }

      // Rest
      if (/^0+[/.]?$/.test(tok)) {
        let mult = 1;
        if (tok.includes('/')) mult = 0.5;
        else if (tok.includes('.')) mult = 1.5;
        curTime += beatSec * mult;
        continue;
      }

      // Parse octave wrappers: (1), [1], +1, -1, 1', 1,
      let octaveOffset = 0;
      if (tok.startsWith('(') && tok.endsWith(')')) {
        octaveOffset = 12;
        tok = tok.slice(1, -1);
      } else if (tok.startsWith('[') && tok.endsWith(']')) {
        octaveOffset = -12;
        tok = tok.slice(1, -1);
      }

      // Duration suffix: / or _ (half), . (dotted 1.5x)
      let durBeats = 1;
      if (tok.endsWith('/') || tok.endsWith('_')) {
        durBeats = 0.5;
        tok = tok.slice(0, -1);
      } else if (tok.endsWith('..')) {
        durBeats = 1.75;
        tok = tok.slice(0, -2);
      } else if (tok.endsWith('.') && /^[+\-#b]?[1-7][',]*\.$/.test(tok)) {
        durBeats = 1.5;
        tok = tok.slice(0, -1);
      }

      // Inline octave markers
      while (tok.startsWith('+') || tok.startsWith('^')) {
        octaveOffset += 12;
        tok = tok.slice(1);
      }
      while (tok.startsWith('-')) {
        octaveOffset -= 12;
        tok = tok.slice(1);
      }
      while (tok.endsWith("'")) {
        octaveOffset += 12;
        tok = tok.slice(0, -1);
      }
      while (tok.endsWith(',')) {
        octaveOffset -= 12;
        tok = tok.slice(0, -1);
      }

      // Accidental
      let accidental = 0;
      if (tok.startsWith('#') || tok.startsWith('♯')) {
        accidental = 1;
        tok = tok.slice(1);
      } else if (tok.startsWith('b') || tok.startsWith('♭')) {
        accidental = -1;
        tok = tok.slice(1);
      }

      // Check inline trailing dashes like 5--
      let trailingDash = 0;
      while (tok.endsWith('-')) {
        trailingDash++;
        tok = tok.slice(0, -1);
      }

      const deg = parseInt(tok, 10);
      if (deg >= 1 && deg <= 7) {
        const midi = clampToPlayable(60 + DEGREE_TO_SEMITONE[deg] + accidental + octaveOffset);
        const totalBeats = durBeats + trailingDash;
        notes.push({
          midi,
          time: +curTime.toFixed(3),
          duration: +(totalBeats * beatSec * 0.95).toFixed(3),
          velocity: 0.86
        });
        curTime += totalBeats * beatSec;
      }
    }

    if (notes.length === 0) {
      throw new Error('没有识别到有效音符，请使用 1–7 数字简谱（高音用 +1 或 (1)，低音用 -1 或 [1]）');
    }

    return {
      id: 'jianpu-' + Date.now(),
      title: title.trim() || '自定义简谱',
      artist: '自定义简谱',
      mode: 'melody',
      bpm,
      difficulty: '自定义',
      notes,
      accomp: [],
      duration: +(curTime + 1.5).toFixed(2),
      rawText: text,
      isCustom: true
    };
  }

  // ========== 3. Chord Sheet Parser ==========
  /**
   * Parses chord progression text like "C | G | Am | Em | F | C | F | G"
   * and expands each bar with the chosen rhythm pattern ('strum-folk', 'arp-5323', 'strum-rock').
   */
  function buildChordEvents(chordNames, bpm = 88, patternType = 'arp-5323') {
    const beatSec = 60 / Math.max(48, Math.min(180, bpm));
    const events = [];
    let t = 1.2;

    for (const rawName of chordNames) {
      const chord = resolveChord(rawName) || CHORD_LIBRARY['C'];
      const bassStr = chord.bass; // 0=6th, 1=5th, 2=4th

      if (patternType === 'arp-5323') {
        // Classic 8-eighth-note fingerpicking: Bass - 3 - 2 - 3 - 1 - 3 - 2 - 3
        // stringIndex: 0=6th, 1=5th, 2=4th, 3=3rd(G), 4=2nd(B), 5=1st(e)
        const seq = [bassStr, 3, 4, 3, 5, 3, 4, 3];
        for (let i = 0; i < seq.length; i++) {
          events.push({
            time: +(t + i * beatSec * 0.5).toFixed(3),
            chord: chord.name,
            action: 'pluck',
            stringIndex: seq[i],
            label: `${chord.name} · ${6 - seq[i]}弦`
          });
        }
        t += beatSec * 4;
      } else if (patternType === 'strum-folk') {
        // Folk strum: Down(0), Down(1), Up(1.5), Up(2.5), Down(3), Up(3.5)
        const hits = [
          { beat: 0, action: 'down', label: '↓' },
          { beat: 1, action: 'down', label: '↓' },
          { beat: 1.5, action: 'up', label: '↑' },
          { beat: 2.5, action: 'up', label: '↑' },
          { beat: 3, action: 'down', label: '↓' },
          { beat: 3.5, action: 'up', label: '↑' }
        ];
        for (const h of hits) {
          events.push({
            time: +(t + h.beat * beatSec).toFixed(3),
            chord: chord.name,
            action: h.action,
            label: `${chord.name} ${h.label}`
          });
        }
        t += beatSec * 4;
      } else {
        // Rock / Pop punchy strum with choke
        const hits = [
          { beat: 0, action: 'down', label: '↓' },
          { beat: 1, action: 'choke', label: '×' },
          { beat: 1.5, action: 'down', label: '↓' },
          { beat: 2, action: 'up', label: '↑' },
          { beat: 3, action: 'choke', label: '×' },
          { beat: 3.5, action: 'up', label: '↑' }
        ];
        for (const h of hits) {
          events.push({
            time: +(t + h.beat * beatSec).toFixed(3),
            chord: chord.name,
            action: h.action,
            label: `${chord.name} ${h.label}`
          });
        }
        t += beatSec * 4;
      }
    }

    const uniqueChords = [];
    for (const c of chordNames) {
      const resolved = resolveChord(c);
      if (resolved && !uniqueChords.includes(resolved.name)) uniqueChords.push(resolved.name);
    }

    return {
      events,
      chords: uniqueChords.length ? uniqueChords : ['C', 'G', 'Am', 'F'],
      duration: +(t + 1.2).toFixed(2)
    };
  }

  function parseChordSheetText(text, title = '自定义和弦谱', bpm = 86, patternType = 'strum-folk') {
    const tokens = text
      .replace(/[｜|,，\n\r]+/g, ' ')
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const validChords = [];
    for (const tok of tokens) {
      const c = resolveChord(tok);
      if (c) validChords.push(c.name);
    }

    if (validChords.length === 0) {
      throw new Error('没有识别到有效和弦，请输入如 C G Am Em F C F G 的和弦走向');
    }

    const built = buildChordEvents(validChords, bpm, patternType);
    return {
      id: 'chord-' + Date.now(),
      title: title.trim() || '自定义和弦谱',
      artist: '自定义和弦谱',
      mode: 'chord',
      bpm,
      difficulty: '自定义',
      patternType,
      chordSequence: validChords,
      chords: built.chords,
      events: built.events,
      duration: built.duration,
      rawText: text,
      isCustom: true
    };
  }

  global.StudioMusicParser = {
    CHORD_LIBRARY,
    resolveChord,
    midiToName,
    parseMidiArrayBuffer,
    buildMidiPlayableSong,
    parseJianpuText,
    buildChordEvents,
    parseChordSheetText
  };
})(window);
