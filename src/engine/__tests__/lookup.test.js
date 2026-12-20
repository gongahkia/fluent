import test from "node:test"
import assert from "node:assert/strict"
import { onlineState } from "../lookup.js"

test("online lookup asks first, then follows the learner's choice", () => {
  assert.equal(onlineState("auto", false, undefined), "ask") // no pack: online would be used, not asked yet
  assert.equal(onlineState("auto", false, true), "on")
  assert.equal(onlineState("auto", false, false), "off")
  assert.equal(onlineState("auto", true, true), "off") // a pack is installed: automatic mode stays offline
  assert.equal(onlineState("on", true, undefined), "ask")
  assert.equal(onlineState("off", false, true), "off")
})
