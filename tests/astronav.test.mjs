// Run: node --test
import { test } from "node:test";
import assert from "node:assert/strict";

// the module registers hooks and extends ApplicationV2 at import time: minimal stand-ins
globalThis.Hooks = { on() {}, once() {} };
globalThis.foundry = { applications: { api: { ApplicationV2: class {} } } };
const { computeRoute, astroCheck, tripCost, fmtDays, tripOfLabel } = await import("../scripts/astronav.mjs");

// three worlds on one major lane, 100 units apart, plus a far-away world off the network
const nodes = [{ name: "A", xy: [0, 0], aff: [] }, { name: "B", xy: [100, 0], aff: ["Empire"] }, { name: "C", xy: [200, 0], aff: [] }];
const edge = (to) => ({ to, du: 100, cls: "major" });
const graph = { nodes, adj: new Map([[0, [edge(1)]], [1, [edge(0), edge(2)]], [2, [edge(1)]]]) };
const A = { name: "A", xy: [0, 0], region: "Noyau", charted: 5 }, C = { name: "C", xy: [200, 0], region: "Noyau", charted: 5 };

test("route follows the lane and counts its squares", () => {
  const r = computeRoute(graph, A, C, 1, {});
  assert.deepEqual(r.segs.map((s) => s.cls), ["off", "major", "major", "off"]);   // zero-length hops on/off the lane
  assert.ok(Math.abs(r.cases.major - 200 / 99.7) < 1e-9);
  assert.equal(r.cases.off, 0);
  assert.equal(r.regions, 0);
});

test("a slower hyperdrive takes longer, hostile worlds are counted", () => {
  const fast = computeRoute(graph, A, C, 1, {}), slow = computeRoute(graph, A, C, 2, {});
  assert.equal(slow.days, fast.days * 2);
  assert.equal(computeRoute(graph, A, C, 1, { hostile: new Set(["Empire"]) }).hostile, 1);
});

test("difficulty: base, regions, worn ship, upgrades past 5", () => {
  const r = computeRoute(graph, A, C, 1, {});
  assert.equal(astroCheck(A, C, r, { usure: 0 }).diff, 1);
  assert.equal(astroCheck(A, C, r, { usure: 0 }).boost, 2);                  // all on a major lane
  assert.equal(astroCheck(A, C, { ...r, regions: 2 }, { usure: 90 }).diff, 5);   // 1 + 2 regions + 2 wear
  const hard = astroCheck({ ...A, charted: 0 }, C, { ...r, regions: 3 }, { usure: 90 });
  assert.deepEqual([hard.diff, hard.upgrades], [5, 4]);                      // 1 + 3 + 3 + 2 = 9
});

test("cost and duration text", () => {
  assert.deepEqual(tripCost({ days: 2.2, cases: { total: 3.1, off: 1 } }), { days: 3, fuel: 4, usure: 2 });
  assert.equal(fmtDays(0.5), "< 1 jour");
  assert.equal(fmtDays(3), "≈ 3 jours");
  assert.equal(fmtDays(21), "≈ 3 semaines");
});

test("only a trip roll moves the ship", () => {
  assert.deepEqual(tripOfLabel("Rolling Astrogation Tatooine→Coruscant..."), { from: "Tatooine", to: "Coruscant" });
  assert.deepEqual(tripOfLabel("Jet de Astrogation Ord Mantell→Nar Shaddaa…"), { from: "Ord Mantell", to: "Nar Shaddaa" });
  assert.equal(tripOfLabel("Rolling Astrogation..."), null);        // another Astrogation check
  assert.equal(tripOfLabel(undefined), null);
});
