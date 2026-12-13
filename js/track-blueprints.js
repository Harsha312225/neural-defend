(function (global) {
  'use strict';

  const NeuroBeat = (global.NeuroBeat = global.NeuroBeat || {});

  const NOTE_MAP = {
    C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5,
    'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11
  };

  function noteToMidi(noteName) {
    if (typeof noteName === 'number') return noteName;
    const match = /^([A-G](?:#|b)?)(-?\d)$/.exec(String(noteName).trim());
    if (!match) return 60;
    const semitone = NOTE_MAP[match[1]];
    const octave = parseInt(match[2], 10);
    return (octave + 1) * 12 + semitone;
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function noteToFreq(noteName) {
    return midiToFreq(noteToMidi(noteName));
  }

  /**
   * Deterministic PRNG (Mulberry32) so Daily Challenge & Endless waves
   * are reproducible and fair.
   */
  function createRng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * 4 Distinct Predefined Tracks across EDM, Synthwave, Phonk, and Electronic.
   * All timing is specified in 16th-note steps (4 steps = 1 beat, 16 steps = 1 bar).
   * Step 0 of Bar 0 starts at t = 0.0s. Playable notes begin at Bar 1 (step 16)
   * so players get a clean 1-bar rhythmic intro pulse while the first tiles descend.
   */
  const TRACKS = [
    {
      id: 'neon-overdrive',
      title: 'NEON OVERDRIVE',
      artist: 'NeuroSynth Collective',
      genre: 'EDM',
      license: 'CC0-1.0 Original',
      bpm: 128,
      bars: 36,
      audioUrl: 'audio/neon-overdrive.flac',
      previewStartBar: 12,
      previewBars: 6,
      accentColor: '#06b6d4',
      secondaryColor: '#a855f7',
      difficultyTag: 'Festival Electro',
      description: 'Four-on-the-floor festival anthem with pumping supersaws and rapid finale drops.',
      synthProfile: {
        kickStyle: 'edm',
        snareStyle: 'clap',
        bassStyle: 'sidechain_saw',
        leadStyle: 'supersaw_lead',
        padStyle: 'supersaw_chord',
        arpStyle: 'pluck',
        reverbMix: 0.24,
        delayFeedback: 0.34,
        cowbell: false
      },
      // Chord progression: Fm -> Db -> Ab -> Eb (1 bar each)
      chords: [
        { root: 'F2', notes: ['F3', 'Ab3', 'C4', 'Eb4'] },
        { root: 'Db2', notes: ['Db3', 'F3', 'Ab3', 'C4'] },
        { root: 'Ab2', notes: ['Ab3', 'C4', 'Eb4', 'G4'] },
        { root: 'Eb2', notes: ['Eb3', 'G3', 'Bb3', 'D4'] }
      ],
      sections: [
        { name: 'BOOT SEQUENCE', startBar: 0, endBar: 4, intensity: 0.35, drums: 'intro', bass: 'pulse', chords: false, lead: false, arp: 'soft', riser: false },
        { name: 'RISING TENSION', startBar: 4, endBar: 12, intensity: 0.65, drums: 'build', bass: 'offbeat', chords: 'soft', lead: 'hookA', arp: 'drive', riser: true },
        { name: 'MAIN DROP', startBar: 12, endBar: 20, intensity: 1.0, drums: 'drop', bass: 'pump', chords: 'full', lead: 'hookB', arp: 'drive', riser: false },
        { name: 'SIGNAL BREAKDOWN', startBar: 20, endBar: 24, intensity: 0.48, drums: 'half', bass: 'sustained', chords: 'pad', lead: 'bridge', arp: 'soft', riser: true },
        { name: 'FINAL OVERDRIVE', startBar: 24, endBar: 36, intensity: 1.15, drums: 'climax', bass: 'pump', chords: 'full', lead: 'climax', arp: 'hyper', riser: false }
      ],
      // Melody phrases in 16th steps across a 4-bar (64-step) phrase
      melodies: {
        hookA: [
          [0, 'C5', 3], [6, 'Eb5', 2], [8, 'F5', 4], [12, 'Eb5', 2], [14, 'C5', 2],
          [16, 'Db5', 3], [22, 'C5', 2], [24, 'Ab4', 4], [28, 'Bb4', 2], [30, 'C5', 2],
          [32, 'Eb5', 3], [38, 'C5', 2], [40, 'Ab4', 4], [44, 'Bb4', 2], [46, 'C5', 2],
          [48, 'Bb4', 4], [54, 'G4', 2], [56, 'Eb4', 4], [60, 'G4', 2], [62, 'Bb4', 2]
        ],
        hookB: [
          [0, 'F5', 2], [3, 'F5', 2], [6, 'Eb5', 2], [8, 'C5', 2], [10, 'Eb5', 2], [12, 'F5', 2], [14, 'Ab5', 2],
          [16, 'F5', 3], [20, 'Db5', 2], [22, 'Eb5', 2], [24, 'F5', 3], [28, 'Eb5', 2], [30, 'C5', 2],
          [32, 'Eb5', 2], [35, 'Eb5', 2], [38, 'C5', 2], [40, 'Ab4', 2], [42, 'C5', 2], [44, 'Eb5', 2], [46, 'G5', 2],
          [48, 'F5', 2], [50, 'Eb5', 2], [52, 'D5', 2], [54, 'Eb5', 2], [56, 'G5', 4], [60, 'Eb5', 2], [62, 'D5', 2]
        ],
        bridge: [
          [0, 'C5', 6], [8, 'Eb5', 6], [16, 'Db5', 6], [24, 'F5', 6],
          [32, 'Eb5', 6], [40, 'C5', 6], [48, 'Bb4', 6], [56, 'G4', 4], [60, 'Bb4', 4]
        ],
        climax: [
          [0, 'F5', 2], [2, 'G5', 2], [4, 'Ab5', 2], [6, 'G5', 2], [8, 'F5', 2], [10, 'Eb5', 2], [12, 'C5', 2], [14, 'Eb5', 2],
          [16, 'Db5', 2], [18, 'Eb5', 2], [20, 'F5', 2], [22, 'Eb5', 2], [24, 'Db5', 2], [26, 'C5', 2], [28, 'Ab4', 2], [30, 'C5', 2],
          [32, 'Eb5', 2], [34, 'F5', 2], [36, 'Ab5', 2], [38, 'G5', 2], [40, 'Eb5', 2], [42, 'C5', 2], [44, 'Eb5', 2], [46, 'G5', 2],
          [48, 'Bb5', 2], [50, 'Ab5', 2], [52, 'G5', 2], [54, 'Eb5', 2], [56, 'G5', 2], [58, 'Bb5', 2], [60, 'C6', 2], [62, 'G5', 2]
        ]
      },
      // Predefined bar-level lane choreography per bar type
      beatmap: {
        // Explicit repeating 4-bar motifs & section rules mapped to real musical phrases
        phrases: {
          intro: [
            { step: 0, lane: 0 }, { step: 8, lane: 3 },
            { step: 16, lane: 1 }, { step: 24, lane: 2 },
            { step: 32, lane: 0 }, { step: 40, lane: 3 },
            { step: 48, lane: 1 }, { step: 56, lane: 2 }
          ],
          build: [
            { step: 0, lane: 0 }, { step: 6, lane: 1 }, { step: 8, lane: 2 }, { step: 12, lane: 3 }, { step: 14, lane: 2 },
            { step: 16, lane: 1 }, { step: 20, lane: 0, scam: true }, { step: 22, lane: 2 }, { step: 24, lane: 3 }, { step: 28, lane: 1 }, { step: 30, lane: 2 },
            { step: 32, lane: 3 }, { step: 36, lane: 2, scam: true }, { step: 38, lane: 1 }, { step: 40, lane: 0 }, { step: 44, lane: 2 }, { step: 46, lane: 3 },
            { step: 48, lane: 1 }, { step: 52, lane: 3 }, { step: 56, lane: 0 }, { step: 58, lane: 1 }, { step: 60, lane: 2 }, { step: 62, lane: 3 }
          ],
          drop: [
            { step: 0, lane: 0, chord: 3 }, { step: 3, lane: 1 }, { step: 6, lane: 2 }, { step: 8, lane: 3 }, { step: 10, lane: 2 }, { step: 12, lane: 1 }, { step: 14, lane: 0, scam: true },
            { step: 16, lane: 1, signal: true }, { step: 20, lane: 2 }, { step: 22, lane: 3 }, { step: 24, lane: 0 }, { step: 28, lane: 2 }, { step: 30, lane: 1 },
            { step: 32, lane: 3, chord: 0 }, { step: 35, lane: 2 }, { step: 38, lane: 1 }, { step: 40, lane: 0 }, { step: 42, lane: 1 }, { step: 44, lane: 2 }, { step: 46, lane: 3, scam: true },
            { step: 48, lane: 2 }, { step: 50, lane: 1 }, { step: 52, lane: 0 }, { step: 54, lane: 2 }, { step: 56, lane: 3, chord: 1 }, { step: 60, lane: 2 }, { step: 62, lane: 1 }
          ],
          breakdown: [
            { step: 0, lane: 1 }, { step: 8, lane: 2 }, { step: 12, lane: 0, scam: true },
            { step: 16, lane: 3, signal: true }, { step: 24, lane: 1 }, { step: 28, lane: 2, scam: true },
            { step: 32, lane: 0 }, { step: 40, lane: 3 }, { step: 44, lane: 1 },
            { step: 48, lane: 2 }, { step: 54, lane: 0 }, { step: 58, lane: 3 }, { step: 62, lane: 1 }
          ],
          climax: [
            { step: 0, lane: 0, chord: 3 }, { step: 2, lane: 1 }, { step: 4, lane: 2 }, { step: 6, lane: 3 }, { step: 8, lane: 2 }, { step: 10, lane: 1 }, { step: 12, lane: 0 }, { step: 14, lane: 2, scam: true },
            { step: 16, lane: 3, chord: 1 }, { step: 18, lane: 2 }, { step: 20, lane: 1 }, { step: 22, lane: 0 }, { step: 24, lane: 1, signal: true }, { step: 26, lane: 2 }, { step: 28, lane: 3 }, { step: 30, lane: 0, scam: true },
            { step: 32, lane: 0 }, { step: 34, lane: 2 }, { step: 36, lane: 1 }, { step: 38, lane: 3 }, { step: 40, lane: 2, chord: 0 }, { step: 42, lane: 1 }, { step: 44, lane: 3 }, { step: 46, lane: 0 },
            { step: 48, lane: 1, scam: true }, { step: 50, lane: 2 }, { step: 52, lane: 3 }, { step: 54, lane: 1 }, { step: 56, lane: 0, chord: 3 }, { step: 58, lane: 2 }, { step: 60, lane: 1 }, { step: 62, lane: 3 }
          ]
        }
      }
    },

    {
      id: 'cyber-horizon',
      title: 'CYBER HORIZON',
      artist: 'Nightline Drive',
      genre: 'Synthwave',
      license: 'CC0-1.0 Original',
      bpm: 116,
      bars: 36,
      audioUrl: 'audio/cyber-horizon.flac',
      previewStartBar: 12,
      previewBars: 6,
      accentColor: '#a855f7',
      secondaryColor: '#ff7a18',
      difficultyTag: 'Outrun Cruise',
      description: 'Retro-futuristic analog basslines, gated snares, and glowing midnight synth leads.',
      synthProfile: {
        kickStyle: 'retro',
        snareStyle: 'gated',
        bassStyle: 'analog_16th',
        leadStyle: 'analog_brass',
        padStyle: 'warm_pad',
        arpStyle: 'retro_arp',
        reverbMix: 0.34,
        delayFeedback: 0.38,
        cowbell: false
      },
      // Am -> F -> C -> G
      chords: [
        { root: 'A1', notes: ['A3', 'C4', 'E4', 'G4'] },
        { root: 'F1', notes: ['F3', 'A3', 'C4', 'E4'] },
        { root: 'C2', notes: ['C3', 'E3', 'G3', 'B3'] },
        { root: 'G1', notes: ['G3', 'B3', 'D4', 'F4'] }
      ],
      sections: [
        { name: 'MIDNIGHT IGNITION', startBar: 0, endBar: 4, intensity: 0.35, drums: 'retro_intro', bass: 'analog16', chords: 'pad', lead: false, arp: false, riser: false },
        { name: 'HIGHWAY CRUISE', startBar: 4, endBar: 12, intensity: 0.65, drums: 'retro_main', bass: 'analog16', chords: 'pad', lead: 'hookA', arp: 'soft', riser: true },
        { name: 'HORIZON SURGE', startBar: 12, endBar: 20, intensity: 1.0, drums: 'retro_full', bass: 'analog16', chords: 'full', lead: 'hookB', arp: 'drive', riser: false },
        { name: 'STARLIGHT BRIDGE', startBar: 20, endBar: 24, intensity: 0.5, drums: 'half', bass: 'sustained', chords: 'pad', lead: 'bridge', arp: 'soft', riser: true },
        { name: 'OUTRUN CLIMAX', startBar: 24, endBar: 36, intensity: 1.12, drums: 'retro_full', bass: 'analog16', chords: 'full', lead: 'climax', arp: 'hyper', riser: false }
      ],
      melodies: {
        hookA: [
          [0, 'E5', 4], [4, 'C5', 4], [8, 'B4', 4], [12, 'A4', 4],
          [16, 'C5', 4], [20, 'A4', 4], [24, 'G4', 4], [28, 'A4', 4],
          [32, 'E5', 4], [36, 'D5', 4], [40, 'C5', 4], [44, 'E5', 4],
          [48, 'D5', 6], [56, 'B4', 4], [60, 'G4', 4]
        ],
        hookB: [
          [0, 'A5', 3], [4, 'G5', 3], [8, 'E5', 4], [12, 'C5', 2], [14, 'E5', 2],
          [16, 'F5', 3], [20, 'E5', 3], [24, 'C5', 4], [28, 'A4', 4],
          [32, 'G5', 3], [36, 'E5', 3], [40, 'C5', 4], [44, 'E5', 2], [46, 'G5', 2],
          [48, 'D5', 4], [52, 'B4', 4], [56, 'G5', 4], [60, 'D5', 4]
        ],
        bridge: [
          [0, 'C5', 8], [8, 'E5', 8], [16, 'F5', 8], [24, 'A5', 8],
          [32, 'G5', 8], [40, 'E5', 8], [48, 'D5', 8], [56, 'B4', 8]
        ],
        climax: [
          [0, 'A5', 2], [2, 'E5', 2], [4, 'G5', 2], [6, 'E5', 2], [8, 'C5', 2], [10, 'E5', 2], [12, 'A5', 2], [14, 'G5', 2],
          [16, 'F5', 2], [18, 'C5', 2], [20, 'E5', 2], [22, 'C5', 2], [24, 'A4', 2], [26, 'C5', 2], [28, 'F5', 2], [30, 'E5', 2],
          [32, 'G5', 2], [34, 'E5', 2], [36, 'C5', 2], [38, 'E5', 2], [40, 'G5', 4], [44, 'A5', 2], [46, 'G5', 2],
          [48, 'D5', 2], [50, 'G5', 2], [52, 'B5', 2], [54, 'G5', 2], [56, 'D5', 4], [60, 'B4', 4]
        ]
      },
      beatmap: {
        phrases: {
          intro: [
            { step: 0, lane: 0 }, { step: 8, lane: 2 },
            { step: 16, lane: 1 }, { step: 24, lane: 3 },
            { step: 32, lane: 2 }, { step: 40, lane: 0 },
            { step: 48, lane: 3 }, { step: 56, lane: 1 }
          ],
          build: [
            { step: 0, lane: 3 }, { step: 4, lane: 2 }, { step: 8, lane: 1 }, { step: 12, lane: 0 },
            { step: 16, lane: 2 }, { step: 20, lane: 1 }, { step: 24, lane: 0 }, { step: 28, lane: 3, scam: true },
            { step: 32, lane: 3 }, { step: 36, lane: 2 }, { step: 40, lane: 1 }, { step: 44, lane: 3 },
            { step: 48, lane: 2 }, { step: 52, lane: 0, scam: true }, { step: 56, lane: 1 }, { step: 60, lane: 0 }
          ],
          drop: [
            { step: 0, lane: 3, chord: 0 }, { step: 4, lane: 2 }, { step: 8, lane: 1 }, { step: 12, lane: 0 }, { step: 14, lane: 2 },
            { step: 16, lane: 3, signal: true }, { step: 20, lane: 1 }, { step: 24, lane: 0 }, { step: 28, lane: 2, scam: true },
            { step: 32, lane: 2, chord: 1 }, { step: 36, lane: 3 }, { step: 40, lane: 0 }, { step: 44, lane: 1 }, { step: 46, lane: 3 },
            { step: 48, lane: 1 }, { step: 52, lane: 0 }, { step: 56, lane: 3, scam: true }, { step: 58, lane: 2 }, { step: 60, lane: 1 }
          ],
          breakdown: [
            { step: 0, lane: 0 }, { step: 8, lane: 3 }, { step: 12, lane: 1, scam: true },
            { step: 16, lane: 2, signal: true }, { step: 24, lane: 0 }, { step: 32, lane: 3 },
            { step: 40, lane: 1 }, { step: 48, lane: 2 }, { step: 52, lane: 3, scam: true }, { step: 56, lane: 0 }
          ],
          climax: [
            { step: 0, lane: 3, chord: 1 }, { step: 2, lane: 2 }, { step: 4, lane: 3 }, { step: 6, lane: 1 }, { step: 8, lane: 0 }, { step: 10, lane: 2 }, { step: 12, lane: 3 }, { step: 14, lane: 1, scam: true },
            { step: 16, lane: 2, chord: 0 }, { step: 18, lane: 1 }, { step: 20, lane: 2 }, { step: 22, lane: 0 }, { step: 24, lane: 1, signal: true }, { step: 26, lane: 2 }, { step: 28, lane: 3 }, { step: 30, lane: 0, scam: true },
            { step: 32, lane: 3 }, { step: 34, lane: 1 }, { step: 36, lane: 0 }, { step: 38, lane: 2 }, { step: 40, lane: 3, chord: 1 }, { step: 44, lane: 2 }, { step: 46, lane: 1 },
            { step: 48, lane: 0 }, { step: 50, lane: 2 }, { step: 52, lane: 3 }, { step: 54, lane: 1, scam: true }, { step: 56, lane: 2, chord: 0 }, { step: 60, lane: 3 }, { step: 62, lane: 1 }
          ]
        }
      }
    },

    {
      id: 'phantom-drift',
      title: 'PHANTOM DRIFT',
      artist: '808 Telemetry',
      genre: 'Phonk',
      license: 'CC0-1.0 Original',
      bpm: 136,
      bars: 40,
      audioUrl: 'audio/phantom-drift.flac',
      previewStartBar: 12,
      previewBars: 8,
      accentColor: '#ff7a18',
      secondaryColor: '#ff2a55',
      difficultyTag: 'Tokyo Drift 808',
      description: 'Menacing distorted 808 slides, hypnotic pitched cowbells, and rapid hi-hat rolls.',
      synthProfile: {
        kickStyle: '808',
        snareStyle: 'trap',
        bassStyle: '808_sub',
        leadStyle: 'cowbell_lead',
        padStyle: 'dark_pad',
        arpStyle: 'dark_pluck',
        reverbMix: 0.22,
        delayFeedback: 0.26,
        cowbell: true
      },
      // C#m -> A -> G# -> C#m
      chords: [
        { root: 'C#1', notes: ['C#3', 'E3', 'G#3', 'B3'] },
        { root: 'A1', notes: ['A2', 'C#3', 'E3', 'G#3'] },
        { root: 'G#1', notes: ['G#2', 'C3', 'D#3', 'F#3'] },
        { root: 'C#1', notes: ['C#3', 'E3', 'G#3', 'C#4'] }
      ],
      sections: [
        { name: 'ENGINE IDLE', startBar: 0, endBar: 4, intensity: 0.35, drums: 'phonk_intro', bass: 'sub_sparse', chords: 'pad', lead: false, arp: false, riser: false },
        { name: 'COWBELL IGNITION', startBar: 4, endBar: 12, intensity: 0.72, drums: 'phonk_main', bass: '808', chords: false, lead: 'cowbellA', arp: false, riser: true },
        { name: 'MIDNIGHT DRIFT', startBar: 12, endBar: 20, intensity: 1.05, drums: 'phonk_drop', bass: '808', chords: 'pad', lead: 'cowbellB', arp: 'soft', riser: false },
        { name: 'TUNNEL PHANTOM', startBar: 20, endBar: 28, intensity: 0.65, drums: 'phonk_half', bass: '808', chords: 'pad', lead: 'cowbellA', arp: 'drive', riser: true },
        { name: 'DRIFT OVERLOAD', startBar: 28, endBar: 40, intensity: 1.2, drums: 'phonk_climax', bass: '808', chords: 'full', lead: 'cowbellClimax', arp: 'hyper', riser: false }
      ],
      melodies: {
        cowbellA: [
          [0, 'C#5', 2], [3, 'C#5', 2], [6, 'E5', 2], [8, 'D#5', 2], [11, 'C#5', 2], [14, 'B4', 2],
          [16, 'A4', 2], [19, 'A4', 2], [22, 'C#5', 2], [24, 'B4', 2], [27, 'A4', 2], [30, 'G#4', 2],
          [32, 'G#4', 2], [35, 'B4', 2], [38, 'D#5', 2], [40, 'C#5', 2], [43, 'B4', 2], [46, 'G#4', 2],
          [48, 'C#5', 2], [51, 'E5', 2], [54, 'G#5', 2], [56, 'F#5', 2], [59, 'E5', 2], [62, 'D#5', 2]
        ],
        cowbellB: [
          [0, 'C#5', 2], [2, 'E5', 2], [4, 'G#5', 2], [6, 'E5', 2], [8, 'C#5', 2], [10, 'D#5', 2], [12, 'E5', 2], [14, 'B4', 2],
          [16, 'A4', 2], [18, 'C#5', 2], [20, 'E5', 2], [22, 'C#5', 2], [24, 'A4', 2], [26, 'B4', 2], [28, 'C#5', 2], [30, 'E5', 2],
          [32, 'G#4', 2], [34, 'C5', 2], [36, 'D#5', 2], [38, 'G#5', 2], [40, 'F#5', 2], [42, 'D#5', 2], [44, 'C5', 2], [46, 'G#4', 2],
          [48, 'C#5', 2], [50, 'D#5', 2], [52, 'E5', 2], [54, 'G#5', 2], [56, 'C#6', 2], [58, 'G#5', 2], [60, 'E5', 2], [62, 'D#5', 2]
        ],
        cowbellClimax: [
          [0, 'C#5', 2], [2, 'C#5', 2], [4, 'G#5', 2], [6, 'E5', 2], [8, 'C#5', 2], [10, 'G#5', 2], [12, 'F#5', 2], [14, 'E5', 2],
          [16, 'A4', 2], [18, 'E5', 2], [20, 'C#5', 2], [22, 'E5', 2], [24, 'A5', 2], [26, 'G#5', 2], [28, 'E5', 2], [30, 'C#5', 2],
          [32, 'G#4', 2], [34, 'D#5', 2], [36, 'G#5', 2], [38, 'D#5', 2], [40, 'C5', 2], [42, 'D#5', 2], [44, 'G#5', 2], [46, 'F#5', 2],
          [48, 'C#5', 2], [50, 'E5', 2], [52, 'G#5', 2], [54, 'B5', 2], [56, 'C#6', 2], [58, 'B5', 2], [60, 'G#5', 2], [62, 'E5', 2]
        ]
      },
      beatmap: {
        phrases: {
          intro: [
            { step: 0, lane: 0 }, { step: 8, lane: 3 },
            { step: 16, lane: 1 }, { step: 24, lane: 2 },
            { step: 32, lane: 0 }, { step: 40, lane: 3 },
            { step: 48, lane: 2 }, { step: 56, lane: 1 }
          ],
          build: [
            { step: 0, lane: 0 }, { step: 3, lane: 1 }, { step: 6, lane: 2 }, { step: 8, lane: 3 }, { step: 11, lane: 2 }, { step: 14, lane: 0 },
            { step: 16, lane: 1 }, { step: 19, lane: 2 }, { step: 22, lane: 3 }, { step: 24, lane: 0, scam: true }, { step: 27, lane: 1 }, { step: 30, lane: 2 },
            { step: 32, lane: 3 }, { step: 35, lane: 1 }, { step: 38, lane: 2 }, { step: 40, lane: 0 }, { step: 43, lane: 3, scam: true }, { step: 46, lane: 1 },
            { step: 48, lane: 0 }, { step: 51, lane: 2 }, { step: 54, lane: 3 }, { step: 56, lane: 1 }, { step: 59, lane: 2 }, { step: 62, lane: 0 }
          ],
          drop: [
            { step: 0, lane: 0, chord: 3 }, { step: 2, lane: 2 }, { step: 4, lane: 3 }, { step: 6, lane: 1 }, { step: 8, lane: 0 }, { step: 10, lane: 2 }, { step: 12, lane: 3 }, { step: 14, lane: 1, scam: true },
            { step: 16, lane: 1, signal: true }, { step: 18, lane: 3 }, { step: 20, lane: 2 }, { step: 22, lane: 0 }, { step: 24, lane: 1 }, { step: 26, lane: 3 }, { step: 28, lane: 0, scam: true }, { step: 30, lane: 2 },
            { step: 32, lane: 3, chord: 0 }, { step: 34, lane: 1 }, { step: 36, lane: 2 }, { step: 38, lane: 0 }, { step: 40, lane: 3 }, { step: 42, lane: 2 }, { step: 44, lane: 1 }, { step: 46, lane: 0 },
            { step: 48, lane: 1 }, { step: 50, lane: 2 }, { step: 52, lane: 3 }, { step: 54, lane: 0, scam: true }, { step: 56, lane: 2, chord: 1 }, { step: 58, lane: 3 }, { step: 60, lane: 1 }, { step: 62, lane: 0 }
          ],
          breakdown: [
            { step: 0, lane: 1 }, { step: 6, lane: 2 }, { step: 11, lane: 3 }, { step: 14, lane: 0, scam: true },
            { step: 16, lane: 2, signal: true }, { step: 22, lane: 1 }, { step: 27, lane: 0 }, { step: 30, lane: 3, scam: true },
            { step: 32, lane: 0 }, { step: 38, lane: 2 }, { step: 43, lane: 3 }, { step: 46, lane: 1 },
            { step: 48, lane: 2 }, { step: 54, lane: 0 }, { step: 59, lane: 3 }, { step: 62, lane: 1 }
          ],
          climax: [
            { step: 0, lane: 0, chord: 3 }, { step: 2, lane: 1 }, { step: 4, lane: 3 }, { step: 6, lane: 2 }, { step: 8, lane: 0 }, { step: 10, lane: 3 }, { step: 12, lane: 2 }, { step: 14, lane: 1, scam: true },
            { step: 16, lane: 1, chord: 2 }, { step: 18, lane: 3 }, { step: 20, lane: 2 }, { step: 22, lane: 0 }, { step: 24, lane: 3, signal: true }, { step: 26, lane: 1 }, { step: 28, lane: 2 }, { step: 30, lane: 0, scam: true },
            { step: 32, lane: 0 }, { step: 34, lane: 2 }, { step: 36, lane: 3 }, { step: 38, lane: 1 }, { step: 40, lane: 2, chord: 0 }, { step: 42, lane: 3 }, { step: 44, lane: 1 }, { step: 46, lane: 0 },
            { step: 48, lane: 1 }, { step: 50, lane: 2 }, { step: 52, lane: 3, scam: true }, { step: 54, lane: 0 }, { step: 56, lane: 2, chord: 1 }, { step: 58, lane: 3 }, { step: 60, lane: 1 }, { step: 62, lane: 0 }
          ]
        }
      }
    },

    {
      id: 'quantum-pulse',
      title: 'QUANTUM PULSE',
      artist: 'NeuroCall Labs',
      genre: 'Electronic',
      license: 'CC0-1.0 Original',
      bpm: 140,
      bars: 40,
      audioUrl: 'audio/quantum-pulse.flac',
      previewStartBar: 12,
      previewBars: 8,
      accentColor: '#38bdf8',
      secondaryColor: '#ec4899',
      difficultyTag: 'Cyber Electronic',
      description: 'High-speed crystal arpeggios, breakbeat cyber drums, and relentless final wave streams.',
      synthProfile: {
        kickStyle: 'edm',
        snareStyle: 'snap',
        bassStyle: 'fm_bass',
        leadStyle: 'crystal_lead',
        padStyle: 'supersaw_chord',
        arpStyle: 'crystal',
        reverbMix: 0.28,
        delayFeedback: 0.35,
        cowbell: false
      },
      // Gm -> Eb -> Cm -> D
      chords: [
        { root: 'G1', notes: ['G3', 'Bb3', 'D4', 'F4'] },
        { root: 'Eb2', notes: ['Eb3', 'G3', 'Bb3', 'D4'] },
        { root: 'C2', notes: ['C3', 'Eb3', 'G3', 'Bb3'] },
        { root: 'D2', notes: ['D3', 'F#3', 'A3', 'C4'] }
      ],
      sections: [
        { name: 'SIGNAL INIT', startBar: 0, endBar: 4, intensity: 0.38, drums: 'intro', bass: 'pulse', chords: false, lead: false, arp: 'soft', riser: false },
        { name: 'PROTOCOL RISE', startBar: 4, endBar: 12, intensity: 0.72, drums: 'breakbeat', bass: 'fm_bounce', chords: 'soft', lead: 'hookA', arp: 'drive', riser: true },
        { name: 'CYBER CORE', startBar: 12, endBar: 20, intensity: 1.05, drums: 'drop', bass: 'fm_bounce', chords: 'full', lead: 'hookB', arp: 'hyper', riser: false },
        { name: 'STATIC MATRIX', startBar: 20, endBar: 28, intensity: 0.6, drums: 'half', bass: 'sustained', chords: 'pad', lead: 'bridge', arp: 'drive', riser: true },
        { name: 'QUANTUM OVERLOAD', startBar: 28, endBar: 40, intensity: 1.25, drums: 'climax', bass: 'fm_bounce', chords: 'full', lead: 'climax', arp: 'hyper', riser: false }
      ],
      melodies: {
        hookA: [
          [0, 'G5', 2], [4, 'D5', 2], [6, 'F5', 2], [8, 'D5', 2], [12, 'Bb4', 2], [14, 'D5', 2],
          [16, 'Eb5', 2], [20, 'Bb4', 2], [22, 'D5', 2], [24, 'G5', 4], [28, 'F5', 2], [30, 'D5', 2],
          [32, 'C5', 2], [36, 'Eb5', 2], [38, 'G5', 2], [40, 'F5', 2], [44, 'Eb5', 2], [46, 'C5', 2],
          [48, 'D5', 4], [52, 'F#5', 4], [56, 'A5', 4], [60, 'F#5', 4]
        ],
        hookB: [
          [0, 'G5', 2], [2, 'A5', 2], [4, 'Bb5', 2], [6, 'A5', 2], [8, 'G5', 2], [10, 'D5', 2], [12, 'F5', 2], [14, 'D5', 2],
          [16, 'Eb5', 2], [18, 'G5', 2], [20, 'Bb5', 2], [22, 'G5', 2], [24, 'Eb5', 2], [26, 'D5', 2], [28, 'Bb4', 2], [30, 'D5', 2],
          [32, 'C5', 2], [34, 'Eb5', 2], [36, 'G5', 2], [38, 'Bb5', 2], [40, 'G5', 2], [42, 'Eb5', 2], [44, 'C5', 2], [46, 'Eb5', 2],
          [48, 'D5', 2], [50, 'F#5', 2], [52, 'A5', 2], [54, 'C6', 2], [56, 'A5', 2], [58, 'F#5', 2], [60, 'D5', 2], [62, 'F#5', 2]
        ],
        bridge: [
          [0, 'Bb5', 6], [8, 'G5', 6], [16, 'Eb5', 6], [24, 'Bb4', 6],
          [32, 'C5', 6], [40, 'Eb5', 6], [48, 'D5', 6], [56, 'F#5', 6]
        ],
        climax: [
          [0, 'G5', 2], [2, 'Bb5', 2], [4, 'D6', 2], [6, 'Bb5', 2], [8, 'G5', 2], [10, 'F5', 2], [12, 'D5', 2], [14, 'G5', 2],
          [16, 'Eb5', 2], [18, 'G5', 2], [20, 'Bb5', 2], [22, 'G5', 2], [24, 'Eb5', 2], [26, 'Bb4', 2], [28, 'Eb5', 2], [30, 'G5', 2],
          [32, 'C5', 2], [34, 'Eb5', 2], [36, 'G5', 2], [38, 'Bb5', 2], [40, 'C6', 2], [42, 'Bb5', 2], [44, 'G5', 2], [46, 'Eb5', 2],
          [48, 'D5', 2], [50, 'F#5', 2], [52, 'A5', 2], [54, 'D6', 2], [56, 'C6', 2], [58, 'A5', 2], [60, 'F#5', 2], [62, 'D5', 2]
        ]
      },
      beatmap: {
        phrases: {
          intro: [
            { step: 0, lane: 1 }, { step: 8, lane: 2 },
            { step: 16, lane: 0 }, { step: 24, lane: 3 },
            { step: 32, lane: 2 }, { step: 40, lane: 1 },
            { step: 48, lane: 3 }, { step: 56, lane: 0 }
          ],
          build: [
            { step: 0, lane: 2 }, { step: 4, lane: 1 }, { step: 6, lane: 3 }, { step: 8, lane: 0 }, { step: 12, lane: 2 }, { step: 14, lane: 1 },
            { step: 16, lane: 3 }, { step: 20, lane: 0, scam: true }, { step: 22, lane: 2 }, { step: 24, lane: 1 }, { step: 28, lane: 3 }, { step: 30, lane: 0 },
            { step: 32, lane: 1 }, { step: 36, lane: 2 }, { step: 38, lane: 3 }, { step: 40, lane: 0 }, { step: 44, lane: 2, scam: true }, { step: 46, lane: 1 },
            { step: 48, lane: 0 }, { step: 52, lane: 1 }, { step: 56, lane: 2 }, { step: 60, lane: 3 }
          ],
          drop: [
            { step: 0, lane: 0, chord: 2 }, { step: 2, lane: 1 }, { step: 4, lane: 3 }, { step: 6, lane: 2 }, { step: 8, lane: 0 }, { step: 10, lane: 1 }, { step: 12, lane: 2 }, { step: 14, lane: 3, scam: true },
            { step: 16, lane: 2, signal: true }, { step: 18, lane: 3 }, { step: 20, lane: 1 }, { step: 22, lane: 0 }, { step: 24, lane: 2 }, { step: 26, lane: 0 }, { step: 28, lane: 3, scam: true }, { step: 30, lane: 1 },
            { step: 32, lane: 1, chord: 3 }, { step: 34, lane: 0 }, { step: 36, lane: 2 }, { step: 38, lane: 3 }, { step: 40, lane: 1 }, { step: 42, lane: 2 }, { step: 44, lane: 0 }, { step: 46, lane: 3 },
            { step: 48, lane: 2 }, { step: 50, lane: 3 }, { step: 52, lane: 1 }, { step: 54, lane: 0, scam: true }, { step: 56, lane: 3, chord: 0 }, { step: 58, lane: 2 }, { step: 60, lane: 1 }, { step: 62, lane: 0 }
          ],
          breakdown: [
            { step: 0, lane: 3 }, { step: 8, lane: 1 }, { step: 12, lane: 2, scam: true },
            { step: 16, lane: 0, signal: true }, { step: 24, lane: 3 }, { step: 28, lane: 1, scam: true },
            { step: 32, lane: 2 }, { step: 40, lane: 0 }, { step: 48, lane: 1 }, { step: 54, lane: 3 }, { step: 60, lane: 2 }
          ],
          climax: [
            { step: 0, lane: 0, chord: 3 }, { step: 2, lane: 1 }, { step: 4, lane: 2 }, { step: 6, lane: 3 }, { step: 8, lane: 1 }, { step: 10, lane: 2 }, { step: 12, lane: 3 }, { step: 14, lane: 0, scam: true },
            { step: 16, lane: 2, chord: 1 }, { step: 18, lane: 3 }, { step: 20, lane: 1 }, { step: 22, lane: 0 }, { step: 24, lane: 2, signal: true }, { step: 26, lane: 1 }, { step: 28, lane: 0 }, { step: 30, lane: 3, scam: true },
            { step: 32, lane: 1 }, { step: 34, lane: 3 }, { step: 36, lane: 2 }, { step: 38, lane: 0 }, { step: 40, lane: 3, chord: 0 }, { step: 42, lane: 2 }, { step: 44, lane: 0 }, { step: 46, lane: 1 },
            { step: 48, lane: 2 }, { step: 50, lane: 0, scam: true }, { step: 52, lane: 3 }, { step: 54, lane: 1 }, { step: 56, lane: 0, chord: 3 }, { step: 58, lane: 1 }, { step: 60, lane: 2 }, { step: 62, lane: 3 }
          ]
        }
      }
    }
  ];

  const DIFFICULTIES = {
    easy: {
      id: 'easy',
      label: 'EASY',
      color: '#22c55e',
      scrollTime: 1.55,
      minLaneGap: 0.38,
      scammerChance: 0.45,
      allow16ths: false,
      allowChords: false,
      missPenalty: 9,
      scoreMult: 0.85,
      perfectWindow: 0.075,
      goodWindow: 0.155
    },
    normal: {
      id: 'normal',
      label: 'NORMAL',
      color: '#06b6d4',
      scrollTime: 1.25,
      minLaneGap: 0.28,
      scammerChance: 0.8,
      allow16ths: false,
      allowChords: true,
      missPenalty: 12,
      scoreMult: 1.0,
      perfectWindow: 0.062,
      goodWindow: 0.135
    },
    hard: {
      id: 'hard',
      label: 'HARD',
      color: '#a855f7',
      scrollTime: 1.02,
      minLaneGap: 0.21,
      scammerChance: 1.0,
      allow16ths: true,
      allowChords: true,
      missPenalty: 15,
      scoreMult: 1.25,
      perfectWindow: 0.055,
      goodWindow: 0.12
    },
    insane: {
      id: 'insane',
      label: 'INSANE',
      color: '#ff2a55',
      scrollTime: 0.84,
      minLaneGap: 0.16,
      scammerChance: 1.25,
      allow16ths: true,
      allowChords: true,
      missPenalty: 18,
      scoreMult: 1.55,
      perfectWindow: 0.048,
      goodWindow: 0.105
    }
  };

  function getTrackDurationSec(track) {
    const stepSec = 60 / track.bpm / 4;
    // Track music length plus a crisp 1.8s tail for final ringout
    return track.bars * 16 * stepSec + 1.8;
  }

  function getPlayableEndSec(track) {
    const stepSec = 60 / track.bpm / 4;
    return track.bars * 16 * stepSec;
  }

  function getSectionForBar(track, bar) {
    for (let i = 0; i < track.sections.length; i++) {
      const s = track.sections[i];
      if (bar >= s.startBar && bar < s.endBar) return s;
    }
    return track.sections[track.sections.length - 1];
  }

  function mapSectionToPhraseKey(section) {
    if (section.intensity <= 0.4) return 'intro';
    if (section.intensity <= 0.62) return 'breakdown';
    if (section.intensity <= 0.85) return 'build';
    if (section.intensity <= 1.08) return 'drop';
    return 'climax';
  }

  /**
   * Compiles a track's predefined beatmap for a chosen difficulty (and optional wave/seed).
   * Guarantees exact beat synchronization and fair lane spacing so scammers never overlap
   * or trap an adjacent normal tile in the same lane.
   */
  function compileBeatmap(track, difficultyId, options = {}) {
    const diff = DIFFICULTIES[difficultyId] || DIFFICULTIES.normal;
    const wave = options.wave || 1;
    const timeOffset = options.timeOffset || 0;
    const dailySeed = options.dailySeed || 0;
    const rng = createRng((dailySeed || 1337) + wave * 97);

    const stepSec = 60 / track.bpm / 4;
    const rawEvents = [];

    // Optional lane permutation for Daily Challenge or Endless Wave 2+
    let laneMap = [0, 1, 2, 3];
    if (dailySeed || wave > 1) {
      laneMap = [0, 1, 2, 3];
      for (let i = laneMap.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = laneMap[i];
        laneMap[i] = laneMap[j];
        laneMap[j] = tmp;
      }
    }

    // Playable notes start at Bar 1 (4 beats in) and stop 2 beats before track end
    const totalBars = track.bars;
    const lastStep = totalBars * 16 - 8;

    for (let bar = 1; bar < totalBars; bar += 4) {
      const section = getSectionForBar(track, bar);
      const phraseKey = mapSectionToPhraseKey(section);
      const phrase = track.beatmap.phrases[phraseKey] || track.beatmap.phrases.drop;

      for (let i = 0; i < phrase.length; i++) {
        const item = phrase[i];
        const globalStep = bar * 16 + item.step;
        if (globalStep > lastStep) continue;

        const stepInBeat = item.step % 4;
        const stepInBar = item.step % 16;

        // Scammers evaluated separately so Easy still gets ~7-10 readable scammer baits
        if (item.scam) {
          if (diff.id === 'easy' && (stepInBeat === 1 || stepInBeat === 3)) continue;
          const chance = Math.min(1, diff.scammerChance + (wave - 1) * 0.15);
          if (rng() <= chance) {
            rawEvents.push({
              time: globalStep * stepSec + timeOffset,
              lane: laneMap[item.lane],
              type: 'scammer',
              section: section.name,
              step: globalStep
            });
          }
          continue;
        }

        // Difficulty density shaping for normal & signal notes
        if (diff.id === 'easy') {
          if (stepInBeat !== 0) continue;
          if (section.intensity < 0.85 && stepInBar === 12) continue;
          if (section.intensity < 0.5 && stepInBar !== 0 && stepInBar !== 8) continue;
        } else if (diff.id === 'normal') {
          if (stepInBeat === 1 || stepInBeat === 3) continue;
          if (stepInBeat === 2 && section.intensity < 0.72 && (item.step % 8 !== 0)) continue;
        } else if (diff.id === 'hard') {
          if ((stepInBeat === 1 || stepInBeat === 3) && section.intensity < 0.9) continue;
        }

        const time = globalStep * stepSec + timeOffset;
        const mappedLane = laneMap[item.lane];

        if (item.signal) {
          rawEvents.push({
            time,
            lane: mappedLane,
            type: 'signal',
            section: section.name,
            step: globalStep
          });
          continue;
        }

        rawEvents.push({
          time,
          lane: mappedLane,
          type: 'normal',
          section: section.name,
          step: globalStep
        });

        // Hard / Insane rapid 16th-note stairs on intense climax & drop sections
        if (
          (diff.id === 'insane' || (diff.id === 'hard' && section.intensity >= 1.1)) &&
          section.intensity >= 0.95 &&
          stepInBar % 4 === 0 &&
          (i % 2 === 0 || diff.id === 'insane')
        ) {
          const fillStep = globalStep + 1;
          if (fillStep <= lastStep) {
            const fillLane = laneMap[(item.lane + 1) % 4];
            rawEvents.push({
              time: fillStep * stepSec + timeOffset,
              lane: fillLane,
              type: 'normal',
              section: section.name,
              step: fillStep
            });
          }
        }

        // Add double-chord hit on Normal drops, Hard, and Insane
        if (item.chord !== undefined && diff.allowChords && (diff.id !== 'normal' || section.intensity >= 1.0)) {
          const chordLane = laneMap[item.chord];
          if (chordLane !== mappedLane) {
            rawEvents.push({
              time,
              lane: chordLane,
              type: 'normal',
              section: section.name,
              step: globalStep
            });
          }
        } else if (diff.id === 'insane' && section.intensity >= 1.0 && stepInBar === 0) {
          // Insane adds punchy downbeat double-taps
          const dblLane = laneMap[(item.lane + 2) % 4];
          rawEvents.push({
            time,
            lane: dblLane,
            type: 'normal',
            section: section.name,
            step: globalStep
          });
        }
      }

      // Insane / Endless Wave 2+ extra scammer decoy on off-beats
      if ((diff.id === 'insane' || wave >= 2) && section.intensity >= 0.65) {
        const extraOffsets = diff.id === 'insane' ? [10, 26, 42, 58] : [26, 58];
        for (let k = 0; k < extraOffsets.length; k++) {
          const extraStep = bar * 16 + extraOffsets[k];
          if (extraStep <= lastStep) {
            rawEvents.push({
              time: extraStep * stepSec + timeOffset,
              lane: laneMap[(bar + wave + k * 2) % 4],
              type: 'scammer',
              section: section.name,
              step: extraStep
            });
          }
        }
      }
    }

    // Sort by time ascending, normal/signal BEFORE scammer so normal notes win fairness checks!
    rawEvents.sort((a, b) => a.time - b.time || (a.type === 'scammer' ? 1 : -1));

    // Two-pass fairness placement:
    // Pass 1: Place all normal & signal tiles with minLaneGap & max-2 chord limits
    // Pass 2: Place scammer tiles only where lane clearance >= 0.34s before & after any note
    const normalRaw = rawEvents.filter((e) => e.type !== 'scammer');
    const scamRaw = rawEvents.filter((e) => e.type === 'scammer');

    const lastTimeInLane = [-99, -99, -99, -99];
    const placedNotes = [];

    for (let i = 0; i < normalRaw.length; i++) {
      const ev = normalRaw[i];
      if (ev.time - lastTimeInLane[ev.lane] < diff.minLaneGap) continue;

      let simNormal = 0;
      let duplicateLane = false;
      for (let j = placedNotes.length - 1; j >= 0; j--) {
        if (Math.abs(placedNotes[j].time - ev.time) > 0.005) break;
        if (placedNotes[j].lane === ev.lane) {
          duplicateLane = true;
          break;
        }
        simNormal++;
      }
      if (duplicateLane || simNormal >= 2) continue;

      lastTimeInLane[ev.lane] = ev.time;
      placedNotes.push(ev);
    }

    const placedScammers = [];
    for (let i = 0; i < scamRaw.length; i++) {
      const ev = scamRaw[i];
      let chosenLane = -1;

      // Try candidate lane first, then fallback to other free lanes at the same beat
      for (let offset = 0; offset < 4; offset++) {
        const candLane = (ev.lane + offset) % 4;
        let blocked = false;
        for (let j = 0; j < placedNotes.length; j++) {
          if (placedNotes[j].lane === candLane && Math.abs(placedNotes[j].time - ev.time) < 0.34) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;
        for (let j = 0; j < placedScammers.length; j++) {
          if (Math.abs(placedScammers[j].time - ev.time) < 0.005) {
            blocked = true;
            break;
          }
          if (placedScammers[j].lane === candLane && Math.abs(placedScammers[j].time - ev.time) < 0.55) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          chosenLane = candLane;
          break;
        }
      }

      if (chosenLane !== -1) {
        placedScammers.push({ ...ev, lane: chosenLane });
      }
    }

    const combined = placedNotes.concat(placedScammers);
    combined.sort((a, b) => a.time - b.time || (a.type === 'scammer' ? 1 : -1));

    let idCounter = 1;
    return combined.map((ev) => ({
      id: `${track.id}-${wave}-${idCounter++}`,
      time: ev.time,
      lane: ev.lane,
      type: ev.type,
      section: ev.section,
      hit: false,
      missed: false,
      judgement: null
    }));
  }

  /**
   * Returns exact beat timestamps (for kick/pulse visuals & calibration).
   */
  function getBeatGrid(track, timeOffset = 0) {
    const beatSec = 60 / track.bpm;
    const totalBeats = track.bars * 4;
    const beats = [];
    for (let b = 0; b < totalBeats; b++) {
      beats.push({
        beat: b,
        bar: Math.floor(b / 4),
        isDownbeat: b % 4 === 0,
        time: b * beatSec + timeOffset
      });
    }
    return beats;
  }

  NeuroBeat.Blueprints = {
    TRACKS,
    DIFFICULTIES,
    noteToMidi,
    midiToFreq,
    noteToFreq,
    createRng,
    getTrackDurationSec,
    getPlayableEndSec,
    getSectionForBar,
    compileBeatmap,
    getBeatGrid
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = NeuroBeat.Blueprints;
  }
})(typeof window !== 'undefined' ? window : globalThis);
