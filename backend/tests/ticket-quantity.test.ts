import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidTicketQuantity } from "../src/ticket-quantity.js";


test("rejects zero tickets", () => {
  assert.equal(isValidTicketQuantity(0), false);
});