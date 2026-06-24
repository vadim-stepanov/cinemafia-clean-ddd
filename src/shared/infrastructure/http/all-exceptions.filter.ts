import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Request, Response } from "express";
import { DomainError, DomainErrorKind } from "../../domain/errors";

interface ErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
}

// Domain error categories → HTTP status. The mapping lives in the interface adapter,
// not the domain (decision: the domain throws framework-free DomainError, never HTTP).
const DOMAIN_ERROR_STATUS: Record<DomainErrorKind, HttpStatus> = {
  not_found: HttpStatus.NOT_FOUND,
  forbidden: HttpStatus.FORBIDDEN,
  conflict: HttpStatus.CONFLICT,
  validation: HttpStatus.BAD_REQUEST,
  payment_required: HttpStatus.PAYMENT_REQUIRED,
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const { statusCode, error, message } = this.normalize(exception);

    if (statusCode >= 500) {
      this.logger.error(`${request.method} ${request.url}`, this.stack(exception));
    }

    const body: ErrorBody = {
      statusCode,
      error,
      message,
      path: request.url,
      timestamp: new Date().toISOString(),
    };

    response.status(statusCode).json(body);
  }

  private normalize(exception: unknown): Pick<ErrorBody, "statusCode" | "error" | "message"> {
    if (exception instanceof DomainError) {
      return {
        statusCode: DOMAIN_ERROR_STATUS[exception.kind],
        error: exception.name,
        message: exception.message,
      };
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const payload = exception.getResponse();
      if (typeof payload === "string") {
        return { statusCode, error: exception.name, message: payload };
      }
      const record = payload as Record<string, unknown>;
      return {
        statusCode,
        error: (record.error as string) ?? exception.name,
        message: (record.message as string | string[]) ?? exception.message,
      };
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: "InternalServerError",
      message: "Internal server error",
    };
  }

  private stack(exception: unknown): string | undefined {
    return exception instanceof Error ? exception.stack : String(exception);
  }
}
