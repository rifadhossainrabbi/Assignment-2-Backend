import { pool } from '../../db';
import type { AuthUser } from '../../types';
import { AppError, type FieldError } from '../../utils/AppError';
import {
  ensureBodyObject,
  throwIfErrors,
  validateIsoDate,
  validatePositiveInt,
  validatePrice,
  validateString,
} from '../../utils/validation';

const EVENT_COLUMNS =
  'id, title, description, category, date, location, total_seats, available_seats, price, organizer_id, created_at, updated_at';

const UPDATABLE_COLUMNS = [
  'title',
  'description',
  'category',
  'date',
  'location',
  'total_seats',
  'price',
] as const;

const parseEventInput = (raw: unknown, isPartial: boolean) => {
  const body = ensureBodyObject(raw);
  const errors: FieldError[] = [];
  const data: Record<string, unknown> = {};

  if (!isPartial || body.title !== undefined) {
    const val = validateString(body.title, 'title', errors, { min: 1, max: 255 });
    if (val !== undefined) data.title = val;
  }
  if (!isPartial || body.description !== undefined) {
    const val = validateString(body.description, 'description', errors, { min: 1, max: 10000 });
    if (val !== undefined) data.description = val;
  }
  if (!isPartial || body.category !== undefined) {
    const val = validateString(body.category, 'category', errors, { min: 1, max: 100 });
    if (val !== undefined) data.category = val;
  }
  if (!isPartial || body.date !== undefined) {
    const val = validateIsoDate(body.date, 'date', errors);
    if (val !== undefined) data.date = val;
  }
  if (!isPartial || body.location !== undefined) {
    const val = validateString(body.location, 'location', errors, { min: 1, max: 255 });
    if (val !== undefined) data.location = val;
  }
  if (!isPartial || body.total_seats !== undefined) {
    const val = validatePositiveInt(body.total_seats, 'total_seats', errors);
    if (val !== undefined) data.total_seats = val;
  }
  if (!isPartial || body.price !== undefined) {
    const val = validatePrice(body.price, 'price', errors);
    if (val !== undefined) data.price = val;
  }

  if (isPartial && errors.length === 0 && Object.keys(data).length === 0) {
    errors.push({ field: 'body', message: 'At least one updatable field is required' });
  }

  throwIfErrors(errors);
  return data;
};

const createEventIntoDB = async (user: AuthUser, rawPayload: unknown) => {
  const payload = parseEventInput(rawPayload, false);

  const result = await pool.query(
    `INSERT INTO events
       (title, description, category, date, location, total_seats, available_seats, price, organizer_id)
     VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
     RETURNING ${EVENT_COLUMNS}`,
    [
      payload.title,
      payload.description,
      payload.category,
      payload.date,
      payload.location,
      payload.total_seats,
      payload.price,
      user.id,
    ],
  );
  return result.rows[0];
};

const getAllEventsFromDB = async (rawSearch?: unknown) => {
  let search: string | undefined;
  if (rawSearch !== undefined) {
    if (typeof rawSearch !== 'string') {
      throw new AppError(400, 'Validation Error', [{ field: 'search', message: 'Must be a string' }]);
    }
    const trimmed = rawSearch.trim();
    if (trimmed.length > 255) {
      throw new AppError(400, 'Validation Error', [
        { field: 'search', message: 'Must be at most 255 characters' },
      ]);
    }
    search = trimmed || undefined;
  }

  if (search) {
    const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    const result = await pool.query(
      `SELECT ${EVENT_COLUMNS} FROM events
       WHERE title ILIKE $1 OR description ILIKE $1
       ORDER BY created_at DESC, id DESC`,
      [pattern],
    );
    return result.rows;
  }

  const result = await pool.query(
    `SELECT ${EVENT_COLUMNS} FROM events ORDER BY created_at DESC, id DESC`,
  );
  return result.rows;
};

const getEventByIdFromDB = async (id: number) => {
  const result = await pool.query(
    `SELECT e.id, e.title, e.description, e.category, e.date, e.location,
            e.total_seats, e.available_seats, e.price, e.organizer_id,
            e.created_at, e.updated_at,
            u.name AS organizer_name, u.email AS organizer_email
     FROM events e
     JOIN users u ON u.id = e.organizer_id
     WHERE e.id = $1`,
    [id],
  );

  const row = result.rows[0];
  if (!row) {
    throw new AppError(404, 'Event not found');
  }

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    date: row.date,
    location: row.location,
    total_seats: row.total_seats,
    available_seats: row.available_seats,
    price: row.price,
    organizer_id: row.organizer_id,
    organizer: {
      id: row.organizer_id,
      name: row.organizer_name,
      email: row.organizer_email,
    },
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
};

const updateEventByIdInDB = async (user: AuthUser, id: number, rawPayload: unknown) => {
  const payload = parseEventInput(rawPayload, true);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const eventRes = await client.query(
      `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const event = eventRes.rows[0];
    if (!event) {
      throw new AppError(404, 'Event not found');
    }
    if (event.organizer_id !== user.id) {
      throw new AppError(403, 'You can only update your own events');
    }

    let availableSeats: number | undefined;
    if (typeof payload.total_seats === 'number') {
      const soldRes = await client.query(
        `SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold
         FROM bookings WHERE event_id = $1 AND status = 'confirmed'`,
        [id],
      );
      const sold = soldRes.rows[0]?.sold ?? 0;
      availableSeats = payload.total_seats - sold;
      if (availableSeats < 0) {
        throw new AppError(
          400,
          `total_seats cannot be lower than the tickets already sold (${sold})`,
        );
      }
    }

    const sets: string[] = [];
    const values: unknown[] = [];

    for (const column of UPDATABLE_COLUMNS) {
      const value = payload[column];
      if (value !== undefined) {
        values.push(value);
        sets.push(`${column} = $${values.length}`);
      }
    }

    if (availableSeats !== undefined) {
      values.push(availableSeats);
      sets.push(`available_seats = $${values.length}`);
    }

    sets.push('updated_at = NOW()');
    values.push(id);

    const updatedRes = await client.query(
      `UPDATE events SET ${sets.join(', ')} WHERE id = $${values.length} RETURNING ${EVENT_COLUMNS}`,
      values,
    );

    await client.query('COMMIT');
    return updatedRes.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const deleteEventByIdFromDB = async (user: AuthUser, id: number): Promise<void> => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const eventRes = await client.query(
      `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const event = eventRes.rows[0];
    if (!event) {
      throw new AppError(404, 'Event not found');
    }
    if (event.organizer_id !== user.id) {
      throw new AppError(403, 'You can only delete your own events');
    }

    const confirmedRes = await client.query(
      `SELECT EXISTS (SELECT 1 FROM bookings WHERE event_id = $1 AND status = 'confirmed') AS exists`,
      [id],
    );
    if (confirmedRes.rows[0]?.exists) {
      throw new AppError(400, 'Cannot delete an event that has confirmed bookings');
    }

    await client.query('DELETE FROM events WHERE id = $1', [id]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const eventService = {
  createEventIntoDB,
  getAllEventsFromDB,
  getEventByIdFromDB,
  updateEventByIdInDB,
  deleteEventByIdFromDB,
};
