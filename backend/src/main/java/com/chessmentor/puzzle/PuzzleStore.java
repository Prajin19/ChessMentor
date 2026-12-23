package com.chessmentor.puzzle;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Every query about attempts takes the user, so nobody can touch another user's puzzle. */
@Repository
class PuzzleStore {

	private final JdbcClient jdbc;

	PuzzleStore(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Locks the attempt until the transaction ends, so two quick clicks can't both count. */
	Optional<Attempt> findOpen(UUID userId) {
		return this.jdbc.sql("""
				SELECT p.*, a.ply, a.mistakes, a.hint_stage, a.max_hint
				FROM puzzle_attempts a JOIN puzzles p ON p.id = a.puzzle_id
				WHERE a.user_id = ? AND a.finished_at IS NULL FOR UPDATE OF a""")
			.param(userId)
			.query(PuzzleStore::attempt)
			.optional();
	}

	Standing standing(UUID userId) {
		return this.jdbc.sql("""
				SELECT count(*) AS finished,
					(SELECT rating FROM puzzle_attempts WHERE user_id = :user AND finished_at IS NOT NULL
						ORDER BY finished_at DESC LIMIT 1) AS rating
				FROM puzzle_attempts WHERE user_id = :user AND finished_at IS NOT NULL""")
			.param("user", userId)
			.query((row, index) -> {
				int rating = row.getInt("rating");
				return new Standing(row.wasNull() ? PuzzleRating.START : rating, row.getInt("finished"));
			})
			.single();
	}

	/** The latest finished puzzles, oldest first. */
	List<Finished> recent(UUID userId, int limit) {
		return this.jdbc.sql("""
				SELECT * FROM (
					SELECT a.finished_at, a.result, a.rating, p.themes
					FROM puzzle_attempts a JOIN puzzles p ON p.id = a.puzzle_id
					WHERE a.user_id = ? AND a.finished_at IS NOT NULL ORDER BY a.finished_at DESC LIMIT ?
				) latest ORDER BY finished_at""")
			.params(userId, limit)
			.query((row, index) -> new Finished(row.getObject("finished_at", OffsetDateTime.class),
					row.getString("result"), row.getInt("rating"),
					List.of((String[]) row.getArray("themes").getArray())))
			.list();
	}

	/** A random puzzle the user hasn't seen, with a rating at most this far from theirs. */
	Optional<String> pick(UUID userId, String theme, int rating, int distance) {
		return this.jdbc.sql("""
				SELECT id FROM puzzles p
				WHERE rating BETWEEN :low AND :high
					AND (CAST(:theme AS TEXT) IS NULL OR :theme = ANY (themes))
					AND NOT EXISTS (SELECT 1 FROM puzzle_attempts a WHERE a.user_id = :user AND a.puzzle_id = p.id)
				ORDER BY random() LIMIT 1""")
			.param("low", rating - distance)
			.param("high", rating + distance)
			.param("theme", theme)
			.param("user", userId)
			.query(String.class)
			.optional();
	}

	/** Does nothing if a parallel request has just started one. */
	void start(UUID userId, String puzzleId) {
		this.jdbc.sql("""
				INSERT INTO puzzle_attempts (user_id, puzzle_id, started_at) VALUES (?, ?, now())
				ON CONFLICT DO NOTHING""").params(userId, puzzleId).update();
	}

	void discardOpen(UUID userId) {
		this.jdbc.sql("DELETE FROM puzzle_attempts WHERE user_id = ? AND finished_at IS NULL").param(userId).update();
	}

	void addMistake(UUID userId) {
		updateOpen(userId, "mistakes = mistakes + 1", null);
	}

	void advanceTo(UUID userId, int ply) {
		updateOpen(userId, "hint_stage = 0, ply = :value", ply);
	}

	void showHint(UUID userId, int stage) {
		updateOpen(userId, "hint_stage = :value, max_hint = greatest(max_hint, :value)", stage);
	}

	void finish(UUID userId, String result, int rating) {
		this.jdbc.sql("""
				UPDATE puzzle_attempts SET finished_at = clock_timestamp(), result = ?, rating = ?
				WHERE user_id = ? AND finished_at IS NULL""").params(result, rating, userId).update();
	}

	private void updateOpen(UUID userId, String changes, Integer value) {
		JdbcClient.StatementSpec statement = this.jdbc
			.sql("UPDATE puzzle_attempts SET " + changes + " WHERE user_id = :user AND finished_at IS NULL")
			.param("user", userId);
		((value != null) ? statement.param("value", value) : statement).update();
	}

	private static Attempt attempt(ResultSet row, int index) throws SQLException {
		Array themes = row.getArray("themes");
		String otherMates = row.getString("other_mates");
		return new Attempt(row.getString("id"), row.getString("fen"), List.of(row.getString("moves").split(" ")),
				otherMates.isEmpty() ? List.of() : List.of(otherMates.split(" ")), row.getInt("rating"),
				List.of((String[]) themes.getArray()), row.getInt("ply"), row.getInt("mistakes"),
				row.getInt("hint_stage"), row.getInt("max_hint"));
	}

	record Finished(OffsetDateTime at, String result, int rating, List<String> themes) {
	}

	record Standing(int rating, int finished) {
	}

	record Attempt(String puzzleId, String fen, List<String> moves, List<String> otherMates, int puzzleRating,
			List<String> themes, int ply, int mistakes, int hintStage, int maxHint) {

		boolean isTouched() {
			return this.ply > 1 || this.mistakes > 0 || this.maxHint > 0;
		}

		boolean isLastMove() {
			return this.ply == this.moves.size() - 1;
		}

		boolean accepts(String move) {
			return move.equals(this.moves.get(this.ply)) || (isLastMove() && this.otherMates.contains(move));
		}

	}

}
