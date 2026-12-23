package com.chessmentor.puzzle;

import java.util.List;
import java.util.UUID;

import com.chessmentor.common.ApiException;
import com.chessmentor.puzzle.PuzzleService.Hint;
import com.chessmentor.puzzle.PuzzleService.MoveResponse;
import com.chessmentor.puzzle.PuzzleService.Outcome;
import com.chessmentor.puzzle.PuzzleService.Progress;
import com.chessmentor.puzzle.PuzzleService.PuzzleView;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/puzzles")
class PuzzleController {

	private final PuzzleService puzzles;

	PuzzleController(PuzzleService puzzles) {
		this.puzzles = puzzles;
	}

	@GetMapping("/themes")
	List<ThemeResponse> themes() {
		return PuzzleTheme.PRACTICE.stream().map((theme) -> new ThemeResponse(theme.key(), theme.title())).toList();
	}

	@GetMapping("/progress")
	Progress progress(Authentication authentication) {
		return this.puzzles.progress(userId(authentication));
	}

	@PostMapping("/next")
	PuzzleView next(@RequestBody NextRequest body, Authentication authentication) {
		if (body.theme() != null && PuzzleTheme.PRACTICE.stream().noneMatch((theme) -> theme.key().equals(body.theme()))) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Choose a theme from the list.");
		}
		return this.puzzles.next(userId(authentication), body.theme());
	}

	@PostMapping("/{id}/moves")
	MoveResponse move(@PathVariable String id, @Valid @RequestBody MoveRequest body, Authentication authentication) {
		return this.puzzles.move(userId(authentication), id, body.ply(), body.move());
	}

	@PostMapping("/{id}/hint")
	Hint hint(@PathVariable String id, Authentication authentication) {
		return this.puzzles.hint(userId(authentication), id);
	}

	@PostMapping("/{id}/solution")
	Outcome giveUp(@PathVariable String id, Authentication authentication) {
		return this.puzzles.giveUp(userId(authentication), id);
	}

	private static UUID userId(Authentication authentication) {
		return UUID.fromString(authentication.getName());
	}

	record ThemeResponse(String key, String name) {
	}

	/** Without a theme, any puzzle will do. */
	record NextRequest(String theme) {
	}

	/** The ply says which move this answers, so a repeated request can't count twice. */
	record MoveRequest(int ply, @NotNull @Pattern(regexp = "([a-h][1-8]){2}[qrbn]?") String move) {
	}

}
