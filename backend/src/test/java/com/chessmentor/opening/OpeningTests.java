package com.chessmentor.opening;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import com.chessmentor.IntegrationTest;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class OpeningTests extends IntegrationTest {

	private static final String SLUG = "italian-quiet";

	@Autowired
	private JdbcClient jdbc;

	@Autowired
	private OpeningLoader loader;

	private List<Map<String, Object>> lines(Cookie session) throws Exception {
		MockHttpServletRequestBuilder request = get("/api/openings");
		return JsonPath.read(this.mockMvc.perform((session != null) ? request.cookie(session) : request)
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString(), "$");
	}

	private Map<String, Object> line(Cookie session) throws Exception {
		return lines(session).stream().filter((line) -> line.get("slug").equals(SLUG)).findFirst().orElseThrow();
	}

	private String review(Cookie session, String slug, int reviews, boolean clean, int expectedStatus)
			throws Exception {
		MockHttpServletRequestBuilder request = post("/api/openings/" + slug + "/reviews").with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"reviews\": %d, \"clean\": %s}".formatted(reviews, clean));
		return this.mockMvc.perform((session != null) ? request.cookie(session) : request)
			.andExpect(status().is(expectedStatus))
			.andReturn()
			.getResponse()
			.getContentAsString();
	}

	/** Reviews the line and checks how long it takes to come back. */
	private void reviewAndExpect(Cookie session, int reviews, boolean clean, Duration wait) throws Exception {
		String due = JsonPath.read(review(session, SLUG, reviews, clean, 200), "$.dueAt");
		assertThat(OffsetDateTime.parse(due).toInstant()).isCloseTo(Instant.now().plus(wait),
				within(1, ChronoUnit.MINUTES));
	}

	private void makeDue(String email) {
		this.jdbc.sql("""
				UPDATE opening_reviews SET due_at = now() - INTERVAL '1 minute'
				WHERE user_id = (SELECT id FROM users WHERE email = ?)""").param(email).update();
	}

	@Test
	void visitorsSeeEveryLineAsNewButCannotSave() throws Exception {
		List<Map<String, Object>> lines = lines(null);
		assertThat(lines).hasSizeGreaterThan(10).allSatisfy((line) -> {
			assertThat(line).containsEntry("dueAt", null).containsEntry("due", false).containsEntry("reviews", 0);
			assertThat((String) line.get("side")).isIn("white", "black");
			assertThat((List<?>) line.get("reasons")).isNotEmpty();
		});
		review(null, SLUG, 0, true, 401);
	}

	@Test
	void successMakesTheWaitLongerAndAMistakeMakesItShort() throws Exception {
		String email = uniqueEmail();
		Cookie session = registerUser(email);
		reviewAndExpect(session, 0, true, Duration.ofHours(20));
		assertThat(line(session)).containsEntry("due", false).containsEntry("reviews", 1);

		makeDue(email);
		assertThat(line(session)).containsEntry("due", true);
		reviewAndExpect(session, 1, true, Duration.ofDays(3).minusHours(4));
		makeDue(email);
		reviewAndExpect(session, 2, false, Duration.ofMinutes(10));
		makeDue(email);
		reviewAndExpect(session, 3, true, Duration.ofHours(20));
		assertThat(line(registerUser(uniqueEmail()))).containsEntry("reviews", 0);
	}

	@Test
	void practisingEarlyOnlyCountsWhenItGoesWrong() throws Exception {
		Cookie session = registerUser(uniqueEmail());
		reviewAndExpect(session, 0, true, Duration.ofHours(20));
		reviewAndExpect(session, 1, true, Duration.ofHours(20));
		reviewAndExpect(session, 2, false, Duration.ofMinutes(10));
	}

	@Test
	void rejectsRepeatedRequestsAndUnknownLines() throws Exception {
		Cookie session = registerUser(uniqueEmail());
		review(session, SLUG, 0, true, 200);
		review(session, SLUG, 0, true, 409);
		review(session, "nonsense", 0, true, 409);
		review(session, SLUG, -1, true, 400);
	}

	@Test
	void linesThatLeftTheFileAreHidden() throws Exception {
		this.jdbc.sql("""
				INSERT INTO opening_lines (slug, eco, name, side, idea, moves, reasons, position, published)
				SELECT 'old', eco, name, side, idea, moves, reasons, 99, TRUE FROM opening_lines WHERE slug = ?
				ON CONFLICT DO NOTHING""").param(SLUG).update();
		this.loader.run(null);
		assertThat(lines(null)).noneMatch((line) -> line.get("slug").equals("old"));
	}

	@Test
	void theLongestWaitIsFourMonths() {
		assertThat(ReviewSchedule.waitAfter(7)).isEqualTo(ReviewSchedule.waitAfter(50))
			.isEqualTo(Duration.ofDays(120).minusHours(4));
	}

}
