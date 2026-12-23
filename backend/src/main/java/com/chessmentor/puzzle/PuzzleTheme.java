package com.chessmentor.puzzle;

import java.util.Arrays;
import java.util.List;

/**
 * The Lichess themes ChessMentor names. The most telling come first, because the first one
 * a puzzle has becomes its hint.
 */
enum PuzzleTheme {

	SMOTHERED_MATE("smotheredMate", "Smothered mate", "The king is boxed in by its own pieces. A knight can use that."),
	BACK_RANK_MATE("backRankMate", "Back-rank mate", "The king has no way off its back rank."),
	DOUBLE_CHECK("doubleCheck", "Double check", "Two pieces can give check at the same time."),
	DISCOVERED_ATTACK("discoveredAttack", "Discovered attack", "Moving one piece opens the line of another."),
	FORK("fork", "Fork", "One piece can attack two targets at once."),
	SKEWER("skewer", "Skewer", "A valuable piece has another target standing behind it."),
	PIN("pin", "Pin", "A piece can't move freely because of what stands behind it."),
	TRAPPED_PIECE("trappedPiece", "Trapped piece", "One of the opponent's pieces has no safe square."),
	CAPTURING_DEFENDER("capturingDefender", "Remove the defender", "One piece is holding the defence together. Remove it."),
	DEFLECTION("deflection", "Deflection", "A defender can be forced away from its job."),
	ATTRACTION("attraction", "Attraction", "You can lure a piece, perhaps the king, onto a bad square."),
	INTERFERENCE("interference", "Interference", "You can block the line between two of the opponent's pieces."),
	INTERMEZZO("intermezzo", "In-between move", "Before the obvious reply, there is something stronger."),
	CLEARANCE("clearance", "Clearance", "One of your own pieces is in the way of a better move."),
	ZUGZWANG("zugzwang", "Zugzwang", "Your opponent would rather not have to move at all."),
	MATE_IN_1("mateIn1", "Mate in 1", "There is a checkmate in one move."),
	MATE_IN_2("mateIn2", "Mate in 2", "There is a forced checkmate in two moves."),
	MATE_IN_3("mateIn3", "Mate in 3", "There is a forced checkmate in three moves."),
	HANGING_PIECE("hangingPiece", "Hanging piece", "One of the opponent's pieces isn't properly protected."),
	PROMOTION("promotion", "Promotion", "A pawn is close to becoming a queen."),
	SACRIFICE("sacrifice", "Sacrifice", "Giving something up now wins more back."),
	DEFENSIVE_MOVE("defensiveMove", "Defence", "You are under pressure. Find the move that holds everything."),
	QUIET_MOVE("quietMove", "Quiet move", "The best move is neither a check nor a capture."),
	EXPOSED_KING("exposedKing", "Exposed king", "The opponent's king has little cover."),
	ADVANCED_PAWN("advancedPawn", "Advanced pawn", "A far advanced pawn matters most here."),
	PAWN_ENDGAME("pawnEndgame", "Pawn endgames", "Count the moves in the pawn race, and use your king."),
	ROOK_ENDGAME("rookEndgame", "Rook endgames", "Look for the most active square for your rook.");

	static final String GENERAL_HINT = "Look at every check first, then every capture, then every threat.";

	/** Enough puzzles exist for each of these to be practised on its own. */
	static final List<PuzzleTheme> PRACTICE = List.of(FORK, PIN, SKEWER, DISCOVERED_ATTACK, HANGING_PIECE, DEFLECTION,
			ATTRACTION, SACRIFICE, MATE_IN_1, MATE_IN_2, MATE_IN_3, BACK_RANK_MATE, DEFENSIVE_MOVE, QUIET_MOVE,
			PROMOTION, PAWN_ENDGAME, ROOK_ENDGAME);

	private final String key;

	private final String title;

	private final String hint;

	PuzzleTheme(String key, String title, String hint) {
		this.key = key;
		this.title = title;
		this.hint = hint;
	}

	String key() {
		return this.key;
	}

	String title() {
		return this.title;
	}

	String hint() {
		return this.hint;
	}

	/** The named themes among a puzzle's Lichess themes, most telling first. */
	static List<PuzzleTheme> among(List<String> keys) {
		return Arrays.stream(values()).filter((theme) -> keys.contains(theme.key)).toList();
	}

}
