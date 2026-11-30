import { ArgumentsHost, Catch, type ExceptionFilter } from '@nestjs/common';
import {
  IdentityAuthError,
  type IdentityAuthFailure,
} from '../application/identity-auth.error.js';

const HTTP_STATUS_BY_FAILURE: Record<IdentityAuthFailure, number> = {
  INVALID_INPUT: 400,
  ACCOUNT_EXISTS: 409,
  UNAUTHENTICATED: 401,
};

interface HttpResponse {
  status(statusCode: number): {
    json(body: { statusCode: number; message: string }): void;
  };
}

@Catch(IdentityAuthError)
export class IdentityAuthExceptionFilter implements ExceptionFilter<IdentityAuthError> {
  catch(exception: IdentityAuthError, host: ArgumentsHost): void {
    const statusCode = HTTP_STATUS_BY_FAILURE[exception.code];
    host
      .switchToHttp()
      .getResponse<HttpResponse>()
      .status(statusCode)
      .json({ statusCode, message: exception.message });
  }
}
