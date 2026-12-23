package com.chessmentor.lesson;

import java.util.List;
import java.util.UUID;

import com.chessmentor.common.ApiException;
import com.chessmentor.lesson.LessonStore.Lesson;
import com.chessmentor.lesson.LessonStore.LessonSummary;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/lessons")
class LessonController {

	private final LessonStore store;

	LessonController(LessonStore store) {
		this.store = store;
	}

	@GetMapping
	List<CourseResponse> list(Authentication authentication) {
		List<LessonSummary> lessons = this.store.lessons(userId(authentication));
		return this.store.courses()
			.stream()
			.map((course) -> new CourseResponse(course.slug(), course.title(), course.level(), course.description(),
					lessons.stream().filter((lesson) -> lesson.courseSlug().equals(course.slug())).toList()))
			.filter((course) -> !course.lessons().isEmpty())
			.toList();
	}

	@GetMapping("/{slug}")
	Lesson get(@PathVariable String slug, Authentication authentication) {
		return this.store.lesson(slug, userId(authentication))
			.orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "There is no such lesson."));
	}

	@PutMapping("/{slug}/progress")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void saveProgress(@PathVariable String slug, @Valid @RequestBody ProgressRequest body,
			Authentication authentication) {
		if (!this.store.saveProgress(userId(authentication), slug, body.version(), body.stepsDone())) {
			throw new ApiException(HttpStatus.CONFLICT,
					"This lesson has changed since you opened it. Reload the page to get the new version.");
		}
	}

	/** Null for visitors, who may read lessons but not save progress. */
	private static UUID userId(Authentication authentication) {
		return (authentication != null) ? UUID.fromString(authentication.getName()) : null;
	}

	record CourseResponse(String slug, String title, String level, String description, List<LessonSummary> lessons) {
	}

	record ProgressRequest(int version, @Min(1) int stepsDone) {
	}

}
