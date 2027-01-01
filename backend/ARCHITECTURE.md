# Reading the booking backend

From the backend directory, run `npm start` with MongoDB running. Open
`http://127.0.0.1:3000/api/health` (use your PORT if set). Stop with Ctrl+C.
Run `npm test` for the backend tests. Tests import the Express app directly,
so they do not need the HTTP server running.

The local .env needs MONGODB_URI for a transaction-capable MongoDB deployment
and JWT_SECRET (32 random bytes encoded as 64 hexadecimal characters).
Keep this file out of Git. Use a development database with permission to
create temporary test databases.

## Follow a booking for two tickets

1. [app.js](src/app.js) adds the /api prefix to the routers.
2. [The booking router](src/routes/booking.routes.js) matches POST /events/:id/book.
   The URL supplies the event ID. The JSON body supplies `{"tickets":2}`.
3. [Auth middleware](src/middleware/auth.js) verifies the token and checks the
   account role. The verified account supplies the user ID.
4. [The controller](src/controllers/booking.controller.js) passes the event ID,
   user ID and ticket count to createBooking. It sends the HTTP response.
5. [The service](src/services/booking.service.js) checks quantity, availability
   and start time. It groups the seat update and booking insert in a transaction.
6. [The event repository](src/repositories/event-store.js) subtracts two seats
   only if enough remain. [The booking repository](src/repositories/booking-store.js)
   saves the price and owner. If saving fails, MongoDB rolls back the subtraction.

With five seats initially available, success returns HTTP 201 and
`{"remainingSeats":3}`. Read [the integration tests](tests/booking-api.integration.ts)
to see how the API is used.

## Where to make changes

- URL or access permissions — routes and middleware.
- Request inputs or response format — controllers and validators.
- Business rules such as price calculation — services.
- MongoDB queries and persistence — repositories. A simple read can go directly
  from the controller to a repository. Transactions for cancellation and soft
  deletion live together with their database operations.
- Startup — [server.js](src/server.js) and [database.js](src/config/database.js).

In MVC terms, services and repositories share the model responsibilities.
The API returns JSON. React will handle the view.