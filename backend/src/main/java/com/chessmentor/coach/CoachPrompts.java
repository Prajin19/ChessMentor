package com.chessmentor.coach;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import com.chessmentor.coach.CoachClient.Prompt;
import com.chessmentor.coach.CoachClient.Turn;
import com.chessmentor.coach.CoachRequest.Ask;
import com.chessmentor.coach.CoachRequest.EngineLine;
import com.chessmentor.coach.CoachRequest.Exchange;
import com.chessmentor.coach.CoachRequest.LastMove;
import com.chessmentor.coach.CoachRequest.Level;

/** Turns a request into what the AI reads. */
final class CoachPrompts {

	private static final String INSTRUCTIONS = """
			You are the coach in ChessMentor, an app for learning chess. You are talking to one player, who sees \
			the position on a board next to your answer.

			Each conversation starts with facts about the position, including analysis by the Stockfish engine. \
			The engine is much stronger than you at calculating, so treat its evaluations and lines as the truth:
			- Base every claim about who is better, or which move is best, on the engine's analysis.
			- Only give concrete variations that appear in the engine's lines. If you go beyond them, talk about \
			ideas rather than exact moves.
			- Before you say that a piece attacks, defends or blocks something, check it against the list of pieces.
			- If the facts don't settle something, say so.

			Your value is the reason behind the numbers. Say what a move does, what it allows, and what the player \
			can look for next time. Mention an evaluation only when it helps, and in words, such as "White is \
			clearly better", not as a number. The app has already shown the player its verdict on the move.

			Write plain text in short paragraphs separated by blank lines. Don't use Markdown, headings, lists or \
			emoji. Write moves in standard notation, such as Nf3. Start with the point itself, without a greeting \
			or a summary of the question. Be encouraging by being useful, not by adding praise.

			You only discuss chess. If a question is about anything else, say in one sentence that you can only \
			help with chess.

			""";

	private static final Map<Level, String> LEVELS = Map.of(Level.BEGINNER, """
			The player is a beginner. Use everyday words, and explain any chess term the first time you use it. \
			Concentrate on one idea, usually a direct threat, an undefended piece, king safety or development. \
			Look at most two moves ahead. Write 60 to 110 words.""", Level.INTERMEDIATE, """
			The player is at club level and knows the common tactical and strategic terms. Explain the main idea \
			and the most important alternative, with a short variation if it helps. Write 80 to 150 words.""",
			Level.ADVANCED, """
					The player is strong. Be precise and dense. Discuss the critical line, the positional \
					trade-offs and what each side is aiming for. Write 100 to 200 words.""");

	private static final Map<Character, String> PIECES = new LinkedHashMap<>();
	static {
		PIECES.put('k', "king");
		PIECES.put('q', "queen");
		PIECES.put('r', "rook");
		PIECES.put('b', "bishop");
		PIECES.put('n', "knight");
		PIECES.put('p', "pawn");
	}

	private CoachPrompts() {
	}

	static Prompt of(CoachRequest request) {
		List<Ask> asks = new ArrayList<>(request.earlier().stream().map(Exchange::ask).toList());
		asks.add(request.ask());
		List<String> questions = new ArrayList<>(asks.stream().map((ask) -> question(ask, request)).toList());
		questions.set(0, facts(request) + "\n\n" + questions.getFirst());

		List<Turn> earlier = new ArrayList<>();
		for (int index = 0; index < request.earlier().size(); index++) {
			earlier.add(new Turn(questions.get(index), request.earlier().get(index).answer()));
		}
		return new Prompt(INSTRUCTIONS + LEVELS.get(request.level()), earlier, questions.getLast());
	}

	private static String question(Ask ask, CoachRequest request) {
		return switch (ask.kind()) {
			case EXPLAIN_MOVE -> "Explain the last move, %s, and why it deserves its verdict."
				.formatted(request.lastMove().move());
			case SUGGEST_PLAN -> "What should %s be trying to do in this position?".formatted(sideToMove(request));
			case QUESTION -> "The player asks: " + ask.text().strip();
		};
	}

	private static String facts(CoachRequest request) {
		StringBuilder facts = new StringBuilder("<facts>\n");
		facts.append("Evaluations are in pawns from White's side: +1.5 means White is better by about a pawn and a ")
			.append("half. M3 means White mates in 3, -M3 that Black does. 1-0 and 0-1 are finished games.\n\n");
		facts.append("Moves so far: ").append(request.moves().isBlank() ? "none" : request.moves()).append('\n');
		facts.append("Position now: ").append(request.position()).append('\n');
		facts.append(describePieces(request.position()));
		facts.append(sideToMove(request)).append(" is to move.\n");
		facts.append("Best continuations now:\n").append(describe(request.lines()));

		LastMove last = request.lastMove();
		if (last != null) {
			facts.append("\nLast move: ").append(last.move()).append('\n');
			facts.append("Verdict: ").append(last.verdict().name().toLowerCase(Locale.ROOT)).append('\n');
			facts.append("Evaluation after it: ").append(last.score()).append('\n');
			facts.append("Position before it: ").append(last.position()).append('\n');
			facts.append("Best continuations instead:\n").append(describe(last.alternatives()));
		}
		return facts.append("</facts>").toString();
	}

	private static String sideToMove(CoachRequest request) {
		return request.position().split(" ")[1].equals("w") ? "White" : "Black";
	}

	private static String describe(List<EngineLine> lines) {
		if (lines.isEmpty()) {
			return "- none\n";
		}
		return lines.stream()
			.map((line) -> "- " + line.score() + ": " + line.moves() + "\n")
			.collect(Collectors.joining());
	}

	/** Spells out where the pieces stand, because language models misread compact board notation. */
	static String describePieces(String fen) {
		Map<Character, List<String>> squares = new LinkedHashMap<>();
		int rank = 8;
		int file = 0;
		for (char symbol : fen.substring(0, fen.indexOf(' ')).toCharArray()) {
			if (symbol == '/') {
				rank--;
				file = 0;
			}
			else if (Character.isDigit(symbol)) {
				file += symbol - '0';
			}
			else {
				squares.computeIfAbsent(symbol, (key) -> new ArrayList<>()).add("" + (char) ('a' + file) + rank);
				file++;
			}
		}
		return describeSide("White", squares, true) + describeSide("Black", squares, false);
	}

	private static String describeSide(String name, Map<Character, List<String>> squares, boolean white) {
		return name + ": " + PIECES.entrySet().stream().flatMap((piece) -> {
			List<String> found = squares.get(white ? Character.toUpperCase(piece.getKey()) : piece.getKey());
			return (found == null) ? null : Stream
				.of(piece.getValue() + (found.size() > 1 ? "s " : " ") + String.join(" ", found));
		}).collect(Collectors.joining(", ")) + "\n";
	}

}
