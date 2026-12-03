import type { NextFunction, Request, Response } from 'express';
import type { AuthUser } from '../../types';
import sendResponse from '../../utils/sendResponse';
import { parseId } from '../../utils/validation';
import { bookingService } from './booking.service';

const createBooking = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const result = await bookingService.createBookingIntoDB(req.user as AuthUser, req.body);
    sendResponse(res, {
      statusCode: 201,
      success: true,
      message: 'Tickets booked successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getUserBookings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const result = await bookingService.getUserBookingsFromDB(req.user as AuthUser);
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: 'Bookings retrieved successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const cancelBooking = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const bookingId = parseId(req.params.id);
    const result = await bookingService.cancelBookingInDB(req.user as AuthUser, bookingId);
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: 'Booking cancelled successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const bookingController = {
  createBooking,
  getUserBookings,
  cancelBooking,
};
