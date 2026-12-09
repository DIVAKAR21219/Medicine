package com.smartmed.util;

/**
 * Thrown when client input violates business or schema validation rules.
 */
public class ValidationException extends RuntimeException {
    public ValidationException(String message) {
        super(message);
    }
}
