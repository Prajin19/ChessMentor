package com.chessmentor;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import com.chessmentor.coach.FakeCoachClient;
import jakarta.servlet.http.Cookie;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/**
 * Starts the whole application against a real PostgreSQL container. Tests that extend this
 * share one running copy, which keeps the suite fast. The AI service is always replaced,
 * so tests never spend money.
 */
@Import({ TestcontainersConfiguration.class, FakeCoachClient.class })
@SpringBootTest(properties = { "chessmentor.coach.daily-limit=3", "chessmentor.coach.total-daily-limit=1000" })
@AutoConfigureMockMvc
public abstract class IntegrationTest {

	protected static final String PASSWORD = "correct horse battery";

	@Autowired
	protected MockMvc mockMvc;

	protected static String uniqueEmail() {
		return "player-" + UUID.randomUUID() + "@example.com";
	}

	/** Makes the request come from another computer. */
	protected static RequestPostProcessor from(String address) {
		return (request) -> {
			request.setRemoteAddr(address);
			return request;
		};
	}

	/** Registers a new user, each from a new address, and returns their session cookie. */
	protected Cookie registerUser(String email) throws Exception {
		return this.mockMvc
			.perform(post("/api/auth/register").with(csrf())
				.with(from(UUID.randomUUID().toString()))
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{"email": "%s", "displayName": "Test Player", "password": "%s"}
						""".formatted(email, PASSWORD)))
			.andExpect(status().isCreated())
			.andReturn()
			.getResponse()
			.getCookie("SESSION");
	}

}
