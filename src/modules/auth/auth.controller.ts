import type { NextFunction, Request, Response } from 'express';
import sendResponse from '../../utils/sendResponse';
import { authService } from './auth.service';

const signupUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const result = await authService.signupIntoDB(req.body);
    sendResponse(res, {
      statusCode: 201,
      success: true,
      message: 'User registered successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const loginUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const result = await authService.loginUserIntoDB(req.body);
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: 'Login successful',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const authController = {
  signupUser,
  loginUser,
};
