package com.chessmentor.coach;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

import com.chessmentor.coach.CoachClient.CoachUnavailableException;
import com.chessmentor.coach.CoachClient.Ending;
import com.chessmentor.coach.CoachRequest.Ask;
import com.chessmentor.coach.CoachRequest.Exchange;
import com.chessmentor.coach.CoachRequest.Kind;
import com.chessmentor.common.ApiException;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.json.JsonMapper;

@RestController
@RequestMapping("/api/coach")
class CoachController {

	private static final Logger logger = LoggerFactory.getLogger(CoachController.class);

	private static final String UNAVAILABLE = "The coach can't answer right now. Try again in a few minutes.";

	private static final String INTERRUPTED = "The answer was interrupted. Ask again to get a full one.";

	private static final String DECLINED = "The coach couldn't answer that. Try asking in a different way.";

	private final CoachClient coach;

	private final CoachUsage usage;

	private final CoachProperties properties;

	private final JsonMapper json;

	CoachController(CoachClient coach, CoachUsage usage, CoachProperties properties, JsonMapper json) {
		this.coach = coach;
		this.usage = usage;
		this.properties = properties;
		this.json = json;
	}

	@GetMapping
	CoachStatus status(Authentication authentication) {
		return new CoachStatus(this.coach.isAvailable(), this.properties.dailyLimit(),
				this.usage.remaining(userId(authentication)));
	}

	/**
	 * Streams the answer as one JSON object per line: {"text"} for each piece, then either
	 * {"done", "cutShort"} or {"error"}. Problems before the first piece are ordinary errors
	 * instead, and don't count towards the daily limit.
	 */
	@PostMapping("/answers")
	void answer(@Valid @RequestBody CoachRequest body, Authentication authentication, HttpServletResponse response) {
		checkAsk(body.ask(), body);
		for (Exchange exchange : body.earlier()) {
			checkAsk(exchange.ask(), body);
		}
		if (!this.coach.isAvailable()) {
			throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "The coach isn't set up on this server yet.");
		}

		UUID userId = userId(authentication);
		LocalDate day = this.usage.take(userId);
		try {
			Ending ending = ask(body, response);
			if (!response.isCommitted()) {
				throw new ApiException(HttpStatus.BAD_GATEWAY, (ending == Ending.DECLINED) ? DECLINED : UNAVAILABLE);
			}
			write(response, (ending == null || ending == Ending.DECLINED) ? Map.of("error", INTERRUPTED)
					: Map.of("done", true, "cutShort", ending == Ending.CUT_SHORT));
		}
		catch (UncheckedIOException exception) {
			// The player closed the page or pressed Stop. There is nobody left to answer.
		}
		finally {
			if (!response.isCommitted()) {
				this.usage.giveBack(userId, day);
			}
		}
	}

	/** Returns null if the AI service failed. */
	private Ending ask(CoachRequest body, HttpServletResponse response) {
		try {
			return this.coach.answer(CoachPrompts.of(body), (text) -> write(response, Map.of("text", text)));
		}
		catch (CoachUnavailableException exception) {
			logger.warn("The AI service failed: {}", exception.getCause().toString());
			return null;
		}
	}

	private void write(HttpServletResponse response, Map<String, ?> message) {
		try {
			if (!response.isCommitted()) {
				response.setContentType(MediaType.APPLICATION_NDJSON_VALUE);
				response.setCharacterEncoding("UTF-8");
				response.setHeader("Cache-Control", "no-store");
				// Asks reverse proxies such as nginx to pass each piece on at once.
				response.setHeader("X-Accel-Buffering", "no");
			}
			response.getOutputStream().write(this.json.writeValueAsBytes(message));
			response.getOutputStream().write('\n');
			response.flushBuffer();
		}
		catch (IOException exception) {
			throw new UncheckedIOException(exception);
		}
	}

	private static void checkAsk(Ask ask, CoachRequest body) {
		if (ask.kind() == Kind.QUESTION && !StringUtils.hasText(ask.text())) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Write a question first.");
		}
		if (ask.kind() == Kind.EXPLAIN_MOVE && body.lastMove() == null) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "There is no move to explain yet.");
		}
	}

	private static UUID userId(Authentication authentication) {
		return UUID.fromString(authentication.getName());
	}

	record CoachStatus(boolean available, int dailyLimit, int remaining) {
	}

}
