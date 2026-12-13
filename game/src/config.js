// config.js — class stats, terrain rules, palette. One job: the game's numbers.
export const COLS = 12, ROWS = 9, TILE = 68;
export const BOARD_X = 24, BOARD_Y = 88, PANEL_X = 864;

export const CLASSES = {
  vanguard: { label:'Vanguard', weapon:'Broadsword', hp:30, atk:11, def:6, spd:6, move:4, range:[1,1], hit:92, crit:8,
    ability:{ name:'Cleave', cd:3, desc:'Strike every adjacent enemy for 70% damage.' }, color:'#3b82f6', trim:'#fbbf24' },
  lancer:   { label:'Lancer', weapon:'Long Spear', hp:26, atk:10, def:4, spd:9, move:6, range:[1,2], hit:90, crit:12,
    ability:{ name:'Skewer', cd:3, desc:'Pierce a line of 2 tiles; +4 damage if you moved 3+ tiles.' }, color:'#06b6d4', trim:'#e0f2fe' },
  archer:   { label:'Archer', weapon:'Yew Bow', hp:22, atk:10, def:3, spd:8, move:5, range:[2,3], hit:88, crit:18,
    ability:{ name:'Volley', cd:4, desc:'Rain arrows on a 3x3 area at range 2-3 for 60% damage.' }, color:'#22c55e', trim:'#fef08a' },
  pyre:     { label:'Pyre Mage', weapon:'Ember Staff', hp:20, atk:13, def:2, spd:5, move:4, range:[1,2], hit:86, crit:10,
    ability:{ name:'Fireball', cd:4, desc:'Explode a cross of 5 tiles; leaves burning ground.' }, color:'#f97316', trim:'#fde68a' },
  warden:   { label:'Warden', weapon:'Dawn Mace', hp:24, atk:8, def:5, spd:7, move:5, range:[1,2], hit:90, crit:5,
    ability:{ name:'Mend', cd:2, desc:'Heal an ally in range 1-2 for 14 HP and cleanse burn.' }, color:'#eab308', trim:'#ffffff' },
  husk:     { label:'Ash Husk', weapon:'Rust Blade', hp:24, atk:9, def:3, spd:5, move:4, range:[1,1], hit:86, crit:5,
    ability:{ name:'Lunge', cd:3, desc:'A reckless heavy strike.' }, color:'#ef4444', trim:'#7f1d1d' },
  spitter:  { label:'Cinder Spitter', weapon:'Ember Spit', hp:18, atk:10, def:2, spd:6, move:4, range:[2,3], hit:84, crit:8,
    ability:{ name:'Splash', cd:3, desc:'Burning splash.' }, color:'#f43f5e', trim:'#881337' },
  brute:    { label:'Cinder Brute', weapon:'Slag Maul', hp:40, atk:13, def:7, spd:3, move:3, range:[1,1], hit:82, crit:6,
    ability:{ name:'Slam', cd:4, desc:'Ground slam.' }, color:'#b91c1c', trim:'#450a0a' },
  shade:    { label:'Smoke Shade', weapon:'Glass Dagger', hp:18, atk:11, def:2, spd:11, move:6, range:[1,1], hit:94, crit:22,
    ability:{ name:'Vanish Strike', cd:3, desc:'Strike from smoke.' }, color:'#a855f7', trim:'#3b0764' },
  ashlord:  { label:'The Ashlord', weapon:'Crown of Cinders', hp:58, atk:15, def:8, spd:7, move:4, range:[1,2], hit:90, crit:12,
    ability:{ name:'Cinder Nova', cd:4, desc:'Nova of burning ash.' }, color:'#dc2626', trim:'#fbbf24' },
};

export const TERRAIN = {
  '.': { name:'Meadow',    cost:1, def:0, evade:0,  pass:true  },
  'F': { name:'Pinewood',  cost:2, def:2, evade:18, pass:true  },
  'H': { name:'High Hill', cost:2, def:1, evade:8,  pass:true, high:true },
  '~': { name:'River',     cost:99,def:0, evade:0,  pass:false },
  '=': { name:'Bridge',    cost:1, def:0, evade:0,  pass:true  },
  '#': { name:'Ruin Wall', cost:99,def:0, evade:0,  pass:false },
  'O': { name:'Lantern Fort', cost:1, def:3, evade:12, pass:true, fort:true },
  'e': { name:'Ember Ground', cost:1, def:0, evade:0, pass:true, ember:true },
};

export const PALETTE = {
  ink:'#0b1220', panel:'#111c30', panelEdge:'#2b3f63', gold:'#fbbf24',
  text:'#e8eefc', dim:'#9db2d8', good:'#4ade80', bad:'#f87171', move:'#38bdf8', attack:'#f87171',
};
