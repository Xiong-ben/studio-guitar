/**
 * Studio Guitar Main Controller
 * - Real-time first-person held guitar Canvas renderer (Acoustic Steel & Electric body corner,
 *   animated vibrating 6 strings, physical sliding Capo, live fret/chord finger lighting, mouse strumming)
 * - Dual playing modes: Fingerstyle Melody (3-row Jianpu / Chromatic layout) & Chord Strum/Arpeggio
 * - Smooth scrolling guidance canvas with "Wait-for-Note" learning mode & MIDI backing accompaniment
 * - Ambient studio reactive lighting (drum kit acrylic glow, amp & sunlight response)
 * - Custom song persistence via localStorage & WAV recording export
 */
(function () {
  'use strict';

  const engine = new window.StudioAudioEngine();
  const Parser = window.StudioMusicParser;
  const Builtins = window.STUDIO_BUILTIN_SONGS;
  const TUNING = window.GUITAR_STANDARD_TUNING; // [40, 45, 50, 55, 59, 64]

  const STORAGE_KEY = 'studio_guitar_custom_songs_v1';

  // ========== Keyboard Layouts ==========
  // Layout 1: 3-row Jianpu White Keys (21 natural notes: C3..B5; hold Shift for # sharp)
  const JIANPU_ROWS = [
    {
      label: '高音',
      octave: 5,
      color: '#93cfa6',
      keys: [
        { code: 'KeyQ', char: 'Q', degree: '+1', midi: 72 },
        { code: 'KeyW', char: 'W', degree: '+2', midi: 74 },
        { code: 'KeyE', char: 'E', degree: '+3', midi: 76 },
        { code: 'KeyR', char: 'R', degree: '+4', midi: 77 },
        { code: 'KeyT', char: 'T', degree: '+5', midi: 79 },
        { code: 'KeyY', char: 'Y', degree: '+6', midi: 81 },
        { code: 'KeyU', char: 'U', degree: '+7', midi: 83 }
      ]
    },
    {
      label: '中音',
      octave: 4,
      color: '#f2b75b',
      keys: [
        { code: 'KeyA', char: 'A', degree: '1', midi: 60 },
        { code: 'KeyS', char: 'S', degree: '2', midi: 62 },
        { code: 'KeyD', char: 'D', degree: '3', midi: 64 },
        { code: 'KeyF', char: 'F', degree: '4', midi: 65 },
        { code: 'KeyG', char: 'G', degree: '5', midi: 67 },
        { code: 'KeyH', char: 'H', degree: '6', midi: 69 },
        { code: 'KeyJ', char: 'J', degree: '7', midi: 71 }
      ]
    },
    {
      label: '低音',
      octave: 3,
      color: '#e58e6d',
      keys: [
        { code: 'KeyZ', char: 'Z', degree: '-1', midi: 48 },
        { code: 'KeyX', char: 'X', degree: '-2', midi: 50 },
        { code: 'KeyC', char: 'C', degree: '-3', midi: 52 },
        { code: 'KeyV', char: 'V', degree: '-4', midi: 53 },
        { code: 'KeyB', char: 'B', degree: '-5', midi: 55 },
        { code: 'KeyN', char: 'N', degree: '-6', midi: 57 },
        { code: 'KeyM', char: 'M', degree: '-7', midi: 59 }
      ]
    }
  ];

  // Layout 2: Chromatic 2.5-octave piano-style keys (C4..G5 upper + C3..B3 lower with all sharps)
  const CHROMATIC_KEYS = [
    // Upper octave (C4..G5)
    { code: 'KeyQ', char: 'Q', label: 'C4', midi: 60, black: false, row: 0 },
    { code: 'Digit2', char: '2', label: 'C#', midi: 61, black: true, row: 0 },
    { code: 'KeyW', char: 'W', label: 'D4', midi: 62, black: false, row: 0 },
    { code: 'Digit3', char: '3', label: 'D#', midi: 63, black: true, row: 0 },
    { code: 'KeyE', char: 'E', label: 'E4', midi: 64, black: false, row: 0 },
    { code: 'KeyR', char: 'R', label: 'F4', midi: 65, black: false, row: 0 },
    { code: 'Digit5', char: '5', label: 'F#', midi: 66, black: true, row: 0 },
    { code: 'KeyT', char: 'T', label: 'G4', midi: 67, black: false, row: 0 },
    { code: 'Digit6', char: '6', label: 'G#', midi: 68, black: true, row: 0 },
    { code: 'KeyY', char: 'Y', label: 'A4', midi: 69, black: false, row: 0 },
    { code: 'Digit7', char: '7', label: 'A#', midi: 70, black: true, row: 0 },
    { code: 'KeyU', char: 'U', label: 'B4', midi: 71, black: false, row: 0 },
    { code: 'KeyI', char: 'I', label: 'C5', midi: 72, black: false, row: 0 },
    { code: 'Digit9', char: '9', label: 'C#5', midi: 73, black: true, row: 0 },
    { code: 'KeyO', char: 'O', label: 'D5', midi: 74, black: false, row: 0 },
    { code: 'Digit0', char: '0', label: 'D#5', midi: 75, black: true, row: 0 },
    { code: 'KeyP', char: 'P', label: 'E5', midi: 76, black: false, row: 0 },
    { code: 'BracketLeft', char: '[', label: 'F5', midi: 77, black: false, row: 0 },
    { code: 'Equal', char: '=', label: 'F#5', midi: 78, black: true, row: 0 },
    { code: 'BracketRight', char: ']', label: 'G5', midi: 79, black: false, row: 0 },
    // Lower octave (C3..B3)
    { code: 'KeyZ', char: 'Z', label: 'C3', midi: 48, black: false, row: 1 },
    { code: 'KeyS', char: 'S', label: 'C#3', midi: 49, black: true, row: 1 },
    { code: 'KeyX', char: 'X', label: 'D3', midi: 50, black: false, row: 1 },
    { code: 'KeyD', char: 'D', label: 'D#3', midi: 51, black: true, row: 1 },
    { code: 'KeyC', char: 'C', label: 'E3', midi: 52, black: false, row: 1 },
    { code: 'KeyV', char: 'V', label: 'F3', midi: 53, black: false, row: 1 },
    { code: 'KeyG', char: 'G', label: 'F#3', midi: 54, black: true, row: 1 },
    { code: 'KeyB', char: 'B', label: 'G3', midi: 55, black: false, row: 1 },
    { code: 'KeyH', char: 'H', label: 'G#3', midi: 56, black: true, row: 1 },
    { code: 'KeyN', char: 'N', label: 'A3', midi: 57, black: false, row: 1 },
    { code: 'KeyJ', char: 'J', label: 'A#3', midi: 58, black: true, row: 1 },
    { code: 'KeyM', char: 'M', label: 'B3', midi: 59, black: false, row: 1 }
  ];

  // Chord Mode Left-Hand 8 slots
  const CHORD_SLOT_KEYS = [
    { code: 'KeyQ', char: 'Q' },
    { code: 'KeyW', char: 'W' },
    { code: 'KeyE', char: 'E' },
    { code: 'KeyR', char: 'R' },
    { code: 'KeyA', char: 'A' },
    { code: 'KeyS', char: 'S' },
    { code: 'KeyD', char: 'D' },
    { code: 'KeyF', char: 'F' }
  ];

  // Chord Mode Right-Hand 6 strings (0 = 6th low E .. 5 = 1st high e)
  const STRING_PLUCK_KEYS = [
    { code: 'KeyU', char: 'U', stringIndex: 0, label: '6弦' },
    { code: 'KeyI', char: 'I', stringIndex: 1, label: '5弦' },
    { code: 'KeyO', char: 'O', stringIndex: 2, label: '4弦' },
    { code: 'KeyJ', char: 'J', stringIndex: 3, label: '3弦' },
    { code: 'KeyK', char: 'K', stringIndex: 4, label: '2弦' },
    { code: 'KeyL', char: 'L', stringIndex: 5, label: '1弦' }
  ];

  // ========== Application State ==========
  const state = {
    mode: 'melody',          // 'melody' | 'chord'
    guitarType: 'acoustic',  // 'acoustic' | 'electric'
    layout: 'jianpu',        // 'jianpu' | 'chromatic'
    capo: 0,
    speed: 1.0,
    waitMode: true,
    accompOn: true,
    autoStrumOnChord: false,

    // Songs
    customSongs: [],
    currentSong: null,

    // Playback / Guide transport
    isPlaying: false,
    isDemo: false,
    isWaitingForInput: false,
    songTime: 0,
    nextIdx: 0,
    nextAccompIdx: 0,
    lastFrameTs: 0,
    hitCount: 0,

    // Chord mode live state
    chordPalette: ['C', 'G', 'Am', 'Em', 'F', 'Dm', 'E7', 'G7'],
    activeChordName: 'C',

    // Pressed keyboard codes
    pressedCodes: new Set(),
    shiftDown: false,
    shiftLatch: false,

    // Visual guitar string vibrations (6 strings)
    strings: Array.from({ length: 6 }, () => ({
      amp: 0,
      phase: 0,
      glow: 0,
      activeFret: -1,
      activeFretAlpha: 0
    })),
    // Mouse hover strumming
    mouseDownOnGuitar: false,
    lastMouseString: -1,

    // Ambient lights
    drumGlowAlpha: 0,
    ampGlowAlpha: 0,

    // Last played note readout on guitar
    lastNoteText: '',
    lastNoteTime: 0,

    // Recording
    recTimer: null,
    lastRecUrl: null,
    recAudioEl: null,

    // Pending MIDI import
    pendingMidi: null
  };

  // ========== DOM Elements ==========
  const $ = (id) => document.getElementById(id);
  const guideCanvas = $('guide-canvas');
  const guideCtx = guideCanvas.getContext('2d');
  const guitarCanvas = $('guitar-canvas');
  const guitarCtx = guitarCanvas.getContext('2d');
  const keyboardDock = $('keyboard-dock');
  const songSelect = $('song-select');
  const drumGlowEl = $('drum-glow');
  const ampGlowEl = $('amp-glow');
  const sunShimmerEl = $('sun-shimmer');
  const hitFeedbackEl = $('hit-feedback');

  // ========== Helper: Map MIDI note to real Guitar (string, fret) ==========
  function midiToGuitarPos(midi) {
    // Prefer comfortable open-to-12th fret positions
    let best = { stringIndex: 3, fret: 0, score: 999 };
    for (let s = 0; s < 6; s++) {
      const f = midi - TUNING[s];
      if (f >= 0 && f <= 15) {
        // Prefer frets 0..7 and middle strings
        const score = Math.abs(f - 3.2) + Math.abs(s - 3.2) * 0.4;
        if (score < best.score) {
          best = { stringIndex: s, fret: f, score };
        }
      }
    }
    if (best.score === 999) {
      // Clamp gracefully onto 1st or 6th string
      if (midi > 79) return { stringIndex: 5, fret: Math.min(15, midi - TUNING[5]) };
      return { stringIndex: 0, fret: Math.max(0, midi - TUNING[0]) };
    }
    return { stringIndex: best.stringIndex, fret: best.fret };
  }

  // Helper: Find key label & code for a target MIDI note under current layout
  function getKeyHintForMidi(midi) {
    if (state.layout === 'jianpu') {
      // Check direct white key match
      for (const row of JIANPU_ROWS) {
        for (const k of row.keys) {
          if (k.midi === midi) {
            return { code: k.code, label: k.char, degree: k.degree, needShift: false, color: row.color };
          }
        }
      }
      // Check Shift + white key (sharp)
      for (const row of JIANPU_ROWS) {
        for (const k of row.keys) {
          if (k.midi + 1 === midi) {
            return { code: k.code, label: 'Shift+' + k.char, baseChar: k.char, degree: '#' + k.degree, needShift: true, color: '#e57a62' };
          }
        }
      }
      // Fallback octave wrap into 48..83
      let wrapped = midi;
      while (wrapped < 48) wrapped += 12;
      while (wrapped > 83) wrapped -= 12;
      if (wrapped !== midi) return getKeyHintForMidi(wrapped);
      return { code: 'KeyA', label: 'A', degree: '1', needShift: false, color: '#f2b75b' };
    } else {
      // Chromatic layout (C3=48 .. G5=79)
      let m = midi;
      while (m < 48) m += 12;
      while (m > 79) m -= 12;
      const found = CHROMATIC_KEYS.find((k) => k.midi === m);
      if (found) {
        return {
          code: found.code,
          label: found.char,
          degree: found.label,
          needShift: false,
          color: found.black ? '#e57a62' : (found.row === 0 ? '#f2b75b' : '#93cfa6')
        };
      }
      return { code: 'KeyQ', label: 'Q', degree: 'C4', needShift: false, color: '#f2b75b' };
    }
  }

  function getChordKeyForName(chordName) {
    const idx = state.chordPalette.indexOf(chordName);
    if (idx >= 0 && idx < CHORD_SLOT_KEYS.length) {
      return CHORD_SLOT_KEYS[idx];
    }
    return CHORD_SLOT_KEYS[0];
  }

  // ========== Persistence (localStorage) ==========
  function loadCustomSongs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) state.customSongs = arr;
      }
    } catch (_) {
      state.customSongs = [];
    }
  }

  function saveCustomSongs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.customSongs));
    } catch (_) {}
  }

  function getAllSongsForMode(mode) {
    const builtins = mode === 'melody' ? Builtins.melody : Builtins.chord;
    const customs = state.customSongs.filter((s) => s.mode === mode);
    return [...builtins, ...customs];
  }

  function refreshSongSelect(selectId = null) {
    const list = getAllSongsForMode(state.mode);
    songSelect.innerHTML = '';
    for (const s of list) {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `${s.isCustom ? '★ ' : ''}${s.title} (${s.difficulty})`;
      songSelect.appendChild(opt);
    }
    const target = selectId ? list.find((s) => s.id === selectId) : list[0];
    if (target) {
      songSelect.value = target.id;
      loadSong(target);
    }
  }

  function loadSong(song) {
    stopPlayback();
    state.currentSong = song;
    state.songTime = 0;
    state.nextIdx = 0;
    state.nextAccompIdx = 0;
    state.hitCount = 0;
    engine.setBpm(song.bpm || 90);

    // If chord song, load its chords cleanly into left-hand 8 slots
    if (song.mode === 'chord') {
      const palette = [];
      const defaults = ['C', 'G', 'Am', 'Em', 'F', 'Dm', 'E7', 'G7'];
      for (const c of (song.chords || [])) {
        if (!palette.includes(c) && palette.length < 8) palette.push(c);
      }
      for (const d of defaults) {
        if (!palette.includes(d) && palette.length < 8) palette.push(d);
      }
      state.chordPalette = palette;
      state.activeChordName = palette[0] || 'C';
      renderKeyboardDock();
    }

    // Apply subtle guitar suggestion if built-in song hints electric rock
    if (song.guitarHint && !song.isCustom) {
      if (song.driveHint && state.guitarType === 'electric') {
        setFxToggle('drive', true);
      }
    }

    updateMetaUI();
    showToast(`已载入：${song.title} · ${song.artist}`);
  }

  // ========== Playback & Wait-for-Note Guidance ==========
  function startPlayback(demo = false) {
    if (!state.currentSong) return;
    engine.ensureContext();
    if (state.songTime >= state.currentSong.duration - 0.1) {
      state.songTime = 0;
      state.nextIdx = 0;
      state.nextAccompIdx = 0;
      state.hitCount = 0;
    }
    state.isPlaying = true;
    state.isDemo = demo;
    state.isWaitingForInput = false;
    state.lastFrameTs = performance.now();
    $('btn-play').textContent = demo ? '▶ 示范中' : '⏸ 暂停';
    $('btn-demo').textContent = demo ? '■ 停止示范' : '示范';
    updateMetaUI();
  }

  function stopPlayback() {
    state.isPlaying = false;
    state.isDemo = false;
    state.isWaitingForInput = false;
    $('btn-play').textContent = '▶ 开始跟弹';
    $('btn-demo').textContent = '示范';
    updateMetaUI();
  }

  function restartSong() {
    state.songTime = 0;
    state.nextIdx = 0;
    state.nextAccompIdx = 0;
    state.hitCount = 0;
    state.isWaitingForInput = false;
    updateMetaUI();
    if (state.isPlaying) {
      state.lastFrameTs = performance.now();
    }
  }

  function getCurrentTargetEvent() {
    const song = state.currentSong;
    if (!song) return null;
    const list = song.mode === 'melody' ? song.notes : song.events;
    if (!list || state.nextIdx >= list.length) return null;
    return list[state.nextIdx];
  }

  function triggerHitFeedback(text) {
    hitFeedbackEl.textContent = text;
    hitFeedbackEl.classList.add('show');
    clearTimeout(triggerHitFeedback._t);
    triggerHitFeedback._t = setTimeout(() => hitFeedbackEl.classList.remove('show'), 480);
  }

  function advanceTarget(hitLabel = '精准!') {
    state.nextIdx++;
    state.hitCount++;
    state.isWaitingForInput = false;
    triggerHitFeedback(hitLabel);
    updateMetaUI();
    updateKeyboardHighlights();
  }

  /**
   * Check whether a user note or chord action satisfies the upcoming target in the scrolling guide.
   */
  function checkMelodyHit(playedMidi) {
    if (!state.isPlaying || state.isDemo || state.mode !== 'melody') return;
    const target = getCurrentTargetEvent();
    if (!target) return;
    const dt = target.time - state.songTime;
    // Accept match if waiting or within generous timing window (-0.35s .. +0.42s)
    const pitchMatch = (playedMidi === target.midi) || ((playedMidi % 12) === (target.midi % 12) && Math.abs(playedMidi - target.midi) <= 12);
    if (pitchMatch && (state.isWaitingForInput || (dt <= 0.42 && dt >= -0.35))) {
      // Snap songTime forward slightly if hit slightly early while waiting
      if (state.isWaitingForInput) {
        state.songTime = target.time + 0.01;
      }
      advanceTarget(Math.abs(dt) < 0.14 ? '完美 ✦' : '命中 ✓');
    } else if (state.isWaitingForInput && state.layout === 'jianpu') {
      const hint = getKeyHintForMidi(target.midi);
      if (hint.needShift && ((playedMidi + 1) % 12 === target.midi % 12)) {
        triggerHitFeedback(`请按住 Shift + ${hint.baseChar}`);
      }
    }
  }

  function checkChordActionHit(actionType, stringIndex = null) {
    if (!state.isPlaying || state.isDemo || state.mode !== 'chord') return;
    const target = getCurrentTargetEvent();
    if (!target) return;
    const dt = target.time - state.songTime;
    if (!state.isWaitingForInput && (dt > 0.45 || dt < -0.38)) return;

    const chordOk = state.activeChordName === target.chord;
    let actionOk = false;
    if (target.action === 'pluck') {
      actionOk = (actionType === 'pluck' && stringIndex === target.stringIndex) || actionType === 'down';
    } else if (target.action === 'down') {
      actionOk = actionType === 'down';
    } else if (target.action === 'up') {
      actionOk = actionType === 'up' || actionType === 'down';
    } else if (target.action === 'choke') {
      actionOk = actionType === 'choke';
    }

    if (chordOk && actionOk) {
      if (state.isWaitingForInput) {
        state.songTime = target.time + 0.01;
      }
      advanceTarget(`${target.chord} ✓`);
    } else if (!chordOk && actionOk && state.isWaitingForInput) {
      const needKey = getChordKeyForName(target.chord);
      triggerHitFeedback(`先按 ${needKey.char} 切到 ${target.chord}`);
    }
  }

  // ========== Pluck / Strum Actions (Keyboard & Mouse) ==========
  function playMelodyMidi(midi, velocity = 0.88) {
    const pos = midiToGuitarPos(midi);
    const actual = engine.playNote(midi, { velocity, stringIndex: pos.stringIndex });
    exciteString(pos.stringIndex, pos.fret, velocity);
    state.lastNoteText = `${Parser.midiToName(actual)} · ${6 - pos.stringIndex}弦${pos.fret}品`;
    state.lastNoteTime = performance.now();
    checkMelodyHit(midi);
  }

  function selectChord(chordName, allowAutoStrum = true) {
    if (!Parser.resolveChord(chordName)) return;
    state.activeChordName = chordName;
    // Update fretboard visual fingering immediately
    updateKeyboardHighlights();
    if (allowAutoStrum && state.autoStrumOnChord) {
      performChordStrum('down', 0.65);
    }
  }

  function performChordStrum(direction = 'down', velocity = 0.88) {
    const chord = Parser.resolveChord(state.activeChordName);
    if (!chord) return;
    const played = engine.strumChord(chord.frets, direction, { velocity });
    for (const p of played) {
      setTimeout(() => exciteString(p.stringIndex, p.fret, velocity), p.delayMs);
    }
    checkChordActionHit(direction);
  }

  function performChordPluck(stringIndex, velocity = 0.88) {
    const chord = Parser.resolveChord(state.activeChordName);
    if (!chord) return;
    let res = engine.pluckChordString(chord.frets, stringIndex, velocity);
    if (!res) {
      // If string is muted in this chord (e.g. 6th string on C), pluck its bass string cleanly
      res = engine.pluckChordString(chord.frets, chord.bass, velocity);
    }
    if (res) {
      exciteString(res.stringIndex, res.fret, velocity);
    }
    checkChordActionHit('pluck', stringIndex);
  }

  function performChoke() {
    engine.chokeAll(true);
    for (const s of state.strings) {
      s.amp *= 0.12;
      s.glow = 0.25;
    }
    if (state.mode === 'chord') {
      checkChordActionHit('choke');
    }
  }

  function exciteString(stringIndex, fret, velocity = 0.85) {
    const s = state.strings[stringIndex];
    if (!s) return;
    s.amp = Math.min(1.0, 0.55 + velocity * 0.55);
    s.glow = 1.0;
    s.activeFret = fret;
    s.activeFretAlpha = 1.0;
  }

  // ========== Keyboard Input Handling ==========
  window.addEventListener('keydown', (e) => {
    // Only ignore keyboard play when typing in text/number fields or when import modal is open
    const active = document.activeElement;
    const tag = active && active.tagName;
    const inputType = tag === 'INPUT' ? (active.type || 'text').toLowerCase() : '';
    const isTextEntry = tag === 'TEXTAREA' || tag === 'SELECT' ||
      (tag === 'INPUT' && !['checkbox', 'radio', 'range', 'button', 'submit'].includes(inputType));
    const modalEl = $('import-modal');
    if (isTextEntry || (modalEl && !modalEl.classList.contains('hidden'))) return;

    if (e.key === 'Shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      state.shiftDown = true;
      updateKeyboardHighlights();
      return;
    }
    if (e.repeat) return;

    const code = e.code;

    if (state.mode === 'melody') {
      if (code === 'Space') {
        e.preventDefault();
        performChoke();
        return;
      }
      if (code === 'ArrowUp' && state.isWaitingForInput && state.layout === 'jianpu') {
        const target = getCurrentTargetEvent();
        const hint = target ? getKeyHintForMidi(target.midi) : null;
        if (hint && hint.needShift) {
          e.preventDefault();
          triggerHitFeedback(`需按住 Shift + ${hint.baseChar}`);
          return;
        }
      }
      if (state.layout === 'jianpu') {
        for (const row of JIANPU_ROWS) {
          const found = row.keys.find((k) => k.code === code);
          if (found) {
            e.preventDefault();
            state.pressedCodes.add(code);
            // Always trust native e.shiftKey (works reliably under Windows Chinese IME)
            const useSharp = !!(e.shiftKey || state.shiftDown || state.shiftLatch);
            state.shiftLatch = false;
            const midi = found.midi + (useSharp ? 1 : 0);
            playMelodyMidi(midi);
            updateKeyboardHighlights();
            return;
          }
        }
      } else {
        const found = CHROMATIC_KEYS.find((k) => k.code === code);
        if (found) {
          e.preventDefault();
          state.pressedCodes.add(code);
          playMelodyMidi(found.midi);
          updateKeyboardHighlights();
          return;
        }
      }
    } else {
      // Chord & Strum mode
      const slotIdx = CHORD_SLOT_KEYS.findIndex((k) => k.code === code);
      if (slotIdx >= 0 && slotIdx < state.chordPalette.length) {
        e.preventDefault();
        state.pressedCodes.add(code);
        selectChord(state.chordPalette[slotIdx], true);
        return;
      }

      const strKey = STRING_PLUCK_KEYS.find((k) => k.code === code);
      if (strKey) {
        e.preventDefault();
        state.pressedCodes.add(code);
        performChordPluck(strKey.stringIndex);
        updateKeyboardHighlights();
        return;
      }

      if (code === 'Space' || code === 'ArrowDown') {
        e.preventDefault();
        state.pressedCodes.add('Space');
        performChordStrum('down');
        updateKeyboardHighlights();
        return;
      }
      if (code === 'Enter' || code === 'ArrowUp') {
        e.preventDefault();
        state.pressedCodes.add('Enter');
        performChordStrum('up');
        updateKeyboardHighlights();
        return;
      }
      if (code === 'KeyM' || code === 'ArrowRight' || code === 'Backspace') {
        e.preventDefault();
        state.pressedCodes.add('KeyM');
        performChoke();
        updateKeyboardHighlights();
        return;
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      state.shiftDown = !!e.shiftKey;
      updateKeyboardHighlights();
      return;
    }
    const code = e.code;
    state.pressedCodes.delete(code);
    if (code === 'ArrowDown') state.pressedCodes.delete('Space');
    if (code === 'ArrowUp') state.pressedCodes.delete('Enter');
    if (code === 'ArrowRight' || code === 'Backspace') state.pressedCodes.delete('KeyM');
    updateKeyboardHighlights();
  });

  window.addEventListener('blur', () => {
    state.pressedCodes.clear();
    state.shiftDown = false;
    state.shiftLatch = false;
    updateKeyboardHighlights();
  });

  // ========== Render Interactive Keyboard Dock ==========
  function renderKeyboardDock() {
    if (state.mode === 'melody') {
      if (state.layout === 'jianpu') {
        let html = '';
        for (const row of JIANPU_ROWS) {
          html += `<div class="kb-row"><span class="kb-row-tag">${row.label}</span>`;
          for (const k of row.keys) {
            html += `<button class="kb-key" data-code="${k.code}" data-midi="${k.midi}">
              <span class="k-char">${k.char}</span>
              <span class="k-note">${k.degree}</span>
            </button>`;
          }
          html += `</div>`;
        }
        html += `<div class="kb-footer-tip"><button type="button" id="btn-shift-latch" class="shift-latch-btn" title="点击后再点任意键可升半音，或直接按住键盘 Shift">Shift 升半音 (#)</button><span>按住 <b>Shift</b> + 键 = #（升半音），或切右上角“黑白全音”单键直弹</span><span><b>空格</b> = 止音</span></div>`;
        keyboardDock.innerHTML = html;
        const latchBtn = $('btn-shift-latch');
        if (latchBtn) {
          latchBtn.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            state.shiftLatch = !state.shiftLatch;
            updateKeyboardHighlights();
          });
        }
      } else {
        const upper = CHROMATIC_KEYS.filter((k) => k.row === 0);
        const lower = CHROMATIC_KEYS.filter((k) => k.row === 1);
        const buildRow = (arr, tag) =>
          `<div class="kb-row chromatic-row"><span class="kb-row-tag">${tag}</span>` +
          arr.map((k) => `<button class="kb-key ${k.black ? 'black-key' : ''}" data-code="${k.code}" data-midi="${k.midi}">
            <span class="k-char">${k.char}</span>
            <span class="k-note">${k.label}</span>
          </button>`).join('') + `</div>`;
        keyboardDock.innerHTML = buildRow(upper, '中高') + buildRow(lower, '低音') +
          `<div class="kb-footer-tip"><span>完整半音排布（C3–G5，含 [ F5 / = F#5 / ] G5）</span><span><b>空格</b> = 止音</span></div>`;
      }

      // Mouse click bindings
      keyboardDock.querySelectorAll('.kb-key').forEach((btn) => {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          const useSharp = state.layout === 'jianpu' && !!(e.shiftKey || state.shiftDown || state.shiftLatch);
          state.shiftLatch = false;
          const midi = parseInt(btn.dataset.midi, 10) + (useSharp ? 1 : 0);
          const code = btn.dataset.code;
          state.pressedCodes.add(code);
          playMelodyMidi(midi);
          updateKeyboardHighlights();
        });
        btn.addEventListener('pointerup', () => {
          state.pressedCodes.delete(btn.dataset.code);
          updateKeyboardHighlights();
        });
        btn.addEventListener('pointerleave', () => {
          state.pressedCodes.delete(btn.dataset.code);
          updateKeyboardHighlights();
        });
      });
    } else {
      // Chord & Strum Mode Dock
      const padsHtml = state.chordPalette.map((chordName, i) => {
        const slot = CHORD_SLOT_KEYS[i];
        return `<button class="chord-pad ${state.activeChordName === chordName ? 'selected' : ''}" data-chord="${chordName}" data-code="${slot.code}">
          <span class="c-key">${slot.char}</span>
          <span class="c-name">${chordName}</span>
        </button>`;
      }).join('');

      const strKeysHtml = STRING_PLUCK_KEYS.map((sk) =>
        `<button class="rh-key" data-str="${sk.stringIndex}" data-code="${sk.code}">
          <strong>${sk.char}</strong><span>${sk.label}</span>
        </button>`
      ).join('');

      keyboardDock.innerHTML = `
        <div class="chord-dock-grid">
          <div>
            <div class="chord-side-title">左手 · 一键按和弦</div>
            <div class="chord-pads">${padsHtml}</div>
          </div>
          <div class="right-hand-grid">
            <div class="chord-side-title">右手 · 拨弦 / 上下扫弦 / 切音</div>
            <div class="string-keys-row">${strKeysHtml}</div>
            <div class="strum-keys-row">
              <button class="rh-key" data-action="down" data-code="Space"><strong>空格 / ↓</strong><span>向下扫弦</span></button>
              <button class="rh-key" data-action="up" data-code="Enter"><strong>回车 / ↑</strong><span>向上扫弦</span></button>
              <button class="rh-key" data-action="choke" data-code="KeyM"><strong>M / →</strong><span>切音 ×</span></button>
            </div>
          </div>
        </div>`;

      keyboardDock.querySelectorAll('.chord-pad').forEach((btn) => {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          selectChord(btn.dataset.chord, true);
        });
      });
      keyboardDock.querySelectorAll('.rh-key').forEach((btn) => {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          const code = btn.dataset.code;
          state.pressedCodes.add(code);
          if (btn.dataset.str !== undefined) {
            performChordPluck(parseInt(btn.dataset.str, 10));
          } else if (btn.dataset.action === 'down') {
            performChordStrum('down');
          } else if (btn.dataset.action === 'up') {
            performChordStrum('up');
          } else if (btn.dataset.action === 'choke') {
            performChoke();
          }
          updateKeyboardHighlights();
          setTimeout(() => {
            state.pressedCodes.delete(code);
            updateKeyboardHighlights();
          }, 130);
        });
      });
    }

    updateKeyboardHighlights();
  }

  function updateKeyboardHighlights() {
    const target = state.isPlaying ? getCurrentTargetEvent() : null;

    if (state.mode === 'melody') {
      const targetHint = target ? getKeyHintForMidi(target.midi) : null;
      keyboardDock.querySelectorAll('.kb-key').forEach((btn) => {
        const code = btn.dataset.code;
        btn.classList.toggle('pressed', state.pressedCodes.has(code));
        btn.classList.toggle('target', !!(targetHint && targetHint.code === code));
      });
      const latchBtn = $('btn-shift-latch');
      if (latchBtn) {
        latchBtn.classList.toggle('active', !!(state.shiftDown || state.shiftLatch));
        latchBtn.classList.toggle('target', !!(targetHint && targetHint.needShift));
      }
    } else {
      keyboardDock.querySelectorAll('.chord-pad').forEach((btn) => {
        const c = btn.dataset.chord;
        btn.classList.toggle('selected', c === state.activeChordName);
        btn.classList.toggle('target', !!(target && target.chord === c && c !== state.activeChordName));
      });
      keyboardDock.querySelectorAll('.rh-key').forEach((btn) => {
        const code = btn.dataset.code;
        btn.classList.toggle('pressed', state.pressedCodes.has(code));
        let isTarget = false;
        if (target) {
          if (target.action === 'pluck' && btn.dataset.str !== undefined) {
            isTarget = parseInt(btn.dataset.str, 10) === target.stringIndex;
          } else if (btn.dataset.action === target.action) {
            isTarget = true;
          }
        }
        btn.classList.toggle('target', isTarget);
      });
    }
  }

  function updateMetaUI() {
    const song = state.currentSong;
    const total = song ? (song.mode === 'melody' ? song.notes.length : song.events.length) : 0;
    $('meta-progress').textContent = `${Math.min(state.nextIdx, total)} / ${total}`;

    const pill = $('meta-status');
    pill.classList.remove('waiting');
    if (!state.isPlaying) {
      pill.textContent = '自由演奏中';
    } else if (state.isDemo) {
      pill.textContent = '自动示范中';
    } else if (state.isWaitingForInput) {
      pill.textContent = '等待按键...';
      pill.classList.add('waiting');
    } else {
      pill.textContent = '跟弹进行中';
    }
  }

  // ========== Canvas Sizing ==========
  function resizeCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const canvas of [guideCanvas, guitarCanvas]) {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width * dpr));
      const h = Math.max(80, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }
  }

  window.addEventListener('resize', resizeCanvases);

  // ========== 1. Scrolling Score Canvas Renderer ==========
  function renderGuideCanvas(now) {
    const ctx = guideCtx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = guideCanvas.width / dpr;
    const H = guideCanvas.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    // Subtle horizontal lanes
    ctx.strokeStyle = 'rgba(244, 211, 156, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const y = (H / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    const playheadX = 110;
    const pxPerSec = 175 * state.speed;

    // Glowing playhead line
    const grad = ctx.createLinearGradient(playheadX - 24, 0, playheadX + 24, 0);
    grad.addColorStop(0, 'rgba(242, 183, 91, 0)');
    grad.addColorStop(0.5, state.isWaitingForInput ? 'rgba(229, 122, 98, 0.34)' : 'rgba(242, 183, 91, 0.25)');
    grad.addColorStop(1, 'rgba(242, 183, 91, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(playheadX - 24, 0, 48, H);

    ctx.strokeStyle = state.isWaitingForInput ? '#ff8b70' : '#f7c978';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playheadX, 6);
    ctx.lineTo(playheadX, H - 6);
    ctx.stroke();

    const song = state.currentSong;
    if (!song) {
      ctx.restore();
      return;
    }

    const list = song.mode === 'melody' ? song.notes : song.events;

    if (song.mode === 'melody') {
      for (let i = Math.max(0, state.nextIdx - 3); i < list.length; i++) {
        const n = list[i];
        const dt = n.time - state.songTime;
        const x = playheadX + dt * pxPerSec;
        if (x > W + 80) break;
        if (x < -120) continue;

        const hint = getKeyHintForMidi(n.midi);
        const isCurrent = i === state.nextIdx;
        const isDone = i < state.nextIdx;

        // Vertical position by pitch (higher pitch = higher lane)
        const pitchNorm = Math.max(0, Math.min(1, (n.midi - 48) / 35));
        const laneY = H - 20 - pitchNorm * (H - 40);
        const pillW = Math.max(46, Math.min(150, (n.duration || 0.35) * pxPerSec * 0.78));
        const pillH = 26;

        ctx.save();
        ctx.globalAlpha = isDone ? 0.28 : 1;

        // Sustain bar tail
        ctx.fillStyle = isCurrent ? 'rgba(255, 211, 132, 0.34)' : 'rgba(242, 183, 91, 0.14)';
        roundRect(ctx, x, laneY - pillH / 2 + 4, pillW, pillH - 8, 6);
        ctx.fill();

        // Main key capsule
        const boxW = hint.needShift ? 78 : 44;
        ctx.fillStyle = isCurrent ? '#ffd384' : 'rgba(34, 26, 20, 0.92)';
        ctx.strokeStyle = isCurrent ? '#fff4d6' : hint.color;
        ctx.lineWidth = isCurrent ? 2.2 : 1.5;
        roundRect(ctx, x - 4, laneY - pillH / 2, boxW, pillH, 7);
        ctx.fill();
        ctx.stroke();

        // Key letter + Jianpu degree
        ctx.fillStyle = isCurrent ? '#1e140b' : '#fff6e8';
        ctx.font = hint.needShift ? '700 11px "Segoe UI", sans-serif' : '700 12.5px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(hint.label, x - 4 + (hint.needShift ? boxW * 0.36 : boxW * 0.35), laneY);

        ctx.fillStyle = isCurrent ? '#4f3210' : hint.color;
        ctx.font = '600 10.5px "Segoe UI", sans-serif';
        ctx.fillText(hint.degree, x - 4 + (hint.needShift ? boxW * 0.80 : boxW * 0.76), laneY);

        ctx.restore();
      }
    } else {
      // Chord & Strum scrolling cards
      for (let i = Math.max(0, state.nextIdx - 3); i < list.length; i++) {
        const ev = list[i];
        const dt = ev.time - state.songTime;
        const x = playheadX + dt * pxPerSec;
        if (x > W + 90) break;
        if (x < -120) continue;

        const isCurrent = i === state.nextIdx;
        const isDone = i < state.nextIdx;
        const chordKey = getChordKeyForName(ev.chord);

        let rhLabel = '';
        let badgeColor = '#f2b75b';
        if (ev.action === 'pluck') {
          const sk = STRING_PLUCK_KEYS[ev.stringIndex];
          rhLabel = `${sk.char}(${6 - ev.stringIndex}弦)`;
          badgeColor = '#93cfa6';
        } else if (ev.action === 'down') {
          rhLabel = '空格 ↓';
          badgeColor = '#f2b75b';
        } else if (ev.action === 'up') {
          rhLabel = '回车 ↑';
          badgeColor = '#6fc2bd';
        } else {
          rhLabel = 'M 切音×';
          badgeColor = '#e57a62';
        }

        const isChordChange = i === 0 || list[i - 1].chord !== ev.chord;
        const cardW = 78;
        const cardH = 54;
        const y = (H - cardH) / 2;

        ctx.save();
        ctx.globalAlpha = isDone ? 0.28 : 1;

        ctx.fillStyle = isCurrent ? 'rgba(242, 183, 91, 0.28)' : 'rgba(28, 22, 17, 0.9)';
        ctx.strokeStyle = isCurrent ? '#ffd384' : (isChordChange ? '#9be0b0' : 'rgba(244, 211, 156, 0.26)');
        ctx.lineWidth = isCurrent ? 2.2 : 1.4;
        roundRect(ctx, x - 4, y, cardW, cardH, 8);
        ctx.fill();
        ctx.stroke();

        // Top half: Chord badge
        ctx.fillStyle = isChordChange ? '#a8ebb9' : '#f6efe4';
        ctx.font = '700 13px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${ev.chord} (${chordKey.char})`, x - 4 + cardW / 2, y + 17);

        // Bottom half: Right-hand pluck/strum
        ctx.fillStyle = badgeColor;
        ctx.font = '700 11.5px "Segoe UI", sans-serif';
        ctx.fillText(rhLabel, x - 4 + cardW / 2, y + 38);

        ctx.restore();
      }
    }

    // Idle helper text cleanly placed left of playhead when stopped at 0
    if (!state.isPlaying && state.songTime === 0) {
      ctx.fillStyle = 'rgba(246, 239, 228, 0.65)';
      ctx.font = '600 10.5px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('点开始跟弹', playheadX * 0.5, H * 0.42);
      ctx.fillStyle = 'rgba(246, 239, 228, 0.45)';
      ctx.font = '500 10px "Segoe UI", sans-serif';
      ctx.fillText('或直接自由敲', playheadX * 0.5, H * 0.62);
    }

    ctx.restore();
  }

  // ========== Procedural Painterly Woodgrain Pattern Cache ==========
  let sprucePattern = null;
  let rosewoodPattern = null;

  function ensureWoodPatterns(ctx) {
    if (!sprucePattern) {
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 160;
      const g = c.getContext('2d');
      g.clearRect(0, 0, 160, 160);
      // Warm hand-painted horizontal spruce grain fibers
      for (let y = 0; y < 160; y += 3) {
        const a = 0.04 + ((y * 17) % 9) * 0.012;
        g.strokeStyle = y % 6 === 0 ? `rgba(115, 58, 18, ${a})` : `rgba(255, 228, 175, ${a * 0.55})`;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(50, y + ((y % 5) - 2) * 0.4, 110, y - ((y % 4) - 1.5) * 0.4, 160, y);
        g.stroke();
      }
      sprucePattern = ctx.createPattern(c, 'repeat');
    }
    if (!rosewoodPattern) {
      const c = document.createElement('canvas');
      c.width = 140;
      c.height = 80;
      const g = c.getContext('2d');
      for (let y = 0; y < 80; y += 4) {
        g.strokeStyle = y % 8 === 0 ? 'rgba(20, 10, 5, 0.22)' : 'rgba(128, 82, 48, 0.1)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(45, y + 1.2, 95, y - 1.2, 140, y);
        g.stroke();
      }
      rosewoodPattern = ctx.createPattern(c, 'repeat');
    }
  }

  // ========== 2. Real-Time Close-Up Occluded First-Person Painterly Guitar Renderer ==========
  // Keeps V1's large close-up neck extending out left edge, with full unclipped upper body curve
  // and realistic lower/right body occlusion disappearing behind the bottom dock & right edge.
  let guitarGeom = null;

  function renderGuitarCanvas(now) {
    const ctx = guitarCtx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = guitarCanvas.width / dpr;
    const H = guitarCanvas.height / dpr;

    ensureWoodPatterns(ctx);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    const isElectric = state.guitarType === 'electric';

    // Measure bottom dock height dynamically so neck ALWAYS sits cleanly right above bottom dock
    const dockEl = document.querySelector('.bottom-dock');
    const dockH = dockEl ? Math.max(116, dockEl.getBoundingClientRect().height + 16) : 148;

    // Close-up V1 neck scale (~112px at nut -> ~126px at body join) positioned cleanly above dock
    const visibleAboveDock = H - dockH;
    const nutHalfH = Math.min(56, Math.max(44, visibleAboveDock * 0.19));
    const joinHalfH = nutHalfH + 7;
    const bridgeHalfH = joinHalfH + 2;

    // Neck vertical center sits comfortably in lower half of visible zone above dock,
    // leaving ~135px of open air above the neck for full acoustic shoulder / electric horn!
    const cy = Math.max(nutHalfH + 112, visibleAboveDock - joinHalfH - 36);

    // Subtle first-person lap tilt
    ctx.translate(W * 0.5, cy);
    ctx.rotate(-0.015);
    ctx.translate(-W * 0.5, -cy);

    // Horizontal landmarks: neck runs off left edge (-24), body starts ~65% across screen & runs off right edge!
    const nutX = Math.max(48, W * 0.042);
    const bodyJoinX = Math.min(W - 350, Math.max(W * 0.65, 760));
    const fbEndX = isElectric ? bodyJoinX + 38 : bodyJoinX + 34;
    const bridgeX = Math.min(W - 72, bodyJoinX + (isElectric ? 276 : 292));

    function neckHalfAt(x) {
      if (x <= nutX) return nutHalfH;
      if (x >= fbEndX) return joinHalfH;
      const t = (x - nutX) / (fbEndX - nutX);
      return nutHalfH + (joinHalfH - nutHalfH) * t;
    }

    function stringYAt(s, x) {
      const ratio = -1 + (s / 5) * 2; // -1 (6E) .. +1 (1e)
      const margin = 0.80;
      if (x <= nutX) return cy + ratio * nutHalfH * margin;
      if (x >= bridgeX) return cy + ratio * bridgeHalfH * margin;
      const t = (x - nutX) / (bridgeX - nutX);
      const half = (nutHalfH + (bridgeHalfH - nutHalfH) * t) * margin;
      return cy + ratio * half;
    }

    // ========== A. CLOSE-UP GUITAR BODY (Complete Upper Contour + Natural Bottom-Right Occlusion) ==========
    if (!isElectric) {
      // --- ACOUSTIC GUITAR (Warm Lo-fi Painterly Spruce Dreadnought / Auditorium Corner) ---
      // Proportional to ~120px close-up neck: upper bout rises ~115px above neck, dips into real waist,
      // then sweeps up into broad lower bout extending off right edge; lower half sinks behind bottom dock!
      const traceAcousticCorner = (dx, dy) => {
        ctx.beginPath();
        // Neck heel join (top)
        ctx.moveTo(bodyJoinX - 6 + dx, cy - joinHalfH + 6 + dy);
        // Full rounded upper bout shoulder
        ctx.bezierCurveTo(
          bodyJoinX + 18 + dx, cy - joinHalfH - 86 + dy,
          bodyJoinX + 148 + dx, cy - joinHalfH - 108 + dy,
          bodyJoinX + 218 + dx, cy - joinHalfH - 64 + dy
        );
        // Real acoustic WAIST dip (top)
        ctx.bezierCurveTo(
          bodyJoinX + 258 + dx, cy - joinHalfH - 38 + dy,
          bodyJoinX + 306 + dx, cy - joinHalfH - 46 + dy,
          bodyJoinX + 358 + dx, cy - joinHalfH - 86 + dy
        );
        // Broad lower bout sweeping cleanly out past the right edge of the viewport
        ctx.bezierCurveTo(
          bodyJoinX + 430 + dx, cy - joinHalfH - 140 + dy,
          W + 30 + dx, cy - joinHalfH - 138 + dy,
          W + 70 + dx, cy - joinHalfH - 72 + dy
        );
        // Extend cleanly past right & bottom edges (occluded naturally behind bottom dock!)
        ctx.lineTo(W + 70 + dx, H + 120 + dy);
        ctx.lineTo(bodyJoinX + 24 + dx, H + 120 + dy);
        // Lower bout / upper shoulder bottom curve rising back to lower neck heel
        ctx.bezierCurveTo(
          bodyJoinX - 24 + dx, cy + joinHalfH + 115 + dy,
          bodyJoinX - 30 + dx, cy + joinHalfH + 46 + dy,
          bodyJoinX - 6 + dx, cy + joinHalfH - 4 + dy
        );
        ctx.closePath();
      };

      ctx.save();
      // 3D Mahogany side wall visible slightly along upper-rear rim (from first-person downward glance!)
      traceAcousticCorner(-4, -12);
      const rimWood = ctx.createLinearGradient(bodyJoinX, cy - joinHalfH - 120, W, cy - joinHalfH - 40);
      rimWood.addColorStop(0, '#6c381a');
      rimWood.addColorStop(0.5, '#542912');
      rimWood.addColorStop(1, '#3d1c0b');
      ctx.fillStyle = rimWood;
      ctx.fill();
      ctx.strokeStyle = '#241108';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Main Sitka Spruce Soundboard with warm sunlit watercolor shading
      traceAcousticCorner(0, 0);
      const spruceGrad = ctx.createRadialGradient(bodyJoinX + 160, cy - 28, 30, bodyJoinX + 230, cy + 10, 440);
      spruceGrad.addColorStop(0, '#f1c27d');
      spruceGrad.addColorStop(0.42, '#d8974f');
      spruceGrad.addColorStop(0.78, '#b26d2d');
      spruceGrad.addColorStop(1, '#854918');
      ctx.fillStyle = spruceGrad;
      ctx.fill();

      // Clip interior woodgrain, sunlit sheen & pickguard inside acoustic top
      ctx.save();
      ctx.clip();

      // Painterly spruce grain texture
      if (sprucePattern) {
        ctx.fillStyle = sprucePattern;
        ctx.fillRect(bodyJoinX - 40, cy - 260, W - bodyJoinX + 120, H + 260);
      }

      // Subtle center bookmatched wood seam
      ctx.strokeStyle = 'rgba(92, 46, 16, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(bodyJoinX - 10, cy);
      ctx.lineTo(W + 40, cy);
      ctx.stroke();

      // Warm afternoon sunlit rim light from the front studio window catching the top contour
      const sunSheen = ctx.createLinearGradient(bodyJoinX, cy - joinHalfH - 120, bodyJoinX + 160, cy + 40);
      sunSheen.addColorStop(0, 'rgba(255, 240, 198, 0.34)');
      sunSheen.addColorStop(0.45, 'rgba(255, 226, 168, 0.08)');
      sunSheen.addColorStop(1, 'rgba(255, 226, 168, 0)');
      ctx.fillStyle = sunSheen;
      ctx.fillRect(bodyJoinX - 40, cy - 250, W - bodyJoinX + 120, 320);

      // Tortoiseshell teardrop pickguard hugging below soundhole & extending cleanly toward bottom dock
      const holeX = bodyJoinX + 114;
      const holeR = Math.round(joinHalfH * 1.12);
      ctx.beginPath();
      ctx.moveTo(holeX - 24, cy + holeR + 4);
      ctx.bezierCurveTo(holeX + 34, cy + holeR + 6, holeX + 74, cy + 20, holeX + 86, cy + 44);
      ctx.bezierCurveTo(holeX + 118, cy + 106, holeX + 68, cy + 152, holeX - 2, cy + 144);
      ctx.bezierCurveTo(holeX - 48, cy + 138, holeX - 58, cy + 84, holeX - 24, cy + holeR + 4);
      ctx.closePath();
      const pgGrad = ctx.createLinearGradient(holeX - 40, cy + 45, holeX + 95, cy + 145);
      pgGrad.addColorStop(0, '#5c2210');
      pgGrad.addColorStop(0.45, '#3b1409');
      pgGrad.addColorStop(0.8, '#6e2d15');
      pgGrad.addColorStop(1, '#321107');
      ctx.fillStyle = pgGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 204, 148, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();

      // Cream & dark-ink double binding along full acoustic contour (matches studio-bg lineart!)
      traceAcousticCorner(0, 0);
      ctx.strokeStyle = '#f5e1be';
      ctx.lineWidth = 4.2;
      ctx.stroke();
      ctx.strokeStyle = '#29150a';
      ctx.lineWidth = 2.0;
      ctx.stroke();

      // Acoustic Soundhole + Multi-ring Abalone/Wood Rosette (reuse holeX / holeR declared above)
      const soundholeX = bodyJoinX + 114;
      const soundholeR = Math.round(joinHalfH * 1.12);

      // Outer & inner decorative rosette rings
      ctx.beginPath();
      ctx.arc(soundholeX, cy, soundholeR + 11, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(248, 226, 184, 0.84)';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(soundholeX, cy, soundholeR + 6, 0, Math.PI * 2);
      ctx.strokeStyle = '#381c0d';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(soundholeX, cy, soundholeR + 2.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(232, 188, 132, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Deep shadowed soundhole interior with subtle interior wooden bracing label feel
      const holeGrad = ctx.createRadialGradient(soundholeX - 14, cy - 12, 8, soundholeX, cy, soundholeR);
      holeGrad.addColorStop(0, '#2c1a0f');
      holeGrad.addColorStop(0.58, '#160c06');
      holeGrad.addColorStop(1, '#090503');
      ctx.beginPath();
      ctx.arc(soundholeX, cy, soundholeR, 0, Math.PI * 2);
      ctx.fillStyle = holeGrad;
      ctx.fill();
      ctx.strokeStyle = '#1b0d06';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Subtle warm vintage paper label peeking faintly deep inside the soundhole
      ctx.save();
      ctx.beginPath();
      ctx.arc(soundholeX, cy, soundholeR - 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(218, 188, 142, 0.14)';
      roundRect(ctx, soundholeX - 24, cy - 18, 48, 36, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(218, 188, 142, 0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Sculpted Winged Rosewood Bridge + Slanted Bone Saddle + 6 Ivory Bridge Pins
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(bridgeX - 14, cy - bridgeHalfH - 14);
      ctx.lineTo(bridgeX + 26, cy - bridgeHalfH - 7);
      ctx.quadraticCurveTo(bridgeX + 36, cy, bridgeX + 26, cy + bridgeHalfH + 7);
      ctx.lineTo(bridgeX - 14, cy + bridgeHalfH + 14);
      ctx.quadraticCurveTo(bridgeX - 22, cy, bridgeX - 14, cy - bridgeHalfH - 14);
      ctx.closePath();
      const brGrad = ctx.createLinearGradient(bridgeX - 18, cy, bridgeX + 32, cy);
      brGrad.addColorStop(0, '#442415');
      brGrad.addColorStop(0.5, '#30180d');
      brGrad.addColorStop(1, '#201008');
      ctx.fillStyle = brGrad;
      ctx.fill();
      ctx.strokeStyle = '#1a0c05';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Slanted bone saddle
      ctx.strokeStyle = '#f7ecd8';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bridgeX - 4, cy - bridgeHalfH + 5);
      ctx.lineTo(bridgeX - 8, cy + bridgeHalfH - 5);
      ctx.stroke();

      // 6 Ivory bridge pins with dark center dots
      for (let s = 0; s < 6; s++) {
        const py = stringYAt(s, bridgeX);
        ctx.beginPath();
        ctx.arc(bridgeX + 12, py, 4.0, 0, Math.PI * 2);
        ctx.fillStyle = '#f5e8cf';
        ctx.fill();
        ctx.strokeStyle = '#3b2113';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(bridgeX + 12, py, 1.3, 0, Math.PI * 2);
        ctx.fillStyle = '#24130a';
        ctx.fill();
      }
      ctx.restore();
      ctx.restore();
    } else {
      // --- ELECTRIC GUITAR (Close-Up Painterly Stratocaster Double-Cutaway Corner) ---
      const traceElectricCorner = (dx, dy) => {
        ctx.beginPath();
        // Neck pocket upper corner
        ctx.moveTo(bodyJoinX + 12 + dx, cy - joinHalfH + 6 + dy);
        // Deep upper cutaway curving into iconic long sleek upper Strat horn!
        ctx.bezierCurveTo(
          bodyJoinX + 2 + dx, cy - joinHalfH - 46 + dy,
          bodyJoinX - 36 + dx, cy - joinHalfH - 76 + dy,
          bodyJoinX - 78 + dx, cy - joinHalfH - 58 + dy
        );
        // Upper horn rounded nose
        ctx.bezierCurveTo(
          bodyJoinX - 102 + dx, cy - joinHalfH - 48 + dy,
          bodyJoinX - 96 + dx, cy - joinHalfH - 96 + dy,
          bodyJoinX - 32 + dx, cy - joinHalfH - 108 + dy
        );
        // Horn sweeping smoothly into contoured waist
        ctx.bezierCurveTo(
          bodyJoinX + 46 + dx, cy - joinHalfH - 122 + dy,
          bodyJoinX + 146 + dx, cy - joinHalfH - 64 + dy,
          bodyJoinX + 226 + dx, cy - joinHalfH - 62 + dy
        );
        // Offset lower bout upper curve sweeping cleanly off right edge of screen!
        ctx.bezierCurveTo(
          bodyJoinX + 324 + dx, cy - joinHalfH - 60 + dy,
          W + 10 + dx, cy - joinHalfH - 122 + dy,
          W + 70 + dx, cy - joinHalfH - 96 + dy
        );
        // Extend cleanly down behind bottom dock & off right edge
        ctx.lineTo(W + 70 + dx, H + 120 + dy);
        ctx.lineTo(bodyJoinX + 40 + dx, H + 120 + dy);
        // Iconic shorter lower cutaway horn sweeping up below neck!
        ctx.bezierCurveTo(
          bodyJoinX - 6 + dx, cy + joinHalfH + 108 + dy,
          bodyJoinX - 36 + dx, cy + joinHalfH + 74 + dy,
          bodyJoinX - 24 + dx, cy + joinHalfH + 46 + dy
        );
        ctx.bezierCurveTo(
          bodyJoinX - 14 + dx, cy + joinHalfH + 24 + dy,
          bodyJoinX + 16 + dx, cy + joinHalfH + 22 + dy,
          bodyJoinX + 22 + dx, cy + joinHalfH - 4 + dy
        );
        ctx.closePath();
      };

      ctx.save();
      // 3D dark-lacquer body edge depth (visible along upper contour)
      traceElectricCorner(-3, -10);
      ctx.fillStyle = '#240d09';
      ctx.fill();
      ctx.strokeStyle = '#120604';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Classic 3-Tone Sunburst Lacquer Body
      traceElectricCorner(0, 0);
      const sbGrad = ctx.createRadialGradient(bodyJoinX + 220, cy, 42, bodyJoinX + 240, cy + 12, 390);
      sbGrad.addColorStop(0, '#f4b554');
      sbGrad.addColorStop(0.38, '#cd4e24');
      sbGrad.addColorStop(0.72, '#621911');
      sbGrad.addColorStop(1, '#1d0a08');
      ctx.fillStyle = sbGrad;
      ctx.fill();

      // Glossy sunlit bevel highlight clipped inside body
      ctx.save();
      ctx.clip();
      const gloss = ctx.createLinearGradient(bodyJoinX - 60, cy - joinHalfH - 125, bodyJoinX + 260, cy + 40);
      gloss.addColorStop(0, 'rgba(255, 246, 224, 0.32)');
      gloss.addColorStop(0.4, 'rgba(255, 236, 198, 0.07)');
      gloss.addColorStop(1, 'rgba(255, 236, 198, 0)');
      ctx.fillStyle = gloss;
      ctx.fillRect(bodyJoinX - 120, cy - 260, W - bodyJoinX + 200, 340);

      // Specular highlight ribbon along upper forearm bevel
      ctx.strokeStyle = 'rgba(255, 238, 200, 0.25)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(bodyJoinX - 60, cy - joinHalfH - 84);
      ctx.bezierCurveTo(bodyJoinX + 50, cy - joinHalfH - 102, bodyJoinX + 150, cy - joinHalfH - 50, W, cy - joinHalfH - 82);
      ctx.stroke();
      ctx.restore();

      // Warm dark anime ink outline around electric silhouette
      traceElectricCorner(0, 0);
      ctx.strokeStyle = '#1a0a07';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Chrome Strap Button on tip of upper cutaway horn!
      ctx.fillStyle = '#dfe5eb';
      ctx.strokeStyle = '#3b4046';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(bodyJoinX - 91, cy - joinHalfH - 68, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Sculpted Vintage Cream 3-Ply Pickguard
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(bodyJoinX + 24, cy - joinHalfH - 10);
      ctx.bezierCurveTo(bodyJoinX - 8, cy - joinHalfH - 48, bodyJoinX + 26, cy - joinHalfH - 72, bodyJoinX + 106, cy - joinHalfH - 44);
      ctx.bezierCurveTo(bodyJoinX + 190, cy - joinHalfH - 14, bodyJoinX + 232, cy - joinHalfH - 18, bridgeX - 24, cy - joinHalfH - 12);
      ctx.lineTo(bridgeX - 24, cy + joinHalfH + 16);
      ctx.bezierCurveTo(bridgeX + 18, cy + joinHalfH + 54, bridgeX - 18, cy + joinHalfH + 110, bodyJoinX + 210, cy + joinHalfH + 92);
      ctx.bezierCurveTo(bodyJoinX + 126, cy + joinHalfH + 74, bodyJoinX + 76, cy + joinHalfH + 80, bodyJoinX + 30, cy + joinHalfH + 60);
      ctx.bezierCurveTo(bodyJoinX + 4, cy + joinHalfH + 46, bodyJoinX + 18, cy + joinHalfH + 16, bodyJoinX + 24, cy + joinHalfH + 6);
      ctx.closePath();
      ctx.fillStyle = '#f2ead8';
      ctx.fill();
      ctx.strokeStyle = '#251e19';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();

      // 3 Detailed Strat Pickups (Neck, Middle, Slanted Bridge)
      const pSpacing = Math.max(54, (bridgeX - (bodyJoinX + 76)) / 3);
      const drawSingleCoil = (px, angle = 0) => {
        ctx.save();
        ctx.translate(px, cy);
        ctx.rotate(angle);
        const ph = joinHalfH * 1.95;
        ctx.fillStyle = '#231f1d';
        roundRect(ctx, -13, -ph / 2, 26, ph, 12);
        ctx.fill();
        ctx.strokeStyle = '#d6cebe';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // 6 chrome magnetic pole pieces aligned to strings
        for (let s = 0; s < 6; s++) {
          const py = (-1 + (s / 5) * 2) * (joinHalfH * 0.8);
          ctx.beginPath();
          ctx.arc(0, py, 3.8, 0, Math.PI * 2);
          ctx.fillStyle = '#d5dce3';
          ctx.fill();
          ctx.strokeStyle = '#50565c';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
        ctx.restore();
      };
      drawSingleCoil(bodyJoinX + 76, 0);
      drawSingleCoil(bodyJoinX + 76 + pSpacing, 0);
      drawSingleCoil(bodyJoinX + 76 + pSpacing * 2, 0.14);

      // Chrome Tremolo Bridge + 6 Saddles + Whammy Bar
      ctx.save();
      const brH = bridgeHalfH * 2 + 16;
      ctx.fillStyle = '#c8cfd6';
      roundRect(ctx, bridgeX - 14, cy - brH / 2, 44, brH, 5);
      ctx.fill();
      ctx.strokeStyle = '#3b4046';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      for (let s = 0; s < 6; s++) {
        const sy = stringYAt(s, bridgeX);
        ctx.fillStyle = '#eef2f6';
        roundRect(ctx, bridgeX - 7, sy - 5, 18, 10, 2);
        ctx.fill();
        ctx.strokeStyle = '#6c737b';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      // Chrome Whammy Bar sweeping gracefully down-right toward bottom dock
      ctx.strokeStyle = '#e0e6ec';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bridgeX + 14, cy + bridgeHalfH - 4);
      ctx.quadraticCurveTo(bridgeX + 66, cy + bridgeHalfH + 10, bridgeX + 112, cy + bridgeHalfH + 46);
      ctx.stroke();
      ctx.fillStyle = '#f5ebd6';
      ctx.beginPath();
      ctx.arc(bridgeX + 115, cy + bridgeHalfH + 48, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#40362c';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      // 5-Way Switch & Vintage Control Knobs peeking cleanly above bottom dock
      ctx.save();
      const ctrlY = cy + joinHalfH + 34;
      ctx.strokeStyle = '#25211e';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(bodyJoinX + 148, ctrlY + 6);
      ctx.lineTo(bodyJoinX + 178, ctrlY - 2);
      ctx.stroke();
      ctx.fillStyle = '#f6eedc';
      roundRect(ctx, bodyJoinX + 158, ctrlY - 7, 10, 15, 3);
      ctx.fill();
      ctx.strokeStyle = '#383029';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      for (let k = 0; k < 2; k++) {
        const kx = bodyJoinX + 206 + k * 42;
        const ky = ctrlY + 12 + k * 6;
        ctx.beginPath();
        ctx.arc(kx, ky, 13, 0, Math.PI * 2);
        ctx.fillStyle = '#f4ead4';
        ctx.fill();
        ctx.strokeStyle = '#4a3d31';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(kx, ky, 7, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(74, 61, 49, 0.4)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();

      ctx.restore();
    }

    // ========== B. LARGE CLOSE-UP TAPERED NECK & ROSEWOOD FRETBOARD (Extends Naturally Off Left Edge) ==========
    ctx.save();
    // Subtle mahogany neck back bevel visible slightly along upper edge
    ctx.beginPath();
    ctx.moveTo(-24, cy - nutHalfH - 5);
    ctx.lineTo(fbEndX, cy - joinHalfH - 4);
    ctx.lineTo(fbEndX, cy + joinHalfH + 3);
    ctx.lineTo(-24, cy + nutHalfH + 3);
    ctx.closePath();
    ctx.fillStyle = isElectric ? '#b9884c' : '#58321b';
    ctx.fill();
    ctx.strokeStyle = '#1f1008';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Main Rosewood Fretboard extending seamlessly off left viewport edge
    ctx.beginPath();
    ctx.moveTo(-24, cy - nutHalfH);
    ctx.lineTo(fbEndX, cy - joinHalfH);
    ctx.lineTo(fbEndX, cy + joinHalfH);
    ctx.lineTo(-24, cy + nutHalfH);
    ctx.closePath();

    const fbGrad = ctx.createLinearGradient(0, cy - joinHalfH, 0, cy + joinHalfH);
    if (!isElectric) {
      fbGrad.addColorStop(0, '#442818');
      fbGrad.addColorStop(0.5, '#543421');
      fbGrad.addColorStop(1, '#311b10');
    } else {
      fbGrad.addColorStop(0, '#32221a');
      fbGrad.addColorStop(0.5, '#422d22');
      fbGrad.addColorStop(1, '#231712');
    }
    ctx.fillStyle = fbGrad;
    ctx.fill();

    // Painterly rosewood grain
    ctx.save();
    ctx.clip();
    if (rosewoodPattern) {
      ctx.fillStyle = rosewoodPattern;
      ctx.fillRect(-24, cy - joinHalfH - 10, fbEndX + 30, joinHalfH * 2 + 20);
    }
    // Subtle sunlit edge sheen along top of fretboard
    const fbTopGlow = ctx.createLinearGradient(0, cy - joinHalfH, 0, cy - joinHalfH + 18);
    fbTopGlow.addColorStop(0, 'rgba(255, 232, 188, 0.22)');
    fbTopGlow.addColorStop(1, 'rgba(255, 232, 188, 0)');
    ctx.fillStyle = fbTopGlow;
    ctx.fillRect(-24, cy - joinHalfH, fbEndX + 30, 18);
    ctx.restore();

    // Warm cream fretboard binding & ink border
    ctx.strokeStyle = 'rgba(244, 218, 174, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // Compute 12 realistic progressively spaced frets
    const fretCount = 12;
    const fretSpan = fbEndX - nutX - 8;
    const fretXs = [nutX];
    let accum = 0;
    const weights = [];
    for (let f = 1; f <= fretCount; f++) {
      const w = Math.pow(0.954, f - 1);
      weights.push(w);
      accum += w;
    }
    let curX = nutX;
    for (let f = 0; f < fretCount; f++) {
      curX += (weights[f] / accum) * fretSpan;
      fretXs.push(curX);
    }

    // Bone Nut bar
    ctx.fillStyle = '#f5ead6';
    roundRect(ctx, nutX - 5, cy - nutHalfH + 1, 8, nutHalfH * 2 - 2, 2);
    ctx.fill();
    ctx.strokeStyle = '#3a2416';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Fret wires, pearl inlays & clickable Capo fret numbers (1..7)
    const inlayFrets = [3, 5, 7, 9, 12];
    const capoHotspots = [];
    for (let f = 1; f <= fretCount; f++) {
      const fx = fretXs[f];
      const halfH = neckHalfAt(fx);
      // Metallic fret wire with highlight
      ctx.strokeStyle = 'rgba(240, 230, 212, 0.68)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(fx, cy - halfH + 2);
      ctx.lineTo(fx, cy + halfH - 2);
      ctx.stroke();

      const midX = (fretXs[f - 1] + fx) / 2;
      if (inlayFrets.includes(f)) {
        ctx.fillStyle = 'rgba(248, 238, 218, 0.42)';
        if (f === 12) {
          ctx.beginPath();
          ctx.arc(midX, cy - halfH * 0.42, 4.8, 0, Math.PI * 2);
          ctx.arc(midX, cy + halfH * 0.42, 4.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(midX, cy, 5.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Top fret numbers: 1..7 are clickable to clamp/unclamp Capo directly!
      if (f <= 7) {
        const isCapoHere = state.capo === f;
        const numY = cy - neckHalfAt(midX) - 16;
        capoHotspots.push({ fret: f, x: midX, y: numY, r: 16 });
        if (!isCapoHere) {
          ctx.fillStyle = 'rgba(20, 15, 11, 0.56)';
          ctx.beginPath();
          ctx.arc(midX, numY, 9.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(246, 224, 184, 0.84)';
          ctx.font = '700 10px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(f), midX, numY + 0.5);
        }
      } else if (f === 9 || f === 12) {
        ctx.fillStyle = 'rgba(246, 224, 184, 0.65)';
        ctx.font = '600 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(f), midX, cy - neckHalfAt(midX) - 12);
      }
    }

    // ========== C. 6 REAL VIBRATING METALLIC/BRONZE STRINGS ==========
    const stringYs = [];
    const stringLabels = ['6E', '5A', '4D', '3G', '2B', '1e'];

    for (let s = 0; s < 6; s++) {
      const yNut = stringYAt(s, nutX);
      const yBridge = stringYAt(s, bridgeX);
      stringYs.push((yNut + yBridge) / 2);

      // Clean string gauge badge to the left of the bone nut
      ctx.fillStyle = 'rgba(248, 232, 202, 0.88)';
      ctx.font = '700 10px Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(stringLabels[s], nutX - 11, yNut);

      // Update string physics vibration
      const st = state.strings[s];
      st.phase += 0.64 + s * 0.14;
      st.amp *= 0.91;
      if (st.amp < 0.005) st.amp = 0;
      st.glow *= 0.93;
      if (st.glow < 0.01) st.glow = 0;
      st.activeFretAlpha *= 0.94;

      const thickness = 3.0 - s * 0.34;
      const baseColor = isElectric
        ? (s < 3 ? '#d5dde6' : '#f0f5fa')
        : (s < 4 ? '#dfae6e' : '#ecdfc9');

      // Active vibrating start point (Capo fret or Nut -> Bridge)
      const activeStartX = (state.capo > 0 && state.capo <= 7)
        ? (fretXs[state.capo - 1] + fretXs[state.capo]) / 2
        : nutX;

      ctx.save();
      if (st.glow > 0.04) {
        ctx.shadowColor = isElectric ? '#7be3ff' : '#ffd384';
        ctx.shadowBlur = 13 * st.glow;
      }
      ctx.strokeStyle = st.glow > 0.15 ? (isElectric ? '#b6f0ff' : '#ffe6ad') : baseColor;
      ctx.lineWidth = thickness;

      ctx.beginPath();
      // Static tensioned segment behind Capo if clamped
      if (activeStartX > nutX) {
        ctx.moveTo(nutX, yNut);
        ctx.lineTo(activeStartX, stringYAt(s, activeStartX));
      }
      const vibMax = st.amp * (7.2 - s * 0.4);
      const steps = 42;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = activeStartX + u * (bridgeX - activeStartX);
        const baseY = stringYAt(s, x);
        const env = Math.sin(u * Math.PI);
        const dy = vibMax > 0.05 ? Math.sin(st.phase + u * 2.4) * vibMax * env : 0;
        if (i === 0 && activeStartX <= nutX) ctx.moveTo(x, baseY + dy);
        else ctx.lineTo(x, baseY + dy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // ========== D. REAL SPRING-LOADED TRIGGER CAPO (Shown when Capo 1–7, clean when 0) ==========
    if (state.capo > 0 && state.capo <= 7) {
      const capoX = (fretXs[state.capo - 1] + fretXs[state.capo]) / 2;
      const halfH = neckHalfAt(capoX);

      ctx.save();
      ctx.translate(capoX, cy);

      // Soft cast shadow onto fretboard & strings
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      roundRect(ctx, -4, -halfH - 5, 19, halfH * 2 + 16, 6);
      ctx.fill();

      // Ergonomic metallic twin trigger levers extending cleanly below the neck (above bottom dock!)
      ctx.strokeStyle = '#7c7268';
      ctx.lineWidth = 1.5;
      // Rear lever
      ctx.fillStyle = '#2c2724';
      ctx.beginPath();
      ctx.moveTo(-3, halfH + 2);
      ctx.quadraticCurveTo(-20, halfH + 18, -14, halfH + 34);
      ctx.lineTo(-5, halfH + 32);
      ctx.quadraticCurveTo(-8, halfH + 18, 4, halfH + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Front squeeze handle
      ctx.fillStyle = '#3d3632';
      ctx.beginPath();
      ctx.moveTo(5, halfH + 2);
      ctx.quadraticCurveTo(22, halfH + 18, 16, halfH + 34);
      ctx.lineTo(7, halfH + 32);
      ctx.quadraticCurveTo(11, halfH + 18, 0, halfH + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Spring pivot hinge pin at bottom edge of neck
      ctx.beginPath();
      ctx.arc(2, halfH + 5, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = '#b4aba1';
      ctx.fill();
      ctx.strokeStyle = '#201b18';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(2, halfH + 5, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#201b18';
      ctx.fill();

      // Curved top gripping hook wrapping snugly around top edge of neck
      ctx.fillStyle = '#2c2623';
      ctx.strokeStyle = '#f2b75b';
      ctx.lineWidth = 1.6;
      roundRect(ctx, -9, -halfH - 11, 18, 14, 5);
      ctx.fill();
      ctx.stroke();

      // Main heavy clamping bar pressing across all 6 strings
      const barGrad = ctx.createLinearGradient(-9, 0, 10, 0);
      barGrad.addColorStop(0, '#1d1917');
      barGrad.addColorStop(0.42, '#534b44');
      barGrad.addColorStop(1, '#171412');
      ctx.fillStyle = barGrad;
      ctx.strokeStyle = '#f2b75b';
      ctx.lineWidth = 1.8;
      roundRect(ctx, -8.5, -halfH - 6, 17, halfH * 2 + 12, 6);
      ctx.fill();
      ctx.stroke();

      // Dense black rubber fret pressure pad
      ctx.fillStyle = '#0e0d0c';
      roundRect(ctx, -3.5, -halfH - 1, 7, halfH * 2 + 2, 2);
      ctx.fill();

      // Crisp dark pill label right above Capo
      const pillY = -halfH - 34;
      ctx.fillStyle = 'rgba(18, 13, 10, 0.9)';
      ctx.strokeStyle = 'rgba(242, 183, 91, 0.78)';
      ctx.lineWidth = 1.2;
      roundRect(ctx, -34, pillY, 68, 19, 9.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd384';
      ctx.font = '700 10.5px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`CAPO ${state.capo}品`, 0, pillY + 9.5);

      ctx.restore();
    }

    // ========== E. CHORD FINGERING / LIVE MELODY FRET DOTS ==========
    if (state.mode === 'chord') {
      const chord = Parser.resolveChord(state.activeChordName);
      if (chord) {
        for (let s = 0; s < 6; s++) {
          const fret = chord.frets[s];
          if (fret < 0) {
            const y = stringYAt(s, nutX + 14);
            ctx.fillStyle = '#ff8b70';
            ctx.font = '700 13px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('×', nutX + 14, y);
          } else if (fret === 0) {
            const oxPos = state.capo > 0 ? (fretXs[state.capo] + 14) : (nutX + 14);
            const y = stringYAt(s, oxPos);
            ctx.beginPath();
            ctx.arc(oxPos, y, 5.2, 0, Math.PI * 2);
            ctx.strokeStyle = '#9be0b0';
            ctx.lineWidth = 2.0;
            ctx.stroke();
          } else {
            const vf = Math.min(fretCount, fret + state.capo);
            const fx = (fretXs[vf - 1] + fretXs[vf]) / 2;
            const y = stringYAt(s, fx);
            ctx.beginPath();
            ctx.arc(fx, y, 9.5, 0, Math.PI * 2);
            ctx.fillStyle = state.strings[s].glow > 0.15 ? '#ffd384' : 'rgba(242, 183, 91, 0.92)';
            ctx.fill();
            ctx.strokeStyle = '#fff5df';
            ctx.lineWidth = 1.6;
            ctx.stroke();

            ctx.fillStyle = '#1b1209';
            ctx.font = '700 10.5px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(fret), fx, y + 0.5);
          }
        }
      }
    } else {
      for (let s = 0; s < 6; s++) {
        const st = state.strings[s];
        if (st.activeFretAlpha > 0.06 && st.activeFret >= 0) {
          const vf = Math.min(fretCount, st.activeFret + state.capo);
          const fx = vf === 0 ? (nutX + 14) : (fretXs[vf - 1] + fretXs[vf]) / 2;
          const y = stringYAt(s, fx);
          ctx.save();
          ctx.globalAlpha = st.activeFretAlpha;
          ctx.beginPath();
          ctx.arc(fx, y, 10, 0, Math.PI * 2);
          ctx.fillStyle = isElectric ? '#8de7ff' : '#ffd384';
          ctx.shadowColor = isElectric ? '#5ed6ff' : '#f2b75b';
          ctx.shadowBlur = 14;
          ctx.fill();
          ctx.fillStyle = '#1a120a';
          ctx.font = '700 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(st.activeFret), fx, y + 0.5);
          ctx.restore();
        }
      }
    }

    // ========== F. LIVE CHORD / NOTE BADGE (Cleanly floating in open air above middle neck) ==========
    ctx.save();
    if (state.mode === 'chord') {
      const targetEv = state.isPlaying ? getCurrentTargetEvent() : null;
      const badgeX = Math.max(220, bodyJoinX - 310);
      const badgeY = cy - joinHalfH - 54;
      ctx.fillStyle = 'rgba(20, 15, 11, 0.86)';
      ctx.strokeStyle = 'rgba(242, 183, 91, 0.6)';
      ctx.lineWidth = 1.2;
      roundRect(ctx, badgeX, badgeY, 178, 25, 12.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd384';
      ctx.font = '700 12px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const nextHint = targetEv && targetEv.chord !== state.activeChordName ? ` → 下个 ${targetEv.chord}` : '';
      ctx.fillText(`当前和弦：${state.activeChordName}${nextHint}`, badgeX + 12, badgeY + 12.5);
    } else if (state.lastNoteText && (now - state.lastNoteTime) < 2200) {
      const alpha = Math.max(0, 1 - (now - state.lastNoteTime) / 2200);
      ctx.globalAlpha = Math.min(1, alpha * 1.4);
      const badgeX = Math.max(220, bodyJoinX - 280);
      const badgeY = cy - joinHalfH - 54;
      ctx.fillStyle = 'rgba(20, 15, 11, 0.84)';
      ctx.strokeStyle = 'rgba(242, 183, 91, 0.5)';
      ctx.lineWidth = 1.1;
      roundRect(ctx, badgeX, badgeY, 150, 23, 11.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd384';
      ctx.font = '600 11.5px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.lastNoteText, badgeX + 12, badgeY + 11.5);
    }
    ctx.restore();

    guitarGeom = { W, H, stringYs, capoHotspots };
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // ========== Mouse Interaction on the Guitar Canvas ==========
  function getStringAtPointer(ev) {
    if (!guitarGeom) return -1;
    const rect = guitarCanvas.getBoundingClientRect();
    const y = ev.clientY - rect.top;
    let closest = -1;
    let bestDist = 18;
    for (let s = 0; s < 6; s++) {
      const d = Math.abs(y - guitarGeom.stringYs[s]);
      if (d < bestDist) {
        bestDist = d;
        closest = s;
      }
    }
    return closest;
  }

  function pluckGuitarCanvasString(sIdx) {
    if (sIdx < 0 || sIdx > 5) return;
    if (state.mode === 'chord') {
      performChordPluck(sIdx, 0.85);
    } else {
      const midi = TUNING[sIdx];
      engine.playNote(midi, { velocity: 0.85, stringIndex: sIdx });
      exciteString(sIdx, 0, 0.85);
    }
  }

  guitarCanvas.addEventListener('pointerdown', (e) => {
    // Check if user clicked a fret number (1..7) above the neck to quickly clamp/unclamp Capo!
    if (guitarGeom && guitarGeom.capoHotspots) {
      const rect = guitarCanvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      for (const h of guitarGeom.capoHotspots) {
        const dist = Math.hypot(px - h.x, py - h.y);
        if (dist <= h.r + 4) {
          const nextCapo = state.capo === h.fret ? 0 : h.fret;
          updateCapo(nextCapo);
          showToast(nextCapo === 0 ? '已卸下变调夹（回到原调）' : `变调夹已夹在 ${nextCapo} 品`);
          return;
        }
      }
    }
    state.mouseDownOnGuitar = true;
    const s = getStringAtPointer(e);
    state.lastMouseString = s;
    if (s >= 0) pluckGuitarCanvasString(s);
  });

  guitarCanvas.addEventListener('pointermove', (e) => {
    if (!state.mouseDownOnGuitar) return;
    const s = getStringAtPointer(e);
    if (s >= 0 && s !== state.lastMouseString) {
      state.lastMouseString = s;
      pluckGuitarCanvasString(s);
    }
  });

  window.addEventListener('pointerup', () => {
    state.mouseDownOnGuitar = false;
    state.lastMouseString = -1;
  });

  // ========== Main 60fps Animation & Transport Loop ==========
  function tick(now) {
    if (state.isPlaying && state.currentSong) {
      const dtSec = Math.min(0.06, (now - state.lastFrameTs) / 1000) * state.speed;
      state.lastFrameTs = now;

      const song = state.currentSong;
      const list = song.mode === 'melody' ? song.notes : song.events;

      if (state.isDemo) {
        // Automatic demo playback
        state.songTime += dtSec;
        while (state.nextIdx < list.length && list[state.nextIdx].time <= state.songTime) {
          const item = list[state.nextIdx];
          if (song.mode === 'melody') {
            const pos = midiToGuitarPos(item.midi);
            engine.playNote(item.midi, { velocity: item.velocity || 0.84, stringIndex: pos.stringIndex });
            exciteString(pos.stringIndex, pos.fret, item.velocity || 0.84);
          } else {
            state.activeChordName = item.chord;
            if (item.action === 'pluck') performChordPluck(item.stringIndex, 0.84);
            else if (item.action === 'down') performChordStrum('down', 0.86);
            else if (item.action === 'up') performChordStrum('up', 0.78);
            else if (item.action === 'choke') performChoke();
          }
          state.nextIdx++;
          updateMetaUI();
          updateKeyboardHighlights();
        }
      } else {
        // Interactive follow-along playback
        const target = getCurrentTargetEvent();
        if (state.waitMode && target && state.songTime >= target.time) {
          // Pause gently on the note until the player hits it
          if (!state.isWaitingForInput) {
            state.isWaitingForInput = true;
            state.songTime = target.time;
            updateMetaUI();
            updateKeyboardHighlights();
          }
        } else {
          state.isWaitingForInput = false;
          state.songTime += dtSec;
          // In non-wait mode, auto-advance missed notes past -0.35s
          if (!state.waitMode) {
            while (state.nextIdx < list.length && list[state.nextIdx].time < state.songTime - 0.35) {
              state.nextIdx++;
              updateMetaUI();
              updateKeyboardHighlights();
            }
          }
        }
      }

      // Trigger MIDI accompaniment backing track notes (paused when waiting for user)
      if (state.accompOn && !state.isWaitingForInput && song.accomp && song.accomp.length > 0) {
        while (state.nextAccompIdx < song.accomp.length && song.accomp[state.nextAccompIdx].time <= state.songTime) {
          const an = song.accomp[state.nextAccompIdx];
          engine.playAccompNote(an.midi, an.duration / state.speed, an.velocity || 0.52);
          state.nextAccompIdx++;
        }
      }

      // Song finished
      if (state.nextIdx >= list.length && state.songTime >= song.duration) {
        const wasDemo = state.isDemo;
        stopPlayback();
        showToast(wasDemo ? '示范播放完毕，轮到你弹啦！' : `演奏完成！共完成 ${state.hitCount} 个音符`);
      }
    }

    // Update ambient studio reactive lighting
    const level = engine.getOutputLevel();
    state.ampGlowAlpha = state.ampGlowAlpha * 0.85 + level * 0.65;
    ampGlowEl.style.opacity = Math.min(0.85, state.ampGlowAlpha).toFixed(3);
    sunShimmerEl.style.opacity = (0.42 + Math.min(0.32, state.ampGlowAlpha * 0.45)).toFixed(3);

    state.drumGlowAlpha *= 0.88;
    drumGlowEl.style.opacity = state.drumGlowAlpha.toFixed(3);

    renderGuideCanvas(now);
    renderGuitarCanvas(now);
    requestAnimationFrame(tick);
  }

  // Drum kit visual reaction callback
  engine.onDrumHit = (type) => {
    state.drumGlowAlpha = type === 'kick' || type === 'accent' ? 0.82 : (type === 'snare' ? 0.62 : 0.34);
  };

  // ========== UI Controls Wiring ==========
  // Mode switch
  $('mode-switch').querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.mode;
      if (m === state.mode) return;
      state.mode = m;
      $('mode-switch').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      $('layout-switch').classList.toggle('hidden', m !== 'melody');
      $('wrap-accomp').classList.toggle('hidden', m !== 'melody');
      $('wrap-auto-strum').classList.toggle('hidden', m !== 'chord');
      refreshSongSelect();
      renderKeyboardDock();
    });
  });

  // Guitar switch (Acoustic / Electric)
  $('guitar-switch').querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const g = btn.dataset.guitar;
      state.guitarType = g;
      engine.setGuitarType(g);
      $('guitar-switch').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      showToast(g === 'electric' ? '已切换：电吉他（试试打开 DRIVE 过载踏板）' : '已切换：原声民谣木吉他');
    });
  });

  // Melody keyboard layout switch
  $('layout-switch').querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.layout = btn.dataset.layout;
      $('layout-switch').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderKeyboardDock();
    });
  });

  // Song select
  songSelect.addEventListener('change', () => {
    const all = getAllSongsForMode(state.mode);
    const chosen = all.find((s) => s.id === songSelect.value);
    if (chosen) loadSong(chosen);
  });

  // Transport buttons
  $('btn-play').addEventListener('click', () => {
    if (state.isPlaying && !state.isDemo) stopPlayback();
    else startPlayback(false);
  });

  $('btn-demo').addEventListener('click', () => {
    if (state.isPlaying && state.isDemo) stopPlayback();
    else startPlayback(true);
  });

  $('btn-restart').addEventListener('click', restartSong);

  $('chk-wait').addEventListener('change', (e) => {
    state.waitMode = e.target.checked;
    if (!state.waitMode) state.isWaitingForInput = false;
    updateMetaUI();
  });

  $('chk-accomp').addEventListener('change', (e) => {
    state.accompOn = e.target.checked;
  });

  $('chk-auto-strum').addEventListener('change', (e) => {
    state.autoStrumOnChord = e.target.checked;
  });

  $('speed-select').addEventListener('change', (e) => {
    state.speed = parseFloat(e.target.value) || 1.0;
  });

  // Drums
  $('drum-select').addEventListener('change', (e) => {
    engine.setDrumStyle(e.target.value);
    if (e.target.value !== 'off') {
      showToast('右前方架子鼓已加入伴奏');
    }
  });

  // Capo
  const CAPO_KEYS = ['原调 E-A-D-G-B-E', '+1 半音 (F)', '+2 半音 (F#)', '+3 半音 (G)', '+4 半音 (Ab)', '+5 半音 (A)', '+6 半音 (Bb)', '+7 半音 (B)'];
  function updateCapo(val) {
    state.capo = Math.max(0, Math.min(7, val));
    engine.setCapo(state.capo);
    $('capo-num').textContent = state.capo;
    $('capo-key-hint').textContent = CAPO_KEYS[state.capo];
  }
  $('capo-down').addEventListener('click', () => updateCapo(state.capo - 1));
  $('capo-up').addEventListener('click', () => updateCapo(state.capo + 1));

  // Effects Pedalboard
  function setFxToggle(fxName, on) {
    engine.setEffect(fxName + 'On', on);
    $('pedal-' + fxName).classList.toggle('active', on);
    $('led-' + fxName).classList.toggle('on', on);
  }

  $('sw-drive').addEventListener('click', () => setFxToggle('drive', !engine.fx.driveOn));
  $('sw-delay').addEventListener('click', () => setFxToggle('delay', !engine.fx.delayOn));
  $('sw-reverb').addEventListener('click', () => setFxToggle('reverb', !engine.fx.reverbOn));

  $('knob-drive').addEventListener('input', (e) => {
    engine.setEffect('drive', parseFloat(e.target.value));
    if (!engine.fx.driveOn) setFxToggle('drive', true);
  });
  $('knob-delay').addEventListener('input', (e) => {
    engine.setEffect('delayMix', parseFloat(e.target.value));
    if (!engine.fx.delayOn) setFxToggle('delay', true);
  });
  $('knob-reverb').addEventListener('input', (e) => {
    engine.setEffect('reverbMix', parseFloat(e.target.value));
    if (!engine.fx.reverbOn) setFxToggle('reverb', true);
  });
  $('knob-tone').addEventListener('input', (e) => engine.setEffect('tone', parseFloat(e.target.value)));
  $('knob-vol').addEventListener('input', (e) => engine.setMasterVolume(parseFloat(e.target.value)));

  // ========== Recording & WAV Export ==========
  $('btn-record').addEventListener('click', () => {
    const btn = $('btn-record');
    if (!engine.isRecording) {
      engine.startRecording();
      btn.classList.add('recording');
      $('rec-result').classList.add('hidden');
      const start = Date.now();
      $('rec-label').textContent = '00:00';
      state.recTimer = setInterval(() => {
        const s = Math.floor((Date.now() - start) / 1000);
        const mm = String(Math.floor(s / 60)).padStart(2, '0');
        const ss = String(s % 60).padStart(2, '0');
        $('rec-label').textContent = `${mm}:${ss}`;
      }, 300);
      showToast('录音开始，直接弹奏即可录下排练室里的声音');
    } else {
      clearInterval(state.recTimer);
      btn.classList.remove('recording');
      $('rec-label').textContent = '录音';
      const res = engine.stopRecording();
      if (res) {
        if (state.lastRecUrl) URL.revokeObjectURL(state.lastRecUrl);
        state.lastRecUrl = res.url;
        $('btn-rec-download').href = res.url;
        $('btn-rec-download').download = `studio-guitar-${Date.now()}.wav`;
        $('rec-result').classList.remove('hidden');
        showToast(`录音完成（${res.durationSec.toFixed(1)} 秒），可试听或下载 WAV`);
      }
    }
  });

  $('btn-rec-play').addEventListener('click', () => {
    if (!state.lastRecUrl) return;
    if (state.recAudioEl) {
      state.recAudioEl.pause();
      state.recAudioEl = null;
      $('btn-rec-play').textContent = '▶';
      return;
    }
    const audio = new Audio(state.lastRecUrl);
    state.recAudioEl = audio;
    $('btn-rec-play').textContent = '■';
    audio.onended = () => {
      state.recAudioEl = null;
      $('btn-rec-play').textContent = '▶';
    };
    audio.play();
  });

  // ========== Import Modal & Global MIDI Drag-and-Drop ==========
  const importModal = $('import-modal');
  const importErr = $('import-error');

  function showImportError(msg) {
    importErr.textContent = msg;
    importErr.classList.remove('hidden');
  }
  function clearImportError() {
    importErr.classList.add('hidden');
  }

  function openImportModal(tab = 'midi') {
    clearImportError();
    importModal.classList.remove('hidden');
    switchImportTab(tab);
    renderCustomSongsManager();
  }

  function switchImportTab(tab) {
    $('import-tabs').querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    ['midi', 'jianpu', 'chord', 'manage'].forEach((t) => $('pane-' + t).classList.toggle('active', t === tab));
  }

  $('btn-import').addEventListener('click', () => openImportModal('midi'));
  $('btn-close-import').addEventListener('click', () => importModal.classList.add('hidden'));
  $('import-tabs').querySelectorAll('.tab-btn').forEach((b) => b.addEventListener('click', () => {
    clearImportError();
    switchImportTab(b.dataset.tab);
  }));

  // Help Modal
  $('btn-help').addEventListener('click', () => $('help-modal').classList.remove('hidden'));
  $('btn-close-help').addEventListener('click', () => $('help-modal').classList.add('hidden'));

  // Close modals on backdrop click
  [importModal, $('help-modal')].forEach((m) => {
    m.addEventListener('click', (e) => {
      if (e.target === m) m.classList.add('hidden');
    });
  });

  // Handle MIDI File
  function handleMidiFile(file) {
    if (!file) return;
    clearImportError();
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = Parser.parseMidiArrayBuffer(reader.result, file.name);
        state.pendingMidi = parsed;
        const sel = $('midi-track-select');
        sel.innerHTML = '';
        parsed.tracks.forEach((tr, i) => {
          const opt = document.createElement('option');
          opt.value = i;
          opt.textContent = `${i === parsed.bestLeadIdx ? '★ 推荐主旋律 · ' : ''}${tr.name}（${tr.noteCount} 音符）`;
          sel.appendChild(opt);
        });
        sel.value = parsed.bestLeadIdx;
        $('midi-preview-info').textContent = `已解析《${parsed.title}》，共 ${parsed.tracks.length} 条音轨，速度约 ${parsed.bpm} BPM`;
        $('midi-config').classList.remove('hidden');
        importModal.classList.remove('hidden');
        switchImportTab('midi');
      } catch (err) {
        openImportModal('midi');
        showImportError(err.message || 'MIDI 文件解析失败');
      }
    };
    reader.readAsArrayBuffer(file);
  }

  $('midi-dropzone').addEventListener('click', () => $('midi-file-input').click());
  $('midi-file-input').addEventListener('change', (e) => handleMidiFile(e.target.files[0]));

  $('btn-midi-confirm').addEventListener('click', () => {
    if (!state.pendingMidi) return;
    const leadIdx = parseInt($('midi-track-select').value, 10) || 0;
    const autoTr = $('midi-auto-transpose').checked;
    const song = Parser.buildMidiPlayableSong(state.pendingMidi, leadIdx, autoTr);
    // Switch to melody mode if currently in chord mode
    if (state.mode !== 'melody') {
      $('mode-switch').querySelector('[data-mode="melody"]').click();
    }
    state.customSongs.push(song);
    saveCustomSongs();
    refreshSongSelect(song.id);
    importModal.classList.add('hidden');
    showToast(`已导入 MIDI《${song.title}》，按“开始跟弹”即可开弹`);
  });

  // Global drag-and-drop for .mid files
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth++;
    $('drop-overlay').classList.remove('hidden');
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) $('drop-overlay').classList.add('hidden');
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    $('drop-overlay').classList.add('hidden');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleMidiFile(file);
  });

  // Jianpu paste tab
  $('btn-jp-sample').addEventListener('click', () => {
    $('jp-title').value = '茉莉花（片段）';
    $('jp-bpm').value = 88;
    $('jp-text').value = '3 3/ 5/ 6/ +1/ +1/ 6/ | 5 5/ 6/ 5 - | 3 3/ 5/ 6/ +1/ +1/ 6/ | 5 5/ 6/ 5 - | 5 5 5 3/ 5/ | 6 6 5 - | 3 2/ 3/ 5 3/ 2/ | 1 1/ 2/ 1 -';
  });

  $('btn-jp-save').addEventListener('click', () => {
    clearImportError();
    try {
      const song = Parser.parseJianpuText(
        $('jp-text').value,
        $('jp-title').value || '自定义简谱',
        parseInt($('jp-bpm').value, 10) || 92
      );
      if (state.mode !== 'melody') {
        $('mode-switch').querySelector('[data-mode="melody"]').click();
      }
      state.customSongs.push(song);
      saveCustomSongs();
      refreshSongSelect(song.id);
      importModal.classList.add('hidden');
    } catch (err) {
      showImportError(err.message);
    }
  });

  // Chord sheet paste tab
  $('btn-ch-sample').addEventListener('click', () => {
    $('ch-title').value = '午后海风民谣';
    $('ch-bpm').value = 86;
    $('ch-text').value = 'C | Em | Am | Em | F | C | Dm | G';
  });

  $('btn-ch-save').addEventListener('click', () => {
    clearImportError();
    try {
      const song = Parser.parseChordSheetText(
        $('ch-text').value,
        $('ch-title').value || '自定义和弦谱',
        parseInt($('ch-bpm').value, 10) || 86,
        $('ch-pattern').value
      );
      state.customSongs.push(song);
      saveCustomSongs();
      if (state.mode !== 'chord') {
        $('mode-switch').querySelector('[data-mode="chord"]').click();
      }
      refreshSongSelect(song.id);
      importModal.classList.add('hidden');
    } catch (err) {
      showImportError(err.message);
    }
  });

  // Manage local custom songs
  function renderCustomSongsManager() {
    const box = $('custom-songs-list');
    if (state.customSongs.length === 0) {
      box.innerHTML = `<div class="dz-sub" style="padding:16px;text-align:center;">还没有本地收藏的曲谱，导入 MIDI 或保存自定义简谱/和弦谱后会出现在这里。</div>`;
      return;
    }
    box.innerHTML = state.customSongs.map((s) => `
      <div class="custom-item">
        <div>
          <strong>${s.title}</strong>
          <div class="mini-label">${s.mode === 'melody' ? '指弹旋律' : '和弦扫弦'} · ${s.artist}</div>
        </div>
        <button class="studio-btn" data-del="${s.id}">删除</button>
      </div>
    `).join('');
    box.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.customSongs = state.customSongs.filter((x) => x.id !== btn.dataset.del);
        saveCustomSongs();
        renderCustomSongsManager();
        refreshSongSelect();
      });
    });
  }

  // Toast helper
  function showToast(msg) {
    const el = $('now-playing-toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  // Prevent focused buttons/selects/checkboxes/sliders from hijacking guitar keyboard play
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest('button')) {
      e.target.closest('button').blur();
    }
  });
  document.querySelectorAll('select').forEach((sel) => {
    sel.addEventListener('change', () => sel.blur());
  });
  document.querySelectorAll('input[type="checkbox"], input[type="range"]').forEach((el) => {
    el.addEventListener('change', () => el.blur());
    el.addEventListener('pointerup', () => el.blur());
  });

  // ========== Boot ==========
  loadCustomSongs();
  refreshSongSelect('canon-c');
  renderKeyboardDock();
  resizeCanvases();
  requestAnimationFrame(tick);
})();
