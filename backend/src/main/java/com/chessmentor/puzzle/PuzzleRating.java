package com.chessmentor.puzzle;

/** An Elo rating for solving puzzles, where each puzzle counts as one game against it. */
final class PuzzleRating {

	static final int START = 1000;

	private static final int LOWEST = 400;

	private static final int HIGHEST = 3000;

	private PuzzleRating() {
	}

	/**
	 * @param score 1 for solving it alone, 0.5 with a little help, 0 otherwise
	 * @param finished how many puzzles the user finished before this one
	 */
	static int after(int rating, int puzzleRating, double score, int finished) {
		double expected = 1 / (1 + Math.pow(10, (puzzleRating - rating) / 400.0));
		// Large steps at first, so new users quickly get puzzles that suit them.
		int step = (finished < 10) ? 100 : (finished < 30) ? 50 : 24;
		int next = (int) Math.round(rating + step * (score - expected));
		return Math.clamp(next, LOWEST, HIGHEST);
	}

}
