package io.github.sanadhamadd.uptimemonitor.error;

import io.github.sanadhamadd.uptimemonitor.monitor.InvalidMonitorException;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorNotFoundException;
import io.github.sanadhamadd.uptimemonitor.room.InvalidRoomException;
import io.github.sanadhamadd.uptimemonitor.room.RoomNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.context.MessageSourceResolvable;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Turns exceptions into clear HTTP error responses for every controller.
 *
 * Extending Spring's ResponseEntityExceptionHandler means every error the web
 * layer raises (malformed JSON, wrong types, unsupported methods) is returned
 * in the same JSON format. This class adds the cases specific to this
 * application.
 */
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler({MonitorNotFoundException.class, RoomNotFoundException.class})
    public ProblemDetail handleNotFound(RuntimeException exception) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    /**
     * Anything else that goes wrong. The details go to the log, not to the
     * client: a stack trace would tell an outsider how the server is built.
     */
    @ExceptionHandler(Exception.class)
    public ProblemDetail handleUnexpected(Exception exception) {
        log.error("Unexpected error while handling a request", exception);
        return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR,
                "Something went wrong on the server. The error has been logged.");
    }

    /** A monitor or a room refused its values, for example a URL that cannot be called. */
    @ExceptionHandler({InvalidMonitorException.class, InvalidRoomException.class})
    public ProblemDetail handleInvalidValues(IllegalArgumentException exception) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, exception.getMessage());
    }

    /** Adds the reason for each invalid field to the standard 400 response. */
    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException exception, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {

        Map<String, String> errors = new LinkedHashMap<>();
        for (FieldError fieldError : exception.getBindingResult().getFieldErrors()) {
            errors.put(fieldError.getField(), fieldError.getDefaultMessage());
        }
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, "The request body is not valid");
        problem.setProperty("errors", errors);
        return handleExceptionInternal(exception, problem, headers, status, request);
    }

    /** Adds the reason for each invalid parameter, such as ?limit=0, to the standard 400 response. */
    @Override
    protected ResponseEntity<Object> handleHandlerMethodValidationException(
            HandlerMethodValidationException exception, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {

        Map<String, String> errors = new LinkedHashMap<>();
        exception.getParameterValidationResults().forEach(result -> {
            String name = result.getMethodParameter().getParameterName();
            for (MessageSourceResolvable error : result.getResolvableErrors()) {
                errors.put(name, error.getDefaultMessage());
            }
        });
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, "The request parameters are not valid");
        problem.setProperty("errors", errors);
        return handleExceptionInternal(exception, problem, headers, status, request);
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
