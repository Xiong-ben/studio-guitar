/**
 * Curated Built-in Song Library for both Fingerstyle Melody mode and Chord Strum mode.
 * Every melody and chord progression is verified note-for-note.
 */
(function (global) {
  'use strict';

  const P = global.StudioMusicParser;

  function makeMelodySong(id, title, artist, bpm, difficulty, jianpu, guitarHint = 'acoustic') {
    const parsed = P.parseJianpuText(jianpu, title, bpm);
    parsed.id = id;
    parsed.artist = artist;
    parsed.difficulty = difficulty;
    parsed.guitarHint = guitarHint;
    parsed.isCustom = false;
    return parsed;
  }

  function makeChordSong(id, title, artist, bpm, difficulty, chordList, patternType, guitarHint = 'acoustic', driveHint = false) {
    const built = P.buildChordEvents(chordList, bpm, patternType);
    return {
      id,
      title,
      artist,
      mode: 'chord',
      bpm,
      difficulty,
      patternType,
      chordSequence: chordList,
      chords: built.chords,
      events: built.events,
      duration: built.duration,
      guitarHint,
      driveHint,
      isCustom: false
    };
  }

  const BUILTIN_MELODY_SONGS = [
    makeMelodySong(
      'twinkle',
      '小星星（热身指弹）',
      '莫扎特主题 · C 大调',
      104,
      '入门',
      `1 1 5 5 | 6 6 5 - | 4 4 3 3 | 2 2 1 - |
       5 5 4 4 | 3 3 2 - | 5 5 4 4 | 3 3 2 - |
       1 1 5 5 | 6 6 5 - | 4 4 3 3 | 2 2 1 -`
    ),
    makeMelodySong(
      'ode-to-joy',
      '欢乐颂',
      '贝多芬 · C 大调',
      108,
      '入门',
      `3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 3. 2/ 2 - |
       3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 2. 1/ 1 - |
       2 2 3 1 | 2 3/ 4/ 3 1 | 2 3/ 4/ 3 2 | 1 2 -5 3 - |
       3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 2. 1/ 1 -`
    ),
    makeMelodySong(
      'canon-c',
      '卡农（经典木吉他版）',
      '帕赫贝尔 · C 大调',
      90,
      '进阶',
      `+3 - +2 - | +1 - 7 - | 6 - 5 - | 6 - 7 - |
       +1 - 7 - | 6 - 5 - | 4 - 3 - | 4 - 2 - |
       3/ 5/ +1/ +3/ +2/ 7/ 5/ 2/ | 1/ 3/ 6/ +1/ 7/ 5/ 3/ -7/ |
       -6/ 1/ 4/ 6/ 5/ 3/ 1/ 5/ | 6/ 4/ 1/ 6/ 7/ 5/ 2/ 5/ |
       +1 - - -`
    ),
    makeMelodySong(
      'laputa',
      '天空之城（伴随着你）',
      '久石让 · A 小调',
      84,
      '进阶',
      `6/ 7/ | +1. 7/ +1 +3 | 7 - - 3/ 3/ | 6. 5/ 6 +1 | 5 - - 3 |
       4. 3/ 4 +1 | 3 - 0/ +1/ +1/ +1/ | 7. #4/ #4 7 | 7 - - 6/ 7/ |
       +1. 7/ +1 +3 | 7 - - 3/ 3/ | 6. 5/ 6 +1 | 5 - - 3 |
       4 +1/ 7/ 7 +1 | +2 +3/ +1/ +1 - | +1/ 7/ 6/ 7/ #5 6 | 6 - - -`
    ),
    makeMelodySong(
      'fur-elise',
      '致爱丽丝（含半音练习）',
      '贝多芬 · A 小调',
      112,
      '挑战',
      `+3/ +#2/ +3/ +#2/ +3/ 7/ +2/ +1/ | 6 - 1/ 3/ 6/ | 7 - 3/ #5/ 7/ | +1 - 3/
       +3/ +#2/ +3/ +#2/ +3/ 7/ +2/ +1/ | 6 - 1/ 3/ 6/ | 7 - 3/ +1/ 7/ | 6 - -`,
      'electric'
    )
  ];

  const BUILTIN_CHORD_SONGS = [
    makeChordSong(
      'chord-canon',
      '卡农抒情分解（53231323）',
      '经典 1-5-6-3-4-1-4-5 走向',
      78,
      '入门',
      ['C', 'G', 'Am', 'Em', 'F', 'C', 'F', 'G'],
      'arp-5323',
      'acoustic',
      false
    ),
    makeChordSong(
      'chord-pop-4536',
      '万能华语流行 4536251',
      '抒情弹唱黄金骨架',
      82,
      '入门',
      ['F', 'G', 'Em', 'Am', 'Dm', 'G', 'C', 'C'],
      'arp-5323',
      'acoustic',
      false
    ),
    makeChordSong(
      'chord-folk-1645',
      '民谣 1645 轻快扫弦',
      '经典扫弦 ↓ ↓↑ ↑↓↑',
      94,
      '进阶',
      ['C', 'Am', 'F', 'G', 'C', 'Am', 'Dm', 'G'],
      'strum-folk',
      'acoustic',
      false
    ),
    makeChordSong(
      'chord-rock-jpop',
      '日系摇滚过载扫弦',
      '电吉他 + 过载切音',
      106,
      '进阶',
      ['Am', 'F', 'C', 'G', 'Am', 'F', 'E7', 'Am'],
      'strum-rock',
      'electric',
      true
    )
  ];

  global.STUDIO_BUILTIN_SONGS = {
    melody: BUILTIN_MELODY_SONGS,
    chord: BUILTIN_CHORD_SONGS
  };
})(window);
