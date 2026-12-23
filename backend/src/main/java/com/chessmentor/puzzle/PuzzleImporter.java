package com.chessmentor.puzzle;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.zip.GZIPInputStream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Loads the puzzles into an empty database. The file is made by build-puzzles.mjs. */
@Component
class PuzzleImporter implements ApplicationRunner {

	private static final Logger logger = LoggerFactory.getLogger(PuzzleImporter.class);

	private final JdbcTemplate jdbc;

	PuzzleImporter(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	@Override
	@Transactional
	public void run(ApplicationArguments arguments) throws IOException {
		if (Boolean.TRUE.equals(this.jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM puzzles)", Boolean.class))) {
			return;
		}
		List<String[]> rows;
		try (BufferedReader reader = new BufferedReader(new InputStreamReader(
				new GZIPInputStream(new ClassPathResource("puzzles/puzzles.csv.gz").getInputStream()),
				StandardCharsets.UTF_8))) {
			rows = reader.lines().skip(1).map((line) -> line.split(",", -1)).toList();
		}
		this.jdbc.batchUpdate("""
				INSERT INTO puzzles (id, fen, moves, other_mates, rating, themes)
				VALUES (?, ?, ?, ?, ?, string_to_array(?, ' ')) ON CONFLICT DO NOTHING""", rows, 1000,
				(statement, row) -> {
					statement.setString(1, row[0]);
					statement.setString(2, row[1]);
					statement.setString(3, row[2]);
					statement.setString(4, row[3]);
					statement.setInt(5, Integer.parseInt(row[4]));
					statement.setString(6, row[5]);
				});
		logger.info("Loaded {} puzzles", rows.size());
	}

}
