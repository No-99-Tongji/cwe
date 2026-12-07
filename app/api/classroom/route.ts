import { errorResponse, inputFrom, respond } from '../../classroom/server.ts';

export async function POST(request: Request) {
  try {
    return Response.json(await respond(await inputFrom(request)), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
