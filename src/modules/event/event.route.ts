import { Router } from 'express';
import auth from '../../middleware/auth';
import { USER_ROLE } from '../../types';
import { eventController } from './event.controller';

const router = Router();

router.get('/', eventController.getAllEvents);
router.get('/:id', eventController.getEventById);

router.post('/', auth(USER_ROLE.organizer), eventController.createEvent);
router.patch('/:id', auth(USER_ROLE.organizer), eventController.updateEventById);
router.delete('/:id', auth(USER_ROLE.organizer), eventController.deleteEventById);

export const eventRoute = router;
