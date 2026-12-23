package com.chessmentor.opening;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import com.chessmentor.common.ApiException;
import com.chessmentor.opening.OpeningStore.Line;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/openings")
class OpeningController {

	private final OpeningStore store;

	OpeningController(OpeningStore store) {
		this.store = store;
	}

	@GetMapping
	List<Line> list(Authentication authentication) {
		return this.store.lines((authentication != null) ? UUID.fromString(authentication.getName()) : null);
	}

	@PostMapping("/{slug}/reviews")
	ReviewResponse review(@PathVariable String slug, @Valid @RequestBody ReviewRequest body,
			Authentication authentication) {
		return this.store.review(UUID.fromString(authentication.getName()), slug, body.reviews(), body.clean())
			.map(ReviewResponse::new)
			.orElseThrow(() -> new ApiException(HttpStatus.CONFLICT,
					"This line was already practised in another tab."));
	}

	/**
	 * @param reviews how many reviews of this line the page knew about
	 * @param clean whether every move was found without a mistake or help
	 */
	record ReviewRequest(@Min(0) int reviews, boolean clean) {
	}

	record ReviewResponse(OffsetDateTime dueAt) {
	}

}
