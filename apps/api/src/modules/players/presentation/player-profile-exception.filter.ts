import { ArgumentsHost, Catch, type ExceptionFilter } from '@nestjs/common';
import { PlayerProfileNotFoundError } from '../application/player-profile.error.js';
import { PlayerProfileValidationError } from '../domain/player-profile.entity.js';

type PlayerProfileException =
  PlayerProfileNotFoundError | PlayerProfileValidationError;

interface HttpResponse {
  status(statusCode: number): {
    json(body: { statusCode: number; message: string }): void;
  };
}

@Catch(PlayerProfileNotFoundError, PlayerProfileValidationError)
export class PlayerProfileExceptionFilter implements ExceptionFilter<PlayerProfileException> {
  catch(exception: PlayerProfileException, host: ArgumentsHost): void {
    const statusCode =
      exception instanceof PlayerProfileNotFoundError ? 404 : 400;
    host
      .switchToHttp()
      .getResponse<HttpResponse>()
      .status(statusCode)
      .json({ statusCode, message: exception.message });
  }
}
