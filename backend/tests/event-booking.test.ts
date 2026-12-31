import { test } from "node:test";
import assert from "node:assert/strict"; 
import { canBookEvent } from "../src/event-booking.js";
import { canBookTickets } from "../src/ticket-quantity.js";



test("rejects the request after event starts", ()=>{
    const startsAt = new Date("2030-06-01T10:00:00Z");
    const now = new Date("2030-06-01T11:00:00Z");

    assert.equal(canBookEvent(2,10,startsAt,now),false);
});


test("Allow booking before event starts", ()=>{
    const now = new Date("2030-06-01T10:00:00Z");
    const startsAt = new Date("2030-06-01T11:00:00Z");

    assert.equal(canBookEvent(2,10,startsAt,now),true);
});
