import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../web/model.mjs";
test("different bounds, missing data and clipping", () => {
  assert.deepEqual(M.point(2, 3, [1, 2, 3, 4]), [0.5, 0.5]);
  assert.equal(M.point(10, 5, [0, 0, 1, 1]), null);
  assert.equal(M.db(0), "No reading");
  assert.match(M.db(255), /0.0 dB/);
});
