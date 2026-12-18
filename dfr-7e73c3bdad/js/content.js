// Tour stops: captions written from the DFR technical spec (design values, not field results).
export const STOPS = [
 {
  "id": "surface",
  "set": "section",
  "name": "Surface",
  "depth": "0 m",
  "caption": "A small pad, three wellheads and a modest plant. Everything DFR does happens about 600 m below this gravel."
 },
 {
  "id": "wellhead",
  "set": "section",
  "name": "Wellhead",
  "depth": "0–40 m",
  "caption": "Each well is a set of steel pipes, one inside the next, cemented into the rock."
 },
 {
  "id": "shallow",
  "set": "section",
  "name": "Groundwater",
  "depth": "~150 m",
  "caption": "The surface casing is designed to seal off shallow groundwater before the hole reaches anything that matters below."
 },
 {
  "id": "gneiss",
  "set": "section",
  "name": "Hard rock",
  "depth": "~230 m",
  "caption": "Below the weathered zone is hard crystalline gneiss. Water barely moves through it, except along cracks and veins."
 },
 {
  "id": "build",
  "set": "section",
  "name": "The curve",
  "depth": "300–600 m",
  "caption": "Around 300 m down, each well starts to curve, turning a few degrees every 30 m until it runs flat."
 },
 {
  "id": "stack",
  "set": "section",
  "name": "Three wells",
  "depth": "503 / 600 / 697 m",
  "caption": "Three horizontal wells, stacked about 97 m apart. The middle one injects; the ones above and below produce."
 },
 {
  "id": "veins",
  "set": "section",
  "name": "The veins",
  "depth": "~600 m",
  "caption": "The uranium is not spread through the rock. It sits in thin, steep veins and the altered rock beside them."
 },
 {
  "id": "steer",
  "set": "downhole",
  "name": "Steering",
  "depth": "~600 m",
  "caption": "While drilling, a gamma sensor just behind the bit reads each vein the well crosses."
 },
 {
  "id": "gamma-pick",
  "set": "downhole",
  "name": "Gamma pick",
  "depth": "~600 m",
  "caption": "A logging tool reads the gamma signature of uranium and images the vein plane. Only veins that pass get a stage."
 },
 {
  "id": "slip-window",
  "set": "downhole",
  "name": "Slip window",
  "depth": "~600 m",
  "caption": "Not every vein can slip. Its angle to the stress decides, and so does the cement in it."
 },
 {
  "id": "packers",
  "set": "downhole",
  "name": "Packers",
  "depth": "~600 m",
  "caption": "Packers seal the well on both sides of the chosen vein, so whatever is pumped goes into that vein alone."
 },
 {
  "id": "acid",
  "set": "downhole",
  "name": "Acid etch",
  "depth": "~600 m",
  "caption": "A pressure pulse, then dilute hydrochloric acid. The acid eats the carbonate cement in the vein and leaves the granite-like wall alone."
 },
 {
  "id": "pressure",
  "set": "downhole",
  "name": "Pressure",
  "depth": "~600 m",
  "caption": "Water goes in, step by step, held about 1 MPa below the pressure that would crack new rock."
 },
 {
  "id": "hydroshear",
  "set": "downhole",
  "name": "Hydroshear",
  "depth": "~600 m",
  "caption": "The vein slips on its own plane and props itself open a few tenths of a millimetre. The vein becomes the pipe."
 },
 {
  "id": "vein-wall",
  "set": "micro",
  "name": "Vein wall",
  "depth": "~600 m · 1 mm field",
  "caption": "Up close, the vein wall: black grains of pitchblende, uranium oxide locked in its reduced, insoluble form, U(IV)."
 },
 {
  "id": "oxidant",
  "set": "micro",
  "name": "Oxidant",
  "depth": "~600 m · 1 mm field",
  "caption": "Dissolved oxygen turns U(IV) into U(VI). Bicarbonate holds it in the water as uranyl carbonate."
 },
 {
  "id": "radon",
  "set": "micro",
  "name": "Radon",
  "depth": "~600 m · 1 mm field",
  "caption": "Ore wall gives off radon. Measured in the returning water, it is designed to tell us how much ore the fluid touched."
 },
 {
  "id": "flow",
  "set": "section",
  "name": "Flow",
  "depth": "~600 m",
  "caption": "Fluid travels inside the vein, up and down, to the producing wells about 100 m away."
 },
 {
  "id": "lift",
  "set": "section",
  "name": "Lift",
  "depth": "700 → 0 m",
  "caption": "The producers are designed to pull out slightly more water than goes in, so flow always runs toward the wells."
 },
 {
  "id": "ion-exchange",
  "set": "plant",
  "name": "Ion exchange",
  "depth": "surface",
  "caption": "At the surface, resin beads catch the uranium. The cleaned water is re-oxygenated and sent back down."
 },
 {
  "id": "drum",
  "set": "plant",
  "name": "Yellowcake",
  "depth": "surface",
  "caption": "Washed off the resin, the uranium settles out as yellowcake, U3O8, weighed in kilograms."
 },
 {
  "id": "system",
  "set": "section",
  "name": "The system",
  "depth": "0–900 m",
  "caption": "The whole system: one pad, three wells, and veins reopened one at a time, each turned into a flow path."
 },
 {
  "id": "status",
  "set": "plant",
  "name": "Where we are",
  "depth": "the lab",
  "caption": "Every step above is a design. Next we test it on real vein core in a bench rig, then in the field."
 }
];
