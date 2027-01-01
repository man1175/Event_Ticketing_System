import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidTicketQuantity, canBookTickets } from "../src/validators/ticket-quantity.js";


test("rejects zero tickets", () => {
  assert.equal(isValidTicketQuantity(0), false);
});

test("check whether a request ticket quantity is whole number or not", () => {
  assert.equal(isValidTicketQuantity(1.5), false);
});

test("accepts one ticket", () => {
  assert.equal(isValidTicketQuantity(1), true);
});

test("rejects requests that exceed available seats", () => {
  assert.equal(canBookTickets(6, 5), false);
});

test("accepts a booking request for all remaining seats",()=>{
  assert.equal(canBookTickets(10,10),true);
});
