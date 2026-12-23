package com.chessmentor.game;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.chessmentor.IntegrationTest;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class GameTests extends IntegrationTest {

	private static String game(String white, String pgn) {
		return """
				{"pgn": "%s", "white": "%s", "black": null, "result": "1-0", "openingMoves": "1. e4", "moveCount": 1}
				""".formatted(pgn, white);
	}

	private String save(Cookie session, String white) throws Exception {
		String body = this.mockMvc
			.perform(post("/api/games").with(csrf())
				.cookie(session)
				.contentType(MediaType.APPLICATION_JSON)
				.content(game(white, "1. e4")))
			.andExpect(status().isCreated())
			.andReturn()
			.getResponse()
			.getContentAsString();
		return JsonPath.read(body, "$.id");
	}

	@Test
	void savesListsUpdatesAndDeletes() throws Exception {
		Cookie session = registerUser(uniqueEmail());
		String first = save(session, "Ada");
		save(session, "Grace");

		this.mockMvc
			.perform(put("/api/games/" + first).with(csrf())
				.cookie(session)
				.contentType(MediaType.APPLICATION_JSON)
				.content(game("Ada L.", "1. d4")))
			.andExpect(status().isOk());

		// The most recently changed game comes first, and the list leaves out the full text.
		this.mockMvc.perform(get("/api/games").cookie(session))
			.andExpect(jsonPath("$", hasSize(2)))
			.andExpect(jsonPath("$[0].white").value("Ada L."))
			.andExpect(jsonPath("$[0].moveCount").value(1))
			.andExpect(jsonPath("$[0].pgn").doesNotExist());
		this.mockMvc.perform(get("/api/games/" + first).cookie(session))
			.andExpect(jsonPath("$.pgn").value("1. d4"));

		this.mockMvc.perform(delete("/api/games/" + first).with(csrf()).cookie(session))
			.andExpect(status().isNoContent());
		this.mockMvc.perform(get("/api/games/" + first).cookie(session)).andExpect(status().isNotFound());
		this.mockMvc.perform(get("/api/games").cookie(session)).andExpect(jsonPath("$", hasSize(1)));
	}

	@Test
	void hidesGamesFromEveryoneElse() throws Exception {
		Cookie owner = registerUser(uniqueEmail());
		Cookie stranger = registerUser(uniqueEmail());
		String path = "/api/games/" + save(owner, "Ada");

		this.mockMvc.perform(get("/api/games").cookie(stranger)).andExpect(jsonPath("$", hasSize(0)));
		this.mockMvc.perform(get(path).cookie(stranger)).andExpect(status().isNotFound());
		this.mockMvc
			.perform(put(path).with(csrf())
				.cookie(stranger)
				.contentType(MediaType.APPLICATION_JSON)
				.content(game("Stolen", "1. d4")))
			.andExpect(status().isNotFound());
		this.mockMvc.perform(delete(path).with(csrf()).cookie(stranger)).andExpect(status().isNotFound());
		this.mockMvc.perform(get(path)).andExpect(status().isUnauthorized());

		this.mockMvc.perform(get(path).cookie(owner)).andExpect(jsonPath("$.pgn").value("1. e4"));
	}

	@Test
	void rejectsInvalidGames() throws Exception {
		Cookie session = registerUser(uniqueEmail());
		for (String body : new String[] { game("Ada", " "), game("Ada", "x".repeat(100_001)), game("A".repeat(101), "1. e4"),
				"{}", "not json" }) {
			this.mockMvc
				.perform(post("/api/games").with(csrf())
					.cookie(session)
					.contentType(MediaType.APPLICATION_JSON)
					.content(body))
				.andExpect(status().isBadRequest());
		}
		this.mockMvc.perform(get("/api/games/not-an-id").cookie(session)).andExpect(status().isBadRequest());
	}

}
