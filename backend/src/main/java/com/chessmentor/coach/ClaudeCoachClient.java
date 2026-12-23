package com.chessmentor.coach;

import java.time.Duration;
import java.util.Iterator;
import java.util.function.Consumer;

import com.anthropic.client.AnthropicClient;
import com.anthropic.client.okhttp.AnthropicOkHttpClient;
import com.anthropic.core.http.StreamResponse;
import com.anthropic.errors.AnthropicException;
import com.anthropic.models.beta.AnthropicBeta;
import com.anthropic.models.beta.messages.BetaOutputConfig;
import com.anthropic.models.beta.messages.BetaRawMessageStreamEvent;
import com.anthropic.models.beta.messages.BetaStopReason;
import com.anthropic.models.beta.messages.MessageCreateParams;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

/** Answers with Claude, through Anthropic's official SDK. */
@Component
class ClaudeCoachClient implements CoachClient {

	private final CoachProperties properties;

	/** Null when no credentials are configured. */
	private final AnthropicClient client;

	ClaudeCoachClient(CoachProperties properties) {
		this.properties = properties;
		boolean hasKey = StringUtils.hasText(properties.apiKey());
		if (!hasKey && !StringUtils.hasText(properties.signIn())) {
			this.client = null;
			return;
		}
		AnthropicOkHttpClient.Builder builder = AnthropicOkHttpClient.builder();
		if (hasKey) {
			// Not combined with fromEnv(), so other credentials in the environment can't interfere.
			builder.apiKey(properties.apiKey().strip());
			if (StringUtils.hasText(properties.baseUrl())) {
				builder.baseUrl(properties.baseUrl());
			}
		}
		else {
			builder.fromEnv();
		}
		this.client = builder.timeout(Duration.ofMinutes(2)).build();
	}

	@Override
	public boolean isAvailable() {
		return this.client != null;
	}

	@Override
	public Ending answer(Prompt prompt, Consumer<String> onText) {
		BetaStopReason stopReason = null;
		// Closing the stream early also stops Claude from writing, and billing for, the rest.
		try (StreamResponse<BetaRawMessageStreamEvent> stream = this.client.beta()
			.messages()
			.createStreaming(request(prompt))) {
			Iterator<BetaRawMessageStreamEvent> events = stream.stream().iterator();
			while (events.hasNext()) {
				BetaRawMessageStreamEvent event = events.next();
				event.contentBlockDelta()
					.flatMap((block) -> block.delta().text())
					.ifPresent((text) -> onText.accept(text.text()));
				stopReason = event.messageDelta().flatMap((delta) -> delta.delta().stopReason()).orElse(stopReason);
			}
		}
		catch (AnthropicException exception) {
			throw new CoachUnavailableException(exception);
		}
		if (stopReason == null) {
			throw new CoachUnavailableException(new IllegalStateException("The answer ended without a stop reason."));
		}
		if (stopReason.equals(BetaStopReason.REFUSAL)) {
			return Ending.DECLINED;
		}
		return stopReason.equals(BetaStopReason.END_TURN) ? Ending.COMPLETE : Ending.CUT_SHORT;
	}

	private MessageCreateParams request(Prompt prompt) {
		MessageCreateParams.Builder request = MessageCreateParams.builder()
			.model(this.properties.model())
			.maxTokens(this.properties.maxTokens())
			.outputConfig(
					BetaOutputConfig.builder().effort(BetaOutputConfig.Effort.of(this.properties.effort())).build())
			// If a safety filter wrongly declines a chess question, another model answers it.
			.addBeta(AnthropicBeta.SERVER_SIDE_FALLBACK_2026_07_01)
			.fallbacksDefault()
			.system(prompt.instructions());
		for (Turn turn : prompt.earlier()) {
			request.addUserMessage(turn.question()).addAssistantMessage(turn.answer());
		}
		return request.addUserMessage(prompt.question()).build();
	}

}
