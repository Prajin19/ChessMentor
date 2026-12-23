package com.chessmentor.common;

import java.util.Map;

import org.springframework.http.HttpStatus;

/** An expected failure whose message is safe and useful to show to the user. */
public class ApiException extends RuntimeException {

	private final HttpStatus status;

	private final Map<String, String> fieldErrors;

	public ApiException(HttpStatus status, String message) {
		this(status, message, Map.of());
	}

	public ApiException(HttpStatus status, String message, Map<String, String> fieldErrors) {
		super(message);
		this.status = status;
		this.fieldErrors = fieldErrors;
	}

	HttpStatus status() {
		return this.status;
	}

	Map<String, String> fieldErrors() {
		return this.fieldErrors;
	}

}
