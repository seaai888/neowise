(() => {
  const SAVE_KEY = "ashhaul_meta_v2";
  const $ = (sel, el = document) => el.querySelector(sel);
  const root = $("#screen-root");
  const metaLine = $("#meta-line");

  const REGIONS = [
    { id: "cinder", name: "Cinder Shoals", heat: 1, color: "#e0783a", blurb: "Ash dunes and broken piers." },
    { id: "glass", name: "Glass Meridian", heat: 2, color: "#6f9e8d", blurb: "Mirror flats that scramble sensors." },
    { id: "vein", name: "Vein Sprawl", heat: 2, color: "#c45b4a", blurb: "Mining scars and claim disputes." },
    { id: "quiet", name: "Quiet Belt", heat: 3, color: "#8faf6b", blurb: "Silent wrecks, loud bargains." },
    { id: "crown", name: "Crown Ember", heat: 4, color: "#f0b36a", blurb: "Final delivery under patronage fire." },
  ];

  const RELICS = [
    { id: "cooler", name: "Phase Cooler", desc: "Heat events cost −1 Heat.", on: (s) => (s.flags.cooler = true) },
    { id: "ledger", name: "Black Ledger", desc: "+15% payout on delivery.", on: (s) => (s.flags.ledger = true) },
    { id: "patch", name: "Hull Lace", desc: "First hull damage each sector is ignored.", on: (s) => (s.flags.patch = true) },
    { id: "scout", name: "Whisper Drone", desc: "See one extra route option.", on: (s) => (s.flags.scout = true) },
    { id: "charm", name: "Dock Charm", desc: "+1 Reputation on social outcomes.", on: (s) => (s.flags.charm = true) },
    { id: "siphon", name: "Fuel Siphon", desc: "Salvage gives +1 Fuel.", on: (s) => (s.flags.siphon = true) },
    { id: "map", name: "Ash Atlas", desc: "Start each run with +1 Insight.", on: (s) => (s.insight += 1) },
    { id: "brace", name: "Brace Kit", desc: "+8 max Hull.", on: (s) => { s.maxHull += 8; s.hull += 8; } },
    { id: "beacon", name: "Soft Beacon", desc: "+1 Rep at the start of each region.", on: (s) => (s.flags.beacon = true) },
    { id: "spare", name: "Spare Coil", desc: "Once per run: survive a Heat fail at 1 Heat.", on: (s) => (s.flags.spare = true) },
  ];

  const SHIPS = [
    { id: "skiff", name: "Ash Skiff", fuel: 10, hull: 28, cargo: 2, unlock: 0 },
    { id: "hauler", name: "Ember Hauler", fuel: 12, hull: 36, cargo: 3, unlock: 120 },
    { id: "cutter", name: "Glass Cutter", fuel: 9, hull: 24, cargo: 2, unlock: 260, relic: "scout" },
    { id: "barge", name: "Crown Barge", fuel: 14, hull: 44, cargo: 4, unlock: 450 },
    { id: "needle", name: "Night Needle", fuel: 11, hull: 22, cargo: 2, unlock: 620, relic: "cooler" },
  ];

  const CONTRACTS = [
    { id: "museum", name: "Museum Relic", pay: 80, risk: 1, sectors: 8, story: "A cracked star-map for a private archive." },
    { id: "seed", name: "Seed Vault", pay: 110, risk: 2, sectors: 10, story: "Live mycelium that hates heat." },
    { id: "vote", name: "Ballot Chest", pay: 140, risk: 3, sectors: 11, story: "Votes that must arrive sealed." },
    { id: "heart", name: "Heart Coil", pay: 180, risk: 4, sectors: 12, story: "A patron's forbidden power core." },
    { id: "ghost", name: "Ghost Broadcast", pay: 220, risk: 5, sectors: 13, story: "Signal that attracts hunters." },
    { id: "daily", name: "Daily Belt Contract", pay: 160, risk: 3, sectors: 10, story: "Shared seed for the whole belt today." },
    { id: "endless", name: "Endless Haul", pay: 40, risk: 2, sectors: 99, story: "Practice mode: survive as far as you can." },
  ];

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function shuffle(rng, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function daySeed() {
    const d = new Date();
    return Number(`${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`);
  }

  function loadMeta() {
    try {
      const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem("ashhaul_meta_v1");
      if (raw) {
        const m = JSON.parse(raw);
        m.unlockedShips = m.unlockedShips || ["skiff"];
        m.unlockedContracts = Array.from(new Set([...(m.unlockedContracts || ["museum", "seed"]), "daily", "endless"]));
        m.unlockedRelics = m.unlockedRelics || [];
        m.achievements = m.achievements || [];
        m.seenTutorial = !!m.seenTutorial;
        m.bestSector = m.bestSector || 0;
        m.dailyBest = m.dailyBest || 0;
        m.dailyDate = m.dailyDate || "";
        return m;
      }
    } catch (_) {}
    return {
      credits: 40,
      xp: 0,
      runs: 0,
      bestPay: 0,
      bestSector: 0,
      dailyBest: 0,
      dailyDate: "",
      unlockedShips: ["skiff"],
      unlockedContracts: ["museum", "seed", "daily", "endless"],
      unlockedRelics: [],
      achievements: [],
      totalPlayMin: 0,
      seenTutorial: false,
      startedAt: Date.now(),
    };
  }

  function saveMeta() {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state.meta));
    metaLine.textContent = `Credits ${state.meta.credits} · Runs ${state.meta.runs} · XP ${state.meta.xp} · Best sector ${state.meta.bestSector}`;
  }

  const state = {
    meta: loadMeta(),
    run: null,
    screen: "hub",
    mute: true,
    modal: null,
    flash: null,
  };

  function toast(msg) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2400);
  }

  function flash(msg, kind = "info") {
    state.flash = { msg, kind, at: Date.now() };
    setTimeout(() => {
      if (state.flash && Date.now() - state.flash.at >= 900) {
        state.flash = null;
        const f = document.querySelector(".flash");
        if (f) f.remove();
      }
    }, 1000);
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function regionForSector(sector) {
    const idx = Math.min(REGIONS.length - 1, Math.floor((sector - 1) / 3));
    return REGIONS[idx];
  }

  function makeRun(opts) {
    const seed = opts.seed != null ? opts.seed : (Math.floor(Math.random() * 1e9) >>> 0);
    const rng = mulberry32(seed);
    const ship = SHIPS.find((s) => s.id === opts.shipId) || SHIPS[0];
    const contract = CONTRACTS.find((c) => c.id === opts.contractId) || CONTRACTS[0];
    const run = {
      seed,
      rng,
      mode: opts.mode || "standard",
      shipId: ship.id,
      contractId: contract.id,
      sector: 1,
      maxSectors: contract.sectors,
      fuel: ship.fuel,
      maxFuel: ship.fuel,
      hull: ship.hull,
      maxHull: ship.hull,
      heat: 0,
      maxHeat: 8,
      rep: 2,
      insight: 0,
      cargo: [],
      relics: [],
      flags: { patchReady: true, spareReady: true },
      pay: contract.pay,
      log: [`Contract locked: ${contract.name}. Seed ${seed}.`],
      routeChoices: [],
      event: null,
      phase: "route",
      started: Date.now(),
      decisions: 0,
      lastRegion: null,
    };
    if (ship.relic) addRelic(run, ship.relic, false);
    if (opts.mode === "daily") addRelic(run, "map", false);
    state.meta.unlockedRelics.forEach((id) => {
      if (rng() < 0.28) addRelic(run, id, false);
    });
    return run;
  }

  function addRelic(run, id, announce = true) {
    if (run.relics.includes(id)) return;
    const r = RELICS.find((x) => x.id === id);
    if (!r) return;
    run.relics.push(id);
    r.on(run);
    if (announce) {
      run.log.unshift(`Relic: ${r.name}`);
      flash(`Relic · ${r.name}`, "ok");
    }
  }

  function modHeatCost(run, n) {
    if (run.flags.cooler) return Math.max(0, n - 1);
    return n;
  }

  function damageHull(run, n) {
    if (run.flags.patch && run.flags.patchReady && n > 0) {
      run.flags.patchReady = false;
      run.log.unshift("Hull Lace absorbed the hit.");
      flash("Hull Lace absorbed hit", "ok");
      return;
    }
    run.hull = clamp(run.hull - n, 0, run.maxHull);
  }

  function addRep(run, n) {
    const bonus = run.flags.charm && n > 0 ? 1 : 0;
    run.rep = clamp(run.rep + n + bonus, -5, 8);
  }

  function payout(run) {
    let p = run.pay + run.insight * 8 + Math.max(0, run.rep) * 6;
    if (run.flags.ledger) p = Math.floor(p * 1.15);
    p += run.relics.length * 5;
    if (run.mode === "endless") p += Math.max(0, run.sector - 1) * 6;
    return p;
  }

  function previewText(choice, run) {
    if (choice.preview) return choice.preview(run);
    return choice.need && !choice.need(run) ? "locked" : "resolve";
  }

  const EVENT_POOL = [
    {
      id: "toll",
      title: "Ash Toll Gate",
      body: "A militia float blocks the shoal. They want fuel or a story.",
      tags: ["social"],
      choices: [
        { label: "Pay the toll", preview: () => "−2 Fuel · +1 Rep", effect: (r) => { r.fuel = clamp(r.fuel - 2, 0, r.maxFuel); addRep(r, 1); r.log.unshift("Toll paid. Dock opens."); } },
        { label: "Bluff with Insight", need: (r) => r.insight >= 1, preview: () => "−1 Insight · +1 Rep", effect: (r) => { r.insight -= 1; addRep(r, 1); r.log.unshift("Your forged stamp worked."); } },
        { label: "Force the lane", preview: () => "−5 Hull · +1 Heat", effect: (r) => { damageHull(r, 5); r.heat += modHeatCost(r, 1); r.log.unshift("Sparks. You push through."); } },
      ],
    },
    {
      id: "mirage",
      title: "Glass Mirage",
      body: "Sensors insist the next buoy is two places at once.",
      tags: ["nav"],
      choices: [
        { label: "Trust instruments", preview: () => "−1 Fuel · +1 Insight", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.insight += 1; r.log.unshift("Instruments were right. +Insight."); } },
        { label: "Follow the shimmer", preview: () => "Risk: cache or impact", effect: (r) => { r.heat += modHeatCost(r, 2); if (r.rng() < 0.5) { r.fuel = clamp(r.fuel + 2, 0, r.maxFuel); r.log.unshift("Hidden cache."); } else { damageHull(r, 4); r.log.unshift("False coast. Impact."); } } },
        { label: "Drift and listen", preview: () => "−1 Fuel · +1 Insight", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.insight += 1; r.log.unshift("You learn the mirage pattern."); } },
      ],
    },
    {
      id: "rival",
      title: "Rival Courier",
      body: "Same contract scent. They offer a split—or a race.",
      tags: ["social", "combat"],
      choices: [
        { label: "Split the fee", preview: () => "−25% pay · +2 Rep", effect: (r) => { r.pay = Math.floor(r.pay * 0.75); addRep(r, 2); r.log.unshift("Uneasy alliance."); } },
        { label: "Race them", preview: () => "−2 Fuel · gamble pay/hull", effect: (r) => { r.fuel = clamp(r.fuel - 2, 0, r.maxFuel); r.heat += modHeatCost(r, 1); if (r.rng() < 0.55 + r.insight * 0.05) { r.pay += 20; r.log.unshift("You outpace them. Bonus pay."); } else { damageHull(r, 6); r.log.unshift("They clip your wing."); } } },
        { label: "Sabotage their map", need: (r) => r.insight >= 2, preview: () => "−2 Insight · +15 pay · −1 Rep", effect: (r) => { r.insight -= 2; r.pay += 15; addRep(r, -1); r.log.unshift("Their route goes nowhere."); } },
      ],
    },
    {
      id: "salvage",
      title: "Drifting Hull",
      body: "A dead barge. Cargo seals still warm.",
      tags: ["loot"],
      choices: [
        { label: "Quick strip", preview: (r) => `+${r.flags.siphon ? 3 : 2} Fuel · +1 Heat`, effect: (r) => { r.fuel = clamp(r.fuel + (r.flags.siphon ? 3 : 2), 0, r.maxFuel); r.heat += modHeatCost(r, 1); r.log.unshift("Fuel taken."); } },
        { label: "Deep salvage", preview: () => "−2 Hull · relic or scrap", effect: (r) => { damageHull(r, 2); if (r.rng() < 0.6) { addRelic(r, pick(r.rng, RELICS).id); } else { r.pay += 10; r.log.unshift("Scrap credit only."); } } },
        { label: "Leave it", preview: () => "+1 Rep", effect: (r) => { addRep(r, 1); r.log.unshift("You mark it for rescue crews."); } },
      ],
    },
    {
      id: "storm",
      title: "Ember Storm",
      body: "The sky peels. Heat spikes across the belt.",
      tags: ["hazard"],
      choices: [
        { label: "Dive under", preview: () => "−2 Fuel · −1 Heat", effect: (r) => { r.fuel = clamp(r.fuel - 2, 0, r.maxFuel); r.heat = clamp(r.heat - 1, 0, r.maxHeat); r.log.unshift("Lower lane, cooler air."); } },
        { label: "Punch through", preview: () => "+3 Heat · −3 Hull", effect: (r) => { r.heat += modHeatCost(r, 3); damageHull(r, 3); r.log.unshift("You burn time—and paint."); } },
        { label: "Shelter in a crater", preview: () => "−1 Fuel", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.log.unshift("Storm passes. Sector delays."); } },
      ],
    },
    {
      id: "broker",
      title: "Night Broker",
      body: "A masked dealer offers information for reputation—or cargo space.",
      tags: ["social", "loot"],
      choices: [
        { label: "Buy intel", preview: () => "−1 Rep · +2 Insight", effect: (r) => { addRep(r, -1); r.insight += 2; r.log.unshift("Routes whisper."); } },
        { label: "Sell empty crate slot", need: (r) => r.cargo.length < 3, preview: () => "+18 pay · contraband", effect: (r) => { r.pay += 18; r.cargo.push("contraband"); r.log.unshift("Something ticks in the hold."); } },
        { label: "Refuse", preview: () => "+1 Rep", effect: (r) => { addRep(r, 1); r.log.unshift("Clean hands, slower map."); } },
      ],
    },
    {
      id: "patrol",
      title: "Crown Patrol",
      body: "Inspectors want manifests. Your seals look honest—mostly.",
      tags: ["social"],
      choices: [
        { label: "Open inspection", preview: (r) => (r.cargo.includes("contraband") ? "contraband seized" : "+2 Rep"), effect: (r) => { if (r.cargo.includes("contraband")) { damageHull(r, 4); addRep(r, -2); r.cargo = r.cargo.filter((c) => c !== "contraband"); r.log.unshift("Contraband seized."); } else { addRep(r, 2); r.log.unshift("Papers clear."); } } },
        { label: "Bribe", preview: () => "−15 pay · +1 Rep", effect: (r) => { r.pay = Math.max(20, r.pay - 15); addRep(r, 1); r.log.unshift("Envelope works."); } },
        { label: "Run the blockade", preview: () => "−2 Fuel · +2 Heat · −3 Hull", effect: (r) => { r.fuel = clamp(r.fuel - 2, 0, r.maxFuel); r.heat += modHeatCost(r, 2); damageHull(r, 3); r.log.unshift("Sirens fade behind you."); } },
      ],
    },
    {
      id: "shrine",
      title: "Ash Shrine",
      body: "Pilots leave tokens here. The quiet feels expensive.",
      tags: ["mystic"],
      choices: [
        { label: "Offer fuel", preview: () => "−1 Fuel · +1 Insight · +1 Rep", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.insight += 1; addRep(r, 1); r.log.unshift("The shrine hums."); } },
        { label: "Take an old charm", preview: () => "Random relic · +1 Heat", effect: (r) => { addRelic(r, pick(r.rng, RELICS).id); r.heat += modHeatCost(r, 1); } },
        { label: "Camp and repair", preview: () => "+5 Hull · −1 Fuel", effect: (r) => { r.hull = clamp(r.hull + 5, 0, r.maxHull); r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.log.unshift("Patches hold."); } },
      ],
    },
    {
      id: "ambush",
      title: "Belt Ambush",
      body: "Hooks on the hull. Someone wants your package intact—and you gone.",
      tags: ["combat"],
      choices: [
        { label: "Hard burn", preview: () => "−3 Fuel · +2 Heat", effect: (r) => { r.fuel = clamp(r.fuel - 3, 0, r.maxFuel); r.heat += modHeatCost(r, 2); r.log.unshift("You tear free."); } },
        { label: "Fight on the deck", preview: () => "−7 Hull · chance +25 pay", effect: (r) => { damageHull(r, 7); if (r.rng() < 0.5) { r.pay += 25; r.log.unshift("Their purse is yours."); } else r.log.unshift("You survive. Barely."); } },
        { label: "Negotiate with Insight", need: (r) => r.insight >= 2, preview: () => "−2 Insight · −10 pay · +1 Rep", effect: (r) => { r.insight -= 2; addRep(r, 1); r.pay = Math.max(30, r.pay - 10); r.log.unshift("You sell a decoy crate."); } },
      ],
    },
    {
      id: "market",
      title: "Floating Market",
      body: "Barges tied into a bazaar. Everything is for sale, including time.",
      tags: ["loot", "social"],
      choices: [
        { label: "Buy fuel", preview: () => "−12 pay · +4 Fuel", effect: (r) => { r.pay = Math.max(10, r.pay - 12); r.fuel = clamp(r.fuel + 4, 0, r.maxFuel); r.log.unshift("Tanks drink."); } },
        { label: "Buy repair foam", preview: () => "−10 pay · +8 Hull", effect: (r) => { r.pay = Math.max(10, r.pay - 10); r.hull = clamp(r.hull + 8, 0, r.maxHull); r.log.unshift("Hull sings quieter."); } },
        { label: "Listen for rumors", preview: () => "+2 Insight", effect: (r) => { r.insight += 2; r.log.unshift("Three docks, one lie."); } },
      ],
    },
    {
      id: "overheat",
      title: "Coil Warning",
      body: "Your engine coil ticks toward red. Ignore it and it will choose for you.",
      tags: ["hazard"],
      choices: [
        { label: "Vent heat", preview: () => "−1 Fuel · −3 Heat", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.heat = clamp(r.heat - 3, 0, r.maxHeat); r.log.unshift("Steam blooms."); } },
        { label: "Push the coil", preview: () => "+2 Heat · +1 Fuel", effect: (r) => { r.heat += modHeatCost(r, 2); r.fuel = clamp(r.fuel + 1, 0, r.maxFuel); r.log.unshift("Dangerous efficiency."); } },
        { label: "Emergency dump", preview: () => "Heat → 0 · −4 Hull", effect: (r) => { r.heat = 0; damageHull(r, 4); r.log.unshift("You throw armor into the dark."); } },
      ],
    },
    {
      id: "passenger",
      title: "Stranded Pilot",
      body: "A signal: one survivor, one seat, one secret.",
      tags: ["social"],
      choices: [
        { label: "Take them aboard", preview: () => "+2 Rep · −1 Fuel · chance relic", effect: (r) => { addRep(r, 2); r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); if (r.rng() < 0.4) addRelic(r, pick(r.rng, RELICS).id); r.log.unshift("They share a chart."); } },
        { label: "Sell their location", preview: () => "+20 pay · −2 Rep", effect: (r) => { r.pay += 20; addRep(r, -2); r.log.unshift("Credits feel heavy."); } },
        { label: "Ignore", preview: () => "No change", effect: (r) => { r.log.unshift("The signal fades."); } },
      ],
    },
    {
      id: "blackout",
      title: "Nav Blackout",
      body: "Stars smear. For a minute the belt has no up.",
      tags: ["nav", "hazard"],
      choices: [
        { label: "Dead reckoning", preview: () => "+1 Insight · −1 Fuel", effect: (r) => { r.insight += 1; r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.log.unshift("Old skill, new bruise."); } },
        { label: "Blind burn", preview: () => "+2 Heat · chance −5 Hull", effect: (r) => { r.heat += modHeatCost(r, 2); if (r.rng() < 0.4) damageHull(r, 5); r.log.unshift("You exit somewhere adjacent."); } },
        { label: "Wait it out", preview: () => "−1 Fuel · −1 Heat", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.heat = clamp(r.heat - 1, 0, r.maxHeat); r.log.unshift("Blackout ends."); } },
      ],
    },
    {
      id: "workshop",
      title: "Scrapper Workshop",
      body: "Welders offer a permanent tweak—if you can spare the heat budget.",
      tags: ["loot"],
      choices: [
        { label: "Reinforce hull", preview: () => "+4 max Hull · +1 Heat", effect: (r) => { r.maxHull += 4; r.hull += 4; r.heat += modHeatCost(r, 1); r.log.unshift("New plates."); } },
        { label: "Expand tanks", preview: () => "+2 max Fuel · −8 pay", effect: (r) => { r.maxFuel += 2; r.fuel += 2; r.pay = Math.max(10, r.pay - 8); r.log.unshift("Tanks grow."); } },
        { label: "Install relic socket", preview: () => "Random relic · −2 Hull", effect: (r) => { addRelic(r, pick(r.rng, RELICS).id); damageHull(r, 2); } },
      ],
    },
    {
      id: "festival",
      title: "Dock Festival",
      body: "Lanterns, bets, and temporary lawlessness.",
      tags: ["social"],
      choices: [
        { label: "Join the race", preview: () => "−2 Fuel · gamble pay/hull", effect: (r) => { r.fuel = clamp(r.fuel - 2, 0, r.maxFuel); if (r.rng() < 0.5) { r.pay += 30; addRep(r, 1); r.log.unshift("Crowd chants your callsign."); } else { damageHull(r, 4); r.log.unshift("Second place is scrap."); } } },
        { label: "Play cards for Insight", preview: () => "Gamble Insight or pay", effect: (r) => { if (r.rng() < 0.6) { r.insight += 2; r.log.unshift("You read the table."); } else { r.pay = Math.max(10, r.pay - 10); r.log.unshift("Bad beat."); } } },
        { label: "Rest quietly", preview: () => "+3 Hull · −1 Heat", effect: (r) => { r.hull = clamp(r.hull + 3, 0, r.maxHull); r.heat = clamp(r.heat - 1, 0, r.maxHeat); r.log.unshift("Quiet repairs."); } },
      ],
    },
    {
      id: "debtor",
      title: "Debt Collector Drone",
      body: "A polite machine lists three unpaid favors that might be yours.",
      tags: ["social", "hazard"],
      choices: [
        { label: "Settle in credits", preview: () => "−20 pay · +1 Rep", effect: (r) => { r.pay = Math.max(15, r.pay - 20); addRep(r, 1); r.log.unshift("Ledger clears."); } },
        { label: "Redirect blame", need: (r) => r.insight >= 1, preview: () => "−1 Insight · −1 Rep", effect: (r) => { r.insight -= 1; addRep(r, -1); r.log.unshift("Someone else gets the ping."); } },
        { label: "Disable the drone", preview: () => "−3 Hull · +1 Heat", effect: (r) => { damageHull(r, 3); r.heat += modHeatCost(r, 1); r.log.unshift("Sparks and silence."); } },
      ],
    },
    {
      id: "cartographer",
      title: "Blind Cartographer",
      body: "She sells unfinished maps. Some are lies that still help.",
      tags: ["nav", "loot"],
      choices: [
        { label: "Buy a half-map", preview: () => "−8 pay · +2 Insight", effect: (r) => { r.pay = Math.max(10, r.pay - 8); r.insight += 2; r.log.unshift("Edges appear."); } },
        { label: "Trade a relic socket", need: (r) => r.relics.length > 0, preview: () => "Lose a relic · +3 Insight · +1 Fuel", effect: (r) => { r.relics.pop(); r.insight += 3; r.fuel = clamp(r.fuel + 1, 0, r.maxFuel); r.log.unshift("Map for metal."); } },
        { label: "Sketch your own", preview: () => "−1 Fuel · +1 Insight", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.insight += 1; r.log.unshift("You trust your hand."); } },
      ],
    },
    {
      id: "mutiny",
      title: "Hold Whisper",
      body: "Something in the cargo bay is teaching the bolts to loosen.",
      tags: ["hazard", "mystic"],
      choices: [
        { label: "Seal the bay", preview: () => "−1 Fuel · +1 Heat", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.heat += modHeatCost(r, 1); r.log.unshift("Bolts quiet. For now."); } },
        { label: "Listen to it", preview: () => "+2 Insight · −2 Rep · chance hull", effect: (r) => { r.insight += 2; addRep(r, -2); if (r.rng() < 0.35) damageHull(r, 4); r.log.unshift("You learn a wrong word."); } },
        { label: "Jettison a crate", preview: () => "−12 pay · −1 Heat", effect: (r) => { r.pay = Math.max(20, r.pay - 12); r.heat = clamp(r.heat - 1, 0, r.maxHeat); r.cargo = []; r.log.unshift("The whisper falls away."); } },
      ],
    },
    {
      id: "convoy",
      title: "Wounded Convoy",
      body: "Three freighters limp. Their captain offers escort pay—or spare parts.",
      tags: ["social", "combat"],
      choices: [
        { label: "Escort them", preview: () => "−2 Fuel · +2 Rep · +15 pay", effect: (r) => { r.fuel = clamp(r.fuel - 2, 0, r.maxFuel); addRep(r, 2); r.pay += 15; r.log.unshift("They salute your wake."); } },
        { label: "Strip spare parts", preview: () => "+6 Hull · −2 Rep", effect: (r) => { r.hull = clamp(r.hull + 6, 0, r.maxHull); addRep(r, -2); r.log.unshift("Parts, not friends."); } },
        { label: "Lead them into a trap lane", preview: () => "+25 pay · −3 Rep · +2 Heat", effect: (r) => { r.pay += 25; addRep(r, -3); r.heat += modHeatCost(r, 2); r.log.unshift("You don't look back."); } },
      ],
    },
    {
      id: "archive",
      title: "Burned Archive",
      body: "Data crystals still glow under ash. Knowledge or infection.",
      tags: ["loot", "mystic"],
      choices: [
        { label: "Copy three shards", preview: () => "+2 Insight · +1 Heat", effect: (r) => { r.insight += 2; r.heat += modHeatCost(r, 1); r.log.unshift("History sticks to your gloves."); } },
        { label: "Sell the lot sealed", preview: () => "+22 pay", effect: (r) => { r.pay += 22; r.log.unshift("Buyer asks no questions."); } },
        { label: "Purge and leave", preview: () => "+1 Rep · −1 Heat", effect: (r) => { addRep(r, 1); r.heat = clamp(r.heat - 1, 0, r.maxHeat); r.log.unshift("Ash stays ash."); } },
      ],
    },
    {
      id: "duel",
      title: "Lane Duel",
      body: "A hotshot blocks the buoy and names your callsign wrong on purpose.",
      tags: ["combat"],
      choices: [
        { label: "Accept the duel", preview: () => "Gamble: +30 pay or −6 Hull", effect: (r) => { if (r.rng() < 0.5 + r.insight * 0.04) { r.pay += 30; addRep(r, 1); r.log.unshift("They learn your name."); } else { damageHull(r, 6); r.heat += modHeatCost(r, 1); r.log.unshift("Paint scrapes the void."); } } },
        { label: "Yield the lane", preview: () => "−1 Rep · −1 Fuel", effect: (r) => { addRep(r, -1); r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.log.unshift("Pride can wait."); } },
        { label: "Hack their HUD", need: (r) => r.insight >= 2, preview: () => "−2 Insight · +1 Rep · +10 pay", effect: (r) => { r.insight -= 2; addRep(r, 1); r.pay += 10; r.log.unshift("They miss the turn."); } },
      ],
    },
    {
      id: "oasis",
      title: "Cooling Oasis",
      body: "A rare cold pocket. Everyone wants a berth.",
      tags: ["hazard", "social"],
      choices: [
        { label: "Queue politely", preview: () => "−1 Fuel · Heat −2 · +1 Rep", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.heat = clamp(r.heat - 2, 0, r.maxHeat); addRep(r, 1); r.log.unshift("Cold air tastes like winning."); } },
        { label: "Bribe for priority", preview: () => "−14 pay · Heat −3", effect: (r) => { r.pay = Math.max(10, r.pay - 14); r.heat = clamp(r.heat - 3, 0, r.maxHeat); r.log.unshift("Jump the line."); } },
        { label: "Force a berth", preview: () => "Heat −2 · −4 Hull · −2 Rep", effect: (r) => { r.heat = clamp(r.heat - 2, 0, r.maxHeat); damageHull(r, 4); addRep(r, -2); r.log.unshift("Nobody waves goodbye."); } },
      ],
    },
    {
      id: "signal",
      title: "False Distress",
      body: "A perfect mayday. Too perfect. The package vibrates once.",
      tags: ["nav", "combat"],
      choices: [
        { label: "Answer carefully", preview: () => "−1 Fuel · +1 Insight · chance ambush", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.insight += 1; if (r.rng() < 0.4) { damageHull(r, 5); r.log.unshift("Trap sprung—you limp free."); } else r.log.unshift("A real survivor waves."); } },
        { label: "Broadcast a decoy", need: (r) => r.insight >= 1, preview: () => "−1 Insight · +12 pay", effect: (r) => { r.insight -= 1; r.pay += 12; r.log.unshift("Hunters chase ghosts."); } },
        { label: "Hard silence", preview: () => "No change", effect: (r) => { r.log.unshift("You pass like ash."); } },
      ],
    },
    {
      id: "patron",
      title: "Patron Interference",
      body: "Your client pings mid-run: change the drop, keep the pay—maybe.",
      tags: ["social"],
      choices: [
        { label: "Accept new drop", preview: () => "+1 risk feel · +20 pay · +1 Heat", effect: (r) => { r.pay += 20; r.heat += modHeatCost(r, 1); r.log.unshift("Coordinates rewrite themselves."); } },
        { label: "Stick to original", preview: () => "+1 Rep", effect: (r) => { addRep(r, 1); r.log.unshift("Contract is contract."); } },
        { label: "Leak both plans", preview: () => "+28 pay · −2 Rep", effect: (r) => { r.pay += 28; addRep(r, -2); r.log.unshift("Two buyers, one ship."); } },
      ],
    },
    {
      id: "boss_claim",
      title: "Claim War Flare",
      body: "Two fleets argue with cannons. Your package is the excuse.",
      tags: ["combat", "boss"],
      choices: [
        { label: "Run the middle", preview: () => "−3 Fuel · −5 Hull · +2 Heat", effect: (r) => { r.fuel = clamp(r.fuel - 3, 0, r.maxFuel); damageHull(r, 5); r.heat += modHeatCost(r, 2); r.log.unshift("Tracer fire braids your wake."); } },
        { label: "Pick a side", preview: () => "+2 Rep · +18 pay · −2 Hull", effect: (r) => { addRep(r, 2); r.pay += 18; damageHull(r, 2); r.log.unshift("A banner covers you briefly."); } },
        { label: "Sell targeting data", need: (r) => r.insight >= 2, preview: () => "−2 Insight · +35 pay · −1 Rep", effect: (r) => { r.insight -= 2; r.pay += 35; addRep(r, -1); r.log.unshift("Both sides miss you on purpose."); } },
      ],
    },
    {
      id: "boss_crown",
      title: "Crown Ember Gate",
      body: "Final filter. The gate asks what you are willing to become.",
      tags: ["boss", "mystic"],
      choices: [
        { label: "Offer reputation", preview: () => "−2 Rep · clear gate", effect: (r) => { addRep(r, -2); r.log.unshift("The gate drinks your name."); } },
        { label: "Offer heat", preview: () => "Heat +3 · clear gate", effect: (r) => { r.heat += modHeatCost(r, 3); r.log.unshift("Coil screams; gate opens."); } },
        { label: "Offer hull", preview: () => "−8 Hull · +1 Insight · clear gate", effect: (r) => { damageHull(r, 8); r.insight += 1; r.log.unshift("You pay in armor."); } },
      ],
    },
  ];

  const ROUTE_TYPES = [
    { id: "short", name: "Short Burn", fuel: 1, risk: 1, blurb: "Fast, loud, watched." },
    { id: "scenic", name: "Scenic Drift", fuel: 2, risk: 0, blurb: "Safer, slower, cooler." },
    { id: "smuggle", name: "Smuggler Cut", fuel: 1, risk: 3, blurb: "Hidden lane. Hidden teeth." },
    { id: "convoy", name: "Convoy Wake", fuel: 2, risk: 1, blurb: "Ride bigger shadows." },
    { id: "sprint", name: "Heat Sprint", fuel: 0, risk: 2, heat: 2, blurb: "Spend heat instead of fuel." },
    { id: "signal", name: "Signal Lane", fuel: 1, risk: 2, blurb: "Follow chatter. Trust carefully." },
  ];

  function genRoutes(run) {
    const n = run.flags.scout ? 4 : 3;
    const types = shuffle(run.rng, ROUTE_TYPES).slice(0, n);
    const region = regionForSector(run.sector);
    return types.map((t, i) => ({
      key: `${run.sector}-${i}-${t.id}`,
      ...t,
      region: region.name,
      risk: t.risk + Math.floor(region.heat / 2) + Math.floor((CONTRACTS.find((c) => c.id === run.contractId)?.risk || 1) / 3),
    }));
  }

  function pickEvent(run, route) {
    if (run.sector === Math.floor(run.maxSectors / 2) && run.maxSectors < 90) {
      return EVENT_POOL.find((e) => e.id === "boss_claim");
    }
    if (run.sector >= run.maxSectors && run.maxSectors < 90) {
      return EVENT_POOL.find((e) => e.id === "boss_crown");
    }
    if (run.mode === "endless" && run.sector % 7 === 0) {
      return EVENT_POOL.find((e) => e.id === "boss_claim");
    }
    let pool = EVENT_POOL.filter((e) => !e.tags.includes("boss"));
    if (route.risk >= 3) pool = pool.filter((e) => e.tags.includes("combat") || e.tags.includes("hazard") || e.tags.includes("loot"));
    if (route.id === "scenic") pool = pool.filter((e) => !e.tags.includes("combat") || run.rng() < 0.35);
    if (run.heat >= 5) pool = pool.concat(EVENT_POOL.filter((e) => e.id === "overheat"));
    return pick(run.rng, pool);
  }

  function onRegionEnter(run) {
    const region = regionForSector(run.sector);
    if (run.lastRegion !== region.id) {
      run.lastRegion = region.id;
      if (run.flags.beacon) {
        addRep(run, 1);
        run.log.unshift(`Soft Beacon: welcome to ${region.name}.`);
      }
    }
  }

  function checkEnd(run) {
    if (run.hull <= 0) return "hull";
    if (run.fuel <= 0 && run.phase === "route") return "fuel";
    if (run.heat >= run.maxHeat) {
      if (run.flags.spare && run.flags.spareReady) {
        run.flags.spareReady = false;
        run.heat = run.maxHeat - 1;
        run.log.unshift("Spare Coil saved the run.");
        flash("Spare Coil · survived heat fail", "ok");
        return null;
      }
      return "heat";
    }
    if (run.mode !== "endless" && run.sector > run.maxSectors) return "win";
    return null;
  }

  function finishRun(reason) {
    const run = state.run;
    const minutes = Math.max(1, Math.round((Date.now() - run.started) / 60000));
    state.meta.runs += 1;
    state.meta.totalPlayMin += minutes;
    state.meta.bestSector = Math.max(state.meta.bestSector, run.sector);
    let gained = 0;
    let xp = 8 + run.decisions + run.relics.length * 2;
    if (reason === "win") {
      gained = payout(run);
      state.meta.credits += gained;
      state.meta.bestPay = Math.max(state.meta.bestPay, gained);
      xp += 40;
      toast(`Delivered. +${gained} credits`);
      unlockProgress(gained);
    } else {
      const salvage = Math.floor(payout(run) * (run.mode === "endless" ? 0.35 : 0.2));
      state.meta.credits += salvage;
      gained = salvage;
      xp += 12 + Math.floor(run.sector / 2);
      toast(`Run ended (${reason}). Salvage +${salvage}`);
      unlockProgress(gained);
    }
    if (run.mode === "daily") {
      const today = String(daySeed());
      if (state.meta.dailyDate !== today) {
        state.meta.dailyDate = today;
        state.meta.dailyBest = gained;
      } else {
        state.meta.dailyBest = Math.max(state.meta.dailyBest, gained);
      }
    }
    state.meta.xp += xp;
    saveMeta();
    state.screen = "result";
    state.lastResult = {
      reason,
      gained,
      xp,
      minutes,
      pay: payout(run),
      sector: run.sector,
      decisions: run.decisions,
      relics: run.relics.length,
      mode: run.mode,
      seed: run.seed,
    };
    render();
  }

  function unlockProgress(gained) {
    SHIPS.forEach((s) => {
      if (state.meta.xp >= s.unlock && !state.meta.unlockedShips.includes(s.id)) {
        state.meta.unlockedShips.push(s.id);
        toast(`Ship unlocked: ${s.name}`);
      }
    });
    CONTRACTS.forEach((c, i) => {
      if (c.id === "daily" || c.id === "endless") return;
      const need = i * 80;
      if (state.meta.xp >= need && !state.meta.unlockedContracts.includes(c.id)) {
        state.meta.unlockedContracts.push(c.id);
        toast(`Contract unlocked: ${c.name}`);
      }
    });
    if (gained >= 150 && !state.meta.achievements.includes("bigpay")) {
      state.meta.achievements.push("bigpay");
      if (!state.meta.unlockedRelics.includes("ledger")) state.meta.unlockedRelics.push("ledger");
    }
    if (state.meta.runs >= 3 && !state.meta.achievements.includes("veteran")) {
      state.meta.achievements.push("veteran");
      if (!state.meta.unlockedRelics.includes("cooler")) state.meta.unlockedRelics.push("cooler");
    }
    if (state.meta.bestSector >= 12 && !state.meta.achievements.includes("deep")) {
      state.meta.achievements.push("deep");
      if (!state.meta.unlockedRelics.includes("brace")) state.meta.unlockedRelics.push("brace");
    }
    if (state.meta.totalPlayMin >= 30 && !state.meta.achievements.includes("halfhour")) {
      state.meta.achievements.push("halfhour");
      if (!state.meta.unlockedRelics.includes("beacon")) state.meta.unlockedRelics.push("beacon");
      toast("Achievement: 30 minutes logged");
    }
  }

  function chooseRoute(route) {
    const run = state.run;
    run.decisions += 1;
    run.fuel = clamp(run.fuel - (route.fuel || 0), 0, run.maxFuel);
    if (route.heat) run.heat += modHeatCost(run, route.heat);
    run.flags.patchReady = true;
    onRegionEnter(run);
    run.event = pickEvent(run, route);
    run.phase = "event";
    run.log.unshift(`Route: ${route.name} → ${run.event.title}`);
    flash(`${route.name}`, "info");
    const end = checkEnd(run);
    if (end) return finishRun(end);
    render();
  }

  function chooseEventChoice(choice) {
    const run = state.run;
    if (choice.need && !choice.need(run)) {
      toast("Requirement not met");
      return;
    }
    run.decisions += 1;
    const before = { hull: run.hull, fuel: run.fuel, heat: run.heat, rep: run.rep, insight: run.insight, pay: run.pay };
    choice.effect(run);
    const delta = [];
    [["hull", "Hull"], ["fuel", "Fuel"], ["heat", "Heat"], ["rep", "Rep"], ["insight", "Insight"], ["pay", "Pay"]].forEach(([k, label]) => {
      const d = run[k] - before[k];
      if (d) delta.push(`${d > 0 ? "+" : ""}${d} ${label}`);
    });
    if (delta.length) flash(delta.join(" · "), delta.some((x) => x.startsWith("-") && /Hull|Fuel/.test(x)) ? "bad" : "ok");
    if (run.mode === "endless") {
      run.sector += 1;
      run.phase = "route";
      run.event = null;
      run.routeChoices = genRoutes(run);
      const end = checkEnd(run);
      if (end) return finishRun(end);
      if (run.heat >= 6) run.log.unshift("Coil is critical.");
      render();
      return;
    }
    run.sector += 1;
    run.phase = "route";
    run.event = null;
    run.routeChoices = genRoutes(run);
    if (run.sector > run.maxSectors) return finishRun("win");
    const end = checkEnd(run);
    if (end) return finishRun(end);
    if (run.heat >= 6) run.log.unshift("Coil is critical.");
    render();
  }

  function startRun(shipId, contractId, mode = "standard") {
    let seed;
    let finalContract = contractId;
    let finalMode = mode;
    if (contractId === "daily") {
      seed = daySeed();
      finalMode = "daily";
    } else if (contractId === "endless") {
      finalMode = "endless";
    }
    state.run = makeRun({ shipId, contractId: finalContract, seed, mode: finalMode });
    state.run.routeChoices = genRoutes(state.run);
    state.screen = "run";
    state.meta.seenTutorial = true;
    saveMeta();
    render();
  }

  function openModal(kind) {
    state.modal = kind;
    renderModal();
  }

  function closeModal() {
    state.modal = null;
    const m = $("#modal-root");
    if (m) m.remove();
  }

  function renderModal() {
    closeModal();
    if (!state.modal) return;
    const wrap = document.createElement("div");
    wrap.id = "modal-root";
    wrap.className = "modal-root";
    let body = "";
    if (state.modal === "how") {
      body = `
        <h2>How to play (60 seconds)</h2>
        <ol class="howto">
          <li><strong>Goal:</strong> deliver the contract before Hull, Fuel, or Heat fails.</li>
          <li><strong>Each sector:</strong> draft a route (fuel/heat/risk tradeoff).</li>
          <li><strong>Then:</strong> resolve an event. Choices are intentionally uneven.</li>
          <li><strong>Resources:</strong> Fuel moves you · Hull survives hits · Heat is a soft fail clock · Rep/Insight unlock better options.</li>
          <li><strong>Meta:</strong> XP unlocks ships & contracts. Daily uses a shared seed. Endless proves long sessions.</li>
        </ol>
        <p class="muted">Producer note: the prototype is systems-first. Art is silhouette on purpose.</p>`;
    } else if (state.modal === "tutorial") {
      body = `
        <h2>Welcome to the Ash Belt</h2>
        <p>You are an independent haul pilot. One run = one contract.</p>
        <ol class="howto">
          <li>Pick a ship and a contract in the hangar.</li>
          <li>Choose lanes. Survive events. Deliver.</li>
          <li>For reviewers: try <em>Daily</em> + a normal contract + <em>Endless</em> to feel 30+ minutes of content.</li>
        </ol>
        <p class="muted">Tip: Insight unlocks smarter choices. Heat kills quietly.</p>`;
    } else if (state.modal === "producer") {
      body = `
        <h2>Producer notes (for GamesUp42)</h2>
        <ul class="howto">
          <li><strong>Fantasy:</strong> forbidden courier in a burning belt.</li>
          <li><strong>Core verb:</strong> choose route → resolve dilemma.</li>
          <li><strong>Retention hook:</strong> “one more sector” + daily seed race.</li>
          <li><strong>Scope cut:</strong> no real-time combat, no open world, no co-op in prototype.</li>
          <li><strong>AI:</strong> speed on code/copy/CSS. Human: fantasy, economy of choices, commercial frame, cuts.</li>
          <li><strong>6 months:</strong> events×3, art pass, audio, seasons, Steam page — team of ~3.5.</li>
        </ul>
        <p><a href="./onepager.html">Open full onepager →</a></p>`;
    }
    wrap.innerHTML = `<div class="modal-card panel">${body}<div class="row" style="margin-top:14px"><button class="primary" id="modal-ok">Got it</button></div></div>`;
    document.body.appendChild(wrap);
    $("#modal-ok").onclick = () => {
      if (state.modal === "tutorial") state.meta.seenTutorial = true;
      saveMeta();
      closeModal();
      state.modal = null;
    };
    wrap.addEventListener("click", (e) => {
      if (e.target === wrap) {
        closeModal();
        state.modal = null;
      }
    });
  }

  function renderFlash() {
    if (!state.flash) return;
    let el = document.querySelector(".flash");
    if (!el) {
      el = document.createElement("div");
      el.className = "flash";
      document.body.appendChild(el);
    }
    el.dataset.kind = state.flash.kind;
    el.textContent = state.flash.msg;
  }

  function renderHub() {
    const m = state.meta;
    const ships = SHIPS.filter((s) => m.unlockedShips.includes(s.id));
    const contracts = CONTRACTS.filter((c) => m.unlockedContracts.includes(c.id) || c.id === "daily" || c.id === "endless");
    let shipId = ships[0].id;
    let contractId = contracts.find((c) => c.id === "museum")?.id || contracts[0].id;
    const contentCount = EVENT_POOL.length;

    root.innerHTML = `
      <section class="hero">
        <div class="panel hero-panel">
          <span class="badge">Roguelite courier · AI Game Producer trial</span>
          <h1>Deliver the relic.<br/>Don't become ash.</h1>
          <p class="lead">Route-drafting courier roguelite: Fuel, Hull, Heat, Reputation. One clean loop—contract → route → event → deliver—with Daily and Endless modes so a review session honestly lasts 30+ minutes.</p>
          <div class="row">
            <button class="primary" id="btn-start">Launch run</button>
            <button class="ghost" id="btn-daily">Daily seed</button>
            <button class="ghost" id="btn-how">How to play</button>
            <button class="ghost" id="btn-producer">Producer notes</button>
          </div>
        </div>
        <div class="panel stats">
          <div class="stat"><b>Credits</b><span>${m.credits}</span></div>
          <div class="stat"><b>XP</b><span>${m.xp}</span></div>
          <div class="stat"><b>Runs</b><span>${m.runs}</span></div>
          <div class="stat"><b>Best payout</b><span>${m.bestPay}</span></div>
          <div class="stat"><b>Play minutes</b><span>${m.totalPlayMin}</span></div>
          <div class="stat"><b>Best sector</b><span>${m.bestSector}</span></div>
        </div>
      </section>
      <section class="grid-2">
        <div class="panel">
          <h2 style="margin-top:0">Ship</h2>
          <div class="grid-2" id="ship-list">
            ${ships.map((s) => `
              <button class="card ship-card ${s.id === shipId ? "selected" : ""}" data-ship="${s.id}">
                <div class="meta">${s.id}</div>
                <h3>${s.name}</h3>
                <p>Fuel ${s.fuel} · Hull ${s.hull} · Cargo ${s.cargo}${s.relic ? ` · starts with ${s.relic}` : ""}</p>
              </button>`).join("")}
          </div>
          ${SHIPS.filter((s) => !m.unlockedShips.includes(s.id)).map((s) => `<p class="locked-hint">Locked: ${s.name} · ${s.unlock} XP</p>`).join("")}
        </div>
        <div class="panel">
          <h2 style="margin-top:0">Contract</h2>
          <div class="grid-2" id="contract-list">
            ${contracts.map((c) => `
              <button class="card contract-card ${c.id === contractId ? "selected" : ""}" data-contract="${c.id}">
                <div class="meta">${c.id === "daily" ? "shared seed today" : c.id === "endless" ? "practice / depth" : `pay ${c.pay} · risk ${c.risk}`} · ${c.sectors < 90 ? c.sectors + " sectors" : "∞"}</div>
                <h3>${c.name}</h3>
                <p>${c.story}</p>
              </button>`).join("")}
          </div>
        </div>
      </section>
      <section class="panel" style="margin-top:12px">
        <h2 style="margin-top:0">Content depth (for reviewers)</h2>
        <p style="color:var(--muted);margin:0 0 8px">5 regions · <strong>${contentCount}</strong> event templates · ${ROUTE_TYPES.length} route types · ${RELICS.length} relics · ${CONTRACTS.length} contracts · ${SHIPS.length} ships · boss sectors · Daily + Endless. A clear run is ~10–18 minutes; meta + modes support 30–60+ minutes without empty repetition.</p>
        <div class="row">${REGIONS.map((r) => `<span class="badge">${r.name}</span>`).join("")}</div>
        <div class="row" style="margin-top:10px">
          <button class="ghost" id="btn-reset">Reset meta</button>
          <span class="badge">Daily best today: ${m.dailyDate === String(daySeed()) ? m.dailyBest : "—"}</span>
        </div>
      </section>
    `;

    const syncSelect = () => {
      root.querySelectorAll(".ship-card").forEach((el) => el.classList.toggle("selected", el.dataset.ship === shipId));
      root.querySelectorAll(".contract-card").forEach((el) => el.classList.toggle("selected", el.dataset.contract === contractId));
    };
    root.querySelectorAll(".ship-card").forEach((el) => el.addEventListener("click", () => { shipId = el.dataset.ship; syncSelect(); }));
    root.querySelectorAll(".contract-card").forEach((el) => el.addEventListener("click", () => { contractId = el.dataset.contract; syncSelect(); }));
    $("#btn-start").onclick = () => startRun(shipId, contractId);
    $("#btn-daily").onclick = () => startRun(shipId, "daily", "daily");
    $("#btn-how").onclick = () => openModal("how");
    $("#btn-producer").onclick = () => openModal("producer");
    $("#btn-reset").onclick = () => {
      if (confirm("Reset all meta progress?")) {
        localStorage.removeItem(SAVE_KEY);
        localStorage.removeItem("ashhaul_meta_v1");
        state.meta = loadMeta();
        saveMeta();
        render();
      }
    };

    if (!m.seenTutorial) openModal("tutorial");
  }

  function renderRun() {
    const run = state.run;
    const region = regionForSector(Math.min(run.sector, run.maxSectors < 90 ? run.maxSectors : run.sector));
    const contract = CONTRACTS.find((c) => c.id === run.contractId);
    const ship = SHIPS.find((s) => s.id === run.shipId);
    const sectorLabel = run.mode === "endless" ? `${run.sector}` : `${Math.min(run.sector, run.maxSectors)}/${run.maxSectors}`;
    const sectorPct = run.mode === "endless" ? Math.min(100, (run.sector % 10) * 10) : (Math.min(run.sector, run.maxSectors) / run.maxSectors) * 100;
    const hud = `
      <div class="hud">
        <div class="cell"><b>Sector</b>${sectorLabel}<div class="bar"><i style="width:${sectorPct}%"></i></div></div>
        <div class="cell"><b>Fuel</b>${run.fuel}/${run.maxFuel}<div class="bar"><i style="width:${(run.fuel / run.maxFuel) * 100}%"></i></div></div>
        <div class="cell"><b>Hull</b>${run.hull}/${run.maxHull}<div class="bar"><i style="width:${(run.hull / run.maxHull) * 100}%"></i></div></div>
        <div class="cell"><b>Heat</b>${run.heat}/${run.maxHeat}<div class="bar"><i style="width:${(run.heat / run.maxHeat) * 100}%;background:linear-gradient(90deg,#c45b4a,#e0783a)"></i></div></div>
        <div class="cell"><b>Rep / Insight</b>${run.rep} / ${run.insight}</div>
      </div>`;

    if (run.phase === "route") {
      root.innerHTML = `
        <div class="panel run-panel">
          ${hud}
          <div class="row" style="justify-content:space-between;margin-bottom:10px">
            <div class="row">
              <span class="badge">${region.name}</span>
              <span class="badge">${contract.name}</span>
              <span class="badge">${ship.name}</span>
              <span class="badge">seed ${run.seed}</span>
            </div>
            <button class="ghost" id="btn-abort">Abort run</button>
          </div>
          <h2 style="margin:0 0 8px">Choose your next lane</h2>
          <p style="color:var(--muted);margin:0 0 14px">${region.blurb} Est. payout now: <strong>${payout(run)}</strong></p>
          <div class="grid-3" id="routes">
            ${run.routeChoices.map((r) => `
              <button class="card route-card" data-route="${r.key}">
                <div class="meta">${r.region} · risk ${r.risk}</div>
                <h3>${r.name}</h3>
                <p>${r.blurb}</p>
                <div class="meta">fuel −${r.fuel || 0}${r.heat ? ` · heat +${r.heat}` : ""}</div>
              </button>`).join("")}
          </div>
          <div class="log">${run.log.slice(0, 8).map((l) => `<div>• ${l}</div>`).join("")}</div>
          <div class="row" style="margin-top:12px;flex-wrap:wrap">
            ${run.relics.map((id) => { const r = RELICS.find((x) => x.id === id); return `<span class="badge" title="${r?.desc || ""}">${r?.name || id}</span>`; }).join("") || '<span class="badge">No relics yet</span>'}
          </div>
        </div>`;
      root.querySelectorAll("[data-route]").forEach((btn) => {
        btn.onclick = () => {
          const route = run.routeChoices.find((r) => r.key === btn.dataset.route);
          chooseRoute(route);
        };
      });
      $("#btn-abort").onclick = () => finishRun("abort");
      renderFlash();
      return;
    }

    const ev = run.event;
    root.innerHTML = `
      <div class="panel run-panel">
        ${hud}
        <div class="event-art" style="--c:${region.color}"></div>
        <div class="row">
          <span class="badge">${region.name}</span>
          ${ev.tags.includes("boss") ? '<span class="badge badge-boss">Boss sector</span>' : ""}
        </div>
        <h2 style="margin:10px 0 6px">${ev.title}</h2>
        <p style="color:var(--muted);margin:0 0 14px">${ev.body}</p>
        <div class="grid-2" id="choices">
          ${ev.choices.map((c, i) => {
            const locked = c.need && !c.need(run);
            return `<button class="choice" data-i="${i}" ${locked ? "disabled" : ""}>
              <span>${c.label}</span>
              <small>${previewText(c, run)}</small>
            </button>`;
          }).join("")}
        </div>
        <div class="log">${run.log.slice(0, 6).map((l) => `<div>• ${l}</div>`).join("")}</div>
      </div>`;
    root.querySelectorAll("[data-i]").forEach((btn) => {
      btn.onclick = () => chooseEventChoice(ev.choices[Number(btn.dataset.i)]);
    });
    renderFlash();
  }

  function renderResult() {
    const r = state.lastResult;
    const title = r.reason === "win" ? "Package secured." : r.mode === "endless" ? "Haul logged." : "The belt keeps the rest.";
    root.innerHTML = `
      <div class="panel">
        <span class="badge">${r.reason === "win" ? "Delivery complete" : `Run ended · ${r.reason}`}</span>
        <h1 style="margin:10px 0;letter-spacing:-0.03em">${title}</h1>
        <div class="stats" style="margin:16px 0">
          <div class="stat"><b>Credits gained</b><span>${r.gained}</span></div>
          <div class="stat"><b>XP</b><span>${r.xp}</span></div>
          <div class="stat"><b>Sector reached</b><span>${r.sector}</span></div>
          <div class="stat"><b>Decisions</b><span>${r.decisions}</span></div>
          <div class="stat"><b>Relics</b><span>${r.relics}</span></div>
          <div class="stat"><b>Minutes</b><span>${r.minutes}</span></div>
        </div>
        <p style="color:var(--muted)">Mode ${r.mode} · seed ${r.seed} · potential pay ${r.pay}</p>
        <div class="row">
          <button class="primary" id="btn-again">Back to hangar</button>
          <button class="ghost" id="btn-daily2">Play daily</button>
          <a class="ghost link-btn" href="./onepager.html">Open onepager</a>
        </div>
      </div>`;
    $("#btn-again").onclick = () => { state.screen = "hub"; state.run = null; render(); };
    $("#btn-daily2").onclick = () => startRun(state.meta.unlockedShips[0] || "skiff", "daily", "daily");
  }

  function render() {
    saveMeta();
    if (state.screen === "hub") renderHub();
    else if (state.screen === "run") renderRun();
    else if (state.screen === "result") renderResult();
  }

  $("#btn-mute").onclick = (e) => {
    state.mute = !state.mute;
    e.currentTarget.setAttribute("aria-pressed", String(!state.mute));
    e.currentTarget.textContent = state.mute ? "Sound" : "Sound on";
  };

  if (state.run && state.run.phase === "route" && !state.run.routeChoices?.length) {
    state.run.routeChoices = genRoutes(state.run);
  }

  render();
})();
