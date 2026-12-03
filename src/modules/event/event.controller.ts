import type { NextFunction, Request, Response } from 'express';
import type { AuthUser } from '../../types';
import sendResponse from '../../utils/sendResponse';
import { parseId } from '../../utils/validation';
import { eventService } from './event.service';

const createEvent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const result = await eventService.createEventIntoDB(req.user as AuthUser, req.body);
    sendResponse(res, {
      statusCode: 201,
      success: true,
      message: 'Event created successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getAllEvents = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const result = await eventService.getAllEventsFromDB(req.query.search);
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: 'Events retrieved successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getEventById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const id = parseId(req.params.id);
    const result = await eventService.getEventByIdFromDB(id);
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: 'Event retrieved successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const updateEventById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const id = parseId(req.params.id);
    const result = await eventService.updateEventByIdInDB(req.user as AuthUser, id, req.body);
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: 'Event updated successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const deleteEventById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const id = parseId(req.params.id);
    await eventService.deleteEventByIdFromDB(req.user as AuthUser, id);
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: 'Event deleted successfully',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

export const eventController = {
  createEvent,
  getAllEvents,
  getEventById,
  updateEventById,
  deleteEventById,
};
