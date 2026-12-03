import { pool } from '../../db';
import type { AuthUser } from '../../types';
import { AppError, type FieldError } from '../../utils/AppError';
import { ensureBodyObject, throwIfErrors, validatePositiveInt } from '../../utils/validation';

const BOOKING_COLUMNS =
  'id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at';

const parseCreateBookingInput = (raw: unknown) => {
  const body = ensureBodyObject(raw);
  const errors: FieldError[] = [];

  const eventId = validatePositiveInt(body.event_id, 'event_id', errors);
  const ticketsBooked = validatePositiveInt(body.tickets_booked, 'tickets_booked', errors);

  throwIfErrors(errors);

  return {
    event_id: eventId as number,
    tickets_booked: ticketsBooked as number,
  };
};

const createBookingIntoDB = async (user: AuthUser, rawPayload: unknown) => {
  const { event_id, tickets_booked } = parseCreateBookingInput(rawPayload);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const eventRes = await client.query('SELECT * FROM events WHERE id = $1 FOR UPDATE', [
      event_id,
    ]);
    const event = eventRes.rows[0];

    if (!event) {
      throw new AppError(404, 'Event not found');
    }
    if (event.organizer_id === user.id) {
      throw new AppError(403, 'Organizers cannot book tickets for their own events');
    }
    if (new Date(event.date).getTime() <= Date.now()) {
      throw new AppError(400, 'Cannot book tickets for an event that has already passed');
    }
    if (event.available_seats < tickets_booked) {
      throw new AppError(400, 'Insufficient available seats for this event');
    }

    await client.query(
      'UPDATE events SET available_seats = available_seats - $1, updated_at = NOW() WHERE id = $2',
      [tickets_booked, event.id],
    );

    const bookingRes = await client.query(
      `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price)
       SELECT e.id, $2::int, $3::int, e.price * $3::int
       FROM events e
       WHERE e.id = $1
       RETURNING ${BOOKING_COLUMNS}`,
      [event.id, user.id, tickets_booked],
    );

    await client.query('COMMIT');
    return bookingRes.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const getUserBookingsFromDB = async (user: AuthUser) => {
  const result = await pool.query(
    `SELECT b.id, b.tickets_booked, b.total_price, b.status, b.created_at,
            e.id AS event_id, e.title AS event_title, e.date AS event_date, e.location AS event_location
     FROM bookings b
     JOIN events e ON e.id = b.event_id
     WHERE b.attendee_id = $1
     ORDER BY b.created_at DESC, b.id DESC`,
    [user.id],
  );

  return result.rows.map((row) => ({
    id: row.id,
    event: {
      id: row.event_id,
      title: row.event_title,
      date: row.event_date,
      location: row.event_location,
    },
    tickets_booked: row.tickets_booked,
    total_price: row.total_price,
    status: row.status,
    created_at: row.created_at,
  }));
};

const cancelBookingInDB = async (user: AuthUser, bookingId: number) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const bookingRes = await client.query(
      `SELECT ${BOOKING_COLUMNS} FROM bookings WHERE id = $1 FOR UPDATE`,
      [bookingId],
    );
    const booking = bookingRes.rows[0];

    if (!booking) {
      throw new AppError(404, 'Booking not found');
    }
    if (booking.attendee_id !== user.id) {
      throw new AppError(403, 'You can only cancel your own bookings');
    }
    if (booking.status === 'cancelled') {
      throw new AppError(409, 'Booking is already cancelled');
    }

    const eventRes = await client.query('SELECT * FROM events WHERE id = $1 FOR UPDATE', [
      booking.event_id,
    ]);
    const event = eventRes.rows[0];
    if (!event) {
      throw new AppError(404, 'Event not found');
    }
    if (new Date(event.date).getTime() <= Date.now()) {
      throw new AppError(400, 'Cannot cancel a booking after the event has started');
    }

    const cancelledRes = await client.query(
      `UPDATE bookings SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1
       RETURNING ${BOOKING_COLUMNS}`,
      [booking.id],
    );

    await client.query(
      'UPDATE events SET available_seats = available_seats + $1, updated_at = NOW() WHERE id = $2',
      [booking.tickets_booked, event.id],
    );

    await client.query('COMMIT');
    return cancelledRes.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const bookingService = {
  createBookingIntoDB,
  getUserBookingsFromDB,
  cancelBookingInDB,
};
