package com.chessmentor.game;

import java.time.Instant;
import java.util.UUID;

record GameSummary(UUID id, String white, String black, String result, String openingMoves, int moveCount,
		Instant updatedAt) {
}
