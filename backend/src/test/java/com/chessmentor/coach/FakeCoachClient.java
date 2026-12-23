package com.chessmentor.coach;

import java.util.List;
import java.util.function.Consumer;

import org.springframework.context.annotation.Primary;

/** Answers with whatever the test prepared. */
@Primary
public class FakeCoachClient implements CoachClient {

	boolean available;

	List<String> pieces;

	Ending ending;

	/** Thrown after the pieces, if set. */
	RuntimeException failure;

	Prompt lastPrompt;

	public FakeCoachClient() {
		reset();
	}

	void reset() {
		this.available = true;
		this.pieces = List.of("Black attacks f2, ", "and nothing defends it.");
		this.ending = Ending.COMPLETE;
		this.failure = null;
		this.lastPrompt = null;
	}

	@Override
	public boolean isAvailable() {
		return this.available;
	}

	@Override
	public Ending answer(Prompt prompt, Consumer<String> onText) {
		this.lastPrompt = prompt;
		this.pieces.forEach(onText);
		if (this.failure != null) {
			throw this.failure;
		}
		return this.ending;
	}

}
