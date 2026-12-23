package com.chessmentor.game;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

/** Every lookup takes the owner, so one user can never reach another's games. */
interface GameRepository extends JpaRepository<Game, UUID> {

	List<GameSummary> findByUserIdOrderByUpdatedAtDesc(UUID userId);

	Optional<Game> findByIdAndUserId(UUID id, UUID userId);

	long countByUserId(UUID userId);

}
