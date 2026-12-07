import { classroomEvents, errorResponse, inputFrom } from '../../../classroom/server.ts';

export async function POST(request: Request) {
  try {
    return await classroomEvents(await inputFrom(request), request.signal);
  } catch (error) {
    return errorResponse(error);
  }
}
