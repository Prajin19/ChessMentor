package com.chessmentor.game;

import java.util.List;
import java.util.UUID;

import com.chessmentor.common.ApiException;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/games")
class GameController {

	private static final int MAX_GAMES = 1_000;

	private final GameRepository games;

	GameController(GameRepository games) {
		this.games = games;
	}

	@GetMapping
	List<GameSummary> list(Authentication authentication) {
		return this.games.findByUserIdOrderByUpdatedAtDesc(userId(authentication));
	}

	@GetMapping("/{id}")
	GameResponse get(@PathVariable UUID id, Authentication authentication) {
		return GameResponse.of(find(id, authentication));
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	GameResponse create(@Valid @RequestBody GameRequest body, Authentication authentication) {
		UUID userId = userId(authentication);
		if (this.games.countByUserId(userId) >= MAX_GAMES) {
			throw new ApiException(HttpStatus.CONFLICT,
					"You have reached the limit of 1,000 saved games. Delete one to save another.");
		}
		return GameResponse.of(this.games.save(new Game(userId, body)));
	}

	@PutMapping("/{id}")
	@Transactional
	public GameResponse update(@PathVariable UUID id, @Valid @RequestBody GameRequest body,
			Authentication authentication) {
		Game game = find(id, authentication);
		game.update(body);
		return GameResponse.of(game);
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@PathVariable UUID id, Authentication authentication) {
		this.games.delete(find(id, authentication));
	}

	/** Someone else's game looks the same as one that doesn't exist. */
	private Game find(UUID id, Authentication authentication) {
		return this.games.findByIdAndUserId(id, userId(authentication))
			.orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "This game no longer exists."));
	}

	private static UUID userId(Authentication authentication) {
		return UUID.fromString(authentication.getName());
	}

	record GameResponse(UUID id, String pgn) {

		static GameResponse of(Game game) {
			return new GameResponse(game.getId(), game.getPgn());
		}

	}

}
