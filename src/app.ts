import cors from 'cors';
import express, { type Application, type Request, type Response } from 'express';
import globalErrorHandler, { notFoundHandler } from './middleware/globalErrorHandler';
import { authRoute } from './modules/auth/auth.route';
import { bookingRoute } from './modules/booking/booking.route';
import { eventRoute } from './modules/event/event.route';

const app: Application = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/api/v1/auth', authRoute);
app.use('/api/v1/events', eventRoute);
app.use('/api/v1/bookings', bookingRoute);

app.get('/', (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: 'EventHive API is running',
    data: null,
  });
});

app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
