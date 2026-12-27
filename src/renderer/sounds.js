// Which recording sounds, at what pitch and how loud: the same on every computer. They are all in one file
// (assets/sounds/cat.ogg, and cat.pcm in native/sounds for Windows), one after another: [where, how long],
// in samples. Who they are is in CREDITS.md.
export const RATE = 32000, PURR = [669878, 341760];
const BANK = {
  meow0: [[1600, 28160], [30720, 25280], [56960, 24321], [82241, 27840], [111041, 23681]],
  meow1: [[135682, 17280], [153922, 21440], [176322, 24960], [202242, 18880], [222082, 40960], [264002, 29440]],
  meow2: [[294402, 19200], [314562, 18560], [334082, 19200], [354242, 18157], [373359, 20800]],
  meow3: [[395119, 19750], [415829, 15866], [432655, 29440]],
  trill: [[463055, 24320], [488335, 24960], [514255, 24640], [539855, 20480], [561295, 22400], [584655, 17280], [602895, 21760], [625615, 24960], [651535, 15783]],
  land: [[1014198, 7740], [1022898, 7739], [1031597, 5962], [1038519, 7739], [1047218, 5925]],
  tap: [[1054103, 5376], [1060439, 5376], [1066775, 5376], [1073111, 5375], [1079446, 5179]],
  bounce: [[1085585, 4556], [1091101, 4556], [1096617, 4040], [1101617, 4557], [1107134, 4102]],
  pop: [[1112196, 6592], [1119748, 6592], [1127300, 6592], [1134852, 6592], [1142404, 6592], [1149956, 6592]],
  crunch: [[1157508, 5248], [1163716, 5249], [1169925, 5248], [1176133, 5248], [1182341, 5248], [1188549, 5248], [1194757, 5248], [1200965, 5247]],
  scratch: [[1207172, 6048], [1214180, 6047], [1221187, 6048], [1228195, 6048], [1235203, 6048], [1242211, 6048], [1249219, 6048]],
  crash: [[1256227, 51840]],
  chime: [[1309027, 72320]],
};
const PITCH = [1, 1.1, .92, 1.18], last = {}; // when they trill, so you know who it was

// who: every cat has a voice of its own. A quiet meow is a trill, the noise they greet you with. Never the
// same one twice in a row, nor at quite the same pitch. → [where, how long, how fast, how loud]
export function pick(name, vol = 1, who = 0) {
  const trill = name === 'meow' && (vol <= .5 || (vol <= .6 && Math.random() < .4)), k = trill ? 'trill' : name === 'meow' ? 'meow' + who % 4 : name, l = BANK[k]; if (!l) return null;
  let i = Math.random() * l.length | 0; if (l.length > 1 && i === last[k]) i = (i + 1) % l.length; last[k] = i; const free = name === 'chime' ? 0 : name === 'meow' ? .03 : .07;
  return [...l[i], (trill ? PITCH[who % 4] : name === 'meow' ? 1.04 : 1) * (1 - free + Math.random() * free * 2), trill ? 1 : vol];
}
// A purr is a soft thing next to a meow.
export const PURRING = 1.9, HUM = .4;
// The slider: 0..1, and 0 is off. How loud that is, as the ear hears it; how many waves its picture has;
// and where it stops when you let go of it.
export const loud = (v) => v * v, waves = (v) => 'vol' + (v ? 1 + (v > .33) + (v > .7) : 0), notch = (v) => (v < .03 ? 0 : Math.min(1, Math.max(.05, Math.round(v * 100) / 100)));
