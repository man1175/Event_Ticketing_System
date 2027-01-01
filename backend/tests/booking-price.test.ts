import { test } from "node:test";
import assert from "node:assert/strict";
import {calculateBookingPrice} from "../src/services/booking-price.js";

test("calculates total booking price for multiple tickets", () => {

        const ticketPrice: number = 50000;
        const quantity: number = 2;

        const totalPrice = calculateBookingPrice(ticketPrice, quantity);

        assert.equal(totalPrice, 100000);
});
