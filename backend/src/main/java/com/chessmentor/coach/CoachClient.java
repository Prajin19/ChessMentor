package com.chessmentor.coach;

import java.util.List;
import java.util.function.Consumer;

/** The AI service behind the coach. Nothing outside its implementation knows which one it is. */
interface CoachClient {

	/** False when this server has no credentials for the AI service. */
	boolean isAvailable();

	/**
	 * Passes the answer on piece by piece, and returns once it has ended. Anything thrown by
	 * {@code onText} stops the answer and is rethrown.
	 * @throws CoachUnavailableException if the service fails or can't be reached
	 */
	Ending answer(Prompt prompt, Consumer<String> onText);

	enum Ending {

		COMPLETE, CUT_SHORT, DECLINED

	}

	record Turn(String question, String answer) {
	}

	/** Earlier turns are oldest first. */
	record Prompt(String instructions, List<Turn> earlier, String question) {
	}

	class CoachUnavailableException extends RuntimeException {

		CoachUnavailableException(Throwable cause) {
			super(cause);
		}

	}

}
