package com.chessmentor.puzzle;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import com.chessmentor.common.ApiException;
import com.chessmentor.puzzle.PuzzleStore.Attempt;
import com.chessmentor.puzzle.PuzzleStore.Finished;
import com.chessmentor.puzzle.PuzzleStore.Standing;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The solution stays here. The browser only learns a move once it is played or given away. */
@Service
@Transactional
class PuzzleService {

	/** Ever wider searches around the user's rating. The last one covers every puzzle. */
	private static final int[] DISTANCES = { 75, 200, 400, 3000 };

	/** Progress looks at this many puzzles, so old weaknesses fade once they are overcome. */
	private static final int RECENT = 100;

	private static final int SQUARE = 2;

	private static final int MOVE = 3;

	private final PuzzleStore store;

	PuzzleService(PuzzleStore store) {
		this.store = store;
	}

	/**
	 * Returns the unfinished puzzle if there is one, so reloading the page can't skip it. One
	 * that hasn't been touched yet is replaced if it lacks the wanted theme.
	 */
	PuzzleView next(UUID userId, String theme) {
		Attempt open = this.store.findOpen(userId).orElse(null);
		if (open != null) {
			if (open.isTouched() || theme == null || open.themes().contains(theme)) {
				return view(open, this.store.standing(userId));
			}
			this.store.discardOpen(userId);
		}
		Standing standing = this.store.standing(userId);
		for (int distance : DISTANCES) {
			String picked = this.store.pick(userId, theme, standing.rating(), distance).orElse(null);
			if (picked != null) {
				this.store.start(userId, picked);
				return view(this.store.findOpen(userId).orElseThrow(), standing);
			}
		}
		throw new ApiException(HttpStatus.NOT_FOUND, "You have done every puzzle on this theme. Choose another one.");
	}

	MoveResponse move(UUID userId, String puzzleId, int ply, String move) {
		Attempt attempt = find(userId, puzzleId);
		if (attempt.ply() != ply) {
			throw outOfDate();
		}
		if (!attempt.accepts(move)) {
			this.store.addMistake(userId);
			return new MoveResponse(false, null, null);
		}
		if (attempt.isLastMove()) {
			return new MoveResponse(true, null, finish(userId, attempt, false));
		}
		this.store.advanceTo(userId, ply + 2);
		return new MoveResponse(true, attempt.moves().get(ply + 1), null);
	}

	/** First the idea, then the piece, then the move itself. */
	Hint hint(UUID userId, String puzzleId) {
		Attempt attempt = find(userId, puzzleId);
		int stage = Math.min(attempt.hintStage() + 1, MOVE);
		this.store.showHint(userId, stage);
		return hint(attempt, stage);
	}

	Outcome giveUp(UUID userId, String puzzleId) {
		return finish(userId, find(userId, puzzleId), true);
	}

	Progress progress(UUID userId) {
		Standing standing = this.store.standing(userId);
		List<Finished> recent = this.store.recent(userId, RECENT);
		List<ThemeProgress> themes = PuzzleTheme.PRACTICE.stream().map((theme) -> {
			List<Finished> onTheme = recent.stream().filter((puzzle) -> puzzle.themes().contains(theme.key())).toList();
			return new ThemeProgress(theme.key(), theme.title(), onTheme.size(),
					(int) onTheme.stream().filter((puzzle) -> puzzle.result().equals(Result.SOLVED.name())).count());
		}).filter((theme) -> theme.finished() > 0).toList();
		return new Progress(standing.rating(), standing.finished(),
				recent.stream()
					.map((puzzle) -> new RecentPuzzle(puzzle.at(), Result.valueOf(puzzle.result()), puzzle.rating()))
					.toList(),
				themes);
	}

	private Outcome finish(UUID userId, Attempt attempt, boolean gaveUp) {
		Result result = (gaveUp || attempt.mistakes() > 0) ? Result.MISSED
				: (attempt.maxHint() > 0) ? Result.HELPED : Result.SOLVED;
		double score = switch (result) {
			case SOLVED -> 1;
			case HELPED -> (attempt.maxHint() < MOVE) ? 0.5 : 0;
			case MISSED -> 0;
		};
		Standing before = this.store.standing(userId);
		int rating = PuzzleRating.after(before.rating(), attempt.puzzleRating(), score, before.finished());
		this.store.finish(userId, result.name(), rating);
		return new Outcome(result, rating, rating - before.rating(), attempt.puzzleRating(),
				PuzzleTheme.among(attempt.themes()).stream().map(PuzzleTheme::title).toList(),
				attempt.moves().subList(attempt.ply(), attempt.moves().size()));
	}

	private Attempt find(UUID userId, String puzzleId) {
		return this.store.findOpen(userId)
			.filter((attempt) -> attempt.puzzleId().equals(puzzleId))
			.orElseThrow(PuzzleService::outOfDate);
	}

	private static ApiException outOfDate() {
		return new ApiException(HttpStatus.CONFLICT, "This puzzle has moved on, perhaps in another tab.");
	}

	private static PuzzleView view(Attempt attempt, Standing standing) {
		return new PuzzleView(attempt.puzzleId(), attempt.fen(), attempt.moves().subList(0, attempt.ply()),
				attempt.mistakes() > 0, (attempt.hintStage() > 0) ? hint(attempt, attempt.hintStage()) : null,
				standing.rating(), standing.finished());
	}

	private static Hint hint(Attempt attempt, int stage) {
		String move = attempt.moves().get(attempt.ply());
		String idea = PuzzleTheme.among(attempt.themes())
			.stream()
			.findFirst()
			.map(PuzzleTheme::hint)
			.orElse(PuzzleTheme.GENERAL_HINT);
		return new Hint(stage, idea, (stage >= SQUARE) ? move.substring(0, 2) : null, (stage >= MOVE) ? move : null);
	}

	/**
	 * @param finished every puzzle the user ever finished
	 * @param recent the latest ones, oldest first
	 * @param themes how the recent ones went on each theme that came up
	 */
	record Progress(int rating, int finished, List<RecentPuzzle> recent, List<ThemeProgress> themes) {
	}

	/** The rating is the user's after this puzzle. */
	record RecentPuzzle(OffsetDateTime at, Result result, int rating) {
	}

	/** Solved means without mistakes or hints. */
	record ThemeProgress(String key, String name, int finished, int solved) {
	}

	enum Result {

		SOLVED, HELPED, MISSED

	}

	/** The moves are the ones played so far, starting with the opponent's. */
	record PuzzleView(String id, String fen, List<String> moves, boolean mistake, Hint hint, int userRating,
			int finished) {
	}

	/** Each stage includes the ones before it. */
	record Hint(int stage, String idea, String square, String move) {
	}

	/**
	 * @param reply the opponent's answer, null after a wrong or final move
	 * @param outcome set once the puzzle is over
	 */
	record MoveResponse(boolean correct, String reply, Outcome outcome) {
	}

	/** The solution holds the moves that weren't played yet when the puzzle ended. */
	record Outcome(Result result, int userRating, int ratingChange, int puzzleRating, List<String> themes,
			List<String> solution) {
	}

}
