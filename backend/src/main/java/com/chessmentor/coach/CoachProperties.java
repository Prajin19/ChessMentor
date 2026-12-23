package com.chessmentor.coach;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param apiKey empty when the server should use another kind of Anthropic sign-in, or none
 * @param signIn whether another kind of sign-in is configured
 * @param baseUrl empty for Anthropic's own address
 * @param dailyLimit answers per user per day
 * @param totalDailyLimit answers per day for all users together, which caps the bill
 */
@Validated
@ConfigurationProperties("chessmentor.coach")
record CoachProperties(String apiKey, String signIn, String baseUrl, @NotBlank String model, @NotBlank String effort,
		@Min(1) long maxTokens, @Min(1) int dailyLimit, @Min(1) int totalDailyLimit) {

	/** Keeps the key out of logs. */
	@Override
	public String toString() {
		return "CoachProperties[model=" + this.model + "]";
	}

}
