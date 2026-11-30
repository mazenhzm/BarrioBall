import { ArgumentsHost, Catch, type ExceptionFilter } from '@nestjs/common';
import {
  FieldManagementError,
  type FieldFailure,
} from '../application/field.error.js';

const HTTP_STATUS_BY_FAILURE: Record<FieldFailure, number> = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  FORBIDDEN: 403,
  CONFLICT: 409,
};

interface HttpResponse {
  status(statusCode: number): {
    json(body: { statusCode: number; message: string }): void;
  };
}

@Catch(FieldManagementError)
export class FieldManagementExceptionFilter implements ExceptionFilter<FieldManagementError> {
  catch(exception: FieldManagementError, host: ArgumentsHost): void {
    const statusCode = HTTP_STATUS_BY_FAILURE[exception.code];
    host
      .switchToHttp()
      .getResponse<HttpResponse>()
      .status(statusCode)
      .json({ statusCode, message: exception.message });
  }
}
