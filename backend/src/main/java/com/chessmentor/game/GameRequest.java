package com.chessmentor.game;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * The frontend checks that the moves are legal, both when saving and when reopening. The
 * server treats the PGN as the user's own text and only limits its size.
 */
record GameRequest(@NotBlank @Size(max = 100_000, message = "This game is too long to save.") String pgn,
		@Size(max = 100) String white, @Size(max = 100) String black,
		@Pattern(regexp = "1-0|0-1|1/2-1/2") String result, @NotNull @Size(max = 100) String openingMoves,
		@Min(1) @Max(10_000) int moveCount) {
}
