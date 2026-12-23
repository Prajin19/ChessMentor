package com.chessmentor.puzzle;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;

import com.chessmentor.IntegrationTest;
import com.jayway.jsonpath.DocumentContext;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;

class PuzzleTests extends IntegrationTest {

	@Autowired
	private JdbcClient jdbc;

	private String email;

	private Cookie session;

	@BeforeEach
	void logIn() throws Exception {
		this.email = uniqueEmail();
		this.session = registerUser(this.email);
	}

	private DocumentContext send(String path, String body, int expectedStatus) throws Exception {
		String response = this.mockMvc
			.perform(post("/api/puzzles" + path).with(csrf())
				.cookie(this.session)
				.contentType(MediaType.APPLICATION_JSON)
				.content(body))
			.andExpect(status().is(expectedStatus))
			.andReturn()
			.getResponse()
			.getContentAsString();
		return JsonPath.parse(response);
	}

	private DocumentContext next() throws Exception {
		return send("/next", "{}", 200);
	}

	private DocumentContext move(String id, int ply, String move) throws Exception {
		return send("/" + id + "/moves", "{\"ply\": %d, \"move\": \"%s\"}".formatted(ply, move), 200);
	}

	private List<String> solution(String id) {
		return List.of(this.jdbc.sql("SELECT moves FROM puzzles WHERE id = ?").param(id).query(String.class).single()
			.split(" "));
	}

	/** Gives the user one particular puzzle. */
	private void assign(String puzzleId) {
		this.jdbc.sql("""
				INSERT INTO puzzle_attempts (user_id, puzzle_id, started_at)
				SELECT id, ?, now() FROM users WHERE email = ?""").params(puzzleId, this.email).update();
	}

	/** Plays the whole solution and returns the last response. */
	private DocumentContext solve(String id) throws Exception {
		List<String> moves = solution(id);
		DocumentContext response = null;
		for (int ply = 1; ply < moves.size(); ply += 2) {
			response = move(id, ply, moves.get(ply));
			assertThat((Boolean) response.read("$.correct")).isTrue();
			if (ply + 1 < moves.size()) {
				assertThat((String) response.read("$.reply")).isEqualTo(moves.get(ply + 1));
			}
		}
		return response;
	}

	@Test
	void loadsAllPuzzles() {
		assertThat(this.jdbc.sql("SELECT count(*) FROM puzzles").query(Integer.class).single()).isGreaterThan(19_000);
		// Every solution ends with the user's move, and every practice theme has enough puzzles.
		assertThat(this.jdbc.sql("SELECT count(*) FROM puzzles WHERE array_length(string_to_array(moves, ' '), 1) % 2 = 1")
			.query(Integer.class)
			.single()).isZero();
		for (PuzzleTheme theme : PuzzleTheme.PRACTICE) {
			assertThat(this.jdbc.sql("SELECT count(*) FROM puzzles WHERE ? = ANY (themes)")
				.param(theme.key())
				.query(Integer.class)
				.single()).as(theme.key()).isGreaterThan(300);
		}
	}

	@Test
	void solvingAloneRaisesTheRatingAndMovesOn() throws Exception {
		DocumentContext puzzle = next();
		String id = puzzle.read("$.id");
		assertThat((Integer) puzzle.read("$.userRating")).isEqualTo(1000);
		// Only the opponent's first move is given away, and the puzzle suits the user.
		assertThat((List<String>) puzzle.read("$.moves")).containsExactly(solution(id).getFirst());
		assertThat((String) next().read("$.id")).isEqualTo(id);

		DocumentContext last = solve(id);
		assertThat((String) last.read("$.outcome.result")).isEqualTo("SOLVED");
		assertThat((Integer) last.read("$.outcome.puzzleRating")).isBetween(925, 1075);
		assertThat((Integer) last.read("$.outcome.ratingChange")).isBetween(35, 65);

		DocumentContext following = next();
		assertThat((String) following.read("$.id")).isNotEqualTo(id);
		assertThat((Integer) following.read("$.userRating")).isEqualTo(last.read("$.outcome.userRating"));
		assertThat((Integer) following.read("$.finished")).isEqualTo(1);
	}

	@Test
	void aWrongMoveCanBeRetriedButCountsAsMissed() throws Exception {
		String id = next().read("$.id");
		DocumentContext wrong = move(id, 1, solution(id).get(1).equals("a1a8") ? "a1a7" : "a1a8");
		assertThat((Boolean) wrong.read("$.correct")).isFalse();
		assertThat((Map<String, Object>) wrong.json()).containsEntry("reply", null).containsEntry("outcome", null);
		assertThat((Boolean) next().read("$.mistake")).isTrue();

		DocumentContext last = solve(id);
		assertThat((String) last.read("$.outcome.result")).isEqualTo("MISSED");
		assertThat((Integer) last.read("$.outcome.ratingChange")).isNegative();
	}

	@Test
	void hintsGoFromIdeaToPieceToMove() throws Exception {
		assign("00008");
		DocumentContext first = send("/00008/hint", "", 200);
		assertThat((Map<String, Object>) first.json())
			.containsEntry("idea", "One of the opponent's pieces isn't properly protected.")
			.containsEntry("square", null)
			.containsEntry("move", null);
		assertThat((Map<String, Object>) send("/00008/hint", "", 200).json()).containsEntry("square", "e6")
			.containsEntry("move", null);
		assertThat((String) send("/00008/hint", "", 200).read("$.move")).isEqualTo("e6e7");
		assertThat((Integer) next().read("$.hint.stage")).isEqualTo(3);

		// The next move starts without hints.
		move("00008", 1, "e6e7");
		assertThat((Object) next().read("$.hint")).isNull();
		move("00008", 3, "b3c1");
		assertThat((String) move("00008", 5, "h6c1").read("$.outcome.result")).isEqualTo("HELPED");
	}

	@Test
	void givingUpShowsTheRestOfTheSolution() throws Exception {
		assign("00008");
		move("00008", 1, "e6e7");
		DocumentContext outcome = send("/00008/solution", "", 200);
		assertThat((String) outcome.read("$.result")).isEqualTo("MISSED");
		assertThat((List<String>) outcome.read("$.solution")).containsExactly("b3c1", "b1c1", "h6c1");
		assertThat((List<String>) outcome.read("$.themes")).containsExactly("Hanging piece");
	}

	@Test
	void acceptsEveryCheckmate() throws Exception {
		Map<String, Object> puzzle = this.jdbc
			.sql("SELECT id, moves, other_mates FROM puzzles WHERE other_mates <> '' AND rating < 800 AND 'mateIn1' = ANY (themes) LIMIT 1")
			.query()
			.singleRow();
		assign((String) puzzle.get("id"));
		String other = ((String) puzzle.get("other_mates")).split(" ")[0];
		assertThat(other).isNotIn(solution((String) puzzle.get("id")));
		assertThat((String) move((String) puzzle.get("id"), 1, other).read("$.outcome.result")).isEqualTo("SOLVED");
	}

	@Test
	void changingTheThemeReplacesOnlyAnUntouchedPuzzle() throws Exception {
		assign("00008");
		String fork = send("/next", "{\"theme\": \"fork\"}", 200).read("$.id");
		assertThat(this.jdbc.sql("SELECT 'fork' = ANY (themes) FROM puzzles WHERE id = ?")
			.param(fork)
			.query(Boolean.class)
			.single()).isTrue();
		send("/" + fork + "/hint", "", 200);
		String after = send("/next", "{\"theme\": \"mateIn3\"}", 200).read("$.id");
		assertThat(after).isEqualTo(fork);
		send("/next", "{\"theme\": \"nonsense\"}", 400);
	}

	@Test
	void rejectsRepeatedRequestsAndOtherPeoplesPuzzles() throws Exception {
		assign("00008");
		move("00008", 1, "e6e7");
		send("/00008/moves", "{\"ply\": 1, \"move\": \"e6e7\"}", 409);
		send("/00008/moves", "{\"ply\": 3, \"move\": \"drop table\"}", 400);
		this.session = registerUser(uniqueEmail());
		send("/00008/moves", "{\"ply\": 3, \"move\": \"b3c1\"}", 409);
		send("/00008/solution", "", 409);
		this.mockMvc.perform(get("/api/puzzles/themes")).andExpect(status().isUnauthorized());
		this.mockMvc.perform(get("/api/puzzles/progress")).andExpect(status().isUnauthorized());
	}

	private DocumentContext progress() throws Exception {
		return JsonPath.parse(this.mockMvc.perform(get("/api/puzzles/progress").cookie(this.session))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString());
	}

	@Test
	void progressShowsRatingsResultsAndThemes() throws Exception {
		DocumentContext empty = progress();
		assertThat((Integer) empty.read("$.rating")).isEqualTo(1000);
		assertThat((List<?>) empty.read("$.recent")).isEmpty();
		assertThat((List<?>) empty.read("$.themes")).isEmpty();

		assign("00008");
		send("/00008/solution", "", 200);
		String second = send("/next", "{\"theme\": \"hangingPiece\"}", 200).read("$.id");
		int rating = solve(second).read("$.outcome.userRating");
		// An unfinished puzzle doesn't count yet.
		next();

		DocumentContext progress = progress();
		assertThat((Integer) progress.read("$.finished")).isEqualTo(2);
		assertThat((Integer) progress.read("$.rating")).isEqualTo(rating);
		assertThat((List<String>) progress.read("$.recent[*].result")).containsExactly("MISSED", "SOLVED");
		assertThat((Integer) progress.read("$.recent[1].rating")).isEqualTo(rating);
		Map<String, Object> theme = ((List<Map<String, Object>>) progress
			.read("$.themes[?(@.key == 'hangingPiece')]")).getFirst();
		assertThat(theme).containsEntry("name", "Hanging piece").containsEntry("finished", 2).containsEntry("solved", 1);

		this.session = registerUser(uniqueEmail());
		assertThat((Integer) progress().read("$.finished")).isZero();
	}

	@Test
	void progressLooksAtTheLatestHundredPuzzles() throws Exception {
		this.jdbc.sql("""
				INSERT INTO puzzle_attempts (user_id, puzzle_id, started_at, finished_at, result, rating)
				SELECT u.id, p.id, now(), now() - p.n * INTERVAL '1 minute', 'SOLVED', 1000 + p.n
				FROM users u, (SELECT id, row_number() OVER (ORDER BY id) AS n FROM puzzles LIMIT 120) p
				WHERE u.email = ?""").param(this.email).update();
		DocumentContext progress = progress();
		assertThat((Integer) progress.read("$.finished")).isEqualTo(120);
		assertThat((List<Integer>) progress.read("$.recent[*].rating")).hasSize(100).startsWith(1100).endsWith(1001);
		assertThat((Integer) progress.read("$.rating")).isEqualTo(1001);
	}

	@Test
	void ratingStepsShrinkAndStayInRange() {
		assertThat(PuzzleRating.after(1000, 1000, 1, 0)).isEqualTo(1050);
		assertThat(PuzzleRating.after(1000, 1000, 0.5, 0)).isEqualTo(1000);
		assertThat(PuzzleRating.after(1000, 1000, 0, 100)).isEqualTo(988);
		assertThat(PuzzleRating.after(400, 600, 0, 0)).isEqualTo(400);
	}

}
