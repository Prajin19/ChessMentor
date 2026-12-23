package com.chessmentor.coach;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * A question about the position on the board, with what the browser's engine found there.
 * Everything except the player's own question has a strict format, so nothing else can
 * carry instructions to the AI.
 *
 * @param moves the moves that led here, empty at the start
 * @param lastMove null at the start
 * @param lines the engine's best continuations, empty if the game is over
 * @param earlier what was already asked about this position, oldest first
 */
record CoachRequest(@NotNull Level level, @NotNull @Pattern(regexp = CoachRequest.FEN) String position,
		@NotNull @Size(max = 2000) @Pattern(regexp = CoachRequest.MOVES) String moves, @Valid LastMove lastMove,
		@NotNull @Size(max = 3) List<@NotNull @Valid EngineLine> lines, @NotNull @Valid Ask ask,
		@NotNull @Size(max = 5) List<@NotNull @Valid Exchange> earlier) {

	static final String FEN = "([1-8pnbrqkPNBRQK]{1,8}/){7}[1-8pnbrqkPNBRQK]{1,8} [wb] (-|[KQkq]{1,4}) (-|[a-h][36]) \\d{1,4} \\d{1,4}";

	static final String MOVES = "[a-hO1-9KQRBNx+#=. 0-]*";

	static final String SCORE = "[+-]?(\\d{1,3}\\.\\d|M\\d{1,3})|1-0|0-1";

	enum Level {

		BEGINNER, INTERMEDIATE, ADVANCED

	}

	enum Verdict {

		BEST, GOOD, INACCURACY, MISTAKE, BLUNDER

	}

	enum Kind {

		EXPLAIN_MOVE, SUGGEST_PLAN, QUESTION

	}

	record EngineLine(@NotNull @Pattern(regexp = SCORE) String score,
			@NotNull @Size(max = 150) @Pattern(regexp = MOVES) String moves) {
	}

	/**
	 * @param position the position before the move
	 * @param score the evaluation after the move
	 * @param alternatives the engine's best continuations before the move
	 */
	record LastMove(@NotNull @Size(max = 20) @Pattern(regexp = MOVES) String move,
			@NotNull @Pattern(regexp = FEN) String position, @NotNull Verdict verdict,
			@NotNull @Pattern(regexp = SCORE) String score,
			@NotNull @Size(max = 3) List<@NotNull @Valid EngineLine> alternatives) {
	}

	/** The text is only used when the player wrote their own question. */
	record Ask(@NotNull Kind kind, @Size(max = 300, message = "Keep the question under 300 characters.") String text) {
	}

	record Exchange(@NotNull @Valid Ask ask, @NotBlank @Size(max = 6000) String answer) {
	}

}
