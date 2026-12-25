/**
 * Eigene Steine-Motive fürs Archiv, 13 x 13 Steine. Jedes Zeichen ist ein Stein, "." ist die Grundplatte.
 * Farben stehen in BRICK_COLORS, die Farbe der Grundplatte bringt das Projekt mit.
 */
export const ICON_SIZE = 13;

export const BRICK_COLORS: Record<string, string> = {
  K: "#1d1f26", // schwarz
  D: "#3d4250", // dunkelgrau
  G: "#8b909c", // grau
  W: "#f6f3ea", // weiß
  R: "#d93a2f", // rot
  O: "#f0832a", // orange
  Y: "#f5bd2e", // gelb
  E: "#3fa757", // grün
  T: "#1fa3a0", // türkis
  B: "#2f66d0", // blau
  C: "#8fc7f2", // hellblau
  P: "#8a4fd0", // violett
  M: "#ef6fa8", // pink
  N: "#7d4a2a", // braun
  S: "#e2b483", // sand
};

const RAW = {
  paw: `
.............
...WW...WW...
..WWWW.WWWW..
..WWWW.WWWW..
.W.WW...WW.W.
WWW.......WWW
WWW..WWW..WWW
.W..WWWWW..W.
...WWWWWWW...
..WWWWWWWWW..
..WWWWWWWWW..
...WWW.WWW...
.............`,
  lupe: `
.............
...KKKKK.....
..KCCCCCK....
.KCCWWCCCK...
.KCWCCCCCK...
.KCWCCCCCK...
.KCCCCCCCK...
..KCCCCCK....
...KKKKKNN...
.......NNNN..
........NNNN.
.........NNN.
..........N..`,
  panels: `
.............
.KKKKKKKKKKK.
.KRRRRKCCCCK.
.KRYRRKCCWCK.
.KRYYRKCWWWK.
.KRRYRKKKKKK.
.KRRRRKPPPPK.
.KKKKKKPMPPK.
.KYYYYYKMMPK.
.KYYKYYKPMPK.
.KYYYYYKPPPK.
.KKKKKKKKKKK.
.............`,
  terminal: `
.............
KKKKKKKKKKKKK
KRKYKEKKKKKKK
KKKKKKKKKKKKK
KDDDDDDDDDDDK
KDEDDDDDDDDDK
KDDEDDDDDDDDK
KDDDEDDDDDDDK
KDDEDDDDDDDDK
KDEDDEEEEDDDK
KDDDDDDDDDDDK
KKKKKKKKKKKKK
.............`,
  anchor: `
.....WWW.....
.....W.W.....
.....WWW.....
......W......
...WWWWWWW...
......W......
......W......
.W....W....W.
WWW...W...WWW
.W....W....W.
.WW...W...WW.
..WWWWWWWWW..
....WWWWW....`,
  cap: `
.............
......K......
....KKKKK....
..KKKKKKKKK..
KKKKKKKKKKKKK
..KKKKKKKKKY.
....KKKKK..Y.
...DDKKKDD.Y.
...DDDDDDD.Y.
...DDDDDDD.O.
....DDDDD.OOO
..........OOO
.............`,
  calendar: `
..K.......K..
..K.......K..
RRKRRRRRRRKRR
RRRRRRRRRRRRR
WWWWWWWWWWWWW
WGWGWGWGWGWGW
WWWWWWWWWWWWW
WGWGWEEEWGWGW
WWWWWEEEWWWWW
WGWGWEEEWGWGW
WWWWWWWWWWWWW
WGWGWGWWWWWWW
WWWWWWWWWWWWW`,
  palette: `
.............
...SSSSSSS...
..SSRRSSYSS..
.SSSRRSYYYSS.
.SSSSSSSYSSS.
SSBBSSSSSSSSS
SSBBSSSSSEESS
SSSSSSSSSEESS
.SSPPSS..SSS.
.SSPPSS..SS..
..SSSSSSS....
...SSSSSS....
.............`,
  flow: `
.............
YYYY.....CCCC
YYYYWWWWWCCCC
YYYY..W..CCCC
......W......
......W......
......W......
....MMMMM....
....MMMMM....
....MMMMM....
......W......
...EEEEEEE...
...EEEEEEE...`,
  film: `
.............
WWKKWWKKWWKKW
KWWKKWWKKWWKK
.............
KKKKKKKKKKKKK
KDDDDDDDDDDDK
KDDWWWWWWWDDK
KDDDDDDDDDDDK
KDDWWWWWDDDDK
KDDDDDDDDDDDK
KDDWWWWWWDDDK
KKKKKKKKKKKKK
.............`,
  play: `
.............
.KKKKKKKKKKK.
KKKKKKKKKKKKK
KKKKRRKKKKKKK
KKKKRRRRKKKKK
KKKKRRRRRRKKK
KKKKRRRRRRRKK
KKKKRRRRRRKKK
KKKKRRRRKKKKK
KKKKRRKKKKKKK
KKKKKKKKKKKKK
.KKKKKKKKKKK.
.............`,
  globe: `
....BBBBB....
..BBEEEBBBB..
.BBEEEEEBBEB.
.BEEEEEBBBEB.
BBEEEEBBBBBBB
BBBEEBBBEEEBB
BBBBEBBEEEEEB
BBBBBEBEEEEEB
BBBBEEEBEEEBB
.BBBEEEBEEBB.
.BBBEEBBBEBB.
..BBEBBBBBB..
....BBBBB....`,
  letter: `
.............
.....WWW.....
.....WWW.....
....WWWWW....
....WW.WW....
...WWW.WWW...
...WW...WW...
..WWWWWWWWW..
..WWWWWWWWW..
.WWW.....WWW.
.WW.......WW.
WWWW.....WWWW
.............`,
  spiral: `
.............
...YYYYYYY...
..YY.....YY..
.YY..OOO..YY.
.Y..OO.OO..Y.
.Y.OO...OO.Y.
.Y.O..R..O.Y.
.Y.O..RR.O.Y.
.Y.OO..RRO.Y.
.YY.OO.....Y.
..YY.OOOO.YY.
...YY....YY..
....YYYYYY...`,
  star: `
......Y......
......Y......
.....YYY.....
.....YYY.....
YYYYYYYYYYYYY
.YYYYYYYYYYY.
..YYYYYYYYY..
...YYYYYYY...
...YYYYYYY...
..YYYYYYYYY..
..YYYY.YYYY..
.YYY.....YYY.
.Y.........Y.`,
  heart: `
.............
..RRR...RRR..
.RRRRR.RRRRR.
RRMMRRRRRRRRR
RRMRRRRRRRRRR
RRRRRRRRRRRRR
RRRRRRRRRRRRR
.RRRRRRRRRRR.
..RRRRRRRRR..
...RRRRRRR...
....RRRRR....
.....RRR.....
......R......`,
  pin: `
....RRRRR....
...RRRRRRR...
..RRRWWWRRR..
..RRWWWWWRR..
..RRWWWWWRR..
..RRRWWWRRR..
...RRRRRRR...
...RRRRRRR...
....RRRRR....
.....RRR.....
WW....R....WW
.WWWW.R.WWWW.
....WWWWW....`,
  popcorn: `
....YY.YY....
..YYWWYWWYY..
.YWWYWWWYWWY.
.WWYWWYWWYWW.
.RRWWRRRWWRR.
.RRWWRRRWWRR.
.RRWWRRRWWRR.
..RWWRRRWWR..
..RWWRRRWWR..
..RWWRRRWWR..
..RWWRRRWWR..
...WWRRRWW...
.............`,
  ship: `
......W......
......WW.....
......WWW....
......WWWW...
......WWWWW..
......W......
..OOO.W.OOO..
..OOO.W.OOO..
RRRRRRRRRRRRR
.RRRRRRRRRRR.
..RRRRRRRRR..
WWCWWWCWWWCWW
CCCCCCCCCCCCC`,
  grid: `
.............
.RRR.YYY.EEE.
.RRR.YYY.EEE.
.RRR.YYY.EEE.
.............
.BBB.WWW.OOO.
.BBB.WWW.OOO.
.BBB.WWW.OOO.
.............
.PPP.MMM.TTT.
.PPP.MMM.TTT.
.PPP.MMM.TTT.
.............`,
  block: `
......E......
....EEEEE....
..EEEEEEEEE..
EEEEEEEEEEEEE
NEEEEEEEEEEES
NNNEEEEEEESSS
NNNNNEEESSSSS
NNNNNNSSSSSSS
NNNNNNSSSSSSS
NNNNNNSSSSSSS
..NNNNSSSSS..
....NNSSS....
......S......`,
  check: `
.WWWWWWWWWWW.
.WWWWWWWWWWW.
.WEEWWGGGGWW.
.WEEWWWWWWWW.
.WWWWWWWWWWW.
.WEEWWGGGGWW.
.WEEWWWWWWWW.
.WWWWWWWWWWW.
.WGGWWGGGGWW.
.WGGWWWWWWWW.
.WWWWWWWWWWW.
.WWWWWWWWWWW.
.............`,
  gamepad: `
.............
.............
..KKK...KKK..
.KKKKKKKKKKK.
KKKGKKKKKRKKK
KKGGGKKKYKEKK
KKKGKKKKKBKKK
KKKKKKKKKKKKK
KKKKKKKKKKKKK
KKKK.....KKKK
KKK.......KKK
.K.........K.
.............`,
  bubble: `
.............
.WWWWWWWWWWW.
WWWWWWWWWWWWW
WWWWWWWWWWWWW
WWKKWWKKWWKKW
WWKKWWKKWWKKW
WWWWWWWWWWWWW
WWWWWWWWWWWWW
.WWWWWWWWWWW.
...WWWW......
...WWW.......
...WW........
...W.........`,
  alert: `
......R......
.....RRR.....
.....RRR.....
....RRWRR....
....RWWWR....
...RRWWWRR...
...RRWWWRR...
..RRRWWWRRR..
..RRRRWRRRR..
.RRRRRRRRRRR.
.RRRRRWRRRRR.
RRRRRRRRRRRRR
.............`,
  cards: `
.............
...BBBBBB....
...BCCCCB....
...BCCWWWWWW.
...BCCWRRWWW.
...BCCWRRWWW.
...BCCWWWWWW.
...BCCWWRRWW.
...BCCWRRRRW.
...BBBWWRRWW.
......WWWWWW.
......WWWWWW.
.............`,
  window: `
.............
GGGGGGGGGGGGG
GRGYGEGGGGGGG
GGGGGGGGGGGGG
WWWWWWWWWWWWW
WBBBBBWWWWWWW
WBBBBBWGGGGWW
WBBBBBWWWWWWW
WBBBBBWGGGWWW
WWWWWWWWWWWWW
WGGGGGGGGGGWW
WWWWWWWWWWWWW
.............`,
  house: `
......R......
.....RRR..N..
....RRRRR.N..
...RRRRRRRN..
..RRRRRRRRR..
.RRRRRRRRRRR.
RRRRRRRRRRRRR
.WWWWWWWWWWW.
.WCCWNNNWCCW.
.WCCWNNNWCCW.
.WWWWNYNWWWW.
.WWWWNNNWWWW.
EEEEEEEEEEEEE`,
  robot: `
......R......
......G......
..GGGGGGGGG..
.GGGGGGGGGGG.
.GCCGGGGGCCG.
.GCCGGGGGCCG.
GGGGGGGGGGGGG
GGGGGGGGGGGGG
.GGKKKKKKKGG.
.GGKWKWKWKGG.
.GGKKKKKKKGG.
..GGGGGGGGG..
.............`,
  mic: `
.....RRR.....
....RRRRR....
....RWRRR....
....RWRRR....
....RRRRR....
.W..RRRRR..W.
.W..RRRRR..W.
.W..RRRRR..W.
.WW..RRR..WW.
..WW.....WW..
...WWWWWWW...
......W......
....WWWWW....`,
  folder: `
.............
.OOOOO.......
.OOOOOO......
.OOOOOOOOOOO.
.OWWWWWWWWWO.
.OWGGGGGWWWO.
.YYYYYYYYYYY.
YYYYYYYYYYYYY
YYYYYYYYYYYYY
YYYYYYYYYYYYY
.YYYYYYYYYYY.
.YYYYYYYYYYY.
.............`,
  server: `
.KKKKKKKKKKK.
.KDDDDDDDDDK.
.KDEDEDGGGDK.
.KDDDDDDDDDK.
.KKKKKKKKKKK.
.KDDDDDDDDDK.
.KDEDYDGGGDK.
.KDDDDDDDDDK.
.KKKKKKKKKKK.
.KDDDDDDDDDK.
.KDRDEDGGGDK.
.KDDDDDDDDDK.
.KKKKKKKKKKK.`,
  bars: `
.............
W..........O.
W.........OO.
W.........OO.
W......YY.OO.
W......YY.OO.
W......YY.OO.
W..EE..YY.OO.
W..EE..YY.OO.
W..EE..YY.OO.
W..EE..YY.OO.
WWWWWWWWWWWWW
.............`,
  cursor: `
..K..........
..KK.........
..KWK........
..KWWK.......
..KWWWK......
..KWWWWK.....
..KWWWWWK....
..KWWWWWWK...
..KWWWKKKKK..
..KWKWWK.....
..KK.KWWK....
..K..KWWK....
......KK.....`,
  split: `
.............
WWWWWWWWWWWWW
WDDDDDWCCCYCW
WDDDDDWCCYYYW
WDDGDDWCCCYCW
WDGGGDWCCCCCW
WGGGGGWCCECCW
WGGGGGWCEEECW
WKKKKKWEEEEEW
WKKKKKWEEEEEW
WWWWWWWWWWWWW
.....RWR.....
.............`,
  loop: `
......W......
......WW.....
...WWWWWW....
..WWWWWWWW...
.WWW..WW..W..
.WW...W..WWW.
WW..RR....WW.
WW..RRRR...WW
WW..RR.....WW
.WW.......WW.
.WWW.....WWW.
..WWWWWWWWW..
....WWWWW....`,
  link: `
.............
.......WWWW..
......WW..WW.
.....WW....WW
....WW.....WW
....W..WW.WW.
...WW.WW.WW..
..WW.WW..W...
.WW.WW..WW...
WW.....WW....
WW....WW.....
.WW..WW......
..WWWW.......`,
  shield: `
.WWWWWWWWWWW.
.WEEEEEEEEEW.
.WEEEEEEEEEW.
.WEEEEEEEWEW.
.WEEEEEEWWEW.
.WEWEEEWWEEW.
.WEWWEWWEEEW.
.WEEWWWEEEEW.
..WEEWEEEEW..
..WEEEEEEEW..
...WEEEEEW...
....WEEEW....
.....WWW.....`,
  lock: `
.............
....GGGGG....
...GG...GG...
...G.....G...
...G.....G...
..YYYYYYYYY..
..YYYYYYYYY..
..YYYYKYYYY..
..YYYKKKYYY..
..YYYYKYYYY..
..YYYYKYYYY..
..YYYYYYYYY..
.............`,
  download: `
.............
.....WWW.....
.....WWW.....
.....WWW.....
.....WWW.....
..WWWWWWWWW..
...WWWWWWW...
....WWWWW....
.....WWW.....
.W....W....W.
.W.........W.
.WWWWWWWWWWW.
.............`,
  camera: `
.............
....KKKKK....
.RR.KKKKK....
KKKKKKKKKKKKK
KDDDDDDDDDYDK
KDDDGGGGGDDDK
KDDGGCCCGGDDK
KDDGCCWCCGDDK
KDDGCCCCCGDDK
KDDGGCCCGGDDK
KDDDGGGGGDDDK
KKKKKKKKKKKKK
.............`,
  tabs: `
.............
.CCCC.GGGG...
.CCCC.GGGG...
CCCCCCCCCCCCC
WWWWWWWWWWWWW
WWWRWWWWWRWWW
WWWRRWWWRRWWW
WWWWRRWRRWWWW
WWWWWRRRWWWWW
WWWWRRWRRWWWW
WWWRRWWWRRWWW
WWWRWWWWWRWWW
WWWWWWWWWWWWW`,
  chest: `
.............
.NNNNNNNNNNN.
NNSSSSSSSSSNN
NSSSSSSSSSSSN
NSSSSSSSSSSSN
NNNNNGGGNNNNN
NNNNNGKGNNNNN
NSSSSGGGSSSSN
NSSSSSSSSSSSN
NSSSSSSSSSSSN
NSSSSSSSSSSSN
NNNNNNNNNNNNN
.............`,
  backpack: `
.....WWW.....
....W...W....
...OOOOOOO...
..OOOOOOOOO..
..OOOOOOOOO..
.NOOOOOOOOON.
.NONNNNNNNON.
.NOOOOYOOOON.
.NONNNYNNNON.
.NONSSSSSNON.
.NONSSSSSNON.
..ONNNNNNNO..
..OOOOOOOOO..`,
  ghost: `
....WWWWW....
..WWWWWWWWW..
.WWWWWWWWWWW.
.WWWWWWWWWWW.
.WWKKWWWKKWW.
.WWKKWWWKKWW.
.WWWWWWWWWWW.
.WWWWWKWWWWW.
.WWWWWWWWWWW.
.WWWWWWWWWWW.
.WWWWWWWWWWW.
.WW.WWW.WWWW.
.W...W...WW..`,
  mouse: `
......G......
......G......
...WWWWWWW...
..WWWWKWWWW..
..WWWKRKWWW..
..WWWKRKWWW..
..WWWWKWWWW..
..WWWWWWWWW..
..WWWWWWWWW..
..WWWWWWWWW..
..WWWWWWWWW..
...WWWWWWW...
....WWWWW....`,
  clock: `
....KKKKK....
..KKWWWWWKK..
.KWWWWKWWWWK.
.KWWWWKWWWWK.
KWWWWWKWWWWWK
KWWWWWKWWWWWK
KWKWWWRRRRWKK
KWWWWWWWWWWWK
KWWWWWWWWWWWK
.KWWWWWWWWWK.
.KWWWWKWWWWK.
..KKWWWWWKK..
....KKKKK....`,
  sigma: `
.............
.CCCCCCCCCCC.
.CCCCCCCCCCC.
.CCC......CC.
...CCC.......
.....CCC.....
.......CCC...
.....CCC.....
...CCC.......
.CCC......CC.
.CCCCCCCCCCC.
.CCCCCCCCCCC.
.............`,
  megaphone: `
.............
.........WW..
.......WWWW.Y
.....WWWWWW..
RRRWWWWWWWWYY
RRRWWWWWWWW..
RRRWWWWWWWWYY
RRRWWWWWWWW..
.....WWWWWW..
..RR...WWWW.Y
..RR.....WW..
..RR.........
.............`,
  planet: `
W...........W
.....OOO.....
...OOOOOOO...
..OOYYOOOOO..
..OYYOOOOOOPP
..OOOOOOOPPP.
.OOOOOOPPPOO.
.PPOPPPPOOO..
PPPPPOOOOOO..
P.OOOOOYYOO..
...OOOOOOO...
.....OOO...W.
.W...........`,
  avocado: `
.....EEE.....
....ETTTE....
....ETTTE....
...ETYYYTE...
...ETYYYTE...
..ETYYYYYTE..
..ETYNNNYTE..
.ETYNNNNNYTE.
.ETYNSNNNYTE.
.ETYNNNNNYTE.
.ETYYNNNYYTE.
..ETTYYYTTE..
...EEEEEEE...`,
  phone: `
...KKKKKKK...
...KWWWWWK...
...KWWWWWK...
...KBBBBWK...
...KWWWWWK...
...KWBBBBK...
...KWWWWWK...
...KBBBWWK...
...KWWWWWK...
...KWWWWWK...
...KGRGGGK...
...KKKKKKK...
.............`,
  bulb: `
....YYYYY....
...YYYYYYY...
..YYWYYYYYY..
..YWYYYYYYY..
..YWYYYYYYY..
..YYYYYYYYY..
...YYYYYYY...
....YYYYY....
....YYYYY....
....GGGGG....
....DDDDD....
....GGGGG....
.....DDD.....`,
  rat: `
.............
.GG......GG..
GMMG....GMMG.
GMMG....GMMG.
.GGGGGGGGGG..
.GGGGGGGGGG..
.GKKGGGGKKG..
.GKWGGGGKWG..
WGGGGGGGGGGWW
.GGGGMMGGGG..
WGGGGGGGGGGWW
..GGGWWGGG...
....GWWG.....`,
  paper: `
..WWWWWWW....
..WWWWWWWG...
..WSSWWWWGG..
..WSSWGGWWW..
..WWWWWWWWW..
..WGGGGGGWW..
..WWWWWWWWW..
..WGGGGGWWW..
..WWWWWWWWW..
..WGGGGGGWW..
..WWWWWWWWW..
..WWWWWWWWW..
.............`,
  flask: `
....WWWWW....
.....W.W.....
.....W.W.....
.....W.W.....
....WW.WW....
....W...W....
...WW...WW...
...WTTTTTW...
..WTTCTTTTW..
..WTTTTTCTW..
.WTTCTTTTTTW.
.WTTTTTTTTTW.
.WWWWWWWWWWW.`,
  knobs: `
KKKKKKKKKKKKK
KDDDDDDDDDDDK
KDDGDDDGDDGDK
KDDGDDWWWDGDK
KDDGDDDGDDGDK
KDDGDDDGDDGDK
KDWWWDDGDDGDK
KDDGDDDGDDGDK
KDDGDDDGDWWWK
KDDGDDDGDDGDK
KDDRDDDYDDEDK
KDDDDDDDDDDDK
KKKKKKKKKKKKK`,
  unknown: `
.............
....WWWWW....
...WWWWWWW...
..WWW...WWW..
..WW.....WW..
.........WW..
.......WWWW..
......WWW....
......WW.....
......WW.....
.............
......WW.....
......WW.....`,
};

export type IconKey = keyof typeof RAW;
export const ICONS = Object.fromEntries(
  Object.entries(RAW).map(([k, s]) => [k, s.trim().split("\n")]),
) as Record<IconKey, string[]>;
