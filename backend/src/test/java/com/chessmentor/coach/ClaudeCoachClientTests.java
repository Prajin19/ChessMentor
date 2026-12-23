package com.chessmentor.coach;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

import com.chessmentor.coach.CoachClient.CoachUnavailableException;
import com.chessmentor.coach.CoachClient.Ending;
import com.chessmentor.coach.CoachClient.Prompt;
import com.chessmentor.coach.CoachClient.Turn;
import com.jayway.jsonpath.JsonPath;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Runs the real Anthropic SDK against a local server that replies like Claude does. */
class ClaudeCoachClientTests {

	private static final Prompt PROMPT = new Prompt("Be a coach.", List.of(new Turn("First?", "First answer.")),
			"Second?");

	private HttpServer server;

	private int status = 200;

	private String reply;

	private String received;

	private String key;

	private String beta;

	@BeforeEach
	void startServer() throws IOException {
		this.server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
		this.server.createContext("/v1/messages", (exchange) -> {
			this.received = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
			this.key = exchange.getRequestHeaders().getFirst("Authorization");
			this.beta = String.join(",", exchange.getRequestHeaders().get("anthropic-beta"));
			byte[] body = this.reply.getBytes(StandardCharsets.UTF_8);
			exchange.getResponseHeaders()
				.set("Content-Type", (this.status == 200) ? "text/event-stream" : "application/json");
			exchange.sendResponseHeaders(this.status, body.length);
			exchange.getResponseBody().write(body);
			exchange.close();
		});
		this.server.start();
	}

	@AfterEach
	void stopServer() {
		this.server.stop(0);
	}

	private CoachClient client(String key) {
		return new ClaudeCoachClient(new CoachProperties(key, "", "http://127.0.0.1:" + this.server.getAddress().getPort(),
				"claude-opus-5-6", "medium", 8000, 20, 200));
	}

	private static String event(String type, String fields) {
		return "event: %s\ndata: {\"type\": \"%s\"%s}\n\n".formatted(type, type, fields);
	}

	private static String start() {
		return event("message_start", """
				, "message": {"id": "msg_1", "type": "message", "role": "assistant", "model": "claude-opus-5-6", \
				"content": [], "stop_reason": null, "stop_sequence": null, \
				"usage": {"input_tokens": 10, "output_tokens": 1}}""")
				+ event("content_block_start", """
						, "index": 0, "content_block": {"type": "thinking", "thinking": "", "signature": ""}""")
				+ event("content_block_delta", """
						, "index": 0, "delta": {"type": "signature_delta", "signature": "abc"}""")
				+ event("content_block_stop", ", \"index\": 0")
				+ event("content_block_start", """
						, "index": 1, "content_block": {"type": "text", "text": ""}""")
				+ event("content_block_delta", """
						, "index": 1, "delta": {"type": "text_delta", "text": "The queen "}""")
				+ event("content_block_delta", """
						, "index": 1, "delta": {"type": "text_delta", "text": "is lost."}""");
	}

	private static String stop(String reason) {
		return event("content_block_stop", ", \"index\": 1") + event("message_delta", """
				, "delta": {"stop_reason": "%s", "stop_sequence": null}, "usage": {"output_tokens": 9}"""
			.formatted(reason)) + event("message_stop", "");
	}

	@Test
	void sendsTheConversationAndPassesOnOnlyTheText() {
		this.reply = start() + stop("end_turn");
		List<String> pieces = new ArrayList<>();
		assertThat(client("test-key").answer(PROMPT, pieces::add)).isEqualTo(Ending.COMPLETE);

		assertThat(pieces).containsExactly("The queen ", "is lost.");
		assertThat(this.key).isEqualTo("Bearer test-key");
		assertThat(this.beta).contains("server-side-fallback-2026-07-01");
		assertThat((String) JsonPath.read(this.received, "$.model")).isEqualTo("claude-opus-5-6");
		assertThat((String) JsonPath.read(this.received, "$.fallbacks")).isEqualTo("default");
		assertThat((String) JsonPath.read(this.received, "$.output_config.effort")).isEqualTo("medium");
		assertThat((Boolean) JsonPath.read(this.received, "$.stream")).isTrue();
		assertThat((String) JsonPath.read(this.received, "$.system")).isEqualTo("Be a coach.");
		assertThat((List<String>) JsonPath.read(this.received, "$.messages[*].role")).containsExactly("user",
				"assistant", "user");
	}

	@Test
	void reportsHowAnAnswerEnded() {
		this.reply = start() + stop("max_tokens");
		assertThat(client("test-key").answer(PROMPT, (text) -> {
		})).isEqualTo(Ending.CUT_SHORT);
		this.reply = start() + stop("refusal");
		assertThat(client("test-key").answer(PROMPT, (text) -> {
		})).isEqualTo(Ending.DECLINED);
	}

	@Test
	void turnsServiceProblemsIntoOneException() {
		this.reply = start();
		assertThatExceptionOfType(CoachUnavailableException.class).isThrownBy(() -> client("test-key").answer(PROMPT, (text) -> {
		}));
		this.status = 401;
		this.reply = """
				{"type": "error", "error": {"type": "authentication_error", "message": "invalid x-api-key"}}""";
		assertThatExceptionOfType(CoachUnavailableException.class).isThrownBy(() -> client("wrong").answer(PROMPT, (text) -> {
		}));
	}

	@Test
	void isOffWithoutCredentials() {
		assertThat(client("").isAvailable()).isFalse();
		assertThat(client("test-key").isAvailable()).isTrue();
	}

}
