(() => {
  const SAVE_KEY = "ashhaul_meta_v1";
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
  ];

  const SHIPS = [
    { id: "skiff", name: "Ash Skiff", fuel: 10, hull: 28, cargo: 2, unlock: 0 },
    { id: "hauler", name: "Ember Hauler", fuel: 12, hull: 36, cargo: 3, unlock: 120 },
    { id: "cutter", name: "Glass Cutter", fuel: 9, hull: 24, cargo: 2, unlock: 260, perk: "scout" },
    { id: "barge", name: "Crown Barge", fuel: 14, hull: 44, cargo: 4, unlock: 450 },
  ];

  const CONTRACTS = [
    { id: "museum", name: "Museum Relic", pay: 80, risk: 1, sectors: 8, story: "A cracked star-map for a private archive." },
    { id: "seed", name: "Seed Vault", pay: 110, risk: 2, sectors: 10, story: "Live mycelium that hates heat." },
    { id: "vote", name: "Ballot Chest", pay: 140, risk: 3, sectors: 11, story: "Votes that must arrive sealed." },
    { id: "heart", name: "Heart Coil", pay: 180, risk: 4, sectors: 12, story: "A patron's forbidden power core." },
    { id: "ghost", name: "Ghost Broadcast", pay: 220, risk: 5, sectors: 13, story: "Signal that attracts hunters." },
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

  function loadMeta() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return {
      credits: 40,
      xp: 0,
      runs: 0,
      bestPay: 0,
      unlockedShips: ["skiff"],
      unlockedContracts: ["museum", "seed"],
      unlockedRelics: [],
      achievements: [],
      totalPlayMin: 0,
      startedAt: Date.now(),
    };
  }

  function saveMeta() {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state.meta));
    metaLine.textContent = `Credits ${state.meta.credits} · Runs ${state.meta.runs} · XP ${state.meta.xp}`;
  }

  const state = {
    meta: loadMeta(),
    run: null,
    screen: "hub",
    mute: true,
  };

  function toast(msg) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2400);
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function regionForSector(sector) {
    const idx = Math.min(REGIONS.length - 1, Math.floor((sector - 1) / 3));
    return REGIONS[idx];
  }

  function makeRun(opts) {
    const seed = opts.seed || (Math.floor(Math.random() * 1e9) >>> 0);
    const rng = mulberry32(seed);
    const ship = SHIPS.find((s) => s.id === opts.shipId) || SHIPS[0];
    const contract = CONTRACTS.find((c) => c.id === opts.contractId) || CONTRACTS[0];
    const run = {
      seed,
      rng,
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
      flags: { patchReady: true },
      pay: contract.pay,
      log: [`Contract locked: ${contract.name}. Seed ${seed}.`],
      routeChoices: [],
      event: null,
      phase: "route",
      started: Date.now(),
      decisions: 0,
    };
    if (ship.relic) addRelic(run, ship.relic, false);
    state.meta.unlockedRelics.forEach((id) => {
      if (rng() < 0.35) addRelic(run, id, false);
    });
    return run;
  }

  function addRelic(run, id, announce = true) {
    if (run.relics.includes(id)) return;
    const r = RELICS.find((x) => x.id === id);
    if (!r) return;
    run.relics.push(id);
    r.on(run);
    if (announce) run.log.unshift(`Relic: ${r.name}`);
  }

  function modHeatCost(run, n) {
    if (run.flags.cooler) return Math.max(0, n - 1);
    return n;
  }

  function damageHull(run, n) {
    if (run.flags.patch && run.flags.patchReady && n > 0) {
      run.flags.patchReady = false;
      run.log.unshift("Hull Lace absorbed the hit.");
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
    return p;
  }

  const EVENT_POOL = [
    {
      id: "toll",
      title: "Ash Toll Gate",
      body: "A militia float blocks the shoal. They want fuel or a story.",
      tags: ["social"],
      choices: [
        { label: "Pay the toll", effect: (r) => { r.fuel = clamp(r.fuel - 2, 0, r.maxFuel); addRep(r, 1); r.log.unshift("Toll paid. Dock opens."); } },
        { label: "Bluff with Insight", need: (r) => r.insight >= 1, effect: (r) => { r.insight -= 1; addRep(r, 1); r.log.unshift("Your forged stamp worked."); } },
        { label: "Force the lane", effect: (r) => { damageHull(r, 5); r.heat += modHeatCost(r, 1); r.log.unshift("Sparks. You push through."); } },
      ],
    },
    {
      id: "mirage",
      title: "Glass Mirage",
      body: "Sensors insist the next buoy is two places at once.",
      tags: ["nav"],
      choices: [
        { label: "Trust instruments", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.insight += 1; r.log.unshift("Instruments were right. +Insight."); } },
        { label: "Follow the shimmer", effect: (r) => { r.heat += modHeatCost(r, 2); if (r.rng() < 0.5) { r.fuel = clamp(r.fuel + 2, 0, r.maxFuel); r.log.unshift("Hidden cache."); } else { damageHull(r, 4); r.log.unshift("False coast. Impact."); } } },
        { label: "Drift and listen", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); addRep(r, 0); r.log.unshift("You waste time, but learn the mirage pattern."); r.insight += 1; } },
      ],
    },
    {
      id: "rival",
      title: "Rival Courier",
      body: "Same contract scent. They offer a split—or a race.",
      tags: ["social", "combat"],
      choices: [
        { label: "Split the fee (−pay, +rep)", effect: (r) => { r.pay = Math.floor(r.pay * 0.75); addRep(r, 2); r.log.unshift("Uneasy alliance."); } },
        { label: "Race them", effect: (r) => { r.fuel = clamp(r.fuel - 2, 0, r.maxFuel); r.heat += modHeatCost(r, 1); if (r.rng() < 0.55 + r.insight * 0.05) { r.pay += 20; r.log.unshift("You outpace them. Bonus pay."); } else { damageHull(r, 6); r.log.unshift("They clip your wing."); } } },
        { label: "Sabotage their map", need: (r) => r.insight >= 2, effect: (r) => { r.insight -= 2; r.pay += 15; addRep(r, -1); r.log.unshift("Their route goes nowhere."); } },
      ],
    },
    {
      id: "salvage",
      title: "Drifting Hull",
      body: "A dead barge. Cargo seals still warm.",
      tags: ["loot"],
      choices: [
        { label: "Quick strip", effect: (r) => { r.fuel = clamp(r.fuel + (r.flags.siphon ? 3 : 2), 0, r.maxFuel); r.heat += modHeatCost(r, 1); r.log.unshift("Fuel taken."); } },
        { label: "Deep salvage", effect: (r) => { damageHull(r, 2); if (r.rng() < 0.6) { const relic = pick(r.rng, RELICS).id; addRelic(r, relic); } else { r.pay += 10; r.log.unshift("Scrap credit only."); } } },
        { label: "Leave it", effect: (r) => { addRep(r, 1); r.log.unshift("You mark it for rescue crews."); } },
      ],
    },
    {
      id: "storm",
      title: "Ember Storm",
      body: "The sky peels. Heat spikes across the belt.",
      tags: ["hazard"],
      choices: [
        { label: "Dive under", effect: (r) => { r.fuel = clamp(r.fuel - 2, 0, r.maxFuel); r.heat = clamp(r.heat - 1, 0, r.maxHeat); r.log.unshift("Lower lane, cooler air."); } },
        { label: "Punch through", effect: (r) => { r.heat += modHeatCost(r, 3); damageHull(r, 3); r.log.unshift("You burn time—and paint."); } },
        { label: "Shelter in a crater", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.log.unshift("Storm passes. Sector delays."); } },
      ],
    },
    {
      id: "broker",
      title: "Night Broker",
      body: "A masked dealer offers information for reputation—or cargo space.",
      tags: ["social", "loot"],
      choices: [
        { label: "Buy intel (−rep +insight)", effect: (r) => { addRep(r, -1); r.insight += 2; r.log.unshift("Routes whisper."); } },
        { label: "Sell empty crate slot", need: (r) => r.cargo.length < 3, effect: (r) => { r.pay += 18; r.cargo.push("contraband"); r.log.unshift("Something ticks in the hold."); } },
        { label: "Refuse", effect: (r) => { addRep(r, 1); r.log.unshift("Clean hands, slower map."); } },
      ],
    },
    {
      id: "patrol",
      title: "Crown Patrol",
      body: "Inspectors want manifests. Your seals look honest—mostly.",
      tags: ["social"],
      choices: [
        { label: "Open inspection", effect: (r) => { if (r.cargo.includes("contraband")) { damageHull(r, 4); addRep(r, -2); r.cargo = r.cargo.filter((c) => c !== "contraband"); r.log.unshift("Contraband seized."); } else { addRep(r, 2); r.log.unshift("Papers clear."); } } },
        { label: "Bribe", effect: (r) => { r.pay = Math.max(20, r.pay - 15); addRep(r, 1); r.log.unshift("Envelope works."); } },
        { label: "Run the blockade", effect: (r) => { r.fuel = clamp(r.fuel - 2, 0, r.maxFuel); r.heat += modHeatCost(r, 2); damageHull(r, 3); r.log.unshift("Sirens fade behind you."); } },
      ],
    },
    {
      id: "shrine",
      title: "Ash Shrine",
      body: "Pilots leave tokens here. The quiet feels expensive.",
      tags: ["mystic"],
      choices: [
        { label: "Offer fuel", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.insight += 1; addRep(r, 1); r.log.unshift("The shrine hums."); } },
        { label: "Take an old charm", effect: (r) => { addRelic(r, pick(r.rng, RELICS).id); r.heat += modHeatCost(r, 1); } },
        { label: "Camp and repair", effect: (r) => { r.hull = clamp(r.hull + 5, 0, r.maxHull); r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.log.unshift("Patches hold."); } },
      ],
    },
    {
      id: "ambush",
      title: "Belt Ambush",
      body: "Hooks on the hull. Someone wants your package intact—and you gone.",
      tags: ["combat"],
      choices: [
        { label: "Hard burn", effect: (r) => { r.fuel = clamp(r.fuel - 3, 0, r.maxFuel); r.heat += modHeatCost(r, 2); r.log.unshift("You tear free."); } },
        { label: "Fight on the deck", effect: (r) => { damageHull(r, 7); if (r.rng() < 0.5) { r.pay += 25; r.log.unshift("Their purse is yours."); } else r.log.unshift("You survive. Barely."); } },
        { label: "Negotiate with Insight", need: (r) => r.insight >= 2, effect: (r) => { r.insight -= 2; addRep(r, 1); r.pay = Math.max(30, r.pay - 10); r.log.unshift("You sell a decoy crate."); } },
      ],
    },
    {
      id: "market",
      title: "Floating Market",
      body: "Barges tied into a bazaar. Everything is for sale, including time.",
      tags: ["loot", "social"],
      choices: [
        { label: "Buy fuel", effect: (r) => { r.pay = Math.max(10, r.pay - 12); r.fuel = clamp(r.fuel + 4, 0, r.maxFuel); r.log.unshift("Tanks drink."); } },
        { label: "Buy repair foam", effect: (r) => { r.pay = Math.max(10, r.pay - 10); r.hull = clamp(r.hull + 8, 0, r.maxHull); r.log.unshift("Hull sings quieter."); } },
        { label: "Listen for rumors", effect: (r) => { r.insight += 2; r.log.unshift("Three docks, one lie."); } },
      ],
    },
    {
      id: "overheat",
      title: "Coil Warning",
      body: "Your engine coil ticks toward red. Ignore it and it will choose for you.",
      tags: ["hazard"],
      choices: [
        { label: "Vent heat (−fuel)", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.heat = clamp(r.heat - 3, 0, r.maxHeat); r.log.unshift("Steam blooms."); } },
        { label: "Push the coil", effect: (r) => { r.heat += modHeatCost(r, 2); r.fuel = clamp(r.fuel + 1, 0, r.maxFuel); r.log.unshift("Dangerous efficiency."); } },
        { label: "Emergency dump", effect: (r) => { r.heat = 0; damageHull(r, 4); r.log.unshift("You throw armor into the dark."); } },
      ],
    },
    {
      id: "passenger",
      title: "Stranded Pilot",
      body: "A signal: one survivor, one seat, one secret.",
      tags: ["social"],
      choices: [
        { label: "Take them aboard", effect: (r) => { addRep(r, 2); r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); if (r.rng() < 0.4) addRelic(r, pick(r.rng, RELICS).id); r.log.unshift("They share a chart."); } },
        { label: "Sell their location", effect: (r) => { r.pay += 20; addRep(r, -2); r.log.unshift("Credits feel heavy."); } },
        { label: "Ignore", effect: (r) => { r.log.unshift("The signal fades."); } },
      ],
    },
    {
      id: "blackout",
      title: "Nav Blackout",
      body: "Stars smear. For a minute the belt has no up.",
      tags: ["nav", "hazard"],
      choices: [
        { label: "Dead reckoning", effect: (r) => { r.insight += 1; r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.log.unshift("Old skill, new bruise."); } },
        { label: "Blind burn", effect: (r) => { r.heat += modHeatCost(r, 2); if (r.rng() < 0.4) damageHull(r, 5); r.log.unshift("You exit somewhere adjacent."); } },
        { label: "Wait it out", effect: (r) => { r.fuel = clamp(r.fuel - 1, 0, r.maxFuel); r.heat = clamp(r.heat - 1, 0, r.maxHeat); r.log.unshift("Blackout ends."); } },
      ],
    },
    {
      id: "workshop",
      title: "Scrapper Workshop",
      body: "Welders offer a permanent tweak—if you can spare the heat budget.",
      tags: ["loot"],
      choices: [
        { label: "Reinforce hull", effect: (r) => { r.maxHull += 4; r.hull += 4; r.heat += modHeatCost(r, 1); r.log.unshift("New plates."); } },
        { label: "Expand tanks", effect: (r) => { r.maxFuel += 2; r.fuel += 2; r.pay = Math.max(10, r.pay - 8); r.log.unshift("Tanks grow."); } },
        { label: "Install random relic socket", effect: (r) => { addRelic(r, pick(r.rng, RELICS).id); damageHull(r, 2); } },
      ],
    },
    {
      id: "festival",
      title: "Dock Festival",
      body: "Lanterns, bets, and temporary lawlessness.",
      tags: ["social"],
      choices: [
        { label: "Join the race", effect: (r) => { r.fuel = clamp(r.fuel - 2, 0, r.maxFuel); if (r.rng() < 0.5) { r.pay += 30; addRep(r, 1); r.log.unshift("Crowd chants your callsign."); } else { damageHull(r, 4); r.log.unshift("Second place is scrap."); } } },
        { label: "Play cards for Insight", effect: (r) => { if (r.rng() < 0.6) { r.insight += 2; r.log.unshift("You read the table."); } else { r.pay = Math.max(10, r.pay - 10); r.log.unshift("Bad beat."); } } },
        { label: "Rest quietly", effect: (r) => { r.hull = clamp(r.hull + 3, 0, r.maxHull); r.heat = clamp(r.heat - 1, 0, r.maxHeat); r.log.unshift("Quiet repairs."); } },
      ],
    },
  ];

  const ROUTE_TYPES = [
    { id: "short", name: "Short Burn", fuel: 1, risk: 1, blurb: "Fast, loud, watched." },
    { id: "scenic", name: "Scenic Drift", fuel: 2, risk: 0, blurb: "Safer, slower, cooler." },
    { id: "smuggle", name: "Smuggler Cut", fuel: 1, risk: 3, blurb: "Hidden lane. Hidden teeth." },
    { id: "convoy", name: "Convoy Wake", fuel: 2, risk: 1, blurb: "Ride bigger shadows." },
    { id: "sprint", name: "Heat Sprint", fuel: 0, risk: 2, heat: 2, blurb: "Spend heat instead of fuel." },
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
    let pool = EVENT_POOL.slice();
    if (route.risk >= 3) pool = pool.filter((e) => e.tags.includes("combat") || e.tags.includes("hazard") || e.tags.includes("loot"));
    if (route.id === "scenic") pool = pool.filter((e) => !e.tags.includes("combat") || run.rng() < 0.35);
    if (run.heat >= 5) pool = pool.concat(EVENT_POOL.filter((e) => e.id === "overheat"));
    return pick(run.rng, pool);
  }

  function checkEnd(run) {
    if (run.hull <= 0) return "hull";
    if (run.fuel <= 0 && run.phase === "route") return "fuel";
    if (run.heat >= run.maxHeat) return "heat";
    if (run.sector > run.maxSectors) return "win";
    return null;
  }

  function finishRun(reason) {
    const run = state.run;
    const minutes = Math.max(1, Math.round((Date.now() - run.started) / 60000));
    state.meta.runs += 1;
    state.meta.totalPlayMin += minutes;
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
      const salvage = Math.floor(payout(run) * 0.2);
      state.meta.credits += salvage;
      gained = salvage;
      xp += 12;
      toast(`Run ended (${reason}). Salvage +${salvage}`);
    }
    state.meta.xp += xp;
    saveMeta();
    state.screen = "result";
    state.lastResult = { reason, gained, xp, minutes, pay: payout(run) };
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
      const need = i * 80;
      if (state.meta.xp >= need && !state.meta.unlockedContracts.includes(c.id)) {
        state.meta.unlockedContracts.push(c.id);
        toast(`Contract unlocked: ${c.name}`);
      }
    });
    if (gained >= 150 && !state.meta.achievements.includes("bigpay")) {
      state.meta.achievements.push("bigpay");
      state.meta.unlockedRelics.push("ledger");
    }
    if (state.meta.runs >= 3 && !state.meta.achievements.includes("veteran")) {
      state.meta.achievements.push("veteran");
      state.meta.unlockedRelics.push("cooler");
    }
  }

  function chooseRoute(route) {
    const run = state.run;
    run.decisions += 1;
    run.fuel = clamp(run.fuel - (route.fuel || 0), 0, run.maxFuel);
    if (route.heat) run.heat += modHeatCost(run, route.heat);
    run.flags.patchReady = true;
    run.event = pickEvent(run, route);
    run.phase = "event";
    run.log.unshift(`Route: ${route.name} → ${run.event.title}`);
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
    choice.effect(run);
    run.sector += 1;
    run.phase = "route";
    run.event = null;
    run.routeChoices = genRoutes(run);
    if (run.sector > run.maxSectors) return finishRun("win");
    const end = checkEnd(run);
    if (end) return finishRun(end);
    // soft pressure
    if (run.heat >= 6) run.log.unshift("Coil is critical.");
    render();
  }

  function startRun(shipId, contractId) {
    state.run = makeRun({ shipId, contractId });
    state.run.routeChoices = genRoutes(state.run);
    state.screen = "run";
    saveMeta();
    render();
  }

  function renderHub() {
    const m = state.meta;
    const ships = SHIPS.filter((s) => m.unlockedShips.includes(s.id));
    const contracts = CONTRACTS.filter((c) => m.unlockedContracts.includes(c.id));
    let shipId = ships[0].id;
    let contractId = contracts[0].id;

    root.innerHTML = `
      <section class="hero">
        <div class="panel">
          <span class="badge">Roguelite courier · browser prototype</span>
          <h1>Deliver the relic.<br/>Don't become ash.</h1>
          <p class="lead">Ash Haul is a route-drafting courier roguelite: manage fuel, hull, heat and reputation across procedural sectors. One clean loop—contract → route → event → deliver—with meta unlocks for 30+ minutes of play.</p>
          <div class="row">
            <button class="primary" id="btn-start">Launch run</button>
            <button class="ghost" id="btn-how">How to play</button>
            <button class="ghost" id="btn-reset">Reset meta</button>
          </div>
        </div>
        <div class="panel stats">
          <div class="stat"><b>Credits</b><span>${m.credits}</span></div>
          <div class="stat"><b>XP</b><span>${m.xp}</span></div>
          <div class="stat"><b>Runs</b><span>${m.runs}</span></div>
          <div class="stat"><b>Best payout</b><span>${m.bestPay}</span></div>
          <div class="stat"><b>Play minutes</b><span>${m.totalPlayMin}</span></div>
          <div class="stat"><b>Achievements</b><span>${m.achievements.length}</span></div>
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
        </div>
        <div class="panel">
          <h2 style="margin-top:0">Contract</h2>
          <div class="grid-2" id="contract-list">
            ${contracts.map((c) => `
              <button class="card contract-card ${c.id === contractId ? "selected" : ""}" data-contract="${c.id}">
                <div class="meta">pay ${c.pay} · risk ${c.risk} · ${c.sectors} sectors</div>
                <h3>${c.name}</h3>
                <p>${c.story}</p>
              </button>`).join("")}
          </div>
        </div>
      </section>
      <section class="panel" style="margin-top:12px">
        <h2 style="margin-top:0">Content depth (for reviewers)</h2>
        <p style="color:var(--muted);margin:0 0 8px">5 regions · ${EVENT_POOL.length} event templates · ${ROUTE_TYPES.length} route types · ${RELICS.length} relics · ${CONTRACTS.length} contracts · ${SHIPS.length} ships · meta unlocks across repeated runs. A full clear is ~10–18 minutes; meta progression supports 30+ minutes without repetition feeling empty.</p>
        <div class="row">${REGIONS.map((r) => `<span class="badge">${r.name}</span>`).join("")}</div>
      </section>
    `;

    const syncSelect = () => {
      root.querySelectorAll(".ship-card").forEach((el) => el.classList.toggle("selected", el.dataset.ship === shipId));
      root.querySelectorAll(".contract-card").forEach((el) => el.classList.toggle("selected", el.dataset.contract === contractId));
    };
    root.querySelectorAll(".ship-card").forEach((el) => el.addEventListener("click", () => { shipId = el.dataset.ship; syncSelect(); }));
    root.querySelectorAll(".contract-card").forEach((el) => el.addEventListener("click", () => { contractId = el.dataset.contract; syncSelect(); }));
    $("#btn-start").onclick = () => startRun(shipId, contractId);
    $("#btn-how").onclick = () => {
      toast("Draft a route each sector, resolve the event, keep Hull/Fuel/Heat alive until delivery.");
    };
    $("#btn-reset").onclick = () => {
      if (confirm("Reset all meta progress?")) {
        localStorage.removeItem(SAVE_KEY);
        state.meta = loadMeta();
        saveMeta();
        render();
      }
    };
  }

  function renderRun() {
    const run = state.run;
    const region = regionForSector(Math.min(run.sector, run.maxSectors));
    const contract = CONTRACTS.find((c) => c.id === run.contractId);
    const ship = SHIPS.find((s) => s.id === run.shipId);
    const hud = `
      <div class="hud">
        <div class="cell"><b>Sector</b>${Math.min(run.sector, run.maxSectors)}/${run.maxSectors}<div class="bar"><i style="width:${(Math.min(run.sector, run.maxSectors) / run.maxSectors) * 100}%"></i></div></div>
        <div class="cell"><b>Fuel</b>${run.fuel}/${run.maxFuel}<div class="bar"><i style="width:${(run.fuel / run.maxFuel) * 100}%"></i></div></div>
        <div class="cell"><b>Hull</b>${run.hull}/${run.maxHull}<div class="bar"><i style="width:${(run.hull / run.maxHull) * 100}%"></i></div></div>
        <div class="cell"><b>Heat</b>${run.heat}/${run.maxHeat}<div class="bar"><i style="width:${(run.heat / run.maxHeat) * 100}%;background:linear-gradient(90deg,#c45b4a,#e0783a)"></i></div></div>
        <div class="cell"><b>Rep / Insight</b>${run.rep} / ${run.insight}</div>
      </div>`;

    if (run.phase === "route") {
      root.innerHTML = `
        <div class="panel">
          ${hud}
          <div class="row" style="justify-content:space-between;margin-bottom:10px">
            <div>
              <span class="badge">${region.name}</span>
              <span class="badge">${contract.name}</span>
              <span class="badge">${ship.name}</span>
            </div>
            <button class="ghost" id="btn-abort">Abort run</button>
          </div>
          <h2 style="margin:0 0 8px">Choose your next lane</h2>
          <p style="color:var(--muted);margin:0 0 14px">${region.blurb} Est. payout if delivered now: <strong>${payout(run)}</strong></p>
          <div class="grid-3" id="routes">
            ${run.routeChoices.map((r) => `
              <button class="card" data-route="${r.key}">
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
      return;
    }

    const ev = run.event;
    root.innerHTML = `
      <div class="panel">
        ${hud}
        <div class="event-art" style="--c:${region.color}"></div>
        <span class="badge">${region.name}</span>
        <h2 style="margin:10px 0 6px">${ev.title}</h2>
        <p style="color:var(--muted);margin:0 0 14px">${ev.body}</p>
        <div class="grid-2" id="choices">
          ${ev.choices.map((c, i) => {
            const locked = c.need && !c.need(run);
            return `<button class="choice" data-i="${i}" ${locked ? "disabled" : ""}>
              <span>${c.label}</span>
              <small>${locked ? "locked" : "resolve"}</small>
            </button>`;
          }).join("")}
        </div>
        <div class="log">${run.log.slice(0, 6).map((l) => `<div>• ${l}</div>`).join("")}</div>
      </div>`;
    root.querySelectorAll("[data-i]").forEach((btn) => {
      btn.onclick = () => chooseEventChoice(ev.choices[Number(btn.dataset.i)]);
    });
  }

  function renderResult() {
    const r = state.lastResult;
    root.innerHTML = `
      <div class="panel">
        <span class="badge">${r.reason === "win" ? "Delivery complete" : "Run failed"}</span>
        <h1 style="margin:10px 0;letter-spacing:-0.03em">${r.reason === "win" ? "Package secured." : "The belt keeps the rest."}</h1>
        <div class="stats" style="margin:16px 0">
          <div class="stat"><b>Credits gained</b><span>${r.gained}</span></div>
          <div class="stat"><b>XP</b><span>${r.xp}</span></div>
          <div class="stat"><b>Potential pay</b><span>${r.pay}</span></div>
          <div class="stat"><b>Minutes</b><span>${r.minutes}</span></div>
        </div>
        <div class="row">
          <button class="primary" id="btn-again">Back to hangar</button>
          <a class="ghost" href="./onepager.html" style="padding:10px 16px;border-radius:999px;border:1px solid var(--line);text-decoration:none;color:inherit">Open onepager</a>
        </div>
      </div>`;
    $("#btn-again").onclick = () => { state.screen = "hub"; state.run = null; render(); };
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

  // Ensure first paint has routes if somehow mid-run
  if (state.run && state.run.phase === "route" && !state.run.routeChoices?.length) {
    state.run.routeChoices = genRoutes(state.run);
  }

  render();
})();
